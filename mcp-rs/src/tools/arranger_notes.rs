//! Note tools for the arranger clip selected in Bitwig (port of mcp-ts/src/tools/arranger-notes.ts).
use super::notes::{
    ClipKind, NoteRef, channel, clip_params, copy_given, expected_note_count, find_note,
    grid_limitation, key, loop_length, loop_start, note_count, note_readback, read_notes,
    set_duration, set_velocity, step, update_duration, update_velocity, value_or, verify_loop,
    verify_set, verify_update,
};
use super::schema::{self, Prop};
use super::{
    Capability, Ctx, ToolDef, ToolKind, confirm_true, fields, track_index, write_with_readback,
};
use crate::errors::{BitwigError, BitwigResult};
use crate::util::{JsonMap, ok_with, to_map};
use serde_json::{Value, json};

const ARRANGER: ClipKind = ClipKind::Arranger;

fn cap(methods: &[&str]) -> Capability {
    let grid = grid_limitation();
    Capability::new("notes")
        .types(&["Clip", "NoteStep"])
        .methods(&["ControllerHost.createArrangerCursorClip(int,int)"])
        .more_methods(methods)
        .limits(&[
            "Works on the arranger clip that is selected in Bitwig. The API can neither select nor create arranger clips, so the user selects the clip first.",
            grid.as_str(),
            "Writes name the track the selected clip must be on (trackIndex); the call is refused if the selection changed.",
        ])
}

async fn arranger_clip(ctx: &Ctx) -> BitwigResult<JsonMap> {
    ctx.call("clip.get", clip_params(ARRANGER)).await
}

async fn arranger_notes(ctx: &Ctx) -> BitwigResult<JsonMap> {
    read_notes(ctx, ARRANGER).await
}

/// Like JavaScript's `String(value)` for the track index in error messages.
fn js_string(value: Option<&Value>) -> String {
    match value {
        None => "undefined".into(),
        Some(Value::String(s)) => s.clone(),
        Some(Value::Number(n)) => match n.as_i64() {
            Some(i) => i.to_string(),
            None => n
                .as_f64()
                .filter(|f| f.fract() == 0.0 && f.abs() < 1e15)
                .map_or_else(|| n.to_string(), |f| (f as i64).to_string()),
        },
        Some(other) => other.to_string(),
    }
}

/// Refuses unless an arranger clip is selected and sits on the expected track.
async fn require_selected(ctx: &Ctx, track: i64) -> BitwigResult<()> {
    let state = arranger_clip(ctx).await?;
    if state.get("exists") != Some(&Value::Bool(true)) {
        return Err(BitwigError::invalid_id(
            "No arranger clip is selected in Bitwig; select one in the arranger first",
        ));
    }
    let on_track = state.get("trackIndex");
    if on_track.and_then(Value::as_f64) != Some(track as f64) {
        return Err(BitwigError::invalid_id(format!(
            "The selected arranger clip is on track {}, not {track}",
            js_string(on_track)
        )));
    }
    Ok(())
}

/// `{ clip: "arranger", trackIndex, ...extra }`
fn write_params(track: i64, extra: JsonMap) -> Value {
    let mut params = to_map(json!({ "clip": "arranger", "trackIndex": track }));
    params.extend(extra);
    Value::Object(params)
}

/// `{ clip: "arranger", ...extra }`
fn arranger_mutation(extra: JsonMap) -> Value {
    let mut mutation = to_map(json!({ "clip": "arranger" }));
    mutation.extend(extra);
    Value::Object(mutation)
}

fn note_input(mut extra: Vec<(&'static str, Prop)>) -> Value {
    let mut props = vec![
        ("trackIndex", track_index()),
        ("step", step()),
        ("key", key()),
        ("channel", channel()),
    ];
    props.append(&mut extra);
    fields(props)
}

fn note_fields(note: NoteRef) -> JsonMap {
    to_map(json!({ "channel": note.channel, "step": note.step, "key": note.key }))
}

pub fn tools() -> Vec<ToolDef> {
    vec![
        ToolDef::new("bitwig_arranger_clip_get", "Read the selected arranger clip", ToolKind::Read)
            .describe("Reads the arranger clip selected in Bitwig: track, loop, play start/stop, shuffle, accent, step size and note count (exists=false when none is selected).")
            .capability(cap(&["Clip.getTrack()", "Clip.getLoopStart()", "Clip.getLoopLength()", "Clip.isLoopEnabled()", "Clip.getPlayStart()", "Clip.getPlayStop()"]))
            .handler(|_args, ctx| async move { Ok(ok_with(json!({ "clip": arranger_clip(&ctx).await? }))) }),
        ToolDef::new("bitwig_arranger_clip_notes_list", "List notes of the selected arranger clip", ToolKind::Read)
            .describe("Lists the notes that start in the visible step grid of the selected arranger clip (channel, step, key, start in beats, velocity 0..1, duration, mute, gain, pan, chance).")
            .capability(cap(&["Clip.addNoteStepObserver(NoteStepChangedCallback)", "NoteStep.state()"]))
            .handler(|_args, ctx| async move { Ok(ok_with(Value::Object(arranger_notes(&ctx).await?))) }),
        ToolDef::new("bitwig_arranger_clip_note_set", "Write a note into the selected arranger clip", ToolKind::Write)
            .describe("Writes one note (Clip.setStep; overwrites a note at the same step and key) into the selected arranger clip and verifies velocity and duration by readback.")
            .input(note_input(vec![("velocity", set_velocity()), ("durationBeats", set_duration())]))
            .capability(cap(&["Clip.setStep(int,int,int,int,double)"]).writes())
            .handler(|args, ctx| async move {
                let track = args.i64("trackIndex");
                let note = NoteRef::from_args(&args);
                let velocity = value_or(&args, "velocity", json!(100));
                let duration = value_or(&args, "durationBeats", json!(0.25));
                let (vel, dur) = (velocity.as_f64().unwrap_or(100.0), duration.as_f64().unwrap_or(0.25));
                require_selected(&ctx, track).await?;
                let mut extra = note_fields(note);
                extra.insert("velocity".into(), velocity);
                extra.insert("durationBeats".into(), duration);
                let c = &ctx;
                write_with_readback(
                    c,
                    arranger_mutation(extra.clone()),
                    "clip.noteSet",
                    write_params(track, extra),
                    move || async move { Ok(note_readback(&arranger_notes(c).await?, note)) },
                    move |rb| verify_set(rb, vel, dur),
                )
                .await
            }),
        ToolDef::new("bitwig_arranger_clip_note_update", "Change a note in the selected arranger clip", ToolKind::Write)
            .describe("Changes velocity (0..1), duration and/or mute of an existing note in the selected arranger clip, verified by readback.")
            .input(note_input(vec![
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
                let track = args.i64("trackIndex");
                let note = NoteRef::from_args(&args);
                require_selected(&ctx, track).await?;
                let mut extra = note_fields(note);
                copy_given(&args, &mut extra, &["velocity", "durationBeats", "muted"]);
                let c = &ctx;
                write_with_readback(
                    c,
                    arranger_mutation(extra.clone()),
                    "clip.noteUpdate",
                    write_params(track, extra),
                    move || async move { Ok(note_readback(&arranger_notes(c).await?, note)) },
                    move |rb| verify_update(rb, velocity, duration, muted),
                )
                .await
            }),
        ToolDef::new("bitwig_arranger_clip_note_delete", "Delete a note in the selected arranger clip", ToolKind::Write)
            .describe("Removes the note that starts at the given step and key of the selected arranger clip and verifies that it is gone. Requires confirm: true.")
            .destructive(true)
            .input(note_input(vec![("confirm", confirm_true())]))
            .capability(cap(&["Clip.clearStep(int,int,int)"]).writes())
            .handler(|args, ctx| async move {
                let track = args.i64("trackIndex");
                let note = NoteRef::from_args(&args);
                require_selected(&ctx, track).await?;
                if find_note(&arranger_notes(&ctx).await?, note).is_none() {
                    return Err(BitwigError::invalid_id("No note starts at this step and key"));
                }
                let mut mutation = note_fields(note);
                mutation.insert("deleted".into(), Value::Bool(true));
                let c = &ctx;
                write_with_readback(
                    c,
                    arranger_mutation(mutation),
                    "clip.noteClear",
                    write_params(track, note_fields(note)),
                    move || async move {
                        let present = find_note(&arranger_notes(c).await?, note).is_some();
                        Ok(to_map(json!({ "stillPresent": present })))
                    },
                    |rb| rb.get("stillPresent") == Some(&Value::Bool(false)),
                )
                .await
            }),
        ToolDef::new("bitwig_arranger_clip_notes_clear", "Delete all notes of the selected arranger clip", ToolKind::Write)
            .describe("Removes every note of the selected arranger clip (Clip.clearSteps). Requires confirm: true and expectedNoteCount equal to the visible note count; readback checks that no note is left.")
            .destructive(true)
            .input(fields(vec![
                ("trackIndex", track_index()),
                ("expectedNoteCount", expected_note_count()),
                ("confirm", confirm_true()),
            ]))
            .capability(cap(&["Clip.clearSteps()"]).writes())
            .handler(|args, ctx| async move {
                let track = args.i64("trackIndex");
                let expected = args.i64("expectedNoteCount");
                require_selected(&ctx, track).await?;
                let count = note_count(&arranger_notes(&ctx).await?);
                if count as i64 != expected {
                    return Err(BitwigError::invalid_argument(format!("expectedNoteCount is {expected}, but the clip shows {count} notes")));
                }
                let c = &ctx;
                write_with_readback(
                    c,
                    arranger_mutation(to_map(json!({ "cleared": count }))),
                    "clip.notesClear",
                    write_params(track, JsonMap::new()),
                    move || async move { Ok(to_map(json!({ "noteCount": note_count(&arranger_notes(c).await?) }))) },
                    |rb| rb.get("noteCount").and_then(Value::as_u64) == Some(0),
                )
                .await
            }),
        ToolDef::new("bitwig_arranger_clip_loop_set", "Set loop of the selected arranger clip", ToolKind::Write)
            .describe("Sets loop start, loop length and/or loop on/off of the selected arranger clip, verified by readback.")
            .input(fields(vec![
                ("trackIndex", track_index()),
                ("loopStartBeats", loop_start()),
                ("loopLengthBeats", loop_length()),
                ("loopEnabled", schema::boolean().opt()),
            ]))
            .capability(cap(&["Clip.getLoopStart()", "Clip.getLoopLength()", "Clip.isLoopEnabled()"]).writes())
            .handler(|args, ctx| async move {
                let start = args.opt_f64("loopStartBeats");
                let length = args.opt_f64("loopLengthBeats");
                let enabled = args.opt_bool("loopEnabled");
                if start.is_none() && length.is_none() && enabled.is_none() {
                    return Err(BitwigError::invalid_argument("Nothing to change"));
                }
                let track = args.i64("trackIndex");
                require_selected(&ctx, track).await?;
                let mut extra = JsonMap::new();
                copy_given(&args, &mut extra, &["loopStartBeats", "loopLengthBeats", "loopEnabled"]);
                let c = &ctx;
                write_with_readback(
                    c,
                    arranger_mutation(extra.clone()),
                    "clip.setLoop",
                    write_params(track, extra),
                    move || arranger_clip(c),
                    move |rb| verify_loop(rb, start, length, enabled),
                )
                .await
            }),
    ]
}
