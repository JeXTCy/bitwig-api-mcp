import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter, once } from 'node:events';
import net from 'node:net';
import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { z } from 'zod';
import { definitions, startServer } from '../src/server.mjs';
import { startIsolatedServer } from './fixtures/isolated-server.mjs';

const coverage = readFileSync(new URL('../docs/FULL192_TOOL_COVERAGE_20261102.md', import.meta.url), 'utf8');
const matrixStart = '<!-- full192-tool-matrix:start -->';
const matrixEnd = '<!-- full192-tool-matrix:end -->';
const matrix = coverage.split(matrixStart)[1]?.split(matrixEnd)[0];
const pinnedNames = (matrix ?? '').split(/\r?\n/)
  .filter(line => line.startsWith('| bitwig_'))
  .map(line => line.split('|')[1].trim());

function expectedJsonSchema(inputSchema) {
  const schema = inputSchema instanceof z.ZodType ? inputSchema : z.object(inputSchema);
  return z.toJSONSchema(schema, { target: 'draft-7', io: 'input' });
}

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
    throw new Error('Full192 HTTP catalog test must not call the Bridge.');
  }
}

test('real Streamable HTTP catalog exposes all 192 tool names and schemas without Bridge calls', async () => {
  const bridge = new OfflineBridge();
  const port = await freeLoopbackPort();
  const runtime = await startIsolatedServer(startServer, { port, bridge });
  const client = new Client({ name: 'full192-http-catalog-test', version: '1.0.0' });

  try {
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`)));
    const response = await client.listTools();
    const actualNames = response.tools.map(tool => tool.name).sort();
    const definitionNames = definitions.map(definition => definition.name).sort();

    assert.ok(matrix, 'the pinned Full192 coverage matrix markers are present');
    assert.equal(definitions.length, 192, 'source definitions contain exactly 192 tools');
    assert.equal(new Set(definitionNames).size, 192, 'source definition names are unique');
    assert.equal(pinnedNames.length, 192, 'pinned coverage inventory contains exactly 192 tools');
    assert.deepEqual([...pinnedNames].sort(), definitionNames, 'pinned inventory matches source definitions');
    assert.equal(response.tools.length, 192, 'the real HTTP MCP catalog returns exactly 192 tools');
    assert.deepEqual(actualNames, definitionNames, 'the real HTTP catalog matches all source tool names');

    const actualByName = new Map(response.tools.map(tool => [tool.name, tool]));
    for (const definition of definitions) {
      const actual = actualByName.get(definition.name);
      assert.ok(actual, `${definition.name} is reachable through the HTTP catalog`);
      const inputShape = definition.publishedInputSchema ?? definition.schema;
      const expectedSchema = expectedJsonSchema(inputShape);
      assert.deepEqual(actual.inputSchema, expectedSchema, `${definition.name} publishes its source input schema exactly`);
      assert.equal(actual.description, definition.description, `${definition.name} publishes its source description`);
      assert.deepEqual(actual.annotations, {
        readOnlyHint: definition.readOnly,
        destructiveHint: definition.destructive,
        openWorldHint: false,
      }, `${definition.name} publishes its source annotations`);
    }

    assert.equal(bridge.calls, 0, 'catalog discovery does not call the Bridge');
  } finally {
    await client.close().catch(() => {});
    await runtime.close();
  }
});
