import { statSync } from "node:fs";
import { extname, isAbsolute } from "node:path";
import { z } from "zod";
import { BitwigError } from "../errors/errors.js";
import { approx, bridgeCall, channelIdGuard, trackIndex, unitInterval, writeWithReadback } from "./common.js";
import { defineTool, type CapabilityInfo, type ToolContext, type ToolDefinition } from "./types.js";

export const DEVICE_BANK_SIZE = 8;
export const REMOTE_CONTROL_COUNT = 8;
const deviceIndex = z.number().int().min(0).max(DEVICE_BANK_SIZE - 1).describe("0-based index in the track's device bank (top-level device chain)");
const paramIndex = z.number().int().min(0).max(REMOTE_CONTROL_COUNT - 1).describe("0-based remote control index on the selected page");

const cap = (area: string, types: string[], methods: string[], extra: Partial<CapabilityInfo> = {}): CapabilityInfo => ({
  area,
  status: "supported",
  bitwigTypes: types,
  bitwigMethods: methods,
  apiVersion: 25,
  read: true,
  write: false,
  events: false,
  readback: false,
  limitations: [],
  ...extra,
});

type Device = { deviceIndex: number; name: string; enabled: boolean };
type Param = { paramIndex: number; name: string; value: number; display: string };

const cursor = (ctx: ToolContext): Promise<Record<string, unknown>> => bridgeCall(ctx, "cursor.get");
const cursorTrackChannel = (state: Record<string, unknown>): unknown => (state.track as Record<string, unknown> | undefined)?.channelId;
const cursorDeviceName = (state: Record<string, unknown>): unknown => (state.device as Record<string, unknown> | undefined)?.name;
const remoteParams = (state: Record<string, unknown>): Param[] => {
  const remote = state.remoteControls as { parameters?: Param[] } | undefined;
  return Array.isArray(remote?.parameters) ? remote.parameters : [];
};

async function readDevice(ctx: ToolContext, track: number, device: number): Promise<Device & Record<string, unknown>> {
  const list = await bridgeCall(ctx, "device.list", { trackIndex: track });
  const found = (Array.isArray(list.devices) ? (list.devices as (Device & Record<string, unknown>)[]) : []).find((d) => d.deviceIndex === device);
  if (!found) throw new BitwigError("BITWIG_INVALID_ID", `No device at index ${device} on track ${track}`);
  return found;
}

/** Points the cursor at a track and one of its devices, each step confirmed by readback. Changes Bitwig's selection. */
async function selectDevice(ctx: ToolContext, track: number, device: number, channelId?: string): Promise<{ deviceName: string; readback: Record<string, unknown> }> {
  const trackInfo = await bridgeCall(ctx, "track.get", { trackIndex: track });
  const targetChannel = trackInfo.channelId;
  if (channelId !== undefined && channelId !== targetChannel) throw new BitwigError("BITWIG_INVALID_ID", "channelId does not match the track at this index");
  const target = await readDevice(ctx, track, device);
  await writeWithReadback(ctx, {
    mutation: { cursorTrack: track },
    method: "cursor.selectTrack",
    params: { trackIndex: track },
    read: () => cursor(ctx),
    verify: (rb) => cursorTrackChannel(rb) === targetChannel,
  });
  const selected = await writeWithReadback(ctx, {
    mutation: { cursorDevice: device, name: target.name },
    method: "cursor.selectDevice",
    params: { trackIndex: track, deviceIndex: device, expectedName: target.name },
    read: () => cursor(ctx),
    verify: (rb) => cursorTrackChannel(rb) === targetChannel && cursorDeviceName(rb) === target.name,
  });
  return { deviceName: target.name, readback: selected.readback };
}

const target = { trackIndex: trackIndex.optional(), deviceIndex: deviceIndex.optional(), channelId: channelIdGuard };
type TargetArgs = { trackIndex?: number | undefined; deviceIndex?: number | undefined; channelId?: string | undefined };

/** With trackIndex+deviceIndex the cursor is moved there first; without them the current cursor device is used. */
async function resolveTarget(ctx: ToolContext, args: TargetArgs): Promise<string> {
  if ((args.trackIndex === undefined) !== (args.deviceIndex === undefined)) throw new BitwigError("BITWIG_INVALID_ARGUMENT", "Give both trackIndex and deviceIndex, or neither for the currently selected device");
  if (args.trackIndex !== undefined && args.deviceIndex !== undefined) return (await selectDevice(ctx, args.trackIndex, args.deviceIndex, args.channelId)).deviceName;
  const state = await cursor(ctx);
  const name = cursorDeviceName(state);
  if (typeof name !== "string" || (state.device as Record<string, unknown>).exists !== true) throw new BitwigError("BITWIG_INVALID_ID", "No device is selected in Bitwig");
  return name;
}

const SELECTION_NOTE = "Moving the cursor changes Bitwig's visible track/device selection, so it is treated as a write (project-name allowlist applies).";

export const deviceTools: ToolDefinition[] = [
  defineTool({
    name: "bitwig_device_list",
    title: "List devices of a track",
    description: "Lists the top-level devices of one track (index, name, position, enabled, plugin flag, device type, preset name).",
    kind: "read",
    destructive: false,
    inputSchema: { trackIndex },
    capability: cap("devices", ["DeviceBank", "Device"], ["DeviceChain.createDeviceBank(int)", "Device.name()", "Device.position()", "Device.isEnabled()", "Device.isPlugin()", "Device.deviceType()", "Device.presetName()"], {
      limitations: ["Top-level chain only, window of 8 devices per track; nested chains, layers and drum pads are not listed."],
    }),
    handler: async (args, ctx) => ({ ok: true, ...(await bridgeCall(ctx, "device.list", { trackIndex: args.trackIndex })) }),
  }),
  defineTool({
    name: "bitwig_track_devices_list",
    title: "List devices of a track (alias)",
    description: "Same as bitwig_device_list: the top-level devices of one track.",
    kind: "read",
    destructive: false,
    inputSchema: { trackIndex },
    capability: cap("devices", ["DeviceBank", "Device"], ["DeviceChain.createDeviceBank(int)", "Device.name()"]),
    handler: async (args, ctx) => ({ ok: true, ...(await bridgeCall(ctx, "device.list", { trackIndex: args.trackIndex })) }),
  }),
  defineTool({
    name: "bitwig_device_get",
    title: "Read one device",
    description: "Reads one device of a track by index.",
    kind: "read",
    destructive: false,
    inputSchema: { trackIndex, deviceIndex },
    capability: cap("devices", ["DeviceBank", "Device"], ["Bank.getItemAt(int)", "Device.name()", "Device.isEnabled()"]),
    handler: async (args, ctx) => ({ ok: true, trackIndex: args.trackIndex, device: await readDevice(ctx, args.trackIndex, args.deviceIndex) }),
  }),
  defineTool({
    name: "bitwig_device_enable",
    title: "Enable or bypass a device",
    description: "Sets Device.isEnabled() for one device (false = bypassed) and verifies it by readback. expectedName guards against shifted indexes.",
    kind: "write",
    destructive: false,
    inputSchema: { trackIndex, deviceIndex, channelId: channelIdGuard, expectedName: z.string().min(1), enabled: z.boolean() },
    capability: cap("devices", ["Device"], ["Device.isEnabled()", "SettableBooleanValue.set(boolean)"], { write: true, readback: true }),
    handler: (args, ctx) => {
      const params: Record<string, unknown> = { trackIndex: args.trackIndex, deviceIndex: args.deviceIndex, expectedName: args.expectedName, enabled: args.enabled };
      if (args.channelId !== undefined) params.channelId = args.channelId;
      return writeWithReadback(ctx, {
        mutation: { trackIndex: args.trackIndex, deviceIndex: args.deviceIndex, enabled: args.enabled },
        method: "device.setEnabled",
        params,
        read: () => readDevice(ctx, args.trackIndex, args.deviceIndex),
        verify: (rb) => rb.name === args.expectedName && rb.enabled === args.enabled,
      });
    },
  }),
  defineTool({
    name: "bitwig_device_insert_preset",
    title: "Insert a device preset file",
    description:
      "Inserts a Bitwig device preset (.bwpreset, absolute path on this machine) at the end of a track's device chain via InsertionPoint.insertFile and verifies by readback that the track has exactly one more device. Bitwig ignores files it cannot insert; that is reported as BITWIG_READBACK_FAILED.",
    kind: "write",
    destructive: false,
    inputSchema: { trackIndex, channelId: channelIdGuard, presetPath: z.string().min(1).max(1024) },
    capability: cap("devices", ["InsertionPoint", "DeviceBank"], ["DeviceChain.endOfDeviceChainInsertionPoint()", "InsertionPoint.insertFile(String)", "Bank.itemCount()"], {
      write: true,
      readback: true,
      limitations: ["Only .bwpreset files; Bitwig device UUIDs are not documented, so insertBitwigDevice is not offered.", "Readback proves the device count, not which preset Bitwig loaded."],
    }),
    handler: async (args, ctx) => {
      const path = args.presetPath;
      if (!isAbsolute(path) || extname(path).toLowerCase() !== ".bwpreset") throw new BitwigError("BITWIG_INVALID_ARGUMENT", "presetPath must be an absolute path to a .bwpreset file");
      let isFile = false;
      try {
        isFile = statSync(path).isFile();
      } catch {
        isFile = false;
      }
      if (!isFile) throw new BitwigError("BITWIG_INVALID_ARGUMENT", "presetPath does not point to an existing file");
      const before = await bridgeCall(ctx, "device.list", { trackIndex: args.trackIndex });
      if (args.channelId !== undefined && args.channelId !== before.channelId) throw new BitwigError("BITWIG_INVALID_ID", "channelId does not match the track at this index");
      const countBefore = before.count as number;
      const result = await writeWithReadback(ctx, {
        mutation: { trackIndex: args.trackIndex, inserted: "end of chain" },
        method: "device.insertFile",
        params: { trackIndex: args.trackIndex, path },
        read: () => bridgeCall(ctx, "device.list", { trackIndex: args.trackIndex }),
        verify: (rb) => rb.count === countBefore + 1,
      });
      const devices = (result.readback.devices as Device[]) ?? [];
      return { ...result, countBefore, newDevice: devices.find((d) => d.deviceIndex === countBefore) ?? null };
    },
  }),
  defineTool({
    name: "bitwig_device_delete",
    title: "Delete a device",
    description: "Deletes one top-level device (DeleteableObject.deleteObject). Requires expectedName and confirm: true; readback checks that the track has one device fewer.",
    kind: "write",
    destructive: true,
    inputSchema: { trackIndex, deviceIndex, channelId: channelIdGuard, expectedName: z.string().min(1), confirm: z.literal(true) },
    capability: cap("devices", ["Device"], ["DeleteableObject.deleteObject()", "Bank.itemCount()"], { write: true, readback: true }),
    handler: async (args, ctx) => {
      const before = await bridgeCall(ctx, "device.list", { trackIndex: args.trackIndex });
      if (args.channelId !== undefined && args.channelId !== before.channelId) throw new BitwigError("BITWIG_INVALID_ID", "channelId does not match the track at this index");
      const countBefore = before.count as number;
      return writeWithReadback(ctx, {
        mutation: { trackIndex: args.trackIndex, deviceIndex: args.deviceIndex, deleted: args.expectedName },
        method: "device.delete",
        params: { trackIndex: args.trackIndex, deviceIndex: args.deviceIndex, expectedName: args.expectedName },
        read: () => bridgeCall(ctx, "device.list", { trackIndex: args.trackIndex }),
        verify: (rb) => rb.count === countBefore - 1,
      });
    },
  }),
  defineTool({
    name: "bitwig_cursor_track_get",
    title: "Read selected track",
    description: "Reads the track the extension's cursor follows (Bitwig's selected track): name, channelId, position.",
    kind: "read",
    destructive: false,
    inputSchema: {},
    capability: cap("selection", ["CursorTrack"], ["ControllerHost.createCursorTrack(String,String,int,int,boolean)", "DeviceChain.name()", "Channel.channelId()", "Track.position()"]),
    handler: async (_args, ctx) => ({ ok: true, cursorTrack: (await cursor(ctx)).track }),
  }),
  defineTool({
    name: "bitwig_cursor_track_select",
    title: "Select a track",
    description: `Selects a track via CursorChannel.selectChannel(Channel) and verifies the cursor's channelId. ${SELECTION_NOTE}`,
    kind: "write",
    destructive: false,
    inputSchema: { trackIndex, channelId: channelIdGuard },
    capability: cap("selection", ["CursorTrack"], ["CursorChannel.selectChannel(Channel)", "Channel.channelId()"], { write: true, readback: true }),
    handler: async (args, ctx) => {
      const track = await bridgeCall(ctx, "track.get", { trackIndex: args.trackIndex });
      if (args.channelId !== undefined && args.channelId !== track.channelId) throw new BitwigError("BITWIG_INVALID_ID", "channelId does not match the track at this index");
      return writeWithReadback(ctx, {
        mutation: { trackIndex: args.trackIndex, selected: true },
        method: "cursor.selectTrack",
        params: { trackIndex: args.trackIndex },
        read: async () => (await cursor(ctx)).track as Record<string, unknown>,
        verify: (rb) => rb.channelId === track.channelId,
      });
    },
  }),
  defineTool({
    name: "bitwig_cursor_device_get",
    title: "Read selected device",
    description: "Reads the device the extension's cursor follows (Bitwig's selected device).",
    kind: "read",
    destructive: false,
    inputSchema: {},
    capability: cap("selection", ["PinnableCursorDevice"], ["CursorTrack.createCursorDevice()", "Device.name()", "Device.isEnabled()", "Device.deviceType()"]),
    handler: async (_args, ctx) => ({ ok: true, cursorDevice: (await cursor(ctx)).device }),
  }),
  defineTool({
    name: "bitwig_cursor_device_select",
    title: "Select a device",
    description: `Selects a track and then one of its devices (CursorChannel.selectChannel, CursorDevice.selectDevice); each step verified by readback. ${SELECTION_NOTE}`,
    kind: "write",
    destructive: false,
    inputSchema: { trackIndex, deviceIndex, channelId: channelIdGuard },
    capability: cap("selection", ["CursorTrack", "PinnableCursorDevice"], ["CursorChannel.selectChannel(Channel)", "CursorDevice.selectDevice(Device)"], { write: true, readback: true }),
    handler: async (args, ctx) => {
      const result = await selectDevice(ctx, args.trackIndex, args.deviceIndex, args.channelId);
      return { ok: true, mutation: { trackIndex: args.trackIndex, deviceIndex: args.deviceIndex }, readback: result.readback, readbackVerified: true };
    },
  }),
  defineTool({
    name: "bitwig_selection_get",
    title: "Read selection",
    description: "Reads the current selection as seen by the extension: selected track, selected device and its remote-control page.",
    kind: "read",
    destructive: false,
    inputSchema: {},
    capability: cap("selection", ["CursorTrack", "PinnableCursorDevice", "CursorRemoteControlsPage"], ["(cursor.get)"]),
    handler: async (_args, ctx) => ({ ok: true, selection: await cursor(ctx) }),
  }),
  defineTool({
    name: "bitwig_device_parameter_list",
    title: "List device parameters (remote controls)",
    description:
      "Lists the 8 remote controls of the selected remote-control page of a device (name, normalized value, display text) plus page names. With trackIndex+deviceIndex the device is selected first (changes selection, write-guarded); without, the currently selected device is read. Optional pageIndex switches the page.",
    kind: "read",
    destructive: false,
    inputSchema: { ...target, pageIndex: z.number().int().min(0).max(1023).optional() },
    capability: cap("devices", ["CursorRemoteControlsPage", "RemoteControl"], ["Device.createCursorRemoteControlsPage(int)", "CursorRemoteControlsPage.pageNames()", "CursorRemoteControlsPage.selectedPageIndex()", "RemoteControlsPage.getParameter(int)", "Parameter.name()", "Parameter.value()", "RangedValue.displayedValue()"], {
      limitations: ["Exposes the device's remote controls (8 per page), not every internal parameter."],
    }),
    handler: async (args, ctx) => {
      const deviceName = await resolveTarget(ctx, args);
      if (args.pageIndex !== undefined) {
        const page = args.pageIndex;
        await writeWithReadback(ctx, {
          mutation: { pageIndex: page },
          method: "remote.selectPage",
          params: { pageIndex: page },
          read: () => cursor(ctx),
          verify: (rb) => (rb.remoteControls as Record<string, unknown>).selectedPageIndex === page,
        });
      }
      const state = await cursor(ctx);
      return { ok: true, deviceName, remoteControls: state.remoteControls };
    },
  }),
  defineTool({
    name: "bitwig_device_parameter_get",
    title: "Read one device parameter",
    description: "Reads one remote control of the selected device (or of the given track/device after selecting it).",
    kind: "read",
    destructive: false,
    inputSchema: { ...target, paramIndex },
    capability: cap("devices", ["RemoteControl"], ["RemoteControlsPage.getParameter(int)", "Parameter.value()", "RangedValue.displayedValue()"]),
    handler: async (args, ctx) => {
      const deviceName = await resolveTarget(ctx, args);
      const param = remoteParams(await cursor(ctx)).find((p) => p.paramIndex === args.paramIndex);
      if (!param) throw new BitwigError("BITWIG_INVALID_ID", `No remote control at index ${args.paramIndex}`);
      return { ok: true, deviceName, parameter: param };
    },
  }),
  defineTool({
    name: "bitwig_device_parameter_set",
    title: "Set a device parameter",
    description: "Sets one remote control (normalized 0..1) via setImmediately and verifies value and device by readback.",
    kind: "write",
    destructive: false,
    inputSchema: { ...target, paramIndex, value: unitInterval },
    capability: cap("devices", ["RemoteControl"], ["SettableRangedValue.setImmediately(double)", "Parameter.value()"], { write: true, readback: true }),
    handler: async (args, ctx) => {
      const deviceName = await resolveTarget(ctx, args);
      return writeWithReadback(ctx, {
        mutation: { deviceName, paramIndex: args.paramIndex, value: args.value },
        method: "remote.set",
        params: { paramIndex: args.paramIndex, value: args.value, expectedDeviceName: deviceName },
        read: async () => {
          const state = await cursor(ctx);
          return { deviceName: cursorDeviceName(state), parameter: remoteParams(state).find((p) => p.paramIndex === args.paramIndex) ?? null };
        },
        verify: (rb) => rb.deviceName === deviceName && approx((rb.parameter as Param | null)?.value, args.value, 0.002),
      });
    },
  }),
  defineTool({
    name: "bitwig_device_parameter_reset",
    title: "Reset a device parameter",
    description: "Resets one remote control to its default via Parameter.reset(). The default value is not known in advance, so readback confirms that the value or display changed or was already the default (unchanged values are reported with changed=false).",
    kind: "write",
    destructive: false,
    inputSchema: { ...target, paramIndex, confirm: z.literal(true) },
    capability: cap("devices", ["RemoteControl"], ["Parameter.reset()", "Parameter.value()"], {
      write: true,
      readback: true,
      limitations: ["The API gives no default value, so readback can only show the value after reset, not prove it is the default."],
    }),
    handler: async (args, ctx) => {
      const deviceName = await resolveTarget(ctx, args);
      const before = remoteParams(await cursor(ctx)).find((p) => p.paramIndex === args.paramIndex);
      if (!before) throw new BitwigError("BITWIG_INVALID_ID", `No remote control at index ${args.paramIndex}`);
      const result = await writeWithReadback(ctx, {
        mutation: { deviceName, paramIndex: args.paramIndex, reset: true },
        method: "remote.reset",
        params: { paramIndex: args.paramIndex, expectedDeviceName: deviceName },
        read: async () => {
          const state = await cursor(ctx);
          return { deviceName: cursorDeviceName(state), parameter: remoteParams(state).find((p) => p.paramIndex === args.paramIndex) ?? null };
        },
        verify: (rb) => rb.deviceName === deviceName && rb.parameter !== null,
      });
      const after = result.readback.parameter as Param;
      return { ...result, before, changed: !approx(after.value, before.value, 0.0005) };
    },
  }),
];
