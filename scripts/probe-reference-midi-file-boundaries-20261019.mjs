// Compare actual pure source functions using generated SMF bytes only.
// Explicit source aliases replace absent reference builds for this process.
import assert from 'node:assert/strict';
import { registerHooks, createRequire } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { withOfflineHostImportGuards } from './check-controlled-host-entry-20261019.mjs';
assert.equal(process.argv.length, 2);
const root = fileURLToPath(new URL('../', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = bytes => JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, ''));
const catalog = json(await readFile(resolve(root, 'docs/REFERENCE_REPOSITORY_REVIEW_CATALOG_20261012.json')));
assert.equal(catalog.commit, '360cca5eebd0d898b79e3bfc3a8ef0503b059f34');
for (const file of catalog.files) assert.equal(sha(await readFile(resolve(root, 'research/beat-twin', file.path))), file.sha256, file.path);
const require = createRequire(resolve(root, 'release-candidates/note-preflight-evidence-20261010/package.json'));
const parser = require.resolve('midi-file');
const parserPackage = json(await readFile(require.resolve('midi-file/package.json')));
assert.equal(parserPackage.version, '1.2.4');
const referenceImport = pathToFileURL(resolve(root, 'research/beat-twin/apps/playground/src/midiImport.ts')).href;
const sourceCore = pathToFileURL(resolve(root, 'research/beat-twin/packages/core/src/index.ts')).href;
const aliases = [];
const hook = registerHooks({ resolve(specifier, context, nextResolve) {
  if (context.parentURL === referenceImport && ['@beat-twin/core', 'midi-file'].includes(specifier)) {
    const url = specifier === '@beat-twin/core' ? sourceCore : pathToFileURL(parser).href;
    aliases.push({ specifier, target: specifier === '@beat-twin/core' ? 'pinned reference core source' : 'existing project-local midi-file1.2.4' });
    return { url, shortCircuit: true };
  }
  return nextResolve(specifier, context);
}});
function smf(events, ppq = 96) {
  const body = Buffer.from([...events, 0, 255, 47, 0]);
  const header = Buffer.alloc(22);
  header.write('MThd', 0); header.writeUInt32BE(6, 4); header.writeUInt16BE(0, 8);
  header.writeUInt16BE(1, 10); header.writeUInt16BE(ppq, 12);
  header.write('MTrk', 14); header.writeUInt32BE(body.length, 18);
  return Buffer.concat([header, body]);
}
let result;
try {
  result = await withOfflineHostImportGuards(async () => {
    const ref = await import(referenceImport);
    const own = await import(pathToFileURL(resolve(root, 'release-candidates/note-preflight-evidence-20261010/src/midi-file-notes.mjs')));
    const args = { ...own.midiFileExamples[1][1], dryRun: false };
    const cases = [];
    const bytes = smf([7, 144, 60, 100, 13, 128, 60, 0], 3);
    const preview = ref.inspectMidiImport(bytes), decoded = own.decodeMidiNotes(bytes);
    const plan = own.planMidiImport(decoded, { ...args, stepSizeBeats: 1 / 3 });
    const note = preview.tracks[0].notes[0];
    assert.equal(note.startBeat, 7 / 3); assert.equal(note.lengthBeats, 20 / 3 - 7 / 3);
    assert.ok(note.startBeat + note.lengthBeats > 20 / 3);
    assert.ok(preview.tracks[0].lengthBeats >= note.startBeat + note.lengthBeats);
    assert.equal(plan.notes[0].step, 7); assert.equal(plan.notes[0].duration, 13 / 3);
    assert.throws(() => own.planMidiImport(decoded, { ...args, stepSizeBeats: .25 }), { code: 'MIDI_ONSET_NOT_REPRESENTABLE' });
    cases.push({ name: 'PPQ3 endpoint and explicitly representable grid', status: 'PASS', referenceStartBeat: note.startBeat, referenceDurationBeats: note.lengthBeats, referenceClipLength: preview.tracks[0].lengthBeats, ownStep: plan.notes[0].step, ownDurationBeats: plan.notes[0].duration, ownQuarterGridRejected: true, bitwigOnsetMeasured: false });

    const channels = smf([0, 144, 60, 100, 0, 153, 36, 90, 96, 128, 60, 0, 0, 137, 36, 0]);
    const rp = ref.inspectMidiImport(channels), od = own.decodeMidiNotes(channels);
    const selected = own.planMidiImport(od, { ...args, sourceChannel: 9, channel: 2 });
    assert.deepEqual(rp.tracks.map(t => t.channel), [0, 9]);
    assert.equal(selected.notes.length, 1); assert.equal(selected.notes[0].channel, 2);
    assert.equal(selected.metadata.sourceChannel, 9); assert.equal(selected.metadata.otherSourceNotesOmitted, 1);
    cases.push({ name: 'channel splitting differs from explicit single-source channel mapping', status: 'PASS', referenceChannels: [0, 9], ownSourceChannel: 9, ownTargetChannel: 2, ownNotes: 1, ownOtherNotesDisclosed: 1, commandDispatches: 0 });

    const cc = smf([0, 176, 64, 127, 0, 144, 60, 100, 96, 128, 60, 0]);
    assert.throws(() => ref.inspectMidiImport(cc), /Controllers, sustain/);
    const limited = own.planMidiImport(own.decodeMidiNotes(cc), args);
    assert.equal(limited.metadata.omittedEventTypes[0].types.controller, 1);
    assert.equal(limited.metadata.expressionsImported, false); assert.equal(limited.metadata.fullMidiFileImported, false);
    cases.push({ name: 'controller rejected by reference, disclosed omission by own basic-note plan', status: 'PASS', referenceControllerImport: false, ownOmittedControllerEvents: 1, ownFullMidiFileImported: false, ownExpressionsImported: false });

    const ambiguous = smf([0, 144, 60, 100, 1, 144, 60, 90, 1, 128, 60, 0, 1, 128, 60, 0]);
    assert.throws(() => ref.inspectMidiImport(ambiguous), /Overlapping notes/);
    const ambiguousDecoded = own.decodeMidiNotes(ambiguous);
    assert.throws(() => own.planMidiImport(ambiguousDecoded, args), { code: 'MIDI_NOTE_PAIRING_AMBIGUOUS' });
    cases.push({ name: 'ambiguous same-pitch note pairs cannot become an accepted import plan', status: 'PASS', ownAnomalyKinds: ambiguousDecoded.tracks[0].anomalies.map(a => a.kind), nativeWriteSubmitted: false });
    return cases;
  });
} finally { hook.deregister(); }
const report = { timestamp: new Date().toISOString(), status: 'REFERENCE_AND_OWN_PURE_MIDI_FILE_BOUNDARIES_4_PASS', referenceCommit: catalog.commit,
  referenceFileHashesVerified: catalog.files.length, parserVersion: parserPackage.version, explicitDiagnosticSourceAliases: aliases,
  sourceAliasesAreNotStandardReferenceBuild: true, standardReferenceSuitesExecuted: false,
  cases: result.value, tests: result.value.length, pass: result.value.length, fail: 0, guardedEffectAttempts: result.attempts,
  generatedBytesOnly: true, midiFilesReadOrWritten: 0, nativeCalls: 0, commandDispatches: 0, hostStarts: 0,
  bitwigTrackClipArrangerOrSaveVerified: false, historicalNeighborCauseExplained: false, fullGoalComplete: false };
await writeFile(resolve(root, 'docs/REFERENCE_MIDI_FILE_BOUNDARY_PROBE_20261019.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify({ status: report.status, tests: report.tests, pass: report.pass, guardedEffectAttempts: result.attempts.length, midiFilesReadOrWritten: 0, nativeCalls: 0 }));
