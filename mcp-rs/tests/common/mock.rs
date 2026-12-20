//! TEST-ONLY in-memory Bitwig adapter (port of mcp-ts/tests/mock-adapter.ts). Never used by the server binary.
//! A green test with this adapter proves the server logic, not a live Bitwig connection.
#![allow(dead_code)]

use bitwig_mcp_rs::adapter::{
    AdapterStatus, BitwigAdapter, BitwigHostInfo, BoxFuture, BufferedEvent, CallOptions,
    ConnectionState,
};
use bitwig_mcp_rs::errors::{BitwigError, ErrorCode};
use bitwig_mcp_rs::util::{JsonMap, now_ms, to_map};
use serde_json::{Value, json};
use std::collections::BTreeMap;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tokio::sync::broadcast;

#[derive(Debug, Clone, Default)]
pub struct MockOptions {
    pub project_name: Option<String>,
    /// Mutations are acknowledged but the state never changes (readback must fail).
    pub ignore_writes: bool,
    /// Methods that never answer (simulates a stuck host).
    pub hang_methods: Vec<String>,
    /// false = bridge down.
    pub disconnected: bool,
}

#[derive(Debug, Clone)]
pub struct MockTrack {
    pub channel_id: String,
    pub name: String,
    pub mute: bool,
    pub solo: bool,
    pub arm: bool,
    pub volume: f64,
    pub pan: f64,
    pub color: (f64, f64, f64),
}

#[derive(Debug, Clone)]
pub struct MockParam {
    pub name: String,
    pub value: f64,
    pub default_value: f64,
}

#[derive(Debug, Clone)]
pub struct MockDevice {
    pub name: String,
    pub enabled: bool,
    pub params: Vec<MockParam>,
}

#[derive(Debug, Clone, PartialEq)]
pub struct MockNote {
    pub channel: i64,
    pub step: i64,
    pub key: i64,
    pub velocity: f64,
    pub duration_beats: f64,
    pub muted: bool,
}

#[derive(Debug, Clone)]
pub struct ClipView {
    pub sel: Option<(i64, i64)>,
    pub notes: BTreeMap<String, MockNote>,
    pub loop_state: JsonMap,
}

#[derive(Debug, Clone)]
pub struct MockState {
    pub transport: JsonMap,
    pub tracks: Vec<MockTrack>,
    pub sends: Vec<Vec<f64>>,
    pub master: JsonMap,
    pub crossfade: f64,
    pub markers: Vec<(String, f64)>,
    pub devices: Vec<Vec<MockDevice>>,
    /// (track, device, page)
    pub cursor: (i64, i64, i64),
    pub launcher: ClipView,
    /// Arranger clip "selected by the user" (the API cannot select one).
    pub arranger: ClipView,
    pub monitor: Vec<String>,
}

impl Default for MockState {
    fn default() -> Self {
        let track = |id: &str, name: &str, color| MockTrack {
            channel_id: id.into(),
            name: name.into(),
            mute: false,
            solo: false,
            arm: false,
            volume: 0.79,
            pan: 0.5,
            color,
        };
        MockState {
            transport: to_map(
                json!({ "isPlaying": false, "isRecording": false, "tempoBpm": 120, "positionBeats": 0, "playPositionBeats": 0,
                "loopEnabled": false, "loopStartBeats": 0, "loopDurationBeats": 16, "metronomeEnabled": false, "timeSignature": "4/4" }),
            ),
            tracks: vec![
                track("ch-a", "Synth", (1.0, 0.0, 0.0)),
                track("ch-b", "Drums", (0.0, 1.0, 0.0)),
            ],
            sends: vec![vec![0.0, 0.5], vec![0.0, 0.0]],
            master: to_map(json!({ "mute": false, "volume": 0.7, "pan": 0.5 })),
            crossfade: 0.5,
            markers: vec![("Intro".into(), 0.0)],
            devices: vec![
                vec![
                    MockDevice {
                        name: "Polysynth".into(),
                        enabled: true,
                        params: vec![
                            MockParam {
                                name: "Cutoff".into(),
                                value: 0.5,
                                default_value: 0.5,
                            },
                            MockParam {
                                name: "Reso".into(),
                                value: 0.2,
                                default_value: 0.0,
                            },
                        ],
                    },
                    MockDevice {
                        name: "EQ+".into(),
                        enabled: true,
                        params: vec![],
                    },
                ],
                vec![],
            ],
            cursor: (0, -1, 0),
            launcher: ClipView {
                sel: None,
                notes: BTreeMap::new(),
                loop_state: to_map(
                    json!({ "loopStartBeats": 0, "loopLengthBeats": 4, "loopEnabled": true }),
                ),
            },
            arranger: ClipView {
                sel: None,
                notes: BTreeMap::new(),
                loop_state: to_map(
                    json!({ "loopStartBeats": 0, "loopLengthBeats": 8, "loopEnabled": false }),
                ),
            },
            monitor: vec!["OFF".into(), "AUTO".into(), "OFF".into()],
        }
    }
}

pub struct MockAdapter {
    pub options: MockOptions,
    pub state: Mutex<MockState>,
    pub calls: Mutex<Vec<(String, JsonMap)>>,
    emitted: Mutex<Vec<BufferedEvent>>,
    tx: broadcast::Sender<BufferedEvent>,
}

impl MockAdapter {
    pub fn new(options: MockOptions) -> Arc<MockAdapter> {
        let (tx, _) = broadcast::channel(256);
        Arc::new(MockAdapter {
            options,
            state: Mutex::new(MockState::default()),
            calls: Mutex::new(vec![]),
            emitted: Mutex::new(vec![]),
            tx,
        })
    }

    pub fn default_arc() -> Arc<MockAdapter> {
        Self::new(MockOptions::default())
    }

    pub fn call_count(&self) -> usize {
        self.calls.lock().unwrap().len()
    }

    pub fn methods_called(&self) -> Vec<String> {
        self.calls
            .lock()
            .unwrap()
            .iter()
            .map(|(m, _)| m.clone())
            .collect()
    }

    /// Number of live event receivers (sessions that subscribed).
    pub fn listener_count(&self) -> usize {
        self.tx.receiver_count()
    }

    /// Behaves like an event arriving from the extension.
    pub fn emit(&self, event: &str, data: Value) -> BufferedEvent {
        let mut emitted = self.emitted.lock().unwrap();
        let e = BufferedEvent {
            event_id: format!("ev-{}", emitted.len() + 1),
            event: event.into(),
            timestamp: now_ms(),
            data: to_map(data),
        };
        emitted.push(e.clone());
        let _ = self.tx.send(e.clone());
        e
    }

    fn handle(&self, method: &str, p: &JsonMap) -> Result<JsonMap, BitwigError> {
        let write = !self.options.ignore_writes;
        let mut s = self.state.lock().unwrap();
        let int = |k: &str| p.get(k).and_then(Value::as_i64).unwrap_or(-1);
        let num = |k: &str| p.get(k).and_then(Value::as_f64).unwrap_or(0.0);
        let text = |k: &str| p.get(k).and_then(Value::as_str).map(String::from);
        let invalid = |m: &str| BitwigError::new(ErrorCode::BitwigInvalidId, m);
        let ti = int("trackIndex");
        let check_track = |s: &MockState| -> Result<usize, BitwigError> {
            let t = s
                .tracks
                .get(ti.max(0) as usize)
                .filter(|_| ti >= 0)
                .ok_or_else(|| invalid(&format!("No track at index {ti}")))?;
            if let Some(ch) = text("channelId")
                && ch != t.channel_id
            {
                return Err(invalid("channelId mismatch"));
            }
            Ok(ti as usize)
        };
        let dispatched = || Ok(to_map(json!({ "dispatched": true })));
        let result = match method {
            "host.ping" => to_map(json!({ "ok": true })),
            "host.info" => to_map(
                json!({ "apiVersion": 25, "hostVersion": "mock", "hostProduct": "Mock", "extensionVersion": "0.1.0", "protocolVersion": 1 }),
            ),
            "project.get" => to_map(
                json!({ "projectName": self.options.project_name.clone().unwrap_or_else(|| "MCP TEST mock".into()), "isModified": false, "hasActiveEngine": true }),
            ),
            "transport.get" => {
                let mut t = s.transport.clone();
                t.insert("crossfade".into(), json!(s.crossfade));
                t.insert("crossfadeDisplay".into(), json!("C"));
                t
            }
            "transport.setPosition" => {
                if write {
                    s.transport
                        .insert("positionBeats".into(), json!(num("beats")));
                }
                return dispatched();
            }
            "transport.setTempo" => {
                if write {
                    s.transport.insert("tempoBpm".into(), json!(num("bpm")));
                }
                return dispatched();
            }
            "transport.setMetronome" => {
                if write {
                    s.transport.insert(
                        "metronomeEnabled".into(),
                        p.get("enabled").cloned().unwrap_or(Value::Null),
                    );
                }
                return dispatched();
            }
            "transport.setLoop" => {
                if write {
                    for (src, dst) in [
                        ("enabled", "loopEnabled"),
                        ("startBeats", "loopStartBeats"),
                        ("durationBeats", "loopDurationBeats"),
                    ] {
                        if let Some(v) = p.get(src) {
                            s.transport.insert(dst.into(), v.clone());
                        }
                    }
                }
                return dispatched();
            }
            "transport.play" | "transport.stop" => {
                if write {
                    s.transport
                        .insert("isPlaying".into(), json!(method == "transport.play"));
                }
                return dispatched();
            }
            "transport.record" => {
                if write {
                    let rec = s.transport.get("isRecording") == Some(&Value::Bool(true));
                    s.transport.insert("isRecording".into(), json!(!rec));
                    s.transport.insert("isPlaying".into(), json!(true));
                }
                return dispatched();
            }
            "send.list" => {
                check_track(&s)?;
                let row = s.sends.get(ti as usize).cloned().unwrap_or_default();
                let sends: Vec<Value> =
                    row.iter().enumerate().map(|(i, v)| json!({ "sendIndex": i, "name": format!("FX {}", i + 1), "value": v, "display": "x", "enabled": true })).collect();
                to_map(json!({ "trackIndex": ti, "sends": sends }))
            }
            "send.set" => {
                check_track(&s)?;
                let si = int("sendIndex");
                let value = num("value");
                let slot = s
                    .sends
                    .get_mut(ti as usize)
                    .and_then(|row| row.get_mut(si.max(0) as usize).filter(|_| si >= 0))
                    .ok_or_else(|| invalid("no send"))?;
                if write {
                    *slot = value;
                }
                return dispatched();
            }
            "master.get" => {
                let mut m = to_map(json!({ "id": "master", "exists": true, "name": "Master" }));
                for (k, v) in s.master.clone() {
                    m.insert(k, v);
                }
                m.insert("volumeDisplay".into(), json!("x"));
                m.insert("panDisplay".into(), json!("x"));
                m
            }
            "master.set" => {
                if write && let Some(field) = text("field") {
                    s.master
                        .insert(field, p.get("value").cloned().unwrap_or(Value::Null));
                }
                return dispatched();
            }
            "crossfade.set" => {
                if write {
                    s.crossfade = num("value");
                }
                return dispatched();
            }
            "return.list" => to_map(
                json!({ "count": 1, "window": 8, "returns": [{ "id": "return-0", "exists": true, "name": "FX 1", "mute": false, "solo": false, "volume": 0.7, "pan": 0.5 }] }),
            ),
            "marker.list" => {
                let mut sorted = s.markers.clone();
                sorted.sort_by(|a, b| a.1.total_cmp(&b.1));
                let markers: Vec<Value> = sorted
                    .iter()
                    .enumerate()
                    .map(|(i, (n, b))| json!({ "markerIndex": i, "name": n, "positionBeats": b }))
                    .collect();
                to_map(json!({ "count": sorted.len(), "window": 64, "markers": markers }))
            }
            "marker.create" => {
                if write {
                    let pos = s
                        .transport
                        .get("positionBeats")
                        .and_then(Value::as_f64)
                        .unwrap_or(0.0);
                    let name = format!("Marker {}", s.markers.len() + 1);
                    s.markers.push((name, pos));
                }
                return dispatched();
            }
            "marker.rename" | "marker.move" | "marker.delete" => {
                let mut sorted: Vec<usize> = (0..s.markers.len()).collect();
                sorted.sort_by(|a, b| s.markers[*a].1.total_cmp(&s.markers[*b].1));
                let mi = int("markerIndex");
                let idx = *sorted
                    .get(mi.max(0) as usize)
                    .filter(|_| mi >= 0)
                    .ok_or_else(|| invalid("no marker"))?;
                if let Some(expected) = text("expectedName")
                    && expected != s.markers[idx].0
                {
                    return Err(invalid("name mismatch"));
                }
                if write {
                    match method {
                        "marker.rename" => s.markers[idx].0 = text("name").unwrap_or_default(),
                        "marker.move" => s.markers[idx].1 = num("beats"),
                        _ => {
                            s.markers.remove(idx);
                        }
                    }
                }
                return dispatched();
            }
            "device.list" => {
                let t = s
                    .tracks
                    .get(ti.max(0) as usize)
                    .filter(|_| ti >= 0)
                    .ok_or_else(|| invalid("no track"))?;
                let list = s.devices.get(ti as usize).cloned().unwrap_or_default();
                let devices: Vec<Value> = list
                    .iter()
                    .enumerate()
                    .map(|(i, d)| json!({ "deviceIndex": i, "exists": true, "name": d.name, "position": i, "enabled": d.enabled, "isPlugin": false, "deviceType": "instrument", "presetName": "" }))
                    .collect();
                to_map(
                    json!({ "trackIndex": ti, "channelId": t.channel_id, "count": list.len(), "window": 8, "devices": devices }),
                )
            }
            "device.setEnabled" | "cursor.selectDevice" => {
                let di = int("deviceIndex");
                let cursor_track = s.cursor.0;
                let d = s
                    .devices
                    .get_mut(ti.max(0) as usize)
                    .and_then(|l| l.get_mut(di.max(0) as usize))
                    .filter(|_| ti >= 0 && di >= 0)
                    .ok_or_else(|| invalid("no device"))?;
                if let Some(expected) = text("expectedName")
                    && expected != d.name
                {
                    return Err(invalid("name differs"));
                }
                if write {
                    if method == "device.setEnabled" {
                        d.enabled = p
                            .get("enabled")
                            .and_then(Value::as_bool)
                            .unwrap_or(d.enabled);
                    } else if cursor_track == ti {
                        s.cursor.1 = di;
                    }
                }
                return dispatched();
            }
            "device.insertFile" => {
                let list = s
                    .devices
                    .get_mut(ti.max(0) as usize)
                    .filter(|_| ti >= 0)
                    .ok_or_else(|| invalid("no track"))?;
                if write {
                    list.push(MockDevice {
                        name: "Preset Device".into(),
                        enabled: true,
                        params: vec![],
                    });
                }
                return dispatched();
            }
            "device.delete" => {
                let di = int("deviceIndex");
                let expected = text("expectedName");
                let list = s
                    .devices
                    .get_mut(ti.max(0) as usize)
                    .filter(|_| ti >= 0)
                    .ok_or_else(|| invalid("no such device"))?;
                let ok = list
                    .get(di.max(0) as usize)
                    .filter(|_| di >= 0)
                    .is_some_and(|d| Some(d.name.clone()) == expected);
                if !ok {
                    return Err(invalid("no such device"));
                }
                if write {
                    list.remove(di as usize);
                }
                return dispatched();
            }
            "scene.delete" => return dispatched(),
            "clip.select" => {
                if int("slotIndex") != 0 {
                    return Err(invalid("Slot has no clip"));
                }
                if write {
                    s.launcher.sel = Some((ti, int("slotIndex")));
                }
                return dispatched();
            }
            "clip.get" | "clip.notes" => {
                let arranger = text("clip").as_deref() == Some("arranger");
                let v = if arranger { &s.arranger } else { &s.launcher };
                let mut base = to_map(
                    json!({ "clip": if arranger { "arranger" } else { "launcher" }, "exists": v.sel.is_some(), "trackIndex": v.sel.map_or(-1, |x| x.0) }),
                );
                if !arranger {
                    base.insert("slotIndex".into(), json!(v.sel.map_or(-1, |x| x.1)));
                }
                for (k, val) in v.loop_state.clone() {
                    base.insert(k, val);
                }
                base.insert("stepBeats".into(), json!(0.25));
                base.insert("noteCount".into(), json!(v.notes.len()));
                if method == "clip.notes" {
                    let notes: Vec<Value> = v
                        .notes
                        .values()
                        .map(|n| json!({ "channel": n.channel, "step": n.step, "key": n.key, "velocity": n.velocity, "durationBeats": n.duration_beats, "muted": n.muted }))
                        .collect();
                    base.insert("notes".into(), Value::Array(notes));
                }
                base
            }
            "clip.setStepSize" => return dispatched(),
            "clip.noteSet" | "clip.noteClear" | "clip.noteUpdate" | "clip.notesClear"
            | "clip.setLoop" => {
                let arranger = text("clip").as_deref() == Some("arranger");
                let v = if arranger {
                    &mut s.arranger
                } else {
                    &mut s.launcher
                };
                let selected = v
                    .sel
                    .is_some_and(|(t, slot)| t == ti && (arranger || slot == int("slotIndex")));
                if !selected {
                    return Err(invalid("other clip selected"));
                }
                let key = format!(
                    "{}:{}:{}",
                    p.get("channel").map(Value::to_string).unwrap_or_default(),
                    p.get("step").map(Value::to_string).unwrap_or_default(),
                    p.get("key").map(Value::to_string).unwrap_or_default()
                );
                if !write {
                    return dispatched();
                }
                match method {
                    "clip.noteSet" => {
                        v.notes.insert(
                            key,
                            MockNote {
                                channel: int("channel"),
                                step: int("step"),
                                key: int("key"),
                                velocity: num("velocity") / 127.0,
                                duration_beats: num("durationBeats"),
                                muted: false,
                            },
                        );
                    }
                    "clip.noteClear" => {
                        v.notes.remove(&key);
                    }
                    "clip.notesClear" => v.notes.clear(),
                    "clip.setLoop" => {
                        for (k, val) in p.iter().filter(|(k, _)| k.starts_with("loop")) {
                            v.loop_state.insert(k.clone(), val.clone());
                        }
                    }
                    _ => {
                        let n = v.notes.get_mut(&key).ok_or_else(|| invalid("no note"))?;
                        if let Some(x) = p.get("velocity").and_then(Value::as_f64) {
                            n.velocity = x;
                        }
                        if let Some(x) = p.get("durationBeats").and_then(Value::as_f64) {
                            n.duration_beats = x;
                        }
                        if let Some(x) = p.get("muted").and_then(Value::as_bool) {
                            n.muted = x;
                        }
                    }
                }
                return dispatched();
            }
            "track.monitorGet" => {
                let t = s
                    .tracks
                    .get(ti.max(0) as usize)
                    .filter(|_| ti >= 0)
                    .ok_or_else(|| invalid("no track"))?;
                to_map(
                    json!({ "trackIndex": ti, "channelId": t.channel_id, "mode": s.monitor.get(ti as usize),
                    "values": [{ "id": "OFF", "displayName": "Off" }, { "id": "AUTO", "displayName": "Auto" }, { "id": "ON", "displayName": "On" }] }),
                )
            }
            "track.monitorSet" => {
                let mode = text("mode").unwrap_or_default();
                if !["OFF", "AUTO", "ON"].contains(&mode.as_str()) {
                    return Err(BitwigError::new(
                        ErrorCode::BitwigInvalidArgument,
                        "Unknown monitor mode",
                    ));
                }
                if write && let Some(slot) = s.monitor.get_mut(ti.max(0) as usize) {
                    *slot = mode;
                }
                return dispatched();
            }
            "cursor.selectTrack" => {
                if ti < 0 || s.tracks.get(ti as usize).is_none() {
                    return Err(invalid("no track"));
                }
                if write {
                    s.cursor = (ti, -1, 0);
                }
                return dispatched();
            }
            "cursor.get" => {
                let (ct, cd, page) = s.cursor;
                let t = &s.tracks[ct as usize];
                let d = s
                    .devices
                    .get(ct as usize)
                    .and_then(|l| l.get(cd.max(0) as usize))
                    .filter(|_| cd >= 0);
                let device = match d {
                    Some(d) => {
                        json!({ "deviceIndex": cd, "exists": true, "name": d.name, "enabled": d.enabled })
                    }
                    None => json!({ "exists": false, "name": "" }),
                };
                let params: Vec<Value> = d
                    .map(|d| d.params.iter().enumerate().map(|(i, q)| json!({ "paramIndex": i, "name": q.name, "value": q.value, "display": q.value.to_string() })).collect())
                    .unwrap_or_default();
                to_map(json!({
                    "track": { "exists": true, "name": t.name, "channelId": t.channel_id, "position": ct },
                    "device": device,
                    "remoteControls": { "pageCount": if d.is_some() { 1 } else { 0 }, "selectedPageIndex": page, "pageName": "Main",
                        "pageNames": if d.is_some() { json!(["Main"]) } else { json!([]) }, "parameters": params },
                }))
            }
            "remote.selectPage" => {
                if write {
                    s.cursor.2 = int("pageIndex");
                }
                return dispatched();
            }
            "remote.set" | "remote.reset" => {
                let (ct, cd, _) = s.cursor;
                let d = s
                    .devices
                    .get_mut(ct as usize)
                    .and_then(|l| l.get_mut(cd.max(0) as usize))
                    .filter(|_| cd >= 0)
                    .ok_or_else(|| invalid("no device selected"))?;
                if let Some(expected) = text("expectedDeviceName")
                    && expected != d.name
                {
                    return Err(invalid("other device"));
                }
                let pi = int("paramIndex");
                let q = d
                    .params
                    .get_mut(pi.max(0) as usize)
                    .filter(|_| pi >= 0)
                    .ok_or_else(|| invalid("no remote control"))?;
                if write {
                    q.value = if method == "remote.set" {
                        num("value")
                    } else {
                        q.default_value
                    };
                }
                return dispatched();
            }
            "track.list" => {
                let tracks: Vec<Value> = s
                    .tracks
                    .iter()
                    .enumerate()
                    .map(|(i, t)| track_json(i, t))
                    .collect();
                to_map(json!({ "count": s.tracks.len(), "window": 64, "tracks": tracks }))
            }
            "track.get" => {
                let i = check_track(&s)?;
                let mut t = to_map(track_json(i, &s.tracks[i]));
                t.insert("volumeDisplay".into(), json!("0.0 dB"));
                t.insert("panDisplay".into(), json!("C"));
                t
            }
            "track.set" => {
                let i = check_track(&s)?;
                if write {
                    let t = &mut s.tracks[i];
                    let v = p.get("value").cloned().unwrap_or(Value::Null);
                    match text("field").as_deref() {
                        Some("mute") => t.mute = v.as_bool().unwrap_or(t.mute),
                        Some("solo") => t.solo = v.as_bool().unwrap_or(t.solo),
                        Some("arm") => t.arm = v.as_bool().unwrap_or(t.arm),
                        Some("volume") => t.volume = v.as_f64().unwrap_or(t.volume),
                        Some("pan") => t.pan = v.as_f64().unwrap_or(t.pan),
                        Some("name") => t.name = v.as_str().unwrap_or(&t.name).to_string(),
                        Some("color") => {
                            let c = |k: &str| v.get(k).and_then(Value::as_f64).unwrap_or(0.0);
                            t.color = (c("red"), c("green"), c("blue"));
                        }
                        _ => {}
                    }
                }
                return dispatched();
            }
            _ => {
                return Err(BitwigError::new(
                    ErrorCode::BitwigUnsupported,
                    format!("mock does not implement {method}"),
                ));
            }
        };
        Ok(result)
    }
}

fn track_json(i: usize, t: &MockTrack) -> Value {
    json!({ "trackIndex": i, "trackId": format!("track-{i}"), "exists": true, "channelId": t.channel_id, "name": t.name, "mute": t.mute, "solo": t.solo,
        "arm": t.arm, "volume": t.volume, "pan": t.pan, "color": { "red": t.color.0, "green": t.color.1, "blue": t.color.2 } })
}

impl BitwigAdapter for MockAdapter {
    fn call<'a>(
        &'a self,
        method: &'a str,
        params: JsonMap,
        options: CallOptions,
    ) -> BoxFuture<'a, Result<JsonMap, BitwigError>> {
        Box::pin(async move {
            self.calls
                .lock()
                .unwrap()
                .push((method.to_string(), params.clone()));
            if self.options.disconnected {
                return Err(BitwigError::new(
                    ErrorCode::BitwigNotConnected,
                    "mock disconnected",
                ));
            }
            if self.options.hang_methods.iter().any(|m| m == method) {
                let cancel = options.cancel.clone().unwrap_or_default();
                tokio::select! {
                    _ = tokio::time::sleep(Duration::from_millis(options.timeout_ms)) => {}
                    _ = cancel.cancelled() => {}
                }
                return Err(BitwigError::new(
                    ErrorCode::BitwigTimeout,
                    format!("mock {method} timed out"),
                ));
            }
            self.handle(method, &params)
        })
    }

    fn status(&self) -> AdapterStatus {
        let connected = !self.options.disconnected;
        AdapterStatus {
            adapter: "mock",
            state: if connected {
                ConnectionState::BitwigReady
            } else {
                ConnectionState::Disconnected
            },
            bridge_connected: connected,
            bitwig_ready: connected,
            host: BitwigHostInfo {
                api_version: Some(25),
                host_version: Some("mock".into()),
                host_product: Some("Mock".into()),
                extension_version: Some("0.1.0".into()),
                protocol_version: Some(1),
            },
            last_successful_request_at: None,
            last_error: None,
            ms_since_last_heartbeat: Some(0),
            bridge_endpoint: "mock".into(),
        }
    }

    fn events(&self, after_event_id: Option<&str>, limit: usize) -> Vec<BufferedEvent> {
        let emitted = self.emitted.lock().unwrap();
        let start = after_event_id
            .and_then(|id| emitted.iter().position(|e| e.event_id == id))
            .map_or(0, |i| i + 1);
        emitted.iter().skip(start).take(limit).cloned().collect()
    }

    fn subscribe(&self) -> broadcast::Receiver<BufferedEvent> {
        self.tx.subscribe()
    }
}
