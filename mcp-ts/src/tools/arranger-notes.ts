import { z } from "zod";
import { BitwigError } from "../errors/errors.js";
import { approx, bridgeCall, confirmTrue, trackIndex, writeWithReadback } from "./common.js";
import { channel, findNote, GRID_KEYS, GRID_STEPS, key, readNotes, step, type ClipState, type Note } from "./notes.js";
import { defineTool, type CapabilityInfo, type ToolContext, type ToolDefinition } from "./types.js";

const ARRANGER = { clip: "arranger" } as const;

const cap = (methods: string[], extra: Partial<CapabilityInfo> = {}): CapabilityInfo => ({
  area: "notes",
  status: "supported",
  bitwigTypes: ["Clip", "NoteStep"],
  bitwigMethods: ["ControllerHost.createArrangerCursorClip(int,int)", ...methods],
  apiVersion: 25,
  read: true,
  write: false,
  events: false,
  readback: false,
  limitations: [
    "Works on the arranger clip that is selected in Bitwig. The API can neither select nor create arranger clips, so the user selects the clip first.",
    `The cursor clip shows a grid of ${GRID_STEPS} steps x ${GRID_KEYS} keys from the clip start; notes starting later are not visible.`,
    "Writes name the track the selected clip must be on (trackIndex); the call is refused if the selection changed.",
  ],
  ...extra,
});

const arrangerNotes = (ctx: ToolContext): Promise<ClipState> => readNotes(ctx, "arranger");

/** Refuses unless an arranger clip is selected and sits on the expected track. */
async function requireSelected(ctx: ToolContext, track: number): Promise<void> {
  const state = (await bridgeCall(ctx, "clip.get", ARRANGER)) as ClipState;
  if (state.exists !== true) throw new BitwigError("BITWIG_INVALID_ID", "No arranger clip is selected in Bitwig; select one in the arranger first");
  if (state.trackIndex !== track) throw new BitwigError("BITWIG_INVALID_ID", `The selected arranger clip is on track ${String(state.trackIndex)}, not ${track}`);
}

const writeParams = (track: number, extra: Record<string, unknown>): Record<string, unknown> => ({ ...ARRANGER, trackIndex: track, ...extra });

export const arrangerNoteTools: ToolDefinition[] = [
  defineTool({
    name: "bitwig_arranger_clip_get",
    title: "Read the selected arranger clip",
    description: "Reads the arranger clip selected in Bitwig: track, loop, play start/stop, shuffle, accent, step size and note count (exists=false when none is selected).",
    kind: "read",
    destructive: false,
    inputSchema: {},
    capability: cap(["Clip.getTrack()", "Clip.getLoopStart()", "Clip.getLoopLength()", "Clip.isLoopEnabled()", "Clip.getPlayStart()", "Clip.getPlayStop()"]),
    handler: async (_args, ctx) => ({ ok: true, clip: await bridgeCall(ctx, "clip.get", ARRANGER) }),
  }),
  defineTool({
    name: "bitwig_arranger_clip_notes_list",
    title: "List notes of the selected arranger clip",
    description: "Lists the notes that start in the visible step grid of the selected arranger clip (channel, step, key, start in beats, velocity 0..1, duration, mute, gain, pan, chance).",
    kind: "read",
    destructive: false,
    inputSchema: {},
    capability: cap(["Clip.addNoteStepObserver(NoteStepChangedCallback)", "NoteStep.state()"]),
    handler: async (_args, ctx) => ({ ok: true, ...(await arrangerNotes(ctx)) }),
  }),
  defineTool({
    name: "bitwig_arranger_clip_note_set",
    title: "Write a note into the selected arranger clip",
    description: "Writes one note (Clip.setStep; overwrites a note at the same step and key) into the selected arranger clip and verifies velocity and duration by readback.",
    kind: "write",
    destructive: false,
    inputSchema: { trackIndex, step, key, channel, velocity: z.number().int().min(1).max(127).default(100), durationBeats: z.number().min(1 / 256).max(4096).default(0.25) },
    capability: cap(["Clip.setStep(int,int,int,int,double)"], { write: true, readback: true }),
    handler: async (args, ctx) => {
      await requireSelected(ctx, args.trackIndex);
      return writeWithReadback(ctx, {
        mutation: { clip: "arranger", channel: args.channel, step: args.step, key: args.key, velocity: args.velocity, durationBeats: args.durationBeats },
        method: "clip.noteSet",
        params: writeParams(args.trackIndex, { channel: args.channel, step: args.step, key: args.key, velocity: args.velocity, durationBeats: args.durationBeats }),
        read: async () => ({ note: findNote(await arrangerNotes(ctx), args.channel, args.step, args.key) ?? null }),
        verify: (rb) => {
          const n = rb.note as Note | null;
          return n !== null && approx(n.velocity, args.velocity / 127, 0.01) && approx(n.durationBeats, args.durationBeats, 1e-6);
        },
      });
    },
  }),
  defineTool({
    name: "bitwig_arranger_clip_note_update",
    title: "Change a note in the selected arranger clip",
    description: "Changes velocity (0..1), duration and/or mute of an existing note in the selected arranger clip, verified by readback.",
    kind: "write",
    destructive: false,
    inputSchema: { trackIndex, step, key, channel, velocity: z.number().min(0).max(1).optional(), durationBeats: z.number().min(1 / 256).max(4096).optional(), muted: z.boolean().optional() },
    capability: cap(["Clip.getStep(int,int,int)", "NoteStep.setVelocity(double)", "NoteStep.setDuration(double)", "NoteStep.setIsMuted(boolean)"], { write: true, readback: true }),
    handler: async (args, ctx) => {
      if (args.velocity === undefined && args.durationBeats === undefined && args.muted === undefined) throw new BitwigError("BITWIG_INVALID_ARGUMENT", "Nothing to change: give velocity, durationBeats or muted");
      await requireSelected(ctx, args.trackIndex);
      const extra: Record<string, unknown> = { channel: args.channel, step: args.step, key: args.key };
      if (args.velocity !== undefined) extra.velocity = args.velocity;
      if (args.durationBeats !== undefined) extra.durationBeats = args.durationBeats;
      if (args.muted !== undefined) extra.muted = args.muted;
      return writeWithReadback(ctx, {
        mutation: { clip: "arranger", ...extra },
        method: "clip.noteUpdate",
        params: writeParams(args.trackIndex, extra),
        read: async () => ({ note: findNote(await arrangerNotes(ctx), args.channel, args.step, args.key) ?? null }),
        verify: (rb) => {
          const n = rb.note as Note | null;
          if (n === null) return false;
          return (args.velocity === undefined || approx(n.velocity, args.velocity, 0.01)) &&
            (args.durationBeats === undefined || approx(n.durationBeats, args.durationBeats, 1e-6)) &&
            (args.muted === undefined || n.muted === args.muted);
        },
      });
    },
  }),
  defineTool({
    name: "bitwig_arranger_clip_note_delete",
    title: "Delete a note in the selected arranger clip",
    description: "Removes the note that starts at the given step and key of the selected arranger clip and verifies that it is gone. Requires confirm: true.",
    kind: "write",
    destructive: true,
    inputSchema: { trackIndex, step, key, channel, confirm: confirmTrue },
    capability: cap(["Clip.clearStep(int,int,int)"], { write: true, readback: true }),
    handler: async (args, ctx) => {
      await requireSelected(ctx, args.trackIndex);
      if (!findNote(await arrangerNotes(ctx), args.channel, args.step, args.key)) throw new BitwigError("BITWIG_INVALID_ID", "No note starts at this step and key");
      return writeWithReadback(ctx, {
        mutation: { clip: "arranger", channel: args.channel, step: args.step, key: args.key, deleted: true },
        method: "clip.noteClear",
        params: writeParams(args.trackIndex, { channel: args.channel, step: args.step, key: args.key }),
        read: async () => ({ stillPresent: findNote(await arrangerNotes(ctx), args.channel, args.step, args.key) !== undefined }),
        verify: (rb) => rb.stillPresent === false,
      });
    },
  }),
  defineTool({
    name: "bitwig_arranger_clip_notes_clear",
    title: "Delete all notes of the selected arranger clip",
    description: "Removes every note of the selected arranger clip (Clip.clearSteps). Requires confirm: true and expectedNoteCount equal to the visible note count; readback checks that no note is left.",
    kind: "write",
    destructive: true,
    inputSchema: { trackIndex, expectedNoteCount: z.number().int().min(0), confirm: confirmTrue },
    capability: cap(["Clip.clearSteps()"], { write: true, readback: true }),
    handler: async (args, ctx) => {
      await requireSelected(ctx, args.trackIndex);
      const count = ((await arrangerNotes(ctx)).notes ?? []).length;
      if (count !== args.expectedNoteCount) throw new BitwigError("BITWIG_INVALID_ARGUMENT", `expectedNoteCount is ${args.expectedNoteCount}, but the clip shows ${count} notes`);
      return writeWithReadback(ctx, {
        mutation: { clip: "arranger", cleared: count },
        method: "clip.notesClear",
        params: writeParams(args.trackIndex, {}),
        read: async () => ({ noteCount: ((await arrangerNotes(ctx)).notes ?? []).length }),
        verify: (rb) => rb.noteCount === 0,
      });
    },
  }),
  defineTool({
    name: "bitwig_arranger_clip_loop_set",
    title: "Set loop of the selected arranger clip",
    description: "Sets loop start, loop length and/or loop on/off of the selected arranger clip, verified by readback.",
    kind: "write",
    destructive: false,
    inputSchema: { trackIndex, loopStartBeats: z.number().min(0).max(65536).optional(), loopLengthBeats: z.number().min(1 / 64).max(65536).optional(), loopEnabled: z.boolean().optional() },
    capability: cap(["Clip.getLoopStart()", "Clip.getLoopLength()", "Clip.isLoopEnabled()"], { write: true, readback: true }),
    handler: async (args, ctx) => {
      if (args.loopStartBeats === undefined && args.loopLengthBeats === undefined && args.loopEnabled === undefined) throw new BitwigError("BITWIG_INVALID_ARGUMENT", "Nothing to change");
      await requireSelected(ctx, args.trackIndex);
      const extra: Record<string, unknown> = {};
      if (args.loopStartBeats !== undefined) extra.loopStartBeats = args.loopStartBeats;
      if (args.loopLengthBeats !== undefined) extra.loopLengthBeats = args.loopLengthBeats;
      if (args.loopEnabled !== undefined) extra.loopEnabled = args.loopEnabled;
      return writeWithReadback(ctx, {
        mutation: { clip: "arranger", ...extra },
        method: "clip.setLoop",
        params: writeParams(args.trackIndex, extra),
        read: () => bridgeCall(ctx, "clip.get", ARRANGER),
        verify: (rb) =>
          (args.loopStartBeats === undefined || approx(rb.loopStartBeats, args.loopStartBeats, 1e-6)) &&
          (args.loopLengthBeats === undefined || approx(rb.loopLengthBeats, args.loopLengthBeats, 1e-6)) &&
          (args.loopEnabled === undefined || rb.loopEnabled === args.loopEnabled),
      });
    },
  }),
];
