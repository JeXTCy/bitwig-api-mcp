import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {z} from 'zod';
import {mkdtemp, mkdir, writeFile, readFile, rm, access} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {createService, definitions, ROOT} from '../src/server.mjs';
import {discoverDeviceFiles} from '../src/legacy/device-file-discovery.mjs';
import {connectOfflineMcpClient} from './fixtures/offline-mcp-client.mjs';

const handler = name => {
  const definition = definitions.find(d => d.name === name);
  assert.ok(definition, 'missing MCP definition: ' + name);
  return definition.handler;
};
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const jsonFile = async (path, value) => writeFile(path, JSON.stringify(value), 'utf8');
async function temporaryDirectory(t) {
  const directory = await mkdtemp(join(process.cwd(), '.full192-local-files-'));
  t.after(() => rm(directory, {recursive: true, force: true}));
  return directory;
}
function midiFixture() {
  const header = Buffer.alloc(14);
  header.write('MThd', 0, 'ascii');
  header.writeUInt32BE(6, 4);
  header.writeUInt16BE(0, 8);
  header.writeUInt16BE(1, 10);
  header.writeUInt16BE(480, 12);
  const events = Buffer.from([0, 0x90, 60, 100, 0x83, 0x60, 0x80, 60, 64, 0, 0xff, 0x2f, 0]);
  const track = Buffer.alloc(8);
  track.write('MTrk', 0, 'ascii');
  track.writeUInt32BE(events.length, 4);
  return Buffer.concat([header, track, events]);
}
function midiFormat1Fixture() {
  const header = Buffer.alloc(14);
  header.write('MThd', 0, 'ascii');
  header.writeUInt32BE(6, 4);
  header.writeUInt16BE(1, 8);
  header.writeUInt16BE(2, 10);
  header.writeUInt16BE(480, 12);
  const tracks = [
    Buffer.from([0, 0xff, 0x51, 3, 0x07, 0xa1, 0x20, 0, 0xff, 0x2f, 0]),
    Buffer.from([
      0, 0x91, 50, 70,
      0x81, 0x70, 0x81, 50, 0,
      0x81, 0x70, 0x92, 64, 91,
      0x81, 0x70, 0x82, 64, 63,
      0x81, 0x70, 0x92, 67, 82,
      0x82, 0x68, 0x82, 67, 50,
      0, 0xff, 0x2f, 0
    ])
  ];
  return Buffer.concat([header, ...tracks.map(events => {
    const track = Buffer.alloc(8);
    track.write('MTrk', 0, 'ascii');
    track.writeUInt32BE(events.length, 4);
    return Buffer.concat([track, events]);
  })]);
}
function midiTracksFixture(format, division, trackEvents) {
  const header = Buffer.alloc(14);
  header.write('MThd', 0, 'ascii');
  header.writeUInt32BE(6, 4);
  header.writeUInt16BE(format, 8);
  header.writeUInt16BE(trackEvents.length, 10);
  header.writeUInt16BE(division, 12);
  return Buffer.concat([header, ...trackEvents.map(events => {
    const track = Buffer.alloc(8);
    track.write('MTrk', 0, 'ascii');
    track.writeUInt32BE(events.length, 4);
    return Buffer.concat([track, events]);
  })]);
}
function pairedNoteTrack({channel, pitch, velocity, releaseVelocity, durationDelta}) {
  return Buffer.from([
    0, 0x90 | channel, pitch, velocity,
    ...durationDelta, 0x80 | channel, pitch, releaseVelocity,
    0, 0xff, 0x2f, 0
  ]);
}

test('production service defaults audio metadata to the repository docs directory', () => {
  let bridgeCalls = 0;
  const service = createService({connected:false,compatible:false,state:{},async call(){bridgeCalls++;throw new Error('audio tools must remain local');}});
  assert.equal(service.audioLibraryMetadataFile, resolve(ROOT, 'docs/AUDIO_LIBRARY_PATHS.json'));
  assert.equal(service.audioAnalysisBackendFile, resolve(ROOT, 'docs/AUDIO_ANALYSIS_BACKEND.json'));
  assert.equal(bridgeCalls, 0);
});

test('bitwig_find_preset_files returns a bounded, hashed page from an injected temp library', async t => {
  const base = await temporaryDirectory(t);
  const library = join(base, 'presets');
  await mkdir(join(library, '.git'), {recursive: true});
  const selectedBytes = Buffer.from('synthetic preset bytes');
  await writeFile(join(library, 'Lead.bwpreset'), selectedBytes);
  await writeFile(join(library, 'Pad.bwpreset'), 'second fixture');
  await writeFile(join(library, '.git', 'Hidden.bwpreset'), 'excluded fixture');
  const metadataFile = join(base, 'preset-paths.json');
  await jsonFile(metadataFile, {roots: [{id: 'user', path: library, origin: 'test-fixture'}]});

  const result = await handler('bitwig_find_preset_files')({presetLibraryMetadataFile: metadataFile}, {libraryId: 'user', limit: 1});

  assert.equal(result.success, true);
  assert.equal(result.verified, true);
  assert.equal(result.executed, false);
  assert.equal(result.total, 2);
  assert.equal(result.files.length, 1);
  assert.equal(result.files[0].name, 'Lead');
  assert.equal(result.files[0].sha256, sha256(selectedBytes));
  assert.equal(result.files[0].source.expectedSha256, sha256(selectedBytes));
  assert.equal(result.nextOffset, 1);
  assert.equal(result.dawCallsIssued, 0);
  assert.equal(result.formatValidityVerified, undefined);
  assert.equal(result.files[0].formatValidityVerified, false);
  assert.ok(result.excluded.some(row => row.code === 'NON_CONTENT_DIRECTORY_EXCLUDED'));
});

test('bitwig_find_audio_files discovers only the selected extension-filtered locations', async t => {
  const base = await temporaryDirectory(t);
  const library = join(base, 'audio');
  await mkdir(library);
  await writeFile(join(library, 'loop.wav'), 'not decoded audio');
  await writeFile(join(library, 'loop.mp3'), 'another local fixture');
  await writeFile(join(library, 'notes.txt'), 'not audio');
  const metadataFile = join(base, 'audio-paths.json');
  await jsonFile(metadataFile, {roots: [{id: 'user', path: library, origin: 'test-fixture'}]});

  const result = await handler('bitwig_find_audio_files')({audioLibraryMetadataFile: metadataFile}, {libraryId: 'user', query: 'loop', format: 'wav'});

  assert.equal(result.success, true);
  assert.equal(result.verified, true);
  assert.equal(result.executed, false);
  assert.equal(result.total, 1);
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].name, 'loop');
  assert.equal(result.items[0].format, 'wav');
  assert.equal(result.items[0].formatEvidence, 'filename_extension_only');
  assert.equal(result.items[0].audioFormatVerified, false);
  assert.equal(result.dawCallsIssued, 0);
});

test('bitwig_inspect_audio_file refuses a stale discovery fingerprint before probing', async t => {
  const base = await temporaryDirectory(t);
  const library = join(base, 'audio');
  await mkdir(library);
  const audioPath = join(library, 'loop.wav');
  await writeFile(audioPath, 'synthetic bytes');
  const metadataFile = join(base, 'audio-paths.json');
  await jsonFile(metadataFile, {roots: [{id: 'user', path: library, origin: 'test-fixture'}]});

  const result = await handler('bitwig_inspect_audio_file')({audioLibraryMetadataFile: metadataFile}, {
    libraryId: 'user', path: audioPath, expectedLocationFingerprint: '0'.repeat(64)
  });

  assert.equal(result.success, false);
  assert.equal(result.error.code, 'AUDIO_LOCATION_CHANGED');
  assert.equal(result.executed, false);
  assert.equal(result.executionUnknown, false);
  assert.equal(result.dawCallsIssued, 0);
  assert.equal(result.probe, undefined);
});

test('bitwig_analyze_audio_file stops before backend use when its discovery receipt is stale', async t => {
  const base = await temporaryDirectory(t);
  const library = join(base, 'audio');
  await mkdir(library);
  const audioPath = join(library, 'loop.wav');
  await writeFile(audioPath, 'synthetic bytes');
  const metadataFile = join(base, 'audio-paths.json');
  await jsonFile(metadataFile, {roots: [{id: 'user', path: library, origin: 'test-fixture'}]});
  const backendFile = join(base, 'missing-backend.json');

  const result = await handler('bitwig_analyze_audio_file')({audioLibraryMetadataFile: metadataFile, audioAnalysisBackendFile: backendFile}, {
    libraryId: 'user', path: audioPath, expectedLocationFingerprint: '0'.repeat(64), expectedSha256: '1'.repeat(64)
  });

  assert.equal(result.success, false);
  assert.equal(result.state, 'AUDIO_ANALYSIS_PREFLIGHT_STOPPED');
  assert.equal(result.error.code, 'AUDIO_LOCATION_CHANGED');
  assert.equal(result.executed, false);
  assert.equal(result.dawCallsIssued, 0);
});

test('bitwig_find_plugin_files and bitwig_inspect_plugin_file return static-only evidence', async t => {
  const base = await temporaryDirectory(t);
  const plugins = join(base, 'plugins');
  await mkdir(plugins);
  const pluginPath = join(plugins, 'Synthetic.clap');
  await writeFile(pluginPath, Buffer.from('not a PE binary'));
  const metadataFile = join(base, 'plugin-paths.json');
  await jsonFile(metadataFile, {roots: [{path: plugins, format: 'clap', origin: 'test-fixture'}]});
  const service = {pluginSearchMetadataFile: metadataFile};

  const discovered = await handler('bitwig_find_plugin_files')(service, {query: 'Synthetic', format: 'clap'});
  assert.equal(discovered.success, true);
  assert.equal(discovered.executed, false);
  assert.equal(discovered.total, 1);
  assert.equal(discovered.items[0].path, pluginPath);
  assert.equal(discovered.items[0].pluginFormatVerified, false);
  assert.equal(discovered.pluginCodeExecuted, false);
  assert.match(discovered.items[0].locationFingerprint, /^[a-f0-9]{64}$/);

  const inspected = await handler('bitwig_inspect_plugin_file')(service, {
    path: pluginPath, expectedLocationFingerprint: discovered.items[0].locationFingerprint
  });
  assert.equal(inspected.success, true);
  assert.equal(inspected.verified, true);
  assert.equal(inspected.executed, false);
  assert.equal(inspected.binaries.length, 1);
  assert.equal(inspected.binaries[0].stableByteReadVerified, true);
  assert.equal(inspected.binaries[0].pe.validPeDll, false);
  assert.equal(inspected.binaries[0].pe.error.code, 'PLUGIN_PE_INVALID');
  assert.equal(inspected.binaries[0].pe.pluginCodeExecuted, false);
  assert.equal(inspected.pluginCodeExecuted, false);
  assert.equal(inspected.dawCallsIssued, 0);
});

test('bitwig_inspect_plugin_file refuses a candidate outside configured roots before inspecting it', async t => {
  const base = await temporaryDirectory(t);
  const plugins = join(base, 'trusted-plugins');
  const elsewhere = join(base, 'outside-root');
  await mkdir(plugins);
  await mkdir(elsewhere);
  const pluginPath = join(elsewhere, 'Untrusted.clap');
  await writeFile(pluginPath, Buffer.from('synthetic bytes outside the trusted plugin root'));
  const metadataFile = join(base, 'plugin-paths.json');
  await jsonFile(metadataFile, {roots: [{path: plugins, format: 'clap', origin: 'test-fixture'}]});
  let serviceCalls = 0;
  const service = {
    pluginSearchMetadataFile: metadataFile,
    async call() {
      serviceCalls++;
      throw new Error('static plugin inspection must not call the DAW service');
    }
  };

  const result = await handler('bitwig_inspect_plugin_file')(service, {
    path: pluginPath,
    expectedLocationFingerprint: '0'.repeat(64)
  });

  assert.equal(result.success, false);
  assert.equal(result.verified, false);
  assert.equal(result.executed, false);
  assert.equal(result.executionUnknown, false);
  assert.equal(result.state, 'PLUGIN_INSPECTION_STOPPED');
  assert.equal(result.error.code, 'PLUGIN_PATH_OUTSIDE_CONFIGURED_ROOTS');
  assert.equal(result.pluginCodeExecuted, false);
  assert.equal(result.dawCallsIssued, 0);
  assert.equal(serviceCalls, 0);
});

test('bitwig_inspect_midi_file verifies a stable local SMF and paired basic note', async t => {
  const base = await temporaryDirectory(t);
  const filePath = join(base, 'one-note.mid');
  await writeFile(filePath, midiFixture());

  const result = await handler('bitwig_inspect_midi_file')({}, {filePath});

  assert.equal(result.success, true);
  assert.equal(result.verified, true);
  assert.equal(result.executed, false);
  assert.equal(result.file.stableByteReadVerified, true);
  assert.equal(result.decoded.header.format, 0);
  assert.equal(result.decoded.header.ticksPerBeat, 480);
  assert.equal(result.decoded.tracks[0].notes.length, 1);
  assert.deepEqual(result.decoded.tracks[0].notes[0], {
    channel: 0, pitch: 60, startTick: 0, endTick: 480, durationTicks: 480, velocity: 100, releaseVelocity: 64
  });
  assert.equal(result.nativeBitwigVerified, false);
});

test('bitwig_inspect_midi_file verifies independent Format-2 tracks and their paired notes', async t => {
  const base = await temporaryDirectory(t);
  const filePath = join(base, 'format-2-sequences.mid');
  await writeFile(filePath, midiTracksFixture(2, 480, [
    pairedNoteTrack({channel: 0, pitch: 60, velocity: 100, releaseVelocity: 64, durationDelta: [0x83, 0x60]}),
    pairedNoteTrack({channel: 1, pitch: 67, velocity: 82, releaseVelocity: 51, durationDelta: [0x81, 0x70]})
  ]));

  const result = await handler('bitwig_inspect_midi_file')({}, {filePath});

  assert.equal(result.success, true);
  assert.equal(result.verified, true);
  assert.equal(result.executed, false);
  assert.equal(result.executionUnknown, false);
  assert.equal(result.file.stableByteReadVerified, true);
  assert.equal(result.decoded.header.format, 2);
  assert.equal(result.decoded.header.ticksPerBeat, 480);
  assert.equal(result.decoded.tracks.length, 2);
  assert.deepEqual(result.decoded.tracks.map(track => track.notes), [
    [{channel: 0, pitch: 60, startTick: 0, velocity: 100, endTick: 480, durationTicks: 480, releaseVelocity: 64}],
    [{channel: 1, pitch: 67, startTick: 0, velocity: 82, endTick: 240, durationTicks: 240, releaseVelocity: 51}]
  ]);
  assert.deepEqual(result.decoded.tracks.map(track => track.anomalies), [[], []]);
  assert.equal(result.nativeBitwigVerified, false);
});

test('bitwig_inspect_midi_file verifies a valid SMPTE timebase without claiming a native result', async t => {
  const base = await temporaryDirectory(t);
  const filePath = join(base, 'smpte-29fps.mid');
  await writeFile(filePath, midiTracksFixture(0, 0xe350, [
    pairedNoteTrack({channel: 2, pitch: 72, velocity: 91, releaseVelocity: 47, durationDelta: [0x82, 0x10]})
  ]));

  const result = await handler('bitwig_inspect_midi_file')({}, {filePath});

  assert.equal(result.success, true);
  assert.equal(result.verified, true);
  assert.equal(result.executed, false);
  assert.equal(result.executionUnknown, false);
  assert.equal(result.file.stableByteReadVerified, true);
  assert.equal(result.decoded.header.format, 0);
  assert.equal(result.decoded.header.framesPerSecond, 29);
  assert.equal(result.decoded.header.ticksPerFrame, 80);
  assert.equal(result.decoded.header.ticksPerBeat, undefined);
  assert.equal(result.decoded.tracks.length, 1);
  assert.deepEqual(result.decoded.tracks[0].notes, [
    {channel: 2, pitch: 72, startTick: 0, velocity: 91, endTick: 272, durationTicks: 272, releaseVelocity: 47}
  ]);
  assert.deepEqual(result.decoded.tracks[0].anomalies, []);
  assert.equal(result.nativeBitwigVerified, false);
});

test('bitwig_import_midi_notes rejects unsupported SMPTE timebase before service access', async t => {
  const base = await temporaryDirectory(t);
  const filePath = join(base, 'smpte-29fps-import.mid');
  const bytes = midiTracksFixture(0, 0xe350, [
    pairedNoteTrack({channel: 0, pitch: 60, velocity: 100, releaseVelocity: 64, durationDelta: [0x83, 0x60]})
  ]);
  await writeFile(filePath, bytes);
  const expectedScope = {
    project: 'offline-fixture',
    projectRootId: 'offline-root',
    extensionInstanceId: '00000000-0000-4000-8000-000000000000',
    buildId: '0'.repeat(64)
  };
  const serviceAccesses = [];
  const service = new Proxy({}, {get(_target, property) {
    serviceAccesses.push(String(property));
    throw new Error('unsupported timebase must stop before service access');
  }});

  const result = await handler('bitwig_import_midi_notes')(service, {
    filePath,
    expectedFileSha256: sha256(bytes),
    sourceTrack: 0,
    sourceChannel: 0,
    stepSizeBeats: 0.25,
    expectedScope,
    context: 'offline-smpte-import-context',
    acknowledgeRelativeGrid: true,
    acknowledgeBasicNotesOnly: true,
    confirm: true,
    dryRun: true
  });

  assert.equal(result.success, false);
  assert.equal(result.state, 'MIDI_IMPORT_STOPPED');
  assert.equal(result.error.code, 'MIDI_TIME_BASE_UNSUPPORTED');
  assert.equal(result.executed, false);
  assert.equal(result.executionUnknown, false);
  assert.deepEqual(serviceAccesses, []);
});

test('bitwig_import_midi_notes rejects ambiguous overlapping source note pairs before service access', async t => {
  const base = await temporaryDirectory(t);
  const filePath = join(base, 'overlapping-source-notes.mid');
  const bytes = midiTracksFixture(0, 480, [Buffer.from([
    0, 0x90, 60, 100,
    0x78, 0x90, 60, 90,
    0x78, 0x80, 60, 64,
    0, 0xff, 0x2f, 0
  ])]);
  await writeFile(filePath, bytes);
  const serviceAccesses = [];
  const service = new Proxy({}, {get(_target, property) {
    serviceAccesses.push(String(property));
    throw new Error('ambiguous source notes must stop before service access');
  }});

  const result = await handler('bitwig_import_midi_notes')(service, {
    filePath,
    expectedFileSha256: sha256(bytes),
    sourceTrack: 0,
    sourceChannel: 0,
    stepSizeBeats: 0.25,
    expectedScope: {
      project: 'offline-fixture',
      projectRootId: 'offline-root',
      extensionInstanceId: '00000000-0000-4000-8000-000000000000',
      buildId: '0'.repeat(64)
    },
    context: 'offline-overlapping-note-import-context',
    acknowledgeRelativeGrid: true,
    acknowledgeBasicNotesOnly: true,
    confirm: true,
    dryRun: true
  });

  assert.equal(result.success, false);
  assert.equal(result.state, 'MIDI_IMPORT_STOPPED');
  assert.equal(result.error.code, 'MIDI_NOTE_PAIRING_AMBIGUOUS');
  assert.equal(result.executed, false);
  assert.equal(result.executionUnknown, false);
  assert.equal(result.file.stableByteReadVerified, true);
  assert.equal(result.file.sha256, sha256(bytes));
  assert.deepEqual(serviceAccesses, []);
});

test('bitwig_import_midi_notes rejects a stale file hash before touching the service', async t => {
  const base = await temporaryDirectory(t);
  const filePath = join(base, 'one-note.mid');
  await writeFile(filePath, midiFixture());
  const serviceAccesses = [];
  const service = new Proxy({}, {get(_target, property) { serviceAccesses.push(String(property)); throw new Error('unexpected service access'); }});

  const result = await handler('bitwig_import_midi_notes')(service, {
    filePath,
    expectedFileSha256: '0'.repeat(64),
    sourceTrack: 0,
    sourceChannel: 0,
    stepSizeBeats: 0.25,
    expectedScope: {
      project: 'offline-fixture',
      projectRootId: 'offline-root',
      extensionInstanceId: '00000000-0000-4000-8000-000000000000',
      buildId: '0'.repeat(64)
    },
    context: 'offline-fixture-context',
    acknowledgeRelativeGrid: true,
    acknowledgeBasicNotesOnly: true,
    confirm: true,
    dryRun: true
  });

  assert.equal(result.success, false);
  assert.equal(result.error.code, 'MIDI_FILE_HASH_MISMATCH');
  assert.equal(result.executed, false);
  assert.deepEqual(serviceAccesses, []);
});

test('bitwig_import_midi_notes plans a valid local file through a synthetic dry-run service', async t => {
  const base = await temporaryDirectory(t);
  const filePath = join(base, 'one-note.mid');
  const bytes = midiFixture();
  await writeFile(filePath, bytes);
  const expectedScope = {
    project: 'offline-fixture',
    projectRootId: 'offline-root',
    extensionInstanceId: '00000000-0000-4000-8000-000000000000',
    buildId: '0'.repeat(64)
  };
  const bridge = {connected: true, compatible: true, state: {
    extensionInstanceId: expectedScope.extensionInstanceId,
    buildId: expectedScope.buildId
  }};
  const commands = [];
  const service = {
    bridge,
    async read(path) {
      const values = {
        'project.getRootTrackGroup.channelId': expectedScope.projectRootId,
        'application.projectName': expectedScope.project,
        'project.getRootTrackGroup.exists': true
      };
      return {success: true, verified: true, executed: false, executionUnknown: false,
        value: values[path] ?? false, context: 'read:' + path, observedRevision: 1};
    },
    async call(command) {
      commands.push(structuredClone(command));
      if (command.op === 'notes') {
        const cells = command.cells.map(cell => ({...cell, channel: command.channel, state: 'Empty'}));
        return {success: true, verified: true, executed: false, executionUnknown: false, data: {
          context: command.context, cursor: command.cursor, notesReadbackVerified: true,
          contextUnchanged: true, matchingReadPasses: 2,
          grid: {scopeVerified: true, navigationExecutionUnknown: false},
          cells
        }};
      }
      if (command.op === 'writeNotes' && command.dryRun === true) {
        return {success: true, verified: false, executed: false, executionUnknown: false, state: 'DRY_RUN'};
      }
      throw new Error('unexpected synthetic command: ' + command.op);
    }
  };

  const result = await handler('bitwig_import_midi_notes')(service, {
    filePath,
    expectedFileSha256: sha256(bytes),
    sourceTrack: 0,
    sourceChannel: 0,
    stepSizeBeats: 0.25,
    expectedScope,
    context: 'offline-import-context',
    acknowledgeRelativeGrid: true,
    acknowledgeBasicNotesOnly: true,
    confirm: true,
    dryRun: true
  });

  assert.equal(result.success, true);
  assert.equal(result.state, 'DRY_RUN');
  assert.equal(result.verified, false);
  assert.equal(result.executed, false);
  assert.equal(result.nativeBitwigVerified, false);
  assert.equal(result.file.sha256, sha256(bytes));
  assert.deepEqual(result.plan.notes.map(note => [note.step, note.pitch]), [[0, 60]]);
  assert.equal(commands.filter(command => command.op === 'notes').length, 1);
  assert.equal(commands.filter(command => command.op === 'writeNotes').length, 1);
  assert.equal(commands.find(command => command.op === 'writeNotes').dryRun, true);
});

test('bitwig_import_midi_notes maps a selected Format-1 track and channel from nonzero source ticks into the relative dry-run grid', async t => {
  const base = await temporaryDirectory(t);
  const filePath = join(base, 'format-1-multitrack.mid');
  const bytes = midiFormat1Fixture();
  await writeFile(filePath, bytes);
  const expectedScope = {
    project: 'offline-fixture',
    projectRootId: 'offline-root',
    extensionInstanceId: '00000000-0000-4000-8000-000000000000',
    buildId: '0'.repeat(64)
  };
  const bridge = {connected: true, compatible: true, state: {
    extensionInstanceId: expectedScope.extensionInstanceId,
    buildId: expectedScope.buildId
  }};
  const commands = [];
  const service = {
    bridge,
    async read(path) {
      const values = {
        'project.getRootTrackGroup.channelId': expectedScope.projectRootId,
        'application.projectName': expectedScope.project,
        'project.getRootTrackGroup.exists': true
      };
      return {success: true, verified: true, executed: false, executionUnknown: false,
        value: values[path] ?? false, context: 'read:' + path, observedRevision: 1};
    },
    async call(command) {
      commands.push(structuredClone(command));
      if (command.op === 'notes') {
        const cells = command.cells.map(cell => ({...cell, channel: command.channel, state: 'Empty'}));
        return {success: true, verified: true, executed: false, executionUnknown: false, data: {
          context: command.context, cursor: command.cursor, notesReadbackVerified: true,
          contextUnchanged: true, matchingReadPasses: 2,
          grid: {scopeVerified: true, navigationExecutionUnknown: false},
          cells
        }};
      }
      if (command.op === 'writeNotes' && command.dryRun === true) {
        return {success: true, verified: false, executed: false, executionUnknown: false, state: 'DRY_RUN'};
      }
      throw new Error('unexpected synthetic command: ' + command.op);
    }
  };

  const result = await handler('bitwig_import_midi_notes')(service, {
    filePath,
    expectedFileSha256: sha256(bytes),
    sourceTrack: 1,
    sourceChannel: 2,
    sourceStartTick: 480,
    targetStartStep: 5,
    stepSizeBeats: 0.5,
    expectedScope,
    cursor: 'selection',
    context: 'offline-format-1-import-context',
    channel: 9,
    acknowledgeRelativeGrid: true,
    acknowledgeBasicNotesOnly: true,
    confirm: true,
    dryRun: true
  });

  assert.equal(result.success, true);
  assert.equal(result.state, 'DRY_RUN');
  assert.equal(result.verified, false);
  assert.equal(result.executed, false);
  assert.equal(result.nativeBitwigVerified, false);
  assert.equal(result.absoluteCoordinatesVerified, false);
  assert.equal(result.stepSizeObserved, false);
  assert.equal(result.file.stableByteReadVerified, true);
  assert.equal(result.file.sha256, sha256(bytes));
  assert.deepEqual(result.plan.notes.map(note => [note.channel, note.step, note.pitch, note.velocity, note.duration]), [
    [9, 5, 64, 91, 0.5],
    [9, 7, 67, 82, 0.75]
  ]);
  assert.equal(result.plan.sourceTrack, 1);
  assert.equal(result.plan.sourceChannel, 2);
  assert.equal(result.plan.sourceStartTick, 480);
  assert.equal(result.plan.targetStartStep, 5);
  assert.equal(result.plan.sourceTicksPerBeat, 480);
  assert.equal(result.plan.otherSourceNotesOmitted, 1);
  assert.equal(result.plan.tempoImported, false);
  assert.equal(result.plan.timeSignatureImported, false);
  assert.equal(result.plan.absolutePitchVerified, false);
  assert.deepEqual(commands.filter(command => command.op === 'notes').map(command => ({
    cursor: command.cursor,
    channel: command.channel,
    cells: command.cells
  })), [
    {cursor: 'selection', channel: 9, cells: [
      {step: 5, pitch: 64}, {step: 5, pitch: 67},
      {step: 6, pitch: 64}, {step: 6, pitch: 67},
      {step: 7, pitch: 64}, {step: 7, pitch: 67}
    ]}
  ]);
  assert.equal(commands.filter(command => command.op === 'writeNotes').length, 1);
  const write = commands.find(command => command.op === 'writeNotes');
  assert.equal(write.cursor, 'selection');
  assert.equal(write.context, 'offline-format-1-import-context');
  assert.equal(write.channel, undefined);
  assert.equal(write.dryRun, true);
  assert.deepEqual(write.notes, result.plan.notes);
});

test('device-file discovery helper scans a synthetic catalog and binds selected bytes by hash', async t => {
  const base = await temporaryDirectory(t);
  const directory = join(base, 'devices');
  await mkdir(directory);
  const bytes = Buffer.from('synthetic device bytes');
  await writeFile(join(directory, 'PolySynth.bwdevice'), bytes);
  await writeFile(join(directory, 'Reverb.bwpreset'), 'preset fixture');
  await writeFile(join(directory, 'readme.txt'), 'not a device asset');
  const metadataFile = join(base, 'device-catalog.json');
  await jsonFile(metadataFile, {directory});

  const result = await discoverDeviceFiles({query: 'Poly', match: 'contains', offset: 0, limit: 8}, {metadataFile});

  assert.equal(result.success, true);
  assert.equal(result.verified, true);
  assert.equal(result.executed, false);
  assert.equal(result.total, 1);
  assert.equal(result.files[0].name, 'PolySynth');
  assert.equal(result.files[0].sha256, sha256(bytes));
  assert.equal(result.files[0].source.expectedSha256, sha256(bytes));
  assert.equal(result.dawCallsIssued, 0);
  assert.equal(result.nativeInsertionVerified, false);
});

test('bitwig_find_device_files safely reports its missing trusted catalog through the registered handler', async t => {
  const defaultCatalog = resolve(ROOT, 'docs/DEVICE_FILE_CATALOG.json');
  try {
    await access(defaultCatalog);
    t.skip('default trusted catalog exists; this fixture covers the missing-catalog fail-closed path');
    return;
  } catch (error) {
    assert.equal(error.code, 'ENOENT');
  }

  const result = await handler('bitwig_find_device_files')({deviceFileCatalogMetadataFile: defaultCatalog}, {query: 'Synthetic', match: 'contains', offset: 0, limit: 8});

  assert.equal(result.success, false);
  assert.equal(result.error.code, 'DEVICE_DIRECTORY_UNAVAILABLE');
  assert.equal(result.executed, false);
  assert.equal(result.dawCallsIssued, 0);
});

test('bitwig_export_note_window rejects a disconnected fixture before creating output', async t => {
  const base = await temporaryDirectory(t);
  const outputDirectory = join(base, 'exports');
  const service = {
    noteExportDirectory: outputDirectory,
    bridge: {connected: false, compatible: false, state: null}
  };

  const result = await handler('bitwig_export_note_window')(service, {
    expectedScope: {
      project: 'offline-fixture',
      projectRootId: 'offline-root',
      extensionInstanceId: '00000000-0000-4000-8000-000000000000',
      buildId: '0'.repeat(64)
    },
    cursor: 'track',
    context: 'offline-fixture-context',
    channel: 0,
    stepSizeBeats: 0.25,
    acknowledgeRelativeGrid: true,
    render: 'basic_notes_without_expressions_or_playback_conditions',
    confirm: true,
    dryRun: false
  });

  assert.equal(result.success, false);
  assert.equal(result.error.code, 'EXTENSION_NOT_CONNECTED');
  assert.equal(result.fileCreated, false);
  assert.equal(result.dawMutationsSubmitted, 0);
  await assert.rejects(access(outputDirectory));
});

test('MCP SDK bitwig_export_note_window writes and independently verifies a basic MIDI file from a synthetic note sample', async t => {
  const base = await temporaryDirectory(t);
  const outputDirectory = join(base, 'exports');
  const expectedScope = {
    project: 'offline-fixture',
    projectRootId: 'offline-root',
    extensionInstanceId: '00000000-0000-4000-8000-000000000000',
    buildId: '0'.repeat(64)
  };
  const bridge = {connected: true, compatible: true, state: {
    extensionInstanceId: expectedScope.extensionInstanceId,
    buildId: expectedScope.buildId
  }};
  const note = {state: 'NoteOn', channel: 0, step: 2, pitch: 60, velocity: 0.75, duration: 0.5, releaseVelocity: 0.25};
  const service = {
    bridge,
    noteExportDirectory: outputDirectory,
    async read(path) {
      const values = {
        'project.getRootTrackGroup.channelId': expectedScope.projectRootId,
        'application.projectName': expectedScope.project,
        'project.getRootTrackGroup.exists': true
      };
      return {success: true, verified: true, executed: false, executionUnknown: false,
        value: values[path] ?? false, context: 'read:' + path, observedRevision: 1};
    },
    async call(command) {
      assert.equal(command.op, 'notes');
      assert.equal(command.context, 'offline-export-context');
      assert.deepEqual(command.cells, [{step: 2, pitch: 60}]);
      return {success: true, verified: true, executed: false, executionUnknown: false, data: {
        context: command.context,
        cursor: command.cursor,
        notesReadbackVerified: true,
        contextUnchanged: true,
        matchingReadPasses: 2,
        grid: {scopeVerified: true, navigationExecutionUnknown: false},
        windowSteps: 128,
        notes: [note],
        readScope: 'requested_cells',
        completeCursorWindow: false,
        cellsPerPass: 1,
        cells: [{...note, requestedCell: true}]
      }};
    }
  };

  const input = z.object(definitions.find(item => item.name === 'bitwig_export_note_window').schema).strict().parse({
    expectedScope,
    cursor: 'track',
    context: 'offline-export-context',
    channel: 0,
    cells: [{step: 2, pitch: 60}],
    stepSizeBeats: 0.25,
    acknowledgeRelativeGrid: true,
    render: 'basic_notes_without_expressions_or_playback_conditions',
    filename: 'fixture.mid',
    confirm: true,
    dryRun: false
  });
  const session = await connectOfflineMcpClient(service);
  let result;
  try {
    const response = await session.client.callTool({name: 'bitwig_export_note_window', arguments: input});
    assert.equal(response.isError, false, 'export-note-window SDK call succeeds');
    result = response.structuredContent;
  } finally {
    await session.close();
  }

  assert.equal(result.success, true);
  assert.equal(result.verified, true);
  assert.equal(result.executed, true);
  assert.equal(result.dawMutationsSubmitted, 0);
  assert.equal(result.nativeNoteSampleVerified, true);
  assert.equal(result.fileCreated, true);
  assert.equal(result.fileWritten, true);
  assert.equal(result.fileBytesVerified, true);
  assert.equal(result.decodedBasicNotesVerified, true);
  assert.equal(result.fullClipExportVerified, false);
  assert.equal(result.absoluteCoordinatesVerified, false);
  const exported = await readFile(join(outputDirectory, 'fixture.mid'));
  assert.equal(sha256(exported), result.sha256);
});

test('local file and MIDI tools preserve their contracts through the registered MCP SDK call handler', async t => {
  const base = await temporaryDirectory(t);
  const presets = join(base, 'presets');
  const audio = join(base, 'audio');
  const plugins = join(base, 'plugins');
  await Promise.all([mkdir(presets), mkdir(audio), mkdir(plugins)]);

  const midiPath = join(base, 'one-note.mid');
  const midiBytes = midiFixture();
  await writeFile(midiPath, midiBytes);
  await writeFile(join(presets, 'Synthetic Lead.bwpreset'), 'synthetic preset bytes');
  await writeFile(join(audio, 'loop.wav'), 'not decoded audio');
  const pluginPath = join(plugins, 'Synthetic.clap');
  await writeFile(pluginPath, Buffer.from('not a PE binary'));

  const presetMetadata = join(base, 'preset-paths.json');
  const audioMetadata = join(base, 'audio-paths.json');
  const pluginMetadata = join(base, 'plugin-paths.json');
  await Promise.all([
    jsonFile(presetMetadata, {roots: [{id: 'user', path: presets, origin: 'test-fixture'}]}),
    jsonFile(audioMetadata, {roots: [{id: 'user', path: audio, origin: 'test-fixture'}]}),
    jsonFile(pluginMetadata, {roots: [{path: plugins, format: 'clap', origin: 'test-fixture'}]}),
  ]);

  const expectedScope = {
    project: 'offline-fixture',
    projectRootId: 'offline-root',
    extensionInstanceId: '00000000-0000-4000-8000-000000000000',
    buildId: '0'.repeat(64),
  };
  const bridge = {connected: true, compatible: true, state: {
    extensionInstanceId: expectedScope.extensionInstanceId,
    buildId: expectedScope.buildId,
  }};
  const commands = [];
  const service = {
    presetLibraryMetadataFile: presetMetadata,
    audioLibraryMetadataFile: audioMetadata,
    audioAnalysisBackendFile: join(base, 'missing-backend.json'),
    pluginSearchMetadataFile: pluginMetadata,
    bridge,
    async read(path) {
      const values = {
        'project.getRootTrackGroup.channelId': expectedScope.projectRootId,
        'application.projectName': expectedScope.project,
        'project.getRootTrackGroup.exists': true,
      };
      return {success: true, verified: true, executed: false, executionUnknown: false,
        value: values[path] ?? false, context: 'read:' + path, observedRevision: 1};
    },
    async call(command) {
      commands.push(structuredClone(command));
      if (command.op === 'notes') {
        const cells = command.cells.map(cell => ({...cell, channel: command.channel, state: 'Empty'}));
        return {success: true, verified: true, executed: false, executionUnknown: false, data: {
          context: command.context, cursor: command.cursor, notesReadbackVerified: true,
          contextUnchanged: true, matchingReadPasses: 2,
          grid: {scopeVerified: true, navigationExecutionUnknown: false}, cells,
        }};
      }
      if (command.op === 'writeNotes' && command.dryRun === true) {
        return {success: true, verified: false, executed: false, executionUnknown: false, state: 'DRY_RUN'};
      }
      throw new Error('unexpected synthetic command: ' + command.op);
    },
  };

  const session = await connectOfflineMcpClient(service);
  const callTool = async (name, input, {expectedError = false} = {}) => {
    const definition = definitions.find(candidate => candidate.name === name);
    assert.ok(definition, 'missing MCP definition: ' + name);
    const args = z.object(definition.schema).parse(input);
    const response = await session.client.callTool({name, arguments: args});
    assert.equal(response.isError, expectedError, name + ' MCP error status changed: ' + JSON.stringify(response));
    return response.structuredContent;
  };

  try {
    const foundPresets = await callTool('bitwig_find_preset_files', {libraryId: 'user', limit: 4});
    assert.equal(foundPresets.success, true);
    assert.equal(foundPresets.executed, false);
    assert.equal(foundPresets.files[0].name, 'Synthetic Lead');

    const foundAudio = await callTool('bitwig_find_audio_files', {libraryId: 'user', query: 'loop', format: 'wav'});
    assert.equal(foundAudio.success, true);
    assert.equal(foundAudio.items[0].path, join(audio, 'loop.wav'));
    assert.equal(foundAudio.items[0].audioFormatVerified, false);

    const staleAudio = await callTool('bitwig_inspect_audio_file', {
      libraryId: 'user', path: join(audio, 'loop.wav'), expectedLocationFingerprint: '0'.repeat(64),
    }, {expectedError: true});
    assert.equal(staleAudio.success, false);
    assert.equal(staleAudio.error.code, 'AUDIO_LOCATION_CHANGED');
    assert.equal(staleAudio.dawCallsIssued, 0);

    const staleAnalysis = await callTool('bitwig_analyze_audio_file', {
      libraryId: 'user', path: join(audio, 'loop.wav'),
      expectedLocationFingerprint: '0'.repeat(64), expectedSha256: '1'.repeat(64),
    }, {expectedError: true});
    assert.equal(staleAnalysis.success, false);
    assert.equal(staleAnalysis.error.code, 'AUDIO_LOCATION_CHANGED');
    assert.equal(staleAnalysis.dawCallsIssued, 0);

    const foundPlugins = await callTool('bitwig_find_plugin_files', {query: 'Synthetic', format: 'clap'});
    assert.equal(foundPlugins.success, true);
    assert.equal(foundPlugins.items[0].path, pluginPath);
    assert.equal(foundPlugins.pluginCodeExecuted, false);

    const inspectedPlugin = await callTool('bitwig_inspect_plugin_file', {
      path: pluginPath, expectedLocationFingerprint: foundPlugins.items[0].locationFingerprint,
    });
    assert.equal(inspectedPlugin.success, true);
    assert.equal(inspectedPlugin.binaries[0].pe.validPeDll, false);
    assert.equal(inspectedPlugin.pluginCodeExecuted, false);

    const inspectedMidi = await callTool('bitwig_inspect_midi_file', {filePath: midiPath});
    assert.equal(inspectedMidi.success, true);
    assert.equal(inspectedMidi.decoded.tracks[0].notes[0].pitch, 60);
    assert.equal(inspectedMidi.nativeBitwigVerified, false);

    const importedMidi = await callTool('bitwig_import_midi_notes', {
      filePath: midiPath,
      expectedFileSha256: sha256(midiBytes),
      sourceTrack: 0,
      sourceChannel: 0,
      stepSizeBeats: 0.25,
      expectedScope,
      context: 'offline-sdk-import-context',
      acknowledgeRelativeGrid: true,
      acknowledgeBasicNotesOnly: true,
      confirm: true,
      dryRun: true,
    });
    assert.equal(importedMidi.success, true);
    assert.equal(importedMidi.state, 'DRY_RUN');
    assert.equal(importedMidi.executed, false);
    assert.equal(importedMidi.nativeBitwigVerified, false);
    assert.deepEqual(importedMidi.plan.notes.map(note => [note.step, note.pitch]), [[0, 60]]);
    assert.deepEqual(commands.map(command => command.op), ['notes', 'writeNotes']);
    assert.equal(commands[1].dryRun, true);
  } finally {
    await session.close();
  }
});

test('bitwig_import_midi_notes SDK handler writes and independently reads a synthetic relative-grid cell', async t => {
  const base = await temporaryDirectory(t);
  const filePath = join(base, 'one-note-relative-grid.mid');
  const bytes = midiFixture();
  await writeFile(filePath, bytes);
  const expectedScope = {
    project: 'offline-fixture',
    projectRootId: 'offline-root',
    extensionInstanceId: '00000000-0000-4000-8000-000000000000',
    buildId: '0'.repeat(64)
  };
  const bridge = {connected: true, compatible: true, state: {
    extensionInstanceId: expectedScope.extensionInstanceId,
    buildId: expectedScope.buildId
  }};
  const commands = [];
  const relativeCells = new Map();
  const cellKey = (channel, step, pitch) => `${channel}:${step}:${pitch}`;
  const readCell = (channel, cell) => ({
    ...cell,
    channel,
    ...(relativeCells.get(cellKey(channel, cell.step, cell.pitch)) ?? {state: 'Empty'})
  });
  const service = {
    bridge,
    async read(path) {
      const values = {
        'project.getRootTrackGroup.channelId': expectedScope.projectRootId,
        'application.projectName': expectedScope.project,
        'project.getRootTrackGroup.exists': true
      };
      return {success: true, verified: true, executed: false, executionUnknown: false,
        value: values[path] ?? false, context: 'synthetic-read:' + path, observedRevision: 1};
    },
    async call(command) {
      commands.push(structuredClone(command));
      if (command.op === 'notes') {
        const requested = command.cells ?? [];
        const first = requested.map(cell => readCell(command.channel, cell));
        const second = requested.map(cell => readCell(command.channel, cell));
        assert.deepEqual(second, first, 'the synthetic service returns two matching cell samples');
        const notes = second.filter(cell => cell.state === 'NoteOn').map(({state, ...note}) => note);
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          syntheticServiceOnly: true,
          nativeBitwigVerified: false,
          data: {
            context: command.context,
            cursor: command.cursor,
            notesReadbackVerified: true,
            contextUnchanged: true,
            matchingReadPasses: 2,
            grid: {scopeVerified: true, navigationExecutionUnknown: false},
            cells: second,
            notes,
            syntheticServiceOnly: true,
            nativeBitwigVerified: false
          }
        };
      }
      if (command.op === 'writeNotes' && command.dryRun === false) {
        for (const note of command.notes) {
          const key = cellKey(note.channel, note.step, note.pitch);
          if (relativeCells.has(key)) throw new Error('synthetic relative cell is already occupied');
          relativeCells.set(key, {
            state: 'NoteOn',
            velocity: note.velocity / 127,
            duration: note.duration
          });
        }
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          context: command.context,
          contextUnchanged: true,
          matchingReadTicks: 2,
          syntheticServiceOnly: true,
          nativeBitwigVerified: false
        };
      }
      throw new Error('unexpected synthetic command: ' + command.op);
    }
  };

  const session = await connectOfflineMcpClient(service);
  const callTool = async (name, input) => {
    const definition = definitions.find(candidate => candidate.name === name);
    assert.ok(definition, 'missing MCP definition: ' + name);
    const args = z.object(definition.schema).parse(input);
    const response = await session.client.callTool({name, arguments: args});
    assert.equal(response.isError, false, name + ' SDK call succeeds: ' + JSON.stringify(response));
    return response.structuredContent;
  };

  try {
    const imported = await callTool('bitwig_import_midi_notes', {
      filePath,
      expectedFileSha256: sha256(bytes),
      sourceTrack: 0,
      sourceChannel: 0,
      stepSizeBeats: 0.25,
      expectedScope,
      cursor: 'track',
      context: 'offline-sdk-relative-grid-import',
      acknowledgeRelativeGrid: true,
      acknowledgeBasicNotesOnly: true,
      confirm: true,
      dryRun: false
    });

    assert.equal(imported.success, true);
    assert.equal(imported.state, 'TARGET_STATE_VERIFIED');
    assert.equal(imported.executed, true);
    assert.equal(imported.nativeBitwigVerified, false);
    assert.equal(imported.absoluteCoordinatesVerified, false);
    assert.equal(imported.stepSizeObserved, false);
    assert.equal(imported.persistenceVerified, false);
    assert.deepEqual(imported.plan.notes.map(note => [note.channel, note.step, note.pitch, note.velocity, note.duration]), [
      [0, 0, 60, 100, 1]
    ]);
    assert.deepEqual(imported.actual.map(({channel, step, pitch, state, velocity, duration}) => ({channel, step, pitch, state, velocity, duration})), [
      {channel: 0, step: 0, pitch: 60, state: 'NoteOn', velocity: 100 / 127, duration: 1}
    ]);
    assert.equal(imported.receipts.length, 1);
    assert.equal(imported.receipts[0].syntheticServiceOnly, true);
    assert.equal(imported.receipts[0].nativeBitwigVerified, false);
    assert.deepEqual(commands.map(command => command.op), ['notes', 'writeNotes', 'notes']);
    assert.equal(commands[0].cursor, 'track');
    assert.deepEqual(commands[0].cells, [{step: 0, pitch: 60}]);
    assert.equal(commands[1].dryRun, false);
    assert.deepEqual(commands[1].notes.map(({channel, step, pitch}) => ({channel, step, pitch})), [
      {channel: 0, step: 0, pitch: 60}
    ]);

    const readback = await callTool('bitwig_get_notes', {
      cursor: 'track',
      channel: 0,
      cells: [{step: 0, pitch: 60}]
    });
    assert.equal(readback.syntheticServiceOnly, true);
    assert.equal(readback.nativeBitwigVerified, false);
    assert.deepEqual(readback.data.cells, [{
      step: 0, pitch: 60, channel: 0, state: 'NoteOn', velocity: 100 / 127, duration: 1
    }]);
    assert.deepEqual(commands.map(command => command.op), ['notes', 'writeNotes', 'notes', 'notes']);
    assert.deepEqual(commands[3].cells, [{step: 0, pitch: 60}]);
  } finally {
    await session.close();
  }
});
