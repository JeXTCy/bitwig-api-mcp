import { z } from "zod";
import { BitwigError } from "../errors/errors.js";
import { bridgeCall, channelIdGuard, trackIndex, writeWithReadback } from "./common.js";
import { defineTool, type CapabilityInfo, type ToolDefinition } from "./types.js";

/** Events the extension and the bridge emit today. */
export const KNOWN_EVENTS = [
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
] as const;

export const matchesEventPattern = (name: string, pattern: string): boolean =>
  pattern === "*" || pattern === name || (pattern.endsWith(".*") && name.startsWith(pattern.slice(0, -1)));

const pattern = z
  .string()
  .regex(/^(\*|[a-z]+(\.[a-zA-Z]+)?(\.\*)?)$/)
  .describe(`An event name (${KNOWN_EVENTS.join(", ")}), a prefix like "track.*", or "*" for all`);

const eventCap = (methods: string[], extra: Partial<CapabilityInfo> = {}): CapabilityInfo => ({
  area: "events",
  status: "supported",
  bitwigTypes: ["Transport", "Track", "Application"],
  bitwigMethods: methods,
  apiVersion: 25,
  read: true,
  write: false,
  events: true,
  readback: false,
  limitations: [
    "Only the listed events are emitted. clip.note covers the visible grid of the launcher and arranger cursor clips; selecting another clip reports its notes as changes.",
    "Values Bitwig reports right after the extension starts (its first 2 s) are not changes and are not sent.",
    "The server keeps the last 500 events; older ones are dropped.",
  ],
  ...extra,
});

const monitorCap = (extra: Partial<CapabilityInfo> = {}): CapabilityInfo => ({
  area: "tracks",
  status: "supported",
  bitwigTypes: ["Track", "SettableEnumValue", "EnumDefinition"],
  bitwigMethods: ["Track.monitorMode()", "EnumValue.enumDefinition()", "EnumDefinition.valueDefinitionAt(int)", "EnumValueDefinition.getId()"],
  apiVersion: 25,
  read: true,
  write: false,
  events: false,
  readback: false,
  limitations: ["Valid mode ids are not documented; they are read from the value's EnumDefinition in Bitwig at runtime."],
  ...extra,
});

export const eventTools: ToolDefinition[] = [
  defineTool({
    name: "bitwig_events_poll",
    title: "Read buffered events",
    description: "Returns events buffered by the server since afterEventId (exclusive), oldest first, optionally filtered by name patterns. Works without a subscription.",
    kind: "read",
    destructive: false,
    inputSchema: { afterEventId: z.string().min(1).optional(), limit: z.number().int().min(1).max(500).default(100), events: z.array(pattern).min(1).max(20).optional() },
    capability: eventCap(["(bridge event buffer)"]),
    handler: async (args, ctx) => {
      const all = ctx.adapter.events(args.afterEventId, 500);
      const filtered = args.events === undefined ? all : all.filter((e) => args.events!.some((p) => matchesEventPattern(e.event, p)));
      const events = filtered.slice(0, args.limit);
      return { ok: true, count: events.length, lastEventId: all.at(-1)?.eventId ?? args.afterEventId ?? null, events };
    },
  }),
  defineTool({
    name: "bitwig_event_subscribe",
    title: "Subscribe to events",
    description:
      "Sends matching events to this MCP session as notifications/message (logger \"bitwig.events\", data = the event). Replaces any earlier filter of this session. The client needs an open notification stream (GET /mcp with the session id); events missed meanwhile can be read with bitwig_events_poll.",
    kind: "meta",
    destructive: false,
    inputSchema: { events: z.array(pattern).min(1).max(20) },
    capability: eventCap(["(bridge event stream)", "notifications/message"]),
    handler: async (args, ctx) => {
      if (!ctx.session) throw new BitwigError("BITWIG_UNSUPPORTED", "Subscriptions need an MCP session");
      return { ok: true, subscribed: ctx.session.subscribe(args.events), knownEvents: [...KNOWN_EVENTS] };
    },
  }),
  defineTool({
    name: "bitwig_event_unsubscribe",
    title: "Stop event notifications",
    description: "Stops the event notifications of this MCP session.",
    kind: "meta",
    destructive: false,
    inputSchema: {},
    capability: eventCap(["notifications/message"]),
    handler: async (_args, ctx) => {
      if (!ctx.session) throw new BitwigError("BITWIG_UNSUPPORTED", "Subscriptions need an MCP session");
      const previous = ctx.session.subscribed();
      ctx.session.unsubscribe();
      return { ok: true, unsubscribed: previous };
    },
  }),
  defineTool({
    name: "bitwig_track_monitor_get",
    title: "Read track monitor mode",
    description: "Reads a track's input monitor mode and the valid mode ids (with display names) that Bitwig reports for it.",
    kind: "read",
    destructive: false,
    inputSchema: { trackIndex },
    capability: monitorCap(),
    handler: async (args, ctx) => ({ ok: true, ...(await bridgeCall(ctx, "track.monitorGet", { trackIndex: args.trackIndex })) }),
  }),
  defineTool({
    name: "bitwig_track_monitor_set",
    title: "Set track monitor mode",
    description: "Sets a track's input monitor mode to one of the ids bitwig_track_monitor_get lists, verified by readback.",
    kind: "write",
    destructive: false,
    inputSchema: { trackIndex, channelId: channelIdGuard, mode: z.string().min(1).max(64) },
    capability: monitorCap({ write: true, readback: true, bitwigMethods: ["Track.monitorMode()", "SettableEnumValue.set(String)", "EnumDefinition.valueDefinitionFor(String)"] }),
    handler: async (args, ctx) => {
      const before = await bridgeCall(ctx, "track.monitorGet", { trackIndex: args.trackIndex });
      if (args.channelId !== undefined && args.channelId !== before.channelId) throw new BitwigError("BITWIG_INVALID_ID", "channelId does not match the track at this index");
      const ids = ((before.values as { id: string }[] | undefined) ?? []).map((v) => v.id);
      if (!ids.includes(args.mode)) throw new BitwigError("BITWIG_INVALID_ARGUMENT", `mode must be one of: ${ids.join(", ")}`);
      return writeWithReadback(ctx, {
        mutation: { trackIndex: args.trackIndex, mode: args.mode, previous: before.mode },
        method: "track.monitorSet",
        params: { trackIndex: args.trackIndex, mode: args.mode },
        read: () => bridgeCall(ctx, "track.monitorGet", { trackIndex: args.trackIndex }),
        verify: (rb) => rb.mode === args.mode,
      });
    },
  }),
];
