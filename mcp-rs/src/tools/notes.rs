//! Launcher clip note tools (port of mcp-ts/src/tools/notes.ts) plus the note helpers shared with arranger_notes.
use super::schema::{self, Prop, num};
use super::{
    Args, Capability, Ctx, ToolDef, ToolKind, confirm_true, fields, scene_index, track_index,
    write_with_readback,
};
use crate::errors::{BitwigError, BitwigResult};
use crate::util::{JsonMap, approx, ok_with, to_map};
use serde_json::{Value, json};
use std::time::{Duration, Instant};

pub const GRID_STEPS: i64 = 64;
pub const GRID_KEYS: i64 = 128;
/// The note-step observer reports asynchronously; after a selection or grid change, wait until two reads agree.
const SETTLE_FIRST_MS: u64 = 250;
const SETTLE_POLL_MS: u64 = 150;
const SETTLE_MAX_MS: u64 = 3000;

/// Adds a JSON-Schema `default` and makes the property optional (zod `.default(...)`).
pub fn with_default(mut prop: Prop, value: Value) -> Prop {
    prop.schema.insert("default".into(), value);
    prop.opt()
}

pub fn step() -> Prop {
    schema::int(0, GRID_STEPS - 1).desc(format!(
        "0-based step in the note grid (first {GRID_STEPS} steps of the clip; step length = stepBeats)"
    ))
}

pub fn key() -> Prop {
    schema::int(0, GRID_KEYS - 1).desc("MIDI key 0-127 (60 = C3 in Bitwig)")
}

pub fn channel() -> Prop {
    with_default(schema::int(0, 15).desc("MIDI channel 0-15"), json!(0))
}

/// Velocity 1-127 for writing a note (default 100).
pub fn set_velocity() -> Prop {
    with_default(schema::int(1, 127), json!(100))
}

/// Note length in beats for writing a note (default 0.25).
pub fn set_duration() -> Prop {
    with_default(num(1.0 / 256.0, 4096.0), json!(0.25))
}

pub fn update_velocity() -> Prop {
    num(0.0, 1.0).opt()
}

pub fn update_duration() -> Prop {
    num(1.0 / 256.0, 4096.0).opt()
}

/// Integer >= 0 without an upper bound.
pub fn expected_note_count() -> Prop {
    let mut prop = schema::int(0, 0);
    prop.schema.remove("maximum");
    prop
}

pub fn loop_start() -> Prop {
    num(0.0, 65536.0).opt()
}

pub fn loop_length() -> Prop {
    num(1.0 / 64.0, 65536.0).opt()
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ClipKind {
    Launcher,
    Arranger,
}

impl ClipKind {
    pub fn as_str(self) -> &'static str {
        match self {
            ClipKind::Launcher => "launcher",
            ClipKind::Arranger => "arranger",
        }
    }
}

/// Note arguments shared by the set/update/delete tools.
#[derive(Debug, Clone, Copy)]
pub struct NoteRef {
    pub channel: i64,
    pub step: i64,
    pub key: i64,
}

impl NoteRef {
    pub fn from_args(args: &Args) -> Self {
        Self {
            channel: args.opt_i64("channel").unwrap_or(0),
            step: args.i64("step"),
            key: args.i64("key"),
        }
    }
}

/// `{ clip }` parameters of a clip.notes / clip.get call.
pub fn clip_params(clip: ClipKind) -> Value {
    json!({ "clip": clip.as_str() })
}

pub async fn read_notes(ctx: &Ctx, clip: ClipKind) -> BitwigResult<JsonMap> {
    ctx.call("clip.notes", clip_params(clip)).await
}

fn notes_of(state: &JsonMap) -> &[Value] {
    state
        .get("notes")
        .and_then(Value::as_array)
        .map(Vec::as_slice)
        .unwrap_or(&[])
}

/// Number of visible notes (`notes ?? []`).
pub fn note_count(state: &JsonMap) -> usize {
    notes_of(state).len()
}

fn same_number(value: Option<&Value>, expected: i64) -> bool {
    value.and_then(Value::as_f64) == Some(expected as f64)
}

/// The note that starts at this channel, step and key.
pub fn find_note(state: &JsonMap, note: NoteRef) -> Option<JsonMap> {
    notes_of(state)
        .iter()
        .filter_map(Value::as_object)
        .find(|n| {
            same_number(n.get("channel"), note.channel)
                && same_number(n.get("step"), note.step)
                && same_number(n.get("key"), note.key)
        })
        .cloned()
}

/// Readback body `{ note: <note> | null }`.
pub fn note_readback(state: &JsonMap, note: NoteRef) -> JsonMap {
    to_map(json!({ "note": find_note(state, note).map_or(Value::Null, Value::Object) }))
}

fn readback_note(rb: &JsonMap) -> Option<&JsonMap> {
    rb.get("note").and_then(Value::as_object)
}

/// Verifies a written note: velocity (1-127, reported as 0..1) and duration.
pub fn verify_set(rb: &JsonMap, velocity: f64, duration: f64) -> bool {
    readback_note(rb).is_some_and(|n| {
        approx(n.get("velocity"), velocity / 127.0, 0.01)
            && approx(n.get("durationBeats"), duration, 1e-6)
    })
}

/// Verifies each requested change of a note.
pub fn verify_update(
    rb: &JsonMap,
    velocity: Option<f64>,
    duration: Option<f64>,
    muted: Option<bool>,
) -> bool {
    readback_note(rb).is_some_and(|n| {
        velocity.is_none_or(|v| approx(n.get("velocity"), v, 0.01))
            && duration.is_none_or(|d| approx(n.get("durationBeats"), d, 1e-6))
            && muted.is_none_or(|m| n.get("muted") == Some(&Value::Bool(m)))
    })
}

/// Verifies the clip loop fields that were requested.
pub fn verify_loop(
    rb: &JsonMap,
    start: Option<f64>,
    length: Option<f64>,
    enabled: Option<bool>,
) -> bool {
    start.is_none_or(|s| approx(rb.get("loopStartBeats"), s, 1e-6))
        && length.is_none_or(|l| approx(rb.get("loopLengthBeats"), l, 1e-6))
        && enabled.is_none_or(|e| rb.get("loopEnabled") == Some(&Value::Bool(e)))
}

/// The argument value as sent, or `fallback` when it was left out (zod default).
pub fn value_or(args: &Args, key: &str, fallback: Value) -> Value {
    args.get(key).cloned().unwrap_or(fallback)
}

/// Copies the optional keys that were given (velocity, durationBeats, muted, loop fields ...).
pub fn copy_given(args: &Args, target: &mut JsonMap, keys: &[&str]) {
    for key in keys {
        if let Some(value) = args.get(key) {
            target.insert((*key).to_string(), value.clone());
        }
    }
}

/// Waits until the reported notes stop changing (the observer catches up asynchronously); returns the settled state.
pub async fn settle_notes(ctx: &Ctx, clip: ClipKind) -> BitwigResult<(JsonMap, bool)> {
    tokio::time::sleep(Duration::from_millis(SETTLE_FIRST_MS)).await;
    let mut previous = read_notes(ctx, clip).await?.get("notes").cloned();
    let deadline = Instant::now() + Duration::from_millis(SETTLE_MAX_MS);
    while Instant::now() < deadline {
        tokio::time::sleep(Duration::from_millis(SETTLE_POLL_MS)).await;
        let state = read_notes(ctx, clip).await?;
        let current = state.get("notes").cloned();
        if current == previous {
            return Ok((state, true));
        }
        previous = current;
    }
    Ok((read_notes(ctx, clip).await?, false))
}

/// Limitation shared with the arranger note tools.
pub fn grid_limitation() -> String {
    format!(
        "The cursor clip shows a grid of {GRID_STEPS} steps x {GRID_KEYS} keys from the clip start; notes starting later are not visible."
    )
}

fn cap(methods: &[&str]) -> Capability {
    let grid = grid_limitation();
    Capability::new("notes")
        .types(&["Clip", "NoteStep", "ClipLauncherSlot"])
        .methods(&["ControllerHost.createLauncherCursorClip(int,int)"])
        .more_methods(methods)
        .limits(&[
            grid.as_str(),
            "Selecting a clip changes Bitwig's visible selection, so it is treated as a write (project-name allowlist applies).",
        ])
}

async fn launcher_clip(ctx: &Ctx) -> BitwigResult<JsonMap> {
    ctx.call("clip.get", json!({})).await
}

/// Makes the launcher cursor clip point at the given slot; a selection change is verified by readback.
async fn ensure_clip(ctx: &Ctx, track: i64, slot: i64) -> BitwigResult<()> {
    let is_target = move |state: &JsonMap| {
        state.get("exists") == Some(&Value::Bool(true))
            && same_number(state.get("trackIndex"), track)
            && same_number(state.get("slotIndex"), slot)
    };
    if is_target(&launcher_clip(ctx).await?) {
        return Ok(());
    }
    write_with_readback(
        ctx,
        json!({ "selectClip": { "trackIndex": track, "slotIndex": slot } }),
        "clip.select",
        json!({ "trackIndex": track, "slotIndex": slot }),
        move || launcher_clip(ctx),
        is_target,
    )
    .await?;
    settle_notes(ctx, ClipKind::Launcher).await?;
    Ok(())
}

async fn resolve_clip(ctx: &Ctx, args: &Args) -> BitwigResult<()> {
    let track = args.opt_i64("trackIndex");
    let slot = args.opt_i64("slotIndex");
    match (track, slot) {
        (Some(track), Some(slot)) => ensure_clip(ctx, track, slot).await,
        (None, None) => Ok(()),
        _ => Err(BitwigError::invalid_argument(
            "Give both trackIndex and slotIndex, or neither for the currently selected clip",
        )),
    }
}

const SELECT_NOTE: &str =
    "Selects the clip first if needed (changes Bitwig's selection; write allowlist applies).";

fn target(mut extra: Vec<(&'static str, Prop)>) -> serde_json::Value {
    let mut props = vec![("trackIndex", track_index()), ("slotIndex", scene_index())];
    props.append(&mut extra);
    fields(props)
}

fn optional_target() -> Value {
    fields(vec![
        ("trackIndex", track_index().opt()),
        ("slotIndex", scene_index().opt()),
    ])
}

fn note_target(mut extra: Vec<(&'static str, Prop)>) -> Value {
    let mut props = vec![("step", step()), ("key", key()), ("channel", channel())];
    props.append(&mut extra);
    target(props)
}

fn slot_of(args: &Args) -> (i64, i64) {
    (args.i64("trackIndex"), args.i64("slotIndex"))
}

pub fn tools() -> Vec<ToolDef> {
    vec![
        ToolDef::new("bitwig_clip_select", "Select a launcher clip", ToolKind::Write)
            .describe("Selects the clip in a clip-launcher slot (ClipLauncherSlot.select) so the cursor clip points at it; readback checks the cursor clip's track and slot.")
            .input(target(vec![]))
            .capability(cap(&["ClipLauncherSlot.select()", "Clip.getTrack()", "Clip.clipLauncherSlot()", "ClipLauncherSlotOrScene.sceneIndex()"]).writes())
            .handler(|args, ctx| async move {
                let (track, slot) = slot_of(&args);
                ensure_clip(&ctx, track, slot).await?;
                Ok(ok_with(json!({ "readback": launcher_clip(&ctx).await?, "readbackVerified": true })))
            }),
        ToolDef::new("bitwig_clip_get", "Read a launcher clip", ToolKind::Read)
            .describe(format!("Reads the cursor clip: track, slot, loop start/length/enabled, play start/stop, shuffle, accent, playing step, step size and note count. {SELECT_NOTE}"))
            .input(optional_target())
            .capability(
                cap(&["Clip.getLoopStart()", "Clip.getLoopLength()", "Clip.isLoopEnabled()", "Clip.getPlayStart()", "Clip.getPlayStop()", "Clip.getShuffle()", "Clip.getAccent()", "Clip.playingStep()"])
                    .limits(&["stepBeats is the extension's own grid setting (Clip.setStepSize has no getter)."]),
            )
            .handler(|args, ctx| async move {
                resolve_clip(&ctx, &args).await?;
                Ok(ok_with(json!({ "clip": launcher_clip(&ctx).await? })))
            }),
        ToolDef::new("bitwig_clip_notes_list", "List notes of a launcher clip", ToolKind::Read)
            .describe(format!("Lists the notes that start in the visible step grid of the cursor clip (channel, step, key, start in beats, velocity 0..1, duration, mute, gain, pan, chance). {SELECT_NOTE}"))
            .input(optional_target())
            .capability(cap(&["Clip.addNoteStepObserver(NoteStepChangedCallback)", "NoteStep.state()", "NoteStep.velocity()", "NoteStep.duration()"]))
            .handler(|args, ctx| async move {
                resolve_clip(&ctx, &args).await?;
                Ok(ok_with(Value::Object(read_notes(&ctx, ClipKind::Launcher).await?)))
            }),
        ToolDef::new("bitwig_clip_note_set", "Write a note", ToolKind::Write)
            .describe("Writes one note (Clip.setStep; an existing note at that step and key is overwritten) into the given clip and verifies key, step, velocity and duration by readback.")
            .input(note_target(vec![("velocity", set_velocity()), ("durationBeats", set_duration())]))
            .capability(cap(&["Clip.setStep(int,int,int,int,double)"]).writes())
            .handler(|args, ctx| async move {
                let (track, slot) = slot_of(&args);
                let note = NoteRef::from_args(&args);
                let velocity = value_or(&args, "velocity", json!(100));
                let duration = value_or(&args, "durationBeats", json!(0.25));
                let (vel, dur) = (velocity.as_f64().unwrap_or(100.0), duration.as_f64().unwrap_or(0.25));
                ensure_clip(&ctx, track, slot).await?;
                let c = &ctx;
                write_with_readback(
                    c,
                    json!({ "channel": note.channel, "step": note.step, "key": note.key, "velocity": velocity, "durationBeats": duration }),
                    "clip.noteSet",
                    json!({ "trackIndex": track, "slotIndex": slot, "channel": note.channel, "step": note.step, "key": note.key, "velocity": velocity, "durationBeats": duration }),
                    move || async move { Ok(note_readback(&read_notes(c, ClipKind::Launcher).await?, note)) },
                    move |rb| verify_set(rb, vel, dur),
                )
                .await
            }),
        ToolDef::new("bitwig_clip_note_update", "Change a note", ToolKind::Write)
            .describe("Changes velocity (0..1), duration and/or mute of an existing note via NoteStep setters, each verified by readback.")
            .input(note_target(vec![
                ("velocity", update_velocity()),
                ("durationBeats", update_duration()),
                ("muted", schema::boolean().opt()),
            ]))
            .capability(cap(&["Clip.getStep(int,int,int)", "NoteStep.setVelocity(double)", "NoteStep.setDuration(double)", "NoteStep.setIsMuted(boolean)"]).writes())
            .handler(|args, ctx| async move {
                let velocity = args.opt_f64("velocity");
                let duration = args.opt_f64("durationBeats");
                let muted = args.opt_bool("muted");
                if velocity.is_none() && duration.is_none() && muted.is_none() {
                    return Err(BitwigError::invalid_argument("Nothing to change: give velocity, durationBeats or muted"));
                }
                let (track, slot) = slot_of(&args);
                let note = NoteRef::from_args(&args);
                ensure_clip(&ctx, track, slot).await?;
                let mut params = to_map(json!({ "trackIndex": track, "slotIndex": slot, "channel": note.channel, "step": note.step, "key": note.key }));
                copy_given(&args, &mut params, &["velocity", "durationBeats", "muted"]);
                let c = &ctx;
                write_with_readback(
                    c,
                    Value::Object(params.clone()),
                    "clip.noteUpdate",
                    Value::Object(params),
                    move || async move { Ok(note_readback(&read_notes(c, ClipKind::Launcher).await?, note)) },
                    move |rb| verify_update(rb, velocity, duration, muted),
                )
                .await
            }),
        ToolDef::new("bitwig_clip_note_delete", "Delete a note", ToolKind::Write)
            .describe("Removes the note that starts at the given step and key (Clip.clearStep) and verifies that it is gone. Requires confirm: true.")
            .destructive(true)
            .input(note_target(vec![("confirm", confirm_true())]))
            .capability(cap(&["Clip.clearStep(int,int,int)"]).writes())
            .handler(|args, ctx| async move {
                let (track, slot) = slot_of(&args);
                let note = NoteRef::from_args(&args);
                ensure_clip(&ctx, track, slot).await?;
                if find_note(&read_notes(&ctx, ClipKind::Launcher).await?, note).is_none() {
                    return Err(BitwigError::invalid_id("No note starts at this step and key"));
                }
                let c = &ctx;
                write_with_readback(
                    c,
                    json!({ "channel": note.channel, "step": note.step, "key": note.key, "deleted": true }),
                    "clip.noteClear",
                    json!({ "trackIndex": track, "slotIndex": slot, "channel": note.channel, "step": note.step, "key": note.key }),
                    move || async move {
                        let present = find_note(&read_notes(c, ClipKind::Launcher).await?, note).is_some();
                        Ok(to_map(json!({ "stillPresent": present })))
                    },
                    |rb| rb.get("stillPresent") == Some(&Value::Bool(false)),
                )
                .await
            }),
        ToolDef::new("bitwig_clip_notes_clear", "Delete all notes of a clip", ToolKind::Write)
            .describe("Removes every note of the clip (Clip.clearSteps). Requires confirm: true and expectedNoteCount equal to the visible note count; readback checks that no note is left.")
            .destructive(true)
            .input(target(vec![("expectedNoteCount", expected_note_count()), ("confirm", confirm_true())]))
            .capability(
                cap(&["Clip.clearSteps()"])
                    .writes()
                    .limits(&["Clears the whole clip, including notes outside the visible grid; readback can only check the visible grid."]),
            )
            .handler(|args, ctx| async move {
                let (track, slot) = slot_of(&args);
                let expected = args.i64("expectedNoteCount");
                ensure_clip(&ctx, track, slot).await?;
                let count = note_count(&read_notes(&ctx, ClipKind::Launcher).await?);
                if count as i64 != expected {
                    return Err(BitwigError::invalid_argument(format!("expectedNoteCount is {expected}, but the clip shows {count} notes")));
                }
                let c = &ctx;
                write_with_readback(
                    c,
                    json!({ "cleared": count }),
                    "clip.notesClear",
                    json!({ "trackIndex": track, "slotIndex": slot }),
                    move || async move { Ok(to_map(json!({ "noteCount": note_count(&read_notes(c, ClipKind::Launcher).await?) }))) },
                    |rb| rb.get("noteCount").and_then(Value::as_u64) == Some(0),
                )
                .await
            }),
        ToolDef::new("bitwig_clip_loop_set", "Set clip loop", ToolKind::Write)
            .describe("Sets loop start, loop length and/or loop on/off of a launcher clip, verified by readback.")
            .input(target(vec![
                ("loopStartBeats", loop_start()),
                ("loopLengthBeats", loop_length()),
                ("loopEnabled", schema::boolean().opt()),
            ]))
            .capability(cap(&["Clip.getLoopStart()", "Clip.getLoopLength()", "Clip.isLoopEnabled()", "SettableBeatTimeValue.set(double)"]).writes())
            .handler(|args, ctx| async move {
                let start = args.opt_f64("loopStartBeats");
                let length = args.opt_f64("loopLengthBeats");
                let enabled = args.opt_bool("loopEnabled");
                if start.is_none() && length.is_none() && enabled.is_none() {
                    return Err(BitwigError::invalid_argument("Nothing to change"));
                }
                let (track, slot) = slot_of(&args);
                ensure_clip(&ctx, track, slot).await?;
                let mut params = to_map(json!({ "trackIndex": track, "slotIndex": slot }));
                copy_given(&args, &mut params, &["loopStartBeats", "loopLengthBeats", "loopEnabled"]);
                let c = &ctx;
                write_with_readback(
                    c,
                    Value::Object(params.clone()),
                    "clip.setLoop",
                    Value::Object(params),
                    move || launcher_clip(c),
                    move |rb| verify_loop(rb, start, length, enabled),
                )
                .await
            }),
        ToolDef::new("bitwig_clip_step_size_set", "Set note grid step size", ToolKind::Meta)
            .describe("Sets the beat length of one note-grid step (Clip.setStepSize) for all note tools, e.g. 0.25 = 1/16 note. Only the extension's view grid changes, not the project; step numbers of existing notes change accordingly.")
            .input(fields(vec![
                ("stepBeats", num(1.0 / 64.0, 16.0)),
                (
                    "clip",
                    with_default(schema::one_of(&["launcher", "arranger"]), json!("launcher")).desc("Which cursor clip's grid to change"),
                ),
            ]))
            .capability(cap(&["Clip.setStepSize(double)"]).limits(&[
                "Bitwig has no getter for the step size; the value reported afterwards is the extension's own setting, not an independent readback.",
            ]))
            .handler(|args, ctx| async move {
                let step_beats = args.value("stepBeats");
                let clip = if args.opt_str("clip").as_deref() == Some("arranger") { ClipKind::Arranger } else { ClipKind::Launcher };
                ctx.call("clip.setStepSize", json!({ "stepBeats": step_beats, "clip": clip.as_str() })).await?;
                let (state, settled) = settle_notes(&ctx, clip).await?;
                Ok(ok_with(json!({
                    "stepBeats": step_beats,
                    "notesSettled": settled,
                    "notes": state.get("notes").cloned().unwrap_or_else(|| json!([])),
                    "readbackVerified": false,
                    "note": "Step size has no Bitwig getter; not independently verified. Notes are re-read until they stop changing.",
                })))
            }),
    ]
}
