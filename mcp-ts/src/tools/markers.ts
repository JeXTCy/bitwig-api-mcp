import { z } from "zod";
import { BitwigError } from "../errors/errors.js";
import { approx, assertWritableProject, bridgeCall, confirmTrue, writeWithReadback } from "./common.js";
import { defineTool, type CapabilityInfo, type ToolContext, type ToolDefinition } from "./types.js";

export const MARKER_BANK_SIZE = 64;
const markerIndex = z.number().int().min(0).max(MARKER_BANK_SIZE - 1).describe("0-based index in the cue marker bank");

const cap = (methods: string[], extra: Partial<CapabilityInfo> = {}): CapabilityInfo => ({
  area: "markers",
  status: "supported",
  bitwigTypes: ["Arranger", "CueMarkerBank", "CueMarker"],
  bitwigMethods: ["ControllerHost.createArranger()", "Arranger.createCueMarkerBank(int)", ...methods],
  apiVersion: 25,
  read: true,
  write: false,
  events: false,
  readback: false,
  limitations: ["Window of 64 cue markers in arranger order; indexes shift when markers are added or deleted, so writes take expectedName as a guard."],
  ...extra,
});

type Marker = { markerIndex: number; name: string; positionBeats: number };

async function listMarkers(ctx: ToolContext): Promise<{ count: number; markers: Marker[] }> {
  const list = await bridgeCall(ctx, "marker.list");
  return { count: typeof list.count === "number" ? list.count : -1, markers: Array.isArray(list.markers) ? (list.markers as Marker[]) : [] };
}

export const markerTools: ToolDefinition[] = [
  defineTool({
    name: "bitwig_arrangement_marker_list",
    title: "List cue markers",
    description: "Lists arranger cue markers (index, name, position in beats, color).",
    kind: "read",
    destructive: false,
    inputSchema: {},
    capability: cap(["Bank.itemCount()", "CueMarker.name()", "CueMarker.position()", "CueMarker.getColor()"]),
    handler: async (_args, ctx) => ({ ok: true, ...(await bridgeCall(ctx, "marker.list")) }),
  }),
  defineTool({
    name: "bitwig_arrangement_marker_create",
    title: "Create cue marker",
    description:
      "Creates a cue marker with Transport.addCueMarkerAtPlaybackPosition(). The transport must be stopped; the marker is placed at the current position, or first moves the position to positionBeats when given. Verifies count +1 and a marker at that position; optionally renames it and verifies the name separately.",
    kind: "write",
    destructive: false,
    inputSchema: { positionBeats: z.number().min(0).max(1_000_000).optional(), name: z.string().min(1).max(128).optional(), confirm: confirmTrue },
    capability: cap(["Transport.addCueMarkerAtPlaybackPosition()", "Transport.setPosition(double)", "SettableStringValue.set(String)"], {
      write: true,
      readback: true,
      limitations: ["The API adds markers only at the playback position; the call returns no handle, so the new marker is found by position."],
    }),
    handler: async (args, ctx) => {
      await assertWritableProject(ctx);
      const transport = await bridgeCall(ctx, "transport.get");
      if (transport.isPlaying === true) throw new BitwigError("BITWIG_MUTATION_REJECTED", "Stop the transport before creating a cue marker");
      let position = typeof transport.positionBeats === "number" ? transport.positionBeats : 0;
      if (args.positionBeats !== undefined) {
        await writeWithReadback(ctx, {
          mutation: { beats: args.positionBeats },
          method: "transport.setPosition",
          params: { beats: args.positionBeats },
          read: () => bridgeCall(ctx, "transport.get"),
          verify: (rb) => approx(rb.positionBeats, args.positionBeats ?? 0, 0.001),
        });
        position = args.positionBeats;
      }
      const before = await listMarkers(ctx);
      const created = await writeWithReadback(ctx, {
        mutation: { createMarkerAtBeats: position },
        method: "marker.create",
        params: {},
        read: async () => {
          const after = await listMarkers(ctx);
          const marker = after.markers.find((m) => approx(m.positionBeats, position, 0.001) && !before.markers.some((b) => b.markerIndex === m.markerIndex && b.name === m.name && approx(b.positionBeats, m.positionBeats, 0.001)));
          return { count: after.count, countBefore: before.count, marker: marker ?? null };
        },
        verify: (rb) => rb.count === before.count + 1 && rb.marker !== null,
      });
      if (args.name === undefined) return created;
      const marker = created.readback.marker as Marker;
      const renamed = await writeWithReadback(ctx, {
        mutation: { markerIndex: marker.markerIndex, name: args.name },
        method: "marker.rename",
        params: { markerIndex: marker.markerIndex, name: args.name, expectedName: marker.name },
        read: async () => (await listMarkers(ctx)).markers.find((m) => m.markerIndex === marker.markerIndex) ?? {},
        verify: (rb) => rb.name === args.name && approx(rb.positionBeats, position, 0.001),
      });
      return { ok: true, mutation: { positionBeats: position, name: args.name }, created: created.readback, readback: renamed.readback, readbackVerified: true };
    },
  }),
  defineTool({
    name: "bitwig_arrangement_marker_update",
    title: "Rename or move cue marker",
    description: "Renames (CueMarker.name().set) and/or moves (CueMarker.position().set) one cue marker. Name and position are verified separately.",
    kind: "write",
    destructive: false,
    inputSchema: {
      markerIndex,
      expectedName: z.string().describe("Current name from a previous list (guards against shifted indexes)"),
      name: z.string().min(1).max(128).optional(),
      positionBeats: z.number().min(0).max(1_000_000).optional(),
      confirm: confirmTrue,
    },
    capability: cap(["CueMarker.name()", "SettableStringValue.set(String)", "CueMarker.position()", "SettableBeatTimeValue.set(double)"], { write: true, readback: true, limitations: ["Moving a marker can change its index in the bank (arranger order); the position readback searches by the new name or old index."] }),
    handler: async (args, ctx) => {
      if (args.name === undefined && args.positionBeats === undefined) throw new BitwigError("BITWIG_INVALID_ARGUMENT", "Give name and/or positionBeats");
      const steps: Record<string, unknown>[] = [];
      let currentName = args.expectedName;
      let index = args.markerIndex;
      if (args.name !== undefined) {
        const newName = args.name;
        const renamed = await writeWithReadback(ctx, {
          mutation: { markerIndex: index, name: newName },
          method: "marker.rename",
          params: { markerIndex: index, name: newName, expectedName: currentName },
          read: async () => (await listMarkers(ctx)).markers.find((m) => m.markerIndex === index) ?? {},
          verify: (rb) => rb.name === newName,
        });
        steps.push({ field: "name", readback: renamed.readback });
        currentName = newName;
      }
      if (args.positionBeats !== undefined) {
        const target = args.positionBeats;
        const moved = await writeWithReadback(ctx, {
          mutation: { markerIndex: index, positionBeats: target },
          method: "marker.move",
          params: { markerIndex: index, beats: target, expectedName: currentName },
          read: async () => (await listMarkers(ctx)).markers.find((m) => m.name === currentName && approx(m.positionBeats, target, 0.001)) ?? {},
          verify: (rb) => approx(rb.positionBeats, target, 0.001),
        });
        index = (moved.readback.markerIndex as number) ?? index;
        steps.push({ field: "positionBeats", readback: moved.readback });
      }
      return { ok: true, mutation: { markerIndex: args.markerIndex, name: args.name, positionBeats: args.positionBeats }, steps, readbackVerified: true };
    },
  }),
  defineTool({
    name: "bitwig_arrangement_marker_delete",
    title: "Delete cue marker",
    description: "Deletes one cue marker via DeleteableObject.deleteObject(). Requires confirm and the current name; verifies the count dropped and no marker with that name remains at that position.",
    kind: "write",
    destructive: true,
    inputSchema: { markerIndex, expectedName: z.string(), confirm: confirmTrue },
    capability: cap(["DeleteableObject.deleteObject()"], { write: true, readback: true }),
    handler: async (args, ctx) => {
      await assertWritableProject(ctx);
      const before = await listMarkers(ctx);
      const target = before.markers.find((m) => m.markerIndex === args.markerIndex);
      if (!target || target.name !== args.expectedName) throw new BitwigError("BITWIG_INVALID_ID", "Marker index/name does not match the current list");
      return writeWithReadback(ctx, {
        mutation: { markerIndex: args.markerIndex, name: args.expectedName, deleted: true },
        method: "marker.delete",
        params: { markerIndex: args.markerIndex, expectedName: args.expectedName },
        read: async () => {
          const after = await listMarkers(ctx);
          return { count: after.count, countBefore: before.count, stillPresent: after.markers.some((m) => m.name === target.name && approx(m.positionBeats, target.positionBeats, 0.001)) };
        },
        verify: (rb) => rb.count === before.count - 1 && rb.stillPresent === false,
      });
    },
  }),
];
