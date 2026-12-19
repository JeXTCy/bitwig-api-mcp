import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { assessRecordedP3 } from '../scripts/cc53b7-p3-recorded-classification-20261019.mjs';
const original = (await readFile(new URL('../docs/CC53B7_P3_INSTRUMENT_NATIVE_ATTEMPT_20261019.jsonl', import.meta.url), 'utf8')).trim().split('\n').map(JSON.parse);
test('actual captured lower-case instrument is a local validator mismatch; no write replay', () => {
  const a = assessRecordedP3(original);
  assert.equal(a.nativeUnknownFound, false);
  assert.equal(a.retryInsertionAllowed, false);
  assert.equal(a.freshNativeStateVerified, false);
});
for (const [name, mutate] of [
  ['missing native receipt', r => r.splice(2, 1)],
  ['native UNKNOWN', r => { r.find(x => x.type === 'response_received').result.executionUnknown = true; }],
  ['executed null', r => { r.find(x => x.type === 'response_received').result.executed = null; }],
  ['unconfirmed receipt', r => r.push({ type: 'unconfirmed_receipt' })],
  ['another device class', r => { r.at(-2).result.devices[0].type = 'audio-effect'; }],
  ['wrong target', r => { r.at(-2).result.trackId = 'other'; }],
  ['second semantic write', r => { r.find(x => x.type === 'request_reserved').semanticWrite = true; }],
  ['unverified insertion', r => { r.find(x => x.type === 'response_received' && x.ordinal === 17).result.receipts[0].result.state = 'READBACK_MISMATCH'; }]
]) test(`reject ${name}`, () => { const r = structuredClone(original); mutate(r); assert.throws(() => assessRecordedP3(r)); });
