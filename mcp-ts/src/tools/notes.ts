import { z } from "zod";
import { BitwigError } from "../errors/errors.js";
import { approx, bridgeCall, confirmTrue, sceneIndex, trackIndex, writeWithReadback } from "./common.js";
import { defineTool, type CapabilityInfo, type ToolContext, type ToolDefinition } from "./types.js";

export const GRID_STEPS = 64;
export const GRID_KEYS = 128;
/** The note-step observer reports asynchronously; after a selection or grid change, wait until two reads agree. */
const SETTLE_FIRST_MS = 250;
const SETTLE_POLL_MS = 150;
const SETTLE_MAX_MS = 3000;

export const step = z.number().int().min(0).max(GRID_STEPS - 1).describe(`0-based step in the note grid (first ${GRID_STEPS} steps of the clip; step length = stepBeats)`);
export const key = z.number().int().min(0).max(GRID_KEYS - 1).describe("MIDI key 0-127 (60 = C3 in Bitwig)");
export const channel = z.number().int().min(0).max(15).default(0).describe("MIDI channel 0-15");
const target = { trackIndex, slotIndex: sceneIndex };
const optionalTarget = { trackIndex: trackIndex.optional(), slotIndex: sceneIndex.optional() };

const cap = (methods: string[], extra: Partial<CapabilityInfo> = {}): CapabilityInfo => ({
  area: "notes",
  status: "supported",
  bitwigTypes: ["Clip", "NoteStep", "ClipLauncherSlot"],
  bitwigMethods: ["ControllerHost.createLauncherCursorClip(int,int)", ...methods],
  apiVersion: 25,
  read: true,
  write: false,
  events: false,
  readback: false,
  limitations: [
    `The cursor clip shows a grid of ${GRID_STEPS} steps x ${GRID_KEYS} keys from the clip start; notes starting later are not visible.`,
    "Selecting a clip changes Bitwig's visible selection, so it is treated as a write (project-name allowlist applies).",
  ],
  ...extra,
});

export type ClipKind = "launcher" | "arranger";
export type Note = { channel: number; step: number; key: number; velocity: number; durationBeats: number; muted: boolean };
export type ClipState = Record<string, unknown> & { exists?: boolean; trackIndex?: number; slotIndex?: number; notes?: Note[] };

export const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
export const readNotes = async (ctx: ToolContext, clip: ClipKind = "launcher"): Promise<ClipState> => (await bridgeCall(ctx, "clip.notes", { clip })) as ClipState;
export const findNote = (state: ClipState, ch: number, x: number, y: number): Note | undefined =>
  (state.notes ?? []).find((n) => n.channel === ch && n.step === x && n.key === y);

/** Waits until the reported notes stop changing (the observer catches up asynchronously); returns the settled list. */
export async function settleNotes(ctx: ToolContext, clip: ClipKind = "launcher"): Promise<{ state: ClipState; settled: boolean }> {
  await sleep(SETTLE_FIRST_MS);
  let previous = JSON.stringify((await readNotes(ctx, clip)).notes);
  const deadline = Date.now() + SETTLE_MAX_MS;
  while (Date.now() < deadline) {
    await sleep(SETTLE_POLL_MS);
    const state = await readNotes(ctx, clip);
    const current = JSON.stringify(state.notes);
    if (current === previous) return { state, settled: true };
    previous = current;
  }
  return { state: await readNotes(ctx, clip), settled: false };
}

/** Makes the launcher cursor clip point at the given slot; a selection change is verified by readback. */
async function ensureClip(ctx: ToolContext, track: number, slot: number): Promise<void> {
  const current = (await bridgeCall(ctx, "clip.get")) as ClipState;
  if (current.exists === true && current.trackIndex === track && current.slotIndex === slot) return;
  await writeWithReadback(ctx, {
    mutation: { selectClip: { trackIndex: track, slotIndex: slot } },
    method: "clip.select",
    params: { trackIndex: track, slotIndex: slot },
    read: () => bridgeCall(ctx, "clip.get"),
    verify: (rb) => rb.exists === true && rb.trackIndex === track && rb.slotIndex === slot,
  });
  await settleNotes(ctx);
}

async function resolveClip(ctx: ToolContext, args: { trackIndex?: number | undefined; slotIndex?: number | undefined }): Promise<void> {
  if ((args.trackIndex === undefined) !== (args.slotIndex === undefined)) throw new BitwigError("BITWIG_INVALID_ARGUMENT", "Give both trackIndex and slotIndex, or neither for the currently selected clip");
  if (args.trackIndex !== undefined && args.slotIndex !== undefined) await ensureClip(ctx, args.trackIndex, args.slotIndex);
}

const SELECT_NOTE = "Selects the clip first if needed (changes Bitwig's selection; write allowlist applies).";

export const noteTools: ToolDefinition[] = [
  defineTool({
    name: "bitwig_clip_select",
    title: "Select a launcher clip",
    description: "Selects the clip in a clip-launcher slot (ClipLauncherSlot.select) so the cursor clip points at it; readback checks the cursor clip's track and slot.",
    kind: "write",
    destructive: false,
    inputSchema: target,
    capability: cap(["ClipLauncherSlot.select()", "Clip.getTrack()", "Clip.clipLauncherSlot()", "ClipLauncherSlotOrScene.sceneIndex()"], { write: true, readback: true }),
    handler: async (args, ctx) => {
      await ensureClip(ctx, args.trackIndex, args.slotIndex);
      return { ok: true, readback: await bridgeCall(ctx, "clip.get"), readbackVerified: true };
    },
  }),
  defineTool({
    name: "bitwig_clip_get",
    title: "Read a launcher clip",
    description: `Reads the cursor clip: track, slot, loop start/length/enabled, play start/stop, shuffle, accent, playing step, step size and note count. ${SELECT_NOTE}`,
    kind: "read",
    destructive: false,
    inputSchema: optionalTarget,
    capability: cap(["Clip.getLoopStart()", "Clip.getLoopLength()", "Clip.isLoopEnabled()", "Clip.getPlayStart()", "Clip.getPlayStop()", "Clip.getShuffle()", "Clip.getAccent()", "Clip.playingStep()"], {
      limitations: ["stepBeats is the extension's own grid setting (Clip.setStepSize has no getter)."],
    }),
    handler: async (args, ctx) => {
      await resolveClip(ctx, args);
      return { ok: true, clip: await bridgeCall(ctx, "clip.get") };
    },
  }),
  defineTool({
    name: "bitwig_clip_notes_list",
    title: "List notes of a launcher clip",
    description: `Lists the notes that start in the visible step grid of the cursor clip (channel, step, key, start in beats, velocity 0..1, duration, mute, gain, pan, chance). ${SELECT_NOTE}`,
    kind: "read",
    destructive: false,
    inputSchema: optionalTarget,
    capability: cap(["Clip.addNoteStepObserver(NoteStepChangedCallback)", "NoteStep.state()", "NoteStep.velocity()", "NoteStep.duration()"]),
    handler: async (args, ctx) => {
      await resolveClip(ctx, args);
      return { ok: true, ...(await readNotes(ctx)) };
    },
  }),
  defineTool({
    name: "bitwig_clip_note_set",
    title: "Write a note",
    description: "Writes one note (Clip.setStep; an existing note at that step and key is overwritten) into the given clip and verifies key, step, velocity and duration by readback.",
    kind: "write",
    destructive: false,
    inputSchema: { ...target, step, key, channel, velocity: z.number().int().min(1).max(127).default(100), durationBeats: z.number().min(1 / 256).max(4096).default(0.25) },
    capability: cap(["Clip.setStep(int,int,int,int,double)"], { write: true, readback: true }),
    handler: async (args, ctx) => {
      await ensureClip(ctx, args.trackIndex, args.slotIndex);
      return writeWithReadback(ctx, {
        mutation: { channel: args.channel, step: args.step, key: args.key, velocity: args.velocity, durationBeats: args.durationBeats },
        method: "clip.noteSet",
        params: { trackIndex: args.trackIndex, slotIndex: args.slotIndex, channel: args.channel, step: args.step, key: args.key, velocity: args.velocity, durationBeats: args.durationBeats },
        read: async () => ({ note: findNote(await readNotes(ctx), args.channel, args.step, args.key) ?? null }),
        verify: (rb) => {
          const n = rb.note as Note | null;
          return n !== null && approx(n.velocity, args.velocity / 127, 0.01) && approx(n.durationBeats, args.durationBeats, 1e-6);
        },
      });
    },
  }),
  defineTool({
    name: "bitwig_clip_note_update",
    title: "Change a note",
    description: "Changes velocity (0..1), duration and/or mute of an existing note via NoteStep setters, each verified by readback.",
    kind: "write",
    destructive: false,
    inputSchema: { ...target, step, key, channel, velocity: z.number().min(0).max(1).optional(), durationBeats: z.number().min(1 / 256).max(4096).optional(), muted: z.boolean().optional() },
    capability: cap(["Clip.getStep(int,int,int)", "NoteStep.setVelocity(double)", "NoteStep.setDuration(double)", "NoteStep.setIsMuted(boolean)"], { write: true, readback: true }),
    handler: async (args, ctx) => {
      if (args.velocity === undefined && args.durationBeats === undefined && args.muted === undefined) throw new BitwigError("BITWIG_INVALID_ARGUMENT", "Nothing to change: give velocity, durationBeats or muted");
      await ensureClip(ctx, args.trackIndex, args.slotIndex);
      const params: Record<string, unknown> = { trackIndex: args.trackIndex, slotIndex: args.slotIndex, channel: args.channel, step: args.step, key: args.key };
      if (args.velocity !== undefined) params.velocity = args.velocity;
      if (args.durationBeats !== undefined) params.durationBeats = args.durationBeats;
      if (args.muted !== undefined) params.muted = args.muted;
      return writeWithReadback(ctx, {
        mutation: params,
        method: "clip.noteUpdate",
        params,
        read: async () => ({ note: findNote(await readNotes(ctx), args.channel, args.step, args.key) ?? null }),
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
    name: "bitwig_clip_note_delete",
    title: "Delete a note",
    description: "Removes the note that starts at the given step and key (Clip.clearStep) and verifies that it is gone. Requires confirm: true.",
    kind: "write",
    destructive: true,
    inputSchema: { ...target, step, key, channel, confirm: confirmTrue },
    capability: cap(["Clip.clearStep(int,int,int)"], { write: true, readback: true }),
    handler: async (args, ctx) => {
      await ensureClip(ctx, args.trackIndex, args.slotIndex);
      if (!findNote(await readNotes(ctx), args.channel, args.step, args.key)) throw new BitwigError("BITWIG_INVALID_ID", "No note starts at this step and key");
      return writeWithReadback(ctx, {
        mutation: { channel: args.channel, step: args.step, key: args.key, deleted: true },
        method: "clip.noteClear",
        params: { trackIndex: args.trackIndex, slotIndex: args.slotIndex, channel: args.channel, step: args.step, key: args.key },
        read: async () => ({ stillPresent: findNote(await readNotes(ctx), args.channel, args.step, args.key) !== undefined }),
        verify: (rb) => rb.stillPresent === false,
      });
    },
  }),
  defineTool({
    name: "bitwig_clip_notes_clear",
    title: "Delete all notes of a clip",
    description: "Removes every note of the clip (Clip.clearSteps). Requires confirm: true and expectedNoteCount equal to the visible note count; readback checks that no note is left.",
    kind: "write",
    destructive: true,
    inputSchema: { ...target, expectedNoteCount: z.number().int().min(0), confirm: confirmTrue },
    capability: cap(["Clip.clearSteps()"], { write: true, readback: true, limitations: ["Clears the whole clip, including notes outside the visible grid; readback can only check the visible grid."] }),
    handler: async (args, ctx) => {
      await ensureClip(ctx, args.trackIndex, args.slotIndex);
      const before = await readNotes(ctx);
      const count = (before.notes ?? []).length;
      if (count !== args.expectedNoteCount) throw new BitwigError("BITWIG_INVALID_ARGUMENT", `expectedNoteCount is ${args.expectedNoteCount}, but the clip shows ${count} notes`);
      return writeWithReadback(ctx, {
        mutation: { cleared: count },
        method: "clip.notesClear",
        params: { trackIndex: args.trackIndex, slotIndex: args.slotIndex },
        read: async () => ({ noteCount: ((await readNotes(ctx)).notes ?? []).length }),
        verify: (rb) => rb.noteCount === 0,
      });
    },
  }),
  defineTool({
    name: "bitwig_clip_loop_set",
    title: "Set clip loop",
    description: "Sets loop start, loop length and/or loop on/off of a launcher clip, verified by readback.",
    kind: "write",
    destructive: false,
    inputSchema: { ...target, loopStartBeats: z.number().min(0).max(65536).optional(), loopLengthBeats: z.number().min(1 / 64).max(65536).optional(), loopEnabled: z.boolean().optional() },
    capability: cap(["Clip.getLoopStart()", "Clip.getLoopLength()", "Clip.isLoopEnabled()", "SettableBeatTimeValue.set(double)"], { write: true, readback: true }),
    handler: async (args, ctx) => {
      if (args.loopStartBeats === undefined && args.loopLengthBeats === undefined && args.loopEnabled === undefined) throw new BitwigError("BITWIG_INVALID_ARGUMENT", "Nothing to change");
      await ensureClip(ctx, args.trackIndex, args.slotIndex);
      const params: Record<string, unknown> = { trackIndex: args.trackIndex, slotIndex: args.slotIndex };
      if (args.loopStartBeats !== undefined) params.loopStartBeats = args.loopStartBeats;
      if (args.loopLengthBeats !== undefined) params.loopLengthBeats = args.loopLengthBeats;
      if (args.loopEnabled !== undefined) params.loopEnabled = args.loopEnabled;
      return writeWithReadback(ctx, {
        mutation: params,
        method: "clip.setLoop",
        params,
        read: () => bridgeCall(ctx, "clip.get"),
        verify: (rb) =>
          (args.loopStartBeats === undefined || approx(rb.loopStartBeats, args.loopStartBeats, 1e-6)) &&
          (args.loopLengthBeats === undefined || approx(rb.loopLengthBeats, args.loopLengthBeats, 1e-6)) &&
          (args.loopEnabled === undefined || rb.loopEnabled === args.loopEnabled),
      });
    },
  }),
  defineTool({
    name: "bitwig_clip_step_size_set",
    title: "Set note grid step size",
    description: "Sets the beat length of one note-grid step (Clip.setStepSize) for all note tools, e.g. 0.25 = 1/16 note. Only the extension's view grid changes, not the project; step numbers of existing notes change accordingly.",
    kind: "meta",
    destructive: false,
    inputSchema: { stepBeats: z.number().min(1 / 64).max(16), clip: z.enum(["launcher", "arranger"]).default("launcher").describe("Which cursor clip's grid to change") },
    capability: cap(["Clip.setStepSize(double)"], {
      limitations: ["Bitwig has no getter for the step size; the value reported afterwards is the extension's own setting, not an independent readback."],
    }),
    handler: async (args, ctx) => {
      await bridgeCall(ctx, "clip.setStepSize", { stepBeats: args.stepBeats, clip: args.clip });
      const { state, settled } = await settleNotes(ctx, args.clip);
      return { ok: true, stepBeats: args.stepBeats, notesSettled: settled, notes: state.notes ?? [], readbackVerified: false, note: "Step size has no Bitwig getter; not independently verified. Notes are re-read until they stop changing." };
    },
  }),
];
