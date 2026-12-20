//! Event polling, per-session event subscriptions and track monitor mode (port of mcp-ts/src/tools/events.ts).
use super::notes::with_default;
use super::schema::{self, Prop, array, string_len};
use super::{
    Args, Capability, Ctx, ToolDef, ToolKind, channel_id_guard, fields, matches_event_pattern,
    track_index, write_with_readback,
};
use crate::errors::{BitwigError, BitwigResult, ErrorCode};
use crate::util::{JsonMap, ok_with, to_map};
use serde_json::{Value, json};

/// Events the extension and the bridge emit today.
pub const KNOWN_EVENTS: [&str; 14] = [
    "connection.state",
    "bridge.hello",
    "project.name",
    "transport.isPlaying",
    "transport.tempo",
    "track.name",
    "track.mute",
    "track.solo",
    "track.arm",
    "device.count",
    "device.enabled",
    "clipslot.content",
    "clipslot.playing",
    "clip.note",
];

/// Allowed event pattern: an event name, "prefix.*" or "*".
pub const EVENT_PATTERN: &str = r"^(\*|[a-z]+(\.[a-zA-Z]+)?(\.\*)?)$";

fn pattern() -> Prop {
    schema::pattern(EVENT_PATTERN).desc(format!(
        "An event name ({}), a prefix like \"track.*\", or \"*\" for all",
        KNOWN_EVENTS.join(", ")
    ))
}

fn patterns() -> Prop {
    array(pattern(), Some(1), Some(20))
}

fn event_cap(methods: &[&str]) -> Capability {
    Capability::new("events")
        .types(&["Transport", "Track", "Application"])
        .methods(methods)
        .events()
        .limits(&[
            "Only the listed events are emitted. clip.note covers the visible grid of the launcher and arranger cursor clips; selecting another clip reports its notes as changes.",
            "Values Bitwig reports right after the extension starts (its first 2 s) are not changes and are not sent.",
            "The server keeps the last 500 events; older ones are dropped.",
        ])
}

fn monitor_cap() -> Capability {
    Capability::new("tracks")
        .types(&["Track", "SettableEnumValue", "EnumDefinition"])
        .methods(&[
            "Track.monitorMode()",
            "EnumValue.enumDefinition()",
            "EnumDefinition.valueDefinitionAt(int)",
            "EnumValueDefinition.getId()",
        ])
        .limits(&["Valid mode ids are not documented; they are read from the value's EnumDefinition in Bitwig at runtime."])
}

fn no_session() -> BitwigError {
    BitwigError::new(
        ErrorCode::BitwigUnsupported,
        "Subscriptions need an MCP session",
    )
}

fn string_list(args: &Args, key: &str) -> Option<Vec<String>> {
    args.get(key).and_then(Value::as_array).map(|items| {
        items
            .iter()
            .filter_map(Value::as_str)
            .map(String::from)
            .collect()
    })
}

fn events_poll(args: Args, ctx: Ctx) -> BitwigResult<JsonMap> {
    let after = args.opt_str("afterEventId");
    let limit = args.opt_i64("limit").unwrap_or(100).max(0) as usize;
    let filter = string_list(&args, "events");
    let all = ctx.adapter.events(after.as_deref(), 500);
    let last_event_id = all
        .last()
        .map(|e| Value::String(e.event_id.clone()))
        .or_else(|| after.clone().map(Value::String))
        .unwrap_or(Value::Null);
    let events: Vec<Value> = all
        .iter()
        .filter(|e| {
            filter
                .as_ref()
                .is_none_or(|ps| ps.iter().any(|p| matches_event_pattern(&e.event, p)))
        })
        .take(limit)
        .map(|e| serde_json::to_value(e).unwrap_or(Value::Null))
        .collect();
    Ok(ok_with(json!({
        "count": events.len(),
        "lastEventId": last_event_id,
        "events": events,
    })))
}

async fn monitor_get(ctx: &Ctx, track: i64) -> BitwigResult<JsonMap> {
    ctx.call("track.monitorGet", json!({ "trackIndex": track }))
        .await
}

async fn monitor_set(args: Args, ctx: Ctx) -> BitwigResult<JsonMap> {
    let track = args.i64("trackIndex");
    let mode = args.str("mode");
    let before = monitor_get(&ctx, track).await?;
    if let Some(channel_id) = args.opt_str("channelId")
        && before.get("channelId") != Some(&Value::String(channel_id))
    {
        return Err(BitwigError::invalid_id(
            "channelId does not match the track at this index",
        ));
    }
    let ids: Vec<&str> = before
        .get("values")
        .and_then(Value::as_array)
        .map(|values| {
            values
                .iter()
                .filter_map(|v| v.get("id").and_then(Value::as_str))
                .collect()
        })
        .unwrap_or_default();
    if !ids.contains(&mode.as_str()) {
        return Err(BitwigError::invalid_argument(format!(
            "mode must be one of: {}",
            ids.join(", ")
        )));
    }
    let mut mutation = to_map(json!({ "trackIndex": track, "mode": mode }));
    if let Some(previous) = before.get("mode") {
        mutation.insert("previous".into(), previous.clone());
    }
    let c = &ctx;
    let wanted = mode.clone();
    write_with_readback(
        c,
        Value::Object(mutation),
        "track.monitorSet",
        json!({ "trackIndex": track, "mode": mode }),
        move || monitor_get(c, track),
        move |rb| rb.get("mode").and_then(Value::as_str) == Some(wanted.as_str()),
    )
    .await
}

pub fn tools() -> Vec<ToolDef> {
    vec![
        ToolDef::new("bitwig_events_poll", "Read buffered events", ToolKind::Read)
            .describe("Returns events buffered by the server since afterEventId (exclusive), oldest first, optionally filtered by name patterns. Works without a subscription.")
            .input(fields(vec![
                ("afterEventId", string_len(1, None).opt()),
                ("limit", with_default(schema::int(1, 500), json!(100))),
                ("events", patterns().opt()),
            ]))
            .capability(event_cap(&["(bridge event buffer)"]))
            .handler(|args, ctx| async move { events_poll(args, ctx) }),
        ToolDef::new("bitwig_event_subscribe", "Subscribe to events", ToolKind::Meta)
            .describe("Sends matching events to this MCP session as notifications/message (logger \"bitwig.events\", data = the event). Replaces any earlier filter of this session. The client needs an open notification stream (GET /mcp with the session id); events missed meanwhile can be read with bitwig_events_poll.")
            .input(fields(vec![("events", patterns())]))
            .capability(event_cap(&["(bridge event stream)", "notifications/message"]))
            .handler(|args, ctx| async move {
                let session = ctx.session.as_ref().ok_or_else(no_session)?;
                let subscribed = session.subscribe(string_list(&args, "events").unwrap_or_default());
                Ok(ok_with(json!({ "subscribed": subscribed, "knownEvents": KNOWN_EVENTS })))
            }),
        ToolDef::new("bitwig_event_unsubscribe", "Stop event notifications", ToolKind::Meta)
            .describe("Stops the event notifications of this MCP session.")
            .capability(event_cap(&["notifications/message"]))
            .handler(|_args, ctx| async move {
                let session = ctx.session.as_ref().ok_or_else(no_session)?;
                let previous = session.subscribed();
                session.unsubscribe();
                Ok(ok_with(json!({ "unsubscribed": previous })))
            }),
        ToolDef::new("bitwig_track_monitor_get", "Read track monitor mode", ToolKind::Read)
            .describe("Reads a track's input monitor mode and the valid mode ids (with display names) that Bitwig reports for it.")
            .input(fields(vec![("trackIndex", track_index())]))
            .capability(monitor_cap())
            .handler(|args, ctx| async move { Ok(ok_with(Value::Object(monitor_get(&ctx, args.i64("trackIndex")).await?))) }),
        ToolDef::new("bitwig_track_monitor_set", "Set track monitor mode", ToolKind::Write)
            .describe("Sets a track's input monitor mode to one of the ids bitwig_track_monitor_get lists, verified by readback.")
            .input(fields(vec![
                ("trackIndex", track_index()),
                ("channelId", channel_id_guard()),
                ("mode", string_len(1, Some(64))),
            ]))
            .capability(
                monitor_cap()
                    .writes()
                    .methods(&["Track.monitorMode()", "SettableEnumValue.set(String)", "EnumDefinition.valueDefinitionFor(String)"]),
            )
            .handler(monitor_set),
    ]
}
