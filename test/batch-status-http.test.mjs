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
    throw new Error('batch status must not contact Bitwig');
  }
}

test('bitwig_batch_status reads only an in-memory synthetic journal over MCP HTTP', async () => {
  const executionId = '11111111-1111-4111-8111-111111111111';
  const expectedScope = {
    project: 'Synthetic Workflow Project',
    projectRootId: 'synthetic-workflow-root',
    buildId: 'a'.repeat(64),
    extensionInstanceId: '00000000-0000-4000-8000-000000000001',
  };
  const journal = {
    schemaVersion: 1,
    executionId,
    expectedScope,
    status: 'RUNNING',
    receipts: [{id: 'first', tool: 'bitwig_api_read', result: {success: true, verified: true}}],
    result: null,
  };
  const originalJournal = structuredClone(journal);
  const storeCalls = [];
  const bridge = new OfflineBridge();
  const port = await freeLoopbackPort();
  let runtime;
  let client;

  try {
    runtime = await startIsolatedServer(startServer, {port, bridge});
    runtime.service.batchJournalStore = {
      async read(...args) {
        storeCalls.push(args);
        return structuredClone(journal);
      },
    };

    client = new Client({name: 'full192-batch-status-http', version: '1'});
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)));
    const response = await client.callTool({
      name: 'bitwig_batch_status',
      arguments: {executionId, expectedScope},
    });

    assert.equal(response.isError, false);
    assert.equal(response.structuredContent.success, true);
    assert.equal(response.structuredContent.verified, true);
    assert.equal(response.structuredContent.executed, false);
    assert.equal(response.structuredContent.executionUnknown, false);
    assert.equal(response.structuredContent.state, 'BATCH_JOURNAL_READ');
    assert.equal(response.structuredContent.journal.status, 'RUNNING');
    assert.equal(response.structuredContent.verificationScope, 'stored_execution_journal_only');
    assert.equal(response.structuredContent.targetStateReverified, false);
    assert.equal(response.structuredContent.noAutomaticRetry, true);
    assert.deepEqual(storeCalls, [[executionId, expectedScope]]);
    assert.deepEqual(journal, originalJournal);
    assert.equal(bridge.calls, 0);
  } finally {
    try {
      await client?.close().catch(() => {});
    } finally {
      await runtime?.close();
    }
  }
});
