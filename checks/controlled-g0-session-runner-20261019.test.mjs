import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { join, dirname, basename, resolve } from 'node:path';
import { readyPlan, frames } from './controlled-g0-fixture-20261019.mjs';
import { checkControlledG0OpenWitness, runControlledG0Session } from '../scripts/controlled-g0-session-runner-20261019.mjs';
import { createControlledG0Journal } from '../scripts/controlled-g0-attempt-journal-20261019.mjs';
import { verifyControlledG0Journal } from '../scripts/controlled-g0-journal-readback-20261019.mjs';
import { withOfflineHostImportGuards } from '../scripts/check-controlled-host-entry-20261019.mjs';
function evidence() {
  const plan = readyPlan(), now = Date.parse('2026-10-19T12:00:00Z');
  const host = { status: 'OWN_PROCESS_LISTENER_HTTP_BUILD_VERIFIED_NATIVE_G0_PENDING', identityAndHttpVerified: true,
    candidateBuildId: plan.candidateBuildId, pid: 500, processStartedAt: '2026-10-19T11:59:00Z' };
  const witness = { source: 'DIRECT_HUMAN_MESSAGE_IN_CURRENT_CHAT', decision: 'ONLY_PREPARED_OWN_TEST_OPEN',
    observedAt: '2026-10-19T11:59:30Z', personalProjectsOpen: false, ...plan.controlledHostStartTarget,
    hostPid: host.pid, hostStartedAt: host.processStartedAt };
  return { plan, witness, host, now };
}
test('human own-file report is distinct from independent file or native proof', () => {
  const f = evidence(), r = checkControlledG0OpenWitness(f.plan, f.witness, f.host, f.now);
  assert.equal(r.humanReportedOwnFile, true); assert.equal(r.activeFileIndependentlyVerified, false); assert.equal(r.nativePermissionGrantedByThisFunction, false);
});
function agentEvidence() {
  const f = evidence(); Object.assign(f.witness, { source: 'AGENT_COMPUTER_USE_WINDOW_OBSERVATION',
    decision: 'PREPARED_OWN_TEST_ACTIVE_NO_PERSONAL_TABS', openDialogFileValue: f.plan.controlledHostStartTarget.file,
    openActionConfirmed: true, observedWindowTitle: 'Bitwig Studio - ' + f.plan.controlledHostStartTarget.expectedProjectName,
    observedApp: 'process:C:\\Program Files\\Bitwig Studio\\bin\\BitwigStudioApp.exe',
    visibleProjectTabs: ['MCP TEST HISTORICAL UNCHANGED', f.plan.controlledHostStartTarget.expectedProjectName] }); return f;
}
test('actual agent observation is identified separately from human testimony', () => {
  const f = agentEvidence(), r = checkControlledG0OpenWitness(f.plan, f.witness, f.host, f.now);
  assert.equal(r.agentObservedOwnFile, true); assert.equal(r.humanReportedOwnFile, false);
  assert.equal(r.agentObservedNoPersonalTabs, true); assert.equal(r.activeFileIndependentlyVerified, false);
});
for (const [name, mutate] of [
  ['personal tab', f => f.witness.visibleProjectTabs.push('New 1')],
  ['wrong app', f => { f.witness.observedApp = 'OTHER'; }],
  ['wrong dialog path', f => { f.witness.openDialogFileValue += '.OTHER'; }],
  ['unconfirmed open action', f => { f.witness.openActionConfirmed = false; }],
  ['wrong active title', f => { f.witness.observedWindowTitle = 'OTHER'; }]
]) test('agent witness rejects ' + name, () => {
  const f = agentEvidence(); mutate(f);
  assert.throws(() => checkControlledG0OpenWitness(f.plan, f.witness, f.host, f.now), /G0_OWN_TEST_OPEN_WITNESS_NOT_CONFIRMED/);
});
for (const [name, mutate] of [
  ['missing witness', f => { f.witness = undefined; }],
  ['technical permission alone is not an open witness', f => { f.witness.decision = 'DO_IT_YOURSELF'; }],
  ['stale witness', f => { f.witness.observedAt = '2026-10-19T10:00:00Z'; }],
  ['future witness', f => { f.witness.observedAt = '2026-10-19T12:01:00Z'; }],
  ['personal tab present', f => { f.witness.personalProjectsOpen = true; }],
  ['personal tab status missing', f => { delete f.witness.personalProjectsOpen; }],
  ['wrong own path', f => { f.witness.file += '.other'; }],
  ['changed file hash', f => { f.witness.sha256 = 'b'.repeat(64); }],
  ['other host pid', f => { f.witness.hostPid++; }],
  ['other host creation', f => { f.witness.hostStartedAt = '2026-10-19T11:58:00Z'; }],
  ['host status uncertain', f => { f.host.identityAndHttpVerified = false; }],
  ['other host build', f => { f.host.candidateBuildId = 'a'.repeat(64); }],
  ['readiness denied', f => { f.plan.personalWorkReadyConfirmed = false; }]
]) test(name + ' rejects before every runtime or journal callback', async () => {
  const f = evidence(); mutate(f); let calls = 0; const forbidden = () => { calls++; throw Error('FORBIDDEN'); };
  await assert.rejects(runControlledG0Session({ ...f, adapters: { health: forbidden, callTool: forbidden },
    reserveJournal: forbidden, verifyJournal: forbidden, verifyFilesAfter: forbidden })); assert.equal(calls, 0);
});
async function setup(t, options = {}) {
  const parent = await realpath(resolve('logs')), dir = await mkdtemp(join(parent, 'g0-session-fixture-'));
  t.after(async () => { assert.equal(dirname(resolve(dir)), parent); assert.ok(basename(dir).startsWith('g0-session-fixture-')); assert.equal(await realpath(dir), resolve(dir)); await rm(dir, { recursive: true }); });
  const f = evidence(), transcript = frames(), counts = { health: 0, tools: 0, readbacks: 0, finalFiles: 0 };
  return { counts, async run() {
    return runControlledG0Session({ ...f, adapters: {
      async health() { counts.health++; return transcript[0].healthBefore; },
      async callTool() { const response = structuredClone(transcript[counts.tools++].response); if (options.unknown) response.structuredContent.executed = null; return response; }
    }, reserveJournal: m => createControlledG0Journal(dir, m),
    async verifyJournal(plan) { counts.readbacks++; if (options.readbackFailure) throw Error('SYNTHETIC_PRIVATE'); return verifyControlledG0Journal(dir, plan); },
    async verifyFilesAfter() { counts.finalFiles++; return !options.fileChanged; } });
  } };
}
test('full session composes collector durable journal and independent replay with no network', async t => {
  const f = await setup(t), { value: r, attempts } = await withOfflineHostImportGuards(() => f.run());
  assert.deepEqual(attempts, []); assert.equal(r.held, false); assert.equal(r.boundedTranscriptIndependentlyReadBack, true);
  assert.deepEqual(f.counts, { health: 50, tools: 25, readbacks: 1, finalFiles: 1 });
  assert.equal(r.nativeG0Passed, false); assert.equal(r.writeAuthorizationGranted, false); assert.equal(r.nativeProvenanceVerifiedByRunner, false);
});
test('unknown stops immediately without posthealth file replay or final-file callback', async t => {
  const f = await setup(t, { unknown: true }), r = await f.run(); assert.equal(r.held, true);
  assert.deepEqual(f.counts, { health: 1, tools: 1, readbacks: 0, finalFiles: 0 });
});
for (const option of ['readbackFailure', 'fileChanged']) test(option + ' preserves held status after bounded reads', async t => {
  const f = await setup(t, { [option]: true }), r = await f.run();
  assert.equal(r.held, true); assert.equal(r.code, 'G0_FINAL_FILE_EVIDENCE_NOT_CONFIRMED');
  assert.equal(r.nativeG0Passed, false); assert.equal(r.boundedTranscriptIndependentlyReadBack, false);
  assert.ok(!JSON.stringify(r).includes('SYNTHETIC_PRIVATE')); assert.equal(f.counts.tools, 25);
});
