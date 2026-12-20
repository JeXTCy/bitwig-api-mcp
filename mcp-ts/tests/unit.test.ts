import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { decodeLine, encodeRequest, LineSplitter, PROTOCOL_VERSION } from "../src/protocol/bridge-protocol.js";
import { BitwigError, ERROR_CODES, toBitwigError } from "../src/errors/errors.js";
import { Logger } from "../src/logging/logger.js";
import { NOT_IMPLEMENTED, ToolRegistry } from "../src/tools/registry.js";
import { loadConfig } from "../src/server/config.js";

test("protocol: request encodes as one NDJSON line with version, id, method, params, timestamp", () => {
  const line = encodeRequest({ protocolVersion: PROTOCOL_VERSION, requestId: "abc-123", method: "transport.get", params: {}, timestamp: 1, deadline: 2 });
  assert.ok(line.endsWith("\n"));
  assert.equal(line.indexOf("\n"), line.length - 1);
  assert.deepEqual(JSON.parse(line), { protocolVersion: 1, requestId: "abc-123", method: "transport.get", params: {}, timestamp: 1, deadline: 2 });
});

test("protocol: decodes result, error and event messages", () => {
  const ok = decodeLine('{"protocolVersion":1,"requestId":"abc-123","result":{"tempo":150}}');
  assert.equal(ok.kind, "response");
  const err = decodeLine('{"protocolVersion":1,"requestId":"abc-123","error":{"code":"BITWIG_NOT_CONNECTED","message":"Bitwig host is not connected"}}');
  assert.equal(err.kind === "response" && err.message.error?.code, "BITWIG_NOT_CONNECTED");
  const unknownCode = decodeLine('{"protocolVersion":1,"requestId":"x","error":{"code":"SOMETHING","message":"m"}}');
  assert.equal(unknownCode.kind === "response" && unknownCode.message.error?.code, "BITWIG_BRIDGE_ERROR");
  const event = decodeLine('{"protocolVersion":1,"event":"transport.tempo","eventId":"e1","timestamp":5,"data":{"tempoBpm":128}}');
  assert.equal(event.kind, "event");
});

test("protocol: rejects wrong version, missing ids and MCP/HTTP framing", () => {
  assert.throws(() => decodeLine('{"protocolVersion":2,"requestId":"a","result":{}}'));
  assert.throws(() => decodeLine('{"protocolVersion":1,"result":{}}'));
  assert.throws(() => decodeLine('{"protocolVersion":1,"requestId":"a"}'));
  assert.throws(() => decodeLine("Content-Length: 12"));
  assert.throws(() => decodeLine('{"jsonrpc":"2.0","id":1,"result":{}}'));
});

test("protocol: splitter handles chunked lines", () => {
  const splitter = new LineSplitter();
  assert.deepEqual(splitter.push('{"a":'), []);
  assert.deepEqual(splitter.push('1}\n{"b":2}\n{"c"'), ['{"a":1}', '{"b":2}']);
  assert.deepEqual(splitter.push(":3}\n"), ['{"c":3}']);
});

test("errors: required codes exist and unknown errors map to BITWIG_INTERNAL_ERROR", () => {
  for (const code of ["BITWIG_NOT_CONNECTED", "BITWIG_NOT_READY", "BITWIG_UNSUPPORTED", "BITWIG_INVALID_ARGUMENT", "BITWIG_INVALID_ID", "BITWIG_TIMEOUT", "BITWIG_THREAD_ERROR", "BITWIG_BRIDGE_ERROR", "BITWIG_READBACK_FAILED", "BITWIG_MUTATION_REJECTED", "BITWIG_PERMISSION_DENIED", "BITWIG_INTERNAL_ERROR", "MCP_INVALID_REQUEST", "MCP_SESSION_ERROR"]) {
    assert.ok((ERROR_CODES as readonly string[]).includes(code), code);
  }
  assert.equal(toBitwigError(new Error("x")).code, "BITWIG_INTERNAL_ERROR");
  assert.equal(toBitwigError(new BitwigError("BITWIG_TIMEOUT", "t")).code, "BITWIG_TIMEOUT");
});

test("logger: redacts sensitive keys", () => {
  const lines: string[] = [];
  const logger = new Logger("debug", (line) => lines.push(line));
  logger.info("x", { tool: "t", authorization: "Bearer abc", nested: { apiKey: "k", ok: 1 } });
  const entry = JSON.parse(lines[0] ?? "{}") as Record<string, unknown>;
  assert.equal(entry.authorization, "[redacted]");
  assert.deepEqual(entry.nested, { apiKey: "[redacted]", ok: 1 });
  assert.ok(typeof entry.timestamp === "string" && entry.level === "info");
});

test("registry: unique names, complete schemas, matrix matches tools", () => {
  const registry = new ToolRegistry();
  const names = registry.tools.map((t) => t.name);
  assert.equal(new Set(names).size, names.length);
  assert.equal(registry.count, names.length);
  const schemas = registry.jsonSchemas();
  for (const tool of registry.tools) {
    const schema = schemas[tool.name] as { type?: string };
    assert.equal(schema.type, "object", tool.name);
    assert.ok(tool.description.length > 20, tool.name);
    assert.ok(tool.capability.area.length > 0, tool.name);
    if (tool.kind === "write") assert.equal(tool.capability.readback, true, `${tool.name} must declare readback`);
    if (tool.destructive) assert.ok("confirm" in tool.inputSchema, `${tool.name} must require confirm`);
  }
  const matrix = registry.capabilityMatrix();
  assert.equal(matrix.filter((r) => r.kind === "tool").length, registry.count);
  assert.equal(matrix.filter((r) => r.kind === "not_implemented").length, NOT_IMPLEMENTED.length);
  for (const entry of NOT_IMPLEMENTED) assert.ok(!names.includes(entry.name), `${entry.name} is listed as not implemented but registered`);
  assert.throws(() => new ToolRegistry([...registry.tools, registry.tools[0]!]));
});

test("config: defaults are local-only on port 61169", () => {
  const config = loadConfig({});
  assert.equal(config.host, "127.0.0.1");
  assert.equal(config.port, 61169);
  assert.equal(config.bridgePort, 41170);
  assert.equal(config.bridgePortRange, 10);
  assert.throws(() => loadConfig({ BITWIG_BRIDGE_PORT_RANGE: "0" }));
  assert.equal(config.authToken, undefined);
  assert.throws(() => loadConfig({ BITWIG_MCP_PORT: "70000" }));
});

test("production code never imports the test-only mock adapter", () => {
  const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? files(join(dir, n)) : [join(dir, n)]));
  const srcDir = new URL("../../src/", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
  for (const file of files(srcDir).filter((f) => f.endsWith(".ts"))) {
    const text = readFileSync(file, "utf8");
    assert.ok(!/mock-adapter|MockBitwigAdapter/.test(text), `${file} must not reference the mock adapter`);
  }
});
