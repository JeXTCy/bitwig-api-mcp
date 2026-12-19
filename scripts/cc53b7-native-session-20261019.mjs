import assert from 'node:assert/strict';
import { open, readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { Client } from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import { StreamableHTTPClientTransport } from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/streamableHttp.js';
export async function nativeSession({ journal, label, allowedTools, maxWrites }) {
  const g0 = JSON.parse(await readFile(new URL('../docs/CC53B7_G0_NATIVE_ACCEPTANCE_20261019.json', import.meta.url), 'utf8'));
  assert.equal(g0.nativeG0Passed, true); const scope = g0.expectedScope;
  const fd = await open(journal, 'ax');
  const record = async value => { await fd.appendFile(JSON.stringify(value) + '\n'); await fd.sync(); };
  const headers = process.env.BITWIG_MCP_TOKEN ? { authorization: 'Bearer ' + process.env.BITWIG_MCP_TOKEN } : {};
  const client = new Client({ name: label, version: '20261019' });
  const transport = new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp'), {
    requestInit: { headers, redirect: 'error' }, reconnectionOptions: { initialReconnectionDelay: 1000, maxReconnectionDelay: 1000, reconnectionDelayGrowFactor: 1, maxRetries: 0 } });
  let ordinal = 0, writes = 0, held = false;
  const unsafe = v => v && typeof v === 'object' && (v.executed === null ||
    ['executionUnknown','guardExecutionUnknown','getterExecutionUnknown','executionUncertain','writesUncertainUntilReload'].some(k => Object.hasOwn(v,k) && v[k] !== false) ||
    ['EXECUTION_UNKNOWN','READBACK_MISMATCH'].includes(v.state) || Object.values(v).some(unsafe));
  async function health() {
    const response = await fetch('http://127.0.0.1:8875/health', { headers, redirect: 'error', signal: AbortSignal.timeout(5000) }); assert.equal(response.ok, true);
    const h = await response.json(); assert.equal(h.bitwigConnected, true); assert.equal(h.buildMatches, true);
    assert.equal(h.state.projectName, scope.project); assert.equal(h.state.buildId, scope.buildId); assert.equal(h.state.extensionInstanceId, scope.extensionInstanceId);
    assert.equal(h.bridgeLifecycle.generation, g0.connectionGeneration); assert.equal(h.bridgeLifecycle.scopeGeneration, g0.scopeGeneration);
    assert.equal(h.pendingCommands, 0); assert.equal(h.nativeSafety.quarantined, false); assert.equal(h.nativeSafety.blockedScopeCount, 0); return h;
  }
  async function call(tool, args = {}, write = false) {
    assert.equal(held, false); assert.ok(allowedTools.includes(tool) || tool === 'bitwig_batch');
    await health(); if (write) { writes++; assert.ok(writes <= maxWrites); }
    const n = ++ordinal; await record({ type: 'request_reserved', ordinal: n, tool, arguments: args, semanticWrite: write });
    const response = await client.callTool({ name: tool, arguments: args }, undefined, { timeout: 120000, maxTotalTimeout: 120000, resetTimeoutOnProgress: false });
    const result = response.structuredContent;
    if (response.isError || !result || unsafe(result) || result.success !== true) {
      held = true; await record({ type: 'unconfirmed_receipt', ordinal: n, result }); throw Error('NATIVE_RESULT_NOT_CONFIRMED');
    }
    await health(); await record({ type: 'response_received', ordinal: n, result }); return result;
  }
  const verified = r => { assert.equal(r.verified, true); return r; };
  const read = async path => verified(await call('bitwig_api_read', { path, mode: 'normalized' })).value;
  async function guards() {
    assert.equal(await read('application.projectName'), scope.project); assert.equal(await read('project.getRootTrackGroup.channelId'), scope.projectRootId);
    for (const path of ['transport.isPlaying','transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled','application.hasActiveEngine']) assert.equal(await read(path), false);
  }
  async function write(tool, args) {
    assert.ok(allowedTools.includes(tool)); await guards();
    const result = verified(await call('bitwig_batch', { executionId: randomUUID(), expectedScope: scope, confirm: true,
      steps: [{ id: 'OwnMutation', tool, arguments: args }] }, true));
    assert.equal(result.receipts.length, 1); return verified(result.receipts[0].result);
  }
  await record({ type: 'attempt_reserved', timestamp: new Date().toISOString(), label, scope, maxWrites, allowedTools });
  return { scope, call, verified, read, guards, write, record,
    async connect() { await health(); await client.connect(transport, { timeout: 10000 }); await guards(); },
    async complete(details) { await record({ type: 'completed', ...details, requests: ordinal, semanticToolWrites: writes, scope }); await client.close(); await fd.close(); },
    async hold() { held = true; await record({ type: 'held', status: 'NATIVE_SCOPE_HELD_NO_RETRY_NO_CLEANUP', requests: ordinal, semanticToolWrites: writes }); await fd.close(); },
    get counts() { return { requests: ordinal, semanticToolWrites: writes }; } };
}
