//! Device, cursor and remote-control tools (port of the "stage 2b" tests in mcp-ts/tests/http.test.ts),
//! called through the MCP handler against the in-memory mock.
mod common;

use common::mock::{MockAdapter, MockOptions};
use common::{code, run};
use serde_json::json;
use std::sync::Arc;

#[tokio::test]
async fn devices_cursor_selection_and_remote_controls_with_readback() {
    let mock = MockAdapter::default_arc();
    let a = || mock.clone() as Arc<dyn bitwig_mcp_rs::adapter::BitwigAdapter>;

    let (err, list) = run(a(), "bitwig_device_list", json!({ "trackIndex": 0 })).await;
    assert!(!err, "{list}");
    assert_eq!(list["ok"], true);
    assert_eq!(list["devices"].as_array().unwrap().len(), 2);
    assert_eq!(list["channelId"], "ch-a");
    let (err, alias) = run(a(), "bitwig_track_devices_list", json!({ "trackIndex": 0 })).await;
    assert!(!err);
    assert_eq!(alias["count"], 2);

    let (err, one) = run(
        a(),
        "bitwig_device_get",
        json!({ "trackIndex": 0, "deviceIndex": 1 }),
    )
    .await;
    assert!(!err, "{one}");
    assert_eq!(one["trackIndex"], 0);
    assert_eq!(one["device"]["name"], "EQ+");
    let (_, none) = run(
        a(),
        "bitwig_device_get",
        json!({ "trackIndex": 0, "deviceIndex": 5 }),
    )
    .await;
    assert_eq!(code(&none), "BITWIG_INVALID_ID");
    let (err, _) = run(
        a(),
        "bitwig_device_get",
        json!({ "trackIndex": 0, "deviceIndex": 8 }),
    )
    .await;
    assert!(
        err,
        "deviceIndex above the bank size is rejected by the schema"
    );

    let (err, bypass) = run(
        a(),
        "bitwig_device_enable",
        json!({ "trackIndex": 0, "deviceIndex": 1, "expectedName": "EQ+", "enabled": false }),
    )
    .await;
    assert!(!err, "{bypass}");
    assert_eq!(bypass["readback"]["enabled"], false);
    assert_eq!(
        bypass["mutation"],
        json!({ "trackIndex": 0, "deviceIndex": 1, "enabled": false })
    );
    let (_, wrong_name) = run(
        a(),
        "bitwig_device_enable",
        json!({ "trackIndex": 0, "deviceIndex": 1, "expectedName": "Other", "enabled": true }),
    )
    .await;
    assert_eq!(code(&wrong_name), "BITWIG_INVALID_ID");

    let (_, no_device) = run(
        a(),
        "bitwig_device_parameter_get",
        json!({ "paramIndex": 0 }),
    )
    .await;
    assert_eq!(code(&no_device), "BITWIG_INVALID_ID");
    let (_, half) = run(
        a(),
        "bitwig_device_parameter_get",
        json!({ "trackIndex": 0, "paramIndex": 0 }),
    )
    .await;
    assert_eq!(code(&half), "BITWIG_INVALID_ARGUMENT");

    let (_, wrong_channel) = run(
        a(),
        "bitwig_cursor_device_select",
        json!({ "trackIndex": 0, "deviceIndex": 0, "channelId": "ch-b" }),
    )
    .await;
    assert_eq!(code(&wrong_channel), "BITWIG_INVALID_ID");
    let (err, select) = run(
        a(),
        "bitwig_cursor_device_select",
        json!({ "trackIndex": 0, "deviceIndex": 0, "channelId": "ch-a" }),
    )
    .await;
    assert!(!err, "{select}");
    assert_eq!(select["readbackVerified"], true);
    assert_eq!(
        select["mutation"],
        json!({ "trackIndex": 0, "deviceIndex": 0 })
    );
    assert_eq!(select["readback"]["device"]["name"], "Polysynth");

    let (_, cursor_device) = run(a(), "bitwig_cursor_device_get", json!({})).await;
    assert_eq!(cursor_device["cursorDevice"]["name"], "Polysynth");
    let (_, cursor_track) = run(a(), "bitwig_cursor_track_get", json!({})).await;
    assert_eq!(cursor_track["cursorTrack"]["channelId"], "ch-a");

    let (err, params) = run(a(), "bitwig_device_parameter_list", json!({})).await;
    assert!(!err, "{params}");
    assert_eq!(params["deviceName"], "Polysynth");
    assert_eq!(
        params["remoteControls"]["parameters"]
            .as_array()
            .unwrap()
            .len(),
        2
    );
    let (err, paged) = run(
        a(),
        "bitwig_device_parameter_list",
        json!({ "pageIndex": 0 }),
    )
    .await;
    assert!(!err, "{paged}");
    assert_eq!(paged["remoteControls"]["selectedPageIndex"], 0);

    let (err, one_param) = run(
        a(),
        "bitwig_device_parameter_get",
        json!({ "paramIndex": 1 }),
    )
    .await;
    assert!(!err, "{one_param}");
    assert_eq!(one_param["parameter"]["name"], "Reso");
    let (_, missing_param) = run(
        a(),
        "bitwig_device_parameter_get",
        json!({ "paramIndex": 5 }),
    )
    .await;
    assert_eq!(code(&missing_param), "BITWIG_INVALID_ID");

    let (err, set) = run(
        a(),
        "bitwig_device_parameter_set",
        json!({ "paramIndex": 0, "value": 0.8 }),
    )
    .await;
    assert!(!err, "{set}");
    assert_eq!(set["readback"]["parameter"]["value"], 0.8);
    assert_eq!(set["readback"]["deviceName"], "Polysynth");
    let (err, _) = run(
        a(),
        "bitwig_device_parameter_set",
        json!({ "paramIndex": 0, "value": 1.5 }),
    )
    .await;
    assert!(err, "value outside 0..1 is rejected by the schema");

    let (err, _) = run(
        a(),
        "bitwig_device_parameter_reset",
        json!({ "trackIndex": 0, "deviceIndex": 0, "paramIndex": 1 }),
    )
    .await;
    assert!(err, "reset without confirm is rejected");
    let (err, reset) = run(
        a(),
        "bitwig_device_parameter_reset",
        json!({ "trackIndex": 0, "deviceIndex": 0, "paramIndex": 1, "confirm": true }),
    )
    .await;
    assert!(!err, "{reset}");
    assert_eq!(reset["changed"], true);
    assert_eq!(reset["before"]["value"], 0.2);
    assert_eq!(reset["readback"]["parameter"]["value"], 0.0);
    let (_, again) = run(
        a(),
        "bitwig_device_parameter_reset",
        json!({ "paramIndex": 1, "confirm": true }),
    )
    .await;
    assert_eq!(again["changed"], false, "{again}");

    let (_, bad_channel) = run(
        a(),
        "bitwig_cursor_track_select",
        json!({ "trackIndex": 1, "channelId": "ch-a" }),
    )
    .await;
    assert_eq!(code(&bad_channel), "BITWIG_INVALID_ID");
    let (err, sel_track) = run(
        a(),
        "bitwig_cursor_track_select",
        json!({ "trackIndex": 1 }),
    )
    .await;
    assert!(!err, "{sel_track}");
    assert_eq!(sel_track["readback"]["channelId"], "ch-b");
    let (_, selection) = run(a(), "bitwig_selection_get", json!({})).await;
    assert_eq!(selection["selection"]["device"]["exists"], false);
    assert_eq!(selection["selection"]["track"]["channelId"], "ch-b");
}

#[tokio::test]
async fn selection_changes_are_refused_outside_the_allowed_project() {
    let mock = MockAdapter::new(MockOptions {
        project_name: Some("New 1".into()),
        ..Default::default()
    });
    let (err, _) = run(
        mock.clone(),
        "bitwig_device_list",
        json!({ "trackIndex": 0 }),
    )
    .await;
    assert!(!err);
    let (_, sel) = run(
        mock.clone(),
        "bitwig_cursor_track_select",
        json!({ "trackIndex": 1 }),
    )
    .await;
    assert_eq!(code(&sel), "BITWIG_PERMISSION_DENIED");
    let (_, list) = run(
        mock.clone(),
        "bitwig_device_parameter_list",
        json!({ "trackIndex": 0, "deviceIndex": 0 }),
    )
    .await;
    assert_eq!(code(&list), "BITWIG_PERMISSION_DENIED");
    let (_, enable) = run(
        mock.clone(),
        "bitwig_device_enable",
        json!({ "trackIndex": 0, "deviceIndex": 0, "expectedName": "Polysynth", "enabled": false }),
    )
    .await;
    assert_eq!(code(&enable), "BITWIG_PERMISSION_DENIED");
    assert!(mock.state.lock().unwrap().devices[0][0].enabled);
}

#[tokio::test]
async fn unconfirmed_readback_is_never_success() {
    let mock = MockAdapter::new(MockOptions {
        ignore_writes: true,
        ..Default::default()
    });
    let (err, body) = run(
        mock,
        "bitwig_device_enable",
        json!({ "trackIndex": 0, "deviceIndex": 0, "expectedName": "Polysynth", "enabled": false }),
    )
    .await;
    assert!(err);
    assert_eq!(code(&body), "BITWIG_READBACK_FAILED");
    assert_eq!(body["error"]["details"]["readbackVerified"], false);
}

#[tokio::test]
async fn insert_a_preset_file_and_delete_the_device_again() {
    let mock = MockAdapter::default_arc();
    let (_, relative) = run(
        mock.clone(),
        "bitwig_device_insert_preset",
        json!({ "trackIndex": 1, "presetPath": "x.bwpreset" }),
    )
    .await;
    assert_eq!(code(&relative), "BITWIG_INVALID_ARGUMENT");

    let dir = std::env::temp_dir().join(format!("mcp-rs-devices-test-{}", std::process::id()));
    std::fs::create_dir_all(&dir).unwrap();
    let missing = dir.join("does-not-exist.bwpreset");
    let (_, missing_body) = run(
        mock.clone(),
        "bitwig_device_insert_preset",
        json!({ "trackIndex": 1, "presetPath": missing.to_string_lossy() }),
    )
    .await;
    assert_eq!(code(&missing_body), "BITWIG_INVALID_ARGUMENT");

    let wrong_ext = dir.join("preset.txt");
    std::fs::write(&wrong_ext, "test").unwrap();
    let file = dir.join("preset.bwpreset");
    std::fs::write(&file, "test").unwrap();
    let (_, wrong_ext_body) = run(
        mock.clone(),
        "bitwig_device_insert_preset",
        json!({ "trackIndex": 1, "presetPath": wrong_ext.to_string_lossy() }),
    )
    .await;
    let (_, wrong_channel) = run(
        mock.clone(),
        "bitwig_device_insert_preset",
        json!({ "trackIndex": 1, "channelId": "ch-a", "presetPath": file.to_string_lossy() }),
    )
    .await;
    let inserted = run(
        mock.clone(),
        "bitwig_device_insert_preset",
        json!({ "trackIndex": 1, "channelId": "ch-b", "presetPath": file.to_string_lossy() }),
    )
    .await;
    std::fs::remove_file(&wrong_ext).unwrap();
    std::fs::remove_file(&file).unwrap();
    std::fs::remove_dir(&dir).unwrap();

    assert_eq!(code(&wrong_ext_body), "BITWIG_INVALID_ARGUMENT");
    assert_eq!(code(&wrong_channel), "BITWIG_INVALID_ID");
    let (err, inserted) = inserted;
    assert!(!err, "{inserted}");
    assert_eq!(inserted["countBefore"], 0);
    assert_eq!(inserted["newDevice"]["name"], "Preset Device");
    assert_eq!(inserted["readback"]["count"], 1);
    assert_eq!(
        inserted["mutation"],
        json!({ "trackIndex": 1, "inserted": "end of chain" })
    );

    let (err, _) = run(
        mock.clone(),
        "bitwig_device_delete",
        json!({ "trackIndex": 1, "deviceIndex": 0, "expectedName": "Preset Device" }),
    )
    .await;
    assert!(err, "delete without confirm is rejected");
    let (_, wrong_name) = run(
        mock.clone(),
        "bitwig_device_delete",
        json!({ "trackIndex": 1, "deviceIndex": 0, "expectedName": "Other", "confirm": true }),
    )
    .await;
    assert_eq!(code(&wrong_name), "BITWIG_INVALID_ID");
    let (err, deleted) = run(
        mock.clone(),
        "bitwig_device_delete",
        json!({ "trackIndex": 1, "deviceIndex": 0, "expectedName": "Preset Device", "confirm": true }),
    )
    .await;
    assert!(!err, "{deleted}");
    assert_eq!(deleted["readback"]["count"], 0);
    assert_eq!(deleted["mutation"]["deleted"], "Preset Device");
}

#[tokio::test]
async fn tools_are_registered_with_capabilities() {
    let tools = bitwig_mcp_rs::tools::devices::tools();
    assert_eq!(tools.len(), 15);
    let delete = tools
        .iter()
        .find(|t| t.name == "bitwig_device_delete")
        .unwrap();
    assert!(delete.destructive);
    assert!(delete.capability.write && delete.capability.readback);
    let list = tools
        .iter()
        .find(|t| t.name == "bitwig_device_parameter_list")
        .unwrap();
    assert!(!list.capability.write);
    assert_eq!(list.input["properties"]["pageIndex"]["maximum"], 1023);
    let preset = tools
        .iter()
        .find(|t| t.name == "bitwig_device_insert_preset")
        .unwrap();
    assert_eq!(preset.input["properties"]["presetPath"]["maxLength"], 1024);
    assert_eq!(preset.capability.limitations.len(), 2);
}
