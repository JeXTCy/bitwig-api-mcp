#!/usr/bin/env node
// Checks a RUNNING server through its real HTTP MCP endpoint (no internal imports).
// Usage: node scripts/mcp-http-check.mjs [--url http://127.0.0.1:61169/mcp] [--write]
//   --write  additionally runs a reversible write (metronome toggle and restore) if Bitwig is connected
//            and the active project matches the server's write pattern.
// Env: BITWIG_MCP_AUTH_TOKEN is sent as bearer token when set (never printed).
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const args = process.argv.slice(2);
const url = new URL(args.includes("--url") ? args[args.indexOf("--url") + 1] : "http://127.0.0.1:61169/mcp");
const base = `${url.protocol}//${url.host}`;
const runWrite = args.includes("--write");
const headers = process.env.BITWIG_MCP_AUTH_TOKEN ? { authorization: `Bearer ${process.env.BITWIG_MCP_AUTH_TOKEN}` } : {};
const results = [];
const record = (name, pass, detail) => {
  results.push({ name, pass, detail });
  console.log(`${pass ? "PASS" : "FAIL"} ${name}${detail ? ` – ${detail}` : ""}`);
};
const MCP = { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers };
const INIT = { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "http-check", version: "1" } } };

const health = await fetch(`${base}/health`, { headers }).then((r) => r.json()).catch((e) => ({ error: e.message }));
record("1 HTTP reachable (/health)", health.ok === true, `bridge=${health.bridge} bitwigConnected=${health.bitwigConnected} tools=${health.toolCount}`);

const raw = await fetch(url, { method: "POST", headers: MCP, body: JSON.stringify(INIT) });
const contentType = raw.headers.get("content-type") ?? "";
await raw.text();
record("14/15 initialize response framing", raw.status === 200 && /text\/event-stream|application\/json/.test(contentType), contentType);

const client = new Client({ name: "http-check", version: "1" });
await client.connect(new StreamableHTTPClientTransport(url, { requestInit: { headers } }));
record("2-3 initialize + notifications/initialized", true, `server=${client.getServerVersion()?.name}`);

const listed = await client.listTools();
record("4 tools/list", listed.tools.length === health.toolCount && listed.tools.every((t) => t.inputSchema?.type === "object"), `${listed.tools.length} tools, all with object input schema`);

const callTool = async (name, a = {}) => {
  const res = await client.callTool({ name, arguments: a });
  return { isError: res.isError === true, body: res.structuredContent };
};

const status = await callTool("bitwig_status");
record("5 bitwig_status", !status.isError && status.body.server && status.body.bridge && status.body.bitwig, `bridge=${status.body.bridge?.state} bitwig.connected=${status.body.bitwig?.connected} api=${status.body.bitwig?.apiVersion} host=${status.body.bitwig?.hostVersion}`);
const connected = status.body.bitwig?.connected === true;

const caps = await callTool("bitwig_capabilities");
record("6 bitwig_capabilities", !caps.isError && caps.body.toolCount === listed.tools.length);

const read = await callTool("bitwig_transport_get");
if (connected) record("7 read call (transport)", !read.isError, JSON.stringify(read.body.transport ?? read.body.error));
else record("7/10 read without Bitwig -> BITWIG_NOT_CONNECTED", read.isError && read.body.error?.code === "BITWIG_NOT_CONNECTED", read.body.error?.code);

const invalid = await client.callTool({ name: "bitwig_tempo_set", arguments: { bpm: 5000 } });
record("12 invalid arguments rejected", invalid.isError === true);

const badSession = await fetch(url, { method: "POST", headers: { ...MCP, "mcp-session-id": "invalid-session" }, body: JSON.stringify({ jsonrpc: "2.0", id: 9, method: "tools/list" }) });
record("13 invalid session -> 404", badSession.status === 404, String(badSession.status));

if (runWrite) {
  if (!connected) {
    record("8-9 write + readback", false, "skipped: Bitwig not connected");
  } else {
    const before = await callTool("bitwig_metronome_get");
    const original = before.body.metronomeEnabled;
    const toggled = await callTool("bitwig_metronome_set", { enabled: !original });
    record("8-9 write + independent readback", !toggled.isError && toggled.body.readbackVerified === true, JSON.stringify(toggled.body.readback ?? toggled.body.error));
    if (!toggled.isError) {
      const restored = await callTool("bitwig_metronome_set", { enabled: original });
      record("restore original metronome state", !restored.isError && restored.body.readbackVerified === true);
    }
  }
}

await client.close();
const failed = results.filter((r) => !r.pass);
console.log(`\n${results.length - failed.length}/${results.length} checks passed${connected ? "" : " (Bitwig not connected: live read/write not verified)"}`);
process.exit(failed.length === 0 ? 0 : 1);
