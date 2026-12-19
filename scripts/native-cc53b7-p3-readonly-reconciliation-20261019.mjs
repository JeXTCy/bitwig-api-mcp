import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { assessRecordedP3 } from './cc53b7-p3-recorded-classification-20261019.mjs';
import { nativeSession } from './cc53b7-native-session-20261019.mjs';
assert.deepEqual(process.argv.slice(2), ['--run']);
const proof = JSON.parse(await readFile(new URL('../docs/CC53B7_P3_LOCAL_VALIDATOR_ASSESSMENT_20261019.json', import.meta.url), 'utf8'));
const recorded = await readFile(new URL('../docs/CC53B7_P3_INSTRUMENT_NATIVE_ATTEMPT_20261019.jsonl', import.meta.url));
assert.equal(createHash('sha256').update(recorded).digest('hex'), proof.journalSha256);
const assessed = assessRecordedP3(recorded.toString().trim().split('\n').map(JSON.parse));
const track = { id: assessed.trackId };
const s = await nativeSession({ journal: new URL('../docs/CC53B7_P3_READONLY_RECONCILIATION_20261019.jsonl', import.meta.url),
  label: 'cc53b7-own-p3-readonly-reconciliation', allowedTools: ['bitwig_api_read', 'bitwig_get_track_bank_window', 'bitwig_list_devices', 'bitwig_list_device_parameters'], maxWrites: 0 });
try {
  await s.connect();
  const windows = [], inventories = [];
  for (let pass = 0; pass < 2; pass++) {
    const w = s.verified(await s.call('bitwig_get_track_bank_window', { scope: 'tracks', includeItems: true, profile: 'track', rowFreshness: 'stableGetters' })).actual;
    const own = w.items.find(t => t.id === track.id); assert.ok(own); assert.equal(own.mute, true); assert.equal(own.arm, false);
    windows.push(w.items.map(t => ({ id: t.id, name: t.name, mute: t.mute, arm: t.arm })));
    const d = s.verified(await s.call('bitwig_list_devices', { track })); assert.equal(d.count, 1); assert.equal(d.devices.length, 1);
    assert.equal(d.devices[0].id, assessed.deviceId); assert.equal(d.devices[0].name, 'Polysynth'); assert.equal(d.devices[0].type, 'instrument');
    inventories.push(d.devices);
  }
  assert.deepEqual(windows[0], windows[1]); assert.deepEqual(inventories[0], inventories[1]);
  const parameters = s.verified(await s.call('bitwig_list_device_parameters', { track, device: { id: assessed.deviceId } }));
  await s.record({ type: 'parameter_read_observed', result: parameters });
  await s.guards();
  const result = { status: 'P3_EXISTING_POLYSYNTH_READONLY_RECONCILED', trackId: track.id, deviceId: assessed.deviceId,
    instrumentClassificationVerified: true, ownTrackMute: true, ownTrackArm: false, parameterReadObserved: true,
    originalInsertNotRepeated: true, originalHeldJournalUnchanged: true, audioVerified: false, persistenceVerified: false, ...s.counts };
  await s.complete(result); console.log(JSON.stringify(result));
} catch (error) {
  await s.record({ type: 'local_or_native_failure', errorClass: error?.constructor?.name, errorCode: error?.code ?? null });
  await s.hold(); console.log(JSON.stringify({ status: 'P3_RECONCILIATION_HELD', ...s.counts })); process.exitCode = 1;
}
