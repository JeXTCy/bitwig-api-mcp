//! Mixer tools: sends, return tracks, master track, crossfader and a combined mixer read.
//! Ported 1:1 from mcp-ts/src/tools/mixer.ts.
use super::schema::{self, any_of, int, one_of};
use super::{
    Capability, Ctx, ToolDef, ToolKind, channel_id_guard, fields, track_index, unit_interval,
    write_with_readback,
};
use crate::errors::{BitwigError, BitwigResult};
use crate::util::{JsonMap, approx, ok_with, pick};
use serde_json::{Value, json};

pub const SEND_BANK_SIZE: i64 = 8;
pub const RETURN_BANK_SIZE: i64 = 8;

fn send_index() -> schema::Prop {
    int(0, SEND_BANK_SIZE - 1).desc("0-based send index (send-<index>)")
}

fn cap(types: &[&str], methods: &[&str]) -> Capability {
    Capability::new("mixer").types(types).methods(methods)
}

/// `{ ok: true, ...result }` for a bridge result spread into the response.
fn ok_spread(result: JsonMap) -> JsonMap {
    ok_with(Value::Object(result))
}

/// Same as JavaScript `===` on two JSON values (numbers compare by value; missing equals missing).
fn same(a: Option<&Value>, b: Option<&Value>) -> bool {
    match (a, b) {
        (None, None) => true,
        (Some(x), Some(y)) => match (x.as_f64(), y.as_f64()) {
            (Some(fx), Some(fy)) => fx == fy,
            _ => x == y,
        },
        _ => false,
    }
}

async fn read_send(ctx: &Ctx, track: i64, send: i64) -> BitwigResult<JsonMap> {
    let list = ctx
        .call("send.list", json!({ "trackIndex": track }))
        .await?;
    let wanted = json!(send);
    list.get("sends")
        .and_then(Value::as_array)
        .and_then(|sends| {
            sends
                .iter()
                .filter_map(Value::as_object)
                .find(|s| same(s.get("sendIndex"), Some(&wanted)))
                .cloned()
        })
        .ok_or_else(|| BitwigError::invalid_id(format!("No send at index {send} on track {track}")))
}

async fn read_master_fields(ctx: &Ctx) -> BitwigResult<JsonMap> {
    Ok(pick(
        &ctx.call("master.get", json!({})).await?,
        &["mute", "volume", "volumeDisplay", "pan", "panDisplay"],
    ))
}

async fn read_crossfade(ctx: &Ctx) -> BitwigResult<JsonMap> {
    Ok(pick(
        &ctx.call("transport.get", json!({})).await?,
        &["crossfade", "crossfadeDisplay"],
    ))
}

pub fn tools() -> Vec<ToolDef> {
    vec![
        ToolDef::new("bitwig_send_list", "List sends of a track", ToolKind::Read)
            .describe("Lists the sends of one track (index, target name, normalized level 0..1, display text, enabled).")
            .input(fields(vec![("trackIndex", track_index())]))
            .capability(
                cap(
                    &["SendBank", "Send"],
                    &[
                        "Channel.sendBank()",
                        "Bank.getItemAt(int)",
                        "Parameter.name()",
                        "Parameter.value()",
                        "RangedValue.displayedValue()",
                        "Send.isEnabled()",
                    ],
                )
                .limits(&["8 sends per track (the main track bank is created with 8 sends)."]),
            )
            .handler(|args, ctx| async move {
                let track = args.i64("trackIndex");
                Ok(ok_spread(ctx.call("send.list", json!({ "trackIndex": track })).await?))
            }),
        ToolDef::new("bitwig_send_get", "Read one send", ToolKind::Read)
            .describe("Reads one send of one track.")
            .input(fields(vec![("trackIndex", track_index()), ("sendIndex", send_index())]))
            .capability(cap(
                &["SendBank", "Send"],
                &["Channel.sendBank()", "Parameter.value()", "RangedValue.displayedValue()"],
            ))
            .handler(|args, ctx| async move {
                let track = args.i64("trackIndex");
                let send = read_send(&ctx, track, args.i64("sendIndex")).await?;
                Ok(ok_with(json!({ "trackIndex": track, "send": send })))
            }),
        ToolDef::new("bitwig_send_set", "Set send level", ToolKind::Write)
            .describe("Sets one send level (normalized 0..1) via SettableRangedValue.setImmediately and verifies it by readback.")
            .input(fields(vec![
                ("trackIndex", track_index()),
                ("channelId", channel_id_guard()),
                ("sendIndex", send_index()),
                ("value", unit_interval()),
            ]))
            .capability(
                cap(
                    &["SendBank", "Send"],
                    &["Parameter.value()", "SettableRangedValue.setImmediately(double)", "RangedValue.get()"],
                )
                .writes(),
            )
            .handler(|args, ctx| async move {
                let track = args.i64("trackIndex");
                let send = args.i64("sendIndex");
                let value = args.f64("value");
                let mut params = JsonMap::new();
                params.insert("trackIndex".into(), json!(track));
                params.insert("sendIndex".into(), json!(send));
                params.insert("value".into(), args.value("value"));
                if args.has("channelId") {
                    params.insert("channelId".into(), args.value("channelId"));
                }
                let c = &ctx;
                write_with_readback(
                    c,
                    json!({ "trackIndex": track, "sendIndex": send, "value": args.value("value") }),
                    "send.set",
                    Value::Object(params),
                    move || async move { read_send(c, track, send).await },
                    |rb| approx(rb.get("value"), value, 0.002),
                )
                .await
            }),
        ToolDef::new("bitwig_return_track_list", "List return (effect) tracks", ToolKind::Read)
            .describe("Lists the effect/return tracks (name, channelId, mute, solo, volume, pan).")
            .capability(
                cap(
                    &["TrackBank", "Track"],
                    &[
                        "ControllerHost.createEffectTrackBank(int,int)",
                        "Bank.itemCount()",
                        "DeviceChain.name()",
                        "Channel.volume()",
                        "Channel.pan()",
                        "Channel.mute()",
                        "Channel.solo()",
                    ],
                )
                .limits(&["Window of 8 return tracks."]),
            )
            .handler(|_args, ctx| async move { Ok(ok_spread(ctx.call("return.list", json!({})).await?)) }),
        ToolDef::new("bitwig_return_track_get", "Read one return track", ToolKind::Read)
            .describe("Reads one effect/return track by index.")
            .input(fields(vec![("returnIndex", int(0, RETURN_BANK_SIZE - 1))]))
            .capability(cap(
                &["TrackBank", "Track"],
                &["ControllerHost.createEffectTrackBank(int,int)", "Bank.getItemAt(int)"],
            ))
            .handler(|args, ctx| async move {
                let index = args.i64("returnIndex");
                let list = ctx.call("return.list", json!({})).await?;
                let wanted = json!(format!("return-{index}"));
                let found = list
                    .get("returns")
                    .and_then(Value::as_array)
                    .and_then(|returns| {
                        returns
                            .iter()
                            .filter_map(Value::as_object)
                            .find(|r| r.get("id") == Some(&wanted))
                            .cloned()
                    })
                    .ok_or_else(|| BitwigError::invalid_id(format!("No return track at index {index}")))?;
                Ok(ok_with(json!({ "returnTrack": found })))
            }),
        ToolDef::new("bitwig_master_get", "Read master track", ToolKind::Read)
            .describe("Reads the master track (name, mute, volume, pan with display text).")
            .capability(cap(
                &["MasterTrack"],
                &["ControllerHost.createMasterTrack(int)", "Channel.volume()", "Channel.pan()", "Channel.mute()"],
            ))
            .handler(|_args, ctx| async move {
                Ok(ok_with(json!({ "master": ctx.call("master.get", json!({})).await? })))
            }),
        ToolDef::new("bitwig_master_set", "Set master track", ToolKind::Write)
            .describe("Sets master mute, volume or pan (one field per call; volume/pan via setImmediately) and verifies it by readback.")
            .input(fields(vec![
                ("field", one_of(&["mute", "volume", "pan"])),
                ("value", any_of(vec![schema::boolean(), unit_interval()])),
            ]))
            .capability(
                cap(
                    &["MasterTrack"],
                    &["Channel.mute()", "SettableBooleanValue.set(boolean)", "SettableRangedValue.setImmediately(double)"],
                )
                .writes(),
            )
            .handler(|args, ctx| async move {
                let field = args.str("field");
                let value = args.value("value");
                if (field == "mute") != value.is_boolean() {
                    return Err(BitwigError::invalid_argument("mute needs a boolean, volume/pan need a number 0..1"));
                }
                let mut mutation = JsonMap::new();
                mutation.insert("master".into(), Value::Bool(true));
                mutation.insert(field.clone(), value.clone());
                let c = &ctx;
                let f = field.as_str();
                let v = &value;
                write_with_readback(
                    c,
                    Value::Object(mutation),
                    "master.set",
                    json!({ "field": f, "value": v }),
                    move || async move { read_master_fields(c).await },
                    move |rb| match v.as_bool() {
                        Some(b) => rb.get(f) == Some(&Value::Bool(b)),
                        None => approx(rb.get(f), v.as_f64().unwrap_or(f64::NAN), 0.002),
                    },
                )
                .await
            }),
        ToolDef::new("bitwig_crossfade_get", "Read crossfader", ToolKind::Read)
            .describe("Reads the global crossfader (normalized 0..1 and display text) from Transport.crossfade().")
            .capability(cap(
                &["Transport"],
                &["Transport.crossfade()", "RangedValue.get()", "RangedValue.displayedValue()"],
            ))
            .handler(|_args, ctx| async move { Ok(ok_spread(read_crossfade(&ctx).await?)) }),
        ToolDef::new("bitwig_crossfade_set", "Set crossfader", ToolKind::Write)
            .describe("Sets the global crossfader (0 = A, 0.5 = center, 1 = B) via setImmediately and verifies it by readback.")
            .input(fields(vec![("value", unit_interval())]))
            .capability(cap(&["Transport"], &["Transport.crossfade()", "SettableRangedValue.setImmediately(double)"]).writes())
            .handler(|args, ctx| async move {
                let value = args.f64("value");
                let c = &ctx;
                write_with_readback(
                    c,
                    json!({ "crossfade": args.value("value") }),
                    "crossfade.set",
                    json!({ "value": args.value("value") }),
                    move || async move { read_crossfade(c).await },
                    |rb| approx(rb.get("crossfade"), value, 0.002),
                )
                .await
            }),
        ToolDef::new("bitwig_mixer_get", "Read mixer overview", ToolKind::Read)
            .describe("One read of the whole mixer: all main tracks (volume, pan, mute, solo, arm), return tracks, master and crossfader. Each part is read independently from Bitwig.")
            .capability(cap(
                &["TrackBank", "MasterTrack", "Transport"],
                &["(combines track.list, return.list, master.get, transport.get)"],
            ))
            .handler(|_args, ctx| async move {
                let tracks = ctx.call("track.list", json!({})).await?;
                let returns = ctx.call("return.list", json!({})).await?;
                let master = ctx.call("master.get", json!({})).await?;
                let transport = ctx.call("transport.get", json!({})).await?;
                let mut out = JsonMap::new();
                out.insert("ok".into(), Value::Bool(true));
                // Missing parts stay missing, like `undefined` in the TypeScript response.
                if let Some(v) = tracks.get("tracks") {
                    out.insert("tracks".into(), v.clone());
                }
                if let Some(v) = returns.get("returns") {
                    out.insert("returns".into(), v.clone());
                }
                out.insert("master".into(), Value::Object(master));
                for key in ["crossfade", "crossfadeDisplay"] {
                    if let Some(v) = transport.get(key) {
                        out.insert(key.into(), v.clone());
                    }
                }
                Ok(out)
            }),
    ]
}
