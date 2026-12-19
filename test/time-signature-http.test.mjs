import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import net from 'node:net';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { startServer } from '../src/server.mjs';
import { startIsolatedServer } from './fixtures/isolated-server.mjs';

async function freeLoopbackPort() {
  const server = net.createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  await new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  return port;
}

class OfflineBridge extends EventEmitter {
  constructor() {
    super();
    this.connected = false;
    this.compatible = false;
    this.state = {};
    this.calls = 0;
  }
  async call() {
    this.calls++;
    throw new Error('synthetic time-signature read must not contact Bitwig');
  }
}

test('bitwig_get_time_signature routes through MCP HTTP to a synthetic service response', async () => {
  const bridge = new OfflineBridge();
  const port = await freeLoopbackPort();
  const calls = [];
  const syntheticResult = {
    success: true,
    verified: true,
    executed: false,
    state: 'SYNTHETIC_TIME_SIGNATURE_READ',
    data: {numerator: 4, denominator: 4, text: '4/4', source: 'test fixture'},
  };
  let runtime;
  let client;

  try {
    runtime = await startIsolatedServer(startServer, {port, bridge});
    runtime.service.call = async command => {
      calls.push(structuredClone(command));
      return structuredClone(syntheticResult);
    };

    client = new Client({name: 'full192-time-signature-http', version: '1'});
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)));
    const response = await client.callTool({name: 'bitwig_get_time_signature', arguments: {}});

    assert.equal(response.isError, false);
    const {requestId, ...result} = response.structuredContent;
    assert.match(requestId, /^[0-9a-f-]{36}$/i);
    assert.deepEqual(result, syntheticResult);
    assert.deepEqual(calls, [{op: 'timeSignatureState', action: 'state'}]);
    assert.equal(bridge.calls, 0);
  } finally {
    try {
      await client?.close().catch(() => {});
    } finally {
      await runtime?.close();
    }
  }
});
