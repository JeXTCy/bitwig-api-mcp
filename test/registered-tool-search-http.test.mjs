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
    throw new Error('registry search must remain local');
  }
}

test('bitwig_search_tools returns registered metadata over MCP HTTP without contacting Bitwig', async () => {
  const bridge = new OfflineBridge();
  const port = await freeLoopbackPort();
  let runtime;
  let client;

  try {
    runtime = await startIsolatedServer(startServer, {port, bridge});
    client = new Client({name: 'full192-tool-search-http', version: '1'});
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)));
    const response = await client.callTool({
      name: 'bitwig_search_tools',
      arguments: {query: 'bitwig_list_track_tree', offset: 0, limit: 4},
    });

    assert.equal(response.isError, false);
    assert.equal(response.structuredContent.success, true);
    assert.equal(response.structuredContent.verified, true);
    assert.equal(response.structuredContent.executed, false);
    assert.equal(response.structuredContent.state, 'REGISTRY_PAGE_VERIFIED');
    assert.equal(response.structuredContent.verificationScope, 'local_registered_tool_metadata_only');
    assert.equal(response.structuredContent.dawConnectionVerified, false);
    assert.equal(response.structuredContent.toolRuntimeBehaviorVerified, false);
    assert.equal(response.structuredContent.total, 1);
    assert.equal(response.structuredContent.returned, 1);
    assert.equal(response.structuredContent.tools[0].name, 'bitwig_list_track_tree');
    assert.ok(response.structuredContent.tools[0].inputSchema.properties);
    assert.equal(bridge.calls, 0);
  } finally {
    try {
      await client?.close().catch(() => {});
    } finally {
      await runtime?.close();
    }
  }
});
