import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { endpoint, inspectConfig, checkCatalog, metadataFetch, probeMetadata } from '../scripts/check-opencode-connection.mjs';

const expected = JSON.parse(await readFile(new URL('../docs/SCOPE_TERMINAL_20261019_CONTRACTS.json', import.meta.url), 'utf8'));
const config = () => ({ model: 'SYNTHETIC_MODEL_ONLY', mcp: { 'bitwig-mcp': { type: 'remote', url: endpoint, enabled: true },
  'bitwig-api': { type: 'local', command: ['SYNTHETIC_OLD_SERVER'], enabled: true } } });

test('selected HTTP entry is independent of model; active legacy client is reported without its command or secrets', () => {
  const c = config(); c.secret = 'SYNTHETIC_SECRET_NEVER_LOG';
  const result = inspectConfig(c);
  assert.equal(result.legacyBitwigApiEnabled, true); assert.equal(result.modelBindingInMcpEntry, false);
  assert.equal(JSON.stringify(result).includes(c.secret), false);
  assert.equal(JSON.stringify(result).includes(c.model), false);
  assert.equal(JSON.stringify(result).includes('SYNTHETIC_OLD_SERVER'), false);
});
for (const [name, mutate, code] of [
  ['missing entry', c => { delete c.mcp['bitwig-mcp']; }, 'REMOTE_ENTRY_MISSING'],
  ['stdio replacement', c => { c.mcp['bitwig-mcp'].type = 'local'; }, 'REMOTE_ENTRY_MISSING'],
  ['disabled entry', c => { c.mcp['bitwig-mcp'].enabled = false; }, 'REMOTE_ENTRY_DISABLED'],
  ['different port', c => { c.mcp['bitwig-mcp'].url = 'http://127.0.0.1:37373/mcp'; }, 'REMOTE_ENDPOINT_MISMATCH'],
  ['embedded credential', c => { c.mcp['bitwig-mcp'].url = 'http://SYNTHETIC_SECRET@127.0.0.1:8875/mcp'; }, 'REMOTE_ENDPOINT_MISMATCH'],
  ['auth headers', c => { c.mcp['bitwig-mcp'].headers = { Authorization: 'SYNTHETIC_SECRET' }; }, 'AUTHENTICATED_CONFIG_REQUIRES_SEPARATE_CHECK']
]) test('reject ' + name + ' without reflecting configuration values', () => {
  const c = config(); mutate(c);
  assert.throws(() => inspectConfig(c), e => e.message === code && !e.message.includes('SYNTHETIC_SECRET'));
});

test('all191 actual cc53b7 contracts compile; reordered catalog and JSON keys preserve comparison', () => {
  const result = checkCatalog([...expected.tools].reverse(), expected.tools);
  assert.equal(result.schemasCompiled, 191); assert.equal(result.matchesCc53b7, true);
});
test('a schema change cannot pass just because the tool count is unchanged', () => {
  const changed = structuredClone(expected.tools); changed[0].inputSchema.properties.unexpected = { type: 'string' };
  assert.throws(() => checkCatalog(changed, expected.tools), /CATALOG_DIFFERS_FROM_CC53B7/);
});
test('duplicate names and invalid input schemas are rejected', () => {
  assert.throws(() => checkCatalog([expected.tools[0], expected.tools[0]], expected.tools), /DUPLICATE_TOOL_NAME/);
  assert.throws(() => checkCatalog([{ name: 'synthetic', inputSchema: { type: 'object', properties: { x: { type: 'invalid' } } } }], []), /INPUT_SCHEMA_COMPILATION_FAILED/);
});

test('HTTP boundary rejects native tools, resources, batch messages, remote URLs and other routes before fetch', async () => {
  let dispatched = 0;
  const fetch = metadataFetch(async () => { dispatched++; }, new AbortController().signal, []);
  for (const method of ['tools/call', 'resources/read', 'prompts/get']) {
    await assert.rejects(fetch(endpoint, { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: { name: 'bitwig_create_track' } }) }), /PROBE_RPC_DENIED/);
  }
  await assert.rejects(fetch(endpoint, { method: 'POST', body: '[]' }), /PROBE_RPC_DENIED/);
  await assert.rejects(fetch('https://example.invalid/mcp'), /PROBE_DESTINATION_DENIED/);
  await assert.rejects(fetch(endpoint + '?secret=SYNTHETIC_SECRET'), /PROBE_DESTINATION_DENIED/);
  await assert.rejects(fetch('http://127.0.0.1:8875/events/semantic'), /PROBE_ROUTE_DENIED/);
  assert.equal(dispatched, 0);
});

function syntheticHttp({ wrongBuild = false, loop = false, failTools = false, healthSecret = false } = {}) {
  const calls = [];
  const json = value => new Response(JSON.stringify(value), { headers: { 'content-type': 'application/json' } });
  return { calls, fetchImpl: async (url, init) => {
    calls.push({ path: url.pathname, method: init.method || 'GET' });
    if (url.pathname === '/version') return json({ buildId: wrongBuild ? 'WRONG_SYNTHETIC_BUILD' : expected.candidateBuildId });
    if (url.pathname === '/health') return json({ bitwigConnected: true, buildMatches: true,
      state: { projectName: healthSecret ? 'SYNTHETIC_PRIVATE_PROJECT' : 'MCP TEST SYNTHETIC HTTP', secret: 'SYNTHETIC_SECRET' }, nativeSafety: { quarantined: true } });
    if (init.method !== 'POST') return new Response(null, { status: 405 });
    const q = JSON.parse(init.body);
    if (q.method === 'notifications/initialized') return new Response(null, { status: 202 });
    if (q.method === 'initialize') return json({ jsonrpc: '2.0', id: q.id,
      result: { protocolVersion: '2025-06-18', serverInfo: { name: 'bitwig-api-mcp', version: '0.1.0' }, capabilities: { tools: {} } } });
    assert.equal(q.method, 'tools/list');
    if (failTools) throw new Error('SYNTHETIC_SECRET_FROM_REMOTE_EXCEPTION');
    return json({ jsonrpc: '2.0', id: q.id, result: { tools: expected.tools, ...(loop ? { nextCursor: 'SYNTHETIC_CURSOR' } : {}) } });
  } };
}
test('SDK handshake and full tools/list over synthetic HTTP never imply native or OpenCode E2E success', async () => {
  const http = syntheticHttp(), result = await probeMetadata({ expected, checkpoint: { currentScopeHeld: true }, ...http });
  assert.equal(result.status, 'PASS_METADATA_ONLY'); assert.equal(result.catalog.toolCount, 191);
  assert.equal(result.nativeScopeHeldInCheckpoint, true); assert.equal(result.cachedHealth.nativeQuarantined, true);
  assert.equal(result.nativeControlVerified, false); assert.equal(result.writePermissionVerified, false); assert.equal(result.openCodeE2EVerified, false);
  assert.deepEqual(result.rpcMethods, ['initialize', 'notifications/initialized', 'tools/list']);
});
test('wrong HTTP build stops before MCP initialize even with the correct endpoint', async () => {
  const http = syntheticHttp({ wrongBuild: true }), result = await probeMetadata({ expected, checkpoint: {}, ...http });
  assert.equal(result.reason, 'HTTP_BUILD_MISMATCH'); assert.deepEqual(result.rpcMethods, []); assert.equal(http.calls.length, 1);
});
test('unreachable HTTP is a failing connection check and never auto-starts or retries', async () => {
  let calls = 0;
  const result = await probeMetadata({ expected, checkpoint: {}, fetchImpl: async () => { calls++; throw Error('SYNTHETIC_SECRET'); } });
  assert.equal(result.status, 'FAIL'); assert.equal(result.reason, 'HTTP_UNREACHABLE_OR_INVALID'); assert.equal(calls, 1);
  assert.equal(JSON.stringify(result).includes('SYNTHETIC_SECRET'), false);
});
test('SDK failure does not reflect remote exception text', async () => {
  const result = await probeMetadata({ expected, checkpoint: {}, ...syntheticHttp({ failTools: true }) });
  assert.equal(result.status, 'FAIL'); assert.equal(JSON.stringify(result).includes('SYNTHETIC_SECRET'), false);
});
test('repeating catalog cursor stops bounded discovery', async () => {
  const result = await probeMetadata({ expected, checkpoint: {}, ...syntheticHttp({ loop: true }) });
  assert.equal(result.reason, 'CATALOG_CURSOR_LOOP');
});
test('cached personal project and arbitrary state fields are excluded from report', async () => {
  const result = await probeMetadata({ expected, checkpoint: {}, ...syntheticHttp({ healthSecret: true }) });
  assert.equal(result.status, 'PASS_METADATA_ONLY'); assert.equal(result.cachedHealth.projectClass, 'PERSONAL_OR_UNVERIFIED');
  assert.equal(JSON.stringify(result).includes('SYNTHETIC_PRIVATE_PROJECT'), false); assert.equal(JSON.stringify(result).includes('SYNTHETIC_SECRET'), false);
});
test('total fetch timeout is bounded and produces no retry', async () => {
  let calls = 0;
  const result = await probeMetadata({ expected, checkpoint: {}, timeoutMs: 100, fetchImpl: (_url, { signal }) => {
    calls++; return new Promise((_resolve, reject) => signal.addEventListener('abort', () => reject(new Error('synthetic timeout')), { once: true }));
  } });
  assert.equal(result.reason, 'PROBE_TIMEOUT'); assert.equal(calls, 1);
});

test('actual production McpServer discovery matches191 recorded contracts with zero bridge calls (InMemory only)', async () => {
  const { createService, createMcp } = await import('../release-candidates/note-preflight-evidence-20261010/src/server.mjs');
  let calls = 0;
  const service = createService({ connected: false, state: {}, call() { calls++; throw Error('NATIVE_DISPATCH_FORBIDDEN'); } });
  const mcp = createMcp(service), client = new Client({ name: 'offline-opencode-discovery', version: '20261020' });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  try {
    await mcp.connect(st); await client.connect(ct);
    const catalog = await client.listTools();
    assert.equal(checkCatalog(catalog.tools, expected.tools).schemasCompiled, 191); assert.equal(calls, 0);
  } finally { await client.close(); await mcp.close(); }
});
