// Offline public-SDK regression, using strictly ordered historical native read
// receipts. No provider is connected and no fresh Bitwig state is certified.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { Client } from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import { InMemoryTransport } from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/inMemory.js';
import { createMcp, createService, definitions } from '../release-candidates/note-preflight-evidence-20261010/src/server.mjs';
import { DomainError } from '../release-candidates/note-preflight-evidence-20261010/src/core.mjs';
import { bridgeGateRejection, recordBridgeSend } from '../release-candidates/note-preflight-evidence-20261010/src/bridge-dispatch-scope.mjs';
import { installErrorContract } from '../release-candidates/note-preflight-evidence-20261010/src/error-contract-adapter.mjs';
import { protectReopenReadOnlyBridge } from '../scripts/cc53b7-reopen-readonly-policy-v2-20261019.mjs';
import { allowReopenReadCommand } from '../scripts/cc53b7-reopen-readonly-policy-20261019.mjs';
import { protectControlledHostBridge } from '../scripts/controlled-host-scope-20261019.mjs';
import { withOfflineHostImportGuards } from '../scripts/check-controlled-host-entry-20261019.mjs';

const loadJson = async p => JSON.parse(await readFile(new URL('../' + p, import.meta.url), 'utf8'));
const loadRows = async p => (await readFile(new URL('../' + p, import.meta.url), 'utf8')).trim().split('\n').map(JSON.parse);
const savedAt = (await loadJson('docs/CC53B7_GUI_SAVE_ACTION_20261019.json')).timestamp;
const nativeRows = (await loadRows('docs/CONTROLLED_NATIVE_CC53B7_BRIDGE_20261019.ndjson')).map(x => x.receipt).filter(x => x && x.at >= savedAt);
const topRows = await loadRows('docs/CC53B7_POST_SAVE_SNAPSHOT_20261019.jsonl');
const requests = topRows.filter(x => x.type === 'request_reserved');
const scope = (await loadJson('docs/CC53B7_G0_NATIVE_ACCEPTANCE_20261019.json')).expectedScope;
assert.equal(nativeRows.length, 148);
assert.equal(requests.length, 24);
assert.equal(nativeRows.every(x => x.resultReceived && x.ownScopeBefore && x.ownScopeAfter), true);
assert.equal(requests.some(x => x.semanticWrite), false);

async function recordedSdk({ legacy = false, injectUnknownOp } = {}, run) {
  const result = await withOfflineHostImportGuards(async () => {
    let index = 0, unknownInjected = false; const records = [], operations = [];
    const bridge = {
      connected: true, compatible: true, connectionGeneration: 1187, scopeGeneration: 1,
      state: { projectName: scope.project, buildId: scope.buildId, extensionInstanceId: scope.extensionInstanceId },
      async call(command) {
        const expected = nativeRows[index];
        assert.ok(expected, 'SDK generated an extra provider command absent from the historical read trace.');
        if (!isDeepStrictEqual(command, expected.request)) {
          throw new Error('RECORDED_COMMAND_MISMATCH_AT_' + index + '_EXPECTED_' + expected.request.op + '_ACTUAL_' + command.op);
        }
        recordBridgeSend(); // In-memory protocol model of Bridge.call dispatch; no network/provider.
        index++; operations.push({ op: command.op, action: command.action });
        if (!unknownInjected && command.op === injectUnknownOp) {
          unknownInjected = true;
          return { success: false, verified: false, executed: null, executionUnknown: true, state: 'EXECUTION_UNKNOWN', error: { code: 'EXECUTION_UNKNOWN' } };
        }
        return structuredClone(expected.result);
      }
    };
    const target = { expectedProjectName: scope.project }, record = async r => records.push(r), error = (c,m) => new DomainError(c,m);
    if (legacy) {
      const call = bridge.call.bind(bridge);
      bridge.call = (command, ...rest) => { try { allowReopenReadCommand(command); } catch { throw bridgeGateRejection('REOPEN_HOST_READ_ONLY_COMMAND_DENIED', 'Recorded V1 capability gate.'); } return call(command, ...rest); };
      protectControlledHostBridge(bridge, target, record, error, bridgeGateRejection);
    } else protectReopenReadOnlyBridge(bridge, target, record, error, bridgeGateRejection);
    const service = createService(bridge), mcp = createMcp(service);
    installErrorContract(mcp, definitions, service, { audit: () => {} });
    const client = new Client({ name: 'offline-recorded-reopen-sdk', version: '20261019' });
    const [ct, st] = InMemoryTransport.createLinkedPair();
    try {
      await mcp.connect(st); await client.connect(ct);
      return await run({ client, service, records, operations, count: () => index });
    } finally { await client.close(); await mcp.close(); }
  });
  assert.deepEqual(result.attempts, []);
  return result.value;
}

test('all24 recorded own post-save reads traverse actual public SDK and V2 gate in exact148-command order', async () => {
  const value = await recordedSdk({}, async ({client, service, records, operations, count}) => {
      let accepted = 0; const content = [];
      for (const q of requests) {
        const response = await client.callTool({ name: q.tool, arguments: q.arguments });
        assert.equal(response.isError, false, 'Public tool failed: ' + q.tool + '/' + response.structuredContent?.error?.code);
        const result = response.structuredContent;
        assert.equal(result.success, true); assert.equal(result.verified, true);
        if (q.tool === 'bitwig_get_notes') {
          assert.deepEqual(result.data.notes.map(n=>({step:n.step,pitch:n.pitch,velocity:n.velocity,duration:n.duration})),
            // Preserve the actually recorded getter value exactly. The API
            // returns double but does not promise ideal 80/127 arithmetic.
            [{step:0,pitch:60,velocity:0.5,duration:0.25},{step:4,pitch:64,velocity:0.6299212574958801,duration:0.25}]);
          assert.equal(Math.round(result.data.notes[1].velocity*127),80);
          content.push('two_intended_notes');
        }
        if (q.tool === 'bitwig_cue_markers') {
          assert.deepEqual(result.markerRows,[{name:'Intro',positionBeats:0},{name:'Break',positionBeats:32},{name:'Drop',positionBeats:48},{name:'Outro',positionBeats:112}]);
          content.push('four_intended_markers');
        }
        accepted++;
      }
      assert.equal(accepted, 24); assert.equal(count(), nativeRows.length); assert.equal(records.length, nativeRows.length);
      assert.equal(service.nativeSafety.status.quarantined, false);
      assert.equal(content.length,4);
      return { sdkToolReads: accepted, recordedCommands: count(), operations };
  });
  assert.equal(value.sdkToolReads,24);
  assert.equal(value.recordedCommands,148);
});

test('historical V1 gate failure is reproduced through public SDK without dispatching master or following reads', async () => {
  await recordedSdk({legacy:true},async ({client, records, operations, count})=>{
    let failed;
    for(const q of requests){const r=(await client.callTool({name:q.tool,arguments:q.arguments})).structuredContent;if(!r.success){failed={q,r};break;}}
    assert.ok(failed);assert.equal(failed.q.tool,'bitwig_list_clips');
    assert.equal(failed.r.executionUnknown,true);assert.equal(failed.r.error.code,'REOPEN_HOST_READ_ONLY_COMMAND_DENIED');
    assert.equal(operations.some(x=>x.op==='master'),false);
    assert.equal(records.at(-1).request.op,'master');assert.equal(records.at(-1).resultReceived,false);
    const stopped=count();
    const next=(await client.callTool({name:'bitwig_api_read',arguments:{path:'application.projectName',mode:'normalized'}})).structuredContent;
    assert.equal(next.success,false);assert.equal(count(),stopped);
  });
});

test('genuine unknown launcher receipt stops compound reader without finally-navigation or subsequent provider read', async () => {
  await recordedSdk({injectUnknownOp:'launcherItems'},async ({client, operations, count})=>{
    let failed;
    for(const q of requests){const r=(await client.callTool({name:q.tool,arguments:q.arguments})).structuredContent;if(!r.success){failed={q,r};break;}}
    assert.ok(failed);assert.equal(failed.q.tool,'bitwig_list_clips');assert.equal(failed.r.executionUnknown,true);
    assert.equal(operations.at(-1).op,'launcherItems');
    const stopped=count();
    const next=(await client.callTool({name:'bitwig_api_read',arguments:{path:'application.projectName',mode:'normalized'}})).structuredContent;
    assert.equal(next.success,false);assert.equal(count(),stopped);
  });
});
