import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { OPENCODE_ROUTER_TOOLS } from '../src/opencode-slim-tool-router.mjs';
import { validateOpenCodeSlimLiveSessionManifest } from '../src/opencode-slim-live-binding.mjs';
import { observedBooleanBySuffix, oneSlotLauncherReadArguments } from './deterministic-music-workflow-safety.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const SESSION_DIRECTORY = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021/sessions');
const RUN_DIRECTORY = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021/runs');
const BUILD_INFO_PATH = resolve(ROOT, 'release-candidates/note-preflight-evidence-20261010/build-info.json');
const ROUTER = resolve(ROOT, 'scripts/run-opencode-slim-router-stdio.mjs');
const BINDING = resolve(ROOT, 'src/opencode-slim-router-binding.mjs');
const PROJECT = 'MCP TEST OpenCode ReceiptFix 20261024';
const EXPECTED_HOST = Object.freeze({ pid: 148536, port: 60783 });
const EXPECTED_TRACK = Object.freeze({ id: 'ad944eab-ebf8-4262-ade0-b8ac73e88178', name: 'Inst 1', type: 'Instrument' });
const REQUIRED_READS = Object.freeze([
  'bitwig_list_tracks', 'bitwig_get_track', 'bitwig_list_scenes', 'bitwig_list_clips',
  'bitwig_get_notes', 'bitwig_transport'
]);
const REQUIRED_WRITES = Object.freeze([
  'bitwig_create_note_clip', 'bitwig_set_notes', 'bitwig_edit_notes'
]);
const NOTES = Object.freeze([
  Object.freeze({ channel: 0, step: 2, pitch: 55, velocity: 80, duration: 0.5 }),
  Object.freeze({ channel: 0, step: 18, pitch: 62, velocity: 80, duration: 0.5 }),
  Object.freeze({ channel: 0, step: 34, pitch: 69, velocity: 80, duration: 0.5 }),
  Object.freeze({ channel: 0, step: 50, pitch: 74, velocity: 80, duration: 0.5 })
]);
const EDIT_TARGET = NOTES[0];
const EDIT = Object.freeze({ velocity: 0.68, duration: 0.75, transpose: 3 });
const TARGET_SLOT = 1;
const CLIP_LENGTH_BEATS = 16;
const closeTo = (actual, expected, tolerance = 1e-5) => Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance;
const sha256 = value => createHash('sha256').update(value).digest('hex');

function parseOptions(argv) {
  const { values, positionals } = parseArgs({
    args: argv, strict: true, allowPositionals: false,
    options: { manifest: { type: 'string' }, g0: { type: 'string' } }
  });
  assert.equal(positionals.length, 0, 'POSITIONAL_ARGUMENTS_NOT_ALLOWED');
  for (const key of ['manifest', 'g0']) {
    assert.ok(typeof values[key] === 'string' && resolve(values[key]) === values[key], `ABSOLUTE_${key.toUpperCase()}_PATH_REQUIRED`);
  }
  assert.equal(dirname(values.manifest).toLocaleLowerCase('en-US'), SESSION_DIRECTORY.toLocaleLowerCase('en-US'), 'MANIFEST_DIRECTORY_MISMATCH');
  assert.match(basename(values.manifest), /^[0-9a-f-]{36}\.json$/i, 'MANIFEST_FILENAME_INVALID');
  assert.equal(values.g0.startsWith(resolve(ROOT, 'drafts') + '\\'), true, 'G0_PATH_OUTSIDE_DRAFTS');
  assert.match(basename(values.g0), /^G0_FULL191_SCOPE_VERIFIED_READ_ONLY_[A-Z0-9_.-]+\.json$/i, 'G0_FILENAME_INVALID');
  return values;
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
  return match?.[1] ?? 'NATIVE_RECEIPTFIX_TEST_FAILED';
}

function noteKey(note) {
  return `${note.channel}:${note.step}:${note.pitch}`;
}

function assertManifestBoundToFreshG0(manifest, g0) {
  assert.equal(g0.status, 'G0_SCOPE_VERIFIED_READ_ONLY', 'FRESH_G0_NOT_PASSED');
  assert.equal(Date.now() - Date.parse(g0.capturedAt) <= 5 * 60_000, true, 'G0_STALE');
  assert.equal(g0.authorizedManifestCreated, false, 'G0_ALREADY_USED');
  assert.equal(g0.nativeWrites, 0, 'G0_CONTAINED_WRITES');
  assert.equal(g0.routedCalls, 0, 'G0_CONTAINED_ROUTED_CALLS');
  assert.equal(g0.host.pid, EXPECTED_HOST.pid, 'G0_HOST_PID_MISMATCH');
  assert.equal(g0.host.port, EXPECTED_HOST.port, 'G0_HOST_PORT_MISMATCH');
  assert.equal(g0.scope.projectName, PROJECT, 'G0_PROJECT_MISMATCH');
  assert.equal(manifest.host.pid, g0.host.pid, 'MANIFEST_G0_PID_MISMATCH');
  assert.equal(manifest.host.port, g0.host.port, 'MANIFEST_G0_PORT_MISMATCH');
  assert.equal(manifest.host.processStartedAt, g0.host.processStartedAt, 'MANIFEST_G0_PROCESS_START_MISMATCH');
  assert.equal(manifest.scope.project, g0.scope.projectName, 'MANIFEST_G0_PROJECT_MISMATCH');
  assert.equal(manifest.scope.projectRootId, g0.scope.projectRootId, 'MANIFEST_G0_ROOT_MISMATCH');
  assert.equal(manifest.scope.rootRevision, g0.scope.rootRevision, 'MANIFEST_G0_ROOT_REVISION_MISMATCH');
  assert.equal(manifest.scope.projectNameRevision, g0.scope.projectNameRevision, 'MANIFEST_G0_NAME_REVISION_MISMATCH');
  assert.equal(manifest.scope.extensionInstanceId, g0.extension.extensionInstanceId, 'MANIFEST_G0_EXTENSION_INSTANCE_MISMATCH');
  assert.equal(manifest.scope.buildId, g0.extension.buildId, 'MANIFEST_G0_EXTENSION_BUILD_MISMATCH');
  assert.equal(manifest.scope.backendBuildId, g0.extension.backendBuildId, 'MANIFEST_G0_BACKEND_BUILD_MISMATCH');
  assert.deepEqual(manifest.approval.approvedTools.read, REQUIRED_READS, 'READ_SCOPE_MISMATCH');
  assert.deepEqual(manifest.approval.approvedTools.write, REQUIRED_WRITES, 'WRITE_SCOPE_MISMATCH');
  assert.ok(manifest.approval.maxRoutedCalls >= 32, 'ROUTED_CALL_BUDGET_TOO_SMALL');
}

function assertProjectScope(value, manifest) {
  if (!Object.hasOwn(value ?? {}, 'projectScope')) return;
  const scope = value.projectScope;
  if (Object.hasOwn(value, 'extensionBindingVerified')) assert.equal(value.extensionBindingVerified, true, 'EXTENSION_BINDING_NOT_VERIFIED');
  assert.equal(scope?.project, manifest.scope.project, 'PROJECT_SCOPE_NAME_MISMATCH');
  assert.equal(scope?.projectRootId, manifest.scope.projectRootId, 'PROJECT_SCOPE_ROOT_MISMATCH');
  assert.equal(scope?.rootRevision, manifest.scope.rootRevision, 'PROJECT_ROOT_REVISION_MISMATCH');
  assert.equal(scope?.nameRevision, manifest.scope.projectNameRevision, 'PROJECT_NAME_REVISION_MISMATCH');
  assert.equal(scope?.extension?.build, manifest.scope.buildId, 'PROJECT_SCOPE_EXTENSION_BUILD_MISMATCH');
  assert.equal(scope?.extension?.instance, manifest.scope.extensionInstanceId, 'PROJECT_SCOPE_INSTANCE_MISMATCH');
}

const options = parseOptions(process.argv.slice(2));
const manifest = JSON.parse(await readFile(options.manifest, 'utf8'));
const g0 = JSON.parse(await readFile(options.g0, 'utf8'));
const buildInfo = JSON.parse(await readFile(BUILD_INFO_PATH, 'utf8'));
validateOpenCodeSlimLiveSessionManifest(manifest, { expectedBackendBuildId: buildInfo.buildId });
assertManifestBoundToFreshG0(manifest, g0);

const runId = `${new Date().toISOString().replace(/[-:.]/g, '')}-${randomUUID().slice(0, 8)}`;
const runDirectory = resolve(RUN_DIRECTORY, `receiptfix-scene1-four-note-${runId}`);
await mkdir(RUN_DIRECTORY, { recursive: true });
await mkdir(runDirectory, { recursive: false });
const report = {
  schemaVersion: 1,
  runId,
  startedAt: new Date().toISOString(),
  status: 'NATIVE_RECEIPTFIX_PENDING',
  classification: 'NATIVE_RECEIPTFIX_PENDING',
  executionMode: 'DETERMINISTIC_MCP_STDIO_SLIM_ROUTER_NO_MODEL',
  workflowMode: 'NEW_EMPTY_SCENE1_UNIQUE_FOUR_NOTE_PATTERN_THEN_EDIT_FIRST',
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
  g0Report: options.g0,
  routerTools: [],
  originalCatalogToolCount: null,
  originalContracts: [],
  reads: [],
  writes: [],
  writeCoverage: { attempted: [], executed: [], targetStateVerified: [], receiptUnknownReconciled: [], unresolvedUnknown: [], skipped: ['bitwig_create_track', 'bitwig_insert_device', 'bitwig_create_scene', 'bitwig_create_cue_marker', 'Arranger writes', 'Save', 'Reopen'] },
  testTrack: EXPECTED_TRACK,
  targetSlot: TARGET_SLOT,
  clipLengthBeats: CLIP_LENGTH_BEATS,
  testMaterialId: 'receiptfix-20261024-steps-2-18-34-50-pitches-55-62-69-74-v1',
  newNoteCells: NOTES.map(note => ({ channel: note.channel, step: note.step, pitch: note.pitch })),
  noteReadbacks: [],
  preservedTrack: null,
  nativeWrites: 0,
  nativeWriteCallsAttempted: 0,
  modelRequests: 0,
  automaticRetries: 0,
  arrangerWrite: false,
  saveOrReopen: false,
  transportStart: false,
  rawToolResultsPersisted: false,
  noteContextsPersisted: false,
  currentStage: 'router-discovery',
  failureStage: null,
  failureName: null,
  protocolErrorCode: null,
  lastCallFailure: null,
  failureCode: null
};

const client = new Client({ name: 'bitwig-opencode-router-receiptfix-clean-midi-test', version: '1' });
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [ROUTER, '--binding', BINDING],
  cwd: ROOT,
  env: safeEnv(options.manifest),
  stderr: 'pipe'
});
const stderrHash = createHash('sha256');
let stderrBytes = 0;
transport.stderr?.on('data', chunk => { stderrBytes += chunk.length; stderrHash.update(chunk); });

async function routerCall(name, args) {
  return client.callTool({ name, arguments: args });
}

async function originalRead(name, args) {
  report.currentStage = name;
  assert.equal(REQUIRED_READS.includes(name), true, 'ORIGINAL_TOOL_OUTSIDE_READ_SCOPE');
  let response;
  try {
    response = await routerCall('bitwig_catalog_call', { name, arguments: args });
  } catch (error) {
    report.lastCallFailure = { tool: name, errorName: error?.name ?? null, safeCode: safeFailureCode(error) };
    throw error;
  }
  const value = response?.structuredContent;
  if (response?.isError === true || !value || value.success !== true || value.verified !== true
      || value.executionUnknown === true || value.guardExecutionUnknown === true) {
    const text = response?.content?.find(item => item?.type === 'text')?.text ?? '';
    const code = safeFailureCode(new Error(text || `${name}_READ_NOT_VERIFIED`));
    report.lastCallFailure = { tool: name, responseIsError: response?.isError === true, safeCode: code };
    throw new Error(code);
  }
  assertProjectScope(value, manifest);
  report.reads.push({ tool: name, verified: true });
  return value;
}

async function originalWrite(name, args) {
  report.currentStage = name;
  assert.equal(REQUIRED_WRITES.includes(name), true, 'ORIGINAL_TOOL_OUTSIDE_WRITE_SCOPE');
  report.writeCoverage.attempted.push(name);
  report.nativeWriteCallsAttempted++;
  let response;
  try {
    response = await routerCall('bitwig_catalog_call', { name, arguments: args });
  } catch (error) {
    report.writeCoverage.unresolvedUnknown.push(name);
    report.lastCallFailure = { tool: name, errorName: error?.name ?? null, protocolErrorCode: Number.isSafeInteger(error?.code) ? error.code : null, safeCode: safeFailureCode(error) };
    throw error;
  }
  const value = response?.structuredContent;
  const proof = value?.routerVerification;
  if (proof?.state === 'TARGET_STATE_VERIFIED') {
    assert.equal(['bitwig_set_notes', 'bitwig_edit_notes'].includes(name), true, 'TARGET_STATE_PROOF_TOOL_INVALID');
    assert.equal(proof.targetStateVerified, true, 'TARGET_STATE_PROOF_FLAG_MISSING');
    assert.equal(proof.evidence, 'INDEPENDENT_BITWIG_NOTE_WINDOW_READBACK_AFTER_DISPATCH', 'TARGET_STATE_PROOF_EVIDENCE_INVALID');
    assert.equal(proof.noAutomaticRetry, true, 'TARGET_STATE_PROOF_RETRY_POLICY_INVALID');
    assert.equal(proof.verificationCode, 'NOTE_TARGET_STATE_TRANSITION_MATCHED', 'TARGET_STATE_PROOF_CODE_INVALID');
    assert.equal(typeof proof.executionUnknown, 'boolean', 'TARGET_STATE_PROOF_EXECUTION_STATE_MISSING');
    report.writeCoverage.targetStateVerified.push(name);
    if (proof.executionUnknown === true) report.writeCoverage.receiptUnknownReconciled.push(name);
    report.writes.push({ tool: name, receiptState: proof.executionUnknown ? 'UNKNOWN_RECONCILED_BY_INDEPENDENT_TARGET_READ' : 'EXECUTED', routerState: proof.state, verificationCode: proof.verificationCode, noAutomaticRetry: true });
    return value;
  }
  if (response?.isError === true || !value || value.success !== true || value.verified !== true
      || value.executionUnknown === true || value.executionUncertain === true
      || value.guardExecutionUnknown === true || value.executed !== true) {
    report.writeCoverage.unresolvedUnknown.push(name);
    const text = response?.content?.find(item => item?.type === 'text')?.text ?? '';
    const code = safeFailureCode(new Error(text || `${name}_WRITE_NOT_CONFIRMED`));
    report.lastCallFailure = { tool: name, responseIsError: response?.isError === true, safeCode: code };
    throw new Error(code);
  }
  assertProjectScope(value, manifest);
  report.writeCoverage.executed.push(name);
  report.writes.push({ tool: name, receiptState: 'EXECUTED', routerState: 'UPSTREAM_VERIFIED', noAutomaticRetry: value.noAutomaticRetry === true });
  return value;
}

async function readNotes(context) {
  const value = await originalRead('bitwig_get_notes', { cursor: 'selection', context, channel: 0 });
  const data = value.data ?? value;
  assert.equal(data.notesReadbackVerified, true, 'INDEPENDENT_NOTES_READBACK_NOT_VERIFIED');
  assert.ok(Number.isSafeInteger(data.matchingReadPasses) && data.matchingReadPasses >= 2, 'NOTE_GETTER_PASSES_INCOMPLETE');
  assert.equal(data.cursor, 'selection', 'NOTE_CURSOR_MISMATCH');
  assert.equal(typeof data.context === 'string' && data.context.length > 0, true, 'NOTE_CONTEXT_MISSING');
  report.noteReadbacks.push({ matchingReadPasses: data.matchingReadPasses, noteCount: data.notes?.length ?? null });
  return data;
}

function assertNote(note, expected, code) {
  assert.ok(note && note.state === 'NoteOn', code);
  assert.equal(note.channel, expected.channel, code);
  assert.equal(note.step, expected.step, code);
  assert.equal(note.pitch, expected.pitch, code);
}

try {
  await client.connect(transport);
  const tools = await client.listTools();
  report.routerTools = tools.tools.map(tool => tool.name);
  assert.deepEqual(report.routerTools, OPENCODE_ROUTER_TOOLS.map(tool => tool.name), 'ROUTER_DISCOVERY_MISMATCH');

  const groups = await routerCall('bitwig_catalog_groups', {});
  assert.equal(groups?.isError, false, 'ROUTER_CATALOG_GROUPS_FAILED');
  report.originalCatalogToolCount = groups.structuredContent?.catalogToolCount;
  assert.equal(report.originalCatalogToolCount, 191, 'ORIGINAL_CATALOG_COUNT_MISMATCH');
  for (const [name, query] of [
    ['bitwig_create_note_clip', 'create clip'],
    ['bitwig_set_notes', 'set notes'],
    ['bitwig_edit_notes', 'edit note velocity duration transpose']
  ]) {
    const found = await routerCall('bitwig_catalog_search', { query, group: 'midi-clips', limit: 12 });
    assert.equal(found?.isError, false, 'CATALOG_SEARCH_FAILED');
    assert.equal(found.structuredContent?.matches?.some(item => item.name === name), true, `ORIGINAL_TOOL_SEARCH_MISSING_${name.toUpperCase()}`);
  }
  const contractNames = [...REQUIRED_READS, ...REQUIRED_WRITES];
  for (let offset = 0; offset < contractNames.length; offset += 8) {
    const described = await routerCall('bitwig_catalog_describe', { names: contractNames.slice(offset, offset + 8) });
    assert.equal(described?.isError, false, 'CATALOG_DESCRIBE_FAILED');
    for (const entry of described.structuredContent?.tools ?? []) {
      const tool = entry?.tool;
      assert.equal(contractNames.includes(tool?.name), true, 'UNEXPECTED_ORIGINAL_CONTRACT');
      assert.ok(tool?.inputSchema && typeof tool.inputSchema === 'object', 'ORIGINAL_CONTRACT_SCHEMA_MISSING');
      report.originalContracts.push({ name: tool.name, schemaSha256: sha256(JSON.stringify(tool.inputSchema)) });
    }
  }
  assert.deepEqual(report.originalContracts.map(item => item.name).sort(), contractNames.sort(), 'ORIGINAL_CONTRACT_SET_MISMATCH');

  const tracks = await originalRead('bitwig_list_tracks', {});
  const matches = (tracks.tracks ?? []).filter(track => track.id === EXPECTED_TRACK.id && track.name === EXPECTED_TRACK.name && track.type === EXPECTED_TRACK.type);
  assert.equal(matches.length, 1, 'EXPECTED_INSTRUMENT_TRACK_NOT_UNIQUE');
  const trackRef = { id: EXPECTED_TRACK.id, name: EXPECTED_TRACK.name, nameMatch: 'exact' };
  const track = await originalRead('bitwig_get_track', { track: trackRef });
  assert.equal(track.track?.id, EXPECTED_TRACK.id, 'TRACK_ID_CHANGED');
  assert.equal(track.track?.name, EXPECTED_TRACK.name, 'TRACK_NAME_CHANGED');
  assert.equal(track.track?.type, EXPECTED_TRACK.type, 'TRACK_TYPE_CHANGED');
  assert.equal(typeof track.track?.arm, 'boolean', 'TRACK_ARM_STATE_UNAVAILABLE');
  report.preservedTrack = { id: track.track.id, name: track.track.name, type: track.track.type, arm: track.track.arm };

  const scenes = await originalRead('bitwig_list_scenes', { offset: 0, limit: 1024 });
  assert.equal(scenes.complete, true, 'SCENE_INVENTORY_INCOMPLETE');
  assert.equal(scenes.items?.length, scenes.totalItems, 'SCENE_INVENTORY_COUNT_MISMATCH');
  assert.equal(scenes.totalItems, 8, 'SCENE_COUNT_CHANGED_SINCE_READONLY_PREFLIGHT');
  const clipsBefore = await originalRead('bitwig_list_clips', oneSlotLauncherReadArguments(EXPECTED_TRACK.id, TARGET_SLOT));
  assert.equal(clipsBefore.totalItems, scenes.totalItems, 'LAUNCHER_SCENE_COUNT_MISMATCH');
  assert.equal(clipsBefore.items?.length, 1, 'TARGET_SLOT_READ_NOT_EXACTLY_ONE');
  assert.equal(clipsBefore.items[0]?.sceneIndex, TARGET_SLOT, 'TARGET_SLOT_INDEX_MISMATCH');
  assert.equal(clipsBefore.items[0]?.hasContent, false, 'TARGET_SLOT_NOT_EMPTY');

  const transportBefore = await originalRead('bitwig_transport', { action: 'get' });
  const transportData = transportBefore.data ?? transportBefore.actual ?? transportBefore.state;
  assert.ok(transportData && typeof transportData === 'object', 'TRANSPORT_STATE_MISSING');
  const transportFlags = ['isPlaying', 'isArrangerRecordEnabled', 'isArrangerAutomationWriteEnabled', 'isClipLauncherAutomationWriteEnabled'];
  const flags = Object.fromEntries(transportFlags.map(suffix => [suffix, observedBooleanBySuffix(transportData, suffix)]));
  report.transportBefore = flags;
  assert.equal(Object.values(flags).every(value => value === false), true, 'TRANSPORT_OR_AUTOMATION_NOT_SAFE');

  report.currentStage = 'bitwig_create_note_clip';
  const createdClip = await originalWrite('bitwig_create_note_clip', {
    track: trackRef, sceneIndex: TARGET_SLOT, lengthBeats: CLIP_LENGTH_BEATS, confirm: true, dryRun: false
  });
  assert.equal(createdClip.sceneIndex, TARGET_SLOT, 'CREATED_CLIP_SCENE_MISMATCH');
  assert.ok(closeTo(createdClip.lengthBeats, CLIP_LENGTH_BEATS), 'CREATED_CLIP_LENGTH_MISMATCH');
  const clipContext = createdClip.clipContext;
  assert.equal(typeof clipContext === 'string' && clipContext.length > 0, true, 'CREATED_CLIP_CONTEXT_MISSING');

  const emptyNotes = await readNotes(clipContext);
  assert.equal(emptyNotes.notes.length, 0, 'NEW_CLIP_NOT_EMPTY');
  report.noteReadbacks.at(-1).state = 'new-empty-clip-independently-read';

  report.currentStage = 'bitwig_set_notes';
  const setResult = await originalWrite('bitwig_set_notes', {
    cursor: 'selection', context: emptyNotes.context, confirm: true, dryRun: false, notes: NOTES
  });
  const afterSet = await readNotes(emptyNotes.context);
  assert.equal(afterSet.notes.length, NOTES.length, 'SET_NOTE_COUNT_MISMATCH');
  const createdNotes = NOTES.map(expected => {
    const actual = afterSet.notes.find(note => noteKey(note) === noteKey(expected));
    assertNote(actual, expected, 'SET_NOTE_IDENTITY_MISMATCH');
    assert.ok(closeTo(actual.velocity, expected.velocity / 127, 0.01), 'SET_NOTE_VELOCITY_MISMATCH');
    assert.ok(closeTo(actual.duration, expected.duration), 'SET_NOTE_DURATION_MISMATCH');
    assert.ok(closeTo(actual.transpose, 0), 'SET_NOTE_TRANSPOSE_MISMATCH');
    return actual;
  });
  report.noteReadbacks.at(-1).state = 'four-new-notes-independently-read-after-set';
  const createdEditTarget = createdNotes[0];

  report.currentStage = 'bitwig_edit_notes';
  const editResult = await originalWrite('bitwig_edit_notes', {
    cursor: 'selection', context: afterSet.context, confirm: true, dryRun: false,
    notes: [{
      channel: EDIT_TARGET.channel, step: EDIT_TARGET.step, pitch: EDIT_TARGET.pitch,
      expectedCurrent: { velocity: createdEditTarget.velocity, duration: createdEditTarget.duration, transpose: createdEditTarget.transpose },
      changes: EDIT
    }]
  });
  const afterEdit = await readNotes(afterSet.context);
  assert.equal(afterEdit.notes.length, NOTES.length, 'EDIT_NOTE_COUNT_MISMATCH');
  const finalNotes = NOTES.map(expected => {
    const actual = afterEdit.notes.find(note => noteKey(note) === noteKey(expected));
    assertNote(actual, expected, 'EDIT_NOTE_IDENTITY_MISMATCH');
    if (noteKey(expected) === noteKey(EDIT_TARGET)) {
      assert.ok(closeTo(actual.velocity, EDIT.velocity), 'EDIT_NOTE_VELOCITY_MISMATCH');
      assert.ok(closeTo(actual.duration, EDIT.duration), 'EDIT_NOTE_DURATION_MISMATCH');
      assert.ok(closeTo(actual.transpose, EDIT.transpose), 'EDIT_NOTE_TRANSPOSE_MISMATCH');
    } else {
      assert.ok(closeTo(actual.velocity, expected.velocity / 127, 0.01), 'UNCHANGED_NOTE_VELOCITY_CHANGED');
      assert.ok(closeTo(actual.duration, expected.duration), 'UNCHANGED_NOTE_DURATION_CHANGED');
      assert.ok(closeTo(actual.transpose, 0), 'UNCHANGED_NOTE_TRANSPOSE_CHANGED');
    }
    return {
      channel: actual.channel,
      step: actual.step,
      pitch: actual.pitch,
      effectivePitch: actual.pitch + actual.transpose,
      velocity: actual.velocity,
      duration: actual.duration,
      transpose: actual.transpose
    };
  });
  report.noteReadbacks.at(-1).state = 'first-note-edited-and-all-four-independently-read';

  const finalSlot = await originalRead('bitwig_list_clips', oneSlotLauncherReadArguments(EXPECTED_TRACK.id, TARGET_SLOT));
  assert.equal(finalSlot.items?.length, 1, 'FINAL_SLOT_READ_NOT_EXACTLY_ONE');
  assert.equal(finalSlot.items[0]?.hasContent, true, 'FINAL_CLIP_NOT_PRESENT');
  const finalTrack = await originalRead('bitwig_get_track', { track: trackRef });
  assert.equal(finalTrack.track?.id, track.track.id, 'TRACK_ID_CHANGED_AFTER_TEST');
  assert.equal(finalTrack.track?.name, track.track.name, 'TRACK_NAME_CHANGED_AFTER_TEST');
  assert.equal(finalTrack.track?.type, track.track.type, 'TRACK_TYPE_CHANGED_AFTER_TEST');
  assert.equal(finalTrack.track?.arm, track.track.arm, 'TRACK_ARM_CHANGED_DURING_TEST');
  report.finalNotes = finalNotes;
  report.finalPreservation = { trackIdUnchanged: true, trackNameUnchanged: true, trackTypeUnchanged: true, trackArmUnchanged: true };
  const allWritten = [...report.writeCoverage.executed, ...report.writeCoverage.targetStateVerified].sort();
  assert.deepEqual(allWritten, [...REQUIRED_WRITES].sort(), 'WRITE_TARGET_STATE_COVERAGE_INCOMPLETE');
  assert.equal(report.writeCoverage.unresolvedUnknown.length, 0, 'WRITE_EXECUTION_OR_READBACK_UNKNOWN');
  report.nativeWrites = allWritten.length;
  report.status = 'NATIVE_PASS';
  report.classification = report.writeCoverage.receiptUnknownReconciled.length
    ? 'NATIVE_PASS_RECEIPT_UNKNOWN_RECONCILED_BY_INDEPENDENT_BITWIG_READBACK'
    : 'NATIVE_PASS';
} catch (error) {
  report.failureStage = report.currentStage;
  report.failureName = typeof error?.name === 'string' ? error.name : null;
  report.protocolErrorCode = Number.isSafeInteger(error?.code) ? error.code : null;
  report.failureCode = safeFailureCode(error);
  const lastWrite = report.writeCoverage.attempted.at(-1);
  if (lastWrite && !report.writeCoverage.executed.includes(lastWrite)
      && !report.writeCoverage.targetStateVerified.includes(lastWrite)
      && !report.writeCoverage.unresolvedUnknown.includes(lastWrite)) {
    report.writeCoverage.unresolvedUnknown.push(lastWrite);
  }
  report.status = report.writeCoverage.unresolvedUnknown.length ? 'NATIVE_UNKNOWN' : 'NATIVE_PARTIAL_OR_BLOCKED';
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

if (report.status !== 'NATIVE_PASS') process.exitCode = 1;
