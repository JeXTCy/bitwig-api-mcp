import { randomUUID } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import { toBitwigError } from "../errors/errors.js";
import type { Logger } from "../logging/logger.js";
import type { ToolRegistry } from "../tools/registry.js";
import { matchesEventPattern } from "../tools/events.js";
import type { SessionEvents, ToolContext } from "../tools/types.js";
import type { BitwigAdapter } from "../types/adapter.js";

export interface McpServerDeps {
  adapter: BitwigAdapter;
  registry: ToolRegistry;
  logger: Logger;
  timeoutMs: number;
  readbackTimeoutMs: number;
  writeProjectPattern: RegExp;
  version: string;
}

/**
 * Shared output shape: every tool returns { ok, ... } on success and { ok:false, error } on failure.
 * Loose object: tool-specific fields are documented in each tool description and allowed here.
 */
const outputSchema = z.looseObject({
  ok: z.boolean().describe("true when the call (and, for writes, the independent readback) succeeded"),
  error: z.object({ code: z.string(), message: z.string(), details: z.record(z.string(), z.unknown()).optional() }).optional(),
});

function result(payload: Record<string, unknown>, isError: boolean): CallToolResult {
  return { content: [{ type: "text", text: JSON.stringify(payload) }], structuredContent: payload, isError };
}

/** One McpServer per MCP session (the SDK binds a server to one transport). */
export function createMcpServer(deps: McpServerDeps): McpServer {
  const server = new McpServer({ name: "bitwig-mcp-ts", version: deps.version }, { capabilities: { tools: {}, logging: {} } });
  const summary = deps.registry.summary();
  const session = createSessionEvents(server, deps);
  for (const tool of deps.registry.tools) {
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: `${tool.description} [kind=${tool.kind}${tool.destructive ? ", destructive" : ""}; timeout ${deps.timeoutMs} ms]`,
        inputSchema: tool.inputSchema,
        outputSchema,
        annotations: {
          title: tool.title,
          readOnlyHint: tool.kind !== "write",
          destructiveHint: tool.destructive,
          idempotentHint: tool.kind !== "write",
          openWorldHint: false,
        },
      },
      async (args: Record<string, unknown>, extra: { signal: AbortSignal }): Promise<CallToolResult> => {
        const requestId = randomUUID();
        const started = Date.now();
        const controller = new AbortController();
        const budget = tool.kind === "write" ? deps.timeoutMs * 3 + deps.readbackTimeoutMs : deps.timeoutMs * 2;
        const timer = setTimeout(() => controller.abort(), budget);
        const onAbort = (): void => controller.abort();
        extra.signal.addEventListener("abort", onAbort, { once: true });
        const ctx: ToolContext = {
          adapter: deps.adapter,
          logger: deps.logger,
          timeoutMs: deps.timeoutMs,
          readbackTimeoutMs: deps.readbackTimeoutMs,
          writeProjectPattern: deps.writeProjectPattern,
          signal: controller.signal,
          requestId,
          registry: summary,
          session,
        };
        try {
          const payload = await tool.handler(args as never, ctx);
          deps.logger.info("tool call", { requestId, tool: tool.name, durationMs: Date.now() - started, status: "ok" });
          return result(payload, false);
        } catch (error) {
          const bitwigError = toBitwigError(error);
          const code = controller.signal.aborted && bitwigError.code === "BITWIG_INTERNAL_ERROR" ? "BITWIG_TIMEOUT" : bitwigError.code;
          deps.logger.warn("tool call failed", { requestId, tool: tool.name, durationMs: Date.now() - started, status: "error", errorCode: code });
          const body: Record<string, unknown> = { code, message: bitwigError.message };
          if (bitwigError.details) body.details = bitwigError.details;
          return result({ ok: false, error: body }, true);
        } finally {
          clearTimeout(timer);
          extra.signal.removeEventListener("abort", onAbort);
        }
      },
    );
  }
  return server;
}

/** Per-session event forwarding: adapter events matching the session's filter become MCP logging notifications. */
function createSessionEvents(server: McpServer, deps: McpServerDeps): SessionEvents {
  let patterns: string[] = [];
  let remove: (() => void) | undefined;
  const stop = (): void => {
    remove?.();
    remove = undefined;
    patterns = [];
  };
  server.server.onclose = stop;
  return {
    subscribe(next: string[]): string[] {
      patterns = [...new Set(next)];
      if (!remove) {
        remove = deps.adapter.onEvent((event) => {
          if (!patterns.some((p) => matchesEventPattern(event.event, p))) return;
          server.server
            .sendLoggingMessage({ level: "info", logger: "bitwig.events", data: event })
            .catch((error: unknown) => deps.logger.debug("event notification not delivered", { error: (error as Error).message }));
        });
      }
      return patterns;
    },
    unsubscribe: stop,
    subscribed: () => [...patterns],
  };
}
