import assert from 'node:assert/strict';
import { open, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Client } from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import { StreamableHTTPClientTransport } from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/streamableHttp.js';
assert.equal(process.argv.length,3);
assert.ok(['--run','--after-controlled-host-rebind'].includes(process.argv[2]));
const afterRebind=process.argv[2]==='--after-controlled-host-rebind';
if(afterRebind){
  const replacement=(await readFile(new URL('../docs/CC53B7_REOPEN_READONLY_HOST_REPLACEMENT_20261019.jsonl',import.meta.url),'utf8')).trim().split('\n').map(JSON.parse).at(-1);
  assert.equal(replacement.identityVerified,true);
  assert.equal(replacement.status,'NEW_READ_ONLY_HOST_OS_HTTP_IDENTITY_VERIFIED_G0_PENDING');
}
const witness = JSON.parse(await readFile(new URL('../docs/CC53B7_GUI_REOPEN_WITNESS_20261019.json', import.meta.url), 'utf8'));
assert.equal(witness.source, 'AGENT_COMPUTER_USE_WINDOW_OBSERVATION'); assert.equal(witness.ownSavedProjectClosedOnce, true); assert.equal(witness.ownFileOpenedOnce, true);
assert.equal(witness.personalProjectActions, 0); assert.ok(Date.now() - Date.parse(witness.timestamp) < 1800000);
const file = new URL('../logs/native-priority-TEST-20261014/MCP TEST Native Production cc53b7 20261019/MCP TEST Native Production cc53b7 20261019.bwproject', import.meta.url);
const fileHash = async () => createHash('sha256').update(await readFile(file)).digest('hex'); assert.equal(await fileHash(), witness.expectedSha256);
const original = JSON.parse(await readFile(new URL('../docs/CC53B7_G0_NATIVE_ACCEPTANCE_20261019.json', import.meta.url), 'utf8'));
const readRows = async p => (await readFile(new URL('../docs/' + p, import.meta.url), 'utf8')).trim().split('\n').map(JSON.parse);
const saved = (await readRows('CC53B7_POST_SAVE_SNAPSHOT_20261019.jsonl')).find(x => x.type === 'own_content_and_file_double_samples').observations[1];
const own = saved.ownTrackId;
const fd = await open(new URL('../docs/'+(afterRebind?'CC53B7_REOPEN_AFTER_CONTROLLED_HOST_REBIND_20261019.jsonl':'CC53B7_REOPEN_READONLY_NATIVE_ATTEMPT_20261019.jsonl'), import.meta.url), 'ax');
const record = async x => { await fd.appendFile(JSON.stringify(x) + '\n'); await fd.sync(); };
const headers = process.env.BITWIG_MCP_TOKEN ? { authorization: 'Bearer ' + process.env.BITWIG_MCP_TOKEN } : {};
const fetchHealth = async () => { const r = await fetch('http://127.0.0.1:8875/health', { headers, redirect: 'error', signal: AbortSignal.timeout(5000) }); assert.equal(r.ok, true); return r.json(); };
const client = new Client({ name: 'cc53b7-own-reopen-readonly', version: '20261019' });
const transport = new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp'), { requestInit: { headers, redirect: 'error' }, reconnectionOptions: { maxRetries: 0, initialReconnectionDelay: 1000, maxReconnectionDelay: 1000, reconnectionDelayGrowFactor: 1 } });
let n = 0, seed;
try {
  seed = await fetchHealth();
  assert.equal(seed.bitwigConnected, true); assert.equal(seed.buildMatches, true); assert.equal(seed.pendingCommands, 0);
  assert.equal(seed.state.projectName, original.expectedScope.project); assert.equal(seed.state.buildId, original.expectedScope.buildId);
  assert.equal(seed.nativeSafety.quarantined, false); assert.equal(seed.nativeSafety.blockedScopeCount, 0);
  const scope = { ...original.expectedScope, extensionInstanceId: seed.state.extensionInstanceId };
  await record({ type: 'read_only_reopen_attempt_reserved', timestamp: new Date().toISOString(), scope,
    connectionGeneration: seed.bridgeLifecycle.generation, scopeGeneration: seed.bridgeLifecycle.scopeGeneration,
    nativeScopeAccepted: false, seedProvenance: 'Cached health only; actual getters below must verify own root/name before any content read.', semanticWrites: 0 });
  async function health() {
    const h = await fetchHealth(); assert.equal(h.bitwigConnected, true); assert.equal(h.buildMatches, true); assert.equal(h.pendingCommands, 0);
    assert.equal(h.state.projectName, scope.project); assert.equal(h.state.buildId, scope.buildId); assert.equal(h.state.extensionInstanceId, scope.extensionInstanceId);
    assert.equal(h.bridgeLifecycle.generation, seed.bridgeLifecycle.generation); assert.equal(h.bridgeLifecycle.scopeGeneration, seed.bridgeLifecycle.scopeGeneration);
    assert.equal(h.nativeSafety.quarantined, false); assert.equal(h.nativeSafety.blockedScopeCount, 0);
  }
  const unsafe = v => v && typeof v === 'object' && (v.executed === null || ['executionUnknown','guardExecutionUnknown','getterExecutionUnknown','executionUncertain','writesUncertainUntilReload'].some(k => Object.hasOwn(v,k) && v[k] !== false) || ['EXECUTION_UNKNOWN','READBACK_MISMATCH'].includes(v.state) || Object.values(v).some(unsafe));
  async function call(tool, args) {
    assert.ok(['bitwig_api_read','bitwig_get_track_bank_window','bitwig_list_clips','bitwig_get_notes','bitwig_cue_markers'].includes(tool));
    await health(); const ordinal = ++n; await record({ type: 'request_reserved', ordinal, tool, arguments: args, semanticWrite: false });
    const response = await client.callTool({ name: tool, arguments: args }, undefined, { timeout: 120000, maxTotalTimeout: 120000, resetTimeoutOnProgress: false });
    const r = response.structuredContent;
    if (response.isError || !r || unsafe(r) || r.success !== true || r.verified !== true) { await record({ type: 'unconfirmed_receipt', ordinal, result: r }); throw Error('NATIVE_REOPEN_RECEIPT_UNCONFIRMED'); }
    await health(); await record({ type: 'response_received', ordinal, result: r }); return r;
  }
  const read = async path => (await call('bitwig_api_read', { path, mode: 'normalized' })).value;
  await client.connect(transport, { timeout: 10000 });
  for (let pass = 0; pass < 2; pass++) {
    assert.equal(await read('application.projectName'), scope.project); assert.equal(await read('project.getRootTrackGroup.channelId'), scope.projectRootId);
    for (const path of ['transport.isPlaying','transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled','application.hasActiveEngine','project.isModified']) assert.equal(await read(path), false);
    const w = (await call('bitwig_get_track_bank_window', { scope: 'tracks', includeItems: true, profile: 'track', rowFreshness: 'stableGetters' })).actual;
    const row = w.items.find(t => t.id === own); assert.ok(row); assert.equal(row.mute, true); assert.equal(row.arm, false);
    const clips = await call('bitwig_list_clips', { track: { id: own }, offset: 0, limit: 16 });
    assert.deepEqual(clips.items.map(({sceneIndex,name,hasContent})=>({sceneIndex,name,hasContent})), saved.clipInventory.items.map(({sceneIndex,name,hasContent})=>({sceneIndex,name,hasContent})));
    const notes = (await call('bitwig_get_notes', { cursor: 'selection', channel: 0 })).data;
    const context = JSON.parse(notes.context); assert.equal(context[0][1], scope.projectRootId); assert.equal(context[1], scope.project); assert.equal(context[3], own); assert.equal(context[4], 0);
    const values = notes.notes.map(x=>Object.fromEntries(['channel','step','pitch','velocity','duration'].map(k=>[k,x[k]]))).sort((a,b)=>a.step-b.step||a.pitch-b.pitch);
    assert.deepEqual(values, saved.notes);
    const markers = await call('bitwig_cue_markers', { request: { action: 'window' } }); assert.equal(markers.markerRowsVerified, true); assert.deepEqual(markers.markerRows, saved.markerRows);
    assert.equal(await read('cursorTrack.channelId'), own); assert.equal(await read('devices.0.name'), 'Polysynth'); assert.equal(await read('devices.0.deviceType'), 'instrument');
    assert.equal(await read('project.isModified'), false); assert.equal(await fileHash(), witness.expectedSha256);
  }
  await record({ type: 'completed', timestamp: new Date().toISOString(), status: 'OWN_GUI_SAVE_CLOSE_REOPEN_NATIVE_CONTENT_DOUBLE_READBACK_VERIFIED',
    nativeG0Passed: true, scope, connectionGeneration: seed.bridgeLifecycle.generation, scopeGeneration: seed.bridgeLifecycle.scopeGeneration,
    ownTrackId: own, ownMute: true, ownArm: false, noteWindowCount: saved.notes.length, markerRows: saved.markerRows, instrumentName: 'Polysynth',
    modified: false, fileSha256: witness.expectedSha256, guiAssistedOwnPersistenceVerified: true, mcpSaveVerified: false,
    arrangerPlacementVerified: false, audioVerified: false, requests: n, semanticWrites: 0 });
  await client.close(); await fd.close(); console.log(JSON.stringify({ status: 'OWN_GUI_SAVE_CLOSE_REOPEN_NATIVE_CONTENT_DOUBLE_READBACK_VERIFIED', requests: n, semanticWrites: 0 }));
} catch(error) { await record({ type: 'held', status: 'REOPEN_NATIVE_SCOPE_HELD_NO_RETRY_NO_CLEANUP', requests: n, semanticWrites: 0, errorClass: error?.constructor?.name, errorCode: error?.code ?? null }); await fd.close(); console.log(JSON.stringify({ status: 'REOPEN_NATIVE_SCOPE_HELD', requests: n, semanticWrites: 0 })); process.exitCode = 1; }
