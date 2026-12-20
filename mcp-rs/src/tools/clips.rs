//! Clip-launcher tools: list slots, create/delete/launch clips, stop a track's clips, with readback.
//! Port of mcp-ts/src/tools/clips.ts.
use super::schema::{self, Prop};
use super::{
    Args, Capability, Ctx, ToolDef, ToolKind, channel_id_guard, confirm_true, fields, scene_index,
    track_index, write_with_readback,
};
use crate::errors::BitwigResult;
use crate::util::{JsonMap, ok_with, to_map};
use serde_json::{Value, json};

fn cap(methods: &[&str]) -> Capability {
    Capability::new("clip-launcher")
        .types(&["Track", "ClipLauncherSlotBank", "ClipLauncherSlot"])
        .methods(&["Track.clipLauncherSlotBank()"])
        .more_methods(methods)
        .limits(&[
            "Slots are addressed by track index (64-track window) and slot index (32-slot window).",
        ])
}

/// The slot entry of `clipslot.list`, or `{slotIndex, missing: true}`.
async fn read_slot(ctx: &Ctx, track: i64, slot: i64) -> BitwigResult<JsonMap> {
    let list = ctx
        .call("clipslot.list", json!({ "trackIndex": track }))
        .await?;
    let found = list
        .get("slots")
        .and_then(Value::as_array)
        .and_then(|slots| {
            slots.iter().find(|s| {
                s.get("slotIndex")
                    .and_then(Value::as_f64)
                    .is_some_and(|i| i == slot as f64)
            })
        })
        .and_then(Value::as_object)
        .cloned();
    Ok(found.unwrap_or_else(|| to_map(json!({ "slotIndex": slot, "missing": true }))))
}

/// trackIndex, slotIndex, channelId (the shared slot target).
fn target() -> Vec<(&'static str, Prop)> {
    vec![
        ("trackIndex", track_index()),
        ("slotIndex", scene_index()),
        ("channelId", channel_id_guard()),
    ]
}

fn target_params(args: &Args) -> JsonMap {
    let mut params = JsonMap::new();
    params.insert("trackIndex".into(), json!(args.i64("trackIndex")));
    params.insert("slotIndex".into(), json!(args.i64("slotIndex")));
    if let Some(ch) = args.opt_str("channelId") {
        params.insert("channelId".into(), json!(ch));
    }
    params
}

fn with(mut base: JsonMap, key: &str, value: Value) -> Value {
    base.insert(key.into(), value);
    Value::Object(base)
}

/// Sends `method` on one slot and polls the slot until `verify` accepts it.
async fn slot_write<V>(
    args: &Args,
    ctx: &Ctx,
    mutation: Value,
    method: &str,
    params: Value,
    verify: V,
) -> BitwigResult<JsonMap>
where
    V: Fn(&JsonMap) -> bool,
{
    let track = args.i64("trackIndex");
    let slot = args.i64("slotIndex");
    write_with_readback(
        ctx,
        mutation,
        method,
        params,
        || read_slot(ctx, track, slot),
        verify,
    )
    .await
}

async fn clip_stop(args: Args, ctx: Ctx) -> BitwigResult<JsonMap> {
    let track = args.i64("trackIndex");
    let params = match args.opt_str("channelId") {
        Some(ch) => json!({ "trackIndex": track, "channelId": ch }),
        None => json!({ "trackIndex": track }),
    };
    let c = &ctx;
    write_with_readback(
        c,
        json!({ "trackIndex": track, "stopped": true }),
        "track.stopClips",
        params,
        || async move {
            c.call("clipslot.list", json!({ "trackIndex": track }))
                .await
        },
        |rb| {
            let slots = rb
                .get("slots")
                .and_then(Value::as_array)
                .map(Vec::as_slice)
                .unwrap_or_default();
            slots.iter().all(|s| {
                s.get("isPlaying") != Some(&Value::Bool(true))
                    || s.get("isStopQueued") == Some(&Value::Bool(true))
            })
        },
    )
    .await
}

pub fn tools() -> Vec<ToolDef> {
    let mut create_input = target();
    create_input.push((
        "lengthBeats",
        schema::int(1, 4096).desc("Clip length in beats"),
    ));
    create_input.push(("confirm", confirm_true()));
    let mut delete_input = target();
    delete_input.push(("confirm", confirm_true()));
    vec![
        ToolDef::new("bitwig_track_clip_slots_list", "List clip slots of a track", ToolKind::Read)
            .describe("Lists the clip-launcher slots of one track: content, playing/queued/recording/stop-queued state, name and color.")
            .input(fields(vec![("trackIndex", track_index())]))
            .capability(cap(&[
                "ClipLauncherSlot.hasContent()",
                "ClipLauncherSlot.isPlaying()",
                "ClipLauncherSlot.isPlaybackQueued()",
                "ClipLauncherSlot.isRecording()",
                "ClipLauncherSlot.isStopQueued()",
                "ClipLauncherSlotOrScene.name()",
                "ClipLauncherSlotOrScene.color()",
            ]))
            .handler(|args, ctx| async move {
                let list = ctx
                    .call("clipslot.list", json!({ "trackIndex": args.i64("trackIndex") }))
                    .await?;
                Ok(ok_with(Value::Object(list)))
            }),
        ToolDef::new("bitwig_clip_create", "Create empty launcher clip", ToolKind::Write)
            .describe("Creates an empty clip in an empty slot via ClipLauncherSlotBank.createEmptyClip(int,int) and verifies ClipLauncherSlot.hasContent().")
            .input(fields(create_input))
            .capability(
                cap(&["ClipLauncherSlotBank.createEmptyClip(int,int)", "ClipLauncherSlot.hasContent()"])
                    .writes()
                    .limits(&["Refuses slots that already have content."]),
            )
            .handler(|args, ctx| async move {
                let length = json!(args.i64("lengthBeats"));
                let params = with(target_params(&args), "lengthBeats", length);
                slot_write(&args, &ctx, params.clone(), "clip.create", params, |rb| {
                    rb.get("hasContent") == Some(&Value::Bool(true))
                })
                .await
            }),
        ToolDef::new("bitwig_clip_delete", "Delete launcher clip", ToolKind::Write)
            .describe("Deletes the clip in one slot via DeleteableObject.deleteObject() on the ClipLauncherSlot (ClipLauncherSlotBank.deleteClip(int) is deprecated). Requires confirm; verifies the slot is empty afterwards.")
            .destructive(true)
            .input(fields(delete_input))
            .capability(
                cap(&[
                    "Bank.getItemAt(int)",
                    "DeleteableObject.deleteObject() on ClipLauncherSlot",
                    "ClipLauncherSlot.hasContent()",
                ])
                .writes(),
            )
            .handler(|args, ctx| async move {
                let params = target_params(&args);
                let mutation = with(params.clone(), "deleted", json!(true));
                slot_write(&args, &ctx, mutation, "clip.delete", Value::Object(params), |rb| {
                    rb.get("hasContent") == Some(&Value::Bool(false))
                })
                .await
            }),
        ToolDef::new("bitwig_clip_launch", "Launch clip", ToolKind::Write)
            .describe("Launches one clip via ClipLauncherSlotBank.launch(int). Bitwig launches quantized, so readback accepts playing or playback-queued.")
            .input(fields(target()))
            .capability(
                cap(&[
                    "ClipLauncherSlotOrSceneBank.launch(int)",
                    "ClipLauncherSlot.isPlaying()",
                    "ClipLauncherSlot.isPlaybackQueued()",
                ])
                .writes()
                .limits(&["Needs an active audio engine for the project (Application.hasActiveEngine); not confirmed in the live test with an inactive engine (BITWIG_READBACK_FAILED)."]),
            )
            .handler(|args, ctx| async move {
                let params = target_params(&args);
                let mutation = with(params.clone(), "launched", json!(true));
                slot_write(&args, &ctx, mutation, "clip.launch", Value::Object(params), |rb| {
                    rb.get("isPlaying") == Some(&Value::Bool(true))
                        || rb.get("isPlaybackQueued") == Some(&Value::Bool(true))
                })
                .await
            }),
        ToolDef::new("bitwig_clip_stop", "Stop clips of a track", ToolKind::Write)
            .describe("Stops clip playback on one track via ClipLauncherSlotOrSceneBank.stop() of that track's slot bank; verifies no slot of the track is playing (or a stop is queued).")
            .input(fields(vec![
                ("trackIndex", track_index()),
                ("channelId", channel_id_guard()),
            ]))
            .capability(
                cap(&[
                    "ClipLauncherSlotOrSceneBank.stop()",
                    "ClipLauncherSlot.isPlaying()",
                    "ClipLauncherSlot.isStopQueued()",
                ])
                .writes(),
            )
            .handler(clip_stop),
    ]
}
