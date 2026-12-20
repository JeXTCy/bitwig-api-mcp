//! Transport tools: play state, tempo, position, arranger loop, metronome.
use super::schema::{self, num, num_gt};
use super::{Args, Capability, Ctx, ToolDef, ToolKind, confirm_true, fields, write_with_readback};
use crate::errors::{BitwigError, BitwigResult, ErrorCode};
use crate::util::{JsonMap, approx, ok_with, pick};
use serde_json::{Value, json};

async fn read_transport(ctx: &Ctx) -> BitwigResult<JsonMap> {
    ctx.call("transport.get", json!({})).await
}

fn base(methods: &[&str]) -> Capability {
    Capability::new("transport")
        .types(&["Transport"])
        .methods(methods)
}

/// Shared by play/stop/record and bitwig_transport_control.
async fn transport_action(ctx: &Ctx, action: &str) -> BitwigResult<JsonMap> {
    let before = read_transport(ctx).await?;
    let was_recording = before.get("isRecording") == Some(&Value::Bool(true));
    let action_owned = action.to_string();
    write_with_readback(
        ctx,
        json!({ "action": action }),
        &format!("transport.{action}"),
        json!({}),
        || async {
            Ok(pick(
                &read_transport(ctx).await?,
                &["isPlaying", "isRecording"],
            ))
        },
        move |rb| {
            if action_owned == "record" {
                rb.get("isRecording") == Some(&Value::Bool(!was_recording))
            } else {
                rb.get("isPlaying") == Some(&Value::Bool(action_owned == "play"))
            }
        },
    )
    .await
}

async fn position_attempt(ctx: &Ctx, beats: f64) -> BitwigResult<JsonMap> {
    write_with_readback(
        ctx,
        json!({ "beats": beats }),
        "transport.setPosition",
        json!({ "beats": beats }),
        || async {
            Ok(pick(
                &read_transport(ctx).await?,
                &["positionBeats", "isPlaying"],
            ))
        },
        |rb| {
            rb.get("isPlaying") == Some(&Value::Bool(false))
                && approx(rb.get("positionBeats"), beats, 0.001)
        },
    )
    .await
}

async fn position_set(args: Args, ctx: Ctx) -> BitwigResult<JsonMap> {
    let beats = args.f64("beats");
    let current = read_transport(&ctx).await?;
    if current.get("isPlaying") == Some(&Value::Bool(true))
        || approx(current.get("positionBeats"), beats, 0.001)
    {
        return position_attempt(&ctx, beats).await;
    }
    match position_attempt(&ctx, beats).await {
        Err(error) if error.code == ErrorCode::BitwigReadbackFailed => {
            position_attempt(&ctx, beats + 1.0).await?;
            let mut result = position_attempt(&ctx, beats).await?;
            result.insert("viaNudge".into(), Value::Bool(true));
            Ok(result)
        }
        other => other,
    }
}

fn action_tool(action: &'static str) -> ToolDef {
    let record = action == "record";
    let description = if record {
        "Toggles arranger recording via Transport.record() (requires confirm) and verifies Transport.isArrangerRecordEnabled() changed. Switching it on while stopped also starts playback and records on armed tracks (seen live); switching it off leaves playback running, so call bitwig_transport_stop afterwards.".to_string()
    } else {
        format!(
            "Calls Transport.{action}() and verifies Transport.isPlaying() is {}.",
            action == "play"
        )
    };
    let methods: Vec<String> = if record {
        vec![
            "Transport.record()".into(),
            "Transport.isArrangerRecordEnabled()".into(),
        ]
    } else {
        vec![
            format!("Transport.{action}()"),
            "Transport.isPlaying()".into(),
        ]
    };
    let method_refs: Vec<&str> = methods.iter().map(String::as_str).collect();
    let limits: &[&str] = match action {
        "play" => &["Needs an active audio engine for the project (Application.hasActiveEngine)."],
        "record" => {
            &["Starts playback and recording on armed tracks; recorded clips stay in the project."]
        }
        _ => &[],
    };
    ToolDef::new(
        format!("bitwig_transport_{action}"),
        format!("Transport {action}"),
        ToolKind::Write,
    )
    .describe(description)
    .destructive(record)
    .input(if record {
        fields(vec![("confirm", confirm_true())])
    } else {
        fields(vec![])
    })
    .capability(base(&method_refs).writes().limits(limits))
    .handler(move |_args, ctx| async move { transport_action(&ctx, action).await })
}

pub fn tools() -> Vec<ToolDef> {
    let mut tools = vec![
        ToolDef::new("bitwig_transport_get", "Read transport state", ToolKind::Read)
            .describe("Reads play/record state, tempo (BPM), position in beats, arranger loop and metronome from observed Transport values.")
            .capability(
                base(&[
                    "Transport.isPlaying()",
                    "Transport.isArrangerRecordEnabled()",
                    "Transport.tempo()",
                    "Transport.getPosition()",
                    "Transport.playPosition()",
                    "Transport.isArrangerLoopEnabled()",
                    "Transport.arrangerLoopStart()",
                    "Transport.arrangerLoopDuration()",
                    "Transport.isMetronomeEnabled()",
                    "Transport.timeSignature()",
                ])
                .events(),
            )
            .handler(|_args, ctx| async move { Ok(ok_with(json!({ "transport": read_transport(&ctx).await? }))) }),
        ToolDef::new("bitwig_tempo_get", "Read tempo", ToolKind::Read)
            .describe("Reads the transport tempo in BPM (Parameter raw value of Transport.tempo()).")
            .capability(base(&["Transport.tempo()", "RangedValue.getRaw()"]).events())
            .handler(|_args, ctx| async move { Ok(ok_with(Value::Object(pick(&read_transport(&ctx).await?, &["tempoBpm"])))) }),
        ToolDef::new("bitwig_tempo_set", "Set tempo", ToolKind::Write)
            .describe("Sets the tempo in BPM via SettableRangedValue.setRaw on Transport.tempo() and verifies it by independent readback.")
            .input(fields(vec![("bpm", num(20.0, 666.0).desc("Tempo in beats per minute (Bitwig range 20–666)"))]))
            .capability(base(&["Transport.tempo()", "SettableRangedValue.setRaw(double)", "RangedValue.getRaw()"]).writes())
            .handler(|args, ctx| async move {
                let bpm = args.f64("bpm");
                let c = &ctx;
                write_with_readback(
                    c,
                    json!({ "bpm": bpm }),
                    "transport.setTempo",
                    json!({ "bpm": bpm }),
                    || async { Ok(pick(&read_transport(c).await?, &["tempoBpm"])) },
                    |rb| approx(rb.get("tempoBpm"), bpm, 0.01),
                )
                .await
            }),
        ToolDef::new("bitwig_transport_position_get", "Read transport position", ToolKind::Read)
            .describe("Reads the edit position (Transport.getPosition) and the play position (Transport.playPosition) in beats.")
            .capability(base(&["Transport.getPosition()", "Transport.playPosition()"]))
            .handler(|_args, ctx| async move {
                Ok(ok_with(Value::Object(pick(&read_transport(&ctx).await?, &["positionBeats", "playPositionBeats", "isPlaying"]))))
            }),
        ToolDef::new("bitwig_transport_position_set", "Set transport position", ToolKind::Write)
            .describe("Moves the transport position to a beat via Transport.setPosition(double) and verifies Transport.getPosition(). If Bitwig sends no position update because its internal start position already equals the target (seen after stopping playback, when the reported position is still where playback stopped), the server moves to target+1 beat and back, so the readback can confirm the target.")
            .input(fields(vec![("beats", num(0.0, 1_000_000.0).desc("Target position in beats (quarter notes)"))]))
            .capability(base(&["Transport.setPosition(double)", "Transport.getPosition()"]).writes().limits(&[
                "While playing, the position keeps moving; readback accepts the target only when stopped.",
                "After playback stops, Bitwig keeps reporting the stop position although its start position is unchanged; setting that start position sends no update, so the server moves via target+1 beat.",
            ]))
            .handler(position_set),
    ];
    tools.extend(["play", "stop", "record"].map(action_tool));
    tools.extend([
        ToolDef::new("bitwig_transport_control", "Transport control", ToolKind::Write)
            .describe("Single entry point for play, stop and record (record requires confirm). Same API calls and readback as the dedicated tools.")
            .input(fields(vec![
                ("action", schema::one_of(&["play", "stop", "record"])),
                ("confirm", schema::boolean().desc("Required (true) for action=record").opt()),
            ]))
            .capability(
                base(&["Transport.play()", "Transport.stop()", "Transport.record()", "Transport.isPlaying()", "Transport.isArrangerRecordEnabled()"]).writes(),
            )
            .handler(|args, ctx| async move {
                let action = args.str("action");
                if action == "record" && args.opt_bool("confirm") != Some(true) {
                    return Err(BitwigError::invalid_argument("action=record requires confirm: true"));
                }
                transport_action(&ctx, &action).await
            }),
        ToolDef::new("bitwig_transport_loop_get", "Read arranger loop", ToolKind::Read)
            .describe("Reads arranger loop enabled state, start and duration in beats.")
            .capability(base(&["Transport.isArrangerLoopEnabled()", "Transport.arrangerLoopStart()", "Transport.arrangerLoopDuration()"]))
            .handler(|_args, ctx| async move {
                Ok(ok_with(Value::Object(pick(&read_transport(&ctx).await?, &["loopEnabled", "loopStartBeats", "loopDurationBeats"]))))
            }),
        ToolDef::new("bitwig_transport_loop_set", "Set arranger loop", ToolKind::Write)
            .describe("Sets any of arranger loop enabled/start/duration and verifies each requested field by readback.")
            .input(fields(vec![
                ("enabled", schema::boolean().opt()),
                ("startBeats", num(0.0, 1_000_000.0).opt()),
                ("durationBeats", num_gt(0.0, 1_000_000.0).opt()),
            ]))
            .capability(
                base(&[
                    "SettableBooleanValue.set(boolean) on Transport.isArrangerLoopEnabled()",
                    "SettableDoubleValue.set(double) on Transport.arrangerLoopStart()/arrangerLoopDuration()",
                ])
                .writes(),
            )
            .handler(|args, ctx| async move {
                let enabled = args.opt_bool("enabled");
                let start = args.opt_f64("startBeats");
                let duration = args.opt_f64("durationBeats");
                let mut params = JsonMap::new();
                if let Some(v) = enabled {
                    params.insert("enabled".into(), json!(v));
                }
                if let Some(v) = start {
                    params.insert("startBeats".into(), json!(v));
                }
                if let Some(v) = duration {
                    params.insert("durationBeats".into(), json!(v));
                }
                if params.is_empty() {
                    return Err(BitwigError::invalid_argument("Give at least one of enabled, startBeats, durationBeats"));
                }
                let c = &ctx;
                write_with_readback(
                    c,
                    Value::Object(params.clone()),
                    "transport.setLoop",
                    Value::Object(params),
                    || async { Ok(pick(&read_transport(c).await?, &["loopEnabled", "loopStartBeats", "loopDurationBeats"])) },
                    |rb| {
                        enabled.is_none_or(|e| rb.get("loopEnabled") == Some(&Value::Bool(e)))
                            && start.is_none_or(|s| approx(rb.get("loopStartBeats"), s, 0.001))
                            && duration.is_none_or(|d| approx(rb.get("loopDurationBeats"), d, 0.001))
                    },
                )
                .await
            }),
        ToolDef::new("bitwig_metronome_get", "Read metronome", ToolKind::Read)
            .describe("Reads Transport.isMetronomeEnabled().")
            .capability(base(&["Transport.isMetronomeEnabled()"]))
            .handler(|_args, ctx| async move { Ok(ok_with(Value::Object(pick(&read_transport(&ctx).await?, &["metronomeEnabled"])))) }),
        ToolDef::new("bitwig_metronome_set", "Set metronome", ToolKind::Write)
            .describe("Enables or disables the metronome via SettableBooleanValue.set and verifies it.")
            .input(fields(vec![("enabled", schema::boolean())]))
            .capability(base(&["SettableBooleanValue.set(boolean) on Transport.isMetronomeEnabled()"]).writes())
            .handler(|args, ctx| async move {
                let enabled = args.bool("enabled");
                let c = &ctx;
                write_with_readback(
                    c,
                    json!({ "enabled": enabled }),
                    "transport.setMetronome",
                    json!({ "enabled": enabled }),
                    || async { Ok(pick(&read_transport(c).await?, &["metronomeEnabled"])) },
                    |rb| rb.get("metronomeEnabled") == Some(&Value::Bool(enabled)),
                )
                .await
            }),
    ]);
    tools
}
