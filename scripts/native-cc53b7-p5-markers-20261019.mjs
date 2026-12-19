import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { nativeSession } from './cc53b7-native-session-20261019.mjs';
assert.deepEqual(process.argv.slice(2), ['--run']);
const prior = (await readFile(new URL('../docs/CC53B7_P3_KNOWN_ARM_COMPLETION_20261019.jsonl', import.meta.url), 'utf8')).trim().split('\n').map(JSON.parse).at(-1);
assert.equal(prior.type, 'completed'); assert.equal(prior.ownArm, false);
const entries = [{ name: 'Intro', positionBeats: 0 }, { name: 'Break', positionBeats: 32 }, { name: 'Drop', positionBeats: 48 }, { name: 'Outro', positionBeats: 112 }];
const sort = rows => rows.map(({ name, positionBeats }) => ({ name, positionBeats })).sort((a, b) => a.positionBeats - b.positionBeats || a.name.localeCompare(b.name));
const s = await nativeSession({ journal: new URL('../docs/CC53B7_P5_MARKERS_NATIVE_ATTEMPT_20261019.jsonl', import.meta.url), label: 'cc53b7-own-p5-markers',
  allowedTools: ['bitwig_api_read', 'bitwig_get_track_bank_window', 'bitwig_cue_markers', 'bitwig_nudge_transport', 'bitwig_transport', 'bitwig_create_cue_marker'], maxWrites: 8 });
try {
  await s.connect();
  const initial = [];
  async function markers() {
    const r = s.verified(await s.call('bitwig_cue_markers', { request: { action: 'window' } }));
    assert.equal(r.markerRowsVerified, true); assert.equal(r.actual.complete, true); assert.equal(r.actual.offset, 0);
    assert.equal(r.markerRows.length, r.actual.totalCount); return r;
  }
  async function transport(expected) {
    const r = s.verified(await s.call('bitwig_nudge_transport', { request: { action: 'state' } }));
    for (const k of ['transport.isPlaying', 'transport.isArrangerRecordEnabled', 'transport.isArrangerAutomationWriteEnabled', 'transport.isClipLauncherAutomationWriteEnabled']) assert.equal(r.actual[k], false);
    assert.equal(r.actual['transport.playPosition'], r.actual['transport.getPosition']);
    if (expected !== undefined) assert.equal(r.actual['transport.playPosition'], expected);
    return r;
  }
  for (let pass = 0; pass < 2; pass++) initial.push(await markers());
  assert.deepEqual(initial[0].markerRows, initial[1].markerRows);
  assert.ok(initial[1].actual.totalCount + entries.length <= initial[1].actual.capacity);
  assert.equal(entries.some(e => initial[1].markerRows.some(m => m.positionBeats === e.positionBeats || m.name === e.name)), false);
  await transport(); await transport();
  await s.record({ type: 'bounded_marker_plan', entries, preserveExisting: initial[1].markerRows, maxSemanticToolWrites: 8,
    maxNativeMutationPhases: 12, internalNamedCreatePhases: ['create', 'rename'], restoreTransportAfterwards: false });
  let wanted = sort(initial[1].markerRows);
  for (const entry of entries) {
    const current = await transport();
    if (current.actual['transport.playPosition'] !== entry.positionBeats) await s.write('bitwig_transport', { action: 'position', value: entry.positionBeats });
    await transport(entry.positionBeats);
    const t = await transport(entry.positionBeats);
    assert.deepEqual((await markers()).markerRows, wanted);
    const m = await markers(); assert.deepEqual(m.markerRows, wanted);
    const created = await s.write('bitwig_create_cue_marker', { expectedScope: s.scope, markerContext: m.actual.context,
      transportContext: t.actual.context, expectedPositionBeats: entry.positionBeats, name: entry.name,
      confirm: true, acknowledgeNoAutomaticRollback: true, acknowledgeUnverifiedMarkerIdentity: true });
    wanted = sort([...wanted, entry]);
    assert.equal(created.namedMarkerVerified, true); assert.deepEqual(sort(created.markerRows), wanted);
    for (let pass = 0; pass < 2; pass++) { assert.deepEqual(sort((await markers()).markerRows), wanted); await transport(entry.positionBeats); }
    await s.record({ type: 'named_marker_double_readback_verified', marker: entry, existingRowsPreserved: true });
  }
  const w = s.verified(await s.call('bitwig_get_track_bank_window', { scope: 'tracks', includeItems: true, profile: 'track', rowFreshness: 'stableGetters' })).actual;
  const own = w.items.find(t => t.id === prior.ownTrackId); assert.equal(own.mute, true); assert.equal(own.arm, false);
  await s.guards();
  const result = { status: 'P5_FOUR_NAMED_NATIVE_CUE_MARKERS_DOUBLE_READBACK_VERIFIED', markers: entries,
    allMarkerRows: wanted, transportPositionBeats: 112, existingRowsPreserved: true,
    persistentMarkerIdentityVerified: false, persistenceVerified: false, arrangerPlacementVerified: false, audioVerified: false, ...s.counts };
  await s.complete(result); console.log(JSON.stringify(result));
} catch (error) {
  await s.record({ type: 'local_or_native_failure', errorClass: error?.constructor?.name, errorCode: error?.code ?? null });
  await s.hold(); console.log(JSON.stringify({ status: 'P5_MARKERS_NATIVE_SCOPE_HELD', ...s.counts })); process.exitCode = 1;
}
