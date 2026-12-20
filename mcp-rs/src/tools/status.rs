//! Status, capability and project tools.
use super::schema::{self, any_of, record};
use super::{Capability, Ctx, ToolDef, ToolKind, fields, track_index};
use crate::errors::{BitwigError, BitwigResult};
use crate::util::{JsonMap, approx, ok_with};
use serde_json::{Value, json};
use std::collections::BTreeMap;

fn meta(area: &str, methods: &[&str], types: &[&str]) -> Capability {
    Capability::new(area).methods(methods).types(types)
}

/// Status body shared by bitwig_status, the `bitwig://status` resource and GET /status.
pub fn status_json(ctx: &Ctx) -> JsonMap {
    let status = ctx.adapter.status();
    ok_with(json!({
        "server": ctx.server.json(),
        "bridge": { "state": status.state, "connected": status.bridge_connected, "endpoint": status.bridge_endpoint, "adapter": status.adapter },
        "bitwig": {
            "connected": status.bitwig_ready,
            "apiVersion": status.host.api_version,
            "hostVersion": status.host.host_version,
            "hostProduct": status.host.host_product,
            "extensionVersion": status.host.extension_version,
            "protocolVersion": status.host.protocol_version,
        },
        "toolCount": ctx.registry.count(),
        "lastSuccessfulRequestAt": status.last_successful_request_at,
        "lastError": status.last_error,
        "msSinceLastHeartbeat": status.ms_since_last_heartbeat,
    }))
}

async fn readback_verify(args: super::Args, ctx: Ctx) -> BitwigResult<JsonMap> {
    let target = args.str("target");
    if target == "track" && !args.has("trackIndex") {
        return Err(BitwigError::invalid_argument(
            "target=track requires trackIndex",
        ));
    }
    let actual = if target == "transport" {
        ctx.call("transport.get", json!({})).await?
    } else {
        ctx.call("track.get", json!({ "trackIndex": args.i64("trackIndex") }))
            .await?
    };
    let tolerance = args.opt_f64("tolerance").unwrap_or(0.002);
    let expected = args
        .get("expected")
        .and_then(Value::as_object)
        .cloned()
        .unwrap_or_default();
    let mut fields = Vec::new();
    let mut verified = true;
    for (field, want) in expected {
        let value = actual.get(&field);
        let matched = match &want {
            Value::Number(n) => {
                let tol = if field == "tempoBpm" {
                    tolerance.max(0.01)
                } else {
                    tolerance
                };
                approx(value, n.as_f64().unwrap_or_default(), tol)
            }
            other => value == Some(other),
        };
        verified &= matched;
        fields.push(json!({ "field": field, "expected": want, "actual": value.cloned().unwrap_or(Value::Null), "match": matched }));
    }
    Ok(ok_with(
        json!({ "target": target, "verified": verified, "fields": fields }),
    ))
}

pub fn tools() -> Vec<ToolDef> {
    vec![
        ToolDef::new("bitwig_status", "Server, bridge and Bitwig status", ToolKind::Meta)
            .describe("Separates three layers: MCP server process, TCP bridge connection, and Bitwig readiness (confirmed only by a host.ping round trip). Also returns host/API version, tool count, last success, last error and time since the last heartbeat. Never fails because Bitwig is offline.")
            .capability(meta("host", &["Host.getHostApiVersion()", "Host.getHostVersion()", "Host.getHostProduct()"], &["ControllerHost"]))
            .handler(|_args, ctx| async move { Ok(status_json(&ctx)) }),
        ToolDef::new("bitwig_capabilities", "Capabilities summary", ToolKind::Meta)
            .describe("Lists the registered tool names grouped by area and kind, plus the catalog entries that are not implemented and why.")
            .capability(meta("host", &[], &[]))
            .handler(|_args, ctx| async move {
                let matrix = ctx.registry.capability_matrix();
                let mut by_area: BTreeMap<String, Vec<Value>> = BTreeMap::new();
                let mut not_implemented = Vec::new();
                for row in &matrix {
                    if row["kind"] == "tool" {
                        by_area.entry(row["area"].as_str().unwrap_or_default().to_string()).or_default().push(row["name"].clone());
                    } else {
                        not_implemented.push(json!({ "name": row["name"], "status": row["status"], "reason": row["reason"] }));
                    }
                }
                Ok(ok_with(json!({ "toolCount": ctx.registry.count(), "toolsByArea": by_area, "notImplemented": not_implemented })))
            }),
        ToolDef::new("bitwig_capability_matrix", "Capability matrix", ToolKind::Meta)
            .describe("Full capability matrix generated at runtime from the tool registry: status, API types and methods, API version, read/write/event/readback support, limitations and reasons for anything not implemented.")
            .input(fields(vec![("area", schema::string().desc("Filter by area, e.g. transport, tracks").opt())]))
            .capability(meta("host", &[], &[]))
            .handler(|args, ctx| async move {
                let area = args.opt_str("area");
                let rows: Vec<Value> = ctx
                    .registry
                    .capability_matrix()
                    .into_iter()
                    .filter(|row| area.as_deref().is_none_or(|a| row["area"] == a))
                    .collect();
                Ok(ok_with(json!({ "generatedFrom": "runtime tool registry", "rowCount": rows.len(), "rows": rows })))
            }),
        ToolDef::new("bitwig_extension_status", "Extension status", ToolKind::Read)
            .describe("Asks the Bitwig extension itself (host.info over the bridge) for API version, host version/product, extension version and protocol version. Fails with BITWIG_NOT_CONNECTED when the extension is not reachable.")
            .capability(meta("host", &["Host.getHostApiVersion()", "Host.getHostVersion()", "Host.getHostProduct()"], &["ControllerHost"]))
            .handler(|_args, ctx| async move { Ok(ok_with(json!({ "extension": ctx.call("host.info", json!({})).await? }))) }),
        ToolDef::new("bitwig_project_get", "Read project", ToolKind::Read)
            .describe("Reads the active project name, modified flag and whether the audio engine is active.")
            .capability(
                meta("project", &["Application.projectName()", "Project.isModified()", "Application.hasActiveEngine()"], &["Application", "Project"])
                    .limits(&["The API exposes no project file path."]),
            )
            .handler(|_args, ctx| async move { Ok(ok_with(json!({ "project": ctx.call("project.get", json!({})).await? }))) }),
        ToolDef::new("bitwig_readback_verify", "Verify state by independent readback", ToolKind::Read)
            .describe("Reads current state from Bitwig and compares it with expected values. Targets: transport (tempoBpm, isPlaying, metronomeEnabled, loopEnabled, positionBeats) or track (mute, solo, arm, volume, pan, name). Numeric values use a tolerance.")
            .input(fields(vec![
                ("target", schema::one_of(&["transport", "track"])),
                ("trackIndex", track_index().opt()),
                ("expected", record(any_of(vec![schema::number(), schema::boolean(), schema::string()])).desc("Field -> expected value")),
                ("tolerance", schema::num(0.0, 1.0).desc("Numeric tolerance, default 0.002 (tempo uses max(tolerance, 0.01))").opt()),
            ]))
            .capability(meta("readback", &["(uses the read methods of transport.get / track.get)"], &[]))
            .handler(readback_verify),
    ]
}
