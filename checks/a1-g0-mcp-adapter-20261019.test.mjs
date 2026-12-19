// A1 source/catalog binding with synthetic fetch only; no native permission.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createControlledG0McpAdapter } from '../scripts/a1-g0-mcp-adapter-20261019.mjs';
import { collectControlledG0 } from '../scripts/a1-g0-collector-20261019.mjs';
import { deniedPlan, readyPlan, frames } from './a1-g0-fixture-20261019.mjs';
import { withOfflineHostImportGuards } from '../scripts/check-controlled-host-entry-20261019.mjs';
const contracts = JSON.parse((await readFile(new URL('../docs/A1_G0_TOOL_CONTRACTS_20261019.json', import.meta.url))).toString('utf8'));
const tools = contracts.tools.map(({ name, description, inputSchema, annotations }) => ({ name, description, inputSchema, annotations }));
function backend(options = {}) {
  const calls = [], transcript = frames(); let toolIndex = 0, authSeen = 0, sseController;
  async function fetchImpl(url, init) {
    const method = init.method ?? 'GET', path = new URL(url).pathname;
    const rpc = init.body ? JSON.parse(init.body) : null;
    calls.push({ path, method, rpcMethod: rpc?.method ?? null });
    if (init.headers.get('authorization') === 'Bearer SYNTHETIC_TOKEN_ONLY') authSeen++;
    assert.equal(init.redirect, 'error');
    if (path === '/health') {
      if (options.redirect) return new Response(null, { status: 302, headers: { location: 'https://example.invalid/forbidden' } });
      if (options.malformedHealth) return new Response('{SYNTHETIC_PRIVATE_INVALID_JSON', { headers: { 'content-type': 'application/json' } });
      if (options.largeHealth) return new Response(' '.repeat(1048577), { headers: { 'content-type': 'application/json' } });
      return Response.json(transcript[toolIndex === 0 || toolIndex === 25 ? 0 : toolIndex - 1].healthBefore);
    }
    if (method === 'GET') {
      if (!options.sse) return new Response(null, { status: 405 });
      const stream = new ReadableStream({ start(controller) { sseController = controller; init.signal.addEventListener('abort', () => { if (sseController) { sseController = null; controller.close(); } }, { once: true }); } });
      return new Response(stream, { headers: { 'content-type': 'text/event-stream' } });
    }
    if (rpc.method === 'notifications/initialized') return new Response(null, { status: 202 });
    let result;
    if (rpc.method === 'initialize') {
      if (options.unauthorized) return new Response('SYNTHETIC_PRIVATE_AUTH', { status: 401 });
      result = { protocolVersion: options.badProtocol ? '1900-01-01' : rpc.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'synthetic-g0-sdk-server', version: '1' } };
    } else if (rpc.method === 'tools/list') {
      const selected = structuredClone(tools);
      if (options.badCatalog) selected.pop();
      if (options.badReadOnly) selected.find(t => t.name === 'bitwig_api_read').annotations.readOnlyHint = false;
      result = { tools: selected };
    } else if (rpc.method === 'tools/call') {
      const index = toolIndex++; assert.deepEqual(rpc.params, transcript[index].request);
      options.onTool?.();
      if (options.sseDisconnect && sseController) { const c = sseController; sseController = null; c.close(); }
      if (options.timeout) await new Promise((_, reject) => {
        const timer = setTimeout(() => reject(Error('SYNTHETIC_PRIVATE_TIMEOUT_FALLBACK')), 1500);
        const stop = () => { clearTimeout(timer); reject(Error('SYNTHETIC_PRIVATE_ABORT')); };
        if (init.signal.aborted) stop(); else init.signal.addEventListener('abort', stop, { once: true });
      });
      if (options.httpFailure) return new Response('SYNTHETIC_PRIVATE_HTTP', { status: 500 });
      result = { ...structuredClone(transcript[index].response), content: [{ type: 'text', text: 'Synthetic offline response' }] };
      if (options.unknown && index === 0) { result.structuredContent.executed = null; result.structuredContent.untrustedExtra = 'SYNTHETIC_PRIVATE_UNKNOWN'; }
    } else throw Error('UNEXPECTED_SYNTHETIC_REQUEST');
    return Response.json({ jsonrpc: '2.0', id: rpc.id, result }, { headers: { 'mcp-session-id': 'synthetic-g0-session' } });
  }
  return { calls, fetchImpl, get authSeen() { return authSeen; } };
}
async function runCase(options = {}, adapterOptions = {}) {
  const b = backend(options), records = [];
  const adapter = await createControlledG0McpAdapter({ plan: readyPlan(), fetchImpl: b.fetchImpl, token: 'SYNTHETIC_TOKEN_ONLY', ...adapterOptions });
  try {
    const result = await collectControlledG0({ plan: readyPlan(), adapters: adapter, reserveJournal: async () => ({ async record(r) { records.push(structuredClone(r)); }, async close() {} }) });
    return { result, records, b, status: adapter.status };
  } finally { await adapter.closeLocal(); }
}
test('denied RAM-only readiness rejects before custom fetch or SDK connection', async () => {
  let calls = 0; await assert.rejects(createControlledG0McpAdapter({ plan: deniedPlan, fetchImpl() { calls++; throw Error('FORBIDDEN'); } }), /NATIVE_TEST_READY_CONFIRMATION_MISSING/); assert.equal(calls, 0);
});
test('real SDK initialization catalog and25calls complete through synthetic fetch only', async () => {
  const { attempts, value: r } = await withOfflineHostImportGuards(() => runCase());
  assert.deepEqual(attempts, []); assert.equal(r.result.held, false); assert.equal(r.status.forwardedToolCalls, 25);
  assert.equal(r.b.calls.filter(c => c.path === '/health').length, 50); assert.equal(r.b.authSeen, r.b.calls.length);
  assert.ok(!JSON.stringify(r.records).includes('SYNTHETIC_TOKEN_ONLY')); assert.equal(r.b.calls.some(c => c.method === 'DELETE'), false);
});
for (const [name, option] of [['unknown reply', { unknown: true }], ['HTTP500', { httpFailure: true }], ['bad catalog', { badCatalog: true }], ['write annotation', { badReadOnly: true }], ['old protocol', { badProtocol: true }], ['unauthorized', { unauthorized: true }], ['redirect', { redirect: true }], ['malformed health', { malformedHealth: true }], ['oversized health', { largeHealth: true }]]) {
  test(name + ' stops SDK path with no retry or DELETE', async () => {
    const { value: r, attempts } = await withOfflineHostImportGuards(() => runCase(option));
    assert.deepEqual(attempts, []); assert.equal(r.result.held, true);
    assert.equal(r.status.held, true);
    assert.ok(r.b.calls.filter(c => c.rpcMethod === 'tools/call').length <= 1);
    assert.equal(r.b.calls.filter(c => c.path === '/health').length, 1);
    assert.equal(r.b.calls.some(c => c.method === 'DELETE'), false);
    assert.ok(!JSON.stringify(r.records).includes('SYNTHETIC_PRIVATE_'));
  });
}
test('wrong source proof rejects before SDK or fetch', async () => {
  let calls = 0; const plan = readyPlan(); plan.controlledG0McpAdapterPreparation.sha256 = '0'.repeat(64);
  await assert.rejects(createControlledG0McpAdapter({ plan, fetchImpl() { calls++; throw Error('FORBIDDEN'); } }), undefined); assert.equal(calls, 0);
});
test('setter request rejected before any HTTP, then health also stays held', async () => {
  const b = backend(), a = await createControlledG0McpAdapter({ plan: readyPlan(), fetchImpl: b.fetchImpl });
  try { await assert.rejects(a.callTool({ name: 'bitwig_invoke_action', arguments: { actionId: 'forbidden', confirm: true } }), /G0_MCP_TOOL_RESULT_UNCONFIRMED/); await assert.rejects(a.health(), /HELD_OR_CLOSED/); assert.equal(b.calls.length, 0); }
  finally { await a.closeLocal(); }
});
test('SDK tool timeout cannot retry or send cancellation to the server', async () => {
  const { value: r, attempts } = await withOfflineHostImportGuards(() => runCase({ timeout: true }, { timeoutMs: 500 }));
  assert.deepEqual(attempts, []); assert.equal(r.result.held, true); assert.equal(r.b.calls.filter(c => c.rpcMethod === 'tools/call').length, 1);
  assert.equal(r.b.calls.some(c => c.rpcMethod === 'notifications/cancelled' || c.method === 'DELETE'), false);
});
test('real SDK SSE stream is locally closed without session DELETE or reconnect', async () => {
  const { value: r, attempts } = await withOfflineHostImportGuards(() => runCase({ sse: true }));
  assert.deepEqual(attempts, []); assert.equal(r.result.held, false); assert.equal(r.b.calls.filter(c => c.path === '/mcp' && c.method === 'GET').length, 1); assert.equal(r.b.calls.some(c => c.method === 'DELETE'), false);
});
test('unexpected SSE end holds without a reconnect or a later tool command', async () => {
  const { value: r, attempts } = await withOfflineHostImportGuards(() => runCase({ sse: true, sseDisconnect: true }));
  assert.deepEqual(attempts, []); assert.equal(r.result.held, true);
  assert.equal(r.b.calls.filter(c => c.path === '/mcp' && c.method === 'GET').length, 1);
  assert.ok(r.b.calls.filter(c => c.rpcMethod === 'tools/call').length <= 1);
});
test('external abort is forwarded but cannot send a cancellation or DELETE', async () => {
  const { attempts } = await withOfflineHostImportGuards(async () => {
    const ac = new AbortController(), b = backend({ timeout: true, onTool() { ac.abort(); } });
    const a = await createControlledG0McpAdapter({ plan: readyPlan(), fetchImpl: b.fetchImpl });
    try {
      const r = await collectControlledG0({ plan: readyPlan(), adapters: a, signal: ac.signal, reserveJournal: async () => ({ async record() {}, async close() {} }) });
      assert.equal(r.held, true); assert.equal(b.calls.filter(c => c.rpcMethod === 'tools/call').length, 1);
      assert.equal(b.calls.some(c => c.rpcMethod === 'notifications/cancelled' || c.method === 'DELETE'), false);
    } finally { await a.closeLocal(); }
  });
  assert.deepEqual(attempts, []);
});
test('invalid deadline and token options reject before fetch without string coercion', async () => {
  let calls = 0, coerced = 0;
  for (const patch of [{ timeoutMs: 0 }, { timeoutMs: 120001 }, { timeoutMs: '500' }, { token: 'bad\r\nheader' }, { token: { toString() { coerced++; return 'SYNTHETIC'; } } }]) {
    await assert.rejects(createControlledG0McpAdapter({ plan: readyPlan(), fetchImpl() { calls++; throw Error('FORBIDDEN'); }, ...patch }), /G0_MCP_ADAPTER_OPTIONS_INVALID/);
  }
  assert.equal(calls, 0); assert.equal(coerced, 0);
});
