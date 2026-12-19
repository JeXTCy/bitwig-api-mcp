// Pinned pure reference model only; never connect MIDI, audio, MCP or Bitwig.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { withOfflineHostImportGuards } from './check-controlled-host-entry-20261019.mjs';
assert.equal(process.argv.length, 2);
const root = fileURLToPath(new URL('../', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const catalog = JSON.parse((await readFile(resolve(root, 'docs/REFERENCE_REPOSITORY_REVIEW_CATALOG_20261012.json'))).toString('utf8').replace(/^\uFEFF/, ''));
assert.equal(catalog.commit, '360cca5eebd0d898b79e3bfc3a8ef0503b059f34');
for (const file of catalog.files) assert.equal(sha(await readFile(resolve(root, 'research/beat-twin', file.path))), file.sha256, file.path);
const { value: cases, attempts } = await withOfflineHostImportGuards(async () => {
  const m = await import(pathToFileURL(resolve(root, 'research/beat-twin/apps/playground/src/midiRecording.ts')));
  const queued = () => m.createMidiTakeSession({ mode: 'record', trackId: 'synthetic-track', slotIndex: 0, clipId: null, requestedAtBeat: 1, startBeat: 4, beatsPerBar: 4, lengthBars: 1 });
  const on = (take, sourceId, channel, beat, velocity = 100) => m.captureMidiInputEvent(take, { sourceId, channel, pitch: 60, velocity, beat });
  let take = m.advanceMidiTake(queued(), 4);
  take = on(take, 'synthetic-a', 0, 4.1);
  take = on(take, 'synthetic-b', 1, 4.1);
  assert.equal(Object.keys(take.held).length, 2);
  take = m.advanceMidiTake(take, 8);
  assert.deepEqual(take.notes.map(n => n.channel), [0, 1]);
  const notes = m.materializeMidiTakeNotes(take);
  const commands = m.buildMidiTakeCommands({ trackId: 'synthetic-track', clipId: 'synthetic-clip', loopLengthBeats: 4, createClip: true, notes, noteIdFactory: index => 'synthetic-note-' + index });
  const additions = commands.filter(c => c.type === 'AddNote');
  assert.equal(additions.length, 2);
  assert.ok(additions.every(c => !Object.hasOwn(c, 'channel') && !Object.hasOwn(c, 'sourceId')));
  assert.ok(additions.every(c => c.pitch === 60 && c.startBeat === 0 && c.lengthBeats === 3.9));
  assert.notEqual(additions[0].id, additions[1].id);
  const projection = { name: 'input voices separate, materialized commands lose channel and source', status: 'PASS', inputChannels: [0, 1], rawNotes: take.notes.length, emittedNotes: additions.length, emittedFields: Object.keys(additions[0]), samePitchAndStartRemain: true, commandDispatches: 0 };

  take = m.advanceMidiTake(queued(), 4);
  take = on(take, 'synthetic-a', 0, 4.12, 96);
  take = on(take, 'synthetic-a', 0, 4.37, 110);
  take = on(take, 'synthetic-a', 0, 4.62, 0);
  take = m.advanceMidiTake(take, 8);
  const retriggered = m.materializeMidiTakeNotes(take);
  assert.deepEqual(retriggered, [
    { pitch: 60, velocity: 96, startBeat: 0, lengthBeats: 0.25 },
    { pitch: 60, velocity: 110, startBeat: 0.25, lengthBeats: 0.25 }
  ]);
  const retrigger = { name: 'retrigger closes local input note before quarter-grid materialization', status: 'PASS', rawStarts: take.notes.map(n => n.startedAtBeat), projectedStarts: retriggered.map(n => n.startBeat), projectedDurations: retriggered.map(n => n.lengthBeats), nativeCollisionBehaviorTested: false };

  take = m.advanceMidiTake(queued(), 4);
  take = on(take, 'synthetic-a', 0, 7.9);
  take = on(take, 'synthetic-a', 0, 7.95, 0);
  take = m.advanceMidiTake(take, 8);
  const wrapped = m.materializeMidiTakeNotes(take);
  assert.deepEqual(wrapped, [{ pitch: 60, velocity: 100, startBeat: 0, lengthBeats: 0.25 }]);
  const wrap = { name: 'near-end input wraps onset to zero and floors local duration', status: 'PASS', rawStartBeat: take.notes[0].startedAtBeat, rawEndBeat: take.notes[0].endedAtBeat, projected: wrapped[0], observedNativeOnset: false };
  return [projection, retrigger, wrap];
});
const report = { timestamp: new Date().toISOString(), status: 'REFERENCE_PURE_MIDI_TAKE_BOUNDARIES_3_PASS_NO_NATIVE_EFFECTS', referenceCommit: catalog.commit, referenceFileHashesVerified: catalog.files.length,
  sources: catalog.files.filter(f => ['apps/playground/src/midiRecording.ts', 'apps/playground/src/webMidiInput.ts'].includes(f.path)).map(({ path, sha256 }) => ({ path, sha256 })),
  tests: cases.length, pass: cases.length, fail: 0, cases, guardedEffectAttempts: attempts,
  existingReferenceTestSuitesExecuted: false, devicePermissionRequested: false, midiConnectionOpened: false, commandDispatches: 0,
  nativeCalls: 0, hostStarts: 0, historicalNeighborCauseExplained: false, nativeParityProven: false, fullGoalComplete: false };
await writeFile(resolve(root, 'docs/REFERENCE_MIDI_TAKE_BOUNDARY_PROBE_20261019.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify({ status: report.status, tests: cases.length, pass: cases.length, referenceFileHashes: catalog.files.length, guardedEffectAttempts: attempts.length, nativeCalls: 0 }));
