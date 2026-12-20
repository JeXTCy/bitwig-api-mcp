/**
 * HTTP front end. Endpoints:
 *   POST/GET/DELETE /mcp  – MCP Streamable HTTP (official SDK transport, session per Mcp-Session-Id)
 *   GET /health, /status, /capabilities – local diagnostics, separate from MCP
 * The internal Bitwig bridge (NDJSON over TCP) is never exposed here.
 */
import { randomUUID, timingSafeEqual } from "node:crypto";
import http from "node:http";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { isInitializeRequest } from "@modelcontextprotocol/sdk/types.js";
import type { Logger } from "../logging/logger.js";
import type { ToolRegistry } from "../tools/registry.js";
import type { BitwigAdapter } from "../types/adapter.js";
import { createMcpServer, type McpServerDeps } from "./mcp-server.js";

export interface HttpServerConfig {
  host: string;
  port: number;
  authToken: string | undefined;
  jsonResponse: boolean;
  maxBodyBytes?: number;
}

interface Session {
  transport: StreamableHTTPServerTransport;
  close: () => Promise<void>;
}

const LOCAL_HOSTS = ["127.0.0.1", "localhost", "[::1]"];

function sendJson(res: http.ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void {
  if (res.headersSent) return;
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store", ...headers });
  res.end(JSON.stringify(body));
}

function jsonRpcError(res: http.ServerResponse, status: number, code: number, mcpCode: string, message: string): void {
  sendJson(res, status, { jsonrpc: "2.0", error: { code, message, data: { code: mcpCode } }, id: null });
}

function tokenMatches(expected: string, header: string | undefined): boolean {
  if (!header?.startsWith("Bearer ")) return false;
  const given = Buffer.from(header.slice(7));
  const want = Buffer.from(expected);
  return given.length === want.length && timingSafeEqual(given, want);
}

async function readBody(req: http.IncomingMessage, limit: number): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buffer = chunk as Buffer;
    size += buffer.length;
    if (size > limit) throw Object.assign(new Error("Request body too large"), { status: 413 });
    chunks.push(buffer);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  if (text.length === 0) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw Object.assign(new Error("Body is not valid JSON"), { status: 400 });
  }
}

export class BitwigHttpServer {
  private readonly sessions = new Map<string, Session>();
  private server: http.Server | null = null;

  constructor(
    private readonly config: HttpServerConfig,
    private readonly deps: McpServerDeps & { adapter: BitwigAdapter; registry: ToolRegistry; logger: Logger },
  ) {}

  get address(): { host: string; port: number } {
    const addr = this.server?.address();
    if (addr && typeof addr === "object") return { host: addr.address, port: addr.port };
    return { host: this.config.host, port: this.config.port };
  }

  get sessionCount(): number {
    return this.sessions.size;
  }

  async listen(): Promise<void> {
    this.server = http.createServer((req, res) => {
      void this.route(req, res).catch((error: unknown) => {
        this.deps.logger.error("http handler error", { status: "error", errorCode: "BITWIG_INTERNAL_ERROR", detail: (error as Error).message });
        jsonRpcError(res, 500, -32603, "BITWIG_INTERNAL_ERROR", "Internal server error");
      });
    });
    await new Promise<void>((resolve, reject) => {
      this.server?.once("error", reject);
      this.server?.listen(this.config.port, this.config.host, () => resolve());
    });
  }

  async close(): Promise<void> {
    for (const session of this.sessions.values()) await session.close();
    this.sessions.clear();
    await new Promise<void>((resolve) => (this.server ? this.server.close(() => resolve()) : resolve()));
    this.server?.closeAllConnections?.();
  }

  private statusBody(): Record<string, unknown> {
    const status = this.deps.adapter.status();
    return {
      server: { running: true, pid: process.pid, uptimeSeconds: Math.round(process.uptime()), sessions: this.sessions.size, auth: this.config.authToken ? "bearer" : "none", jsonResponse: this.config.jsonResponse },
      bridge: { state: status.state, connected: status.bridgeConnected, endpoint: status.bridgeEndpoint, adapter: status.adapter },
      bitwig: { connected: status.bitwigReady, ...status.host },
      toolCount: this.deps.registry.count,
      lastSuccessfulRequestAt: status.lastSuccessfulRequestAt,
      lastError: status.lastError,
      msSinceLastHeartbeat: status.msSinceLastHeartbeat,
      recentEvents: this.deps.adapter.events(undefined, 500).slice(-20),
    };
  }

  /** Host header must name this local server (DNS-rebinding protection); the actual bound port is used. */
  private hostAllowed(req: http.IncomingMessage): boolean {
    const host = req.headers.host?.toLowerCase();
    if (host === undefined) return false;
    const port = this.address.port;
    const names = LOCAL_HOSTS.includes(this.config.host) ? LOCAL_HOSTS : [...LOCAL_HOSTS, this.config.host.toLowerCase()];
    return names.some((name) => host === name || host === `${name}:${port}`);
  }

  /** Browsers send Origin; only local origins may talk to the server (DNS-rebinding / CORS protection). */
  private originAllowed(req: http.IncomingMessage): boolean {
    const origin = req.headers.origin;
    if (origin === undefined) return true;
    try {
      const url = new URL(origin);
      return LOCAL_HOSTS.includes(url.hostname === "::1" ? "[::1]" : url.hostname);
    } catch {
      return false;
    }
  }

  private async route(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (!this.hostAllowed(req) || !this.originAllowed(req)) {
      jsonRpcError(res, 403, -32000, "MCP_INVALID_REQUEST", "Host or Origin not allowed (server is local-only)");
      return;
    }
    if (this.config.authToken && !tokenMatches(this.config.authToken, req.headers.authorization)) {
      sendJson(res, 401, { error: { code: "BITWIG_PERMISSION_DENIED", message: "Missing or invalid bearer token" } }, { "www-authenticate": "Bearer" });
      return;
    }
    if (req.method === "GET" && url.pathname === "/health") {
      const status = this.deps.adapter.status();
      sendJson(res, 200, { ok: true, server: "running", bridge: status.state, bitwigConnected: status.bitwigReady, toolCount: this.deps.registry.count });
      return;
    }
    if (req.method === "GET" && url.pathname === "/status") {
      sendJson(res, 200, this.statusBody());
      return;
    }
    if (req.method === "GET" && url.pathname === "/capabilities") {
      sendJson(res, 200, { toolCount: this.deps.registry.count, tools: this.deps.registry.tools.map((t) => t.name), matrix: this.deps.registry.capabilityMatrix() });
      return;
    }
    if (url.pathname === "/mcp") {
      await this.handleMcp(req, res);
      return;
    }
    sendJson(res, 404, { error: { code: "MCP_INVALID_REQUEST", message: "Not found. MCP endpoint is /mcp" } });
  }

  private async handleMcp(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    const sessionHeader = req.headers["mcp-session-id"];
    const sessionId = Array.isArray(sessionHeader) ? sessionHeader[0] : sessionHeader;

    if (req.method === "POST") {
      let body: unknown;
      try {
        body = await readBody(req, this.config.maxBodyBytes ?? 4 * 1024 * 1024);
      } catch (error) {
        const status = (error as { status?: number }).status ?? 400;
        jsonRpcError(res, status, -32700, "MCP_INVALID_REQUEST", (error as Error).message);
        return;
      }
      if (sessionId !== undefined) {
        const session = this.sessions.get(sessionId);
        if (!session) {
          jsonRpcError(res, 404, -32001, "MCP_SESSION_ERROR", "Unknown or expired Mcp-Session-Id; send a new initialize request");
          return;
        }
        await session.transport.handleRequest(req, res, body);
        return;
      }
      if (!isInitializeRequest(body)) {
        jsonRpcError(res, 400, -32000, "MCP_SESSION_ERROR", "Missing Mcp-Session-Id header; the first request must be initialize");
        return;
      }
      const mcpServer = createMcpServer(this.deps);
      const transport: StreamableHTTPServerTransport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => randomUUID(),
        enableJsonResponse: this.config.jsonResponse,
        onsessioninitialized: (id) => {
          this.sessions.set(id, { transport, close: async () => { await transport.close(); await mcpServer.close(); } });
          this.deps.logger.info("mcp session opened", { sessionId: id });
        },
      });
      transport.onclose = () => {
        if (transport.sessionId) this.sessions.delete(transport.sessionId);
      };
      await mcpServer.connect(transport);
      await transport.handleRequest(req, res, body);
      return;
    }

    if (req.method === "GET" || req.method === "DELETE") {
      const session = sessionId === undefined ? undefined : this.sessions.get(sessionId);
      if (!session) {
        jsonRpcError(res, sessionId === undefined ? 400 : 404, -32001, "MCP_SESSION_ERROR", "Missing or unknown Mcp-Session-Id");
        return;
      }
      await session.transport.handleRequest(req, res);
      if (req.method === "DELETE" && sessionId !== undefined) this.sessions.delete(sessionId);
      return;
    }

    res.writeHead(405, { allow: "GET, POST, DELETE" });
    res.end();
  }
}
