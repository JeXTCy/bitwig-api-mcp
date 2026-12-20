import { z } from "zod";
import { bridgeCall, channelIdGuard, confirmTrue, sceneIndex, trackIndex, writeWithReadback } from "./common.js";
import { defineTool, type CapabilityInfo, type ToolContext, type ToolDefinition } from "./types.js";

const cap = (methods: string[], extra: Partial<CapabilityInfo> = {}): CapabilityInfo => ({
  area: "clip-launcher",
  status: "supported",
  bitwigTypes: ["Track", "ClipLauncherSlotBank", "ClipLauncherSlot"],
  bitwigMethods: ["Track.clipLauncherSlotBank()", ...methods],
  apiVersion: 25,
  read: true,
  write: false,
  events: false,
  readback: false,
  limitations: ["Slots are addressed by track index (64-track window) and slot index (32-slot window)."],
  ...extra,
});

const readSlot = async (ctx: ToolContext, track: number, slot: number): Promise<Record<string, unknown>> => {
  const list = await bridgeCall(ctx, "clipslot.list", { trackIndex: track });
  const slots = Array.isArray(list.slots) ? (list.slots as Record<string, unknown>[]) : [];
  return slots.find((s) => s.slotIndex === slot) ?? { slotIndex: slot, missing: true };
};

const target = { trackIndex, slotIndex: sceneIndex, channelId: channelIdGuard };
const targetParams = (args: { trackIndex: number; slotIndex: number; channelId?: string | undefined }): Record<string, unknown> =>
  args.channelId === undefined ? { trackIndex: args.trackIndex, slotIndex: args.slotIndex } : { trackIndex: args.trackIndex, slotIndex: args.slotIndex, channelId: args.channelId };

export const clipTools: ToolDefinition[] = [
  defineTool({
    name: "bitwig_track_clip_slots_list",
    title: "List clip slots of a track",
    description: "Lists the clip-launcher slots of one track: content, playing/queued/recording/stop-queued state, name and color.",
    kind: "read",
    destructive: false,
    inputSchema: { trackIndex },
    capability: cap(["ClipLauncherSlot.hasContent()", "ClipLauncherSlot.isPlaying()", "ClipLauncherSlot.isPlaybackQueued()", "ClipLauncherSlot.isRecording()", "ClipLauncherSlot.isStopQueued()", "ClipLauncherSlotOrScene.name()", "ClipLauncherSlotOrScene.color()"]),
    handler: async (args, ctx) => ({ ok: true, ...(await bridgeCall(ctx, "clipslot.list", { trackIndex: args.trackIndex })) }),
  }),
  defineTool({
    name: "bitwig_clip_create",
    title: "Create empty launcher clip",
    description: "Creates an empty clip in an empty slot via ClipLauncherSlotBank.createEmptyClip(int,int) and verifies ClipLauncherSlot.hasContent().",
    kind: "write",
    destructive: false,
    inputSchema: { ...target, lengthBeats: z.number().int().min(1).max(4096).describe("Clip length in beats"), confirm: confirmTrue },
    capability: cap(["ClipLauncherSlotBank.createEmptyClip(int,int)", "ClipLauncherSlot.hasContent()"], { write: true, readback: true, limitations: ["Refuses slots that already have content."] }),
    handler: (args, ctx) =>
      writeWithReadback(ctx, {
        mutation: { ...targetParams(args), lengthBeats: args.lengthBeats },
        method: "clip.create",
        params: { ...targetParams(args), lengthBeats: args.lengthBeats },
        read: () => readSlot(ctx, args.trackIndex, args.slotIndex),
        verify: (rb) => rb.hasContent === true,
      }),
  }),
  defineTool({
    name: "bitwig_clip_delete",
    title: "Delete launcher clip",
    description: "Deletes the clip in one slot via DeleteableObject.deleteObject() on the ClipLauncherSlot (ClipLauncherSlotBank.deleteClip(int) is deprecated). Requires confirm; verifies the slot is empty afterwards.",
    kind: "write",
    destructive: true,
    inputSchema: { ...target, confirm: confirmTrue },
    capability: cap(["Bank.getItemAt(int)", "DeleteableObject.deleteObject() on ClipLauncherSlot", "ClipLauncherSlot.hasContent()"], { write: true, readback: true }),
    handler: (args, ctx) =>
      writeWithReadback(ctx, {
        mutation: { ...targetParams(args), deleted: true },
        method: "clip.delete",
        params: targetParams(args),
        read: () => readSlot(ctx, args.trackIndex, args.slotIndex),
        verify: (rb) => rb.hasContent === false,
      }),
  }),
  defineTool({
    name: "bitwig_clip_launch",
    title: "Launch clip",
    description: "Launches one clip via ClipLauncherSlotBank.launch(int). Bitwig launches quantized, so readback accepts playing or playback-queued.",
    kind: "write",
    destructive: false,
    inputSchema: target,
    capability: cap(["ClipLauncherSlotOrSceneBank.launch(int)", "ClipLauncherSlot.isPlaying()", "ClipLauncherSlot.isPlaybackQueued()"], { write: true, readback: true, limitations: ["Needs an active audio engine for the project (Application.hasActiveEngine); not confirmed in the live test with an inactive engine (BITWIG_READBACK_FAILED)."] }),
    handler: (args, ctx) =>
      writeWithReadback(ctx, {
        mutation: { ...targetParams(args), launched: true },
        method: "clip.launch",
        params: targetParams(args),
        read: () => readSlot(ctx, args.trackIndex, args.slotIndex),
        verify: (rb) => rb.isPlaying === true || rb.isPlaybackQueued === true,
      }),
  }),
  defineTool({
    name: "bitwig_clip_stop",
    title: "Stop clips of a track",
    description: "Stops clip playback on one track via ClipLauncherSlotOrSceneBank.stop() of that track's slot bank; verifies no slot of the track is playing (or a stop is queued).",
    kind: "write",
    destructive: false,
    inputSchema: { trackIndex, channelId: channelIdGuard },
    capability: cap(["ClipLauncherSlotOrSceneBank.stop()", "ClipLauncherSlot.isPlaying()", "ClipLauncherSlot.isStopQueued()"], { write: true, readback: true }),
    handler: (args, ctx) =>
      writeWithReadback(ctx, {
        mutation: { trackIndex: args.trackIndex, stopped: true },
        method: "track.stopClips",
        params: args.channelId === undefined ? { trackIndex: args.trackIndex } : { trackIndex: args.trackIndex, channelId: args.channelId },
        read: () => bridgeCall(ctx, "clipslot.list", { trackIndex: args.trackIndex }),
        verify: (rb) => {
          const slots = Array.isArray(rb.slots) ? (rb.slots as Record<string, unknown>[]) : [];
          return slots.every((s) => s.isPlaying !== true || s.isStopQueued === true);
        },
      }),
  }),
];
