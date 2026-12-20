import { z } from "zod";
import { BitwigError } from "../errors/errors.js";
import { approx, bridgeCall, channelIdGuard, trackIndex, unitInterval, writeWithReadback } from "./common.js";
import { defineTool, type CapabilityInfo, type ToolContext, type ToolDefinition } from "./types.js";

export const SEND_BANK_SIZE = 8;
export const RETURN_BANK_SIZE = 8;
const sendIndex = z.number().int().min(0).max(SEND_BANK_SIZE - 1).describe("0-based send index (send-<index>)");

const cap = (types: string[], methods: string[], extra: Partial<CapabilityInfo> = {}): CapabilityInfo => ({
  area: "mixer",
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

const pick = (state: Record<string, unknown>, keys: string[]): Record<string, unknown> => Object.fromEntries(keys.map((key) => [key, state[key]]));

async function readSend(ctx: ToolContext, track: number, send: number): Promise<Record<string, unknown>> {
  const list = await bridgeCall(ctx, "send.list", { trackIndex: track });
  const sends = Array.isArray(list.sends) ? (list.sends as Record<string, unknown>[]) : [];
  const found = sends.find((s) => s.sendIndex === send);
  if (!found) throw new BitwigError("BITWIG_INVALID_ID", `No send at index ${send} on track ${track}`);
  return found;
}

export const mixerTools: ToolDefinition[] = [
  defineTool({
    name: "bitwig_send_list",
    title: "List sends of a track",
    description: "Lists the sends of one track (index, target name, normalized level 0..1, display text, enabled).",
    kind: "read",
    destructive: false,
    inputSchema: { trackIndex },
    capability: cap(["SendBank", "Send"], ["Channel.sendBank()", "Bank.getItemAt(int)", "Parameter.name()", "Parameter.value()", "RangedValue.displayedValue()", "Send.isEnabled()"], {
      limitations: ["8 sends per track (the main track bank is created with 8 sends)."],
    }),
    handler: async (args, ctx) => ({ ok: true, ...(await bridgeCall(ctx, "send.list", { trackIndex: args.trackIndex })) }),
  }),
  defineTool({
    name: "bitwig_send_get",
    title: "Read one send",
    description: "Reads one send of one track.",
    kind: "read",
    destructive: false,
    inputSchema: { trackIndex, sendIndex },
    capability: cap(["SendBank", "Send"], ["Channel.sendBank()", "Parameter.value()", "RangedValue.displayedValue()"]),
    handler: async (args, ctx) => ({ ok: true, trackIndex: args.trackIndex, send: await readSend(ctx, args.trackIndex, args.sendIndex) }),
  }),
  defineTool({
    name: "bitwig_send_set",
    title: "Set send level",
    description: "Sets one send level (normalized 0..1) via SettableRangedValue.setImmediately and verifies it by readback.",
    kind: "write",
    destructive: false,
    inputSchema: { trackIndex, channelId: channelIdGuard, sendIndex, value: unitInterval },
    capability: cap(["SendBank", "Send"], ["Parameter.value()", "SettableRangedValue.setImmediately(double)", "RangedValue.get()"], { write: true, readback: true }),
    handler: (args, ctx) => {
      const params: Record<string, unknown> = { trackIndex: args.trackIndex, sendIndex: args.sendIndex, value: args.value };
      if (args.channelId !== undefined) params.channelId = args.channelId;
      return writeWithReadback(ctx, {
        mutation: { trackIndex: args.trackIndex, sendIndex: args.sendIndex, value: args.value },
        method: "send.set",
        params,
        read: () => readSend(ctx, args.trackIndex, args.sendIndex),
        verify: (rb) => approx(rb.value, args.value, 0.002),
      });
    },
  }),
  defineTool({
    name: "bitwig_return_track_list",
    title: "List return (effect) tracks",
    description: "Lists the effect/return tracks (name, channelId, mute, solo, volume, pan).",
    kind: "read",
    destructive: false,
    inputSchema: {},
    capability: cap(["TrackBank", "Track"], ["ControllerHost.createEffectTrackBank(int,int)", "Bank.itemCount()", "DeviceChain.name()", "Channel.volume()", "Channel.pan()", "Channel.mute()", "Channel.solo()"], {
      limitations: ["Window of 8 return tracks."],
    }),
    handler: async (_args, ctx) => ({ ok: true, ...(await bridgeCall(ctx, "return.list")) }),
  }),
  defineTool({
    name: "bitwig_return_track_get",
    title: "Read one return track",
    description: "Reads one effect/return track by index.",
    kind: "read",
    destructive: false,
    inputSchema: { returnIndex: z.number().int().min(0).max(RETURN_BANK_SIZE - 1) },
    capability: cap(["TrackBank", "Track"], ["ControllerHost.createEffectTrackBank(int,int)", "Bank.getItemAt(int)"]),
    handler: async (args, ctx) => {
      const list = await bridgeCall(ctx, "return.list");
      const found = (Array.isArray(list.returns) ? (list.returns as Record<string, unknown>[]) : []).find((r) => r.id === `return-${args.returnIndex}`);
      if (!found) throw new BitwigError("BITWIG_INVALID_ID", `No return track at index ${args.returnIndex}`);
      return { ok: true, returnTrack: found };
    },
  }),
  defineTool({
    name: "bitwig_master_get",
    title: "Read master track",
    description: "Reads the master track (name, mute, volume, pan with display text).",
    kind: "read",
    destructive: false,
    inputSchema: {},
    capability: cap(["MasterTrack"], ["ControllerHost.createMasterTrack(int)", "Channel.volume()", "Channel.pan()", "Channel.mute()"]),
    handler: async (_args, ctx) => ({ ok: true, master: await bridgeCall(ctx, "master.get") }),
  }),
  defineTool({
    name: "bitwig_master_set",
    title: "Set master track",
    description: "Sets master mute, volume or pan (one field per call; volume/pan via setImmediately) and verifies it by readback.",
    kind: "write",
    destructive: false,
    inputSchema: { field: z.enum(["mute", "volume", "pan"]), value: z.union([z.boolean(), unitInterval]) },
    capability: cap(["MasterTrack"], ["Channel.mute()", "SettableBooleanValue.set(boolean)", "SettableRangedValue.setImmediately(double)"], { write: true, readback: true }),
    handler: (args, ctx) => {
      if ((args.field === "mute") !== (typeof args.value === "boolean")) throw new BitwigError("BITWIG_INVALID_ARGUMENT", "mute needs a boolean, volume/pan need a number 0..1");
      return writeWithReadback(ctx, {
        mutation: { master: true, [args.field]: args.value },
        method: "master.set",
        params: { field: args.field, value: args.value },
        read: async () => pick(await bridgeCall(ctx, "master.get"), ["mute", "volume", "volumeDisplay", "pan", "panDisplay"]),
        verify: (rb) => (typeof args.value === "boolean" ? rb[args.field] === args.value : approx(rb[args.field], args.value, 0.002)),
      });
    },
  }),
  defineTool({
    name: "bitwig_crossfade_get",
    title: "Read crossfader",
    description: "Reads the global crossfader (normalized 0..1 and display text) from Transport.crossfade().",
    kind: "read",
    destructive: false,
    inputSchema: {},
    capability: cap(["Transport"], ["Transport.crossfade()", "RangedValue.get()", "RangedValue.displayedValue()"]),
    handler: async (_args, ctx) => ({ ok: true, ...pick(await bridgeCall(ctx, "transport.get"), ["crossfade", "crossfadeDisplay"]) }),
  }),
  defineTool({
    name: "bitwig_crossfade_set",
    title: "Set crossfader",
    description: "Sets the global crossfader (0 = A, 0.5 = center, 1 = B) via setImmediately and verifies it by readback.",
    kind: "write",
    destructive: false,
    inputSchema: { value: unitInterval },
    capability: cap(["Transport"], ["Transport.crossfade()", "SettableRangedValue.setImmediately(double)"], { write: true, readback: true }),
    handler: (args, ctx) =>
      writeWithReadback(ctx, {
        mutation: { crossfade: args.value },
        method: "crossfade.set",
        params: { value: args.value },
        read: async () => pick(await bridgeCall(ctx, "transport.get"), ["crossfade", "crossfadeDisplay"]),
        verify: (rb) => approx(rb.crossfade, args.value, 0.002),
      }),
  }),
  defineTool({
    name: "bitwig_mixer_get",
    title: "Read mixer overview",
    description: "One read of the whole mixer: all main tracks (volume, pan, mute, solo, arm), return tracks, master and crossfader. Each part is read independently from Bitwig.",
    kind: "read",
    destructive: false,
    inputSchema: {},
    capability: cap(["TrackBank", "MasterTrack", "Transport"], ["(combines track.list, return.list, master.get, transport.get)"]),
    handler: async (_args, ctx) => {
      const [tracks, returns, master, transport] = [await bridgeCall(ctx, "track.list"), await bridgeCall(ctx, "return.list"), await bridgeCall(ctx, "master.get"), await bridgeCall(ctx, "transport.get")];
      return { ok: true, tracks: tracks.tracks, returns: returns.returns, master, crossfade: transport.crossfade, crossfadeDisplay: transport.crossfadeDisplay };
    },
  }),
];
