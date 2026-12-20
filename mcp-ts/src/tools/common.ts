import { z } from "zod";
import { BitwigError } from "../errors/errors.js";
import type { ToolContext } from "./types.js";

export const MAIN_TRACK_BANK_SIZE = 64;
export const SCENE_BANK_SIZE = 32;

export const trackIndex = z.number().int().min(0).max(MAIN_TRACK_BANK_SIZE - 1).describe("0-based index in the main track bank (track-<index>)");
export const sceneIndex = z.number().int().min(0).max(SCENE_BANK_SIZE - 1).describe("0-based scene / clip-slot index");
export const channelIdGuard = z.string().min(1).optional().describe("Optional Channel.channelId() from a previous read; the call fails with BITWIG_INVALID_ID if the track at the index changed");
export const confirmTrue = z.literal(true).describe("Must be true: confirms this project-changing action");
export const unitInterval = z.number().min(0).max(1);

/** Calls one bridge method with the tool's timeout and cancellation signal. */
export function bridgeCall(ctx: ToolContext, method: string, params: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
  return ctx.adapter.call(method, params, ctx.signal === undefined ? { timeoutMs: ctx.timeoutMs } : { timeoutMs: ctx.timeoutMs, signal: ctx.signal });
}

/** Write tools only act on projects whose name matches BITWIG_MCP_WRITE_PROJECT_PATTERN. */
export async function assertWritableProject(ctx: ToolContext): Promise<string> {
  const project = await bridgeCall(ctx, "project.get");
  const name = typeof project.projectName === "string" ? project.projectName : "";
  if (!ctx.writeProjectPattern.test(name)) {
    throw new BitwigError(
      "BITWIG_PERMISSION_DENIED",
      `Write refused: the active project does not match BITWIG_MCP_WRITE_PROJECT_PATTERN (${ctx.writeProjectPattern.source})`,
      { projectName: name },
    );
  }
  return name;
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

export type WriteOutcome = {
  ok: true;
  mutation: Record<string, unknown>;
  mutationResult: Record<string, unknown>;
  readback: Record<string, unknown>;
  readbackVerified: true;
  readbackAttempts: number;
};

/**
 * Runs a mutation, then polls an independent read method until `verify` accepts the value.
 * Bitwig applies changes asynchronously (observers update on later flushes), so one immediate read is not enough.
 * A readback that never matches throws BITWIG_READBACK_FAILED: the mutation is reported, but never as success.
 */
export async function writeWithReadback(
  ctx: ToolContext,
  args: {
    mutation: Record<string, unknown>;
    method: string;
    params: Record<string, unknown>;
    read: () => Promise<Record<string, unknown>>;
    verify: (readback: Record<string, unknown>) => boolean;
  },
): Promise<WriteOutcome> {
  await assertWritableProject(ctx);
  const mutationResult = await bridgeCall(ctx, args.method, args.params);
  const deadline = Date.now() + ctx.readbackTimeoutMs;
  let attempts = 0;
  let last: Record<string, unknown> = {};
  for (;;) {
    if (ctx.signal?.aborted) throw new BitwigError("BITWIG_TIMEOUT", "Readback cancelled", { mutation: args.mutation, mutationResult });
    attempts += 1;
    last = await args.read();
    if (args.verify(last)) {
      return { ok: true, mutation: args.mutation, mutationResult, readback: last, readbackVerified: true, readbackAttempts: attempts };
    }
    if (Date.now() >= deadline) break;
    await sleep(60);
  }
  throw new BitwigError("BITWIG_READBACK_FAILED", "Mutation was sent but the independent readback did not confirm the requested state", {
    mutation: args.mutation,
    mutationResult,
    readback: last,
    readbackVerified: false,
    readbackAttempts: attempts,
  });
}

export const approx = (a: unknown, b: number, tolerance: number): boolean => typeof a === "number" && Math.abs(a - b) <= tolerance;
