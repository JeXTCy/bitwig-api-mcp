import assert from "node:assert/strict";
import net from "node:net";
import { after, test } from "node:test";
import { TcpBridge } from "../src/bridge/tcp-bridge.js";
import { BitwigError } from "../src/errors/errors.js";
import { silentLogger } from "../src/logging/logger.js";

/** Fake extension speaking protocol 1 NDJSON; behaviour per method is configurable. */
function fakeExtension(handler: (msg: Record<string, unknown>) => Record<string, unknown> | null, sendHello = true): Promise<{ port: number; server: net.Server; sockets: net.Socket[] }> {
  const sockets: net.Socket[] = [];
  const server = net.createServer((socket) => {
    sockets.push(socket);
    socket.setEncoding("utf8");
    if (sendHello) socket.write(JSON.stringify({ protocolVersion: 1, event: "bridge.hello", eventId: "h1", timestamp: Date.now(), data: { apiVersion: 25, hostVersion: "6.1", hostProduct: "Bitwig Studio", extensionVersion: "0.1.0", protocolVersion: 1 } }) + "\n");
    let buffer = "";
    socket.on("data", (chunk: string) => {
      buffer += chunk;
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines.filter(Boolean)) {
        const msg = JSON.parse(line) as Record<string, unknown>;
        const reply = handler(msg);
        if (reply) socket.write(JSON.stringify({ protocolVersion: 1, requestId: msg.requestId, timestamp: Date.now(), ...reply }) + "\n");
      }
    });
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve({ port: (server.address() as net.AddressInfo).port, server, sockets })));
}

const waitFor = async (check: () => boolean, ms = 3000): Promise<void> => {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error("condition not reached");
    await new Promise((r) => setTimeout(r, 20));
  }
};

const bridges: TcpBridge[] = [];
after(async () => {
  for (const b of bridges) await b.stop();
});

test("bridge: unreachable extension -> DISCONNECTED and calls fail with BITWIG_NOT_CONNECTED", async () => {
  const bridge = new TcpBridge({ host: "127.0.0.1", port: 1, reconnectMinMs: 50, reconnectMaxMs: 100 }, silentLogger);
  bridges.push(bridge);
  bridge.start();
  await assert.rejects(bridge.call("transport.get", {}, { timeoutMs: 200 }), (e: unknown) => e instanceof BitwigError && e.code === "BITWIG_NOT_CONNECTED");
  await waitFor(() => bridge.connectionState === "DISCONNECTED" || bridge.connectionState === "CONNECTING");
  assert.equal(bridge.status().bitwigReady, false);
});

test("bridge: hello + ping -> BITWIG_READY, results and errors pass through", async () => {
  const fake = await fakeExtension((msg) => {
    if (msg.method === "host.ping") return { result: { ok: true } };
    if (msg.method === "transport.get") return { result: { tempoBpm: 150, isPlaying: false, positionBeats: 0 } };
    return { error: { code: "BITWIG_UNSUPPORTED", message: "nope" } };
  });
  const bridge = new TcpBridge({ host: "127.0.0.1", port: fake.port, heartbeatIntervalMs: 100 }, silentLogger);
  bridges.push(bridge);
  bridge.start();
  await waitFor(() => bridge.connectionState === "BITWIG_READY");
  const status = bridge.status();
  assert.equal(status.host.apiVersion, 25);
  assert.equal(status.host.hostVersion, "6.1");
  assert.ok(status.msSinceLastHeartbeat !== null);
  assert.deepEqual(await bridge.call("transport.get", {}, { timeoutMs: 1000 }), { tempoBpm: 150, isPlaying: false, positionBeats: 0 });
  await assert.rejects(bridge.call("x.y", {}, { timeoutMs: 1000 }), (e: unknown) => e instanceof BitwigError && e.code === "BITWIG_UNSUPPORTED");
  assert.ok(bridge.events().some((e) => e.event === "bridge.hello"));
  fake.server.close();
  for (const s of fake.sockets) s.destroy();
  await waitFor(() => bridge.connectionState === "DISCONNECTED" || bridge.connectionState === "CONNECTING");
  await assert.rejects(bridge.call("transport.get", {}, { timeoutMs: 200 }), (e: unknown) => e instanceof BitwigError && e.code === "BITWIG_NOT_CONNECTED");
});

test("bridge: connected without hello is not ready; a silent method times out with BITWIG_TIMEOUT", async () => {
  const silent = await fakeExtension(() => null, false);
  const bridge = new TcpBridge({ host: "127.0.0.1", port: silent.port, heartbeatIntervalMs: 100 }, silentLogger);
  bridges.push(bridge);
  bridge.start();
  await waitFor(() => bridge.connectionState === "CONNECTED");
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(bridge.connectionState, "CONNECTED");
  await assert.rejects(bridge.call("transport.get", {}, { timeoutMs: 200 }), (e: unknown) => e instanceof BitwigError && e.code === "BITWIG_NOT_CONNECTED");
  silent.server.close();
  for (const s of silent.sockets) s.destroy();

  const hang = await fakeExtension((msg) => (msg.method === "host.ping" ? { result: { ok: true } } : null));
  const bridge2 = new TcpBridge({ host: "127.0.0.1", port: hang.port, heartbeatIntervalMs: 100 }, silentLogger);
  bridges.push(bridge2);
  bridge2.start();
  await waitFor(() => bridge2.connectionState === "BITWIG_READY");
  await assert.rejects(bridge2.call("transport.get", {}, { timeoutMs: 150 }), (e: unknown) => e instanceof BitwigError && e.code === "BITWIG_TIMEOUT");
  assert.equal(bridge2.status().lastError?.code, "BITWIG_TIMEOUT");
  hang.server.close();
  for (const s of hang.sockets) s.destroy();
});

test("bridge: invalid line from extension is recorded, not crashed on", async () => {
  const fake = await fakeExtension((msg) => (msg.method === "host.ping" ? { result: { ok: true } } : null));
  const bridge = new TcpBridge({ host: "127.0.0.1", port: fake.port, heartbeatIntervalMs: 100 }, silentLogger);
  bridges.push(bridge);
  bridge.start();
  await waitFor(() => bridge.connectionState === "BITWIG_READY");
  fake.sockets[0]?.write("not json\n");
  await waitFor(() => bridge.status().lastError?.code === "BITWIG_BRIDGE_ERROR");
  assert.equal(bridge.connectionState, "BITWIG_READY");
  fake.server.close();
  for (const s of fake.sockets) s.destroy();
});

test("bridge: port range -> skips closed and silent ports until an extension says hello", async () => {
  const fake = await fakeExtension((msg) => (msg.method === "host.ping" ? { result: { ok: true } } : null));
  // A peer that accepts but never says hello, placed right before the extension when that port is free.
  const silent = net.createServer(() => undefined);
  await new Promise<void>((resolve) => {
    silent.once("error", () => resolve());
    silent.listen(fake.port - 1, "127.0.0.1", () => resolve());
  });
  const bridge = new TcpBridge(
    { host: "127.0.0.1", port: fake.port - 3, portRange: 5, helloTimeoutMs: 300, heartbeatIntervalMs: 100, reconnectMinMs: 50, reconnectMaxMs: 100 },
    silentLogger,
  );
  bridges.push(bridge);
  bridge.start();
  await waitFor(() => bridge.connectionState === "BITWIG_READY", 5000);
  assert.equal(bridge.status().bridgeEndpoint, `127.0.0.1:${fake.port}`);
  silent.close();
  fake.server.close();
  for (const s of fake.sockets) s.destroy();
});
