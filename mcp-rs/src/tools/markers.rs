//! Arranger cue marker tools: list, create, rename/move, delete.
//! Ported 1:1 from mcp-ts/src/tools/markers.ts.
use super::schema::{self, int, num, string_len};
use super::{Args, Capability, Ctx, ToolDef, ToolKind, confirm_true, fields, write_with_readback};
use crate::errors::{BitwigError, BitwigResult, ErrorCode};
use crate::util::{JsonMap, approx, ok_with};
use serde_json::{Value, json};

pub const MARKER_BANK_SIZE: i64 = 64;

const DEFAULT_LIMITATION: &str = "Window of 64 cue markers in arranger order; indexes shift when markers are added or deleted, so writes take expectedName as a guard.";

fn marker_index() -> schema::Prop {
    int(0, MARKER_BANK_SIZE - 1).desc("0-based index in the cue marker bank")
}

fn cap(methods: &[&str]) -> Capability {
    Capability::new("markers")
        .types(&["Arranger", "CueMarkerBank", "CueMarker"])
        .methods(&[
            "ControllerHost.createArranger()",
            "Arranger.createCueMarkerBank(int)",
        ])
        .more_methods(methods)
        .limits(&[DEFAULT_LIMITATION])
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

/// `approx(a.positionBeats, b.positionBeats)`: false unless both are numbers.
fn approx_value(a: Option<&Value>, b: Option<&Value>, tolerance: f64) -> bool {
    b.and_then(Value::as_f64)
        .is_some_and(|expected| approx(a, expected, tolerance))
}

struct MarkerList {
    /// `count` from the bridge, or -1 when it is not a number.
    count: Value,
    markers: Vec<JsonMap>,
}

impl MarkerList {
    fn count(&self) -> f64 {
        self.count.as_f64().unwrap_or(-1.0)
    }
    fn find(&self, pred: impl Fn(&JsonMap) -> bool) -> Option<JsonMap> {
        self.markers.iter().find(|m| pred(m)).cloned()
    }
}

async fn list_markers(ctx: &Ctx) -> BitwigResult<MarkerList> {
    let list = ctx.call("marker.list", json!({})).await?;
    let count = list
        .get("count")
        .filter(|v| v.is_number())
        .cloned()
        .unwrap_or(json!(-1));
    let markers = list
        .get("markers")
        .and_then(Value::as_array)
        .map(|items| {
            items
                .iter()
                .map(|m| m.as_object().cloned().unwrap_or_default())
                .collect()
        })
        .unwrap_or_default();
    Ok(MarkerList { count, markers })
}

fn count_is(rb: &JsonMap, expected: f64) -> bool {
    rb.get("count").and_then(Value::as_f64) == Some(expected)
}

async fn create(args: Args, ctx: Ctx) -> BitwigResult<JsonMap> {
    ctx.assert_writable_project().await?;
    let c = &ctx;
    let transport = c.call("transport.get", json!({})).await?;
    if transport.get("isPlaying") == Some(&Value::Bool(true)) {
        return Err(BitwigError::new(
            ErrorCode::BitwigMutationRejected,
            "Stop the transport before creating a cue marker",
        ));
    }
    let mut position = transport
        .get("positionBeats")
        .filter(|v| v.is_number())
        .cloned()
        .unwrap_or(json!(0));
    if args.has("positionBeats") {
        let target = args.value("positionBeats");
        let beats = args.f64("positionBeats");
        write_with_readback(
            c,
            json!({ "beats": target }),
            "transport.setPosition",
            json!({ "beats": target }),
            move || async move { c.call("transport.get", json!({})).await },
            |rb| approx(rb.get("positionBeats"), beats, 0.001),
        )
        .await?;
        position = target;
    }
    let pos = position.as_f64().unwrap_or(0.0);
    let before = list_markers(c).await?;
    let b = &before;
    let created = write_with_readback(
        c,
        json!({ "createMarkerAtBeats": position }),
        "marker.create",
        json!({}),
        move || async move {
            let after = list_markers(c).await?;
            let marker = after.find(|m| {
                approx(m.get("positionBeats"), pos, 0.001)
                    && !b.markers.iter().any(|old| {
                        same(old.get("markerIndex"), m.get("markerIndex"))
                            && same(old.get("name"), m.get("name"))
                            && approx_value(old.get("positionBeats"), m.get("positionBeats"), 0.001)
                    })
            });
            let mut rb = JsonMap::new();
            rb.insert("count".into(), after.count.clone());
            rb.insert("countBefore".into(), b.count.clone());
            rb.insert(
                "marker".into(),
                marker.map(Value::Object).unwrap_or(Value::Null),
            );
            Ok(rb)
        },
        |rb| count_is(rb, b.count() + 1.0) && rb.get("marker").is_some_and(|m| !m.is_null()),
    )
    .await?;
    let Some(name) = args.opt_str("name") else {
        return Ok(created);
    };
    let created_readback = created
        .get("readback")
        .and_then(Value::as_object)
        .cloned()
        .unwrap_or_default();
    let marker = created_readback
        .get("marker")
        .and_then(Value::as_object)
        .cloned()
        .unwrap_or_default();
    let marker_index = marker.get("markerIndex").cloned().unwrap_or(Value::Null);
    let mi = &marker_index;
    let n = name.as_str();
    let renamed = write_with_readback(
        c,
        json!({ "markerIndex": mi, "name": n }),
        "marker.rename",
        json!({ "markerIndex": mi, "name": n, "expectedName": marker.get("name") }),
        move || async move {
            Ok(list_markers(c)
                .await?
                .find(|m| same(m.get("markerIndex"), Some(mi)))
                .unwrap_or_default())
        },
        |rb| {
            rb.get("name").and_then(Value::as_str) == Some(n)
                && approx(rb.get("positionBeats"), pos, 0.001)
        },
    )
    .await?;
    Ok(ok_with(json!({
        "mutation": { "positionBeats": position, "name": name },
        "created": created_readback,
        "readback": renamed.get("readback").cloned().unwrap_or(Value::Null),
        "readbackVerified": true,
    })))
}

async fn update(args: Args, ctx: Ctx) -> BitwigResult<JsonMap> {
    let name = args.opt_str("name");
    let position = args.opt_f64("positionBeats");
    if name.is_none() && position.is_none() {
        return Err(BitwigError::invalid_argument(
            "Give name and/or positionBeats",
        ));
    }
    let c = &ctx;
    let mut steps: Vec<Value> = Vec::new();
    let mut current_name = args.str("expectedName");
    let mut index = args.value("markerIndex");
    if let Some(new_name) = &name {
        let idx = &index;
        let nn = new_name.as_str();
        let renamed = write_with_readback(
            c,
            json!({ "markerIndex": idx, "name": nn }),
            "marker.rename",
            json!({ "markerIndex": idx, "name": nn, "expectedName": current_name }),
            move || async move {
                Ok(list_markers(c)
                    .await?
                    .find(|m| same(m.get("markerIndex"), Some(idx)))
                    .unwrap_or_default())
            },
            |rb| rb.get("name").and_then(Value::as_str) == Some(nn),
        )
        .await?;
        steps.push(json!({ "field": "name", "readback": renamed.get("readback") }));
        current_name = new_name.clone();
    }
    if let Some(target) = position {
        let idx = &index;
        let cn = current_name.as_str();
        let moved = write_with_readback(
            c,
            json!({ "markerIndex": idx, "positionBeats": args.value("positionBeats") }),
            "marker.move",
            json!({ "markerIndex": idx, "beats": args.value("positionBeats"), "expectedName": cn }),
            move || async move {
                Ok(list_markers(c)
                    .await?
                    .find(|m| {
                        m.get("name").and_then(Value::as_str) == Some(cn)
                            && approx(m.get("positionBeats"), target, 0.001)
                    })
                    .unwrap_or_default())
            },
            |rb| approx(rb.get("positionBeats"), target, 0.001),
        )
        .await?;
        let readback = moved.get("readback").cloned().unwrap_or(Value::Null);
        if let Some(new_index) = readback.get("markerIndex").filter(|v| !v.is_null()) {
            index = new_index.clone();
        }
        steps.push(json!({ "field": "positionBeats", "readback": readback }));
    }
    let _ = index;
    let mut mutation = JsonMap::new();
    mutation.insert("markerIndex".into(), args.value("markerIndex"));
    if let Some(n) = &name {
        mutation.insert("name".into(), json!(n));
    }
    if args.has("positionBeats") {
        mutation.insert("positionBeats".into(), args.value("positionBeats"));
    }
    Ok(ok_with(json!({
        "mutation": mutation,
        "steps": steps,
        "readbackVerified": true,
    })))
}

async fn delete(args: Args, ctx: Ctx) -> BitwigResult<JsonMap> {
    ctx.assert_writable_project().await?;
    let c = &ctx;
    let index = args.value("markerIndex");
    let expected = args.str("expectedName");
    let before = list_markers(c).await?;
    let target = before
        .find(|m| same(m.get("markerIndex"), Some(&index)))
        .filter(|m| m.get("name").and_then(Value::as_str) == Some(expected.as_str()))
        .ok_or_else(|| {
            BitwigError::invalid_id("Marker index/name does not match the current list")
        })?;
    let b = &before;
    let t = &target;
    write_with_readback(
        c,
        json!({ "markerIndex": index, "name": expected, "deleted": true }),
        "marker.delete",
        json!({ "markerIndex": index, "expectedName": expected }),
        move || async move {
            let after = list_markers(c).await?;
            let still_present = after.markers.iter().any(|m| {
                same(m.get("name"), t.get("name"))
                    && approx_value(m.get("positionBeats"), t.get("positionBeats"), 0.001)
            });
            let mut rb = JsonMap::new();
            rb.insert("count".into(), after.count.clone());
            rb.insert("countBefore".into(), b.count.clone());
            rb.insert("stillPresent".into(), Value::Bool(still_present));
            Ok(rb)
        },
        |rb| count_is(rb, b.count() - 1.0) && rb.get("stillPresent") == Some(&Value::Bool(false)),
    )
    .await
}

fn position_beats() -> schema::Prop {
    num(0.0, 1_000_000.0)
}

pub fn tools() -> Vec<ToolDef> {
    vec![
        ToolDef::new("bitwig_arrangement_marker_list", "List cue markers", ToolKind::Read)
            .describe("Lists arranger cue markers (index, name, position in beats, color).")
            .capability(cap(&[
                "Bank.itemCount()",
                "CueMarker.name()",
                "CueMarker.position()",
                "CueMarker.getColor()",
            ]))
            .handler(|_args, ctx| async move {
                Ok(ok_with(Value::Object(ctx.call("marker.list", json!({})).await?)))
            }),
        ToolDef::new("bitwig_arrangement_marker_create", "Create cue marker", ToolKind::Write)
            .describe("Creates a cue marker with Transport.addCueMarkerAtPlaybackPosition(). The transport must be stopped; the marker is placed at the current position, or first moves the position to positionBeats when given. Verifies count +1 and a marker at that position; optionally renames it and verifies the name separately.")
            .input(fields(vec![
                ("positionBeats", position_beats().opt()),
                ("name", string_len(1, Some(128)).opt()),
                ("confirm", confirm_true()),
            ]))
            .capability(
                cap(&[
                    "Transport.addCueMarkerAtPlaybackPosition()",
                    "Transport.setPosition(double)",
                    "SettableStringValue.set(String)",
                ])
                .writes()
                .limits(&["The API adds markers only at the playback position; the call returns no handle, so the new marker is found by position."]),
            )
            .handler(create),
        ToolDef::new("bitwig_arrangement_marker_update", "Rename or move cue marker", ToolKind::Write)
            .describe("Renames (CueMarker.name().set) and/or moves (CueMarker.position().set) one cue marker. Name and position are verified separately.")
            .input(fields(vec![
                ("markerIndex", marker_index()),
                ("expectedName", schema::string().desc("Current name from a previous list (guards against shifted indexes)")),
                ("name", string_len(1, Some(128)).opt()),
                ("positionBeats", position_beats().opt()),
                ("confirm", confirm_true()),
            ]))
            .capability(
                cap(&[
                    "CueMarker.name()",
                    "SettableStringValue.set(String)",
                    "CueMarker.position()",
                    "SettableBeatTimeValue.set(double)",
                ])
                .writes()
                .limits(&["Moving a marker can change its index in the bank (arranger order); the position readback searches by the new name or old index."]),
            )
            .handler(update),
        ToolDef::new("bitwig_arrangement_marker_delete", "Delete cue marker", ToolKind::Write)
            .describe("Deletes one cue marker via DeleteableObject.deleteObject(). Requires confirm and the current name; verifies the count dropped and no marker with that name remains at that position.")
            .destructive(true)
            .input(fields(vec![
                ("markerIndex", marker_index()),
                ("expectedName", schema::string()),
                ("confirm", confirm_true()),
            ]))
            .capability(cap(&["DeleteableObject.deleteObject()"]).writes())
            .handler(delete),
    ]
}
