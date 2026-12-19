import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assessOwnedMusicReceipt } from '../scripts/owned-music-receipt.mjs';
const rows = (await readFile(new URL('../docs/CC53B7_P1_NATIVE_ATTEMPT_20261019.jsonl', import.meta.url), 'utf8')).trim().split('\n').map(JSON.parse);
const notes = []; let request;
for (const row of rows) {
  if (row.type === 'request_reserved') request = row;
  if (row.type === 'response_received' && row.result?.receipts?.[0]?.result?.nativeCallEvidence?.untrackedMutationPossible) notes.push({
    response: { isError: false, structuredContent: row.result }, input: { tool: request.tool, args: request.arguments }
  });
}
test('historical note write/edit getter proofs retain the instrumentation gap without claiming fresh native success', () => {
  assert.equal(notes.length, 2);
  for (const n of notes) {
    const r = assessOwnedMusicReceipt(n.response, n.input);
    assert.equal(r.acceptedForIndependentTargetComparison, true); assert.equal(r.documentedNoteInstrumentationGap, true);
    assert.equal(r.completeMutationTrackingVerified, false); assert.equal(r.persistenceVerified, false); assert.equal(r.independentHarnessReadbackRequired, true);
  }
});
for (const [name, mutate] of [
  ['actual nested executionUnknown', n => { n.response.structuredContent.receipts[0].result.executionUnknown = true; }],
  ['executed null', n => { n.response.structuredContent.receipts[0].result.executed = null; }],
  ['readback mismatch', n => { n.response.structuredContent.receipts[0].result.state = 'READBACK_MISMATCH'; }],
  ['only one matching tick', n => { n.response.structuredContent.receipts[0].result.matchingReadTicks = 1; }],
  ['changed context', n => { n.response.structuredContent.receipts[0].result.contextUnchanged = false; }],
  ['unverified note result', n => { n.response.structuredContent.receipts[0].result.verified = false; }],
  ['truncated instrumentation', n => { n.response.structuredContent.receipts[0].result.nativeCallEvidence.effectsTruncated = true; }],
  ['Save masquerading as note telemetry', n => { n.input.args.steps[0].tool = 'bitwig_observe_assigned_project_save'; }],
  ['extra unknown receipt', n => { n.response.structuredContent.receipts.push({ result: { executed: null } }); }]
]) test('documented instrumentation gap never hides ' + name, () => {
  const n = structuredClone(notes[0]); mutate(n);
  assert.equal(assessOwnedMusicReceipt(n.response, n.input).acceptedForIndependentTargetComparison, false);
});
