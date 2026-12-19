import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createControlledG0Assessment } from '../scripts/controlled-g0-assessment-20261019.mjs';
import { planBytes, deniedPlan, readyPlan, frames } from './controlled-g0-fixture-20261019.mjs';
test('current actual plan fails before accepting any transcript; file bytes unchanged', async () => {
  assert.equal(deniedPlan.personalWorkReadyConfirmed, false);
  assert.throws(() => createControlledG0Assessment(deniedPlan), /NATIVE_TEST_READY_CONFIRMATION_MISSING/);
  assert.deepEqual(await readFile(new URL('../docs/MUSIC_MVP_NATIVE_ACCEPTANCE_PLAN_20261018.json', import.meta.url)), planBytes);
});
test('complete synthetic formats accept only bounded sampled evidence, never native G0 or write permission', () => {
  const assessment = createControlledG0Assessment(readyPlan());
  for (const frame of frames()) assessment.accept(frame);
  const r = assessment.finish();
  assert.equal(r.samples, 25); assert.equal(r.acceptedBoundedTranscript, true);
  for (const key of ['nativeG0Passed', 'writeAuthorizationGranted', 'activeProjectFileVerified', 'completeTrackInventoryVerified', 'atomicSnapshot']) assert.equal(r[key], false);
});
const faults = [
  ['wrong request', 0, f => { f.request.name = 'bitwig_bind_note_clip'; }],
  ['unknown getter', 0, f => { f.response.structuredContent.executionUnknown = true; }],
  ['explicit null execution', 13, f => { f.response.structuredContent.executed = null; }],
  ['string execution flag', 0, f => { f.response.structuredContent.executionUnknown = 'false'; }],
  ['numeric executed field', 13, f => { f.response.structuredContent.executed = 0; }],
  ['nested guard uncertainty', 0, f => { f.response.structuredContent.bindingContextReadEvidence = { executed: null }; }],
  ['malformed nested guard receipt', 0, f => { f.response.structuredContent.bindingContextReadEvidence = 'unknown'; }],
  ['SDK error', 0, f => { f.response.isError = true; }],
  ['missing result', 0, f => { delete f.response.structuredContent; }],
  ['missing response ID', 0, f => { delete f.response.structuredContent.requestId; }],
  ['reused response ID', 14, f => { f.response.structuredContent.requestId = '30000000-0000-4000-8000-000000000000'; }],
  ['wrong getter target', 0, f => { f.response.structuredContent.target = 'project.isModified'; }],
  ['unobserved root', 2, f => { f.response.structuredContent.observedRevision = 0; }],
  ['foreign project', 1, f => { f.response.structuredContent.value = 'New 1'; }],
  ['active transport', 3, f => { f.response.structuredContent.value = true; }],
  ['lost connection', 0, f => { f.healthBefore.bitwigConnected = false; }],
  ['wrong build', 0, f => { f.healthBefore.state.buildId = 'b'.repeat(64); }],
  ['post-call instance switch', 0, f => { f.healthAfter.state.extensionInstanceId = '20000000-0000-4000-8000-000000000002'; }],
  ['scope epoch changed', 7, f => { f.healthBefore.bridgeLifecycle.scopeGeneration = 1; }],
  ['connection generation changed', 7, f => { f.healthBefore.bridgeLifecycle.generation = 2; }],
  ['quarantined host', 0, f => { f.healthBefore.nativeSafety.quarantined = true; }],
  ['pending native command', 0, f => { f.healthBefore.bridgeLifecycle.pending = 1; }],
  ['local-only capabilities', 11, f => { f.response.structuredContent.runtime.verified = false; }],
  ['wrong native API', 11, f => { f.response.structuredContent.runtime.data.apiVersion = 24; }],
  ['empty native bindings', 11, f => { const p = f.response.structuredContent.runtime.data.bindingPage; p.bindings = []; p.returnedBindings = 0; }],
  ['unavailable transport binding', 11, f => { f.response.structuredContent.runtime.data.bindingPage.bindings[0].scopeAvailableAtRead = false; }],
  ['bank arm conflict', 12, f => { f.response.structuredContent.actual.items[0].arm = true; }],
  ['bank wrong root', 12, f => { f.response.structuredContent.actual.projectRootId = 'other-root'; }],
  ['bank duplicate IDs', 12, f => { const a = f.response.structuredContent.actual; a.count = 2; a.items.push({ ...a.items[0], windowIndex: 1, bankIndex: 1 }); }],
  ['bank one pass', 12, f => { f.response.structuredContent.getterPasses = 1; }],
  ['bank attempted scrolling', 12, f => { f.response.structuredContent.action = 'scroll'; }],
  ['empty action catalog', 13, f => { f.response.structuredContent.data = []; }],
  ['root revision ABA', 16, f => { f.response.structuredContent.observedRevision = 3; }],
  ['root ID changed', 16, f => { f.response.structuredContent.value = 'other-root'; }],
  ['cursor arm changed', 24, f => { f.response.structuredContent.value = true; }],
  ['context changed', 24, f => { f.response.structuredContent.context = 'new-context'; }]
];
for (const [name, at, alter] of faults) test(name + ' holds permanently without accepting follow-up samples', () => {
  const assessment = createControlledG0Assessment(readyPlan()), transcript = frames();
  for (let i = 0; i < at; i++) assessment.accept(transcript[i]);
  alter(transcript[at]);
  assert.throws(() => assessment.accept(transcript[at]), /^Error: G0_/);
  assert.equal(assessment.status.held, true); assert.equal(assessment.status.acceptedSamples, at);
  assert.throws(() => assessment.accept(frames()[at]), /G0_ASSESSMENT_HELD/);
  assert.throws(() => assessment.finish(), /G0_ASSESSMENT_HELD/);
});
test('partial transcript cannot finish or subsequently resume', () => {
  const assessment = createControlledG0Assessment(readyPlan()); assessment.accept(frames()[0]);
  assert.throws(() => assessment.finish(), /G0_TRANSCRIPT_INCOMPLETE/);
  assert.throws(() => assessment.accept(frames()[1]), /G0_ASSESSMENT_HELD/);
});
test('a narrow current window may pass without a complete inventory claim', () => {
  const assessment = createControlledG0Assessment(readyPlan()), transcript = frames();
  Object.assign(transcript[12].response.structuredContent.actual, { count: 100, offset: 99 });
  transcript[12].response.structuredContent.actual.items[0].bankIndex = 99;
  for (const frame of transcript) assessment.accept(frame);
  assert.equal(assessment.finish().completeTrackInventoryVerified, false);
});
test('foreign exception text cannot masquerade as an internal G0 error code', () => {
  const assessment = createControlledG0Assessment(readyPlan()), frame = frames()[0];
  Object.defineProperty(frame.response.structuredContent, 'executionUnknown', { get() { throw Error('G0_SYNTHETIC_PRIVATE_MARKER'); } });
  assert.throws(() => assessment.accept(frame), { message: 'G0_ASSESSMENT_INVALID' });
  assert.equal(assessment.status.held, true);
});
test('assessment preserves the supplied receipt bytes', () => {
  const assessment = createControlledG0Assessment(readyPlan()), transcript = frames(), before = JSON.stringify(transcript);
  for (const frame of transcript) assessment.accept(frame);
  assessment.finish(); assert.equal(JSON.stringify(transcript), before);
});
