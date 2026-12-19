import type { z } from "zod";
import type { Logger } from "../logging/logger.js";
import type { BitwigAdapter } from "../types/adapter.js";

export type ToolKind = "meta" | "read" | "write";
export type CapabilityStatus = "supported" | "unsupported" | "partial" | "unknown";

export interface CapabilityInfo {
  /** Functional area shown in the capability matrix. */
  area: string;
  status: CapabilityStatus;
  /** Bitwig control-surface API types used (checked against bitwig.jar / local Javadoc). */
  bitwigTypes: string[];
  /** Exact API members used, `Type.method(signature)`. */
  bitwigMethods: string[];
  /** Lowest API version the extension declares for these members. */
  apiVersion: number;
  read: boolean;
  write: boolean;
  events: boolean;
  readback: boolean;
  limitations: string[];
}

export interface ToolContext {
  adapter: BitwigAdapter;
  logger: Logger;
  timeoutMs: number;
  readbackTimeoutMs: number;
  writeProjectPattern: RegExp;
  signal: AbortSignal | undefined;
  requestId: string;
  registry: RegistrySummary;
  /** Event subscription of the MCP session this call belongs to (absent outside an MCP session). */
  session?: SessionEvents;
}

export interface SessionEvents {
  /** Replaces the session's event filter (event names, "prefix.*" or "*"); matching events are sent as notifications/message. */
  subscribe(patterns: string[]): string[];
  unsubscribe(): void;
  subscribed(): string[];
}

export interface RegistrySummary {
  toolCount: number;
  toolNames: string[];
  capabilityMatrix: () => CapabilityRow[];
}

export interface CapabilityRow {
  name: string;
  kind: "tool" | "not_implemented";
  status: CapabilityStatus;
  area: string;
  bitwigTypes: string[];
  bitwigMethods: string[];
  apiVersion: number | null;
  read: boolean;
  write: boolean;
  events: boolean;
  readback: boolean;
  limitations: string[];
  reason: string | null;
}

export interface ToolDefinition<Shape extends z.ZodRawShape = z.ZodRawShape> {
  name: string;
  title: string;
  description: string;
  kind: ToolKind;
  destructive: boolean;
  inputSchema: Shape;
  capability: CapabilityInfo;
  handler: (args: z.infer<z.ZodObject<Shape>>, ctx: ToolContext) => Promise<Record<string, unknown>>;
}

/** Catalog entries that were evaluated but are intentionally not exposed as tools. */
export interface NotImplementedEntry {
  name: string;
  area: string;
  status: Exclude<CapabilityStatus, "supported">;
  reason: string;
  bitwigTypes?: string[];
  bitwigMethods?: string[];
}

/** Helper that keeps the generic Shape while erasing it for the registry array. */
export function defineTool<Shape extends z.ZodRawShape>(definition: ToolDefinition<Shape>): ToolDefinition {
  return definition as unknown as ToolDefinition;
}
