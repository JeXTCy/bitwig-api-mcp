//! Device, cursor (selection) and remote-control tools. Port of mcp-ts/src/tools/devices.ts.
use super::schema::{self, int};
use super::{
    Args, Capability, Ctx, Prop, ToolDef, ToolKind, channel_id_guard, fields, track_index,
    unit_interval, write_with_readback,
};
use crate::errors::{BitwigError, BitwigResult};
use crate::util::{JsonMap, approx, ok_with, to_map};
use serde_json::{Value, json};
use std::path::Path;

pub const DEVICE_BANK_SIZE: i64 = 8;
pub const REMOTE_CONTROL_COUNT: i64 = 8;

fn device_index() -> Prop {
    int(0, DEVICE_BANK_SIZE - 1)
        .desc("0-based index in the track's device bank (top-level device chain)")
}

fn param_index() -> Prop {
    int(0, REMOTE_CONTROL_COUNT - 1).desc("0-based remote control index on the selected page")
}

fn cap(area: &str, types: &[&str], methods: &[&str]) -> Capability {
    Capability::new(area).types(types).methods(methods)
}

async fn cursor(ctx: &Ctx) -> BitwigResult<JsonMap> {
    ctx.call("cursor.get", json!({})).await
}

fn cursor_track_channel(state: &JsonMap) -> Option<&Value> {
    state.get("track").and_then(|t| t.get("channelId"))
}

fn cursor_device_name(state: &JsonMap) -> Option<&Value> {
    state.get("device").and_then(|d| d.get("name"))
}

fn remote_params(state: &JsonMap) -> Vec<Value> {
    state
        .get("remoteControls")
        .and_then(|r| r.get("parameters"))
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default()
}

fn find_param(state: &JsonMap, index: i64) -> Option<Value> {
    remote_params(state)
        .into_iter()
        .find(|p| p.get("paramIndex").and_then(Value::as_i64) == Some(index))
}

fn channel_mismatch() -> BitwigError {
    BitwigError::invalid_id("channelId does not match the track at this index")
}

async fn read_device(ctx: &Ctx, track: i64, device: i64) -> BitwigResult<JsonMap> {
    let list = ctx
        .call("device.list", json!({ "trackIndex": track }))
        .await?;
    list.get("devices")
        .and_then(Value::as_array)
        .and_then(|devices| {
            devices
                .iter()
                .find(|d| d.get("deviceIndex").and_then(Value::as_i64) == Some(device))
        })
        .map(|d| to_map(d.clone()))
        .ok_or_else(|| {
            BitwigError::invalid_id(format!("No device at index {device} on track {track}"))
        })
}

/// Points the cursor at a track and one of its devices, each step confirmed by readback. Changes Bitwig's selection.
/// Returns (device name, readback of the device selection).
async fn select_device(
    ctx: &Ctx,
    track: i64,
    device: i64,
    channel_id: Option<&str>,
) -> BitwigResult<(Value, Value)> {
    let track_info = ctx
        .call("track.get", json!({ "trackIndex": track }))
        .await?;
    let target_channel = track_info.get("channelId").cloned();
    if let Some(channel) = channel_id
        && target_channel.as_ref() != Some(&Value::String(channel.to_string()))
    {
        return Err(channel_mismatch());
    }
    let target = read_device(ctx, track, device).await?;
    let target_name = target.get("name").cloned().unwrap_or(Value::Null);
    write_with_readback(
        ctx,
        json!({ "cursorTrack": track }),
        "cursor.selectTrack",
        json!({ "trackIndex": track }),
        || cursor(ctx),
        |rb| cursor_track_channel(rb) == target_channel.as_ref(),
    )
    .await?;
    let selected = write_with_readback(
        ctx,
        json!({ "cursorDevice": device, "name": target_name }),
        "cursor.selectDevice",
        json!({ "trackIndex": track, "deviceIndex": device, "expectedName": target_name }),
        || cursor(ctx),
        |rb| {
            cursor_track_channel(rb) == target_channel.as_ref()
                && cursor_device_name(rb) == Some(&target_name)
        },
    )
    .await?;
    let readback = selected.get("readback").cloned().unwrap_or(Value::Null);
    Ok((target_name, readback))
}

/// Optional track/device target shared by the remote-control tools.
fn target_fields() -> Vec<(&'static str, Prop)> {
    vec![
        ("trackIndex", track_index().opt()),
        ("deviceIndex", device_index().opt()),
        ("channelId", channel_id_guard()),
    ]
}

/// With trackIndex+deviceIndex the cursor is moved there first; without them the current cursor device is used.
async fn resolve_target(ctx: &Ctx, args: &Args) -> BitwigResult<Value> {
    let track = args.opt_i64("trackIndex");
    let device = args.opt_i64("deviceIndex");
    match (track, device) {
        (Some(track), Some(device)) => {
            let channel = args.opt_str("channelId");
            Ok(select_device(ctx, track, device, channel.as_deref())
                .await?
                .0)
        }
        (None, None) => {
            let state = cursor(ctx).await?;
            let name = cursor_device_name(&state).filter(|n| n.is_string());
            let exists =
                state.get("device").and_then(|d| d.get("exists")) == Some(&Value::Bool(true));
            match name {
                Some(name) if exists => Ok(name.clone()),
                _ => Err(BitwigError::invalid_id("No device is selected in Bitwig")),
            }
        }
        _ => Err(BitwigError::invalid_argument(
            "Give both trackIndex and deviceIndex, or neither for the currently selected device",
        )),
    }
}

/// `{ deviceName, parameter }` read from the cursor; deviceName is left out when the cursor has none (like `undefined` in JSON).
async fn read_cursor_param(ctx: &Ctx, index: i64) -> BitwigResult<JsonMap> {
    let state = cursor(ctx).await?;
    let mut out = JsonMap::new();
    if let Some(name) = cursor_device_name(&state) {
        out.insert("deviceName".into(), name.clone());
    }
    out.insert(
        "parameter".into(),
        find_param(&state, index).unwrap_or(Value::Null),
    );
    Ok(out)
}

/// `{ ok: true, key: value }`, leaving the key out when the value is missing.
fn ok_opt(key: &str, value: Option<&Value>) -> JsonMap {
    let mut out = ok_with(json!({}));
    if let Some(value) = value {
        out.insert(key.into(), value.clone());
    }
    out
}

/// Same check as Node's `path.isAbsolute`: on Windows a path with a root (`C:\x`, `\x`, `/x`, `\\server\share`) counts,
/// a drive-relative `C:x` does not; on other systems a leading `/`.
fn is_absolute_like_node(path: &Path) -> bool {
    path.has_root()
}

fn is_bwpreset(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .is_some_and(|e| e.eq_ignore_ascii_case("bwpreset"))
}

async fn device_list(args: Args, ctx: Ctx) -> BitwigResult<JsonMap> {
    let result = ctx
        .call(
            "device.list",
            json!({ "trackIndex": args.i64("trackIndex") }),
        )
        .await?;
    Ok(ok_with(Value::Object(result)))
}

async fn insert_preset(args: Args, ctx: Ctx) -> BitwigResult<JsonMap> {
    let path = args.str("presetPath");
    let p = Path::new(&path);
    if !is_absolute_like_node(p) || !is_bwpreset(p) {
        return Err(BitwigError::invalid_argument(
            "presetPath must be an absolute path to a .bwpreset file",
        ));
    }
    let is_file = std::fs::metadata(p).map(|m| m.is_file()).unwrap_or(false);
    if !is_file {
        return Err(BitwigError::invalid_argument(
            "presetPath does not point to an existing file",
        ));
    }
    let track = args.i64("trackIndex");
    let before = ctx
        .call("device.list", json!({ "trackIndex": track }))
        .await?;
    if let Some(channel) = args.opt_str("channelId")
        && before.get("channelId") != Some(&Value::String(channel))
    {
        return Err(channel_mismatch());
    }
    let count_before_value = before.get("count").cloned();
    let count_before = count_before_value.as_ref().and_then(Value::as_f64);
    let c = &ctx;
    let mut result = write_with_readback(
        c,
        json!({ "trackIndex": track, "inserted": "end of chain" }),
        "device.insertFile",
        json!({ "trackIndex": track, "path": path }),
        || async { c.call("device.list", json!({ "trackIndex": track })).await },
        |rb| {
            matches!((rb.get("count").and_then(Value::as_f64), count_before),
                (Some(after), Some(before)) if after == before + 1.0)
        },
    )
    .await?;
    let new_device = result
        .get("readback")
        .and_then(|rb| rb.get("devices"))
        .and_then(Value::as_array)
        .and_then(|devices| {
            devices.iter().find(|d| {
                count_before.is_some()
                    && d.get("deviceIndex").and_then(Value::as_f64) == count_before
            })
        })
        .cloned()
        .unwrap_or(Value::Null);
    if let Some(count) = count_before_value {
        result.insert("countBefore".into(), count);
    }
    result.insert("newDevice".into(), new_device);
    Ok(result)
}

async fn device_delete(args: Args, ctx: Ctx) -> BitwigResult<JsonMap> {
    let track = args.i64("trackIndex");
    let device = args.i64("deviceIndex");
    let expected = args.str("expectedName");
    let before = ctx
        .call("device.list", json!({ "trackIndex": track }))
        .await?;
    if let Some(channel) = args.opt_str("channelId")
        && before.get("channelId") != Some(&Value::String(channel))
    {
        return Err(channel_mismatch());
    }
    let count_before = before.get("count").and_then(Value::as_f64);
    let c = &ctx;
    write_with_readback(
        c,
        json!({ "trackIndex": track, "deviceIndex": device, "deleted": expected }),
        "device.delete",
        json!({ "trackIndex": track, "deviceIndex": device, "expectedName": expected }),
        || async { c.call("device.list", json!({ "trackIndex": track })).await },
        |rb| {
            matches!((rb.get("count").and_then(Value::as_f64), count_before),
                (Some(after), Some(before)) if after == before - 1.0)
        },
    )
    .await
}

async fn parameter_list(args: Args, ctx: Ctx) -> BitwigResult<JsonMap> {
    let device_name = resolve_target(&ctx, &args).await?;
    if let Some(page) = args.opt_i64("pageIndex") {
        let c = &ctx;
        write_with_readback(
            c,
            json!({ "pageIndex": page }),
            "remote.selectPage",
            json!({ "pageIndex": page }),
            || cursor(c),
            |rb| {
                rb.get("remoteControls")
                    .and_then(|r| r.get("selectedPageIndex"))
                    .and_then(Value::as_i64)
                    == Some(page)
            },
        )
        .await?;
    }
    let state = cursor(&ctx).await?;
    let mut out = ok_with(json!({ "deviceName": device_name }));
    if let Some(remote) = state.get("remoteControls") {
        out.insert("remoteControls".into(), remote.clone());
    }
    Ok(out)
}

async fn parameter_get(args: Args, ctx: Ctx) -> BitwigResult<JsonMap> {
    let device_name = resolve_target(&ctx, &args).await?;
    let index = args.i64("paramIndex");
    let param = find_param(&cursor(&ctx).await?, index)
        .ok_or_else(|| BitwigError::invalid_id(format!("No remote control at index {index}")))?;
    Ok(ok_with(
        json!({ "deviceName": device_name, "parameter": param }),
    ))
}

async fn parameter_set(args: Args, ctx: Ctx) -> BitwigResult<JsonMap> {
    let device_name = resolve_target(&ctx, &args).await?;
    let index = args.i64("paramIndex");
    let value = args.f64("value");
    let c = &ctx;
    write_with_readback(
        c,
        json!({ "deviceName": device_name, "paramIndex": index, "value": value }),
        "remote.set",
        json!({ "paramIndex": index, "value": value, "expectedDeviceName": device_name }),
        || read_cursor_param(c, index),
        |rb| {
            rb.get("deviceName") == Some(&device_name)
                && approx(
                    rb.get("parameter").and_then(|p| p.get("value")),
                    value,
                    0.002,
                )
        },
    )
    .await
}

async fn parameter_reset(args: Args, ctx: Ctx) -> BitwigResult<JsonMap> {
    let device_name = resolve_target(&ctx, &args).await?;
    let index = args.i64("paramIndex");
    let before = find_param(&cursor(&ctx).await?, index)
        .ok_or_else(|| BitwigError::invalid_id(format!("No remote control at index {index}")))?;
    let c = &ctx;
    let mut result = write_with_readback(
        c,
        json!({ "deviceName": device_name, "paramIndex": index, "reset": true }),
        "remote.reset",
        json!({ "paramIndex": index, "expectedDeviceName": device_name }),
        || read_cursor_param(c, index),
        |rb| {
            rb.get("deviceName") == Some(&device_name)
                && rb.get("parameter").is_some_and(|p| !p.is_null())
        },
    )
    .await?;
    let after_value = result
        .get("readback")
        .and_then(|rb| rb.get("parameter"))
        .and_then(|p| p.get("value"))
        .cloned();
    let before_value = before.get("value").and_then(Value::as_f64);
    // Like the TS `!approx(after.value, before.value, 0.0005)`: a missing number never counts as equal.
    let unchanged = before_value.is_some_and(|b| approx(after_value.as_ref(), b, 0.0005));
    result.insert("before".into(), before);
    result.insert("changed".into(), Value::Bool(!unchanged));
    Ok(result)
}

const SELECTION_NOTE: &str = "Moving the cursor changes Bitwig's visible track/device selection, so it is treated as a write (project-name allowlist applies).";

pub fn tools() -> Vec<ToolDef> {
    vec![
        ToolDef::new("bitwig_device_list", "List devices of a track", ToolKind::Read)
            .describe("Lists the top-level devices of one track (index, name, position, enabled, plugin flag, device type, preset name).")
            .input(fields(vec![("trackIndex", track_index())]))
            .capability(
                cap(
                    "devices",
                    &["DeviceBank", "Device"],
                    &[
                        "DeviceChain.createDeviceBank(int)",
                        "Device.name()",
                        "Device.position()",
                        "Device.isEnabled()",
                        "Device.isPlugin()",
                        "Device.deviceType()",
                        "Device.presetName()",
                    ],
                )
                .limits(&["Top-level chain only, window of 8 devices per track; nested chains, layers and drum pads are not listed."]),
            )
            .handler(device_list),
        ToolDef::new("bitwig_track_devices_list", "List devices of a track (alias)", ToolKind::Read)
            .describe("Same as bitwig_device_list: the top-level devices of one track.")
            .input(fields(vec![("trackIndex", track_index())]))
            .capability(cap("devices", &["DeviceBank", "Device"], &["DeviceChain.createDeviceBank(int)", "Device.name()"]))
            .handler(device_list),
        ToolDef::new("bitwig_device_get", "Read one device", ToolKind::Read)
            .describe("Reads one device of a track by index.")
            .input(fields(vec![("trackIndex", track_index()), ("deviceIndex", device_index())]))
            .capability(cap("devices", &["DeviceBank", "Device"], &["Bank.getItemAt(int)", "Device.name()", "Device.isEnabled()"]))
            .handler(|args, ctx| async move {
                let track = args.i64("trackIndex");
                let device = read_device(&ctx, track, args.i64("deviceIndex")).await?;
                Ok(ok_with(json!({ "trackIndex": track, "device": device })))
            }),
        ToolDef::new("bitwig_device_enable", "Enable or bypass a device", ToolKind::Write)
            .describe("Sets Device.isEnabled() for one device (false = bypassed) and verifies it by readback. expectedName guards against shifted indexes.")
            .input(fields(vec![
                ("trackIndex", track_index()),
                ("deviceIndex", device_index()),
                ("channelId", channel_id_guard()),
                ("expectedName", schema::string_len(1, None)),
                ("enabled", schema::boolean()),
            ]))
            .capability(cap("devices", &["Device"], &["Device.isEnabled()", "SettableBooleanValue.set(boolean)"]).writes())
            .handler(|args, ctx| async move {
                let track = args.i64("trackIndex");
                let device = args.i64("deviceIndex");
                let expected = args.str("expectedName");
                let enabled = args.bool("enabled");
                let mut params = json!({ "trackIndex": track, "deviceIndex": device, "expectedName": expected, "enabled": enabled });
                if let Some(channel) = args.opt_str("channelId") {
                    params["channelId"] = json!(channel);
                }
                let c = &ctx;
                write_with_readback(
                    c,
                    json!({ "trackIndex": track, "deviceIndex": device, "enabled": enabled }),
                    "device.setEnabled",
                    params,
                    || read_device(c, track, device),
                    |rb| rb.get("name").and_then(Value::as_str) == Some(expected.as_str()) && rb.get("enabled") == Some(&Value::Bool(enabled)),
                )
                .await
            }),
        ToolDef::new("bitwig_device_insert_preset", "Insert a device preset file", ToolKind::Write)
            .describe("Inserts a Bitwig device preset (.bwpreset, absolute path on this machine) at the end of a track's device chain via InsertionPoint.insertFile and verifies by readback that the track has exactly one more device. Bitwig ignores files it cannot insert; that is reported as BITWIG_READBACK_FAILED.")
            .input(fields(vec![
                ("trackIndex", track_index()),
                ("channelId", channel_id_guard()),
                ("presetPath", schema::string_len(1, Some(1024))),
            ]))
            .capability(
                cap(
                    "devices",
                    &["InsertionPoint", "DeviceBank"],
                    &["DeviceChain.endOfDeviceChainInsertionPoint()", "InsertionPoint.insertFile(String)", "Bank.itemCount()"],
                )
                .writes()
                .limits(&[
                    "Only .bwpreset files; Bitwig device UUIDs are not documented, so insertBitwigDevice is not offered.",
                    "Readback proves the device count, not which preset Bitwig loaded.",
                ]),
            )
            .handler(insert_preset),
        ToolDef::new("bitwig_device_delete", "Delete a device", ToolKind::Write)
            .describe("Deletes one top-level device (DeleteableObject.deleteObject). Requires expectedName and confirm: true; readback checks that the track has one device fewer.")
            .destructive(true)
            .input(fields(vec![
                ("trackIndex", track_index()),
                ("deviceIndex", device_index()),
                ("channelId", channel_id_guard()),
                ("expectedName", schema::string_len(1, None)),
                ("confirm", schema::literal_true()),
            ]))
            .capability(cap("devices", &["Device"], &["DeleteableObject.deleteObject()", "Bank.itemCount()"]).writes())
            .handler(device_delete),
        ToolDef::new("bitwig_cursor_track_get", "Read selected track", ToolKind::Read)
            .describe("Reads the track the extension's cursor follows (Bitwig's selected track): name, channelId, position.")
            .capability(cap(
                "selection",
                &["CursorTrack"],
                &["ControllerHost.createCursorTrack(String,String,int,int,boolean)", "DeviceChain.name()", "Channel.channelId()", "Track.position()"],
            ))
            .handler(|_args, ctx| async move { Ok(ok_opt("cursorTrack", cursor(&ctx).await?.get("track"))) }),
        ToolDef::new("bitwig_cursor_track_select", "Select a track", ToolKind::Write)
            .describe(format!("Selects a track via CursorChannel.selectChannel(Channel) and verifies the cursor's channelId. {SELECTION_NOTE}"))
            .input(fields(vec![("trackIndex", track_index()), ("channelId", channel_id_guard())]))
            .capability(cap("selection", &["CursorTrack"], &["CursorChannel.selectChannel(Channel)", "Channel.channelId()"]).writes())
            .handler(|args, ctx| async move {
                let index = args.i64("trackIndex");
                let track = ctx.call("track.get", json!({ "trackIndex": index })).await?;
                let channel = track.get("channelId").cloned();
                if let Some(guard) = args.opt_str("channelId")
                    && channel.as_ref() != Some(&Value::String(guard))
                {
                    return Err(channel_mismatch());
                }
                let c = &ctx;
                write_with_readback(
                    c,
                    json!({ "trackIndex": index, "selected": true }),
                    "cursor.selectTrack",
                    json!({ "trackIndex": index }),
                    || async { Ok(to_map(cursor(c).await?.get("track").cloned().unwrap_or(Value::Null))) },
                    |rb| rb.get("channelId") == channel.as_ref(),
                )
                .await
            }),
        ToolDef::new("bitwig_cursor_device_get", "Read selected device", ToolKind::Read)
            .describe("Reads the device the extension's cursor follows (Bitwig's selected device).")
            .capability(cap(
                "selection",
                &["PinnableCursorDevice"],
                &["CursorTrack.createCursorDevice()", "Device.name()", "Device.isEnabled()", "Device.deviceType()"],
            ))
            .handler(|_args, ctx| async move { Ok(ok_opt("cursorDevice", cursor(&ctx).await?.get("device"))) }),
        ToolDef::new("bitwig_cursor_device_select", "Select a device", ToolKind::Write)
            .describe(format!("Selects a track and then one of its devices (CursorChannel.selectChannel, CursorDevice.selectDevice); each step verified by readback. {SELECTION_NOTE}"))
            .input(fields(vec![("trackIndex", track_index()), ("deviceIndex", device_index()), ("channelId", channel_id_guard())]))
            .capability(
                cap(
                    "selection",
                    &["CursorTrack", "PinnableCursorDevice"],
                    &["CursorChannel.selectChannel(Channel)", "CursorDevice.selectDevice(Device)"],
                )
                .writes(),
            )
            .handler(|args, ctx| async move {
                let track = args.i64("trackIndex");
                let device = args.i64("deviceIndex");
                let channel = args.opt_str("channelId");
                let (_, readback) = select_device(&ctx, track, device, channel.as_deref()).await?;
                Ok(ok_with(json!({
                    "mutation": { "trackIndex": track, "deviceIndex": device },
                    "readback": readback,
                    "readbackVerified": true,
                })))
            }),
        ToolDef::new("bitwig_selection_get", "Read selection", ToolKind::Read)
            .describe("Reads the current selection as seen by the extension: selected track, selected device and its remote-control page.")
            .capability(cap("selection", &["CursorTrack", "PinnableCursorDevice", "CursorRemoteControlsPage"], &["(cursor.get)"]))
            .handler(|_args, ctx| async move { Ok(ok_with(json!({ "selection": cursor(&ctx).await? }))) }),
        ToolDef::new("bitwig_device_parameter_list", "List device parameters (remote controls)", ToolKind::Read)
            .describe("Lists the 8 remote controls of the selected remote-control page of a device (name, normalized value, display text) plus page names. With trackIndex+deviceIndex the device is selected first (changes selection, write-guarded); without, the currently selected device is read. Optional pageIndex switches the page.")
            .input(fields({
                let mut f = target_fields();
                f.push(("pageIndex", int(0, 1023).opt()));
                f
            }))
            .capability(
                cap(
                    "devices",
                    &["CursorRemoteControlsPage", "RemoteControl"],
                    &[
                        "Device.createCursorRemoteControlsPage(int)",
                        "CursorRemoteControlsPage.pageNames()",
                        "CursorRemoteControlsPage.selectedPageIndex()",
                        "RemoteControlsPage.getParameter(int)",
                        "Parameter.name()",
                        "Parameter.value()",
                        "RangedValue.displayedValue()",
                    ],
                )
                .limits(&["Exposes the device's remote controls (8 per page), not every internal parameter."]),
            )
            .handler(parameter_list),
        ToolDef::new("bitwig_device_parameter_get", "Read one device parameter", ToolKind::Read)
            .describe("Reads one remote control of the selected device (or of the given track/device after selecting it).")
            .input(fields({
                let mut f = target_fields();
                f.push(("paramIndex", param_index()));
                f
            }))
            .capability(cap("devices", &["RemoteControl"], &["RemoteControlsPage.getParameter(int)", "Parameter.value()", "RangedValue.displayedValue()"]))
            .handler(parameter_get),
        ToolDef::new("bitwig_device_parameter_set", "Set a device parameter", ToolKind::Write)
            .describe("Sets one remote control (normalized 0..1) via setImmediately and verifies value and device by readback.")
            .input(fields({
                let mut f = target_fields();
                f.push(("paramIndex", param_index()));
                f.push(("value", unit_interval()));
                f
            }))
            .capability(cap("devices", &["RemoteControl"], &["SettableRangedValue.setImmediately(double)", "Parameter.value()"]).writes())
            .handler(parameter_set),
        ToolDef::new("bitwig_device_parameter_reset", "Reset a device parameter", ToolKind::Write)
            .describe("Resets one remote control to its default via Parameter.reset(). The default value is not known in advance, so readback confirms that the value or display changed or was already the default (unchanged values are reported with changed=false).")
            .input(fields({
                let mut f = target_fields();
                f.push(("paramIndex", param_index()));
                f.push(("confirm", schema::literal_true()));
                f
            }))
            .capability(
                cap("devices", &["RemoteControl"], &["Parameter.reset()", "Parameter.value()"])
                    .writes()
                    .limits(&["The API gives no default value, so readback can only show the value after reset, not prove it is the default."]),
            )
            .handler(parameter_reset),
    ]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn preset_path_checks() {
        assert!(is_bwpreset(Path::new("a/b.BWPreset")));
        assert!(!is_bwpreset(Path::new("a/.bwpreset")));
        assert!(!is_bwpreset(Path::new("a/b.bwpreset.txt")));
        assert!(!is_absolute_like_node(Path::new("x.bwpreset")));
        #[cfg(windows)]
        {
            assert!(is_absolute_like_node(Path::new(r"C:\presets\x.bwpreset")));
            assert!(is_absolute_like_node(Path::new(r"\presets\x.bwpreset")));
            assert!(is_absolute_like_node(Path::new(
                r"\\server\share\x.bwpreset"
            )));
            assert!(!is_absolute_like_node(Path::new(r"C:x.bwpreset")));
        }
        #[cfg(not(windows))]
        assert!(is_absolute_like_node(Path::new("/presets/x.bwpreset")));
    }

    #[test]
    fn same_order_as_typescript() {
        let names: Vec<String> = tools().into_iter().map(|t| t.name).collect();
        assert_eq!(
            names,
            [
                "bitwig_device_list",
                "bitwig_track_devices_list",
                "bitwig_device_get",
                "bitwig_device_enable",
                "bitwig_device_insert_preset",
                "bitwig_device_delete",
                "bitwig_cursor_track_get",
                "bitwig_cursor_track_select",
                "bitwig_cursor_device_get",
                "bitwig_cursor_device_select",
                "bitwig_selection_get",
                "bitwig_device_parameter_list",
                "bitwig_device_parameter_get",
                "bitwig_device_parameter_set",
                "bitwig_device_parameter_reset",
            ]
        );
    }
}
