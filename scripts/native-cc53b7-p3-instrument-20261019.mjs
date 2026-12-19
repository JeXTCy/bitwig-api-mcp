// Historical attempt journal is exclusive and terminal. Never replay its insert.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { nativeSession } from './cc53b7-native-session-20261019.mjs';
assert.deepEqual(process.argv.slice(2), ['--run']);
const previous = (await readFile(new URL('../docs/CC53B7_P1_NATIVE_ATTEMPT_20261019.jsonl', import.meta.url), 'utf8')).trimEnd().split('\n').map(JSON.parse).at(-1);
assert.equal(previous.type, 'completed');
const id = previous.ownTrackId, track = { id };
const plan = JSON.parse(await readFile(new URL('../docs/MUSIC_MVP_INSTRUMENT_GROUP_PREPARED_PLAN_20261018.json', import.meta.url), 'utf8'));
const source = plan.candidates.Polysynth.source;
assert.equal(createHash('sha256').update(await readFile(source.path)).digest('hex'), source.expectedSha256);
const session = await nativeSession({ journal: new URL('../docs/CC53B7_P3_INSTRUMENT_NATIVE_ATTEMPT_20261019.jsonl', import.meta.url),
  label: 'cc53b7-own-p3-instrument', allowedTools: ['bitwig_api_read','bitwig_list_devices','bitwig_list_device_parameters','bitwig_insert_device','bitwig_set_track_property','bitwig_get_track_bank_window'], maxWrites: 2 });
try {
  await session.connect();
  const window = session.verified(await session.call('bitwig_get_track_bank_window', { scope: 'tracks', includeItems: true, profile: 'track', rowFreshness: 'stableGetters' })).actual;
  const own = window.items.find(t => t.id === id); assert.ok(own); assert.equal(own.mute, true); assert.equal(own.arm, false);
  const before = session.verified(await session.call('bitwig_list_devices', { track })); assert.equal(before.count, 0);
  const inserted = await session.write('bitwig_insert_device', { track, source, expectedDeviceName: 'Polysynth', confirm: true });
  assert.equal(inserted.trackId, id); assert.equal(inserted.device.name, 'Polysynth');
  let device;
  for (let pass = 0; pass < 2; pass++) {
    const after = session.verified(await session.call('bitwig_list_devices', { track }));
    assert.equal(after.count, 1); assert.equal(after.devices.length, 1); device = after.devices[0]; assert.equal(device.name, 'Polysynth');
    assert.equal(device.type, 'instrument');
  }
  const parameters = session.verified(await session.call('bitwig_list_device_parameters', { track, device: { id: device.id } }));
  await session.record({ type: 'instrument_parameters_observed', deviceId: device.id, result: parameters });
  const current = session.verified(await session.call('bitwig_get_track_bank_window', { scope: 'tracks', includeItems: true, profile: 'track', rowFreshness: 'stableGetters' })).actual;
  assert.equal(current.items.find(t => t.id === id).mute, true);
  if (current.items.find(t => t.id === id).arm === true) {
    await session.write('bitwig_set_track_property', { track, property: 'arm', value: false, confirm: true });
    for (let pass = 0; pass < 2; pass++) {
      const w = session.verified(await session.call('bitwig_get_track_bank_window', { scope: 'tracks', includeItems: true, profile: 'track', rowFreshness: 'stableGetters' })).actual;
      assert.equal(w.items.find(t => t.id === id).arm, false); assert.equal(w.items.find(t => t.id === id).mute, true);
    }
  }
  await session.guards();
  const result = { status: 'P3_POLYSYNTH_NATIVE_INSERT_CLASSIFICATION_AND_PARAMETERS_READ_VERIFIED', trackId: id, deviceId: device.id,
    deviceName: device.name, deviceType: device.type, sourceSha256: source.expectedSha256, sourceBytesConsumedByBitwigVerified: false,
    nativeInsertionVerified: true, instrumentClassificationVerified: true, parameterReadObserved: true, audioVerified: false, persistenceVerified: false, ...session.counts };
  await session.complete(result); console.log(JSON.stringify(result));
} catch (error) { await session.record({ type: 'local_or_native_failure', errorClass: error?.constructor?.name, errorCode: error?.code ?? null }); await session.hold(); console.log(JSON.stringify({ status: 'P3_NATIVE_SCOPE_HELD_NO_RETRY_NO_CLEANUP', ...session.counts })); process.exitCode = 1; }
