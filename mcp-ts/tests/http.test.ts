/**
 * Integration tests against the real HTTP server and the real MCP SDK client (Streamable HTTP).
 * Bitwig is replaced by MockBitwigAdapter or by a LiveBitwigAdapter pointed at a closed port.
 */
import assert from "node:assert/strict";
import { unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { LoggingMessageNotificationSchema } from "@modelcontextprotocol/sdk/types.js";
import { LiveBitwigAdapter } from "../src/bridge/live-adapter.js";
import { silentLogger } from "../src/logging/logger.js";
import { BitwigHttpServer } from "../src/server/http-server.js";
import { ToolRegistry } from "../src/tools/registry.js";
import type { BitwigAdapter } from "../src/types/adapter.js";
import { MockBitwigAdapter } from "./mock-adapter.js";

interface Running {
  server: BitwigHttpServer;
  url: string;
  base: string;
}

const running: Running[] = [];
const clients: Client[] = [];

async function start(adapter: BitwigAdapter, opts: { jsonResponse?: boolean; authToken?: string; timeoutMs?: number } = {}): Promise<Running> {
  const registry = new ToolRegistry();
  const server = new BitwigHttpServer(
    { host: "127.0.0.1", port: 0, authToken: opts.authToken, jsonResponse: opts.jsonResponse ?? false },
    { adapter, registry, logger: silentLogger, timeoutMs: opts.timeoutMs ?? 1000, readbackTimeoutMs: 400, writeProjectPattern: /^MCP TEST/, version: "test" },
  );
  await server.listen();
  const base = `http://127.0.0.1:${server.address.port}`;
  const r = { server, url: `${base}/mcp`, base };
  running.push(r);
  return r;
}

async function connect(url: string, headers: Record<string, string> = {}): Promise<Client> {
  const client = new Client({ name: "http-test", version: "1" });
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers } }));
  // listTools makes the SDK client validate every structuredContent against the advertised outputSchema.
  await client.listTools();
  clients.push(client);
  return client;
}

type Structured = { ok: boolean; error?: { code: string; message: string; details?: Record<string, unknown> } } & Record<string, unknown>;
async function call(client: Client, name: string, args: Record<string, unknown> = {}): Promise<{ isError: boolean; body: Structured }> {
  const res = await client.callTool({ name, arguments: args });
  return { isError: res.isError === true, body: res.structuredContent as Structured };
}

const INIT = { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "raw", version: "1" } } };
const MCP_HEADERS = { "content-type": "application/json", accept: "application/json, text/event-stream" };

let mock: MockBitwigAdapter;
let main: Running;

before(async () => {
  mock = new MockBitwigAdapter();
  main = await start(mock);
});

after(async () => {
  for (const c of clients) await c.close().catch(() => undefined);
  for (const r of running) await r.server.close();
});

test("1 http reachable: GET /health, /status, /capabilities are local diagnostics", async () => {
  const health = (await (await fetch(`${main.base}/health`)).json()) as Record<string, unknown>;
  assert.equal(health.ok, true);
  assert.equal(health.toolCount, new ToolRegistry().count);
  const status = (await (await fetch(`${main.base}/status`)).json()) as Record<string, unknown>;
  assert.ok("bridge" in status && "bitwig" in status && "server" in status);
  assert.ok(!JSON.stringify(status).toLowerCase().includes("token\":\""));
  const caps = (await (await fetch(`${main.base}/capabilities`)).json()) as { toolCount: number; matrix: unknown[] };
  assert.ok(caps.matrix.length > caps.toolCount);
  assert.equal((await fetch(`${main.base}/nope`)).status, 404);
});

test("2-4 initialize, notifications/initialized and tools/list return the registry", async () => {
  const client = await connect(main.url);
  const listed = await client.listTools();
  const registry = new ToolRegistry();
  assert.equal(listed.tools.length, registry.count);
  assert.deepEqual(listed.tools.map((t) => t.name).sort(), registry.tools.map((t) => t.name).sort());
  for (const tool of listed.tools) {
    assert.equal(tool.inputSchema.type, "object", tool.name);
    assert.ok(tool.outputSchema, `${tool.name} has outputSchema`);
    assert.ok((tool.description ?? "").length > 0);
  }
});

test("5-6 bitwig_status separates server/bridge/bitwig; bitwig_capabilities lists areas", async () => {
  const client = await connect(main.url);
  const status = await call(client, "bitwig_status");
  assert.equal(status.isError, false);
  assert.ok(status.body.server && status.body.bridge && status.body.bitwig);
  assert.equal(status.body.toolCount, new ToolRegistry().count);
  const caps = await call(client, "bitwig_capabilities");
  assert.ok((caps.body.notImplemented as unknown[]).length > 0);
  const matrix = await call(client, "bitwig_capability_matrix", { area: "transport" });
  assert.ok((matrix.body.rows as { area: string }[]).every((r) => r.area === "transport"));
});

test("7 read call returns observed state", async () => {
  const client = await connect(main.url);
  const read = await call(client, "bitwig_transport_get");
  assert.equal(read.isError, false);
  assert.equal((read.body.transport as Record<string, unknown>).tempoBpm, 120);
});

test("8-9 validated write is confirmed by independent readback", async () => {
  const client = await connect(main.url);
  const write = await call(client, "bitwig_tempo_set", { bpm: 133.5 });
  assert.equal(write.isError, false, JSON.stringify(write.body));
  assert.equal(write.body.readbackVerified, true);
  assert.deepEqual(write.body.mutation, { bpm: 133.5 });
  assert.equal((write.body.readback as Record<string, unknown>).tempoBpm, 133.5);
  const methods = mock.calls.map((c) => c.method);
  const setIndex = methods.lastIndexOf("transport.setTempo");
  assert.ok(setIndex >= 0 && methods.slice(setIndex + 1).includes("transport.get"), "readback must be a separate read after the mutation");
  const rename = await call(client, "bitwig_track_name_set", { trackIndex: 0, channelId: "ch-a", name: "Bass", confirm: true });
  assert.equal(rename.isError, false, JSON.stringify(rename.body));
  assert.equal((rename.body.readback as Record<string, unknown>).name, "Bass");
  const verify = await call(client, "bitwig_readback_verify", { target: "track", trackIndex: 0, expected: { name: "Bass" } });
  assert.equal(verify.body.verified, true);
});

test("failed readback is reported as error, never as success", async () => {
  const ignoring = await start(new MockBitwigAdapter({ ignoreWrites: true }));
  const client = await connect(ignoring.url);
  const write = await call(client, "bitwig_track_mute", { trackIndex: 1, value: true });
  assert.equal(write.isError, true);
  assert.equal(write.body.ok, false);
  assert.equal(write.body.error?.code, "BITWIG_READBACK_FAILED");
  assert.equal(write.body.error?.details?.readbackVerified, false);
});

test("writes are refused outside the allowed project name pattern", async () => {
  const other = await start(new MockBitwigAdapter({ projectName: "New 1" }));
  const client = await connect(other.url);
  const write = await call(client, "bitwig_metronome_set", { enabled: true });
  assert.equal(write.body.error?.code, "BITWIG_PERMISSION_DENIED");
  const read = await call(client, "bitwig_metronome_get");
  assert.equal(read.isError, false);
});

test("destructive tools require confirm and valid ids", async () => {
  const client = await connect(main.url);
  const noConfirm = await client.callTool({ name: "bitwig_track_delete", arguments: { trackIndex: 0, channelId: "ch-a" } });
  assert.equal(noConfirm.isError, true);
  const wrongId = await call(client, "bitwig_track_mute", { trackIndex: 0, channelId: "other", value: true });
  assert.equal(wrongId.body.error?.code, "BITWIG_INVALID_ID");
  const missing = await call(client, "bitwig_track_get", { trackIndex: 9 });
  assert.equal(missing.body.error?.code, "BITWIG_INVALID_ID");
});

test("10 without Bitwig: live adapter reports BITWIG_NOT_CONNECTED, status stays available", async () => {
  const live = new LiveBitwigAdapter({ host: "127.0.0.1", port: 1, reconnectMinMs: 100, reconnectMaxMs: 200 }, silentLogger);
  live.start();
  const offline = await start(live);
  const client = await connect(offline.url);
  const status = await call(client, "bitwig_status");
  assert.equal(status.isError, false);
  assert.equal((status.body.bitwig as Record<string, unknown>).connected, false);
  assert.equal((status.body.bridge as Record<string, unknown>).adapter, "live");
  for (const [name, args] of [["bitwig_transport_get", {}], ["bitwig_tempo_set", { bpm: 100 }], ["bitwig_extension_status", {}]] as const) {
    const res = await call(client, name, args);
    assert.equal(res.isError, true, name);
    assert.equal(res.body.error?.code, "BITWIG_NOT_CONNECTED", name);
  }
  await live.stop();
});

test("11 timeout: a hanging host call returns BITWIG_TIMEOUT", async () => {
  const slow = await start(new MockBitwigAdapter({ hangMethods: ["transport.get"] }), { timeoutMs: 200 });
  const client = await connect(slow.url);
  const res = await call(client, "bitwig_transport_get");
  assert.equal(res.body.error?.code, "BITWIG_TIMEOUT");
});

test("12 invalid arguments are rejected before any bridge call", async () => {
  const client = await connect(main.url);
  const before = mock.calls.length;
  const res = await client.callTool({ name: "bitwig_tempo_set", arguments: { bpm: 1000 } });
  assert.equal(res.isError, true);
  const res2 = await client.callTool({ name: "bitwig_track_volume_set", arguments: { trackIndex: 0, value: "loud" } });
  assert.equal(res2.isError, true);
  assert.equal(mock.calls.length, before);
});

test("13 invalid session: unknown id -> 404, missing id on non-initialize -> 400", async () => {
  const unknown = await fetch(main.url, { method: "POST", headers: { ...MCP_HEADERS, "mcp-session-id": "does-not-exist" }, body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }) });
  assert.equal(unknown.status, 404);
  assert.equal(((await unknown.json()) as { error: { data: { code: string } } }).error.data.code, "MCP_SESSION_ERROR");
  const missing = await fetch(main.url, { method: "POST", headers: MCP_HEADERS, body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" }) });
  assert.equal(missing.status, 400);
  const badJson = await fetch(main.url, { method: "POST", headers: MCP_HEADERS, body: "{" });
  assert.equal(badJson.status, 400);
});

test("14 Streamable HTTP SSE response (default mode)", async () => {
  const res = await fetch(main.url, { method: "POST", headers: MCP_HEADERS, body: JSON.stringify(INIT) });
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type") ?? "", /text\/event-stream/);
  assert.ok(res.headers.get("mcp-session-id"));
  const text = await res.text();
  assert.match(text, /event: message/);
  assert.match(text, /"serverInfo"/);
});

test("15 direct JSON response mode", async () => {
  const jsonServer = await start(new MockBitwigAdapter(), { jsonResponse: true });
  const res = await fetch(jsonServer.url, { method: "POST", headers: MCP_HEADERS, body: JSON.stringify(INIT) });
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type") ?? "", /application\/json/);
  const body = (await res.json()) as { result: { serverInfo: { name: string } } };
  assert.equal(body.result.serverInfo.name, "bitwig-mcp-ts");
  const client = await connect(jsonServer.url);
  assert.equal((await call(client, "bitwig_tempo_get")).body.tempoBpm, 120);
});

test("security: foreign Host/Origin rejected; bearer token enforced when configured", async () => {
  const evilOrigin = await fetch(main.url, { method: "POST", headers: { ...MCP_HEADERS, origin: "http://evil.example" }, body: JSON.stringify(INIT) });
  assert.equal(evilOrigin.status, 403);
  const secured = await start(new MockBitwigAdapter(), { authToken: "test-only-token-value" });
  const noToken = await fetch(`${secured.base}/health`);
  assert.equal(noToken.status, 401);
  assert.ok(!(await noToken.text()).includes("test-only-token-value"));
  const withToken = await fetch(`${secured.base}/health`, { headers: { authorization: "Bearer test-only-token-value" } });
  assert.equal(withToken.status, 200);
  const client = await connect(secured.url, { authorization: "Bearer test-only-token-value" });
  assert.equal((await client.listTools()).tools.length, new ToolRegistry().count);
});

test("stage 2a: send, master, crossfade writes are confirmed by readback", async () => {
  const client = await connect(main.url);
  const send = await call(client, "bitwig_send_set", { trackIndex: 0, sendIndex: 1, value: 0.25 });
  assert.equal(send.isError, false, JSON.stringify(send.body));
  assert.equal((send.body.readback as Record<string, unknown>).value, 0.25);
  const missingSend = await call(client, "bitwig_send_get", { trackIndex: 0, sendIndex: 5 });
  assert.equal(missingSend.body.error?.code, "BITWIG_INVALID_ID");
  const master = await call(client, "bitwig_master_set", { field: "volume", value: 0.4 });
  assert.equal(master.body.readbackVerified, true);
  const wrongType = await call(client, "bitwig_master_set", { field: "mute", value: 0.4 });
  assert.equal(wrongType.body.error?.code, "BITWIG_INVALID_ARGUMENT");
  const cross = await call(client, "bitwig_crossfade_set", { value: 0.1 });
  assert.equal((cross.body.readback as Record<string, unknown>).crossfade, 0.1);
  const mixer = await call(client, "bitwig_mixer_get");
  assert.ok(Array.isArray(mixer.body.tracks) && Array.isArray(mixer.body.returns) && mixer.body.master);
});

test("stage 2a: cue markers create (with name), update and delete with separate readbacks", async () => {
  const fresh = await start(new MockBitwigAdapter());
  const client = await connect(fresh.url);
  const created = await call(client, "bitwig_arrangement_marker_create", { positionBeats: 16, name: "Drop", confirm: true });
  assert.equal(created.isError, false, JSON.stringify(created.body));
  assert.equal((created.body.readback as Record<string, unknown>).name, "Drop");
  const list = await call(client, "bitwig_arrangement_marker_list");
  const drop = (list.body.markers as { markerIndex: number; name: string }[]).find((m) => m.name === "Drop")!;
  const moved = await call(client, "bitwig_arrangement_marker_update", { markerIndex: drop.markerIndex, expectedName: "Drop", name: "Drop 2", positionBeats: 32, confirm: true });
  assert.equal(moved.isError, false, JSON.stringify(moved.body));
  assert.equal((moved.body.steps as unknown[]).length, 2);
  const wrong = await call(client, "bitwig_arrangement_marker_delete", { markerIndex: drop.markerIndex, expectedName: "Nope", confirm: true });
  assert.equal(wrong.body.error?.code, "BITWIG_INVALID_ID");
  const after = await call(client, "bitwig_arrangement_marker_list");
  const target = (after.body.markers as { markerIndex: number; name: string }[]).find((m) => m.name === "Drop 2")!;
  const deleted = await call(client, "bitwig_arrangement_marker_delete", { markerIndex: target.markerIndex, expectedName: "Drop 2", confirm: true });
  assert.equal(deleted.isError, false, JSON.stringify(deleted.body));
  assert.equal((deleted.body.readback as Record<string, unknown>).stillPresent, false);
});

test("stage 2b: devices, cursor selection and remote controls with readback", async () => {
  const fresh = await start(new MockBitwigAdapter());
  const client = await connect(fresh.url);
  const list = await call(client, "bitwig_device_list", { trackIndex: 0 });
  assert.equal((list.body.devices as unknown[]).length, 2);
  const bypass = await call(client, "bitwig_device_enable", { trackIndex: 0, deviceIndex: 1, expectedName: "EQ+", enabled: false });
  assert.equal(bypass.isError, false, JSON.stringify(bypass.body));
  assert.equal((bypass.body.readback as Record<string, unknown>).enabled, false);
  const wrongName = await call(client, "bitwig_device_enable", { trackIndex: 0, deviceIndex: 1, expectedName: "Other", enabled: true });
  assert.equal(wrongName.body.error?.code, "BITWIG_INVALID_ID");
  const noDevice = await call(client, "bitwig_device_parameter_get", { paramIndex: 0 });
  assert.equal(noDevice.body.error?.code, "BITWIG_INVALID_ID");
  const half = await call(client, "bitwig_device_parameter_get", { trackIndex: 0, paramIndex: 0 });
  assert.equal(half.body.error?.code, "BITWIG_INVALID_ARGUMENT");
  const select = await call(client, "bitwig_cursor_device_select", { trackIndex: 0, deviceIndex: 0, channelId: "ch-a" });
  assert.equal(select.isError, false, JSON.stringify(select.body));
  const params = await call(client, "bitwig_device_parameter_list", {});
  assert.equal(params.body.deviceName, "Polysynth");
  const set = await call(client, "bitwig_device_parameter_set", { paramIndex: 0, value: 0.8 });
  assert.equal(set.isError, false, JSON.stringify(set.body));
  assert.equal(((set.body.readback as Record<string, unknown>).parameter as Record<string, unknown>).value, 0.8);
  const reset = await call(client, "bitwig_device_parameter_reset", { trackIndex: 0, deviceIndex: 0, paramIndex: 1, confirm: true });
  assert.equal(reset.isError, false, JSON.stringify(reset.body));
  assert.equal(reset.body.changed, true);
  const selTrack = await call(client, "bitwig_cursor_track_select", { trackIndex: 1 });
  assert.equal((selTrack.body.readback as Record<string, unknown>).channelId, "ch-b");
  const selection = await call(client, "bitwig_selection_get");
  assert.equal(((selection.body.selection as Record<string, unknown>).device as Record<string, unknown>).exists, false);
});

test("stage 2b: selection changes are refused outside the allowed project", async () => {
  const fresh = await start(new MockBitwigAdapter({ projectName: "New 1" }));
  const client = await connect(fresh.url);
  const read = await call(client, "bitwig_device_list", { trackIndex: 0 });
  assert.equal(read.isError, false);
  const sel = await call(client, "bitwig_cursor_track_select", { trackIndex: 1 });
  assert.equal(sel.body.error?.code, "BITWIG_PERMISSION_DENIED");
});

test("stage 2b: insert a preset file and delete the device again, each verified by device count", async () => {
  const fresh = await start(new MockBitwigAdapter());
  const client = await connect(fresh.url);
  const relative = await call(client, "bitwig_device_insert_preset", { trackIndex: 1, presetPath: "x.bwpreset" });
  assert.equal(relative.body.error?.code, "BITWIG_INVALID_ARGUMENT");
  const missing = await call(client, "bitwig_device_insert_preset", { trackIndex: 1, presetPath: join(tmpdir(), "does-not-exist-mcp-ts.bwpreset") });
  assert.equal(missing.body.error?.code, "BITWIG_INVALID_ARGUMENT");
  const file = join(tmpdir(), `mcp-ts-test-${process.pid}.bwpreset`);
  writeFileSync(file, "test");
  try {
    const inserted = await call(client, "bitwig_device_insert_preset", { trackIndex: 1, presetPath: file });
    assert.equal(inserted.isError, false, JSON.stringify(inserted.body));
    assert.equal((inserted.body.newDevice as Record<string, unknown>).name, "Preset Device");
  } finally {
    unlinkSync(file);
  }
  const noConfirm = await call(client, "bitwig_device_delete", { trackIndex: 1, deviceIndex: 0, expectedName: "Preset Device" });
  assert.equal(noConfirm.isError, true);
  const deleted = await call(client, "bitwig_device_delete", { trackIndex: 1, deviceIndex: 0, expectedName: "Preset Device", confirm: true });
  assert.equal(deleted.isError, false, JSON.stringify(deleted.body));
  assert.equal((deleted.body.readback as Record<string, unknown>).count, 0);
});

test("stage 2c: notes are written, changed and deleted in the selected clip, each verified by readback", async () => {
  const fresh = await start(new MockBitwigAdapter());
  const client = await connect(fresh.url);
  const empty = await call(client, "bitwig_clip_select", { trackIndex: 0, slotIndex: 3 });
  assert.equal(empty.body.error?.code, "BITWIG_INVALID_ID");
  const set = await call(client, "bitwig_clip_note_set", { trackIndex: 0, slotIndex: 0, step: 4, key: 60, velocity: 100, durationBeats: 0.5 });
  assert.equal(set.isError, false, JSON.stringify(set.body));
  assert.equal(((set.body.readback as Record<string, unknown>).note as Record<string, unknown>).key, 60);
  const upd = await call(client, "bitwig_clip_note_update", { trackIndex: 0, slotIndex: 0, step: 4, key: 60, velocity: 0.5, muted: true });
  assert.equal(upd.isError, false, JSON.stringify(upd.body));
  const nothing = await call(client, "bitwig_clip_note_update", { trackIndex: 0, slotIndex: 0, step: 4, key: 60 });
  assert.equal(nothing.body.error?.code, "BITWIG_INVALID_ARGUMENT");
  const list = await call(client, "bitwig_clip_notes_list", {});
  assert.equal((list.body.notes as unknown[]).length, 1);
  const missing = await call(client, "bitwig_clip_note_delete", { trackIndex: 0, slotIndex: 0, step: 5, key: 60, confirm: true });
  assert.equal(missing.body.error?.code, "BITWIG_INVALID_ID");
  const del = await call(client, "bitwig_clip_note_delete", { trackIndex: 0, slotIndex: 0, step: 4, key: 60, confirm: true });
  assert.equal((del.body.readback as Record<string, unknown>).stillPresent, false);
  await call(client, "bitwig_clip_note_set", { trackIndex: 0, slotIndex: 0, step: 0, key: 36 });
  const wrongCount = await call(client, "bitwig_clip_notes_clear", { trackIndex: 0, slotIndex: 0, expectedNoteCount: 5, confirm: true });
  assert.equal(wrongCount.body.error?.code, "BITWIG_INVALID_ARGUMENT");
  const cleared = await call(client, "bitwig_clip_notes_clear", { trackIndex: 0, slotIndex: 0, expectedNoteCount: 1, confirm: true });
  assert.equal((cleared.body.readback as Record<string, unknown>).noteCount, 0);
  const loop = await call(client, "bitwig_clip_loop_set", { trackIndex: 0, slotIndex: 0, loopLengthBeats: 8, loopEnabled: false });
  assert.equal(loop.isError, false, JSON.stringify(loop.body));
  const guarded = await start(new MockBitwigAdapter({ projectName: "New 1" }));
  const other = await connect(guarded.url);
  const refused = await call(other, "bitwig_clip_note_set", { trackIndex: 0, slotIndex: 0, step: 0, key: 60 });
  assert.equal(refused.body.error?.code, "BITWIG_PERMISSION_DENIED");
});

test("stage 2d: events can be polled, and subscribed events arrive as MCP notifications", async () => {
  const adapter = new MockBitwigAdapter();
  const fresh = await start(adapter);
  const client = await connect(fresh.url);
  const received: Record<string, unknown>[] = [];
  client.setNotificationHandler(LoggingMessageNotificationSchema, (n) => {
    if (n.params.logger === "bitwig.events") received.push(n.params.data as Record<string, unknown>);
  });
  const first = adapter.emit("transport.tempo", { tempoBpm: 121 });
  adapter.emit("track.mute", { trackIndex: 0, mute: true });
  const polled = await call(client, "bitwig_events_poll", { events: ["track.*"] });
  assert.equal(polled.body.count, 1);
  const after = await call(client, "bitwig_events_poll", { afterEventId: first.eventId });
  assert.equal((after.body.events as { event: string }[])[0]!.event, "track.mute");
  const sub = await call(client, "bitwig_event_subscribe", { events: ["track.*"] });
  assert.deepEqual(sub.body.subscribed, ["track.*"]);
  await new Promise((r) => setTimeout(r, 150));
  adapter.emit("transport.tempo", { tempoBpm: 122 });
  adapter.emit("track.solo", { trackIndex: 1, solo: true });
  for (let i = 0; i < 40 && received.length === 0; i++) await new Promise((r) => setTimeout(r, 25));
  assert.equal(received.length, 1, JSON.stringify(received));
  assert.equal(received[0]!.event, "track.solo");
  await call(client, "bitwig_event_subscribe", { events: ["device.*", "clip.note"] });
  adapter.emit("device.enabled", { trackIndex: 0, deviceIndex: 0, enabled: false });
  adapter.emit("clipslot.playing", { trackIndex: 0, slotIndex: 0, isPlaying: true });
  adapter.emit("clip.note", { clip: "launcher", channel: 0, step: 0, key: 60, present: true });
  for (let i = 0; i < 40 && received.length < 3; i++) await new Promise((r) => setTimeout(r, 25));
  assert.deepEqual(received.map((e) => e.event), ["track.solo", "device.enabled", "clip.note"]);
  const unsub = await call(client, "bitwig_event_unsubscribe");
  assert.deepEqual(unsub.body.unsubscribed, ["device.*", "clip.note"]);
  assert.equal(adapter.listenerCount, 0);
  const bad = await client.callTool({ name: "bitwig_event_subscribe", arguments: { events: ["DROP TABLE"] } });
  assert.equal(bad.isError, true);
});

test("stage 2d: track monitor mode uses the ids Bitwig reports and is verified by readback", async () => {
  const fresh = await start(new MockBitwigAdapter());
  const client = await connect(fresh.url);
  const get = await call(client, "bitwig_track_monitor_get", { trackIndex: 1 });
  assert.equal(get.body.mode, "AUTO");
  const bad = await call(client, "bitwig_track_monitor_set", { trackIndex: 1, mode: "LOUD" });
  assert.equal(bad.body.error?.code, "BITWIG_INVALID_ARGUMENT");
  const set = await call(client, "bitwig_track_monitor_set", { trackIndex: 1, mode: "ON" });
  assert.equal(set.isError, false, JSON.stringify(set.body));
  assert.equal((set.body.readback as Record<string, unknown>).mode, "ON");
});

test("stage 2e: arranger clip notes need a clip selected in Bitwig on the named track", async () => {
  const adapter = new MockBitwigAdapter();
  const fresh = await start(adapter);
  const client = await connect(fresh.url);
  const none = await call(client, "bitwig_arranger_clip_note_set", { trackIndex: 0, step: 0, key: 60 });
  assert.equal(none.body.error?.code, "BITWIG_INVALID_ID");
  adapter.arrangerSel = { track: 1, slot: -1 };
  const wrongTrack = await call(client, "bitwig_arranger_clip_note_set", { trackIndex: 0, step: 0, key: 60 });
  assert.equal(wrongTrack.body.error?.code, "BITWIG_INVALID_ID");
  const set = await call(client, "bitwig_arranger_clip_note_set", { trackIndex: 1, step: 2, key: 62, velocity: 64, durationBeats: 1 });
  assert.equal(set.isError, false, JSON.stringify(set.body));
  const upd = await call(client, "bitwig_arranger_clip_note_update", { trackIndex: 1, step: 2, key: 62, muted: true });
  assert.equal(upd.isError, false, JSON.stringify(upd.body));
  const list = await call(client, "bitwig_arranger_clip_notes_list");
  assert.equal(list.body.clip, "arranger");
  assert.equal((list.body.notes as unknown[]).length, 1);
  assert.equal(adapter.clipNotes.size, 0, "launcher clip untouched");
  const loop = await call(client, "bitwig_arranger_clip_loop_set", { trackIndex: 1, loopEnabled: true });
  assert.equal(loop.isError, false, JSON.stringify(loop.body));
  const del = await call(client, "bitwig_arranger_clip_note_delete", { trackIndex: 1, step: 2, key: 62, confirm: true });
  assert.equal((del.body.readback as Record<string, unknown>).stillPresent, false);
  const cleared = await call(client, "bitwig_arranger_clip_notes_clear", { trackIndex: 1, expectedNoteCount: 0, confirm: true });
  assert.equal(cleared.isError, false, JSON.stringify(cleared.body));
});
