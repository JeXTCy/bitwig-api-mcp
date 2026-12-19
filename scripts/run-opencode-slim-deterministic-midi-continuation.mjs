import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { relative, resolve, sep } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { OPENCODE_ROUTER_TOOLS } from '../src/opencode-slim-tool-router.mjs';
import {
  assertMidiWriteReadiness,
  assertVerifiedSceneInventory,
  assertDeterministicMusicWorkflowManifest,
  assertNativeReadSourceForMidiContinuation,
  MIDI_CONTINUATION_REQUIRED_ROUTED_CALLS,
  MIDI_CONTINUATION_REQUIRED_READ_TOOLS,
  MIDI_CONTINUATION_WRITE_TOOLS,
  observedBooleanBySuffix,
  oneSlotLauncherReadArguments,
  summarizeToolResult
} from './deterministic-music-workflow-safety.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const RUNNER = resolve(ROOT, 'scripts/run-opencode-slim-router-stdio.mjs');
const BINDING = resolve(ROOT, 'src/opencode-slim-router-binding.mjs');
const RUNS = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021/runs');
const SCENE_PREVERIFIED_WRITES = Object.freeze([
  'bitwig_create_note_clip', 'bitwig_set_notes', 'bitwig_edit_notes'
]);
const CLIP_PREVERIFIED_WRITES = Object.freeze(['bitwig_set_notes', 'bitwig_edit_notes']);
const REQUIRED_CALLS = MIDI_CONTINUATION_REQUIRED_ROUTED_CALLS;
const sha256 = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const safeCode = value => {
  if (typeof value !== 'string') return 'UNCLASSIFIED_FAILURE';
  const mcpFailure = value.match(/^MCP error -\d+:\s*([A-Z][A-Z0-9_:-]{1,119})(?=\s|$)/);
  if (mcpFailure) return mcpFailure[1];
  const match = value.match(/^(?:AssertionError \[[^\]]+\]:\s*)?([A-Z][A-Z0-9_:-]{1,119})(?=\s|$)/);
  return match?.[1] ?? 'UNCLASSIFIED_FAILURE';
};

function parseOptions(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    strict: true,
    allowPositionals: false,
    options: {
      manifest: { type: 'string' },
      'source-run-id': { type: 'string' },
      'source-read-result': { type: 'string' },
      'scene-already-verified': { type: 'boolean', default: false },
      'clip-already-verified': { type: 'boolean', default: false },
      execute: { type: 'boolean', default: false }
    }
  });
  assert.equal(positionals.length, 0, 'ARGUMENT_POSITIONAL_NOT_ALLOWED');
  assert.equal(values.execute, true, 'EXPLICIT_EXECUTE_FLAG_REQUIRED');
  assert.ok(typeof values.manifest === 'string' && resolve(values.manifest) === values.manifest,
    'ABSOLUTE_MANIFEST_REQUIRED');
  const sourceRunId = values['source-run-id'];
  const sourceReadResultPath = values['source-read-result'];
  assert.equal(Boolean(sourceRunId) !== Boolean(sourceReadResultPath), true, 'SOURCE_EVIDENCE_REQUIRED');
  if (sourceRunId) {
    assert.match(sourceRunId, /^\d{8}T\d{9}Z-[a-f0-9]{8}$/, 'SOURCE_RUN_ID_INVALID');
  }
  if (sourceReadResultPath) {
    assert.equal(resolve(sourceReadResultPath), sourceReadResultPath, 'SOURCE_READ_RESULT_ABSOLUTE_PATH_REQUIRED');
    const relativePath = relative(RUNS, sourceReadResultPath);
    assert.ok(relativePath && relativePath !== '..' && !relativePath.startsWith('..' + sep)
      && !relativePath.startsWith(sep) && !relativePath.includes('..' + sep), 'SOURCE_READ_RESULT_OUTSIDE_RUNS');
    const parts = relativePath.split(sep);
    assert.equal(parts.length, 2, 'SOURCE_READ_RESULT_PATH_INVALID');
    assert.match(parts[0], /^native-g0-track-device-read-\d{8}T\d{9}Z-[a-f0-9]{8}$/i, 'SOURCE_READ_RESULT_RUN_INVALID');
    assert.equal(parts[1], 'RESULT.json', 'SOURCE_READ_RESULT_FILENAME_INVALID');
  }
  return {
    manifestPath: values.manifest,
    sourceRunId: sourceRunId ?? null,
    sourceReadResultPath: sourceReadResultPath ?? null,
    sceneAlreadyVerified: values['scene-already-verified'] || values['clip-already-verified'],
    clipAlreadyVerified: values['clip-already-verified']
  };
}

function notesFrom(value) {
  assert.equal(value?.data?.notesReadbackVerified, true, 'NOTE_READBACK_NOT_VERIFIED');
  assert.ok(Array.isArray(value.data.notes), 'NOTE_READBACK_ARRAY_MISSING');
  return value.data.notes;
}

const options = parseOptions(process.argv.slice(2));
const REMAINING_WRITES = options.clipAlreadyVerified
  ? CLIP_PREVERIFIED_WRITES
  : options.sceneAlreadyVerified
  ? SCENE_PREVERIFIED_WRITES
  : MIDI_CONTINUATION_WRITE_TOOLS;
const manifest = JSON.parse(await readFile(options.manifestPath, 'utf8'));
const sourceResultPath = options.sourceReadResultPath ?? resolve(RUNS, `deterministic-music-workflow-${options.sourceRunId}`, 'RESULT.json');
if (options.sourceReadResultPath) {
  const sourceInfo = await lstat(sourceResultPath);
  assert.ok(sourceInfo.isFile() && !sourceInfo.isSymbolicLink(), 'SOURCE_READ_RESULT_NOT_REGULAR_FILE');
}
const sourceReport = JSON.parse(await readFile(sourceResultPath, 'utf8'));
const project = manifest.scope?.project;
assertDeterministicMusicWorkflowManifest(manifest, {
  project,
  hostPid: 48512,
  port: 60783,
  writeTools: [...REMAINING_WRITES],
  requiredReadTools: [...MIDI_CONTINUATION_REQUIRED_READ_TOOLS],
  minimumCalls: REQUIRED_CALLS
});
assert.deepEqual(manifest.approval.approvedTools.read, [...MIDI_CONTINUATION_REQUIRED_READ_TOOLS],
  'MIDI_READ_SCOPE_MISMATCH');
let sourceTrack;
if (options.sourceReadResultPath) {
  sourceTrack = assertNativeReadSourceForMidiContinuation(sourceReport, {
    project,
    projectRootId: manifest.scope.projectRootId,
    buildId: manifest.scope.buildId,
    extensionInstanceId: manifest.scope.extensionInstanceId,
    backendBuildId: manifest.scope.backendBuildId,
    hostPid: manifest.host.pid,
    port: manifest.host.port
  });
  if (options.sceneAlreadyVerified) {
    assert.equal(sourceReport.launcherScenes?.sceneTotalItems, 1, 'SOURCE_VERIFIED_SCENE_COUNT_MISMATCH');
    assert.equal(sourceReport.launcherScenes?.firstSlot?.sceneIndex, 0, 'SOURCE_VERIFIED_SCENE_INDEX_MISMATCH');
    assert.equal(sourceReport.launcherScenes?.firstSlot?.hasContent, options.clipAlreadyVerified,
      'SOURCE_VERIFIED_SCENE_SLOT_STATE_MISMATCH');
  }
} else {
  assert.equal(sourceReport.runId, options.sourceRunId, 'SOURCE_RUN_ID_MISMATCH');
  assert.equal(sourceReport.scope?.project, project, 'SOURCE_PROJECT_MISMATCH');
  assert.equal(sourceReport.scope?.projectRootId, manifest.scope.projectRootId, 'SOURCE_ROOT_MISMATCH');
  assert.equal(sourceReport.scope?.buildId, manifest.scope.buildId, 'SOURCE_BUILD_MISMATCH');
  assert.equal(sourceReport.scope?.hostPid, manifest.host.pid, 'SOURCE_HOST_MISMATCH');
  assert.equal(sourceReport.scope?.bridgePort, manifest.host.port, 'SOURCE_PORT_MISMATCH');
  assert.deepEqual(sourceReport.writeCoverage?.executed, ['bitwig_create_track', 'bitwig_insert_device'],
    'SOURCE_WRITE_COVERAGE_MISMATCH');
  for (const name of ['bitwig_create_track', 'bitwig_insert_device']) {
    const step = sourceReport.steps?.find(item => item.tool === name && item.callKind === 'write');
    assert.equal(step?.success, true, name.toUpperCase() + '_NOT_SUCCESSFUL');
    assert.equal(step?.verified, true, name.toUpperCase() + '_NOT_VERIFIED');
    assert.equal(step?.executed, true, name.toUpperCase() + '_NOT_EXECUTED');
  }
  sourceTrack = {
    trackId: sourceReport.musicWorkflow?.track?.id,
    trackName: 'MCP OpenCode ' + options.sourceRunId + ' Instrument',
    deviceId: sourceReport.musicWorkflow?.device?.id ?? null
  };
}

const runId = `${new Date().toISOString().replace(/[-:.]/g, '')}-${randomUUID().slice(0, 8)}`;
const runDirectory = resolve(RUNS, `deterministic-midi-continuation-${runId}`);
await mkdir(runDirectory, { recursive: false });
const originalTrackName = sourceTrack.trackName;
const expectedTrackId = sourceTrack.trackId;
const report = {
  schemaVersion: 1,
  runId,
  sourceRunId: options.sourceRunId,
  sourceReadResult: options.sourceReadResultPath,
  startedAt: new Date().toISOString(),
  executionMode: 'DETERMINISTIC_MCP_STDIO_NO_MODEL',
  workflowMode: 'MIDI_CORE_CONTINUATION',
  status: 'NATIVE_WORKFLOW_INCOMPLETE',
  classification: 'NATIVE_PENDING',
  scope: {
    project,
    projectRootId: manifest.scope.projectRootId,
    buildId: manifest.scope.buildId,
    extensionInstanceId: manifest.scope.extensionInstanceId,
    hostPid: manifest.host.pid,
    bridgePort: manifest.host.port
  },
  routerTools: [],
  originalContracts: [],
  steps: [],
  preflight: { sourceTrackId: expectedTrackId, sourceDeviceId: sourceTrack.deviceId, ownedTrackArmObserved: false, ownedTrackArm: null },
  sceneAlreadyVerified: options.sceneAlreadyVerified,
  clipAlreadyVerified: options.clipAlreadyVerified,
  writeCoverage: {
    attempted: [],
    executed: [],
    unknown: [],
    skipped: [
      ...(options.sceneAlreadyVerified ? ['bitwig_create_scene'] : []),
      ...(options.clipAlreadyVerified ? ['bitwig_create_note_clip'] : []),
      'bitwig_create_track', 'bitwig_insert_device', 'bitwig_create_cue_marker'
    ]
  },
  nativeWrites: 0,
  arrangerWrite: false,
  saveOrReopen: false,
  modelRequests: 0,
  retries: 0,
  writeOutcomeUnknown: false,
  rawToolResultsPersisted: false,
  rawContextsPersisted: false,
  failureCode: null
};

const client = new Client({ name: 'bitwig-deterministic-midi-continuation', version: '1' });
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
  const approved = write ? manifest.approval.approvedTools.write : manifest.approval.approvedTools.read;
  assert.equal(approved.includes(name), true, 'WORKFLOW_TOOL_OUTSIDE_APPROVED_SCOPE');
  if (write) report.writeCoverage.attempted.push(name);
  let response;
  try {
    response = await callRouter('bitwig_catalog_call', { name, arguments: args });
  } catch (error) {
    if (write) {
      report.writeCoverage.unknown.push(name);
      report.writeOutcomeUnknown = true;
    }
    throw error;
  }
  const value = response?.structuredContent;
  if (value !== undefined) report.steps.push({ tool: name, callKind: write ? 'write' : 'read', ...summarizeToolResult(value) });
  if (write && value?.executed === true) report.nativeWrites++;
  if (write && (response?.isError === true || value === undefined
    || value?.executionUnknown === true || value?.executionUncertain === true
    || value?.guardExecutionUnknown === true
    || (value?.executed !== true && value?.executed !== false))) {
    report.writeCoverage.unknown.push(name);
    report.writeOutcomeUnknown = true;
  }
  assert.equal(response?.isError, false, `${name.toUpperCase()}_MCP_ERROR`);
  assert.equal(value?.success, true, `${name.toUpperCase()}_SUCCESS_NOT_CONFIRMED`);
  assert.equal(value?.verified, true, `${name.toUpperCase()}_NOT_VERIFIED`);
  assert.notEqual(value?.executionUnknown, true, `${name.toUpperCase()}_EXECUTION_UNKNOWN`);
  assert.notEqual(value?.guardExecutionUnknown, true, `${name.toUpperCase()}_GUARD_UNKNOWN`);
  if (write) assert.equal(value?.executed, true, `${name.toUpperCase()}_NOT_EXECUTED`);
  return value;
}

try {
  await client.connect(transport);
  const listed = await client.listTools();
  report.routerTools = listed.tools.map(tool => tool.name);
  assert.deepEqual(report.routerTools, OPENCODE_ROUTER_TOOLS.map(tool => tool.name), 'ROUTER_DISCOVERY_MISMATCH');
  const groups = await callRouter('bitwig_catalog_groups', {});
  assert.equal(groups.structuredContent?.catalogToolCount, 191, 'ORIGINAL_CATALOG_COUNT_MISMATCH');
  const searches = [
    ...(!options.sceneAlreadyVerified ? [['bitwig_create_scene', 'create empty scene']] : []),
    ...(!options.clipAlreadyVerified ? [['bitwig_create_note_clip', 'create launcher MIDI clip']] : []),
    ['bitwig_set_notes', 'write MIDI notes'],
    ['bitwig_edit_notes', 'edit MIDI note velocity duration transpose']
  ];
  for (const [name, query] of searches) {
    const page = await callRouter('bitwig_catalog_search', { query, limit: 12 });
    assert.ok(page.structuredContent?.matches?.some(item => item.name === name),
      'ORIGINAL_TOOL_SEARCH_MISSING_' + name.toUpperCase());
  }
  const describedNames = [...REMAINING_WRITES, ...MIDI_CONTINUATION_REQUIRED_READ_TOOLS];
  const contracts = [];
  for (let offset = 0; offset < describedNames.length; offset += 8) {
    const described = await callRouter('bitwig_catalog_describe', {
      names: describedNames.slice(offset, offset + 8)
    });
    contracts.push(...(described.structuredContent?.tools ?? []));
  }
  const contractNames = contracts.map(item => item?.tool?.name);
  assert.deepEqual(contractNames.sort(), [...describedNames].sort(), 'ORIGINAL_CONTRACT_SET_MISMATCH');
  report.originalContracts = contracts.map(item => ({
    name: item.tool.name,
    schemaSha256: sha256(item.tool.inputSchema),
    properties: Object.keys(item.tool.inputSchema?.properties ?? {}).sort()
  }));

  const trackListing = await callOriginal('bitwig_list_tracks', {});
  const matchingTracks = (trackListing.tracks ?? []).filter(item =>
    item.id === expectedTrackId && item.name === originalTrackName && item.type === 'Instrument');
  assert.equal(matchingTracks.length, 1, 'SOURCE_INSTRUMENT_TRACK_NOT_UNIQUE');
  const trackRef = { id: expectedTrackId, name: originalTrackName, nameMatch: 'exact' };
  const trackState = await callOriginal('bitwig_get_track', { track: trackRef });
  const track = trackState.track;
  assert.ok(track && track.name === originalTrackName && track.type === 'Instrument'
    && typeof track.id === 'string' && track.id.length > 0, 'OWNED_INSTRUMENT_TRACK_NOT_UNIQUE');
  assert.equal(track.id, expectedTrackId, 'SOURCE_TRACK_ID_CHANGED');
  const trackArm = trackState.track?.arm;
  report.preflight.ownedTrackArmObserved = typeof trackArm === 'boolean';
  report.preflight.ownedTrackArm = typeof trackArm === 'boolean' ? trackArm : null;
  const transportState = await callOriginal('bitwig_transport', { action: 'get' });
  const readiness = assertMidiWriteReadiness({
    trackArm,
    transportSnapshot: transportState.data ?? transportState.actual ?? transportState.state
  });
  report.preflight.transportFlags = readiness.transportFlags;

  const deviceInventory = await callOriginal('bitwig_list_devices', { track: trackRef });
  const instruments = (deviceInventory.devices ?? []).filter(device => device.name === 'Polysynth');
  assert.equal(instruments.length, 1, 'OWNED_POLYSYNTH_NOT_UNIQUE');
  const device = instruments[0];
  if (sourceTrack.deviceId) assert.equal(device.id, sourceTrack.deviceId, 'SOURCE_POLYSYNTH_ID_CHANGED');
  const initialDeviceInventory = (deviceInventory.devices ?? []).map(({ id, index, name, type }) => ({ id, index, name, type }));
  await callOriginal('bitwig_get_device', {
    track: trackRef,
    device: { ...(device.id ? { id: device.id } : { index: device.index }), name: 'Polysynth', nameMatch: 'exact' }
  });

  const sceneInventory = await callOriginal('bitwig_list_scenes', { offset: 0, limit: 1024 });
  assert.equal(sceneInventory.complete, true, 'SCENE_INVENTORY_NOT_COMPLETE');
  assert.ok(Number.isSafeInteger(sceneInventory.totalItems) && sceneInventory.totalItems >= 0,
    'SCENE_COUNT_NOT_CONFIRMED');
  assert.ok(Array.isArray(sceneInventory.items) && sceneInventory.items.length === sceneInventory.totalItems,
    'SCENE_INVENTORY_COUNT_MISMATCH');
  report.preflight.sceneCountBefore = sceneInventory.totalItems;
  let targetSceneIndex = 0;
  if (options.sceneAlreadyVerified) {
    report.preflight.sceneCountAfter = assertVerifiedSceneInventory(sceneInventory, {
      clipAlreadyVerified: options.clipAlreadyVerified
    });
  } else {
    assert.equal(sceneInventory.totalItems, 0, 'SCENE_BASELINE_NOT_EMPTY');

    const createdScene = await callOriginal('bitwig_create_scene', {
      expectedCount: 0, confirm: true, dryRun: false
    }, { write: true });
    report.writeCoverage.executed.push('bitwig_create_scene');
    assert.equal(createdScene.previousCount, 0, 'SCENE_CREATE_PREVIOUS_COUNT_MISMATCH');
    assert.equal(createdScene.actualCount, 1, 'SCENE_CREATE_RESULT_COUNT_MISMATCH');

    const afterScene = await callOriginal('bitwig_list_scenes', { offset: 0, limit: 1024 });
    assert.equal(afterScene.complete, true, 'SCENE_READBACK_NOT_COMPLETE');
    assert.equal(afterScene.totalItems, 1, 'SCENE_CREATE_READBACK_COUNT_MISMATCH');
    assert.equal(afterScene.items?.length, 1, 'SCENE_CREATE_READBACK_INCOMPLETE');
    assert.equal(afterScene.items[0].sceneIndex ?? afterScene.items[0].index, 0,
      'SCENE_CREATE_INDEX_MISMATCH');
    assert.equal(afterScene.items[0].clipCount, 0, 'SCENE_CREATE_NOT_EMPTY');
    report.preflight.sceneCountAfter = 1;
  }

  let slotInventory = null;
  let emptySlot = null;
  const checkedSlots = [];
  const firstSlotInventory = await callOriginal('bitwig_list_clips', oneSlotLauncherReadArguments(track.id, 0));
  const totalScenes = firstSlotInventory.totalItems;
  report.preflight.launcherTotalScenes = Number.isSafeInteger(totalScenes) ? totalScenes : null;
  assert.ok(Number.isSafeInteger(totalScenes) && totalScenes > 0, 'LAUNCHER_SCENE_COUNT_NOT_CONFIRMED');
  const sceneScanLimit = Math.min(totalScenes, 8);
  if (options.clipAlreadyVerified) {
    const rows = firstSlotInventory.items ?? firstSlotInventory.clips ?? [];
    emptySlot = rows.find(candidate => candidate.sceneIndex === 0 && candidate.hasContent === true);
    assert.equal(rows.length, 1, 'VERIFIED_CLIP_SLOT_READ_NOT_BOUNDED');
    assert.ok(emptySlot, 'VERIFIED_CLIP_NOT_PRESENT_IN_LAUNCHER');
    checkedSlots.push({ sceneIndex: 0, returned: 1, hasContent: true });
    report.preflight.launcherSlotsChecked = checkedSlots;
  } else {
    for (let sceneIndex = 0; sceneIndex < sceneScanLimit; sceneIndex++) {
      slotInventory = sceneIndex === 0
        ? firstSlotInventory
        : await callOriginal('bitwig_list_clips', oneSlotLauncherReadArguments(track.id, sceneIndex));
      const pageItems = slotInventory.items ?? slotInventory.clips ?? [];
      const item = pageItems.find(candidate => candidate.sceneIndex === sceneIndex);
      checkedSlots.push({ sceneIndex, returned: pageItems.length, hasContent: typeof item?.hasContent === 'boolean' ? item.hasContent : null });
      report.preflight.launcherSlotsChecked = checkedSlots;
      if (!item || pageItems.length !== 1 || typeof item.hasContent !== 'boolean') {
        throw new Error('LAUNCHER_SLOT_STATE_NOT_CONFIRMED');
      }
      if (item.hasContent === false) {
        emptySlot = item;
        break;
      }
    }
    assert.ok(emptySlot && emptySlot.sceneIndex === targetSceneIndex, 'CREATED_SCENE_SLOT_NOT_EMPTY');
    assert.ok(emptySlot, 'NO_EMPTY_LAUNCHER_SLOT_CONFIRMED');
  }
  report.preflight.launcherTargetSceneIndex = emptySlot.sceneIndex;
  let clip = null;
  if (!options.clipAlreadyVerified) {
    clip = await callOriginal('bitwig_create_note_clip', {
      track: trackRef, sceneIndex: emptySlot.sceneIndex, lengthBeats: 16, confirm: true, dryRun: false
    }, { write: true });
    report.writeCoverage.executed.push('bitwig_create_note_clip');
    assert.equal(typeof clip.clipContext, 'string', 'NEW_CLIP_CONTEXT_MISSING');
  }
  const createdSlot = await callOriginal('bitwig_list_clips', oneSlotLauncherReadArguments(track.id, 0));
  const createdSlotRow = (createdSlot.items ?? createdSlot.clips ?? []).find(item => item.sceneIndex === 0);
  assert.equal(createdSlot.totalItems, 1, 'CREATED_CLIP_SLOT_COUNT_MISMATCH');
  assert.equal(createdSlotRow?.hasContent, true, 'CREATED_CLIP_NOT_IN_LAUNCHER');
  const clipLength = await callOriginal('bitwig_api_read', {
    path: 'launcherSelection.getLoopLength', mode: 'normalized'
  });
  assert.ok(Number.isFinite(clipLength.value) && Math.abs(clipLength.value - 16) <= 1e-5,
    'CREATED_CLIP_LENGTH_INDEPENDENT_READ_MISMATCH');

  let clipContext = clip?.clipContext ?? null;
  const before = options.clipAlreadyVerified
    ? await callOriginal('bitwig_get_notes', { cursor: 'selection', channel: 0 })
    : await callOriginal('bitwig_get_notes', { cursor: 'selection', context: clipContext, channel: 0 });
  if (options.clipAlreadyVerified) clipContext = before.data?.context;
  assert.equal(typeof clipContext, 'string', 'MIDI_CLIP_CONTEXT_NOT_OBSERVED');
  assert.equal(notesFrom(before).length, 0, 'NEW_CLIP_NOT_EMPTY');
  const requested = [
    { channel: 0, step: 0, pitch: 60, velocity: 64, duration: 0.5 },
    { channel: 0, step: 4, pitch: 64, velocity: 64, duration: 0.5 },
    { channel: 0, step: 8, pitch: 67, velocity: 64, duration: 0.5 },
    { channel: 0, step: 12, pitch: 72, velocity: 64, duration: 0.5 }
  ];
  await callOriginal('bitwig_set_notes', {
    cursor: 'selection', context: clipContext, confirm: true, dryRun: false, notes: requested
  }, { write: true });
  report.writeCoverage.executed.push('bitwig_set_notes');
  const noteReadback = await callOriginal('bitwig_get_notes', {
    cursor: 'selection', context: clipContext, channel: 0,
    cells: requested.map(({ step, pitch }) => ({ step, pitch }))
  });
  const created = notesFrom(noteReadback);
  assert.equal(created.length, 4, 'FOUR_NOTES_NOT_IN_LIVE_READBACK');
  const target = created.find(note => note.step === 0 && note.pitch === 60 && note.state === 'NoteOn');
  assert.ok(target && [target.velocity, target.duration, target.transpose].every(Number.isFinite), 'EDIT_TARGET_NOTE_VALUES_MISSING');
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
  report.writeCoverage.executed.push('bitwig_edit_notes');
  const edited = notesFrom(await callOriginal('bitwig_get_notes', {
    cursor: 'selection', context: editContext, channel: 0, cells: [{ step: target.step, pitch: target.pitch }]
  })).find(note => note.step === target.step && note.pitch === target.pitch);
  assert.ok(edited, 'EDITED_NOTE_NOT_IN_LIVE_READBACK');
  assert.ok(Math.abs(edited.velocity - 0.7) <= 1e-5, 'EDITED_NOTE_VELOCITY_MISMATCH');
  assert.ok(Math.abs(edited.duration - 0.75) <= 1e-5, 'EDITED_NOTE_DURATION_MISMATCH');
  assert.ok(Math.abs(edited.transpose - 2) <= 1e-5, 'EDITED_NOTE_PITCH_TRANSPOSE_MISMATCH');

  const finalTracks = await callOriginal('bitwig_list_tracks', {});
  const finalTrackMatches = (finalTracks.tracks ?? []).filter(item =>
    item.id === expectedTrackId && item.name === originalTrackName && item.type === 'Instrument');
  assert.equal(finalTrackMatches.length, 1, 'SOURCE_TRACK_CHANGED_DURING_MIDI_WRITES');
  const finalTrackState = await callOriginal('bitwig_get_track', { track: trackRef });
  assert.equal(finalTrackState.track?.id, track.id, 'SOURCE_TRACK_ID_CHANGED_AFTER_WRITES');
  assert.equal(finalTrackState.track?.name, track.name, 'SOURCE_TRACK_NAME_CHANGED_AFTER_WRITES');
  assert.equal(finalTrackState.track?.type, track.type, 'SOURCE_TRACK_TYPE_CHANGED_AFTER_WRITES');
  assert.equal(finalTrackState.track?.arm, trackArm, 'SOURCE_TRACK_ARM_CHANGED_AFTER_WRITES');
  const finalDevices = await callOriginal('bitwig_list_devices', { track: trackRef });
  const finalDeviceRows = (finalDevices.devices ?? []).map(({ id, index, name, type }) => ({ id, index, name, type }));
  assert.deepEqual(finalDeviceRows, initialDeviceInventory, 'SOURCE_DEVICE_CHAIN_CHANGED_AFTER_MIDI_WRITES');
  const finalPolysynths = finalDeviceRows.filter(item => item.name === 'Polysynth');
  assert.equal(finalPolysynths.length, 1, 'SOURCE_POLYSYNTH_COUNT_CHANGED_AFTER_WRITES');
  assert.equal(finalPolysynths[0].id, sourceTrack.deviceId ?? device.id, 'SOURCE_POLYSYNTH_ID_CHANGED_AFTER_WRITES');
  await callOriginal('bitwig_get_device', {
    track: trackRef,
    device: { ...(device.id ? { id: device.id } : { index: device.index }), name: 'Polysynth', nameMatch: 'exact' }
  });

  report.musicWorkflow = {
    track: { id: track.id, name: track.name, type: track.type, armed: readiness.trackArm },
    device: { name: device.name },
    launcherClip: { sceneIndex: emptySlot.sceneIndex, lengthBeats: clipLength.value },
    notes: created.map(({ channel, step, pitch, velocity, duration }) => ({ channel, step, pitch, velocity, duration })),
    editedNote: { step: edited.step, pitchCoordinate: edited.pitch, transpose: edited.transpose, effectivePitch: edited.pitch + edited.transpose, velocity: edited.velocity, duration: edited.duration },
    arrangerPlacement: 'NOT_TESTED',
    cueMarker: 'DEFERRED'
  };
  report.status = 'NATIVE_MIDI_CORE_PASS';
  report.classification = 'NATIVE_MIDI_CORE_PASS';
} catch (error) {
  report.failureCode = safeCode(error?.message);
  report.status = report.writeOutcomeUnknown
    ? 'NATIVE_MIDI_CONTINUATION_UNKNOWN'
    : report.nativeWrites > 0 ? 'NATIVE_MIDI_CONTINUATION_PARTIAL' : 'NATIVE_MIDI_CONTINUATION_BLOCKED';
  report.classification = report.writeOutcomeUnknown
    ? 'NATIVE_UNKNOWN'
    : report.nativeWrites > 0 ? 'NATIVE_PARTIAL' : 'NATIVE_BLOCKED';
} finally {
  await client.close().catch(() => {});
  report.completedAt = new Date().toISOString();
  report.routerStderrBytes = stderr.length;
  report.routerStderrSha256 = createHash('sha256').update(stderr).digest('hex');
  const reportPath = resolve(runDirectory, 'RESULT.json');
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx' });
  process.stdout.write(`${JSON.stringify({ ...report, reportPath })}\n`);
}

if (report.classification !== 'NATIVE_MIDI_CORE_PASS') process.exitCode = 1;
