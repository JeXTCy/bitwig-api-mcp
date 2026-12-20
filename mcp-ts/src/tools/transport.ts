import { z } from "zod";
import { BitwigError } from "../errors/errors.js";
import { approx, bridgeCall, confirmTrue, writeWithReadback } from "./common.js";
import { defineTool, type CapabilityInfo, type ToolContext, type ToolDefinition } from "./types.js";

const readTransport = (ctx: ToolContext): Promise<Record<string, unknown>> => bridgeCall(ctx, "transport.get");

const base = (methods: string[], extra: Partial<CapabilityInfo> = {}): CapabilityInfo => ({
  area: "transport",
  status: "supported",
  bitwigTypes: ["Transport"],
  bitwigMethods: methods,
  apiVersion: 25,
  read: true,
  write: false,
  events: false,
  readback: false,
  limitations: [],
  ...extra,
});

const pick = (state: Record<string, unknown>, keys: string[]): Record<string, unknown> =>
  Object.fromEntries(keys.map((key) => [key, state[key]]));

export const transportTools: ToolDefinition[] = [
  defineTool({
    name: "bitwig_transport_get",
    title: "Read transport state",
    description: "Reads play/record state, tempo (BPM), position in beats, arranger loop and metronome from observed Transport values.",
    kind: "read",
    destructive: false,
    inputSchema: {},
    capability: base(["Transport.isPlaying()", "Transport.isArrangerRecordEnabled()", "Transport.tempo()", "Transport.getPosition()", "Transport.playPosition()", "Transport.isArrangerLoopEnabled()", "Transport.arrangerLoopStart()", "Transport.arrangerLoopDuration()", "Transport.isMetronomeEnabled()", "Transport.timeSignature()"], { events: true }),
    handler: async (_args, ctx) => ({ ok: true, transport: await readTransport(ctx) }),
  }),
  defineTool({
    name: "bitwig_tempo_get",
    title: "Read tempo",
    description: "Reads the transport tempo in BPM (Parameter raw value of Transport.tempo()).",
    kind: "read",
    destructive: false,
    inputSchema: {},
    capability: base(["Transport.tempo()", "RangedValue.getRaw()"], { events: true }),
    handler: async (_args, ctx) => ({ ok: true, ...pick(await readTransport(ctx), ["tempoBpm"]) }),
  }),
  defineTool({
    name: "bitwig_tempo_set",
    title: "Set tempo",
    description: "Sets the tempo in BPM via SettableRangedValue.setRaw on Transport.tempo() and verifies it by independent readback.",
    kind: "write",
    destructive: false,
    inputSchema: { bpm: z.number().min(20).max(666).describe("Tempo in beats per minute (Bitwig range 20–666)") },
    capability: base(["Transport.tempo()", "SettableRangedValue.setRaw(double)", "RangedValue.getRaw()"], { write: true, readback: true }),
    handler: (args, ctx) =>
      writeWithReadback(ctx, {
        mutation: { bpm: args.bpm },
        method: "transport.setTempo",
        params: { bpm: args.bpm },
        read: async () => pick(await readTransport(ctx), ["tempoBpm"]),
        verify: (rb) => approx(rb.tempoBpm, args.bpm, 0.01),
      }),
  }),
  defineTool({
    name: "bitwig_transport_position_get",
    title: "Read transport position",
    description: "Reads the edit position (Transport.getPosition) and the play position (Transport.playPosition) in beats.",
    kind: "read",
    destructive: false,
    inputSchema: {},
    capability: base(["Transport.getPosition()", "Transport.playPosition()"]),
    handler: async (_args, ctx) => ({ ok: true, ...pick(await readTransport(ctx), ["positionBeats", "playPositionBeats", "isPlaying"]) }),
  }),
  defineTool({
    name: "bitwig_transport_position_set",
    title: "Set transport position",
    description:
      "Moves the transport position to a beat via Transport.setPosition(double) and verifies Transport.getPosition(). If Bitwig sends no position update because its internal start position already equals the target (seen after stopping playback, when the reported position is still where playback stopped), the server moves to target+1 beat and back, so the readback can confirm the target.",
    kind: "write",
    destructive: false,
    inputSchema: { beats: z.number().min(0).max(1_000_000).describe("Target position in beats (quarter notes)") },
    capability: base(["Transport.setPosition(double)", "Transport.getPosition()"], {
      write: true,
      readback: true,
      limitations: [
        "While playing, the position keeps moving; readback accepts the target only when stopped.",
        "After playback stops, Bitwig keeps reporting the stop position although its start position is unchanged; setting that start position sends no update, so the server moves via target+1 beat.",
      ],
    }),
    handler: async (args, ctx) => {
      const attempt = (beats: number) =>
        writeWithReadback(ctx, {
          mutation: { beats },
          method: "transport.setPosition",
          params: { beats },
          read: async () => pick(await readTransport(ctx), ["positionBeats", "isPlaying"]),
          verify: (rb) => rb.isPlaying === false && approx(rb.positionBeats, beats, 0.001),
        });
      const current = pick(await readTransport(ctx), ["positionBeats", "isPlaying"]);
      if (current.isPlaying === true || approx(current.positionBeats, args.beats, 0.001)) return attempt(args.beats);
      try {
        return await attempt(args.beats);
      } catch (error) {
        if (!(error instanceof BitwigError) || error.code !== "BITWIG_READBACK_FAILED") throw error;
        await attempt(args.beats + 1);
        const result = await attempt(args.beats);
        return { ...result, viaNudge: true };
      }
    },
  }),
  ...(["play", "stop", "record"] as const).map((action) =>
    defineTool({
      name: `bitwig_transport_${action}`,
      title: `Transport ${action}`,
      description:
        action === "record"
          ? "Toggles arranger recording via Transport.record() (requires confirm) and verifies Transport.isArrangerRecordEnabled() changed. Switching it on while stopped also starts playback and records on armed tracks (seen live); switching it off leaves playback running, so call bitwig_transport_stop afterwards."
          : `Calls Transport.${action}() and verifies Transport.isPlaying() is ${action === "play"}.`,
      kind: "write",
      destructive: action === "record",
      inputSchema: action === "record" ? { confirm: confirmTrue } : {},
      capability: base(action === "record" ? ["Transport.record()", "Transport.isArrangerRecordEnabled()"] : [`Transport.${action}()`, "Transport.isPlaying()"], { write: true, readback: true, limitations: action === "play" ? ["Needs an active audio engine for the project (Application.hasActiveEngine)."] : action === "record" ? ["Starts playback and recording on armed tracks; recorded clips stay in the project."] : [] }),
      handler: async (_args, ctx) => {
        const before = await readTransport(ctx);
        return writeWithReadback(ctx, {
          mutation: { action },
          method: `transport.${action}`,
          params: {},
          read: async () => pick(await readTransport(ctx), ["isPlaying", "isRecording"]),
          verify: (rb) => (action === "record" ? rb.isRecording === (before.isRecording !== true) : rb.isPlaying === (action === "play")),
        });
      },
    }),
  ),
  defineTool({
    name: "bitwig_transport_control",
    title: "Transport control",
    description: "Single entry point for play, stop and record (record requires confirm). Same API calls and readback as the dedicated tools.",
    kind: "write",
    destructive: false,
    inputSchema: { action: z.enum(["play", "stop", "record"]), confirm: z.boolean().optional().describe("Required (true) for action=record") },
    capability: base(["Transport.play()", "Transport.stop()", "Transport.record()", "Transport.isPlaying()", "Transport.isArrangerRecordEnabled()"], { write: true, readback: true }),
    handler: async (args, ctx) => {
      if (args.action === "record" && args.confirm !== true) {
        throw new BitwigError("BITWIG_INVALID_ARGUMENT", "action=record requires confirm: true");
      }
      const before = await readTransport(ctx);
      return writeWithReadback(ctx, {
        mutation: { action: args.action },
        method: `transport.${args.action}`,
        params: {},
        read: async () => pick(await readTransport(ctx), ["isPlaying", "isRecording"]),
        verify: (rb) => (args.action === "record" ? rb.isRecording === (before.isRecording !== true) : rb.isPlaying === (args.action === "play")),
      });
    },
  }),
  defineTool({
    name: "bitwig_transport_loop_get",
    title: "Read arranger loop",
    description: "Reads arranger loop enabled state, start and duration in beats.",
    kind: "read",
    destructive: false,
    inputSchema: {},
    capability: base(["Transport.isArrangerLoopEnabled()", "Transport.arrangerLoopStart()", "Transport.arrangerLoopDuration()"]),
    handler: async (_args, ctx) => ({ ok: true, ...pick(await readTransport(ctx), ["loopEnabled", "loopStartBeats", "loopDurationBeats"]) }),
  }),
  defineTool({
    name: "bitwig_transport_loop_set",
    title: "Set arranger loop",
    description: "Sets any of arranger loop enabled/start/duration and verifies each requested field by readback.",
    kind: "write",
    destructive: false,
    inputSchema: {
      enabled: z.boolean().optional(),
      startBeats: z.number().min(0).max(1_000_000).optional(),
      durationBeats: z.number().gt(0).max(1_000_000).optional(),
    },
    capability: base(["SettableBooleanValue.set(boolean) on Transport.isArrangerLoopEnabled()", "SettableDoubleValue.set(double) on Transport.arrangerLoopStart()/arrangerLoopDuration()"], { write: true, readback: true }),
    handler: async (args, ctx) => {
      const params: Record<string, unknown> = {};
      if (args.enabled !== undefined) params.enabled = args.enabled;
      if (args.startBeats !== undefined) params.startBeats = args.startBeats;
      if (args.durationBeats !== undefined) params.durationBeats = args.durationBeats;
      if (Object.keys(params).length === 0) {
        throw new BitwigError("BITWIG_INVALID_ARGUMENT", "Give at least one of enabled, startBeats, durationBeats");
      }
      return writeWithReadback(ctx, {
        mutation: params,
        method: "transport.setLoop",
        params,
        read: async () => pick(await readTransport(ctx), ["loopEnabled", "loopStartBeats", "loopDurationBeats"]),
        verify: (rb) =>
          (args.enabled === undefined || rb.loopEnabled === args.enabled) &&
          (args.startBeats === undefined || approx(rb.loopStartBeats, args.startBeats, 0.001)) &&
          (args.durationBeats === undefined || approx(rb.loopDurationBeats, args.durationBeats, 0.001)),
      });
    },
  }),
  defineTool({
    name: "bitwig_metronome_get",
    title: "Read metronome",
    description: "Reads Transport.isMetronomeEnabled().",
    kind: "read",
    destructive: false,
    inputSchema: {},
    capability: base(["Transport.isMetronomeEnabled()"]),
    handler: async (_args, ctx) => ({ ok: true, ...pick(await readTransport(ctx), ["metronomeEnabled"]) }),
  }),
  defineTool({
    name: "bitwig_metronome_set",
    title: "Set metronome",
    description: "Enables or disables the metronome via SettableBooleanValue.set and verifies it.",
    kind: "write",
    destructive: false,
    inputSchema: { enabled: z.boolean() },
    capability: base(["SettableBooleanValue.set(boolean) on Transport.isMetronomeEnabled()"], { write: true, readback: true }),
    handler: (args, ctx) =>
      writeWithReadback(ctx, {
        mutation: { enabled: args.enabled },
        method: "transport.setMetronome",
        params: { enabled: args.enabled },
        read: async () => pick(await readTransport(ctx), ["metronomeEnabled"]),
        verify: (rb) => rb.metronomeEnabled === args.enabled,
      }),
  }),
];
