import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { nativeSession } from './cc53b7-native-session-20261019.mjs';
assert.deepEqual(process.argv.slice(2), ['--run']);
const load = async p => (await readFile(new URL('../' + p, import.meta.url), 'utf8')).trim().split('\n').map(JSON.parse);
const original = await load('docs/CC53B7_P3_INSTRUMENT_NATIVE_ATTEMPT_20261019.jsonl');
const observed = await load('docs/CC53B7_P3_READONLY_RECONCILIATION_20261019.jsonl');
assert.equal(observed.at(-1).type, 'held');
assert.equal(observed.some(x => x.type === 'unconfirmed_receipt'), false);
assert.equal(observed.filter(x => x.type === 'request_reserved' && x.semanticWrite).length, 0);
const baseline = original.find(x => x.type === 'response_received' && x.result.actual?.items).result.actual;
const recordedWindow = observed.find(x => x.type === 'response_received' && x.result.actual?.items).result.actual;
const id = '4aec314e-4412-48b0-9f62-71366aa52aaa', track = { id };
const fields = ['id', 'name', 'exists', 'mute', 'arm', 'solo', 'volume', 'pan'];
function checkWindow(w, arm) {
  assert.equal(w.count, baseline.count); assert.equal(w.items.length, baseline.items.length);
  for (const old of baseline.items) {
    const row = w.items.find(t => t.id === old.id); assert.ok(row);
    for (const field of fields) assert.deepEqual(row[field], old.id === id && field === 'arm' ? arm : old[field]);
  }
  const own = w.items.find(t => t.id === id); assert.equal(own.mute, true); assert.equal(own.arm, arm);
}
checkWindow(recordedWindow, true);
const resolution = {
  timestamp: new Date().toISOString(), status: 'KNOWN_OWN_SELECTION_ARM_EFFECT_ONLY_SEPARATE_BOUNDED_COMPLETION',
  nativeUnknown: false, previousHeldJournalsRemainTerminal: true, previousWriteReplay: false,
  ownTrackId: id, onlyRecordedTrackFieldChange: { field: 'arm', before: false, after: true },
  authority: 'Current autonomous own TEST native authorization; original P3 explicitly budgeted one own disarm for known selection arm effect.',
  maxAdditionalSemanticWrites: 1, semanticAction: 'Own muted track arm=false after device/parameter reads, followed by two independent full track-window reads.',
  noUnknownUndoResetOrCleanup: true, priorJournals: []
};
for (const path of ['docs/CC53B7_P3_INSTRUMENT_NATIVE_ATTEMPT_20261019.jsonl', 'docs/CC53B7_P3_READONLY_RECONCILIATION_20261019.jsonl']) resolution.priorJournals.push({ path, sha256: createHash('sha256').update(await readFile(new URL('../' + path, import.meta.url))).digest('hex') });
await writeFile(new URL('../docs/CC53B7_P3_KNOWN_ARM_COMPLETION_PLAN_20261019.json', import.meta.url), JSON.stringify(resolution, null, 2) + '\n', { flag: 'wx' });
const s = await nativeSession({ journal: new URL('../docs/CC53B7_P3_KNOWN_ARM_COMPLETION_20261019.jsonl', import.meta.url),
  label: 'cc53b7-own-p3-known-arm-completion', allowedTools: ['bitwig_api_read', 'bitwig_get_track_bank_window', 'bitwig_list_devices', 'bitwig_list_device_parameters', 'bitwig_set_track_property'], maxWrites: 1 });
try {
  await s.connect();
  for (let pass = 0; pass < 2; pass++) checkWindow(s.verified(await s.call('bitwig_get_track_bank_window', { scope: 'tracks', includeItems: true, profile: 'track', rowFreshness: 'stableGetters' })).actual, true);
  const inventories = [];
  for (let pass = 0; pass < 2; pass++) {
    const d = s.verified(await s.call('bitwig_list_devices', { track }));
    assert.equal(d.count, 1); assert.equal(d.devices.length, 1); assert.equal(d.devices[0].id, id + '/device/0');
    assert.equal(d.devices[0].name, 'Polysynth'); assert.equal(d.devices[0].type, 'instrument'); inventories.push(d.devices);
  }
  assert.deepEqual(inventories[0], inventories[1]);
  const parameterReads = [];
  for (let pass = 0; pass < 2; pass++) parameterReads.push(s.verified(await s.call('bitwig_list_device_parameters', { track, device: { id: id + '/device/0' } })));
  await s.record({ type: 'parameter_reads_observed', results: parameterReads });
  for (let pass = 0; pass < 2; pass++) checkWindow(s.verified(await s.call('bitwig_get_track_bank_window', { scope: 'tracks', includeItems: true, profile: 'track', rowFreshness: 'stableGetters' })).actual, true);
  await s.write('bitwig_set_track_property', { track, property: 'arm', value: false, confirm: true });
  for (let pass = 0; pass < 2; pass++) checkWindow(s.verified(await s.call('bitwig_get_track_bank_window', { scope: 'tracks', includeItems: true, profile: 'track', rowFreshness: 'stableGetters' })).actual, false);
  await s.guards();
  const result = { status: 'P3_POLYSYNTH_INSERT_CLASSIFICATION_PARAMETER_READS_AND_KNOWN_ARM_COMPLETED',
    nativeInsertionVerified: true, sourceBytesConsumedByBitwigVerified: false, instrumentClassificationVerified: true,
    parameterReadObserved: true, ownTrackId: id, ownMute: true, ownArm: false,
    preexistingTracksPreserved: true, originalInsertNotRepeated: true, originalHeldJournalsPreserved: true,
    audioVerified: false, persistenceVerified: false, ...s.counts };
  await s.complete(result); console.log(JSON.stringify(result));
} catch (error) {
  await s.record({ type: 'local_or_native_failure', errorClass: error?.constructor?.name, errorCode: error?.code ?? null });
  await s.hold(); console.log(JSON.stringify({ status: 'P3_KNOWN_ARM_COMPLETION_HELD', ...s.counts })); process.exitCode = 1;
}
