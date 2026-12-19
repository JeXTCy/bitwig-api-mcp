import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, mkdtemp, rm, realpath, writeFile } from 'node:fs/promises';
import { join, dirname, basename, resolve } from 'node:path';
import { assessControlledG0JournalRecords, verifyControlledG0Journal } from '../scripts/controlled-g0-journal-readback-20261019.mjs';
import { createControlledG0Journal } from '../scripts/controlled-g0-attempt-journal-20261019.mjs';
import { collectControlledG0 } from '../scripts/controlled-g0-collector-20261019.mjs';
import { createControlledG0Assessment } from '../scripts/controlled-g0-assessment-20261019.mjs';
import { readyPlan, frames } from './controlled-g0-fixture-20261019.mjs';
import { withOfflineHostImportGuards } from '../scripts/check-controlled-host-entry-20261019.mjs';
const sha = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
function fixture() {
  const plan = readyPlan(), transcript = frames(), assessment = createControlledG0Assessment(plan);
  const records = [];
  for (let i = 0; i < transcript.length; i++) {
    const frame = transcript[i]; assessment.accept(frame);
    records.push({ type: 'request_reserved', ordinal: i + 1, request: frame.request, healthBefore: frame.healthBefore },
      { type: 'response_checked', ordinal: i + 1, requestId: frame.response.structuredContent.requestId },
      { type: 'sample_accepted', ordinal: i + 1, ...frame });
  }
  records.push({ type: 'completed', summary: assessment.finish() });
  const header = { type: 'attempt_reserved', formatVersion: 1, attemptId: '40000000-0000-4000-8000-000000000001',
    metadata: { buildId: plan.candidateBuildId, projectName: plan.controlledHostStartTarget.expectedProjectName,
      planObjectSha256: sha(plan), preparedFileSha256: plan.controlledHostStartTarget.sha256 }, nativeG0Passed: false, writeAuthorizationGranted: false };
  return { plan, journal: { header, records } };
}
test('complete records replay purely without claiming file chain or native provenance', async () => {
  const { attempts, value } = await withOfflineHostImportGuards(() => {
    const f = fixture(), before = structuredClone(f), result = assessControlledG0JournalRecords(f.plan, f.journal);
    assert.deepEqual(f, before); return result;
  });
  assert.deepEqual(attempts, []); assert.equal(value.samples, 25); assert.equal(value.transcriptConsistent, true);
  for (const key of ['byteChainVerified', 'journalReadbackVerified', 'nativeProvenanceVerified', 'nativeG0Passed', 'writeAuthorizationGranted', 'activeProjectFileVerified']) assert.equal(value[key], false);
});
for (const [name, mutate, code] of [
  ['header native permission', f => { f.journal.header.writeAuthorizationGranted = true; }, 'HEADER_INVALID'],
  ['header unexpected metadata', f => { f.journal.header.extra = 'SYNTHETIC_PRIVATE'; }, 'HEADER_INVALID'],
  ['wrong target file hash', f => { f.journal.header.metadata.preparedFileSha256 = 'b'.repeat(64); }, 'PLAN_OR_TARGET_MISMATCH'],
  ['plan changed since reservation', f => { f.plan.testOnlyField = 1; }, 'PLAN_OR_TARGET_MISMATCH'],
  ['missing record', f => { f.journal.records.splice(1, 1); }, 'NOT_COMPLETED'],
  ['extra completion', f => { f.journal.records.push(f.journal.records.at(-1)); }, 'NOT_COMPLETED'],
  ['held final record', f => { f.journal.records[75] = { type: 'held' }; }, 'NOT_COMPLETED'],
  ['swapped response and sample', f => { [f.journal.records[1], f.journal.records[2]] = [f.journal.records[2], f.journal.records[1]]; }, 'RECORD_SEQUENCE_INVALID'],
  ['reused ordinal', f => { f.journal.records[4].ordinal = 1; }, 'RECORD_SEQUENCE_INVALID'],
  ['mismatched checked response id', f => { f.journal.records[1].requestId = '30000000-0000-4000-8000-ffffffffffff'; }, 'WITNESS_DISAGREES'],
  ['reservation health differs', f => { f.journal.records[0].healthBefore = structuredClone(f.journal.records[0].healthBefore); f.journal.records[0].healthBefore.bridgeLifecycle.generation = 2; }, 'WITNESS_DISAGREES'],
  ['sample setter substitution', f => { f.journal.records[2].request = { name: 'bitwig_invoke_action', arguments: {} }; }, 'WITNESS_DISAGREES'],
  ['unknown response', f => { f.journal.records[2].response.structuredContent.executed = null; }, 'SAMPLE_REJECTED'],
  ['second-pass root changed', f => { f.journal.records[50].response.structuredContent.value = 'OTHER_ROOT'; }, 'SAMPLE_REJECTED'],
  ['summary native success invented', f => { f.journal.records[75].summary.nativeG0Passed = true; }, 'COMPLETION_DISAGREES'],
  ['extra raw sdk data', f => { f.journal.records[2].response.extra = 'SYNTHETIC_PRIVATE'; }, 'WITNESS_DISAGREES']
]) test(name + ' cannot produce a confirmed transcript', () => {
  const f = fixture(); mutate(f);
  assert.throws(() => assessControlledG0JournalRecords(f.plan, f.journal), { message: 'G0_READBACK_' + code });
});
test('unconfirmed plan rejects before attempting to open a local file', async () => {
  const f = fixture(); f.plan.personalWorkReadyConfirmed = false;
  await assert.rejects(verifyControlledG0Journal('THIS_DIRECTORY_IS_NEVER_OPENED', f.plan), /NATIVE_TEST_READY_CONFIRMATION_MISSING/);
});
test('actual collector file is reread independently; corruption never repaired', async t => {
  const parent = await realpath(resolve('logs')), dir = await mkdtemp(join(parent, 'g0-readback-fixture-'));
  t.after(async () => { assert.equal(dirname(resolve(dir)), parent); assert.ok(basename(dir).startsWith('g0-readback-fixture-')); assert.equal(await realpath(dir), resolve(dir)); await rm(dir, { recursive: true }); });
  const plan = readyPlan(), transcript = frames(); let tools = 0, health = 0;
  const { value: result, attempts } = await withOfflineHostImportGuards(() => collectControlledG0({ plan,
    adapters: { async health() { health++; return transcript[0].healthBefore; }, async callTool(request) { const f = transcript[tools++]; assert.deepEqual(request, f.request); return f.response; } },
    reserveJournal: metadata => createControlledG0Journal(dir, metadata) }));
  assert.deepEqual(attempts, []); assert.equal(result.held, false); assert.equal(tools, 25); assert.equal(health, 50);
  const file = join(dir, 'controlled-g0-attempt.jsonl'), before = await readFile(file);
  const r = await verifyControlledG0Journal(dir, plan);
  assert.equal(r.journalReadbackVerified, true); assert.equal(r.byteChainVerified, true); assert.equal(r.nativeG0Passed, false);
  assert.equal(r.nativeProvenanceVerified, false); assert.deepEqual(await readFile(file), before);
  const corrupted = before.toString().replace('sample_accepted', 'sample_altered'); await writeFile(file, corrupted);
  await assert.rejects(verifyControlledG0Journal(dir, plan), /G0_JOURNAL_CHAIN_INVALID/);
  assert.equal(await readFile(file, 'utf8'), corrupted);
});
