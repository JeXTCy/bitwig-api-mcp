import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { OPENCODE_ROUTER_TOOLS } from '../src/opencode-slim-tool-router.mjs';
import {
  assertCueMarkerPositionAvailable,
  assertDeterministicMusicWorkflowManifest,
  assertDeterministicMusicWriteReceipt,
  assertFreshDeterministicMusicHost,
  assertNativeMusicWorkflowCoverage,
  cueMarkerRowsAfterCreate,
  cueMarkerTargetFromTransportState,
  observedBooleanBySuffix,
  oneSlotLauncherReadArguments,
  stableCueMarkerBaseline,
  summarizeToolResult
} from './deterministic-music-workflow-safety.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const RUNNER = resolve(ROOT, 'scripts/run-opencode-slim-router-stdio.mjs');
const BINDING = resolve(ROOT, 'src/opencode-slim-router-binding.mjs');
const RUNS = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021/runs');
const CORE_WRITES = Object.freeze([
  'bitwig_create_track', 'bitwig_insert_device', 'bitwig_create_scene',
  'bitwig_create_note_clip', 'bitwig_set_notes', 'bitwig_edit_notes'
]);
const MARKER_WRITE = 'bitwig_create_cue_marker';
const CORE_SEARCHES = Object.freeze([
  ['bitwig_create_track', 'create instrument track'],
  ['bitwig_insert_device', 'insert Polysynth instrument device'],
  ['bitwig_create_scene', 'create empty launcher scene'],
  ['bitwig_create_note_clip', 'create Launcher MIDI clip'],
  ['bitwig_set_notes', 'set MIDI notes'],
  ['bitwig_edit_notes', 'edit MIDI note pitch duration velocity']
]);
const ROUTER_TOOLS = OPENCODE_ROUTER_TOOLS.map(tool => tool.name);
const MARKER_READS = Object.freeze(['bitwig_cue_markers', 'bitwig_nudge_transport']);
const CORE_READS = Object.freeze([
  'bitwig_list_tracks', 'bitwig_get_track', 'bitwig_find_device_files',
  'bitwig_list_devices', 'bitwig_get_device', 'bitwig_list_scenes',
  'bitwig_list_clips', 'bitwig_get_notes', 'bitwig_api_read'
]);
const CORE_CALL_BUDGET = 19;
const FULL_CALL_BUDGET = 28;
const sha256 = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const safeCode = value => {
  if (typeof value !== 'string') return 'UNCLASSIFIED_FAILURE';
  const match = value.match(/^(?:AssertionError \[[^\]]+\]:\s*)?([A-Z][A-Z0-9_:-]{1,119})(?=\s|$)/);
  return match?.[1] ?? 'UNCLASSIFIED_FAILURE';
};

function parseArgs(argv) {
  const options = new Map();
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    assert.ok(flag === '--manifest' || flag === '--execute' || flag === '--midi-only', 'ARGUMENT_UNKNOWN');
    if (flag === '--execute' || flag === '--midi-only') {
      assert.equal(options.has(flag), false, 'ARGUMENT_DUPLICATE');
      options.set(flag, true);
      continue;
    }
    assert.equal(options.has(flag), false, 'ARGUMENT_DUPLICATE');
    assert.ok(argv[i + 1] && !argv[i + 1].startsWith('--'), 'MANIFEST_PATH_REQUIRED');
    options.set(flag, argv[++i]);
  }
  assert.equal(options.get('--execute'), true, 'EXPLICIT_EXECUTE_FLAG_REQUIRED');
  const manifestPath = options.get('--manifest');
  assert.ok(typeof manifestPath === 'string' && resolve(manifestPath) === manifestPath, 'ABSOLUTE_MANIFEST_REQUIRED');
  return { manifestPath, midiOnly: options.get('--midi-only') === true };
}

function requireConfirmed(value, label) {
  assert.equal(value?.success, true, `${label}_SUCCESS_NOT_CONFIRMED`);
  assert.equal(value?.verified, true, `${label}_NOT_VERIFIED`);
  assert.notEqual(value?.executionUnknown, true, `${label}_EXECUTION_UNKNOWN`);
  assert.notEqual(value?.guardExecutionUnknown, true, `${label}_GUARD_UNKNOWN`);
  return value;
}

function extractPolysynthSource(result) {
  const files = Array.isArray(result?.files) ? result.files : [];
  const matches = files.filter(file => /polysynth/i.test(`${file.name ?? ''} ${file.filename ?? ''}`)
    && file.source?.kind === 'file'
    && typeof file.source.path === 'string'
    && /^[a-f0-9]{64}$/i.test(file.source.expectedSha256 ?? ''));
  assert.equal(matches.length, 1, 'POLYSYNTH_FILE_SOURCE_NOT_UNIQUE');
  return matches[0].source;
}

function notesFrom(result) {
  const data = result?.data;
  assert.equal(data?.notesReadbackVerified, true, 'NOTE_READBACK_NOT_VERIFIED');
  assert.ok(Array.isArray(data.notes), 'NOTE_READBACK_ARRAY_MISSING');
  return data.notes;
}

const options = parseArgs(process.argv.slice(2));
const manifest = JSON.parse(await readFile(options.manifestPath, 'utf8'));
const expectedProject = manifest.scope?.project;
const originals = options.midiOnly ? [...CORE_WRITES] : [...CORE_WRITES, MARKER_WRITE];
const writeTools = [...originals];
const searches = options.midiOnly
  ? [...CORE_SEARCHES]
  : [...CORE_SEARCHES, [MARKER_WRITE, 'create song cue marker']];
const requiredReadTools = options.midiOnly ? [...CORE_READS] : [...CORE_READS, ...MARKER_READS];
const requiredCalls = options.midiOnly ? CORE_CALL_BUDGET : FULL_CALL_BUDGET;
assertFreshDeterministicMusicHost(manifest.host);
assertDeterministicMusicWorkflowManifest(manifest, {
  project: expectedProject,
  hostPid: manifest.host?.pid,
  port: manifest.host?.port,
  writeTools,
  requiredReadTools,
  minimumCalls: requiredCalls
});

const runId = `${new Date().toISOString().replace(/[-:.]/g, '')}-${randomUUID().slice(0, 8)}`;
const runDirectory = resolve(RUNS, `deterministic-music-workflow-${runId}`);
await mkdir(runDirectory, { recursive: false });
const report = {
  schemaVersion: 1,
  runId,
  startedAt: new Date().toISOString(),
  executionMode: 'DETERMINISTIC_MCP_STDIO_NO_MODEL',
  workflowMode: options.midiOnly ? 'MIDI_CORE_ONLY' : 'CORE_PLUS_CUE_MARKER',
  status: 'NATIVE_WORKFLOW_INCOMPLETE',
  classification: 'NATIVE_PENDING',
  scope: {
    project: manifest.scope.project,
    projectRootId: manifest.scope.projectRootId,
    buildId: manifest.scope.buildId,
    extensionInstanceId: manifest.scope.extensionInstanceId,
    hostPid: manifest.host.pid,
    bridgePort: manifest.host.port,
    processStartedAt: manifest.host.processStartedAt,
    projectRootId: manifest.scope.projectRootId,
    rootRevision: manifest.scope.rootRevision,
    projectNameRevision: manifest.scope.projectNameRevision
  },
  routerTools: [],
  originalContracts: [],
  trackInventory: null,
  cueMarkerPreflight: null,
  writeCoverage: {
    attempted: [],
    executed: [],
    routerTargetStateVerified: [],
    independentlyVerified: [],
    unknown: [],
    notExecuted: [],
    pendingVerification: null,
    skipped: options.midiOnly ? [MARKER_WRITE] : []
  },
  steps: [],
  nativeWrites: 0,
  arrangerWrite: false,
  saveOrReopen: false,
  modelRequests: 0,
  retries: 0,
  rawToolResultsPersisted: false,
  rawContextsPersisted: false,
  failureCode: null
};

const client = new Client({ name: 'bitwig-deterministic-music-workflow', version: '1' });
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [RUNNER, '--binding', BINDING],
  cwd: ROOT,
  env: { ...process.env, OPENCODE_SLIM_SESSION_MANIFEST: options.manifestPath },
  stderr: 'pipe'
});
let stderr = Buffer.alloc(0);
transport.stderr?.on('data', chunk => { stderr = Buffer.concat([stderr, chunk]); });

async function callRouter(name, args) {
  return client.callTool({ name, arguments: args });
}

async function callOriginal(name, args, { write = false } = {}) {
  if (write) {
    assert.equal(report.writeCoverage.pendingVerification, null, 'PREVIOUS_WRITE_READBACK_REQUIRED');
    report.writeCoverage.attempted.push(name);
    report.currentStage = name;
  }
  let response;
  try {
    response = await callRouter('bitwig_catalog_call', { name, arguments: args });
  } catch (error) {
    if (write && !report.writeCoverage.unknown.includes(name)) report.writeCoverage.unknown.push(name);
    throw error;
  }
  const value = response?.structuredContent;
  const summary = summarizeToolResult(value);
  report.steps.push({ tool: name, callKind: write ? 'write' : 'read', ...summary });
  if (response?.isError !== false) {
    if (write) {
      if (value?.executed === false && value?.executionUnknown === false) report.writeCoverage.notExecuted.push(name);
      else if (!report.writeCoverage.unknown.includes(name)) report.writeCoverage.unknown.push(name);
    }
    assert.equal(response?.isError, false, `${name.toUpperCase()}_MCP_ERROR`);
  }
  if (write) {
    try {
      const receipt = assertDeterministicMusicWriteReceipt(value, name);
      report.writeCoverage.executed.push(name);
      if (receipt === 'ROUTER_TARGET_STATE_VERIFIED_EXECUTION_CONFIRMED') {
        report.writeCoverage.routerTargetStateVerified.push(name);
      }
      report.writeCoverage.pendingVerification = name;
      report.nativeWrites++;
      report.currentStage = `${name}:awaiting-independent-readback`;
      return value;
    } catch (error) {
      if (value?.executed === false && value?.executionUnknown === false) report.writeCoverage.notExecuted.push(name);
      else if (!report.writeCoverage.unknown.includes(name)) report.writeCoverage.unknown.push(name);
      throw error;
    }
  }
  report.currentStage = name;
  return requireConfirmed(value, name.toUpperCase());
}

function markWriteIndependentlyVerified(name) {
  assert.equal(report.writeCoverage.pendingVerification, name, 'WRITE_READBACK_TOOL_ORDER_MISMATCH');
  report.writeCoverage.independentlyVerified.push(name);
  report.writeCoverage.pendingVerification = null;
  report.currentStage = `${name}:independent-readback-verified`;
}

function holdPendingWriteAsUnknown() {
  const pending = report.writeCoverage.pendingVerification;
  if (pending && !report.writeCoverage.unknown.includes(pending)) report.writeCoverage.unknown.push(pending);
  report.writeCoverage.pendingVerification = null;
}

try {
  await client.connect(transport);
  const listed = await client.listTools();
  report.routerTools = listed.tools.map(tool => tool.name);
  assert.deepEqual(report.routerTools, ROUTER_TOOLS, 'ROUTER_DISCOVERY_MISMATCH');

  const groups = await callRouter('bitwig_catalog_groups', {});
  assert.equal(groups.structuredContent?.catalogToolCount, 191, 'ORIGINAL_CATALOG_COUNT_MISMATCH');

  for (const [name, query] of searches) {
    const page = await callRouter('bitwig_catalog_search', { query, limit: 12 });
    assert.ok(page.structuredContent?.matches?.some(item => item.name === name), `ORIGINAL_TOOL_SEARCH_MISSING_${name.toUpperCase()}`);
  }
  const described = await callRouter('bitwig_catalog_describe', { names: originals });
  const contracts = described.structuredContent?.tools ?? [];
  const contractNames = contracts.map(item => item?.tool?.name);
  assert.deepEqual(contractNames.sort(), [...originals].sort(), 'ORIGINAL_CONTRACT_SET_MISMATCH');
  report.originalContracts = contracts.map(item => ({
    name: item.tool.name,
    schemaSha256: sha256(item.tool.inputSchema),
    required: item.tool.inputSchema?.required ?? [],
    properties: Object.keys(item.tool.inputSchema?.properties ?? {}).sort()
  }));

  const inventory = await callOriginal('bitwig_list_tracks', {});
  assert.ok(Array.isArray(inventory.tracks), 'TRACK_INVENTORY_MISSING');
  report.trackInventory = {
    count: inventory.count,
    tracks: inventory.tracks.map(({ id, name, type, index, position }) => ({ id, name, type, index, position }))
  };
  if (inventory.tracks.length > 0) {
    for (const track of inventory.tracks.slice(0, 8)) {
      const state = await callOriginal('bitwig_get_track', { track: { id: track.id } });
      const values = state.state ?? {};
      report.trackInventory.trackStates ??= [];
      report.trackInventory.trackStates.push({
        id: track.id,
        name: track.name,
        type: track.type,
        arm: observedBooleanBySuffix(values, 'arm'),
        mute: observedBooleanBySuffix(values, 'mute'),
        stateSha256: sha256(values)
      });
    }
  }
  assert.equal(inventory.count, 0, 'TEST_PROJECT_NOT_EMPTY');
  assert.equal(inventory.tracks.length, 0, 'TEST_PROJECT_CONTAINS_TRACKS');

  const scenesBefore = await callOriginal('bitwig_list_scenes', { offset: 0, limit: 128 });
  assert.equal(scenesBefore.complete, true, 'INITIAL_SCENE_INVENTORY_INCOMPLETE');
  assert.equal(scenesBefore.totalItems, 0, 'TEST_PROJECT_ALREADY_HAS_SCENES');
  assert.deepEqual(scenesBefore.items, [], 'TEST_PROJECT_SCENE_LIST_NOT_EMPTY');
  report.sceneInventory = { initialCount: scenesBefore.totalItems, initialItemsSha256: sha256(scenesBefore.items) };

  let markerBaseline = null;
  let initialMarkerTarget = null;
  if (options.midiOnly) {
    report.cueMarkerPreflight = { status: 'NOT_IN_CORE_SCOPE', attempted: false };
  } else {
    const readMarkerWindow = () => callOriginal('bitwig_cue_markers', { request: { action: 'window' } });
    const initialMarkerFirst = await readMarkerWindow();
    const initialMarkerSecond = await readMarkerWindow();
    markerBaseline = stableCueMarkerBaseline(initialMarkerFirst, initialMarkerSecond, manifest.scope.projectRootId);
    assert.ok(markerBaseline.totalCount < markerBaseline.capacity, 'MUSIC_MARKER_BANK_FULL');
    const initialTransport = await callOriginal('bitwig_nudge_transport', { request: { action: 'state' } });
    initialMarkerTarget = cueMarkerTargetFromTransportState(initialTransport, {
      project: manifest.scope.project,
      projectRootId: manifest.scope.projectRootId
    });
    assertCueMarkerPositionAvailable(markerBaseline.rows, initialMarkerTarget.position);
    report.cueMarkerPreflight = {
      markerCount: markerBaseline.totalCount,
      markerCapacity: markerBaseline.capacity,
      positionBeats: initialMarkerTarget.position,
      markerRowsSha256: sha256(markerBaseline.rows)
    };
  }

  const deviceSearch = await callOriginal('bitwig_find_device_files', {
    query: 'Polysynth', match: 'contains', offset: 0, limit: 64
  });
  const source = extractPolysynthSource(deviceSearch);

  const trackName = `MCP OpenCode ${runId} Instrument`;
  const createdTrack = await callOriginal('bitwig_create_track', {
    type: 'instrument', position: -1, name: trackName, confirm: true, dryRun: false
  }, { write: true });
  const trackId = createdTrack.track?.id;
  assert.equal(typeof trackId, 'string', 'CREATED_TRACK_ID_MISSING');
  assert.ok(!Array.isArray(createdTrack.existingArmChanges) || createdTrack.existingArmChanges.length === 0, 'PREEXISTING_ARM_STATE_CHANGED');

  const tracksAfterCreate = await callOriginal('bitwig_list_tracks', {});
  const newTrack = tracksAfterCreate.tracks.filter(track => track.id === trackId && track.name === trackName && track.type === 'Instrument');
  assert.equal(newTrack.length, 1, 'CREATED_TRACK_NOT_IN_LIVE_INVENTORY');
  const trackRef = { id: trackId, name: trackName, nameMatch: 'exact' };
  await callOriginal('bitwig_get_track', { track: trackRef });
  markWriteIndependentlyVerified('bitwig_create_track');

  const deviceResult = await callOriginal('bitwig_insert_device', {
    track: trackRef,
    source,
    expectedDeviceName: 'Polysynth',
    confirm: true,
    dryRun: false
  }, { write: true });
  const devices = await callOriginal('bitwig_list_devices', { track: trackRef });
  const polysynths = (devices.devices ?? []).filter(device => device.name === 'Polysynth');
  assert.equal(polysynths.length, 1, 'POLYSYNTH_NOT_IN_LIVE_DEVICE_CHAIN');
  const device = polysynths[0];
  await callOriginal('bitwig_get_device', {
    track: trackRef,
    device: { ...(device.id ? { id: device.id } : { index: device.index }), name: 'Polysynth', nameMatch: 'exact' }
  });
  markWriteIndependentlyVerified('bitwig_insert_device');

  await callOriginal('bitwig_create_scene', {
    expectedCount: scenesBefore.totalItems,
    confirm: true,
    dryRun: false
  }, { write: true });
  const scenesAfterCreate = await callOriginal('bitwig_list_scenes', { offset: 0, limit: 128 });
  assert.equal(scenesAfterCreate.complete, true, 'CREATED_SCENE_INVENTORY_INCOMPLETE');
  assert.equal(scenesAfterCreate.totalItems, 1, 'CREATED_SCENE_COUNT_MISMATCH');
  assert.equal(scenesAfterCreate.items?.length, 1, 'CREATED_SCENE_ROW_MISSING');
  assert.equal(scenesAfterCreate.items[0].index, 0, 'CREATED_SCENE_INDEX_MISMATCH');
  report.sceneInventory.createdScene = { index: scenesAfterCreate.items[0].index, name: scenesAfterCreate.items[0].name ?? null };
  markWriteIndependentlyVerified('bitwig_create_scene');

  const freeSlot = await callOriginal('bitwig_list_clips', oneSlotLauncherReadArguments(trackId));
  const slotZero = (freeSlot.items ?? freeSlot.clips ?? []).find(item => item.sceneIndex === 0);
  assert.ok(slotZero && slotZero.hasContent === false, 'LAUNCHER_SCENE_ZERO_NOT_CONFIRMED_EMPTY');
  const clipResult = await callOriginal('bitwig_create_note_clip', {
    track: trackRef, sceneIndex: 0, lengthBeats: 16, confirm: true, dryRun: false
  }, { write: true });
  assert.equal(typeof clipResult.clipContext, 'string', 'NEW_CLIP_CONTEXT_MISSING');
  const clipContext = clipResult.clipContext;
  const clipAfterCreate = await callOriginal('bitwig_list_clips', oneSlotLauncherReadArguments(trackId));
  const createdSlot = (clipAfterCreate.items ?? clipAfterCreate.clips ?? []).find(item => item.sceneIndex === 0);
  assert.ok(createdSlot && createdSlot.hasContent === true, 'CREATED_CLIP_NOT_IN_LIVE_LAUNCHER_READBACK');
  const beforeNotes = await callOriginal('bitwig_get_notes', {
    cursor: 'selection', context: clipContext, channel: 0
  });
  assert.equal(notesFrom(beforeNotes).length, 0, 'NEW_CLIP_NOT_EMPTY');
  markWriteIndependentlyVerified('bitwig_create_note_clip');

  const requestedNotes = [
    { channel: 0, step: 0, pitch: 60, velocity: 64, duration: 0.5 },
    { channel: 0, step: 4, pitch: 64, velocity: 64, duration: 0.5 },
    { channel: 0, step: 8, pitch: 67, velocity: 64, duration: 0.5 },
    { channel: 0, step: 12, pitch: 72, velocity: 64, duration: 0.5 }
  ];
  await callOriginal('bitwig_set_notes', {
    cursor: 'selection', context: clipContext, confirm: true, dryRun: false, notes: requestedNotes
  }, { write: true });
  const noteCells = requestedNotes.map(({ step, pitch }) => ({ step, pitch }));
  const noteReadback = await callOriginal('bitwig_get_notes', {
    cursor: 'selection', context: clipContext, channel: 0, cells: noteCells
  });
  const createdNotes = notesFrom(noteReadback);
  assert.equal(createdNotes.length, 4, 'FOUR_NOTES_NOT_IN_LIVE_READBACK');
  for (const requested of requestedNotes) {
    const actual = createdNotes.find(note => note.channel === requested.channel
      && note.step === requested.step && note.pitch === requested.pitch);
    assert.ok(actual && actual.state === 'NoteOn', 'SET_NOTE_TARGET_MISSING');
    assert.ok(Math.abs(actual.velocity - requested.velocity / 127) <= 1e-5, 'SET_NOTE_VELOCITY_MISMATCH');
    assert.ok(Math.abs(actual.duration - requested.duration) <= 1e-5, 'SET_NOTE_DURATION_MISMATCH');
    assert.ok(Math.abs(actual.transpose) <= 1e-5, 'SET_NOTE_TRANSPOSE_NOT_DEFAULT');
  }
  markWriteIndependentlyVerified('bitwig_set_notes');
  const target = createdNotes.find(note => note.step === 0 && note.pitch === 60 && note.state === 'NoteOn');
  assert.ok(target, 'EDIT_TARGET_NOTE_MISSING');
  assert.ok(Number.isFinite(target.velocity) && Number.isFinite(target.duration), 'EDIT_TARGET_NOTE_VALUES_MISSING');
  assert.ok(Number.isFinite(target.transpose), 'NOTE_TRANSPOSE_NOT_INDEPENDENTLY_READABLE');
  const editContext = noteReadback.data.context;
  assert.equal(typeof editContext, 'string', 'FRESH_NOTE_CONTEXT_MISSING');

  await callOriginal('bitwig_edit_notes', {
    cursor: 'selection', context: editContext, confirm: true, dryRun: false,
    notes: [{
      channel: 0, step: target.step, pitch: target.pitch,
      expectedCurrent: { velocity: target.velocity, duration: target.duration, transpose: target.transpose },
      changes: { velocity: 0.7, duration: 0.75, transpose: 2 }
    }]
  }, { write: true });
  const editedReadback = await callOriginal('bitwig_get_notes', {
    cursor: 'selection', context: editContext, channel: 0
  });
  const notesAfterEdit = notesFrom(editedReadback);
  assert.equal(notesAfterEdit.length, 4, 'EDIT_CHANGED_NOTE_COUNT');
  const edited = notesAfterEdit.find(note => note.step === target.step && note.pitch === target.pitch);
  assert.ok(edited, 'EDITED_NOTE_NOT_IN_LIVE_READBACK');
  assert.ok(Math.abs(edited.velocity - 0.7) <= 1e-5, 'EDITED_NOTE_VELOCITY_MISMATCH');
  assert.ok(Math.abs(edited.duration - 0.75) <= 1e-5, 'EDITED_NOTE_DURATION_MISMATCH');
  assert.ok(Math.abs(edited.transpose - 2) <= 1e-5, 'EDITED_NOTE_PITCH_TRANSPOSE_MISMATCH');
  for (const original of createdNotes.filter(note => note.step !== target.step || note.pitch !== target.pitch)) {
    const after = notesAfterEdit.find(note => note.channel === original.channel
      && note.step === original.step && note.pitch === original.pitch);
    assert.ok(after, 'EDIT_COLLATERAL_NOTE_MISSING');
    assert.equal(after.velocity, original.velocity, 'EDIT_COLLATERAL_VELOCITY_CHANGED');
    assert.equal(after.duration, original.duration, 'EDIT_COLLATERAL_DURATION_CHANGED');
    assert.equal(after.transpose, original.transpose, 'EDIT_COLLATERAL_TRANSPOSE_CHANGED');
  }
  markWriteIndependentlyVerified('bitwig_edit_notes');

  let cueMarkerResult = { status: 'NOT_RUN_MIDI_ONLY_MODE' };
  if (!options.midiOnly) {
    const readMarkerWindow = () => callOriginal('bitwig_cue_markers', { request: { action: 'window' } });
    const finalMarkerFirst = await readMarkerWindow();
    const finalMarkerSecond = await readMarkerWindow();
    const finalMarkerBaseline = stableCueMarkerBaseline(finalMarkerFirst, finalMarkerSecond, manifest.scope.projectRootId);
    assert.deepEqual(finalMarkerBaseline.rows, markerBaseline.rows, 'MUSIC_MARKER_BASELINE_CHANGED_DURING_WORKFLOW');
    assert.equal(finalMarkerBaseline.totalCount, markerBaseline.totalCount, 'MUSIC_MARKER_COUNT_CHANGED_DURING_WORKFLOW');
    assert.equal(finalMarkerBaseline.capacity, markerBaseline.capacity, 'MUSIC_MARKER_CAPACITY_CHANGED_DURING_WORKFLOW');
    const finalTransport = await callOriginal('bitwig_nudge_transport', { request: { action: 'state' } });
    const finalMarkerTarget = cueMarkerTargetFromTransportState(finalTransport, {
      project: manifest.scope.project,
      projectRootId: manifest.scope.projectRootId
    });
    assert.equal(finalMarkerTarget.position, initialMarkerTarget.position, 'MUSIC_MARKER_TRANSPORT_POSITION_CHANGED');
    assertCueMarkerPositionAvailable(finalMarkerBaseline.rows, finalMarkerTarget.position);

    const markerName = `MCP OpenCode ${runId} Cue`;
    const markerCreated = await callOriginal('bitwig_create_cue_marker', {
      expectedScope: {
        project: manifest.scope.project,
        projectRootId: manifest.scope.projectRootId,
        buildId: manifest.scope.buildId,
        extensionInstanceId: manifest.scope.extensionInstanceId
      },
      markerContext: finalMarkerSecond.actual.context,
      transportContext: finalTransport.actual.context,
      expectedPositionBeats: finalMarkerTarget.position,
      name: markerName,
      confirm: true,
      acknowledgeNoAutomaticRollback: true,
      acknowledgeUnverifiedMarkerIdentity: true,
      dryRun: false
    }, { write: true });
    assert.equal(markerCreated.namedMarkerVerified, true, 'MUSIC_NAMED_CUE_MARKER_NOT_VERIFIED');
    const markerAfterFirst = await readMarkerWindow();
    const markerAfterSecond = await readMarkerWindow();
    const expectedMarkerRows = cueMarkerRowsAfterCreate(finalMarkerBaseline.rows, {
      name: markerName,
      positionBeats: finalMarkerTarget.position
    });
    const markerAfter = stableCueMarkerBaseline(markerAfterFirst, markerAfterSecond, manifest.scope.projectRootId);
    assert.deepEqual(markerAfter.rows, expectedMarkerRows, 'MUSIC_CUE_MARKER_INDEPENDENT_READBACK_MISMATCH');
    assert.equal(markerAfter.totalCount, finalMarkerBaseline.totalCount + 1, 'MUSIC_CUE_MARKER_COUNT_DELTA_MISMATCH');
    assert.equal(markerAfter.capacity, finalMarkerBaseline.capacity, 'MUSIC_CUE_MARKER_CAPACITY_CHANGED');
    cueMarkerResult = {
      status: 'NATIVE_PASS',
      name: markerName,
      positionBeats: finalMarkerTarget.position,
      beforeCount: finalMarkerBaseline.totalCount,
      afterCount: markerAfter.totalCount,
      beforeRowsSha256: sha256(finalMarkerBaseline.rows),
      afterRowsSha256: sha256(markerAfter.rows),
      independentWindowReads: 2,
      persistentIdentityVerified: false
    };
    markWriteIndependentlyVerified(MARKER_WRITE);
  }

  assertNativeMusicWorkflowCoverage(writeTools, report.writeCoverage);

  report.musicWorkflow = {
    track: { id: trackId, name: trackName, type: newTrack[0].type },
    device: { name: device.name, id: device.id ?? null, sourceSha256: source.expectedSha256 },
    scene: { index: scenesAfterCreate.items[0].index, name: scenesAfterCreate.items[0].name ?? null },
    launcherClip: {
      sceneIndex: 0,
      lengthBeats: clipResult.lengthBeats,
      cursorSha256: typeof clipResult.cursor === 'string' ? sha256(clipResult.cursor) : null
    },
    notes: { count: createdNotes.length, cells: createdNotes.map(({ channel, step, pitch, velocity, duration }) => ({ channel, step, pitch, velocity, duration })), relativeGridOnly: true, stepSizeObserved: false },
    editedNote: { channel: edited.channel, step: edited.step, pitchCoordinate: edited.pitch, transpose: edited.transpose, velocity: edited.velocity, duration: edited.duration, effectivePitch: edited.pitch + edited.transpose },
    cueMarker: cueMarkerResult
  };
  report.status = 'NATIVE_PASS';
  report.classification = 'NATIVE_PASS';
} catch (error) {
  if (report.writeCoverage.pendingVerification) holdPendingWriteAsUnknown();
  report.failureCode = safeCode(error?.message);
  report.failureStage = report.currentStage ?? null;
  report.status = report.writeCoverage.unknown.length > 0
    ? 'NATIVE_UNKNOWN'
    : report.nativeWrites > 0
      ? 'NATIVE_PARTIAL'
      : report.writeCoverage.notExecuted.length > 0
        ? 'NATIVE_FAIL_BEFORE_WRITE'
        : 'NATIVE_BLOCKED';
  report.classification = report.status;
} finally {
  await client.close().catch(() => {});
  report.completedAt = new Date().toISOString();
  holdPendingWriteAsUnknown();
  report.routerStderrBytes = stderr.length;
  report.routerStderrSha256 = createHash('sha256').update(stderr).digest('hex');
  const resultPath = resolve(runDirectory, 'RESULT.json');
  await writeFile(resultPath, `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx' });
  process.stdout.write(`${JSON.stringify({ ...report, reportPath: resultPath })}\n`);
}

if (report.classification !== 'NATIVE_PASS') process.exitCode = 1;
