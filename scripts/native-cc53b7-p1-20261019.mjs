// Actual bounded P1 execution. Requires the current live G0 acceptance; no retry.
import assert from 'node:assert/strict';
import { open, readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { Client } from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import { StreamableHTTPClientTransport } from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/streamableHttp.js';
assert.deepEqual(process.argv.slice(2), ['--run']);
const acceptance = JSON.parse(await readFile(new URL('../docs/CC53B7_G0_NATIVE_ACCEPTANCE_20261019.json', import.meta.url), 'utf8'));
assert.equal(acceptance.nativeG0Passed, true);
const scope = acceptance.expectedScope, name = 'MCP TEST P1 Direct MIDI cc53b7 20261019';
const log = await open(new URL('../docs/CC53B7_P1_NATIVE_ATTEMPT_20261019.jsonl', import.meta.url), 'ax');
const record = async value => { await log.appendFile(JSON.stringify(value) + '\n'); await log.sync(); };
const token = process.env.BITWIG_MCP_TOKEN;
const headers = token ? { authorization: 'Bearer ' + token } : {};
const client = new Client({ name: 'cc53b7-own-p1-production', version: '20261019' });
const transport = new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp'), {
  requestInit: { headers, redirect: 'error' }, reconnectionOptions: { initialReconnectionDelay: 1000, maxReconnectionDelay: 1000, reconnectionDelayGrowFactor: 1, maxRetries: 0 } });
let ordinal = 0, writes = 0, held = false, pending = null, ownId = null, context = null;
const unsafe = value => value && typeof value === 'object' && (
  value.executed === null || ['executionUnknown','guardExecutionUnknown','getterExecutionUnknown','executionUncertain','writesUncertainUntilReload'].some(k => Object.hasOwn(value,k) && value[k] !== false) ||
  ['EXECUTION_UNKNOWN','READBACK_MISMATCH'].includes(value.state) || Object.values(value).some(unsafe));
async function health() {
  const r = await fetch('http://127.0.0.1:8875/health', { headers, redirect: 'error', signal: AbortSignal.timeout(5000) });
  assert.equal(r.ok, true); const h = await r.json();
  assert.equal(h.bitwigConnected, true); assert.equal(h.buildMatches, true);
  assert.equal(h.state.projectName, scope.project); assert.equal(h.state.buildId, scope.buildId); assert.equal(h.state.extensionInstanceId, scope.extensionInstanceId);
  assert.equal(h.bridgeLifecycle.generation, acceptance.connectionGeneration); assert.equal(h.bridgeLifecycle.scopeGeneration, acceptance.scopeGeneration);
  assert.equal(h.pendingCommands, 0); assert.equal(h.nativeSafety.quarantined, false); assert.equal(h.nativeSafety.blockedScopeCount, 0); return h;
}
async function call(tool, args = {}, write = false) {
  assert.equal(held, false); await health();
  if (write) { writes++; assert.ok(writes <= 8, 'Bounded P1 setter budget exceeded'); }
  pending = { ordinal: ++ordinal, tool, arguments: args, semanticWrite: write };
  await record({ type: 'request_reserved', ...pending });
  const response = await client.callTool({ name: tool, arguments: args }, undefined, { timeout: 120000, maxTotalTimeout: 120000, resetTimeoutOnProgress: false });
  const result = response.structuredContent;
  if (response.isError || !result || unsafe(result) || result.success !== true) {
    held = true; await record({ type: 'unconfirmed_receipt', ordinal, result }); throw Error('P1_RESULT_NOT_CONFIRMED');
  }
  await health(); await record({ type: 'response_received', ordinal, result }); pending = null; return result;
}
const verified = r => { assert.equal(r.verified, true, 'Required independent native receipt missing'); return r; };
const read = async path => verified(await call('bitwig_api_read', { path, mode: 'normalized' })).value;
async function guards() {
  assert.equal(await read('application.projectName'), scope.project); assert.equal(await read('project.getRootTrackGroup.channelId'), scope.projectRootId);
  for (const path of ['transport.isPlaying','transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled']) assert.equal(await read(path), false);
  assert.equal(await read('application.hasActiveEngine'), false);
}
async function write(tool, args) {
  await guards(); const batch = verified(await call('bitwig_batch', { executionId: randomUUID(), expectedScope: scope,
    steps: [{ id: 'OwnedWrite', tool, arguments: args }], confirm: true }, true));
  assert.equal(batch.receipts.length, 1); return verified(batch.receipts[0].result);
}
const window = async () => verified(await call('bitwig_get_track_bank_window', { scope: 'tracks', includeItems: true, profile: 'track', rowFreshness: 'stableGetters' })).actual;
const projection = row => Object.fromEntries(['id','name','mute','arm','solo','volume','pan','exists'].map(k => [k, row[k]]));
let baseline;
async function twoInventoryReads() {
  let own;
  for (let pass = 0; pass < 2; pass++) {
    const w = await window(); assert.equal(w.count, baseline.count + 1); assert.equal(w.offset, 0); assert.equal(w.items.length, w.count);
    for (const old of baseline.items) assert.deepEqual(projection(w.items.find(r => r.id === old.id)), projection(old), 'Original track state changed');
    const added = w.items.filter(r => !baseline.items.some(b => b.id === r.id)); assert.equal(added.length, 1);
    own = added[0]; assert.equal(own.id, ownId); assert.equal(own.name, name);
  } return own;
}
const clipInventory = async () => {
  const r = verified(await call('bitwig_list_clips', { track: { id: ownId }, offset: 0, limit: 16 }));
  assert.equal(r.complete, true); return r.items;
};
async function notes() {
  const r = verified(await call('bitwig_get_notes', { cursor: 'selection', context, channel: 0 }));
  assert.equal(typeof r.data.context, 'string'); context = r.data.context; return r.data.notes;
}
try {
  await record({ type: 'attempt_reserved', timestamp: new Date().toISOString(), scope, maxSemanticToolWrites: 8,
    permitted: ['one_new_owned_instrument_track','mute_and_disarm_only_new_track','one_new_launcher_clip','two_nonoverlapping_notes','velocity_only_edit'],
    prohibited: ['delete','save','playback','record','global_settings','personal_projects','duration_humanize','unknown_retry'] });
  await health(); await client.connect(transport, { timeout: 10000 }); await guards();
  baseline = await window(); assert.equal(baseline.offset, 0); assert.ok(baseline.count < baseline.size); assert.equal(baseline.items.length, baseline.count);
  assert.ok(!baseline.items.some(t => t.name === name)); assert.ok(baseline.items.every(t => t.arm === false));
  await record({ type: 'original_track_baseline', items: baseline.items.map(projection), count: baseline.count });
  const created = await write('bitwig_create_track', { type: 'instrument', name, confirm: true }); ownId = created.track.id;
  assert.equal(created.track.name, name); assert.deepEqual(created.existingArmChanges, []);
  let own = await twoInventoryReads();
  await write('bitwig_set_track_property', { track: { id: ownId }, property: 'mute', value: true, confirm: true });
  own = await twoInventoryReads(); assert.equal(own.mute, true);
  if (own.arm) { await write('bitwig_set_track_property', { track: { id: ownId }, property: 'arm', value: false, confirm: true }); own = await twoInventoryReads(); assert.equal(own.arm, false); }
  for (let pass = 0; pass < 2; pass++) assert.ok((await clipInventory()).every(s => s.hasContent === false));
  const clip = await write('bitwig_create_note_clip', { track: { id: ownId }, sceneIndex: 0, lengthBeats: 4, confirm: true });
  assert.equal(clip.cursor, 'selection'); assert.equal(clip.lengthBeats, 4); context = clip.clipContext;
  own = await twoInventoryReads(); assert.equal(own.mute, true);
  for (let pass = 0; pass < 2; pass++) { const slots = await clipInventory(); assert.equal(slots[0].hasContent, true); assert.ok(slots.slice(1).every(s => s.hasContent === false)); }
  if (own.arm) { await write('bitwig_set_track_property', { track: { id: ownId }, property: 'arm', value: false, confirm: true }); own = await twoInventoryReads(); assert.equal(own.arm, false); }
  assert.deepEqual(await notes(), []); assert.deepEqual(await notes(), []);
  const requested = [{ channel: 0, step: 0, pitch: 60, velocity: 96, duration: .25 }, { channel: 0, step: 4, pitch: 64, velocity: 80, duration: .25 }];
  await write('bitwig_set_notes', { cursor: 'selection', context, confirm: true, notes: requested });
  let actual;
  for (let pass = 0; pass < 2; pass++) {
    actual = await notes(); assert.equal(actual.length, 2);
    for (const n of requested) { const a = actual.find(x => x.step === n.step && x.pitch === n.pitch); assert.ok(a); assert.ok(Math.abs(a.duration - n.duration) < 1e-6); assert.ok(Math.abs(a.velocity - n.velocity / 127) < 1e-6); }
    await twoInventoryReads();
  }
  const first = actual.find(n => n.step === 0 && n.pitch === 60);
  await write('bitwig_edit_notes', { cursor: 'selection', context, confirm: true,
    notes: [{ channel: 0, step: 0, pitch: 60, expectedCurrent: { velocity: first.velocity, duration: first.duration }, changes: { velocity: .5 } }] });
  for (let pass = 0; pass < 2; pass++) {
    const a = await notes(); assert.equal(a.length, 2);
    const x = a.find(n => n.step === 0 && n.pitch === 60), y = a.find(n => n.step === 4 && n.pitch === 64);
    assert.ok(Math.abs(x.velocity - .5) < 1e-6); assert.ok(Math.abs(x.duration - .25) < 1e-6);
    assert.ok(Math.abs(y.velocity - 80 / 127) < 1e-6); assert.ok(Math.abs(y.duration - .25) < 1e-6); await twoInventoryReads();
  }
  await guards();
  await record({ type: 'completed', status: 'P1_DIRECT_NATIVE_TRACK_CLIP_TWO_NOTES_VELOCITY_DOUBLE_READBACK_VERIFIED', scope,
    ownTrackId: ownId, sceneIndex: 0, clipLengthBeats: 4, notes: 2, semanticToolWrites: writes, requests: ordinal,
    originalTracksPreserved: true, arrangerPlacementVerified: false, instrumentInserted: false, persistenceVerified: false, audioVerified: false });
  await client.close();
  console.log(JSON.stringify({ status: 'P1_DIRECT_NATIVE_TRACK_CLIP_TWO_NOTES_VELOCITY_DOUBLE_READBACK_VERIFIED', ownTrackId: ownId, semanticToolWrites: writes, requests: ordinal }));
} catch {
  held = true; await record({ type: 'held', status: 'P1_NATIVE_SCOPE_HELD_NO_RETRY_OR_CLEANUP', pending, requests: ordinal, semanticToolWrites: writes, ownTrackId: ownId });
  console.log(JSON.stringify({ status: 'P1_NATIVE_SCOPE_HELD_NO_RETRY_OR_CLEANUP', requests: ordinal, semanticToolWrites: writes, ownTrackId: ownId })); process.exitCode = 1;
} finally { await log.close(); }
