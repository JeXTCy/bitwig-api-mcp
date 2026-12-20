//! Track tools: list/read tracks, mute/solo/arm/volume/pan/name/color with readback, create and delete.
//! Port of mcp-ts/src/tools/tracks.ts.
use super::schema::{self, object, one_of, string_len};
use super::{
    Args, Capability, Ctx, ToolDef, ToolKind, channel_id_guard, confirm_true, fields, track_index,
    unit_interval, write_with_readback,
};
use crate::errors::{BitwigError, BitwigResult, ErrorCode};
use crate::util::{JsonMap, approx, ok_with};
use serde_json::{Value, json};

async fn read_track(ctx: &Ctx, index: i64) -> BitwigResult<JsonMap> {
    ctx.call("track.get", json!({ "trackIndex": index })).await
}

fn cap(methods: &[&str]) -> Capability {
    Capability::new("tracks")
        .types(&["TrackBank", "Track", "Channel"])
        .methods(&[
            "ControllerHost.createMainTrackBank(int,int,int)",
            "Bank.getItemAt(int)",
        ])
        .more_methods(methods)
        .limits(&["Tracks are addressed by index in a 64-track main track bank window starting at the first track; tracks beyond 64 are not reachable."])
}

const FIELDS: [&str; 7] = ["mute", "solo", "arm", "volume", "pan", "name", "color"];

fn field_methods(field: &str) -> &'static [&'static str] {
    match field {
        "mute" => &["Channel.mute()", "SettableBooleanValue.set(boolean)"],
        "solo" => &["Channel.solo()", "SettableBooleanValue.set(boolean)"],
        "arm" => &["Track.arm()", "SettableBooleanValue.set(boolean)"],
        // setImmediately ignores the user's controller take-over mode; set(double) may silently not apply under pick-up.
        "volume" => &[
            "Channel.volume()",
            "SettableRangedValue.setImmediately(double)",
            "RangedValue.get()",
            "RangedValue.displayedValue()",
        ],
        "pan" => &[
            "Channel.pan()",
            "SettableRangedValue.setImmediately(double)",
            "RangedValue.get()",
            "RangedValue.displayedValue()",
        ],
        "name" => &["DeviceChain.name()", "SettableStringValue.set(String)"],
        "color" => &[
            "Channel.color()",
            "SettableColorValue.set(float,float,float)",
            "ColorValue.red()/green()/blue()",
        ],
        _ => &[],
    }
}

fn color_schema() -> schema::Prop {
    object(vec![
        ("red", unit_interval()),
        ("green", unit_interval()),
        ("blue", unit_interval()),
    ])
    .desc("RGB components 0..1")
}

fn verify_field(field: &str, value: &Value, readback: &JsonMap) -> bool {
    let actual = readback.get(field);
    match field {
        "mute" | "solo" | "arm" | "name" => actual == Some(value),
        "volume" | "pan" => value
            .as_f64()
            .is_some_and(|want| approx(actual, want, 0.002)),
        "color" => {
            let Some(got) = actual.and_then(Value::as_object) else {
                return false;
            };
            ["red", "green", "blue"].iter().all(|k| {
                value
                    .get(*k)
                    .and_then(Value::as_f64)
                    .is_some_and(|want| approx(got.get(*k), want, 0.01))
            })
        }
        _ => false,
    }
}

async fn set_track_field(
    ctx: &Ctx,
    index: i64,
    channel_id: Option<String>,
    field: &str,
    value: Value,
) -> BitwigResult<JsonMap> {
    let mut params = JsonMap::new();
    params.insert("trackIndex".into(), json!(index));
    params.insert("field".into(), json!(field));
    params.insert("value".into(), value.clone());
    if let Some(ch) = &channel_id {
        params.insert("channelId".into(), json!(ch));
    }
    let mut mutation = JsonMap::new();
    mutation.insert("trackId".into(), json!(format!("track-{index}")));
    mutation.insert("trackIndex".into(), json!(index));
    mutation.insert(field.into(), value.clone());
    write_with_readback(
        ctx,
        Value::Object(mutation),
        "track.set",
        Value::Object(params),
        || read_track(ctx, index),
        |rb| {
            channel_id
                .as_deref()
                .is_none_or(|ch| rb.get("channelId").and_then(Value::as_str) == Some(ch))
                && verify_field(field, &value, rb)
        },
    )
    .await
}

fn field_setter(field: &'static str, value_schema: schema::Prop, title: &str) -> ToolDef {
    let ranged = field == "volume" || field == "pan";
    let name = if ranged {
        format!("bitwig_track_{field}_set")
    } else {
        format!("bitwig_track_{field}")
    };
    let extra = if ranged {
        "Value is the normalized parameter value 0..1 (0.5 = center for pan); the readback also returns Bitwig's display text."
    } else {
        ""
    };
    ToolDef::new(name, title, ToolKind::Write)
        .describe(format!(
            "{title} on one track and verify by independent track readback. {extra}"
        ))
        .input(fields(vec![
            ("trackIndex", track_index()),
            ("channelId", channel_id_guard()),
            ("value", value_schema),
        ]))
        .capability(cap(field_methods(field)).writes().events())
        .handler(move |args, ctx| async move {
            set_track_field(
                &ctx,
                args.i64("trackIndex"),
                args.opt_str("channelId"),
                field,
                args.value("value"),
            )
            .await
        })
}

fn field_getter(field: &'static str) -> ToolDef {
    let methods: Vec<&str> = field_methods(field)
        .iter()
        .copied()
        .filter(|m| !m.contains(".set"))
        .collect();
    let suffix = if field == "color" {
        " (RGB 0..1)"
    } else {
        " (normalized 0..1 plus display text)"
    };
    ToolDef::new(
        format!("bitwig_track_{field}_get"),
        format!("Read track {field}"),
        ToolKind::Read,
    )
    .describe(format!("Reads the observed {field} of one track{suffix}."))
    .input(fields(vec![("trackIndex", track_index())]))
    .capability(cap(&methods).events())
    .handler(move |args, ctx| async move {
        let index = args.i64("trackIndex");
        let track = read_track(&ctx, index).await?;
        let mut out = ok_with(json!({}));
        if let Some(v) = track.get("trackId") {
            out.insert("trackId".into(), v.clone());
        }
        out.insert("trackIndex".into(), json!(index));
        if let Some(v) = track.get("channelId") {
            out.insert("channelId".into(), v.clone());
        }
        if let Some(v) = track.get(field) {
            out.insert(field.into(), v.clone());
        }
        if field != "color" {
            let key = format!("{field}Display");
            if let Some(v) = track.get(&key) {
                out.insert(key, v.clone());
            }
        }
        Ok(out)
    })
}

async fn track_update(args: Args, ctx: Ctx) -> BitwigResult<JsonMap> {
    let index = args.i64("trackIndex");
    let channel_id = args.opt_str("channelId");
    let present: Vec<&str> = FIELDS.into_iter().filter(|f| args.has(f)).collect();
    if present.is_empty() {
        return Err(BitwigError::new(
            ErrorCode::BitwigInvalidArgument,
            "Give at least one field to update",
        ));
    }
    let mut applied: Vec<Value> = Vec::new();
    for field in present {
        match set_track_field(&ctx, index, channel_id.clone(), field, args.value(field)).await {
            Ok(result) => {
                let mut entry = JsonMap::new();
                entry.insert("field".into(), json!(field));
                entry.extend(result);
                applied.push(Value::Object(entry));
            }
            Err(error) => {
                let mut details = JsonMap::new();
                details.insert("applied".into(), Value::Array(applied));
                details.insert("failedField".into(), json!(field));
                if let Some(extra) = error.details {
                    details.extend(extra);
                }
                return Err(
                    BitwigError::new(error.code, format!("{field}: {}", error.message))
                        .with_details(Value::Object(details)),
                );
            }
        }
    }
    Ok(ok_with(json!({
        "trackId": format!("track-{index}"),
        "readbackVerified": true,
        "applied": applied,
    })))
}

async fn track_create(args: Args, ctx: Ctx) -> BitwigResult<JsonMap> {
    ctx.assert_writable_project().await?;
    let kind = args.str("type");
    let position = args.i64("position");
    let before = ctx.call("track.list", json!({})).await?;
    let before_count = before
        .get("count")
        .filter(|v| v.is_number())
        .cloned()
        .unwrap_or(json!(-1));
    let expected = before_count.as_f64().unwrap_or(-1.0) + 1.0;
    let c = &ctx;
    write_with_readback(
        c,
        json!({ "type": kind, "position": position }),
        "track.create",
        json!({ "type": kind, "position": position }),
        || {
            let before_count = before_count.clone();
            async move {
                let list = c.call("track.list", json!({})).await?;
                let mut rb = JsonMap::new();
                if let Some(count) = list.get("count") {
                    rb.insert("count".into(), count.clone());
                }
                rb.insert("countBefore".into(), before_count);
                Ok(rb)
            }
        },
        |rb| rb.get("count").and_then(Value::as_f64) == Some(expected),
    )
    .await
}

async fn track_delete(args: Args, ctx: Ctx) -> BitwigResult<JsonMap> {
    let index = args.i64("trackIndex");
    let channel_id = args.str("channelId");
    let c = &ctx;
    let ch = channel_id.as_str();
    write_with_readback(
        c,
        json!({ "trackId": format!("track-{index}"), "channelId": channel_id, "deleted": true }),
        "track.delete",
        json!({ "trackIndex": index, "channelId": channel_id }),
        || async move {
            let list = c.call("track.list", json!({})).await?;
            let still_present =
                list.get("tracks")
                    .and_then(Value::as_array)
                    .is_some_and(|tracks| {
                        tracks
                            .iter()
                            .any(|t| t.get("channelId").and_then(Value::as_str) == Some(ch))
                    });
            let mut rb = JsonMap::new();
            if let Some(count) = list.get("count") {
                rb.insert("count".into(), count.clone());
            }
            rb.insert("channelIdStillPresent".into(), json!(still_present));
            Ok(rb)
        },
        |rb| rb.get("channelIdStillPresent") == Some(&Value::Bool(false)),
    )
    .await
}

pub fn tools() -> Vec<ToolDef> {
    let all_methods: Vec<&str> = FIELDS
        .iter()
        .flat_map(|f| field_methods(f).iter().copied())
        .collect();
    vec![
        ToolDef::new("bitwig_track_list", "List tracks", ToolKind::Read)
            .describe("Lists existing tracks of the main track bank (index, channelId, name, type, group flag, color, mute/solo/arm, volume, pan).")
            .capability(
                cap(&[
                    "Bank.itemCount()",
                    "ObjectProxy.exists()",
                    "Channel.channelId()",
                    "Channel.channelIndex()",
                    "DeviceChain.name()",
                    "Track.trackType()",
                    "Track.isGroup()",
                    "Channel.color()",
                    "Channel.mute()",
                    "Channel.solo()",
                    "Track.arm()",
                    "Channel.volume()",
                    "Channel.pan()",
                ])
                .events(),
            )
            .handler(|_args, ctx| async move {
                Ok(ok_with(Value::Object(ctx.call("track.list", json!({})).await?)))
            }),
        ToolDef::new("bitwig_track_get", "Read one track", ToolKind::Read)
            .describe("Reads all observed fields of one track by index.")
            .input(fields(vec![("trackIndex", track_index())]))
            .capability(
                cap(&[
                    "ObjectProxy.exists()",
                    "Channel.channelId()",
                    "DeviceChain.name()",
                    "Track.trackType()",
                    "Track.isGroup()",
                    "Channel.color()",
                    "Channel.mute()",
                    "Channel.solo()",
                    "Track.arm()",
                    "Channel.volume()",
                    "Channel.pan()",
                    "Track.canHoldNoteData()",
                    "Track.canHoldAudioData()",
                ])
                .events(),
            )
            .handler(|args, ctx| async move {
                let track = read_track(&ctx, args.i64("trackIndex")).await?;
                Ok(ok_with(json!({ "track": track })))
            }),
        field_setter("mute", schema::boolean(), "Set track mute"),
        field_setter("solo", schema::boolean(), "Set track solo"),
        field_setter("arm", schema::boolean(), "Set track record arm"),
        field_getter("volume"),
        field_setter("volume", unit_interval(), "Set track volume"),
        field_getter("pan"),
        field_setter("pan", unit_interval(), "Set track pan"),
        field_getter("color"),
        ToolDef::new("bitwig_track_color_set", "Set track color", ToolKind::Write)
            .describe("Sets the track color (RGB 0..1) via SettableColorValue.set and verifies the observed color.")
            .input(fields(vec![
                ("trackIndex", track_index()),
                ("channelId", channel_id_guard()),
                ("color", color_schema()),
            ]))
            .capability(cap(field_methods("color")).writes())
            .handler(|args, ctx| async move {
                set_track_field(&ctx, args.i64("trackIndex"), args.opt_str("channelId"), "color", args.value("color")).await
            }),
        ToolDef::new("bitwig_track_name_set", "Rename track", ToolKind::Write)
            .describe("Renames one track via DeviceChain.name().set(String) and verifies the observed name.")
            .input(fields(vec![
                ("trackIndex", track_index()),
                ("channelId", channel_id_guard()),
                ("name", string_len(1, Some(128))),
                ("confirm", confirm_true()),
            ]))
            .capability(cap(field_methods("name")).writes())
            .handler(|args, ctx| async move {
                set_track_field(&ctx, args.i64("trackIndex"), args.opt_str("channelId"), "name", args.value("name")).await
            }),
        ToolDef::new("bitwig_track_update", "Update several track fields", ToolKind::Write)
            .describe("Applies the given fields one after another, each with its own readback. Stops at the first failure and reports which fields were applied.")
            .input(fields(vec![
                ("trackIndex", track_index()),
                ("channelId", channel_id_guard()),
                ("mute", schema::boolean().opt()),
                ("solo", schema::boolean().opt()),
                ("arm", schema::boolean().opt()),
                ("volume", unit_interval().opt()),
                ("pan", unit_interval().opt()),
                ("name", string_len(1, Some(128)).opt()),
                ("color", color_schema().opt()),
                ("confirm", confirm_true()),
            ]))
            .capability(cap(&all_methods).writes())
            .handler(track_update),
        ToolDef::new("bitwig_track_create", "Create track", ToolKind::Write)
            .describe("Creates an instrument, audio or effect track at a position via Application.create*Track(int) and verifies that the main track bank count grew by one.")
            .input(fields(vec![
                ("type", one_of(&["instrument", "audio", "effect"])),
                ("position", schema::int(-1, 1024).desc("Insert position; -1 appends at the end")),
                ("confirm", confirm_true()),
            ]))
            .capability(
                cap(&[
                    "Application.createInstrumentTrack(int)",
                    "Application.createAudioTrack(int)",
                    "Application.createEffectTrack(int)",
                    "Bank.itemCount()",
                ])
                .writes()
                .limits(&["The API call returns no handle; verification is a track-count increase, so a concurrent change by the user could be mistaken for the new track."]),
            )
            .handler(track_create),
        ToolDef::new("bitwig_track_delete", "Delete track", ToolKind::Write)
            .describe("Deletes exactly one track via DeleteableObject.deleteObject(). Requires confirm and the track's channelId from a previous read; verifies the channelId is gone.")
            .destructive(true)
            .input(fields(vec![
                ("trackIndex", track_index()),
                ("channelId", string_len(1, None).desc("Required Channel.channelId() of the track to delete")),
                ("confirm", confirm_true()),
            ]))
            .capability(cap(&["DeleteableObject.deleteObject()", "Channel.channelId()"]).writes())
            .handler(track_delete),
    ]
}
