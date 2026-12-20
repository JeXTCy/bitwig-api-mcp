//! Note, arranger-note and event tools: ports of the TypeScript "stage 2c/2d/2e" tests plus failure paths.
//! Bitwig is replaced by the in-memory mock adapter (and small wrappers around it).
#![allow(deprecated)]

mod common;

use bitwig_mcp_rs::adapter::{AdapterStatus, BitwigAdapter, BoxFuture, BufferedEvent, CallOptions};
use bitwig_mcp_rs::errors::BitwigError;
use bitwig_mcp_rs::server::mcp::BitwigServer;
use bitwig_mcp_rs::tools::{ToolKind, arranger_notes, events, notes};
use bitwig_mcp_rs::util::{JsonMap, to_map};
use common::mock::{MockAdapter, MockOptions};
use common::{StartOpts, call, code, connect, connect_with, run, start};
use rmcp::model::CallToolRequestParams;
use serde_json::{Value, json};
use std::sync::Arc;
use std::time::Duration;
use tokio::sync::broadcast;

fn names(tools: &[bitwig_mcp_rs::tools::ToolDef]) -> Vec<&str> {
    tools.iter().map(|t| t.name.as_str()).collect()
}

#[test]
fn tool_lists_match_the_typescript_order_and_metadata() {
    let n = notes::tools();
    assert_eq!(
        names(&n),
        [
            "bitwig_clip_select",
            "bitwig_clip_get",
            "bitwig_clip_notes_list",
            "bitwig_clip_note_set",
            "bitwig_clip_note_update",
            "bitwig_clip_note_delete",
            "bitwig_clip_notes_clear",
            "bitwig_clip_loop_set",
            "bitwig_clip_step_size_set",
        ]
    );
    let a = arranger_notes::tools();
    assert_eq!(
        names(&a),
        [
            "bitwig_arranger_clip_get",
            "bitwig_arranger_clip_notes_list",
            "bitwig_arranger_clip_note_set",
            "bitwig_arranger_clip_note_update",
            "bitwig_arranger_clip_note_delete",
            "bitwig_arranger_clip_notes_clear",
            "bitwig_arranger_clip_loop_set",
        ]
    );
    let e = events::tools();
    assert_eq!(
        names(&e),
        [
            "bitwig_events_poll",
            "bitwig_event_subscribe",
            "bitwig_event_unsubscribe",
            "bitwig_track_monitor_get",
            "bitwig_track_monitor_set",
        ]
    );
    let all: Vec<_> = n.iter().chain(&a).chain(&e).collect();
    let destructive: Vec<&str> = all
        .iter()
        .filter(|t| t.destructive)
        .map(|t| t.name.as_str())
        .collect();
    assert_eq!(
        destructive,
        [
            "bitwig_clip_note_delete",
            "bitwig_clip_notes_clear",
            "bitwig_arranger_clip_note_delete",
            "bitwig_arranger_clip_notes_clear",
        ]
    );
    let meta: Vec<&str> = all
        .iter()
        .filter(|t| t.kind == ToolKind::Meta)
        .map(|t| t.name.as_str())
        .collect();
    assert_eq!(
        meta,
        [
            "bitwig_clip_step_size_set",
            "bitwig_event_subscribe",
            "bitwig_event_unsubscribe"
        ]
    );
    // zod defaults: present in the schema, not required.
    let set = &n[3].input;
    assert_eq!(set["properties"]["channel"]["default"], 0);
    assert_eq!(set["properties"]["velocity"]["default"], 100);
    assert_eq!(set["properties"]["durationBeats"]["default"], 0.25);
    assert_eq!(set["properties"]["step"]["maximum"], 63);
    assert_eq!(set["properties"]["key"]["maximum"], 127);
    assert_eq!(
        set["required"],
        json!(["trackIndex", "slotIndex", "step", "key"])
    );
    let clear = &n[6].input;
    assert!(
        clear["properties"]["expectedNoteCount"]
            .get("maximum")
            .is_none()
    );
    assert_eq!(e[0].input["properties"]["limit"]["default"], 100);
    assert_eq!(
        e[1].input["properties"]["events"]["items"]["pattern"],
        r"^(\*|[a-z]+(\.[a-zA-Z]+)?(\.\*)?)$"
    );
    // capability metadata
    assert_eq!(
        n[0].capability.bitwig_methods[0],
        "ControllerHost.createLauncherCursorClip(int,int)"
    );
    assert_eq!(n[1].capability.limitations.len(), 1);
    assert!(n[8].capability.read && !n[8].capability.write);
    assert_eq!(a[0].capability.limitations.len(), 3);
    assert!(e[0].capability.events && e[0].capability.area == "events");
    assert_eq!(
        e[4].capability.bitwig_methods,
        [
            "Track.monitorMode()",
            "SettableEnumValue.set(String)",
            "EnumDefinition.valueDefinitionFor(String)"
        ]
    );
    assert!(e[4].capability.write && e[4].capability.readback);
}

#[tokio::test]
async fn stage_2c_notes_are_written_changed_and_deleted_with_readback() {
    let server = start(MockAdapter::default_arc(), StartOpts::default()).await;
    let client = connect(&server.url).await;
    let (_, empty) = call(
        &client,
        "bitwig_clip_select",
        json!({ "trackIndex": 0, "slotIndex": 3 }),
    )
    .await;
    assert_eq!(code(&empty), "BITWIG_INVALID_ID");
    let (is_error, set) = call(
        &client,
        "bitwig_clip_note_set",
        json!({ "trackIndex": 0, "slotIndex": 0, "step": 4, "key": 60, "velocity": 100, "durationBeats": 0.5 }),
    )
    .await;
    assert!(!is_error, "{set}");
    assert_eq!(set["readback"]["note"]["key"], 60);
    assert_eq!(set["mutation"]["channel"], 0);
    let (is_error, upd) = call(
        &client,
        "bitwig_clip_note_update",
        json!({ "trackIndex": 0, "slotIndex": 0, "step": 4, "key": 60, "velocity": 0.5, "muted": true }),
    )
    .await;
    assert!(!is_error, "{upd}");
    assert_eq!(upd["readback"]["note"]["muted"], true);
    let (_, nothing) = call(
        &client,
        "bitwig_clip_note_update",
        json!({ "trackIndex": 0, "slotIndex": 0, "step": 4, "key": 60 }),
    )
    .await;
    assert_eq!(code(&nothing), "BITWIG_INVALID_ARGUMENT");
    let (_, list) = call(&client, "bitwig_clip_notes_list", json!({})).await;
    assert_eq!(list["ok"], true);
    assert_eq!(list["notes"].as_array().unwrap().len(), 1);
    let (_, missing) = call(
        &client,
        "bitwig_clip_note_delete",
        json!({ "trackIndex": 0, "slotIndex": 0, "step": 5, "key": 60, "confirm": true }),
    )
    .await;
    assert_eq!(code(&missing), "BITWIG_INVALID_ID");
    let (_, del) = call(
        &client,
        "bitwig_clip_note_delete",
        json!({ "trackIndex": 0, "slotIndex": 0, "step": 4, "key": 60, "confirm": true }),
    )
    .await;
    assert_eq!(del["readback"]["stillPresent"], false);
    call(
        &client,
        "bitwig_clip_note_set",
        json!({ "trackIndex": 0, "slotIndex": 0, "step": 0, "key": 36 }),
    )
    .await;
    let (_, wrong_count) = call(
        &client,
        "bitwig_clip_notes_clear",
        json!({ "trackIndex": 0, "slotIndex": 0, "expectedNoteCount": 5, "confirm": true }),
    )
    .await;
    assert_eq!(code(&wrong_count), "BITWIG_INVALID_ARGUMENT");
    assert_eq!(
        wrong_count["error"]["message"],
        "expectedNoteCount is 5, but the clip shows 1 notes"
    );
    let (_, cleared) = call(
        &client,
        "bitwig_clip_notes_clear",
        json!({ "trackIndex": 0, "slotIndex": 0, "expectedNoteCount": 1, "confirm": true }),
    )
    .await;
    assert_eq!(cleared["readback"]["noteCount"], 0);
    let (is_error, lp) = call(
        &client,
        "bitwig_clip_loop_set",
        json!({ "trackIndex": 0, "slotIndex": 0, "loopLengthBeats": 8, "loopEnabled": false }),
    )
    .await;
    assert!(!is_error, "{lp}");
    let (_, get) = call(
        &client,
        "bitwig_clip_get",
        json!({ "trackIndex": 0, "slotIndex": 0 }),
    )
    .await;
    assert_eq!(get["clip"]["loopLengthBeats"], 8.0);
    assert_eq!(get["clip"]["loopEnabled"], false);
    client.cancel().await.unwrap();
    server.stop().await;

    let guarded = start(
        MockAdapter::new(MockOptions {
            project_name: Some("New 1".into()),
            ..Default::default()
        }),
        StartOpts::default(),
    )
    .await;
    let other = connect(&guarded.url).await;
    let (_, refused) = call(
        &other,
        "bitwig_clip_note_set",
        json!({ "trackIndex": 0, "slotIndex": 0, "step": 0, "key": 60 }),
    )
    .await;
    assert_eq!(code(&refused), "BITWIG_PERMISSION_DENIED");
    other.cancel().await.unwrap();
    guarded.stop().await;
}

async fn next_event(
    rx: &mut tokio::sync::mpsc::UnboundedReceiver<rmcp::model::LoggingMessageNotificationParam>,
) -> Option<Value> {
    loop {
        let n = tokio::time::timeout(Duration::from_secs(2), rx.recv())
            .await
            .ok()??;
        if n.logger.as_deref() == Some("bitwig.events") {
            return Some(n.data);
        }
    }
}

#[tokio::test]
async fn stage_2d_events_are_polled_and_subscribed_events_arrive_as_notifications() {
    let mock = MockAdapter::default_arc();
    let server = start(mock.clone(), StartOpts::default()).await;
    let (client, mut rx) = connect_with(&server.url, None).await;
    let first = mock.emit("transport.tempo", json!({ "tempoBpm": 121 }));
    mock.emit("track.mute", json!({ "trackIndex": 0, "mute": true }));
    let (_, polled) = call(
        &client,
        "bitwig_events_poll",
        json!({ "events": ["track.*"] }),
    )
    .await;
    assert_eq!(polled["count"], 1);
    assert_eq!(polled["lastEventId"], "ev-2");
    let (_, after) = call(
        &client,
        "bitwig_events_poll",
        json!({ "afterEventId": first.event_id }),
    )
    .await;
    assert_eq!(after["events"][0]["event"], "track.mute");
    assert_eq!(after["events"][0]["eventId"], "ev-2");
    let (_, sub) = call(
        &client,
        "bitwig_event_subscribe",
        json!({ "events": ["track.*"] }),
    )
    .await;
    assert_eq!(sub["subscribed"], json!(["track.*"]));
    assert_eq!(sub["knownEvents"].as_array().unwrap().len(), 14);
    tokio::time::sleep(Duration::from_millis(150)).await;
    mock.emit("transport.tempo", json!({ "tempoBpm": 122 }));
    mock.emit("track.solo", json!({ "trackIndex": 1, "solo": true }));
    let got = next_event(&mut rx).await.expect("track.solo notification");
    assert_eq!(got["event"], "track.solo");
    assert_eq!(got["data"]["solo"], true);
    call(
        &client,
        "bitwig_event_subscribe",
        json!({ "events": ["device.*", "clip.note"] }),
    )
    .await;
    mock.emit(
        "device.enabled",
        json!({ "trackIndex": 0, "deviceIndex": 0, "enabled": false }),
    );
    mock.emit(
        "clipslot.playing",
        json!({ "trackIndex": 0, "slotIndex": 0, "isPlaying": true }),
    );
    mock.emit(
        "clip.note",
        json!({ "clip": "launcher", "channel": 0, "step": 0, "key": 60, "present": true }),
    );
    let a = next_event(&mut rx).await.expect("device.enabled");
    let b = next_event(&mut rx).await.expect("clip.note");
    assert_eq!([&a["event"], &b["event"]], ["device.enabled", "clip.note"]);
    let (_, unsub) = call(&client, "bitwig_event_unsubscribe", json!({})).await;
    assert_eq!(unsub["unsubscribed"], json!(["device.*", "clip.note"]));
    for _ in 0..40 {
        if mock.listener_count() == 0 {
            break;
        }
        tokio::time::sleep(Duration::from_millis(25)).await;
    }
    assert_eq!(mock.listener_count(), 0);
    mock.emit("device.count", json!({ "trackIndex": 0, "count": 1 }));
    assert!(
        tokio::time::timeout(Duration::from_millis(300), rx.recv())
            .await
            .is_err(),
        "no notification after unsubscribe"
    );
    let bad = client
        .call_tool(
            CallToolRequestParams::new("bitwig_event_subscribe")
                .with_arguments(to_map(json!({ "events": ["DROP TABLE"] }))),
        )
        .await
        .unwrap();
    assert_eq!(bad.is_error, Some(true));
    client.cancel().await.unwrap();
    server.stop().await;
}

#[tokio::test]
async fn events_poll_limit_filter_and_empty_buffer() {
    let mock = MockAdapter::default_arc();
    let (_, empty) = run(mock.clone(), "bitwig_events_poll", json!({})).await;
    assert_eq!(empty["count"], 0);
    assert_eq!(empty["lastEventId"], Value::Null);
    let (_, kept) = run(
        mock.clone(),
        "bitwig_events_poll",
        json!({ "afterEventId": "ev-9" }),
    )
    .await;
    assert_eq!(kept["lastEventId"], "ev-9");
    for i in 0..3 {
        mock.emit("track.arm", json!({ "trackIndex": i, "arm": true }));
    }
    let (_, limited) = run(mock.clone(), "bitwig_events_poll", json!({ "limit": 2 })).await;
    assert_eq!(limited["count"], 2);
    assert_eq!(
        limited["lastEventId"], "ev-3",
        "lastEventId is the newest buffered event"
    );
    let (is_error, bad) = run(mock, "bitwig_events_poll", json!({ "limit": 0 })).await;
    assert!(is_error);
    assert_eq!(code(&bad), "BITWIG_INVALID_ARGUMENT");
}

#[tokio::test]
async fn subscriptions_need_an_mcp_session() {
    let shared = common::shared(MockAdapter::default_arc(), 1000);
    shared.set_stateless(true);
    let server = BitwigServer::new(shared);
    for (tool, args) in [
        ("bitwig_event_subscribe", json!({ "events": ["*"] })),
        ("bitwig_event_unsubscribe", json!({})),
    ] {
        let result = server
            .run_tool(tool, to_map(args), None, None)
            .await
            .unwrap();
        assert_eq!(result.is_error, Some(true));
        let body = result.structured_content.unwrap();
        assert_eq!(code(&body), "BITWIG_UNSUPPORTED");
        assert_eq!(
            body["error"]["message"],
            "Subscriptions need an MCP session"
        );
    }
}

#[tokio::test]
async fn stage_2d_track_monitor_mode_uses_reported_ids_with_readback() {
    let server = start(MockAdapter::default_arc(), StartOpts::default()).await;
    let client = connect(&server.url).await;
    let (_, get) = call(
        &client,
        "bitwig_track_monitor_get",
        json!({ "trackIndex": 1 }),
    )
    .await;
    assert_eq!(get["mode"], "AUTO");
    let (_, bad) = call(
        &client,
        "bitwig_track_monitor_set",
        json!({ "trackIndex": 1, "mode": "LOUD" }),
    )
    .await;
    assert_eq!(code(&bad), "BITWIG_INVALID_ARGUMENT");
    assert_eq!(
        bad["error"]["message"],
        "mode must be one of: OFF, AUTO, ON"
    );
    let (_, guard) = call(
        &client,
        "bitwig_track_monitor_set",
        json!({ "trackIndex": 1, "mode": "ON", "channelId": "ch-a" }),
    )
    .await;
    assert_eq!(code(&guard), "BITWIG_INVALID_ID");
    let (is_error, set) = call(
        &client,
        "bitwig_track_monitor_set",
        json!({ "trackIndex": 1, "mode": "ON", "channelId": "ch-b" }),
    )
    .await;
    assert!(!is_error, "{set}");
    assert_eq!(set["readback"]["mode"], "ON");
    assert_eq!(set["mutation"]["previous"], "AUTO");
    client.cancel().await.unwrap();
    server.stop().await;
}

#[tokio::test]
async fn stage_2e_arranger_notes_need_a_selected_clip_on_the_named_track() {
    let mock = MockAdapter::default_arc();
    let server = start(mock.clone(), StartOpts::default()).await;
    let client = connect(&server.url).await;
    let (_, none) = call(
        &client,
        "bitwig_arranger_clip_note_set",
        json!({ "trackIndex": 0, "step": 0, "key": 60 }),
    )
    .await;
    assert_eq!(code(&none), "BITWIG_INVALID_ID");
    mock.state.lock().unwrap().arranger.sel = Some((1, -1));
    let (_, wrong_track) = call(
        &client,
        "bitwig_arranger_clip_note_set",
        json!({ "trackIndex": 0, "step": 0, "key": 60 }),
    )
    .await;
    assert_eq!(code(&wrong_track), "BITWIG_INVALID_ID");
    assert_eq!(
        wrong_track["error"]["message"],
        "The selected arranger clip is on track 1, not 0"
    );
    let (is_error, set) = call(
        &client,
        "bitwig_arranger_clip_note_set",
        json!({ "trackIndex": 1, "step": 2, "key": 62, "velocity": 64, "durationBeats": 1 }),
    )
    .await;
    assert!(!is_error, "{set}");
    assert_eq!(set["mutation"]["clip"], "arranger");
    let (is_error, upd) = call(
        &client,
        "bitwig_arranger_clip_note_update",
        json!({ "trackIndex": 1, "step": 2, "key": 62, "muted": true }),
    )
    .await;
    assert!(!is_error, "{upd}");
    let (_, list) = call(&client, "bitwig_arranger_clip_notes_list", json!({})).await;
    assert_eq!(list["clip"], "arranger");
    assert_eq!(list["notes"].as_array().unwrap().len(), 1);
    assert_eq!(
        mock.state.lock().unwrap().launcher.notes.len(),
        0,
        "launcher clip untouched"
    );
    let (is_error, lp) = call(
        &client,
        "bitwig_arranger_clip_loop_set",
        json!({ "trackIndex": 1, "loopEnabled": true }),
    )
    .await;
    assert!(!is_error, "{lp}");
    let (_, get) = call(&client, "bitwig_arranger_clip_get", json!({})).await;
    assert_eq!(get["clip"]["loopEnabled"], true);
    let (_, del) = call(
        &client,
        "bitwig_arranger_clip_note_delete",
        json!({ "trackIndex": 1, "step": 2, "key": 62, "confirm": true }),
    )
    .await;
    assert_eq!(del["readback"]["stillPresent"], false);
    let (is_error, cleared) = call(
        &client,
        "bitwig_arranger_clip_notes_clear",
        json!({ "trackIndex": 1, "expectedNoteCount": 0, "confirm": true }),
    )
    .await;
    assert!(!is_error, "{cleared}");
    client.cancel().await.unwrap();
    server.stop().await;
}

#[tokio::test]
async fn arranger_writes_are_refused_outside_test_projects() {
    let mock = MockAdapter::new(MockOptions {
        project_name: Some("My Song".into()),
        ..Default::default()
    });
    mock.state.lock().unwrap().arranger.sel = Some((0, -1));
    let (_, refused) = run(
        mock.clone(),
        "bitwig_arranger_clip_note_set",
        json!({ "trackIndex": 0, "step": 0, "key": 60 }),
    )
    .await;
    assert_eq!(code(&refused), "BITWIG_PERMISSION_DENIED");
    let (_, monitor) = run(
        mock.clone(),
        "bitwig_track_monitor_set",
        json!({ "trackIndex": 0, "mode": "ON" }),
    )
    .await;
    assert_eq!(code(&monitor), "BITWIG_PERMISSION_DENIED");
    let (_, select) = run(
        mock.clone(),
        "bitwig_clip_select",
        json!({ "trackIndex": 0, "slotIndex": 0 }),
    )
    .await;
    assert_eq!(code(&select), "BITWIG_PERMISSION_DENIED");
    // Reads stay allowed.
    let (is_error, _) = run(mock, "bitwig_arranger_clip_notes_list", json!({})).await;
    assert!(!is_error);
}

#[tokio::test]
async fn readback_that_never_matches_is_not_success() {
    let mock = MockAdapter::new(MockOptions {
        ignore_writes: true,
        ..Default::default()
    });
    {
        let mut s = mock.state.lock().unwrap();
        s.launcher.sel = Some((0, 0));
        s.arranger.sel = Some((1, -1));
    }
    let (is_error, body) = run(
        mock.clone(),
        "bitwig_clip_note_set",
        json!({ "trackIndex": 0, "slotIndex": 0, "step": 1, "key": 60 }),
    )
    .await;
    assert!(is_error);
    assert_eq!(code(&body), "BITWIG_READBACK_FAILED");
    assert_eq!(body["error"]["details"]["readbackVerified"], false);
    assert_eq!(body["error"]["details"]["readback"]["note"], Value::Null);
    let (_, arranger) = run(
        mock,
        "bitwig_arranger_clip_loop_set",
        json!({ "trackIndex": 1, "loopLengthBeats": 2 }),
    )
    .await;
    assert_eq!(code(&arranger), "BITWIG_READBACK_FAILED");
}

/// Reports the launcher cursor clip at track 0 / slot 0 while the mock has another clip selected,
/// i.e. the selection changed in Bitwig between the check and the write.
struct StaleSelection(Arc<MockAdapter>);

impl BitwigAdapter for StaleSelection {
    fn call<'a>(
        &'a self,
        method: &'a str,
        params: JsonMap,
        options: CallOptions,
    ) -> BoxFuture<'a, Result<JsonMap, BitwigError>> {
        let launcher = params.get("clip").and_then(Value::as_str) != Some("arranger");
        if method == "clip.get" && launcher {
            return Box::pin(async {
                Ok(to_map(
                    json!({ "clip": "launcher", "exists": true, "trackIndex": 0, "slotIndex": 0 }),
                ))
            });
        }
        self.0.call(method, params, options)
    }
    fn status(&self) -> AdapterStatus {
        self.0.status()
    }
    fn events(&self, after_event_id: Option<&str>, limit: usize) -> Vec<BufferedEvent> {
        self.0.events(after_event_id, limit)
    }
    fn subscribe(&self) -> broadcast::Receiver<BufferedEvent> {
        self.0.subscribe()
    }
}

#[tokio::test]
async fn other_clip_selected_fails_with_invalid_id() {
    let mock = MockAdapter::default_arc();
    mock.state.lock().unwrap().launcher.sel = Some((1, 0));
    let adapter = Arc::new(StaleSelection(mock.clone()));
    let (is_error, body) = run(
        adapter,
        "bitwig_clip_note_set",
        json!({ "trackIndex": 0, "slotIndex": 0, "step": 0, "key": 60 }),
    )
    .await;
    assert!(is_error);
    assert_eq!(code(&body), "BITWIG_INVALID_ID");
    assert!(
        !mock.methods_called().contains(&"clip.select".to_string()),
        "no reselect when the cursor already reports the target"
    );
    assert!(mock.state.lock().unwrap().launcher.notes.is_empty());
}

#[tokio::test]
async fn clip_target_needs_both_indices_and_reads_use_the_current_clip() {
    let mock = MockAdapter::default_arc();
    let (_, half) = run(mock.clone(), "bitwig_clip_get", json!({ "trackIndex": 0 })).await;
    assert_eq!(code(&half), "BITWIG_INVALID_ARGUMENT");
    assert_eq!(
        half["error"]["message"],
        "Give both trackIndex and slotIndex, or neither for the currently selected clip"
    );
    let (_, current) = run(mock.clone(), "bitwig_clip_get", json!({})).await;
    assert_eq!(current["clip"]["exists"], false);
    let (is_error, selected) = run(
        mock.clone(),
        "bitwig_clip_select",
        json!({ "trackIndex": 1, "slotIndex": 0 }),
    )
    .await;
    assert!(!is_error, "{selected}");
    assert_eq!(selected["readbackVerified"], true);
    assert_eq!(selected["readback"]["trackIndex"], 1);
    let (_, nothing) = run(
        mock,
        "bitwig_clip_loop_set",
        json!({ "trackIndex": 1, "slotIndex": 0 }),
    )
    .await;
    assert_eq!(code(&nothing), "BITWIG_INVALID_ARGUMENT");
}

#[tokio::test]
async fn step_size_is_reported_as_not_independently_verified() {
    let mock = MockAdapter::default_arc();
    let (is_error, body) = run(
        mock.clone(),
        "bitwig_clip_step_size_set",
        json!({ "stepBeats": 0.5, "clip": "arranger" }),
    )
    .await;
    assert!(!is_error, "{body}");
    assert_eq!(body["stepBeats"], 0.5);
    assert_eq!(body["notesSettled"], true);
    assert_eq!(body["readbackVerified"], false);
    assert_eq!(body["notes"], json!([]));
    let calls = mock.calls.lock().unwrap();
    let (_, params) = calls.iter().find(|(m, _)| m == "clip.setStepSize").unwrap();
    assert_eq!(params.get("clip"), Some(&json!("arranger")));
    assert!(
        calls
            .iter()
            .filter(|(m, _)| m == "clip.notes")
            .all(|(_, p)| p.get("clip") == Some(&json!("arranger")))
    );
}
