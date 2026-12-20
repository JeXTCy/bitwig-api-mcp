import { z } from "zod";
import { BitwigError } from "../errors/errors.js";
import { approx, bridgeCall, trackIndex } from "./common.js";
import { defineTool, type CapabilityInfo, type ToolDefinition } from "./types.js";

const meta = (area: string, methods: string[], types: string[] = []): CapabilityInfo => ({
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
});

export const statusTools: ToolDefinition[] = [
  defineTool({
    name: "bitwig_status",
    title: "Server, bridge and Bitwig status",
    description:
      "Separates three layers: MCP server process, TCP bridge connection, and Bitwig readiness (confirmed only by a host.ping round trip). Also returns host/API version, tool count, last success, last error and time since the last heartbeat. Never fails because Bitwig is offline.",
    kind: "meta",
    destructive: false,
    inputSchema: {},
    capability: meta("host", ["Host.getHostApiVersion()", "Host.getHostVersion()", "Host.getHostProduct()"], ["ControllerHost"]),
    handler: async (_args, ctx) => {
      const status = ctx.adapter.status();
      return {
        ok: true,
        server: { running: true, pid: process.pid, uptimeSeconds: Math.round(process.uptime()), node: process.version },
        bridge: { state: status.state, connected: status.bridgeConnected, endpoint: status.bridgeEndpoint, adapter: status.adapter },
        bitwig: {
          connected: status.bitwigReady,
          apiVersion: status.host.apiVersion,
          hostVersion: status.host.hostVersion,
          hostProduct: status.host.hostProduct,
          extensionVersion: status.host.extensionVersion,
          protocolVersion: status.host.protocolVersion,
        },
        toolCount: ctx.registry.toolCount,
        lastSuccessfulRequestAt: status.lastSuccessfulRequestAt,
        lastError: status.lastError,
        msSinceLastHeartbeat: status.msSinceLastHeartbeat,
      };
    },
  }),
  defineTool({
    name: "bitwig_capabilities",
    title: "Capabilities summary",
    description: "Lists the registered tool names grouped by area and kind, plus the catalog entries that are not implemented and why.",
    kind: "meta",
    destructive: false,
    inputSchema: {},
    capability: meta("host", []),
    handler: async (_args, ctx) => {
      const matrix = ctx.registry.capabilityMatrix();
      const byArea: Record<string, string[]> = {};
      for (const row of matrix.filter((r) => r.kind === "tool")) (byArea[row.area] ??= []).push(row.name);
      return {
        ok: true,
        toolCount: ctx.registry.toolCount,
        toolsByArea: byArea,
        notImplemented: matrix.filter((r) => r.kind === "not_implemented").map((r) => ({ name: r.name, status: r.status, reason: r.reason })),
      };
    },
  }),
  defineTool({
    name: "bitwig_capability_matrix",
    title: "Capability matrix",
    description: "Full capability matrix generated at runtime from the tool registry: status, API types and methods, API version, read/write/event/readback support, limitations and reasons for anything not implemented.",
    kind: "meta",
    destructive: false,
    inputSchema: { area: z.string().optional().describe("Filter by area, e.g. transport, tracks") },
    capability: meta("host", []),
    handler: async (args, ctx) => {
      const rows = ctx.registry.capabilityMatrix().filter((row) => args.area === undefined || row.area === args.area);
      return { ok: true, generatedFrom: "runtime tool registry", rowCount: rows.length, rows };
    },
  }),
  defineTool({
    name: "bitwig_extension_status",
    title: "Extension status",
    description: "Asks the Bitwig extension itself (host.info over the bridge) for API version, host version/product, extension version and protocol version. Fails with BITWIG_NOT_CONNECTED when the extension is not reachable.",
    kind: "read",
    destructive: false,
    inputSchema: {},
    capability: meta("host", ["Host.getHostApiVersion()", "Host.getHostVersion()", "Host.getHostProduct()"], ["ControllerHost"]),
    handler: async (_args, ctx) => ({ ok: true, extension: await bridgeCall(ctx, "host.info") }),
  }),
  defineTool({
    name: "bitwig_project_get",
    title: "Read project",
    description: "Reads the active project name, modified flag and whether the audio engine is active.",
    kind: "read",
    destructive: false,
    inputSchema: {},
    capability: { ...meta("project", ["Application.projectName()", "Project.isModified()", "Application.hasActiveEngine()"], ["Application", "Project"]), limitations: ["The API exposes no project file path."] },
    handler: async (_args, ctx) => ({ ok: true, project: await bridgeCall(ctx, "project.get") }),
  }),
  defineTool({
    name: "bitwig_readback_verify",
    title: "Verify state by independent readback",
    description: "Reads current state from Bitwig and compares it with expected values. Targets: transport (tempoBpm, isPlaying, metronomeEnabled, loopEnabled, positionBeats) or track (mute, solo, arm, volume, pan, name). Numeric values use a tolerance.",
    kind: "read",
    destructive: false,
    inputSchema: {
      target: z.enum(["transport", "track"]),
      trackIndex: trackIndex.optional(),
      expected: z.record(z.string(), z.union([z.number(), z.boolean(), z.string()])).describe("Field -> expected value"),
      tolerance: z.number().min(0).max(1).optional().describe("Numeric tolerance, default 0.002 (tempo uses max(tolerance, 0.01))"),
    },
    capability: meta("readback", ["(uses the read methods of transport.get / track.get)"]),
    handler: async (args, ctx) => {
      if (args.target === "track" && args.trackIndex === undefined) throw new BitwigError("BITWIG_INVALID_ARGUMENT", "target=track requires trackIndex");
      const actual = args.target === "transport" ? await bridgeCall(ctx, "transport.get") : await bridgeCall(ctx, "track.get", { trackIndex: args.trackIndex });
      const tolerance = args.tolerance ?? 0.002;
      const fields = Object.entries(args.expected).map(([field, expected]) => {
        const value = actual[field];
        const match = typeof expected === "number" ? approx(value, expected, field === "tempoBpm" ? Math.max(tolerance, 0.01) : tolerance) : value === expected;
        return { field, expected, actual: value === undefined ? null : value, match };
      });
      return { ok: true, target: args.target, verified: fields.every((f) => f.match), fields };
    },
  }),
];
