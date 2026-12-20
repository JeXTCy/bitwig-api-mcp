//! Mixer (sends, returns, master, crossfader) and cue marker tools against the mock adapter.
//! Mirrors the TypeScript "stage 2a" tests plus failure paths.
#![allow(deprecated)]

mod common;

use bitwig_mcp_rs::tools::{Registry, ToolKind};
use common::mock::{MockAdapter, MockOptions};
use common::{code, run};
use serde_json::{Value, json};
use std::sync::Arc;

fn mock() -> Arc<MockAdapter> {
    MockAdapter::default_arc()
}

fn foreign_project() -> Arc<MockAdapter> {
    MockAdapter::new(MockOptions {
        project_name: Some("New 1".into()),
        ..Default::default()
    })
}

fn ignoring_writes() -> Arc<MockAdapter> {
    MockAdapter::new(MockOptions {
        ignore_writes: true,
        ..Default::default()
    })
}

fn marker_named<'a>(list: &'a Value, name: &str) -> &'a Value {
    list["markers"]
        .as_array()
        .unwrap()
        .iter()
        .find(|m| m["name"] == name)
        .unwrap_or_else(|| panic!("no marker {name} in {list}"))
}

#[test]
fn registry_order_and_metadata_match_typescript() {
    let registry = Registry::with_all_tools();
    let names: Vec<String> = registry.tools().iter().map(|t| t.name.clone()).collect();
    let mixer = [
        "bitwig_send_list",
        "bitwig_send_get",
        "bitwig_send_set",
        "bitwig_return_track_list",
        "bitwig_return_track_get",
        "bitwig_master_get",
        "bitwig_master_set",
        "bitwig_crossfade_get",
        "bitwig_crossfade_set",
        "bitwig_mixer_get",
        "bitwig_arrangement_marker_list",
        "bitwig_arrangement_marker_create",
        "bitwig_arrangement_marker_update",
        "bitwig_arrangement_marker_delete",
    ];
    let start = names.iter().position(|n| n == mixer[0]).unwrap();
    assert_eq!(&names[start..start + mixer.len()], &mixer);
    let tool = |name: &str| {
        registry
            .tools()
            .iter()
            .find(|t| t.name == name)
            .unwrap()
            .clone()
    };
    let delete = tool("bitwig_arrangement_marker_delete");
    assert!(delete.destructive && delete.kind == ToolKind::Write);
    assert_eq!(delete.capability.area, "markers");
    assert_eq!(delete.capability.limitations.len(), 1);
    assert!(delete.capability.limitations[0].starts_with("Window of 64 cue markers"));
    assert_eq!(
        delete.capability.bitwig_methods,
        vec![
            "ControllerHost.createArranger()",
            "Arranger.createCueMarkerBank(int)",
            "DeleteableObject.deleteObject()"
        ]
    );
    let create = tool("bitwig_arrangement_marker_create");
    assert!(!create.destructive && create.capability.write && create.capability.readback);
    assert_eq!(create.input["required"], json!(["confirm"]));
    assert_eq!(create.input["properties"]["name"]["maxLength"], 128);
    let send_set = tool("bitwig_send_set");
    assert_eq!(send_set.capability.area, "mixer");
    assert_eq!(send_set.input["properties"]["sendIndex"]["maximum"], 7);
    assert_eq!(
        send_set.input["required"],
        json!(["trackIndex", "sendIndex", "value"])
    );
    let send_list = tool("bitwig_send_list");
    assert_eq!(send_list.kind, ToolKind::Read);
    assert!(!send_list.capability.write && !send_list.capability.readback);
    assert_eq!(send_list.capability.limitations.len(), 1);
    assert!(
        tool("bitwig_master_set").input["properties"]["value"]["anyOf"]
            .as_array()
            .is_some()
    );
}

#[tokio::test]
async fn sends_list_get_and_set_with_readback() {
    let m = mock();
    let (err, list) = run(m.clone(), "bitwig_send_list", json!({ "trackIndex": 0 })).await;
    assert!(!err, "{list}");
    assert_eq!(list["ok"], true);
    assert_eq!(list["trackIndex"], 0);
    assert_eq!(list["sends"].as_array().unwrap().len(), 2);

    let (err, one) = run(
        m.clone(),
        "bitwig_send_get",
        json!({ "trackIndex": 0, "sendIndex": 1 }),
    )
    .await;
    assert!(!err, "{one}");
    assert_eq!(one["trackIndex"], 0);
    assert_eq!(one["send"]["value"], 0.5);

    let (err, set) = run(
        m.clone(),
        "bitwig_send_set",
        json!({ "trackIndex": 0, "sendIndex": 1, "value": 0.25, "channelId": "ch-a" }),
    )
    .await;
    assert!(!err, "{set}");
    assert_eq!(set["readback"]["value"], 0.25);
    assert_eq!(set["readbackVerified"], true);
    assert_eq!(
        set["mutation"],
        json!({ "trackIndex": 0, "sendIndex": 1, "value": 0.25 })
    );
    let sent = m
        .calls
        .lock()
        .unwrap()
        .iter()
        .find(|(method, _)| method == "send.set")
        .cloned()
        .unwrap();
    assert_eq!(sent.1["channelId"], "ch-a");
}

#[tokio::test]
async fn send_failures() {
    let (_, missing) = run(
        mock(),
        "bitwig_send_get",
        json!({ "trackIndex": 0, "sendIndex": 5 }),
    )
    .await;
    assert_eq!(code(&missing), "BITWIG_INVALID_ID");
    assert!(
        missing["error"]["message"]
            .as_str()
            .unwrap()
            .contains("No send at index 5 on track 0")
    );

    let (_, out_of_range) = run(
        mock(),
        "bitwig_send_get",
        json!({ "trackIndex": 0, "sendIndex": 8 }),
    )
    .await;
    assert_eq!(code(&out_of_range), "BITWIG_INVALID_ARGUMENT");

    let (_, wrong_channel) = run(
        mock(),
        "bitwig_send_set",
        json!({ "trackIndex": 0, "sendIndex": 1, "value": 0.25, "channelId": "ch-b" }),
    )
    .await;
    assert_eq!(code(&wrong_channel), "BITWIG_INVALID_ID");

    let (_, denied) = run(
        foreign_project(),
        "bitwig_send_set",
        json!({ "trackIndex": 0, "sendIndex": 1, "value": 0.25 }),
    )
    .await;
    assert_eq!(code(&denied), "BITWIG_PERMISSION_DENIED");

    let (_, no_readback) = run(
        ignoring_writes(),
        "bitwig_send_set",
        json!({ "trackIndex": 0, "sendIndex": 1, "value": 0.25 }),
    )
    .await;
    assert_eq!(code(&no_readback), "BITWIG_READBACK_FAILED");
}

#[tokio::test]
async fn return_tracks() {
    let (err, list) = run(mock(), "bitwig_return_track_list", json!({})).await;
    assert!(!err, "{list}");
    assert_eq!(list["count"], 1);
    assert_eq!(list["returns"][0]["id"], "return-0");

    let (err, one) = run(
        mock(),
        "bitwig_return_track_get",
        json!({ "returnIndex": 0 }),
    )
    .await;
    assert!(!err, "{one}");
    assert_eq!(one["returnTrack"]["name"], "FX 1");

    let (_, missing) = run(
        mock(),
        "bitwig_return_track_get",
        json!({ "returnIndex": 3 }),
    )
    .await;
    assert_eq!(code(&missing), "BITWIG_INVALID_ID");
    assert!(
        missing["error"]["message"]
            .as_str()
            .unwrap()
            .contains("No return track at index 3")
    );
}

#[tokio::test]
async fn master_get_and_set() {
    let m = mock();
    let (err, master) = run(m.clone(), "bitwig_master_get", json!({})).await;
    assert!(!err, "{master}");
    assert_eq!(master["master"]["name"], "Master");

    let (err, volume) = run(
        m.clone(),
        "bitwig_master_set",
        json!({ "field": "volume", "value": 0.4 }),
    )
    .await;
    assert!(!err, "{volume}");
    assert_eq!(volume["readbackVerified"], true);
    assert_eq!(volume["readback"]["volume"], 0.4);
    assert_eq!(volume["mutation"], json!({ "master": true, "volume": 0.4 }));
    assert!(volume["readback"].get("name").is_none());

    let (err, mute) = run(
        m.clone(),
        "bitwig_master_set",
        json!({ "field": "mute", "value": true }),
    )
    .await;
    assert!(!err, "{mute}");
    assert_eq!(mute["readback"]["mute"], true);

    let (_, wrong_type) = run(
        mock(),
        "bitwig_master_set",
        json!({ "field": "mute", "value": 0.4 }),
    )
    .await;
    assert_eq!(code(&wrong_type), "BITWIG_INVALID_ARGUMENT");
    let (_, wrong_type2) = run(
        mock(),
        "bitwig_master_set",
        json!({ "field": "pan", "value": false }),
    )
    .await;
    assert_eq!(code(&wrong_type2), "BITWIG_INVALID_ARGUMENT");
    let (_, out_of_range) = run(
        mock(),
        "bitwig_master_set",
        json!({ "field": "pan", "value": 1.5 }),
    )
    .await;
    assert_eq!(code(&out_of_range), "BITWIG_INVALID_ARGUMENT");

    let (_, denied) = run(
        foreign_project(),
        "bitwig_master_set",
        json!({ "field": "volume", "value": 0.4 }),
    )
    .await;
    assert_eq!(code(&denied), "BITWIG_PERMISSION_DENIED");
    let (_, no_readback) = run(
        ignoring_writes(),
        "bitwig_master_set",
        json!({ "field": "volume", "value": 0.4 }),
    )
    .await;
    assert_eq!(code(&no_readback), "BITWIG_READBACK_FAILED");
}

#[tokio::test]
async fn crossfade_and_mixer_overview() {
    let m = mock();
    let (err, get) = run(m.clone(), "bitwig_crossfade_get", json!({})).await;
    assert!(!err, "{get}");
    assert_eq!(
        get,
        json!({ "ok": true, "crossfade": 0.5, "crossfadeDisplay": "C" })
    );

    let (err, set) = run(m.clone(), "bitwig_crossfade_set", json!({ "value": 0.1 })).await;
    assert!(!err, "{set}");
    assert_eq!(set["readback"]["crossfade"], 0.1);
    assert_eq!(set["mutation"], json!({ "crossfade": 0.1 }));

    let (_, denied) = run(
        foreign_project(),
        "bitwig_crossfade_set",
        json!({ "value": 0.1 }),
    )
    .await;
    assert_eq!(code(&denied), "BITWIG_PERMISSION_DENIED");
    let (_, no_readback) = run(
        ignoring_writes(),
        "bitwig_crossfade_set",
        json!({ "value": 0.1 }),
    )
    .await;
    assert_eq!(code(&no_readback), "BITWIG_READBACK_FAILED");

    let (err, mixer) = run(m.clone(), "bitwig_mixer_get", json!({})).await;
    assert!(!err, "{mixer}");
    assert!(
        mixer["tracks"].is_array() && mixer["returns"].is_array() && mixer["master"].is_object()
    );
    assert_eq!(mixer["crossfade"], 0.1);
    assert_eq!(mixer["crossfadeDisplay"], "C");
}

#[tokio::test]
async fn markers_create_update_delete_with_separate_readbacks() {
    let m = mock();
    let (err, created) = run(
        m.clone(),
        "bitwig_arrangement_marker_create",
        json!({ "positionBeats": 16, "name": "Drop", "confirm": true }),
    )
    .await;
    assert!(!err, "{created}");
    assert_eq!(created["readback"]["name"], "Drop");
    assert_eq!(created["readbackVerified"], true);
    assert_eq!(created["created"]["count"], 2);
    assert_eq!(created["created"]["countBefore"], 1);
    assert_eq!(
        created["mutation"],
        json!({ "positionBeats": 16, "name": "Drop" })
    );

    let (_, list) = run(m.clone(), "bitwig_arrangement_marker_list", json!({})).await;
    assert_eq!(list["ok"], true);
    let drop = marker_named(&list, "Drop")["markerIndex"].clone();
    let (err, moved) = run(
        m.clone(),
        "bitwig_arrangement_marker_update",
        json!({ "markerIndex": drop, "expectedName": "Drop", "name": "Drop 2", "positionBeats": 32, "confirm": true }),
    )
    .await;
    assert!(!err, "{moved}");
    assert_eq!(moved["steps"].as_array().unwrap().len(), 2);
    assert_eq!(moved["steps"][0]["field"], "name");
    assert_eq!(moved["steps"][1]["readback"]["positionBeats"], 32.0);

    let (_, wrong) = run(
        m.clone(),
        "bitwig_arrangement_marker_delete",
        json!({ "markerIndex": drop, "expectedName": "Nope", "confirm": true }),
    )
    .await;
    assert_eq!(code(&wrong), "BITWIG_INVALID_ID");

    let (_, after) = run(m.clone(), "bitwig_arrangement_marker_list", json!({})).await;
    let target = marker_named(&after, "Drop 2")["markerIndex"].clone();
    let (err, deleted) = run(
        m.clone(),
        "bitwig_arrangement_marker_delete",
        json!({ "markerIndex": target, "expectedName": "Drop 2", "confirm": true }),
    )
    .await;
    assert!(!err, "{deleted}");
    assert_eq!(deleted["readback"]["stillPresent"], false);
    assert_eq!(deleted["readback"]["count"], 1);
}

#[tokio::test]
async fn marker_create_without_name_returns_the_create_outcome() {
    let m = mock();
    let (err, created) = run(
        m.clone(),
        "bitwig_arrangement_marker_create",
        json!({ "confirm": true }),
    )
    .await;
    assert!(!err, "{created}");
    assert_eq!(created["mutation"], json!({ "createMarkerAtBeats": 0 }));
    assert_eq!(created["readback"]["marker"]["name"], "Marker 2");
    assert!(
        !m.methods_called()
            .contains(&"transport.setPosition".to_string())
    );
}

#[tokio::test]
async fn marker_failures() {
    let (_, no_confirm) = run(
        mock(),
        "bitwig_arrangement_marker_create",
        json!({ "positionBeats": 4 }),
    )
    .await;
    assert_eq!(code(&no_confirm), "BITWIG_INVALID_ARGUMENT");

    let playing = mock();
    playing
        .state
        .lock()
        .unwrap()
        .transport
        .insert("isPlaying".into(), json!(true));
    let (_, rejected) = run(
        playing.clone(),
        "bitwig_arrangement_marker_create",
        json!({ "confirm": true }),
    )
    .await;
    assert_eq!(code(&rejected), "BITWIG_MUTATION_REJECTED");
    assert!(
        !playing
            .methods_called()
            .contains(&"marker.create".to_string())
    );

    let (_, denied) = run(
        foreign_project(),
        "bitwig_arrangement_marker_create",
        json!({ "confirm": true }),
    )
    .await;
    assert_eq!(code(&denied), "BITWIG_PERMISSION_DENIED");
    let (_, denied_delete) = run(
        foreign_project(),
        "bitwig_arrangement_marker_delete",
        json!({ "markerIndex": 0, "expectedName": "Intro", "confirm": true }),
    )
    .await;
    assert_eq!(code(&denied_delete), "BITWIG_PERMISSION_DENIED");
    let (_, denied_update) = run(
        foreign_project(),
        "bitwig_arrangement_marker_update",
        json!({ "markerIndex": 0, "expectedName": "Intro", "name": "X", "confirm": true }),
    )
    .await;
    assert_eq!(code(&denied_update), "BITWIG_PERMISSION_DENIED");

    let (_, nothing) = run(
        mock(),
        "bitwig_arrangement_marker_update",
        json!({ "markerIndex": 0, "expectedName": "Intro", "confirm": true }),
    )
    .await;
    assert_eq!(code(&nothing), "BITWIG_INVALID_ARGUMENT");

    let (_, stale_name) = run(
        mock(),
        "bitwig_arrangement_marker_update",
        json!({ "markerIndex": 0, "expectedName": "Other", "name": "X", "confirm": true }),
    )
    .await;
    assert_eq!(code(&stale_name), "BITWIG_INVALID_ID");

    let (_, missing) = run(
        mock(),
        "bitwig_arrangement_marker_delete",
        json!({ "markerIndex": 5, "expectedName": "Intro", "confirm": true }),
    )
    .await;
    assert_eq!(code(&missing), "BITWIG_INVALID_ID");

    let (_, no_readback) = run(
        ignoring_writes(),
        "bitwig_arrangement_marker_create",
        json!({ "confirm": true }),
    )
    .await;
    assert_eq!(code(&no_readback), "BITWIG_READBACK_FAILED");
    let (_, no_delete_readback) = run(
        ignoring_writes(),
        "bitwig_arrangement_marker_delete",
        json!({ "markerIndex": 0, "expectedName": "Intro", "confirm": true }),
    )
    .await;
    assert_eq!(code(&no_delete_readback), "BITWIG_READBACK_FAILED");
}
