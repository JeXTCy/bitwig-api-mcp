import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, realpath, readFile, writeFile, rm, open } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname, basename, resolve } from 'node:path';
import { collectControlledG0 } from '../scripts/controlled-g0-collector-20261019.mjs';
import { createControlledG0Journal, readControlledG0Journal } from '../scripts/controlled-g0-attempt-journal-20261019.mjs';
import { createControlledG0Assessment } from '../scripts/controlled-g0-assessment-20261019.mjs';
import { deniedPlan, readyPlan, frames } from './controlled-g0-fixture-20261019.mjs';
function fixture(options = {}) {
  const events = [], records = [], transcript = frames(); let healthCalls = 0, toolCalls = 0, remoteCleanupCalls = 0;
  const reserveJournal = async metadata => {
    events.push('reserve'); if (options.reservationFailure) throw Error('SYNTHETIC_PRIVATE_RESERVATION');
    return { async record(r) { events.push('record:' + r.type); if (r.type === options.recordFailure) throw Error('SYNTHETIC_PRIVATE_STORAGE'); records.push(structuredClone(r)); options.onRecord?.(r); },
      async close() { events.push('local-close'); if (options.closeFailure) throw Error('SYNTHETIC_PRIVATE_CLOSE'); } };
  };
  const adapters = {
    async health() {
      const call = ++healthCalls; events.push('health:' + call);
      if (call === options.healthFailureAt) throw Error('SYNTHETIC_PRIVATE_HEALTH');
      const value = structuredClone(call % 2 ? transcript[toolCalls].healthBefore : transcript[toolCalls - 1].healthAfter);
      value.extraPrivateMetadata = 'SYNTHETIC_PRIVATE_EXTRA';
      if (call === options.foreignHealthAt) value.state.projectName = 'SYNTHETIC_PRIVATE_FOREIGN_PROJECT';
      options.onHealth?.(call);
      return value;
    },
    async callTool(request) {
      const index = toolCalls++; events.push('tool:' + (index + 1));
      assert.deepEqual(request, transcript[index].request);
      if (index === options.toolFailureAt) throw Error('SYNTHETIC_PRIVATE_TOOL');
      const response = structuredClone(transcript[index].response);
      response.privateSdkMetadata = 'SYNTHETIC_PRIVATE_SDK';
      if (index === options.unknownAt) response.structuredContent.executed = null;
      if (index === options.badValueAt) response.structuredContent.value = 'SYNTHETIC_PRIVATE_UNTRUSTED_VALUE';
      options.onResponse?.(response);
      return response;
    },
    async close() { remoteCleanupCalls++; throw Error('REMOTE_CLEANUP_FORBIDDEN'); }
  };
  return { events, records, adapters, reserveJournal, async run(extra = {}) { return collectControlledG0({ plan: readyPlan(), adapters, reserveJournal, ...extra }); }, get healthCalls() { return healthCalls; }, get toolCalls() { return toolCalls; }, get remoteCleanupCalls() { return remoteCleanupCalls; } };
}
async function directory(t) {
  const parent = await realpath(tmpdir()), dir = await mkdtemp(join(parent, 'bitwig-g0-journal-'));
  t.after(async () => { assert.equal(dirname(resolve(dir)), parent); assert.ok(basename(dir).startsWith('bitwig-g0-journal-')); assert.equal(await realpath(dir), resolve(dir)); await rm(dir, { recursive: true }); });
  return dir;
}
test('denied RAM-only consent fixture blocks every callback including journal reservation', async () => {
  const f = fixture(); await assert.rejects(f.run({ plan: deniedPlan }), /NATIVE_TEST_READY_CONFIRMATION_MISSING/); assert.deepEqual(f.events, []);
});
test('complete injected flow reserves before IO and never grants native acceptance', async () => {
  const f = fixture(), result = await f.run();
  assert.equal(result.held, false); assert.equal(result.submittedToolRequests, 25); assert.equal(f.healthCalls, 50);
  assert.equal(result.nativeG0Passed, false); assert.equal(result.writeAuthorizationGranted, false);
  assert.equal(f.remoteCleanupCalls, 0);
  assert.deepEqual(f.events.slice(0, 7), ['reserve', 'health:1', 'record:request_reserved', 'tool:1', 'record:response_checked', 'health:2', 'record:sample_accepted']);
  assert.equal(f.records.length, 76); assert.equal(f.records.at(-1).type, 'completed'); assert.equal(f.events.at(-1), 'local-close');
  assert.ok(!JSON.stringify(f.records).includes('SYNTHETIC_PRIVATE_'));
});
for (const [name, options, expectedHealth, expectedTools] of [
  ['reservation failure', { reservationFailure: true }, 0, 0],
  ['before-health failure', { healthFailureAt: 1 }, 1, 0],
  ['foreign before-health', { foreignHealthAt: 1 }, 1, 0],
  ['unknown response', { unknownAt: 0 }, 1, 1],
  ['untrusted response value', { badValueAt: 0 }, 1, 1],
  ['tool rejected or lost', { toolFailureAt: 0 }, 1, 1],
  ['foreign post-health', { foreignHealthAt: 2 }, 2, 1],
  ['request journal failure', { recordFailure: 'request_reserved' }, 1, 0],
  ['response journal failure', { recordFailure: 'response_checked' }, 1, 1],
  ['sample journal failure', { recordFailure: 'sample_accepted' }, 2, 1]
]) test(name + ' stops before any later health/tool operation', async () => {
  const f = fixture(options), result = await f.run();
  assert.equal(result.held, true); assert.equal(f.healthCalls, expectedHealth); assert.equal(f.toolCalls, expectedTools);
  assert.equal(result.remoteCleanupCalled, false); assert.equal(result.automaticRetry, false);
  assert.equal(f.remoteCleanupCalls, 0);
  if (options.recordFailure === 'sample_accepted') { assert.equal(result.acceptedSamples, 1); assert.equal(result.durablyRecordedSamples, 0); }
  assert.ok(!JSON.stringify(f.records).includes('SYNTHETIC_PRIVATE_'));
  if (options.recordFailure) assert.equal(f.events.filter(e => e === 'record:held').length, 0);
});
test('descriptor close failure cannot become successful completion', async () => {
  const f = fixture({ closeFailure: true }), result = await f.run(); assert.equal(result.held, true); assert.equal(result.code, 'G0_COLLECTOR_JOURNAL_FAILED');
});
test('post-health callback cannot alter an already captured response snapshot', async () => {
  let current;
  const f = fixture({ onResponse(r) { current = r; }, onHealth(n) { if (n % 2 === 0) current.structuredContent.value = 'SYNTHETIC_PRIVATE_LATE_MUTATION'; } });
  const result = await f.run(); assert.equal(result.held, false); assert.ok(!JSON.stringify(f.records).includes('SYNTHETIC_PRIVATE_'));
});
test('cancellation after reserved request prevents tool dispatch', async () => {
  const ac = new AbortController(), f = fixture({ onRecord(r) { if (r.type === 'request_reserved') ac.abort(); } });
  const result = await f.run({ signal: ac.signal }); assert.equal(result.code, 'G0_COLLECTOR_CANCELLED'); assert.equal(f.toolCalls, 0);
});
test('already-cancelled own fixture performs no callback', async () => {
  const ac = new AbortController(); ac.abort(); const f = fixture(); await assert.rejects(f.run({ signal: ac.signal }), /G0_COLLECTOR_CANCELLED/); assert.deepEqual(f.events, []);
});
test('cancellation in the final health phase prevents a completed journal claim', async () => {
  const ac = new AbortController(), f = fixture({ onHealth(n) { if (n === 50) ac.abort(); } });
  const result = await f.run({ signal: ac.signal }); assert.equal(result.held, true); assert.equal(result.code, 'G0_COLLECTOR_CANCELLED'); assert.equal(f.records.some(r => r.type === 'completed'), false);
});
test('split assessment refuses phase reordering and holds', () => {
  const a = createControlledG0Assessment(readyPlan()); assert.throws(() => a.complete(frames()[0].healthAfter), /G0_ASSESSMENT_PHASE_INVALID/); assert.equal(a.status.held, true);
});
test('actual file journal is independently readable before each adapter call and blocks replay', async t => {
  const dir = await directory(t), f = fixture(); let healths = 0, tools = 0;
  const result = await f.run({ reserveJournal: metadata => createControlledG0Journal(dir, metadata), adapters: {
    async health() { const log = await readControlledG0Journal(dir); if (healths === 0) assert.equal(log.records.length, 0); else assert.ok(log.records.length > 0); return healths++ % 2 ? frames()[tools - 1].healthAfter : frames()[tools].healthBefore; },
    async callTool(request) { const log = await readControlledG0Journal(dir); assert.equal(log.records.at(-1).type, 'request_reserved'); assert.deepEqual(request, frames()[tools].request); return frames()[tools++].response; }
  }});
  assert.equal(result.held, false); const log = await readControlledG0Journal(dir); assert.equal(log.records.length, 76); assert.equal(log.records.at(-1).type, 'completed');
  const before = await readFile(log.path); const replay = await f.run({ reserveJournal: metadata => createControlledG0Journal(dir, metadata) });
  assert.equal(replay.held, true); assert.equal(f.healthCalls, 0); assert.equal(f.toolCalls, 0); assert.deepEqual(await readFile(log.path), before);
});
test('actual file journal preserves held prefix without untrusted response or cleanup', async t => {
  const dir = await directory(t), f = fixture({ unknownAt: 0 });
  const result = await f.run({ reserveJournal: metadata => createControlledG0Journal(dir, metadata) }); assert.equal(result.held, true);
  const log = await readControlledG0Journal(dir); assert.deepEqual(log.records.map(r => r.type), ['request_reserved', 'held']); assert.equal(f.healthCalls, 1); assert.equal(f.toolCalls, 1);
});
test('journal rejects changed bytes and truncated tail, without repairing them', async t => {
  const dir = await directory(t), p = readyPlan();
  const j = await createControlledG0Journal(dir, { buildId: p.candidateBuildId, projectName: p.controlledHostStartTarget.expectedProjectName, planObjectSha256: 'a'.repeat(64), preparedFileSha256: 'b'.repeat(64) });
  await j.record({ type: 'held', code: 'SYNTHETIC' }); await j.close(); const bytes = await readFile(j.path, 'utf8');
  const altered = bytes.replace('SYNTHETIC', 'ALTERED'); await writeFile(j.path, altered); await assert.rejects(readControlledG0Journal(dir), /G0_JOURNAL_CHAIN_INVALID/); assert.equal(await readFile(j.path, 'utf8'), altered);
  await writeFile(j.path, bytes.slice(0, -1)); await assert.rejects(readControlledG0Journal(dir), /G0_JOURNAL_TRUNCATED/); assert.equal(await readFile(j.path, 'utf8'), bytes.slice(0, -1));
});
test('journal rejects nonlocal or relative directories before filesystem lookup', async () => {
  const p = readyPlan(), metadata = { buildId: p.candidateBuildId, projectName: p.controlledHostStartTarget.expectedProjectName, planObjectSha256: 'a'.repeat(64), preparedFileSha256: 'b'.repeat(64) };
  for (const path of ['relative', '\\\\host\\share', 'https://example.invalid', 'C:/fixture:stream']) await assert.rejects(createControlledG0Journal(path, metadata), { message: 'G0_JOURNAL_DIRECTORY_INVALID' });
});
test('actual FileHandle.sync returns for header and each journal record', async t => {
  const dir = await directory(t), probe = await open(join(dir, 'owned-probe.bin'), 'wx');
  const prototype = Object.getPrototypeOf(probe), descriptor = Object.getOwnPropertyDescriptor(prototype, 'sync');
  assert.equal(typeof descriptor?.value, 'function'); let syncCalls = 0;
  Object.defineProperty(prototype, 'sync', { ...descriptor, value: async function (...args) { const r = await descriptor.value.apply(this, args); syncCalls++; return r; } });
  try {
    const p = readyPlan(), j = await createControlledG0Journal(dir, { buildId: p.candidateBuildId, projectName: p.controlledHostStartTarget.expectedProjectName, planObjectSha256: 'a'.repeat(64), preparedFileSha256: 'b'.repeat(64) });
    try { assert.equal(syncCalls, 1); await j.record({ type: 'held', code: 'SYNTHETIC' }); assert.equal(syncCalls, 2); }
    finally { await j.close(); }
    assert.equal((await readControlledG0Journal(dir)).records.length, 1);
  } finally { Object.defineProperty(prototype, 'sync', descriptor); await probe.close(); }
});
test('journal metadata never coerces an object to a project name', async () => {
  const p = readyPlan(); let coerced = 0;
  await assert.rejects(createControlledG0Journal('relative', { buildId: p.candidateBuildId, projectName: { toString() { coerced++; return 'MCP TEST SYNTHETIC'; } }, planObjectSha256: 'a'.repeat(64), preparedFileSha256: 'b'.repeat(64) }), /G0_JOURNAL_METADATA_INVALID/);
  assert.equal(coerced, 0);
});
