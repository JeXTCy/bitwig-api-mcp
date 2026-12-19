import { z } from "zod";
import { BitwigError } from "../errors/errors.js";
import { approx, assertWritableProject, bridgeCall, channelIdGuard, confirmTrue, trackIndex, unitInterval, writeWithReadback } from "./common.js";
import { defineTool, type CapabilityInfo, type ToolContext, type ToolDefinition } from "./types.js";

const readTrack = (ctx: ToolContext, index: number): Promise<Record<string, unknown>> => bridgeCall(ctx, "track.get", { trackIndex: index });

const cap = (methods: string[], extra: Partial<CapabilityInfo> = {}): CapabilityInfo => ({
  area: "tracks",
  status: "supported",
  bitwigTypes: ["TrackBank", "Track", "Channel"],
  bitwigMethods: ["ControllerHost.createMainTrackBank(int,int,int)", "Bank.getItemAt(int)", ...methods],
  apiVersion: 25,
  read: true,
  write: false,
  events: false,
  readback: false,
  limitations: ["Tracks are addressed by index in a 64-track main track bank window starting at the first track; tracks beyond 64 are not reachable."],
  ...extra,
});

type TrackField = "mute" | "solo" | "arm" | "volume" | "pan" | "name" | "color";

const FIELD_METHODS: Record<TrackField, string[]> = {
  mute: ["Channel.mute()", "SettableBooleanValue.set(boolean)"],
  solo: ["Channel.solo()", "SettableBooleanValue.set(boolean)"],
  arm: ["Track.arm()", "SettableBooleanValue.set(boolean)"],
  volume: ["Channel.volume()", "SettableRangedValue.set(double)", "RangedValue.get()", "RangedValue.displayedValue()"],
  pan: ["Channel.pan()", "SettableRangedValue.set(double)", "RangedValue.get()", "RangedValue.displayedValue()"],
  name: ["DeviceChain.name()", "SettableStringValue.set(String)"],
  color: ["Channel.color()", "SettableColorValue.set(float,float,float)", "ColorValue.red()/green()/blue()"],
};

const colorSchema = z.object({ red: unitInterval, green: unitInterval, blue: unitInterval }).describe("RGB components 0..1");

function verifyField(field: TrackField, value: unknown, readback: Record<string, unknown>): boolean {
  const actual = readback[field];
  switch (field) {
    case "mute":
    case "solo":
    case "arm":
    case "name":
      return actual === value;
    case "volume":
    case "pan":
      return typeof value === "number" && approx(actual, value, 0.002);
    case "color": {
      const want = value as { red: number; green: number; blue: number };
      const got = actual as { red?: unknown; green?: unknown; blue?: unknown } | undefined;
      return !!got && approx(got.red, want.red, 0.01) && approx(got.green, want.green, 0.01) && approx(got.blue, want.blue, 0.01);
    }
  }
}

async function setTrackField(ctx: ToolContext, index: number, channelId: string | undefined, field: TrackField, value: unknown): Promise<Record<string, unknown>> {
  const params: Record<string, unknown> = { trackIndex: index, field, value };
  if (channelId !== undefined) params.channelId = channelId;
  return writeWithReadback(ctx, {
    mutation: { trackId: `track-${index}`, trackIndex: index, [field]: value },
    method: "track.set",
    params,
    read: () => readTrack(ctx, index),
    verify: (rb) => (channelId === undefined || rb.channelId === channelId) && verifyField(field, value, rb),
  });
}

function fieldSetter(field: Exclude<TrackField, "name" | "color">, valueSchema: z.ZodType, title: string): ToolDefinition {
  return defineTool({
    name: `bitwig_track_${field === "volume" || field === "pan" ? `${field}_set` : field}`,
    title,
    description: `${title} on one track and verify by independent track readback. ${field === "volume" || field === "pan" ? "Value is the normalized parameter value 0..1 (0.5 = center for pan); the readback also returns Bitwig's display text." : ""}`,
    kind: "write",
    destructive: false,
    inputSchema: { trackIndex, channelId: channelIdGuard, value: valueSchema },
    capability: cap(FIELD_METHODS[field], { write: true, readback: true, events: true }),
    handler: (args, ctx) => setTrackField(ctx, args.trackIndex, args.channelId, field, args.value),
  });
}

function fieldGetter(field: "volume" | "pan" | "color"): ToolDefinition {
  return defineTool({
    name: `bitwig_track_${field}_get`,
    title: `Read track ${field}`,
    description: `Reads the observed ${field} of one track${field === "color" ? " (RGB 0..1)" : " (normalized 0..1 plus display text)"}.`,
    kind: "read",
    destructive: false,
    inputSchema: { trackIndex },
    capability: cap(FIELD_METHODS[field].filter((m) => !m.includes(".set")), { events: true }),
    handler: async (args, ctx) => {
      const track = await readTrack(ctx, args.trackIndex);
      const display = field === "color" ? {} : { [`${field}Display`]: track[`${field}Display`] };
      return { ok: true, trackId: track.trackId, trackIndex: args.trackIndex, channelId: track.channelId, [field]: track[field], ...display };
    },
  });
}

function withLimitation(tool: ToolDefinition, limitation: string, status: CapabilityInfo["status"]): ToolDefinition {
  return { ...tool, capability: { ...tool.capability, status, limitations: [...tool.capability.limitations, limitation] } };
}

export const trackTools: ToolDefinition[] = [
  defineTool({
    name: "bitwig_track_list",
    title: "List tracks",
    description: "Lists existing tracks of the main track bank (index, channelId, name, type, group flag, color, mute/solo/arm, volume, pan).",
    kind: "read",
    destructive: false,
    inputSchema: {},
    capability: cap(["Bank.itemCount()", "ObjectProxy.exists()", "Channel.channelId()", "Channel.channelIndex()", "DeviceChain.name()", "Track.trackType()", "Track.isGroup()", "Channel.color()", "Channel.mute()", "Channel.solo()", "Track.arm()", "Channel.volume()", "Channel.pan()"], { events: true }),
    handler: async (_args, ctx) => ({ ok: true, ...(await bridgeCall(ctx, "track.list")) }),
  }),
  defineTool({
    name: "bitwig_track_get",
    title: "Read one track",
    description: "Reads all observed fields of one track by index.",
    kind: "read",
    destructive: false,
    inputSchema: { trackIndex },
    capability: cap(["ObjectProxy.exists()", "Channel.channelId()", "DeviceChain.name()", "Track.trackType()", "Track.isGroup()", "Channel.color()", "Channel.mute()", "Channel.solo()", "Track.arm()", "Channel.volume()", "Channel.pan()", "Track.canHoldNoteData()", "Track.canHoldAudioData()"], { events: true }),
    handler: async (args, ctx) => ({ ok: true, track: await readTrack(ctx, args.trackIndex) }),
  }),
  fieldSetter("mute", z.boolean(), "Set track mute"),
  fieldSetter("solo", z.boolean(), "Set track solo"),
  fieldSetter("arm", z.boolean(), "Set track record arm"),
  fieldGetter("volume"),
  fieldSetter("volume", unitInterval, "Set track volume"),
  fieldGetter("pan"),
  withLimitation(
    fieldSetter("pan", unitInterval, "Set track pan"),
    "Live test 2026-12-19 (Bitwig 6.1): Channel.pan().set(double) and pan().value().set(double) left the observed pan unchanged, so this tool currently ends with BITWIG_READBACK_FAILED. Cause not yet found.",
    "partial",
  ),
  fieldGetter("color"),
  defineTool({
    name: "bitwig_track_color_set",
    title: "Set track color",
    description: "Sets the track color (RGB 0..1) via SettableColorValue.set and verifies the observed color.",
    kind: "write",
    destructive: false,
    inputSchema: { trackIndex, channelId: channelIdGuard, color: colorSchema },
    capability: cap(FIELD_METHODS.color, { write: true, readback: true }),
    handler: (args, ctx) => setTrackField(ctx, args.trackIndex, args.channelId, "color", args.color),
  }),
  defineTool({
    name: "bitwig_track_name_set",
    title: "Rename track",
    description: "Renames one track via DeviceChain.name().set(String) and verifies the observed name.",
    kind: "write",
    destructive: false,
    inputSchema: { trackIndex, channelId: channelIdGuard, name: z.string().min(1).max(128), confirm: confirmTrue },
    capability: cap(FIELD_METHODS.name, { write: true, readback: true }),
    handler: (args, ctx) => setTrackField(ctx, args.trackIndex, args.channelId, "name", args.name),
  }),
  defineTool({
    name: "bitwig_track_update",
    title: "Update several track fields",
    description: "Applies the given fields one after another, each with its own readback. Stops at the first failure and reports which fields were applied.",
    kind: "write",
    destructive: false,
    inputSchema: {
      trackIndex,
      channelId: channelIdGuard,
      mute: z.boolean().optional(),
      solo: z.boolean().optional(),
      arm: z.boolean().optional(),
      volume: unitInterval.optional(),
      pan: unitInterval.optional(),
      name: z.string().min(1).max(128).optional(),
      color: colorSchema.optional(),
      confirm: confirmTrue,
    },
    capability: cap(Object.values(FIELD_METHODS).flat(), { write: true, readback: true }),
    handler: async (args, ctx) => {
      const fields = (["mute", "solo", "arm", "volume", "pan", "name", "color"] as const).filter((field) => args[field] !== undefined);
      if (fields.length === 0) throw new BitwigError("BITWIG_INVALID_ARGUMENT", "Give at least one field to update");
      const applied: Record<string, unknown>[] = [];
      for (const field of fields) {
        try {
          applied.push({ field, ...(await setTrackField(ctx, args.trackIndex, args.channelId, field, args[field])) });
        } catch (error) {
          if (error instanceof BitwigError) throw new BitwigError(error.code, `${field}: ${error.message}`, { applied, failedField: field, ...(error.details ?? {}) });
          throw error;
        }
      }
      return { ok: true, trackId: `track-${args.trackIndex}`, readbackVerified: true, applied };
    },
  }),
  defineTool({
    name: "bitwig_track_create",
    title: "Create track",
    description: "Creates an instrument, audio or effect track at a position via Application.create*Track(int) and verifies that the main track bank count grew by one.",
    kind: "write",
    destructive: false,
    inputSchema: {
      type: z.enum(["instrument", "audio", "effect"]),
      position: z.number().int().min(-1).max(1024).describe("Insert position; -1 appends at the end"),
      confirm: confirmTrue,
    },
    capability: cap(["Application.createInstrumentTrack(int)", "Application.createAudioTrack(int)", "Application.createEffectTrack(int)", "Bank.itemCount()"], {
      write: true,
      readback: true,
      limitations: ["The API call returns no handle; verification is a track-count increase, so a concurrent change by the user could be mistaken for the new track."],
    }),
    handler: async (args, ctx) => {
      await assertWritableProject(ctx);
      const before = await bridgeCall(ctx, "track.list");
      const beforeCount = typeof before.count === "number" ? before.count : -1;
      return writeWithReadback(ctx, {
        mutation: { type: args.type, position: args.position },
        method: "track.create",
        params: { type: args.type, position: args.position },
        read: async () => {
          const list = await bridgeCall(ctx, "track.list");
          return { count: list.count, countBefore: beforeCount };
        },
        verify: (rb) => typeof rb.count === "number" && rb.count === beforeCount + 1,
      });
    },
  }),
  defineTool({
    name: "bitwig_track_delete",
    title: "Delete track",
    description: "Deletes exactly one track via DeleteableObject.deleteObject(). Requires confirm and the track's channelId from a previous read; verifies the channelId is gone.",
    kind: "write",
    destructive: true,
    inputSchema: { trackIndex, channelId: z.string().min(1).describe("Required Channel.channelId() of the track to delete"), confirm: confirmTrue },
    capability: cap(["DeleteableObject.deleteObject()", "Channel.channelId()"], { write: true, readback: true }),
    handler: (args, ctx) =>
      writeWithReadback(ctx, {
        mutation: { trackId: `track-${args.trackIndex}`, channelId: args.channelId, deleted: true },
        method: "track.delete",
        params: { trackIndex: args.trackIndex, channelId: args.channelId },
        read: async () => {
          const list = await bridgeCall(ctx, "track.list");
          const tracks = Array.isArray(list.tracks) ? (list.tracks as Record<string, unknown>[]) : [];
          return { count: list.count, channelIdStillPresent: tracks.some((t) => t.channelId === args.channelId) };
        },
        verify: (rb) => rb.channelIdStillPresent === false,
      }),
  }),
];
