// Bounded direct-SDK foundation test; OpenCode's separate model path is tested later.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { AjvJsonSchemaValidator } from '@modelcontextprotocol/sdk/validation/ajv';
import { ownedNativeSession } from './opencode-owned-native-session.mjs';
const root = resolve(import.meta.dirname, '..'), hash = b => createHash('sha256').update(b).digest('hex');
const name = 'MCP TEST Native Foundation 20261020';
const notesRequested = [60,64,67,72].map((pitch, i) => ({ channel: 0, step: i * 4, pitch, velocity: [96,80,88,72][i], duration: .25 }));
const instrument = JSON.parse(await readFile(resolve(root, 'docs/MUSIC_MVP_INSTRUMENT_GROUP_PREPARED_PLAN_20261018.json'), 'utf8')).candidates.Polysynth.source;
assert.equal(hash(await readFile(instrument.path)), instrument.expectedSha256);
const allowedTools = ['bitwig_api_read','bitwig_get_track_bank_window','bitwig_list_clips','bitwig_get_notes','bitwig_list_devices',
  'bitwig_create_track','bitwig_set_track_property','bitwig_insert_device','bitwig_create_note_clip','bitwig_set_notes','bitwig_edit_notes'];
if (process.argv[2] === '--check' && process.argv.length === 3) {
  const catalog = JSON.parse(await readFile(resolve(root, 'docs/SCOPE_TERMINAL_20261019_CONTRACTS.json'), 'utf8'));
  const ajv = new AjvJsonSchemaValidator(), id = 'a1111111-1111-4111-8111-111111111111';
  const examples = [
    ['bitwig_create_track',{ type: 'instrument', name, confirm: true }],
    ['bitwig_set_track_property',{ track: { id }, property: 'mute', value: true, confirm: true }],
    ['bitwig_set_track_property',{ track: { id }, property: 'arm', value: false, confirm: true }],
    ['bitwig_insert_device',{ track: { id }, source: instrument, expectedDeviceName: 'Polysynth', confirm: true }],
    ['bitwig_create_note_clip',{ track: { id }, sceneIndex: 0, lengthBeats: 4, confirm: true }],
    ['bitwig_set_notes',{ cursor: 'selection', context: 'SYNTHETIC_SCHEMA_CHECK_ONLY', notes: notesRequested, confirm: true }],
    ['bitwig_edit_notes',{ cursor: 'selection', context: 'SYNTHETIC_SCHEMA_CHECK_ONLY', confirm: true,
      notes: [{ channel: 0, step: 0, pitch: 60, expectedCurrent: { velocity: .5, duration: .25 }, changes: { duration: .125 } }] }]
  ];
  for (const [tool, args] of examples) assert.equal(ajv.getValidator(catalog.tools.find(t => t.name === tool).inputSchema)(args).valid, true, tool);
  console.log(JSON.stringify({ schemaExamplesValidated: examples.length, instrumentFileHashMatches: true, nativeCalls: 0 }));
} else {
  assert.deepEqual(process.argv.slice(2), ['--run']);
  const session = await ownedNativeSession({ journal: 'docs/OPENCODE_NATIVE_FOUNDATION_ATTEMPT_20261020.jsonl',
    label: 'codex-direct-native-foundation', allowedTools, maxWrites: 12 });
  const verified = session.verified;
  const window = async () => verified(await session.call('bitwig_get_track_bank_window', { scope: 'tracks', includeItems: true, profile: 'track', rowFreshness: 'stableGetters' })).actual;
  const projection = row => Object.fromEntries(['id','name','mute','arm','solo','volume','pan','exists'].map(k => [k, row[k]]));
  let ownId, context, baseline;
  async function inventory() {
    let own;
    for (let pass = 0; pass < 2; pass++) {
      const w = await window(); assert.equal(w.offset, 0); assert.equal(w.count, baseline.count + 1); assert.equal(w.items.length, w.count);
      for (const old of baseline.items) assert.deepEqual(projection(w.items.find(t => t.id === old.id)), projection(old), 'ORIGINAL_TEST_TRACK_CHANGED');
      const added = w.items.filter(t => !baseline.items.some(old => old.id === t.id)); assert.equal(added.length, 1);
      own = added[0]; assert.equal(own.id, ownId); assert.equal(own.name, name);
    } return own;
  }
  async function disarmIfNeeded() {
    const own = await inventory(); assert.equal(own.mute, true);
    if (own.arm) { await session.write('bitwig_set_track_property', { track: { id: ownId }, property: 'arm', value: false, confirm: true }); assert.equal((await inventory()).arm, false); }
  }
  const slots = async () => { const r = verified(await session.call('bitwig_list_clips', { track: { id: ownId }, offset: 0, limit: 16 })); assert.equal(r.complete, true); return r.items; };
  const notes = async () => { const r = verified(await session.call('bitwig_get_notes', { cursor: 'selection', context, channel: 0 })); context = r.data.context; return r.data.notes; };
  function compareNotes(actual, wanted) {
    assert.equal(actual.length, 4);
    for (const expected of wanted) {
      const a = actual.find(n => n.channel === expected.channel && n.step === expected.step && n.pitch === expected.pitch); assert.ok(a);
      assert.equal(a.duration, expected.duration);
      // MIDI integer round-trip tolerates the recorded public getter representation.
      assert.equal(Math.round(a.velocity * 127), Math.round(expected.velocity * 127));
    }
  }
  try {
    await session.connect(); baseline = await window();
    assert.equal(baseline.offset, 0); assert.equal(baseline.items.length, baseline.count); assert.ok(baseline.count < baseline.size);
    assert.ok(baseline.items.every(t => !t.arm && t.name !== name));
    await session.record({ type: 'original_test_track_baseline', count: baseline.count, items: baseline.items.map(projection) });
    const created = await session.write('bitwig_create_track', { type: 'instrument', name, confirm: true });
    ownId = created.track.id; assert.equal(created.track.name, name); assert.deepEqual(created.existingArmChanges, []);
    await inventory();
    await session.write('bitwig_set_track_property', { track: { id: ownId }, property: 'mute', value: true, confirm: true });
    await disarmIfNeeded();
    for (let pass = 0; pass < 2; pass++) assert.equal(verified(await session.call('bitwig_list_devices', { track: { id: ownId } })).count, 0);
    const inserted = await session.write('bitwig_insert_device', { track: { id: ownId }, source: instrument, expectedDeviceName: 'Polysynth', confirm: true });
    assert.equal(inserted.device.name, 'Polysynth'); assert.equal(inserted.trackId, ownId);
    let device;
    for (let pass = 0; pass < 2; pass++) {
      const r = verified(await session.call('bitwig_list_devices', { track: { id: ownId } })); assert.equal(r.count, 1);
      device = r.devices[0]; assert.equal(device.name, 'Polysynth'); assert.equal(device.type, 'instrument');
    }
    await disarmIfNeeded();
    for (let pass = 0; pass < 2; pass++) assert.ok((await slots()).every(s => !s.hasContent));
    const clip = await session.write('bitwig_create_note_clip', { track: { id: ownId }, sceneIndex: 0, lengthBeats: 4, confirm: true });
    assert.equal(clip.cursor, 'selection'); assert.equal(clip.lengthBeats, 4); context = clip.clipContext;
    await disarmIfNeeded();
    for (let pass = 0; pass < 2; pass++) { const s = await slots(); assert.equal(s[0].hasContent, true); assert.ok(s.slice(1).every(x => !x.hasContent)); assert.deepEqual(await notes(), []); }
    await session.write('bitwig_set_notes', { cursor: 'selection', context, confirm: true, notes: notesRequested });
    const expected = notesRequested.map(n => ({ ...n, velocity: n.velocity / 127 })); let actual;
    for (let pass = 0; pass < 2; pass++) { actual = await notes(); compareNotes(actual, expected); }
    const first = actual.find(n => n.step === 0 && n.pitch === 60);
    await session.write('bitwig_edit_notes', { cursor: 'selection', context, confirm: true,
      notes: [{ channel: 0, step: 0, pitch: 60, expectedCurrent: { velocity: first.velocity, duration: first.duration }, changes: { velocity: .5 } }] });
    expected[0].velocity = .5;
    for (let pass = 0; pass < 2; pass++) { actual = await notes(); compareNotes(actual, expected); assert.equal(actual.find(n => n.step === 0 && n.pitch === 60).velocity, .5); }
    await session.write('bitwig_edit_notes', { cursor: 'selection', context, confirm: true,
      notes: [{ channel: 0, step: 0, pitch: 60, expectedCurrent: { velocity: .5, duration: .25 }, changes: { duration: .125 } }] });
    expected[0].duration = .125;
    for (let pass = 0; pass < 2; pass++) { actual = await notes(); compareNotes(actual, expected); }
    await disarmIfNeeded(); await session.guards();
    const result = { timestamp: new Date().toISOString(), status: 'NATIVE_FOUNDATION_DOUBLE_READBACK_VERIFIED', scope: session.scope,
      ownTrackId: ownId, trackName: name, device: { id: device.id, name: device.name, type: device.type }, sceneIndex: 0, clipLengthBeats: 4,
      notes: actual, velocityEditVerified: true, durationShrinkVerified: true, originalTestTracksPreserved: true,
      source: 'DIRECT_SDK_NOT_OPENCODE_MODEL', openCodeE2EVerified: false, arrangerPlacementVerified: false, persistenceVerified: false, audioVerified: false, ...session.counts };
    await session.complete(result); await writeFile(resolve(root, 'docs/OPENCODE_NATIVE_FOUNDATION_VERIFIED_20261020.json'), JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
    console.log(JSON.stringify(result));
  } catch (error) {
    await session.hold(error); console.log(JSON.stringify({ status: 'NATIVE_FOUNDATION_HELD_NO_RETRY_NO_CLEANUP', ownTrackId: ownId || null, ...session.counts })); process.exitCode = 1;
  }
}
