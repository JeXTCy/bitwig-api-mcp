import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { OPENCODE_ROUTER_TOOLS } from '../src/opencode-slim-tool-router.mjs';
import { validateOpenCodeSlimLiveSessionManifest } from '../src/opencode-slim-live-binding.mjs';
import { observedBooleanBySuffix } from './deterministic-music-workflow-safety.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const SESSION_DIRECTORY = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021/sessions');
const RUN_DIRECTORY = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021/runs');
const BUILD_INFO_PATH = resolve(ROOT, 'release-candidates/note-preflight-evidence-20261010/build-info.json');
const ROUTER = resolve(ROOT, 'scripts/run-opencode-slim-router-stdio.mjs');
const BINDING = resolve(ROOT, 'src/opencode-slim-router-binding.mjs');
const PROJECT = 'MCP TEST OpenCode Native 20261024';
const EXPECTED_SCOPE = Object.freeze({ pid: 48512, port: 60783 });
const ORIGINAL_NOTES = Object.freeze([
  { channel: 0, step: 0, pitch: 60 },
  { channel: 0, step: 4, pitch: 64 },
  { channel: 0, step: 8, pitch: 67 },
  { channel: 0, step: 12, pitch: 72 }
]);
// This is the independently verified state left by the earlier one-time edit:
// step 0 was already changed to velocity 0.7, duration 0.75, transpose +2.
// Keep this baseline explicit so the new-note test never rewrites or silently
// normalizes any existing note.
const ORIGINAL_NOTE_BASELINE = Object.freeze([
  { ...ORIGINAL_NOTES[0], state: 'NoteOn', velocity: 0.7, duration: 0.75, transpose: 2 },
  { ...ORIGINAL_NOTES[1], state: 'NoteOn', velocity: 64 / 127, duration: 0.5, transpose: 0 },
  { ...ORIGINAL_NOTES[2], state: 'NoteOn', velocity: 64 / 127, duration: 0.5, transpose: 0 },
  { ...ORIGINAL_NOTES[3], state: 'NoteOn', velocity: 64 / 127, duration: 0.5, transpose: 0 }
]);
const NEW_NOTE = Object.freeze({ channel: 0, step: 14, pitch: 48, velocity: 64, duration: 0.5 });
const EDITED = Object.freeze({ velocity: 0.7, duration: 0.75, transpose: 2 });
const REQUIRED_READS = Object.freeze([
  'bitwig_list_tracks', 'bitwig_get_track', 'bitwig_list_devices', 'bitwig_get_device',
  'bitwig_list_scenes', 'bitwig_list_clips', 'bitwig_get_notes', 'bitwig_api_read', 'bitwig_transport'
]);
const REQUIRED_WRITES = Object.freeze(['bitwig_set_notes', 'bitwig_edit_notes']);
const closeTo = (actual, expected, tolerance = 1e-5) => Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance;
const sha256 = value => createHash('sha256').update(value).digest('hex');

function parseOptions(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    strict: true,
    allowPositionals: false,
    options: { manifest: { type: 'string' } }
  });
  assert.equal(positionals.length, 0, 'POSITIONAL_ARGUMENTS_NOT_ALLOWED');
  assert.ok(typeof values.manifest === 'string' && resolve(values.manifest) === values.manifest, 'ABSOLUTE_MANIFEST_REQUIRED');
  assert.equal(dirname(values.manifest).toLocaleLowerCase('en-US'), SESSION_DIRECTORY.toLocaleLowerCase('en-US'), 'MANIFEST_DIRECTORY_MISMATCH');
  assert.equal(basename(values.manifest).toLowerCase().endsWith('.json'), true, 'MANIFEST_EXTENSION_INVALID');
  return values.manifest;
}

function safeEnv(manifestPath) {
  const env = {};
  for (const key of ['PATH', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA']) {
    if (typeof process.env[key] === 'string') env[key] = process.env[key];
  }
  env.OPENCODE_SLIM_SESSION_MANIFEST = manifestPath;
  return env;
}

function safeFailureCode(error) {
  const message = typeof error?.message === 'string' ? error.message.split('\n', 1)[0] : '';
  const normalized = message.replace(/^(?:MCP error -\d+:\s*)+/i, '').trim();
  const match = normalized.match(/^(?:AssertionError \[[^\]]+\]:\s*)?([A-Z][A-Z0-9_:-]{1,119})(?=[:\s]|$)/);
  return match?.[1] ?? 'NATIVE_NOTE_RECONCILIATION_FAILED';
}

function noteKey(note) {
  return `${note.channel}:${note.step}:${note.pitch}`;
}

function noteAt(notes, target) {
  return notes.find(note => note.channel === target.channel && note.step === target.step && note.pitch === target.pitch);
}

function assertFourOriginalNotes(notes, { allowNew = false, editedNew = false } = {}) {
  assert.ok(Array.isArray(notes), 'NOTE_READBACK_ARRAY_MISSING');
  assert.equal(notes.length, allowNew ? 5 : 4, 'NOTE_COUNT_CHANGED');
  for (const expected of ORIGINAL_NOTE_BASELINE) {
    const note = noteAt(notes, expected);
    assert.ok(note && note.state === expected.state, 'ORIGINAL_NOTE_BASELINE_MISMATCH');
    assert.ok(closeTo(note.velocity, expected.velocity, 0.01), 'ORIGINAL_NOTE_BASELINE_MISMATCH');
    assert.ok(closeTo(note.duration, expected.duration), 'ORIGINAL_NOTE_BASELINE_MISMATCH');
    assert.ok(closeTo(note.transpose, expected.transpose), 'ORIGINAL_NOTE_BASELINE_MISMATCH');
  }
  const extra = noteAt(notes, NEW_NOTE);
  if (!allowNew) assert.equal(extra, undefined, 'NEW_NOTE_CELL_WAS_NOT_EMPTY');
  else {
    assert.ok(extra && extra.state === 'NoteOn', 'NEW_NOTE_MISSING');
    if (editedNew) {
      assert.ok(closeTo(extra.velocity, EDITED.velocity), 'EDITED_NOTE_VELOCITY_MISMATCH');
      assert.ok(closeTo(extra.duration, EDITED.duration), 'EDITED_NOTE_DURATION_MISMATCH');
      assert.ok(closeTo(extra.transpose, EDITED.transpose), 'EDITED_NOTE_TRANSPOSE_MISMATCH');
    } else {
      assert.ok(closeTo(extra.velocity, NEW_NOTE.velocity / 127, 0.01), 'CREATED_NOTE_VELOCITY_MISMATCH');
      assert.ok(closeTo(extra.duration, NEW_NOTE.duration), 'CREATED_NOTE_DURATION_MISMATCH');
      assert.ok(closeTo(extra.transpose, 0), 'CREATED_NOTE_TRANSPOSE_MISMATCH');
    }
  }
}

function assertProjectScope(value, manifest) {
  if (!Object.hasOwn(value ?? {}, 'projectScope')) return;
  const scope = value.projectScope;
  if (Object.hasOwn(value, 'extensionBindingVerified')) {
    assert.equal(value.extensionBindingVerified, true, 'EXTENSION_BINDING_NOT_VERIFIED');
  }
  assert.equal(scope?.project, manifest.scope.project, 'PROJECT_SCOPE_NAME_MISMATCH');
  assert.equal(scope?.projectRootId, manifest.scope.projectRootId, 'PROJECT_SCOPE_ROOT_MISMATCH');
  assert.equal(scope?.rootRevision, manifest.scope.rootRevision, 'PROJECT_ROOT_REVISION_MISMATCH');
  assert.equal(scope?.nameRevision, manifest.scope.projectNameRevision, 'PROJECT_NAME_REVISION_MISMATCH');
  assert.equal(scope?.extension?.build, manifest.scope.buildId, 'PROJECT_SCOPE_EXTENSION_BUILD_MISMATCH');
  assert.equal(scope?.extension?.instance, manifest.scope.extensionInstanceId, 'PROJECT_SCOPE_INSTANCE_MISMATCH');
}

const manifestPath = parseOptions(process.argv.slice(2));
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
const buildInfo = JSON.parse(await readFile(BUILD_INFO_PATH, 'utf8'));
validateOpenCodeSlimLiveSessionManifest(manifest, { expectedBackendBuildId: buildInfo.buildId });
assert.equal(manifest.scope.project, PROJECT, 'PROJECT_MISMATCH');
assert.equal(manifest.host.pid, EXPECTED_SCOPE.pid, 'HOST_PID_MISMATCH');
assert.equal(manifest.host.port, EXPECTED_SCOPE.port, 'HOST_PORT_MISMATCH');
assert.match(manifest.scope.extensionInstanceId ?? '', /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'EXTENSION_INSTANCE_MISMATCH');
assert.deepEqual(manifest.approval.approvedTools.read, REQUIRED_READS, 'READ_SCOPE_MISMATCH');
assert.deepEqual(manifest.approval.approvedTools.write, REQUIRED_WRITES, 'WRITE_SCOPE_MISMATCH');
assert.ok(manifest.approval.maxRoutedCalls >= 20, 'ROUTED_CALL_BUDGET_TOO_SMALL');

const runId = `${new Date().toISOString().replace(/[-:.]/g, '')}-${randomUUID().slice(0, 8)}`;
const runDirectory = resolve(RUN_DIRECTORY, `native-note-reconciliation-${runId}`);
await mkdir(RUN_DIRECTORY, { recursive: true });
await mkdir(runDirectory, { recursive: false });
const report = {
  schemaVersion: 1,
  runId,
  startedAt: new Date().toISOString(),
  status: 'NATIVE_NOTE_RECONCILIATION_PENDING',
  classification: 'NATIVE_NOTE_RECONCILIATION_PENDING',
  executionMode: 'DETERMINISTIC_MCP_STDIO_FULL191_ROUTER_NO_MODEL',
  workflowMode: 'NEW_NOTE_CELL_THEN_EDIT_WITH_UNCHANGED_HISTORICAL_NOTES',
  scope: {
    project: manifest.scope.project,
    projectRootId: manifest.scope.projectRootId,
    rootRevision: manifest.scope.rootRevision,
    projectNameRevision: manifest.scope.projectNameRevision,
    extensionBuildId: manifest.scope.buildId,
    backendBuildId: manifest.scope.backendBuildId,
    extensionInstanceId: manifest.scope.extensionInstanceId,
    hostPid: manifest.host.pid,
    bridgePort: manifest.host.port
  },
  routerTools: [],
  originalCatalogToolCount: null,
  originalContracts: [],
  reads: [],
  writes: [],
  writeCoverage: { attempted: [], executed: [], targetStateVerified: [], unknown: [], skipped: ['bitwig_create_track', 'bitwig_insert_device', 'bitwig_create_scene', 'bitwig_create_note_clip', 'bitwig_create_cue_marker'] },
  existingNoteCells: ORIGINAL_NOTES,
  existingNoteBaseline: ORIGINAL_NOTE_BASELINE,
  newNoteCell: { channel: NEW_NOTE.channel, step: NEW_NOTE.step, pitch: NEW_NOTE.pitch },
  noteReadbacks: [],
  preservedTrack: null,
  preservedDevice: null,
  nativeWrites: 0,
  nativeWriteCallsAttempted: 0,
  modelRequests: 0,
  automaticRetries: 0,
  arrangerWrite: false,
  saveOrReopen: false,
  transportStart: false,
  rawToolResultsPersisted: false,
  contextsPersisted: false,
  currentStage: 'router-discovery',
  failureStage: null,
  failureName: null,
  protocolErrorCode: null,
  lastCallFailure: null,
  failureCode: null
};

const client = new Client({ name: 'bitwig-opencode-router-note-reconciliation-test', version: '1' });
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [ROUTER, '--binding', BINDING],
  cwd: ROOT,
  env: safeEnv(manifestPath),
  stderr: 'pipe'
});
const stderrHash = createHash('sha256');
let stderrBytes = 0;
transport.stderr?.on('data', chunk => { stderrBytes += chunk.length; stderrHash.update(chunk); });
let writeAttempted = false;

async function routerCall(name, args) {
  return client.callTool({ name, arguments: args });
}

async function originalCall(name, args, { write = false } = {}) {
  report.currentStage = name;
  const approved = write ? manifest.approval.approvedTools.write : manifest.approval.approvedTools.read;
  assert.equal(approved.includes(name), true, 'ORIGINAL_TOOL_OUTSIDE_MANIFEST_SCOPE');
  if (write) {
    report.writeCoverage.attempted.push(name);
    writeAttempted = true;
  }
  let response;
  try {
    response = await routerCall('bitwig_catalog_call', { name, arguments: args });
  } catch (error) {
    report.lastCallFailure = {
      tool: name,
      errorName: typeof error?.name === 'string' ? error.name : null,
      protocolErrorCode: Number.isSafeInteger(error?.code) ? error.code : null,
      safeCode: safeFailureCode(error)
    };
    throw error;
  }
  const value = response?.structuredContent;
  if (response?.isError === true) {
    const text = response.content?.find(item => item?.type === 'text')?.text ?? '';
    const normalizedError = text.replace(/^(?:MCP error -\d+:\s*)+/i, '').trim();
    const mcpCode = normalizedError.match(/^([A-Z][A-Z0-9_:-]{1,119})(?=[:\s]|$)/)?.[1];
    const code = value?.error?.code
      ?? mcpCode
      ?? normalizedError.match(/\b([A-Z][A-Z0-9_:-]{1,119})\b/)?.[1]
      ?? 'MCP_TOOL_ERROR_UNCLASSIFIED';
    report.lastCallFailure = { tool: name, responseIsError: true, safeCode: code };
  }
  if (write) {
    if (response?.isError === true || !value || value.executionUnknown === true || value.executionUncertain === true
      || value.guardExecutionUnknown === true || value.executed === null) {
      report.writeCoverage.unknown.push(name);
    }
    const proof = value?.routerVerification;
    if (proof?.state === 'TARGET_STATE_VERIFIED') {
      assert.equal(['bitwig_set_notes', 'bitwig_edit_notes'].includes(name), true, 'TARGET_STATE_PROOF_TOOL_INVALID');
      assert.equal(proof.evidence, 'INDEPENDENT_BITWIG_NOTE_WINDOW_READBACK_AFTER_DISPATCH', 'TARGET_STATE_PROOF_EVIDENCE_INVALID');
      assert.equal(proof.noAutomaticRetry, true, 'TARGET_STATE_PROOF_RETRY_POLICY_INVALID');
      assert.equal(proof.verificationCode, 'NOTE_TARGET_STATE_TRANSITION_MATCHED', 'TARGET_STATE_PROOF_CODE_INVALID');
      assert.equal(typeof proof.executionUnknown, 'boolean', 'TARGET_STATE_PROOF_EXECUTION_STATE_MISSING');
      report.writeCoverage.targetStateVerified.push(name);
      report.writes.push({
        tool: name,
        receiptState: proof.executionUnknown ? 'EXECUTION_UNKNOWN' : 'EXECUTED',
        routerState: proof.state,
        verificationCode: proof.verificationCode,
        noAutomaticRetry: proof.noAutomaticRetry
      });
      return value;
    }
  }
  assert.equal(response?.isError, false, `${name.toUpperCase()}_MCP_ERROR`);
  assert.equal(value?.success, true, `${name.toUpperCase()}_SUCCESS_NOT_CONFIRMED`);
  assert.equal(value?.verified, true, `${name.toUpperCase()}_NOT_VERIFIED`);
  assert.notEqual(value?.executionUnknown, true, `${name.toUpperCase()}_EXECUTION_UNKNOWN`);
  assert.notEqual(value?.executionUncertain, true, `${name.toUpperCase()}_EXECUTION_UNCERTAIN`);
  assert.notEqual(value?.guardExecutionUnknown, true, `${name.toUpperCase()}_GUARD_UNKNOWN`);
  assertProjectScope(value, manifest);
  if (write) {
    assert.equal(value.executed, true, `${name.toUpperCase()}_NOT_EXECUTED`);
    report.nativeWrites++;
    report.writes.push({ tool: name, receiptState: 'EXECUTED', routerState: 'VERIFIED_BY_UPSTREAM_GATE', noAutomaticRetry: value.noAutomaticRetry === true });
  } else {
    report.reads.push({ tool: name, verified: true });
  }
  return value;
}

async function getNotes({ context } = {}) {
  const value = await originalCall('bitwig_get_notes', {
    cursor: 'selection', ...(context ? { context } : {}), channel: 0
  });
  assert.equal(value.data?.notesReadbackVerified, true, 'INDEPENDENT_NOTES_READBACK_NOT_VERIFIED');
  assert.ok(Number.isSafeInteger(value.data?.matchingReadPasses) && value.data.matchingReadPasses >= 2,
    'INDEPENDENT_NOTES_GETTER_PASSES_INCOMPLETE');
  assert.equal(value.data?.cursor, 'selection', 'NOTES_CURSOR_MISMATCH');
  assert.equal(typeof value.data?.context === 'string' && value.data.context.length > 0, true, 'NOTES_CONTEXT_MISSING');
  report.noteReadbacks.push({ matchingReadPasses: value.data.matchingReadPasses, noteCount: value.data.notes.length });
  return value;
}

async function searchAndDescribe() {
  const groups = await routerCall('bitwig_catalog_groups', {});
  assert.equal(groups?.isError, false, 'ROUTER_CATALOG_GROUPS_FAILED');
  report.originalCatalogToolCount = groups.structuredContent?.catalogToolCount;
  assert.equal(report.originalCatalogToolCount, 191, 'ORIGINAL_CATALOG_COUNT_MISMATCH');
  for (const [name, query] of [
    ['bitwig_get_notes', 'read MIDI notes'],
    ['bitwig_set_notes', 'write MIDI notes'],
    ['bitwig_edit_notes', 'edit MIDI note velocity duration transpose']
  ]) {
    const found = await routerCall('bitwig_catalog_search', { query, limit: 12 });
    assert.equal(found?.isError, false, 'CATALOG_SEARCH_FAILED');
    assert.equal(found.structuredContent?.matches?.some(item => item.name === name), true, `ORIGINAL_TOOL_SEARCH_MISSING_${name.toUpperCase()}`);
  }
  const names = [...REQUIRED_READS, ...REQUIRED_WRITES];
  for (let offset = 0; offset < names.length; offset += 8) {
    const described = await routerCall('bitwig_catalog_describe', { names: names.slice(offset, offset + 8) });
    assert.equal(described?.isError, false, 'CATALOG_DESCRIBE_FAILED');
    for (const entry of described.structuredContent?.tools ?? []) {
      const tool = entry?.tool;
      assert.equal(names.includes(tool?.name), true, 'UNEXPECTED_ORIGINAL_CONTRACT');
      assert.ok(tool?.inputSchema && typeof tool.inputSchema === 'object', 'ORIGINAL_CONTRACT_SCHEMA_MISSING');
      report.originalContracts.push({ name: tool.name, schemaSha256: sha256(JSON.stringify(tool.inputSchema)) });
    }
  }
  assert.deepEqual(report.originalContracts.map(item => item.name).sort(), [...names].sort(), 'ORIGINAL_CONTRACT_SET_MISMATCH');
}

function assertCertainWriteReceipt(response, name) {
  const value = response?.structuredContent;
  const proof = value?.routerVerification;
  if (proof?.state === 'TARGET_STATE_VERIFIED') return;
  assert.equal(response?.isError, false, `${name.toUpperCase()}_MCP_ERROR`);
  assert.equal(value?.success, true, `${name.toUpperCase()}_SUCCESS_NOT_CONFIRMED`);
  assert.equal(value?.verified, true, `${name.toUpperCase()}_NOT_VERIFIED`);
  assert.equal(value?.executed, true, `${name.toUpperCase()}_NOT_EXECUTED`);
  assert.notEqual(value?.executionUnknown, true, `${name.toUpperCase()}_EXECUTION_UNKNOWN`);
  assert.notEqual(value?.executionUncertain, true, `${name.toUpperCase()}_EXECUTION_UNCERTAIN`);
  assert.notEqual(value?.guardExecutionUnknown, true, `${name.toUpperCase()}_GUARD_UNKNOWN`);
}

try {
  await client.connect(transport);
  const tools = await client.listTools();
  report.routerTools = tools.tools.map(tool => tool.name);
  assert.deepEqual(report.routerTools, OPENCODE_ROUTER_TOOLS.map(tool => tool.name), 'ROUTER_DISCOVERY_MISMATCH');
  await searchAndDescribe();

  const tracksResult = await originalCall('bitwig_list_tracks', {});
  assert.equal(Array.isArray(tracksResult.tracks), true, 'TRACK_INVENTORY_MISSING');
  assert.equal(tracksResult.count, tracksResult.tracks.length, 'TRACK_COUNT_MISMATCH');
  const instrumentTracks = tracksResult.tracks.filter(track => track.type === 'Instrument');
  assert.equal(instrumentTracks.length, 1, 'ISOLATED_TEST_INSTRUMENT_TRACK_NOT_UNIQUE');
  const track = instrumentTracks[0];
  report.preservedTrack = {
    id: typeof track.id === 'string' ? track.id : null,
    name: typeof track.name === 'string' ? track.name : null,
    type: typeof track.type === 'string' ? track.type : null
  };
  assert.equal(typeof track.id, 'string', 'INSTRUMENT_TRACK_ID_MISSING');
  assert.equal(typeof track.name, 'string', 'INSTRUMENT_TRACK_NAME_MISSING');
  const trackRef = { id: track.id, name: track.name, nameMatch: 'exact' };
  const trackState = await originalCall('bitwig_get_track', { track: trackRef });
  assert.equal(trackState.track?.id, track.id, 'INSTRUMENT_TRACK_ID_CHANGED');
  assert.equal(trackState.track?.type, 'Instrument', 'INSTRUMENT_TRACK_TYPE_MISMATCH');
  assert.equal(typeof trackState.track?.arm, 'boolean', 'TRACK_ARM_STATE_UNAVAILABLE');
  report.preservedTrack = { id: track.id, name: track.name, type: trackState.track.type, arm: trackState.track.arm };

  const devices = await originalCall('bitwig_list_devices', { track: trackRef });
  const polysynthRows = (devices.devices ?? []).filter(device => device.name === 'Polysynth' && device.type === 'instrument');
  assert.equal(polysynthRows.length, 1, 'ISOLATED_TEST_POLYSYNTH_NOT_UNIQUE');
  const polysynth = polysynthRows[0];
  const deviceState = await originalCall('bitwig_get_device', {
    track: trackRef,
    device: { ...(polysynth.id ? { id: polysynth.id } : { index: polysynth.index }), name: 'Polysynth', nameMatch: 'exact' }
  });
  assert.equal(deviceState.device?.name, 'Polysynth', 'POLYSYNTH_READBACK_MISMATCH');
  assert.equal(deviceState.device?.id, polysynth.id, 'POLYSYNTH_ID_MISMATCH');
  report.preservedDevice = { id: polysynth.id, name: polysynth.name, index: polysynth.index, type: polysynth.type };

  const scenes = await originalCall('bitwig_list_scenes', { offset: 0, limit: 1024 });
  assert.equal(scenes.complete, true, 'SCENE_INVENTORY_INCOMPLETE');
  assert.equal(scenes.items?.length, scenes.totalItems, 'SCENE_INVENTORY_COUNT_MISMATCH');
  assert.ok(scenes.totalItems >= 1, 'TEST_SCENE_MISSING');
  const clips = await originalCall('bitwig_list_clips', { track: { id: track.id, nameMatch: 'exact' }, offset: 0, limit: 1 });
  assert.equal(clips.totalItems, scenes.totalItems, 'LAUNCHER_SCENE_COUNT_MISMATCH');
  assert.equal(clips.items?.length, 1, 'LAUNCHER_SLOT_READ_NOT_EXACTLY_ONE');
  assert.equal(clips.items[0]?.sceneIndex, 0, 'TARGET_CLIP_SCENE_NOT_ZERO');
  assert.equal(clips.items[0]?.hasContent, true, 'TARGET_NOTE_CLIP_MISSING');

  const transportState = await originalCall('bitwig_transport', { action: 'get' });
  const transportData = transportState.data ?? transportState.actual ?? transportState.state;
  assert.ok(transportData && typeof transportData === 'object', 'TRANSPORT_STATE_MISSING');
  const transportFlags = ['isPlaying', 'isArrangerRecordEnabled', 'isArrangerAutomationWriteEnabled', 'isClipLauncherAutomationWriteEnabled'];
  const flags = {};
  for (const suffix of transportFlags) {
    flags[suffix] = observedBooleanBySuffix(transportData, suffix);
  }
  report.transportBefore = flags;
  for (const suffix of transportFlags) {
    assert.equal(typeof flags[suffix], 'boolean', 'TRANSPORT_FLAG_NOT_STABLE');
    assert.equal(flags[suffix], false, 'TRANSPORT_OR_AUTOMATION_NOT_SAFE');
  }

  const before = await getNotes();
  assertFourOriginalNotes(before.data.notes);
  const baselineContext = before.data.context;
  const baselineKeys = before.data.notes.map(noteKey).sort();
  report.noteReadbacks[report.noteReadbacks.length - 1].state = 'four-original-notes-and-empty-target-confirmed';

  const setRequest = {
    cursor: 'selection', context: baselineContext, confirm: true, dryRun: false,
    notes: [NEW_NOTE]
  };
  report.currentStage = 'bitwig_set_notes';
  report.writeCoverage.attempted.push('bitwig_set_notes');
  writeAttempted = true;
  report.nativeWriteCallsAttempted++;
  let setResponse;
  try {
    setResponse = await routerCall('bitwig_catalog_call', { name: 'bitwig_set_notes', arguments: setRequest });
  } catch (error) {
    report.writeCoverage.unknown.push('bitwig_set_notes');
    throw error;
  }
  assertCertainWriteReceipt(setResponse, 'bitwig_set_notes');
  if (setResponse.structuredContent?.routerVerification?.state === 'TARGET_STATE_VERIFIED') {
    const proof = setResponse.structuredContent.routerVerification;
    assert.equal(proof.evidence, 'INDEPENDENT_BITWIG_NOTE_WINDOW_READBACK_AFTER_DISPATCH', 'SET_TARGET_PROOF_EVIDENCE_INVALID');
    assert.equal(proof.noAutomaticRetry, true, 'SET_TARGET_PROOF_RETRY_POLICY_INVALID');
    assert.equal(proof.verificationCode, 'NOTE_TARGET_STATE_TRANSITION_MATCHED', 'SET_TARGET_PROOF_CODE_INVALID');
    assert.equal(typeof proof.executionUnknown, 'boolean', 'SET_TARGET_PROOF_EXECUTION_STATE_MISSING');
    report.writeCoverage.targetStateVerified.push('bitwig_set_notes');
    report.writes.push({ tool: 'bitwig_set_notes', routerState: proof.state, receiptState: proof.executionUnknown ? 'EXECUTION_UNKNOWN' : 'EXECUTED', noAutomaticRetry: true });
  } else {
    assertProjectScope(setResponse.structuredContent, manifest);
    assert.equal(setResponse.structuredContent.executed, true, 'SET_NOTES_NOT_EXECUTED');
    report.writeCoverage.executed.push('bitwig_set_notes');
    report.writes.push({ tool: 'bitwig_set_notes', routerState: 'VERIFIED_BY_UPSTREAM_GATE', receiptState: 'EXECUTED', noAutomaticRetry: true });
  }

  const afterSet = await getNotes({ context: baselineContext });
  assertFourOriginalNotes(afterSet.data.notes, { allowNew: true });
  assert.deepEqual(afterSet.data.notes.filter(note => ORIGINAL_NOTES.some(target => noteKey(note) === noteKey(target))).map(noteKey).sort(), baselineKeys,
    'ORIGINAL_NOTE_CELL_SET_CHANGED_AFTER_SET');
  report.noteReadbacks[report.noteReadbacks.length - 1].state = 'new-note-read-back-and-original-four-unchanged';
  const created = noteAt(afterSet.data.notes, NEW_NOTE);
  assert.ok(created, 'NEW_NOTE_NOT_IN_INDEPENDENT_BITWIG_READBACK');

  const editRequest = {
    cursor: 'selection', context: afterSet.data.context, confirm: true, dryRun: false,
    notes: [{
      channel: NEW_NOTE.channel,
      step: NEW_NOTE.step,
      pitch: NEW_NOTE.pitch,
      expectedCurrent: { velocity: created.velocity, duration: created.duration, transpose: created.transpose },
      changes: EDITED
    }]
  };
  report.currentStage = 'bitwig_edit_notes';
  report.writeCoverage.attempted.push('bitwig_edit_notes');
  writeAttempted = true;
  report.nativeWriteCallsAttempted++;
  let editResponse;
  try {
    editResponse = await routerCall('bitwig_catalog_call', { name: 'bitwig_edit_notes', arguments: editRequest });
  } catch (error) {
    report.writeCoverage.unknown.push('bitwig_edit_notes');
    throw error;
  }
  assertCertainWriteReceipt(editResponse, 'bitwig_edit_notes');
  if (editResponse.structuredContent?.routerVerification?.state === 'TARGET_STATE_VERIFIED') {
    const proof = editResponse.structuredContent.routerVerification;
    assert.equal(proof.evidence, 'INDEPENDENT_BITWIG_NOTE_WINDOW_READBACK_AFTER_DISPATCH', 'EDIT_TARGET_PROOF_EVIDENCE_INVALID');
    assert.equal(proof.noAutomaticRetry, true, 'EDIT_TARGET_PROOF_RETRY_POLICY_INVALID');
    assert.equal(proof.verificationCode, 'NOTE_TARGET_STATE_TRANSITION_MATCHED', 'EDIT_TARGET_PROOF_CODE_INVALID');
    assert.equal(typeof proof.executionUnknown, 'boolean', 'EDIT_TARGET_PROOF_EXECUTION_STATE_MISSING');
    report.writeCoverage.targetStateVerified.push('bitwig_edit_notes');
    report.writes.push({ tool: 'bitwig_edit_notes', routerState: proof.state, receiptState: proof.executionUnknown ? 'EXECUTION_UNKNOWN' : 'EXECUTED', noAutomaticRetry: true });
  } else {
    assertProjectScope(editResponse.structuredContent, manifest);
    assert.equal(editResponse.structuredContent.executed, true, 'EDIT_NOTES_NOT_EXECUTED');
    report.writeCoverage.executed.push('bitwig_edit_notes');
    report.writes.push({ tool: 'bitwig_edit_notes', routerState: 'VERIFIED_BY_UPSTREAM_GATE', receiptState: 'EXECUTED', noAutomaticRetry: true });
  }

  const afterEdit = await getNotes({ context: afterSet.data.context });
  assertFourOriginalNotes(afterEdit.data.notes, { allowNew: true, editedNew: true });
  assert.deepEqual(afterEdit.data.notes.filter(note => ORIGINAL_NOTES.some(target => noteKey(note) === noteKey(target))).map(noteKey).sort(), baselineKeys,
    'ORIGINAL_NOTE_CELL_SET_CHANGED_AFTER_EDIT');
  const finalCreated = noteAt(afterEdit.data.notes, NEW_NOTE);
  report.noteReadbacks[report.noteReadbacks.length - 1].state = 'edited-new-note-read-back-and-original-four-unchanged';
  report.finalNote = {
    channel: finalCreated.channel,
    step: finalCreated.step,
    pitch: finalCreated.pitch,
    effectivePitch: finalCreated.pitch + finalCreated.transpose,
    velocity: finalCreated.velocity,
    duration: finalCreated.duration,
    transpose: finalCreated.transpose
  };

  const finalTrack = await originalCall('bitwig_get_track', { track: trackRef });
  assert.equal(finalTrack.track?.id, trackState.track.id, 'TRACK_ID_CHANGED_AFTER_NOTE_WRITES');
  assert.equal(finalTrack.track?.name, trackState.track.name, 'TRACK_NAME_CHANGED_AFTER_NOTE_WRITES');
  assert.equal(finalTrack.track?.type, trackState.track.type, 'TRACK_TYPE_CHANGED_AFTER_NOTE_WRITES');
  assert.equal(finalTrack.track?.arm, trackState.track.arm, 'TRACK_ARM_CHANGED_AFTER_NOTE_WRITES');
  const finalDevices = await originalCall('bitwig_list_devices', { track: trackRef });
  const initialDeviceRows = devices.devices.map(({ id, index, name, type }) => ({ id, index, name, type }));
  const finalDeviceRows = finalDevices.devices.map(({ id, index, name, type }) => ({ id, index, name, type }));
  assert.deepEqual(finalDeviceRows, initialDeviceRows, 'DEVICE_CHAIN_CHANGED_AFTER_NOTE_WRITES');
  const finalDevice = await originalCall('bitwig_get_device', {
    track: trackRef,
    device: { ...(polysynth.id ? { id: polysynth.id } : { index: polysynth.index }), name: 'Polysynth', nameMatch: 'exact' }
  });
  assert.equal(finalDevice.device?.id, deviceState.device.id, 'POLYSYNTH_ID_CHANGED_AFTER_NOTE_WRITES');
  assert.equal(finalDevice.device?.name, deviceState.device.name, 'POLYSYNTH_NAME_CHANGED_AFTER_NOTE_WRITES');
  report.finalPreservation = { trackArmUnchanged: true, trackIdUnchanged: true, deviceChainUnchanged: true, polysynthUnchanged: true, originalFourNotesUnchanged: true };
  assert.deepEqual(
    [...report.writeCoverage.executed, ...report.writeCoverage.targetStateVerified].sort(),
    [...REQUIRED_WRITES].sort(),
    'WRITE_TARGET_STATE_COVERAGE_INCOMPLETE'
  );
  report.nativeWrites = report.writeCoverage.executed.length + report.writeCoverage.targetStateVerified.length;
  report.status = 'NATIVE_PASS';
  report.classification = 'NATIVE_PASS';
} catch (error) {
  report.failureStage = report.currentStage;
  report.failureName = typeof error?.name === 'string' ? error.name : null;
  report.protocolErrorCode = Number.isSafeInteger(error?.code) ? error.code : null;
  report.failureCode = safeFailureCode(error);
  const latestWrite = report.writeCoverage.attempted.at(-1);
  if (writeAttempted && latestWrite
    && !report.writeCoverage.unknown.includes(latestWrite)
    && !report.writeCoverage.executed.includes(latestWrite)
    && !report.writeCoverage.targetStateVerified.includes(latestWrite)) {
    report.writeCoverage.unknown.push(latestWrite);
  }
  report.status = report.writeCoverage.unknown.length ? 'NATIVE_UNKNOWN' : 'NATIVE_PARTIAL_OR_BLOCKED';
  report.classification = report.status;
} finally {
  await client.close().catch(() => {});
  report.completedAt = new Date().toISOString();
  report.routerStderrBytes = stderrBytes;
  report.routerStderrSha256 = stderrHash.digest('hex');
  const reportPath = resolve(runDirectory, 'RESULT.json');
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx' });
  process.stdout.write(`${JSON.stringify({ ...report, reportPath }, null, 2)}\n`);
}

if (report.classification !== 'NATIVE_PASS') process.exitCode = 1;
