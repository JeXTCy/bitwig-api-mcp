//! Track, scene and clip-launcher tools through the MCP handler (port of mcp-ts tracks/scenes/clips).
//! The shared mock lacks track.create/delete, scene.* and clipslot/clip methods; `SlotMock` answers those
//! itself and delegates everything else to `MockAdapter`.
#![allow(deprecated)]

mod common;

use bitwig_mcp_rs::adapter::{AdapterStatus, BitwigAdapter, BoxFuture, BufferedEvent, CallOptions};
use bitwig_mcp_rs::errors::{BitwigError, ErrorCode};
use bitwig_mcp_rs::tools::{Registry, ToolKind, clips, scenes, tracks};
use bitwig_mcp_rs::util::{JsonMap, to_map};
use common::mock::{MockAdapter, MockOptions, MockTrack};
use common::{code, run};
use serde_json::{Value, json};
use std::collections::BTreeMap;
use std::sync::{Arc, Mutex};
use tokio::sync::broadcast;

#[derive(Debug, Clone, Default)]
struct Slot {
    has_content: bool,
    playing: bool,
}

#[derive(Debug)]
struct Extra {
    scenes: Vec<String>,
    /// (track, slot) -> slot state
    slots: BTreeMap<(i64, i64), Slot>,
    created_tracks: usize,
}

/// MockAdapter plus the scene / clip-slot / track create-delete methods.
struct SlotMock {
    inner: Arc<MockAdapter>,
    extra: Mutex<Extra>,
}

impl SlotMock {
    fn new(options: MockOptions) -> Arc<SlotMock> {
        let mut slots = BTreeMap::new();
        slots.insert(
            (0, 0),
            Slot {
                has_content: true,
                playing: false,
            },
        );
        Arc::new(SlotMock {
            inner: MockAdapter::new(options),
            extra: Mutex::new(Extra {
                scenes: vec!["Verse".into(), "Chorus".into()],
                slots,
                created_tracks: 0,
            }),
        })
    }

    fn default_arc() -> Arc<SlotMock> {
        Self::new(MockOptions::default())
    }

    fn methods(&self) -> Vec<String> {
        self.inner.methods_called()
    }

    fn handle(&self, method: &str, p: &JsonMap) -> Option<Result<JsonMap, BitwigError>> {
        let write = !self.inner.options.ignore_writes;
        let int = |k: &str| p.get(k).and_then(Value::as_i64).unwrap_or(-1);
        let text = |k: &str| p.get(k).and_then(Value::as_str).map(String::from);
        let invalid = |m: &str| Err(BitwigError::new(ErrorCode::BitwigInvalidId, m));
        let dispatched = || Ok(to_map(json!({ "dispatched": true })));
        let mut x = self.extra.lock().unwrap();
        let ti = int("trackIndex");
        let track_count = self.inner.state.lock().unwrap().tracks.len() as i64;
        let channel_ok = |ti: i64| {
            let state = self.inner.state.lock().unwrap();
            match state.tracks.get(ti.max(0) as usize).filter(|_| ti >= 0) {
                None => false,
                Some(t) => text("channelId").is_none_or(|ch| ch == t.channel_id),
            }
        };
        Some(match method {
            "track.create" => {
                if write {
                    x.created_tracks += 1;
                    let n = x.created_tracks;
                    let mut state = self.inner.state.lock().unwrap();
                    let track = MockTrack {
                        channel_id: format!("ch-new-{n}"),
                        name: format!("{} {n}", text("type").unwrap_or_default()),
                        ..state.tracks[0].clone()
                    };
                    state.tracks.push(track);
                }
                dispatched()
            }
            "track.delete" => {
                let mut state = self.inner.state.lock().unwrap();
                let ok = state
                    .tracks
                    .get(ti.max(0) as usize)
                    .filter(|_| ti >= 0)
                    .is_some_and(|t| Some(t.channel_id.clone()) == text("channelId"));
                if !ok {
                    return Some(invalid("channelId mismatch"));
                }
                if write {
                    state.tracks.remove(ti as usize);
                }
                dispatched()
            }
            "scene.list" => {
                let scenes: Vec<Value> = x
                    .scenes
                    .iter()
                    .enumerate()
                    .map(|(i, name)| json!({ "sceneIndex": i, "name": name, "clipCount": 0 }))
                    .collect();
                Ok(to_map(
                    json!({ "count": x.scenes.len(), "window": 32, "scenes": scenes }),
                ))
            }
            "scene.create" => {
                if write {
                    let n = x.scenes.len();
                    x.scenes.push(format!("Scene {}", n + 1));
                }
                dispatched()
            }
            "scene.duplicate" | "scene.delete" => {
                let si = int("sceneIndex");
                let Some(name) = x
                    .scenes
                    .get(si.max(0) as usize)
                    .filter(|_| si >= 0)
                    .cloned()
                else {
                    return Some(invalid("No scene at index"));
                };
                if method == "scene.delete" && text("expectedName") != Some(name.clone()) {
                    return Some(invalid("expectedName mismatch"));
                }
                if write {
                    if method == "scene.delete" {
                        x.scenes.remove(si as usize);
                    } else {
                        x.scenes.insert(si as usize + 1, name);
                    }
                }
                dispatched()
            }
            "scene.launch" => {
                let si = int("sceneIndex");
                if write {
                    for ((_, slot), s) in x.slots.iter_mut() {
                        if *slot == si && s.has_content {
                            s.playing = true;
                        }
                    }
                }
                dispatched()
            }
            "scene.rowState" => {
                let si = int("sceneIndex");
                let n = x
                    .slots
                    .iter()
                    .filter(|((_, slot), s)| *slot == si && s.playing)
                    .count();
                Ok(to_map(json!({ "sceneIndex": si, "playingOrQueued": n })))
            }
            "clipslot.list" => {
                if ti < 0 || ti >= track_count {
                    return Some(invalid("No track at index"));
                }
                let slots: Vec<Value> = (0..2)
                    .map(|i| {
                        let s = x.slots.get(&(ti, i)).cloned().unwrap_or_default();
                        json!({ "slotIndex": i, "hasContent": s.has_content, "isPlaying": s.playing,
                            "isPlaybackQueued": false, "isRecording": false, "isStopQueued": false, "name": "", "color": null })
                    })
                    .collect();
                Ok(to_map(json!({ "trackIndex": ti, "slots": slots })))
            }
            "clip.create" | "clip.delete" | "clip.launch" => {
                if !channel_ok(ti) {
                    return Some(invalid("channelId mismatch"));
                }
                let key = (ti, int("slotIndex"));
                let slot = x.slots.entry(key).or_default();
                if method == "clip.create" && slot.has_content {
                    return Some(Err(BitwigError::invalid_argument(
                        "Slot already has content",
                    )));
                }
                if method != "clip.create" && !slot.has_content {
                    return Some(invalid("Slot has no clip"));
                }
                if write {
                    match method {
                        "clip.create" => slot.has_content = true,
                        "clip.delete" => *slot = Slot::default(),
                        _ => slot.playing = true,
                    }
                }
                dispatched()
            }
            "track.stopClips" => {
                if !channel_ok(ti) {
                    return Some(invalid("channelId mismatch"));
                }
                if write {
                    for ((t, _), s) in x.slots.iter_mut() {
                        if *t == ti {
                            s.playing = false;
                        }
                    }
                }
                dispatched()
            }
            _ => return None,
        })
    }
}

impl BitwigAdapter for SlotMock {
    fn call<'a>(
        &'a self,
        method: &'a str,
        params: JsonMap,
        options: CallOptions,
    ) -> BoxFuture<'a, Result<JsonMap, BitwigError>> {
        Box::pin(async move {
            if let Some(result) = self.handle(method, &params) {
                self.inner
                    .calls
                    .lock()
                    .unwrap()
                    .push((method.to_string(), params));
                return result;
            }
            self.inner.call(method, params, options).await
        })
    }
    fn status(&self) -> AdapterStatus {
        self.inner.status()
    }
    fn events(&self, after_event_id: Option<&str>, limit: usize) -> Vec<BufferedEvent> {
        self.inner.events(after_event_id, limit)
    }
    fn subscribe(&self) -> broadcast::Receiver<BufferedEvent> {
        self.inner.subscribe()
    }
}

fn other_project() -> Arc<SlotMock> {
    SlotMock::new(MockOptions {
        project_name: Some("New 1".into()),
        ..Default::default()
    })
}

fn ignoring() -> Arc<SlotMock> {
    SlotMock::new(MockOptions {
        ignore_writes: true,
        ..Default::default()
    })
}

// ---- Registry shape ----

#[test]
fn tool_order_kinds_and_flags_match_typescript() {
    let names = |tools: Vec<bitwig_mcp_rs::tools::ToolDef>| {
        tools
            .into_iter()
            .map(|t| (t.name, t.kind, t.destructive))
            .collect::<Vec<_>>()
    };
    use ToolKind::{Read as R, Write as W};
    let s = |n: &str| n.to_string();
    assert_eq!(
        names(tracks::tools()),
        vec![
            (s("bitwig_track_list"), R, false),
            (s("bitwig_track_get"), R, false),
            (s("bitwig_track_mute"), W, false),
            (s("bitwig_track_solo"), W, false),
            (s("bitwig_track_arm"), W, false),
            (s("bitwig_track_volume_get"), R, false),
            (s("bitwig_track_volume_set"), W, false),
            (s("bitwig_track_pan_get"), R, false),
            (s("bitwig_track_pan_set"), W, false),
            (s("bitwig_track_color_get"), R, false),
            (s("bitwig_track_color_set"), W, false),
            (s("bitwig_track_name_set"), W, false),
            (s("bitwig_track_update"), W, false),
            (s("bitwig_track_create"), W, false),
            (s("bitwig_track_delete"), W, true),
        ]
    );
    assert_eq!(
        names(scenes::tools()),
        vec![
            (s("bitwig_scene_list"), R, false),
            (s("bitwig_scene_create"), W, false),
            (s("bitwig_scene_launch"), W, false),
            (s("bitwig_scene_duplicate"), W, false),
            (s("bitwig_scene_delete"), W, true),
        ]
    );
    assert_eq!(
        names(clips::tools()),
        vec![
            (s("bitwig_track_clip_slots_list"), R, false),
            (s("bitwig_clip_create"), W, false),
            (s("bitwig_clip_delete"), W, true),
            (s("bitwig_clip_launch"), W, false),
            (s("bitwig_clip_stop"), W, false),
        ]
    );
    // All are registered without name clashes.
    let registry = Registry::with_all_tools();
    for name in [
        "bitwig_track_delete",
        "bitwig_scene_delete",
        "bitwig_clip_stop",
    ] {
        assert!(registry.get(name).is_some(), "{name} missing");
    }
}

#[test]
fn capability_metadata_matches_typescript() {
    let all: Vec<_> = tracks::tools()
        .into_iter()
        .chain(scenes::tools())
        .chain(clips::tools())
        .collect();
    let get = |n: &str| all.iter().find(|t| t.name == n).unwrap().capability.clone();
    let volume_get = get("bitwig_track_volume_get");
    assert_eq!(volume_get.area, "tracks");
    assert_eq!(
        volume_get.bitwig_methods,
        vec![
            "ControllerHost.createMainTrackBank(int,int,int)",
            "Bank.getItemAt(int)",
            "Channel.volume()",
            "RangedValue.get()",
            "RangedValue.displayedValue()"
        ]
    );
    assert!(volume_get.events && !volume_get.write);
    let mute = get("bitwig_track_mute");
    assert!(mute.write && mute.readback && mute.events);
    let color_set = get("bitwig_track_color_set");
    assert!(color_set.write && color_set.readback && !color_set.events);
    assert_eq!(get("bitwig_track_create").limitations.len(), 1);
    assert!(
        get("bitwig_track_create").limitations[0].starts_with("The API call returns no handle")
    );
    assert_eq!(get("bitwig_scene_list").area, "scenes");
    assert_eq!(
        get("bitwig_scene_list").bitwig_types,
        vec!["SceneBank", "Scene", "Project"]
    );
    assert_eq!(get("bitwig_clip_stop").area, "clip-launcher");
    assert!(get("bitwig_clip_delete").limitations[0].starts_with("Slots are addressed"));
    // Scene launch takes a bare `confirm: true` literal (no description), like the TS schema.
    let launch = all
        .iter()
        .find(|t| t.name == "bitwig_scene_launch")
        .unwrap();
    assert_eq!(
        launch.input["properties"]["confirm"],
        json!({ "type": "boolean", "const": true })
    );
    assert_eq!(launch.input["required"], json!(["sceneIndex", "confirm"]));
    let mute_def = all.iter().find(|t| t.name == "bitwig_track_mute").unwrap();
    assert_eq!(
        mute_def.description,
        "Set track mute on one track and verify by independent track readback. "
    );
}

// ---- Tracks ----

#[tokio::test]
async fn track_reads_return_observed_state() {
    let m = SlotMock::default_arc();
    let (err, list) = run(m.clone(), "bitwig_track_list", json!({})).await;
    assert!(!err, "{list}");
    assert_eq!(list["ok"], true);
    assert_eq!(list["count"], 2);
    assert_eq!(list["tracks"][1]["channelId"], "ch-b");

    let (err, one) = run(m.clone(), "bitwig_track_get", json!({ "trackIndex": 0 })).await;
    assert!(!err);
    assert_eq!(one["track"]["name"], "Synth");

    let (_, missing) = run(m.clone(), "bitwig_track_get", json!({ "trackIndex": 9 })).await;
    assert_eq!(code(&missing), "BITWIG_INVALID_ID");

    let (err, vol) = run(
        m.clone(),
        "bitwig_track_volume_get",
        json!({ "trackIndex": 0 }),
    )
    .await;
    assert!(!err);
    assert_eq!(
        vol,
        json!({ "ok": true, "trackId": "track-0", "trackIndex": 0, "channelId": "ch-a", "volume": 0.79, "volumeDisplay": "0.0 dB" })
    );
    let (_, pan) = run(
        m.clone(),
        "bitwig_track_pan_get",
        json!({ "trackIndex": 1 }),
    )
    .await;
    assert_eq!(pan["pan"], 0.5);
    assert_eq!(pan["panDisplay"], "C");
    let (_, color) = run(
        m.clone(),
        "bitwig_track_color_get",
        json!({ "trackIndex": 0 }),
    )
    .await;
    assert_eq!(
        color["color"],
        json!({ "red": 1.0, "green": 0.0, "blue": 0.0 })
    );
    assert!(color.get("colorDisplay").is_none());
}

#[tokio::test]
async fn track_field_writes_are_confirmed_by_readback() {
    let m = SlotMock::default_arc();
    let (err, mute) = run(
        m.clone(),
        "bitwig_track_mute",
        json!({ "trackIndex": 1, "channelId": "ch-b", "value": true }),
    )
    .await;
    assert!(!err, "{mute}");
    assert_eq!(mute["readbackVerified"], true);
    assert_eq!(
        mute["mutation"],
        json!({ "trackId": "track-1", "trackIndex": 1, "mute": true })
    );
    assert_eq!(mute["readback"]["mute"], true);
    let methods = m.methods();
    let set = methods.iter().rposition(|x| x == "track.set").unwrap();
    assert!(methods[set + 1..].contains(&"track.get".to_string()));

    for (tool, value, field) in [
        ("bitwig_track_solo", json!(true), "solo"),
        ("bitwig_track_arm", json!(true), "arm"),
        ("bitwig_track_volume_set", json!(0.25), "volume"),
        ("bitwig_track_pan_set", json!(0.75), "pan"),
    ] {
        let (err, body) = run(m.clone(), tool, json!({ "trackIndex": 0, "value": value })).await;
        assert!(!err, "{tool}: {body}");
        assert_eq!(body["readback"][field], value);
    }

    let (err, color) = run(
        m.clone(),
        "bitwig_track_color_set",
        json!({ "trackIndex": 0, "color": { "red": 0.1, "green": 0.2, "blue": 0.3 } }),
    )
    .await;
    assert!(!err, "{color}");
    assert_eq!(color["readback"]["color"]["blue"], 0.3);

    let (err, rename) = run(
        m.clone(),
        "bitwig_track_name_set",
        json!({ "trackIndex": 0, "channelId": "ch-a", "name": "Bass", "confirm": true }),
    )
    .await;
    assert!(!err, "{rename}");
    assert_eq!(rename["readback"]["name"], "Bass");
}

#[tokio::test]
async fn track_field_write_failures() {
    // Wrong channelId guard.
    let (_, wrong) = run(
        SlotMock::default_arc(),
        "bitwig_track_mute",
        json!({ "trackIndex": 0, "channelId": "other", "value": true }),
    )
    .await;
    assert_eq!(code(&wrong), "BITWIG_INVALID_ID");
    // Failed readback is an error, never success.
    let (err, body) = run(
        ignoring(),
        "bitwig_track_mute",
        json!({ "trackIndex": 1, "value": true }),
    )
    .await;
    assert!(err);
    assert_eq!(body["ok"], false);
    assert_eq!(code(&body), "BITWIG_READBACK_FAILED");
    assert_eq!(body["error"]["details"]["readbackVerified"], false);
    // Outside "MCP TEST" projects nothing is written.
    let other = other_project();
    let (_, denied) = run(
        other.clone(),
        "bitwig_track_volume_set",
        json!({ "trackIndex": 0, "value": 0.3 }),
    )
    .await;
    assert_eq!(code(&denied), "BITWIG_PERMISSION_DENIED");
    assert!(!other.methods().contains(&"track.set".to_string()));
    // Rename needs confirm; out-of-range values are rejected before any bridge call.
    let m = SlotMock::default_arc();
    let (err, no_confirm) = run(
        m.clone(),
        "bitwig_track_name_set",
        json!({ "trackIndex": 0, "name": "X" }),
    )
    .await;
    assert!(err);
    assert_eq!(code(&no_confirm), "BITWIG_INVALID_ARGUMENT");
    let (_, too_loud) = run(
        m.clone(),
        "bitwig_track_volume_set",
        json!({ "trackIndex": 0, "value": 1.5 }),
    )
    .await;
    assert_eq!(code(&too_loud), "BITWIG_INVALID_ARGUMENT");
    assert_eq!(m.methods().len(), 0);
}

#[tokio::test]
async fn track_update_applies_fields_in_order() {
    let m = SlotMock::default_arc();
    let (err, body) = run(
        m.clone(),
        "bitwig_track_update",
        json!({ "trackIndex": 0, "channelId": "ch-a", "name": "Lead", "mute": true, "pan": 0.25, "confirm": true }),
    )
    .await;
    assert!(!err, "{body}");
    assert_eq!(body["trackId"], "track-0");
    assert_eq!(body["readbackVerified"], true);
    let fields: Vec<&str> = body["applied"]
        .as_array()
        .unwrap()
        .iter()
        .map(|a| a["field"].as_str().unwrap())
        .collect();
    assert_eq!(fields, vec!["mute", "pan", "name"]);
    assert_eq!(body["applied"][2]["readback"]["name"], "Lead");

    let (_, empty) = run(
        m.clone(),
        "bitwig_track_update",
        json!({ "trackIndex": 0, "confirm": true }),
    )
    .await;
    assert_eq!(code(&empty), "BITWIG_INVALID_ARGUMENT");
    assert_eq!(
        empty["error"]["message"],
        "Give at least one field to update"
    );

    let (_, failed) = run(
        ignoring(),
        "bitwig_track_update",
        json!({ "trackIndex": 0, "solo": true, "arm": true, "confirm": true }),
    )
    .await;
    assert_eq!(code(&failed), "BITWIG_READBACK_FAILED");
    assert!(
        failed["error"]["message"]
            .as_str()
            .unwrap()
            .starts_with("solo: ")
    );
    assert_eq!(failed["error"]["details"]["failedField"], "solo");
    assert_eq!(failed["error"]["details"]["applied"], json!([]));
    assert_eq!(failed["error"]["details"]["readbackVerified"], false);
}

#[tokio::test]
async fn track_create_and_delete_are_verified() {
    let m = SlotMock::default_arc();
    let (err, created) = run(
        m.clone(),
        "bitwig_track_create",
        json!({ "type": "audio", "position": -1, "confirm": true }),
    )
    .await;
    assert!(!err, "{created}");
    assert_eq!(
        created["mutation"],
        json!({ "type": "audio", "position": -1 })
    );
    assert_eq!(created["readback"], json!({ "count": 3, "countBefore": 2 }));

    let (_, bad_type) = run(
        m.clone(),
        "bitwig_track_create",
        json!({ "type": "midi", "position": 0, "confirm": true }),
    )
    .await;
    assert_eq!(code(&bad_type), "BITWIG_INVALID_ARGUMENT");

    let (err, no_confirm) = run(
        m.clone(),
        "bitwig_track_delete",
        json!({ "trackIndex": 0, "channelId": "ch-a" }),
    )
    .await;
    assert!(err);
    assert_eq!(code(&no_confirm), "BITWIG_INVALID_ARGUMENT");
    let (_, wrong) = run(
        m.clone(),
        "bitwig_track_delete",
        json!({ "trackIndex": 0, "channelId": "ch-b", "confirm": true }),
    )
    .await;
    assert_eq!(code(&wrong), "BITWIG_INVALID_ID");

    let (err, deleted) = run(
        m.clone(),
        "bitwig_track_delete",
        json!({ "trackIndex": 0, "channelId": "ch-a", "confirm": true }),
    )
    .await;
    assert!(!err, "{deleted}");
    assert_eq!(
        deleted["mutation"],
        json!({ "trackId": "track-0", "channelId": "ch-a", "deleted": true })
    );
    assert_eq!(
        deleted["readback"],
        json!({ "count": 2, "channelIdStillPresent": false })
    );

    let (_, denied) = run(
        other_project(),
        "bitwig_track_create",
        json!({ "type": "instrument", "position": 0, "confirm": true }),
    )
    .await;
    assert_eq!(code(&denied), "BITWIG_PERMISSION_DENIED");

    let (_, unchanged) = run(
        ignoring(),
        "bitwig_track_create",
        json!({ "type": "effect", "position": 0, "confirm": true }),
    )
    .await;
    assert_eq!(code(&unchanged), "BITWIG_READBACK_FAILED");
}

// ---- Scenes ----

#[tokio::test]
async fn scene_tools_verify_by_count_and_row_state() {
    let m = SlotMock::default_arc();
    let (err, list) = run(m.clone(), "bitwig_scene_list", json!({})).await;
    assert!(!err);
    assert_eq!(list["ok"], true);
    assert_eq!(list["count"], 2);

    let (err, created) = run(m.clone(), "bitwig_scene_create", json!({ "confirm": true })).await;
    assert!(!err, "{created}");
    assert_eq!(created["mutation"], json!({ "createScene": true }));
    assert_eq!(created["readback"], json!({ "count": 3, "countBefore": 2 }));

    let (err, dup) = run(
        m.clone(),
        "bitwig_scene_duplicate",
        json!({ "sceneIndex": 0, "confirm": true }),
    )
    .await;
    assert!(!err, "{dup}");
    assert_eq!(dup["readback"]["count"], 4);

    let (err, launched) = run(
        m.clone(),
        "bitwig_scene_launch",
        json!({ "sceneIndex": 0, "confirm": true }),
    )
    .await;
    assert!(!err, "{launched}");
    assert_eq!(
        launched["mutation"],
        json!({ "sceneIndex": 0, "launched": true })
    );
    assert_eq!(launched["readback"]["playingOrQueued"], 1);

    let (_, mismatch) = run(
        m.clone(),
        "bitwig_scene_delete",
        json!({ "sceneIndex": 1, "expectedName": "Chorus", "confirm": true }),
    )
    .await;
    assert_eq!(code(&mismatch), "BITWIG_INVALID_ID");
    let (err, deleted) = run(
        m.clone(),
        "bitwig_scene_delete",
        json!({ "sceneIndex": 1, "expectedName": "Verse", "confirm": true }),
    )
    .await;
    assert!(!err, "{deleted}");
    assert_eq!(
        deleted["mutation"],
        json!({ "sceneIndex": 1, "deleted": "Verse" })
    );
    assert_eq!(deleted["readback"], json!({ "count": 3, "countBefore": 4 }));
}

#[tokio::test]
async fn scene_tool_failures() {
    let m = SlotMock::default_arc();
    // A scene row without clips has nothing playing: readback fails.
    let (_, empty_row) = run(
        m.clone(),
        "bitwig_scene_launch",
        json!({ "sceneIndex": 1, "confirm": true }),
    )
    .await;
    assert_eq!(code(&empty_row), "BITWIG_READBACK_FAILED");
    let (_, no_confirm) = run(m.clone(), "bitwig_scene_launch", json!({ "sceneIndex": 0 })).await;
    assert_eq!(code(&no_confirm), "BITWIG_INVALID_ARGUMENT");
    let (_, no_name) = run(
        m.clone(),
        "bitwig_scene_delete",
        json!({ "sceneIndex": 0, "confirm": true }),
    )
    .await;
    assert_eq!(code(&no_name), "BITWIG_INVALID_ARGUMENT");
    let (_, out_of_window) = run(
        m.clone(),
        "bitwig_scene_duplicate",
        json!({ "sceneIndex": 32, "confirm": true }),
    )
    .await;
    assert_eq!(code(&out_of_window), "BITWIG_INVALID_ARGUMENT");

    let other = other_project();
    for (tool, args) in [
        ("bitwig_scene_create", json!({ "confirm": true })),
        (
            "bitwig_scene_launch",
            json!({ "sceneIndex": 0, "confirm": true }),
        ),
        (
            "bitwig_scene_delete",
            json!({ "sceneIndex": 0, "expectedName": "Verse", "confirm": true }),
        ),
    ] {
        let (_, denied) = run(other.clone(), tool, args).await;
        assert_eq!(code(&denied), "BITWIG_PERMISSION_DENIED", "{tool}");
    }
    assert!(
        !other
            .methods()
            .iter()
            .any(|x| x == "scene.create" || x == "scene.launch" || x == "scene.delete")
    );

    let (_, unchanged) = run(
        ignoring(),
        "bitwig_scene_create",
        json!({ "confirm": true }),
    )
    .await;
    assert_eq!(code(&unchanged), "BITWIG_READBACK_FAILED");
    assert_eq!(unchanged["error"]["details"]["readback"]["countBefore"], 2);
}

// ---- Clips ----

#[tokio::test]
async fn clip_tools_are_verified_by_slot_readback() {
    let m = SlotMock::default_arc();
    let (err, slots) = run(
        m.clone(),
        "bitwig_track_clip_slots_list",
        json!({ "trackIndex": 0 }),
    )
    .await;
    assert!(!err);
    assert_eq!(slots["slots"][0]["hasContent"], true);
    assert_eq!(slots["slots"][1]["hasContent"], false);

    let (err, created) = run(
        m.clone(),
        "bitwig_clip_create",
        json!({ "trackIndex": 0, "slotIndex": 1, "channelId": "ch-a", "lengthBeats": 8, "confirm": true }),
    )
    .await;
    assert!(!err, "{created}");
    assert_eq!(
        created["mutation"],
        json!({ "trackIndex": 0, "slotIndex": 1, "channelId": "ch-a", "lengthBeats": 8 })
    );
    assert_eq!(created["readback"]["slotIndex"], 1);
    assert_eq!(created["readback"]["hasContent"], true);

    let (err, launched) = run(
        m.clone(),
        "bitwig_clip_launch",
        json!({ "trackIndex": 0, "slotIndex": 1 }),
    )
    .await;
    assert!(!err, "{launched}");
    assert_eq!(
        launched["mutation"],
        json!({ "trackIndex": 0, "slotIndex": 1, "launched": true })
    );
    assert_eq!(launched["readback"]["isPlaying"], true);

    let (err, stopped) = run(
        m.clone(),
        "bitwig_clip_stop",
        json!({ "trackIndex": 0, "channelId": "ch-a" }),
    )
    .await;
    assert!(!err, "{stopped}");
    assert_eq!(
        stopped["mutation"],
        json!({ "trackIndex": 0, "stopped": true })
    );
    assert_eq!(stopped["readback"]["slots"][1]["isPlaying"], false);

    let (err, deleted) = run(
        m.clone(),
        "bitwig_clip_delete",
        json!({ "trackIndex": 0, "slotIndex": 1, "confirm": true }),
    )
    .await;
    assert!(!err, "{deleted}");
    assert_eq!(
        deleted["mutation"],
        json!({ "trackIndex": 0, "slotIndex": 1, "deleted": true })
    );
    assert_eq!(deleted["readback"]["hasContent"], false);
    let methods = m.methods();
    let del = methods.iter().rposition(|x| x == "clip.delete").unwrap();
    assert!(methods[del + 1..].contains(&"clipslot.list".to_string()));
}

#[tokio::test]
async fn clip_tool_failures() {
    let m = SlotMock::default_arc();
    let (err, no_confirm) = run(
        m.clone(),
        "bitwig_clip_delete",
        json!({ "trackIndex": 0, "slotIndex": 0 }),
    )
    .await;
    assert!(err);
    assert_eq!(code(&no_confirm), "BITWIG_INVALID_ARGUMENT");
    let (_, wrong) = run(
        m.clone(),
        "bitwig_clip_launch",
        json!({ "trackIndex": 0, "slotIndex": 0, "channelId": "ch-b" }),
    )
    .await;
    assert_eq!(code(&wrong), "BITWIG_INVALID_ID");
    let (_, occupied) = run(
        m.clone(),
        "bitwig_clip_create",
        json!({ "trackIndex": 0, "slotIndex": 0, "lengthBeats": 4, "confirm": true }),
    )
    .await;
    assert_eq!(code(&occupied), "BITWIG_INVALID_ARGUMENT");
    let (_, zero_length) = run(
        m.clone(),
        "bitwig_clip_create",
        json!({ "trackIndex": 0, "slotIndex": 1, "lengthBeats": 0, "confirm": true }),
    )
    .await;
    assert_eq!(code(&zero_length), "BITWIG_INVALID_ARGUMENT");
    let (_, missing_track) = run(
        m.clone(),
        "bitwig_track_clip_slots_list",
        json!({ "trackIndex": 7 }),
    )
    .await;
    assert_eq!(code(&missing_track), "BITWIG_INVALID_ID");

    let (_, denied) = run(
        other_project(),
        "bitwig_clip_stop",
        json!({ "trackIndex": 0 }),
    )
    .await;
    assert_eq!(code(&denied), "BITWIG_PERMISSION_DENIED");

    let (_, unchanged) = run(
        ignoring(),
        "bitwig_clip_launch",
        json!({ "trackIndex": 0, "slotIndex": 0 }),
    )
    .await;
    assert_eq!(code(&unchanged), "BITWIG_READBACK_FAILED");
    assert_eq!(unchanged["error"]["details"]["readbackVerified"], false);
}
