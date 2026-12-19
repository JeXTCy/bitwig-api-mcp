// SDK test harness for this new lifecycle. This is not an OpenCode model run.
import assert from 'node:assert/strict';
import { open, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { assessOwnedMusicReceipt } from './owned-music-receipt.mjs';
const root = resolve(import.meta.dirname, '..');
export async function ownedNativeSession({ journal, label, allowedTools, maxWrites }) {
  const g0 = JSON.parse(await readFile(resolve(root, 'drafts/bounded-observation-queue-review-20261020/native-harness/G02_ACCEPTANCE.json'), 'utf8'));
  assert.equal(g0.nativeG0Passed, true); assert.ok(Number.isSafeInteger(g0.hostPid)&&g0.hostPid>0);
  const scope = g0.expectedScope;
  assert.equal(scope.project, 'MCP TEST Bounded Queue 20261020');
  const fd = await open(resolve(root, journal), 'ax');
  const record = async row => { await fd.appendFile(JSON.stringify(row) + '\n'); await fd.sync(); };
  const client = new Client({ name: label, version: '20261020' });
  const transport = new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp'), {
    requestInit: { redirect: 'error' }, reconnectionOptions: { maxRetries: 0, initialReconnectionDelay: 1000, maxReconnectionDelay: 1000, reconnectionDelayGrowFactor: 1 }
  });
  let held = false, requests = 0, writes = 0;
  async function health() {
    const response = await fetch('http://127.0.0.1:8875/health', { redirect: 'error', signal: AbortSignal.timeout(5000) });
    assert.equal(response.ok, true); const h = await response.json();
    assert.equal(h.bitwigConnected, true); assert.equal(h.buildMatches, true);
    assert.equal(h.state.projectName, scope.project); assert.equal(h.state.buildId, scope.buildId); assert.equal(h.state.extensionInstanceId, scope.extensionInstanceId);
    assert.equal(h.bridgeLifecycle.generation, g0.connectionGeneration); assert.equal(h.bridgeLifecycle.scopeGeneration, g0.scopeGeneration);
    assert.equal(h.pendingCommands, 0); assert.equal(h.nativeSafety.quarantined, false); assert.equal(h.nativeSafety.blockedScopeCount, 0);
  }
  async function call(tool, args = {}, write = false) {
    assert.equal(held, false); assert.ok(allowedTools.includes(tool) || tool === 'bitwig_batch');
    await health(); if (write) assert.ok(++writes <= maxWrites, 'NATIVE_SEMANTIC_WRITE_BUDGET_EXCEEDED');
    const ordinal = ++requests;
    await record({ type: 'request_reserved', ordinal, tool, arguments: args, semanticWrite: write });
    try {
      const response = await client.callTool({ name: tool, arguments: args }, undefined, { timeout: 120000, maxTotalTimeout: 120000, resetTimeoutOnProgress: false });
      const evidence = assessOwnedMusicReceipt(response, { tool, args });
      await record({ type: 'response_returned_evidence', ordinal, tool, semanticWrite: write, ...evidence });
      assert.equal(evidence.acceptedForIndependentTargetComparison, true, 'MUSIC_NATIVE_RESULT_UNCONFIRMED');
      await health(); await record({ type: 'response_received', ordinal, postResponseScopeVerified: true, result: response.structuredContent });
      return response.structuredContent;
    } catch (error) {
      held = true; await record({ type: 'unconfirmed_call', ordinal, errorCode: error?.code || null, responseNotRetried: true }); throw error;
    }
  }
  const verified = r => { assert.equal(r.verified, true); return r; };
  const read = async path => verified(await call('bitwig_api_read', { path, mode: 'normalized' })).value;
  async function guards() {
    assert.equal(await read('application.projectName'), scope.project); assert.equal(await read('project.getRootTrackGroup.channelId'), scope.projectRootId);
    for (const path of ['transport.isPlaying','transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled','application.hasActiveEngine']) assert.equal(await read(path), false);
  }
  async function write(tool, args) {
    assert.ok(allowedTools.includes(tool)); await guards();
    const batch = verified(await call('bitwig_batch', { executionId: randomUUID(), expectedScope: scope, confirm: true,
      steps: [{ id: 'OwnTestMutation', tool, arguments: args }] }, true));
    assert.equal(batch.receipts.length, 1); return verified(batch.receipts[0].result);
  }
  await record({ type: 'attempt_reserved', timestamp: new Date().toISOString(), label, scope, maxWrites, allowedTools });
  return { scope, call, verified, read, guards, write, record,
    async connect() { await health(); await client.connect(transport, { timeout: 10000 }); await guards(); },
    async complete(result) { await record({ type: 'completed', result, requests, semanticToolWrites: writes }); await client.close(); await fd.close(); },
    async hold(error) { held = true; await record({ type: 'held', errorCode: error?.code || null,
      requests, semanticToolWrites: writes, noAutomaticRetry: true, noNativeCleanup: true }); await fd.close(); },
    get counts() { return { requests, semanticToolWrites: writes }; }
  };
}
