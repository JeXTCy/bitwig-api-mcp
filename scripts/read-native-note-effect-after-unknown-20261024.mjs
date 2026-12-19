import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createG0ProjectFrameGate } from '../src/opencode-g0-project-gate.mjs';
import { isOpenCodeSlimSafeReadRequest } from '../src/opencode-slim-read-policy.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const RUNS = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021/runs');
const PROJECT = 'MCP TEST OpenCode Native 20261024';
const EXPECTED_HOST = Object.freeze({ pid: 48512, port: 60783, start: '2026-10-23T19:40:20.2066292Z' });
const EXPECTED_TRACK = '37458c0e-7b9b-4648-9fc5-e1f5c025cef4';
const CELLS = Object.freeze([
  { step: 0, pitch: 60 },
  { step: 4, pitch: 64 },
  { step: 8, pitch: 67 },
  { step: 12, pitch: 72 }
]);
const finite = Number.isFinite;
const closeTo = (actual, expected, tolerance = 1e-5) => finite(actual) && Math.abs(actual - expected) <= tolerance;

function waitForTargetState(bridge, expected) {
  return new Promise((resolveState, rejectState) => {
    const gate = createG0ProjectFrameGate(PROJECT);
    const timer = setTimeout(() => finish(new Error('BRIDGE_STATE_TIMEOUT')), 15_000);
    const onEvent = message => {
      if (message?.event !== 'state') return;
      const observed = gate.observe(message);
      if (observed) finish(null, observed);
    };
    function finish(error, state) {
      clearTimeout(timer);
      bridge.removeListener('event', onEvent);
      if (error) rejectState(error);
      else resolveState(state);
    }
    bridge.on('event', onEvent);
    bridge.connect();
  });
}

const [g0Path] = process.argv.slice(2);
const expectEditedNote = process.argv.includes('--expect-edited-note');
assert.ok(g0Path && resolve(g0Path) === g0Path, 'ABSOLUTE_G0_REPORT_REQUIRED');
const g0 = JSON.parse(await readFile(g0Path, 'utf8'));
assert.equal(g0.status, 'G0_SCOPE_VERIFIED_READ_ONLY', 'FRESH_G0_NOT_PASSED');
assert.ok(Date.now() - Date.parse(g0.capturedAt) <= 5 * 60 * 1000, 'G0_STALE');
assert.equal(g0.authorizedManifestCreated, false, 'G0_CONTAINS_MANIFEST');
assert.equal(g0.nativeWrites, 0, 'G0_CONTAINS_WRITES');
assert.equal(g0.scope.projectName, PROJECT, 'PROJECT_NAME_MISMATCH');
assert.equal(g0.scope.projectRootId, '521ccda7-1823-4ffa-8c30-3cec6cb0cae7', 'PROJECT_ROOT_MISMATCH');
assert.equal(g0.host.pid, EXPECTED_HOST.pid, 'HOST_PID_MISMATCH');
assert.equal(g0.host.port, EXPECTED_HOST.port, 'HOST_PORT_MISMATCH');
assert.equal(Date.parse(g0.host.processStartedAt), Date.parse(EXPECTED_HOST.start), 'HOST_START_MISMATCH');
assert.equal(g0.extension.extensionId, '5c3b02e9-58f9-4d47-9aa1-7814b088876f', 'EXTENSION_ID_MISMATCH');
assert.equal(g0.extension.extensionInstanceId, 'fef39ad9-fd7c-49c2-a1e9-dc70fd9876bb', 'EXTENSION_INSTANCE_MISMATCH');
assert.equal(g0.extension.buildId, '7e0801199c1992203a3d6063a48b6716f082ce9a9fe2a1a4396ca624c5fb2fd2', 'EXTENSION_BUILD_MISMATCH');
assert.equal(g0.extension.backendBuildId, 'cc53b711f479ddc441e797059aab7adfa6c03869f18a71a1aafa6735be3f5824', 'BACKEND_BUILD_MISMATCH');

const runId = `${new Date().toISOString().replace(/[-:.]/g, '')}-${randomUUID().slice(0, 8)}`;
const runDirectory = resolve(RUNS, `native-note-effect-after-unknown-${runId}`);
await mkdir(runDirectory, { recursive: false });
process.env.BITWIG_MCP_RUNTIME_ROOT = runDirectory;
const backend = await import(pathToFileURL(resolve(ROOT, 'src/opencode-full191-backend.mjs')).href);
const bridge = new backend.Bridge(g0.host.port);
bridge.expectedBuildId = g0.extension.buildId;
let service;
const report = {
  schemaVersion: 1,
  runId,
  startedAt: new Date().toISOString(),
  classification: 'NATIVE_READ_INCOMPLETE',
  executionMode: 'DETERMINISTIC_FULL191_BACKEND_DIRECT_NO_MODEL_NO_WRITES',
  g0Report: g0Path,
  scope: {
    project: PROJECT,
    projectRootId: g0.scope.projectRootId,
    rootRevision: g0.scope.rootRevision,
    projectNameRevision: g0.scope.projectNameRevision,
    pid: g0.host.pid,
    port: g0.host.port,
    extensionInstanceId: g0.extension.extensionInstanceId,
    extensionBuildId: g0.extension.buildId,
    backendBuildId: g0.extension.backendBuildId
  },
  reads: [],
  noteReadback: null,
  expectedStage: expectEditedNote ? 'edited-first-note' : 'initial-note-set',
  effectVerified: false,
  nativeWrites: 0,
  modelRequests: 0,
  automaticRetries: 0,
  failureCode: null
};

try {
  const state = await waitForTargetState(bridge, g0);
  assert.equal(bridge.connected, true, 'BRIDGE_DISCONNECTED');
  assert.equal(bridge.compatible, true, 'BRIDGE_BUILD_MISMATCH');
  assert.equal(state.buildId, g0.extension.buildId, 'EXTENSION_BUILD_MISMATCH');
  assert.equal(state.extensionInstanceId, g0.extension.extensionInstanceId, 'EXTENSION_INSTANCE_MISMATCH');
  service = backend.createService(bridge);

  const definition = backend.definitions.find(item => item.name === 'bitwig_get_notes');
  assert.ok(definition, 'GET_NOTES_BACKEND_TOOL_MISSING');
  const args = { cursor: 'selection', channel: 0, cells: CELLS.map(cell => ({ ...cell })) };
  const schema = definition.publishedInputSchema ?? definition.schema;
  const parsed = typeof schema?.parse === 'function' ? schema.parse(args) : args;
  assert.equal(isOpenCodeSlimSafeReadRequest({ name: 'bitwig_get_notes', arguments: parsed }, definition), true,
    'GET_NOTES_NOT_READ_ONLY');
  const value = await service.serial.run(() => definition.handler(service, parsed));
  assert.equal(value?.success, true, 'GET_NOTES_SUCCESS_NOT_CONFIRMED');
  assert.equal(value?.verified, true, 'GET_NOTES_READBACK_UNVERIFIED');
  assert.notEqual(value?.executionUnknown, true, 'GET_NOTES_EXECUTION_UNKNOWN');
  assert.equal(value?.data?.notesReadbackVerified, true, 'NOTE_READBACK_NOT_VERIFIED');
  assert.ok(Array.isArray(value?.data?.notes), 'NOTE_READBACK_ARRAY_MISSING');

  const notes = value.data.notes.map(note => ({
    channel: note.channel,
    step: note.step,
    pitch: note.pitch,
    state: note.state,
    velocity: note.velocity,
    duration: note.duration,
    transpose: note.transpose
  }));
  const matching = CELLS.map(cell => notes.find(note => note.step === cell.step && note.pitch === cell.pitch));
  const allCellsOn = matching.every(note => note?.state === 'NoteOn');
  const allValuesMatch = expectEditedNote
    ? matching.length === 4
      && closeTo(matching[0]?.velocity, 0.7) && closeTo(matching[0]?.duration, 0.75)
      && closeTo(matching[0]?.transpose, 2)
      && matching.slice(1).every(note => note && finite(note.velocity) && finite(note.duration)
        && Math.abs(note.velocity - (64 / 127)) <= 0.01 && Math.abs(note.duration - 0.5) <= 1e-5
        && closeTo(note.transpose, 0))
    : matching.every(note => note && finite(note.velocity) && finite(note.duration)
      && Math.abs(note.velocity - (64 / 127)) <= 0.01 && Math.abs(note.duration - 0.5) <= 1e-5
      && closeTo(note.transpose, 0));
  report.noteReadback = {
    tool: 'bitwig_get_notes',
    success: true,
    verified: true,
    contextPresent: typeof value.data.context === 'string' && value.data.context.length > 0,
    bindingRoot: value.data.bindingRoot ?? null,
    matchingReadPasses: Number.isSafeInteger(value.data.matchingReadPasses) ? value.data.matchingReadPasses : null,
    notesRead: notes.length,
    expectedCells: CELLS.map(cell => ({ ...cell })),
    notes,
    allFourExpectedCellsAreNoteOn: allCellsOn,
    velocityAndDurationMatchSetRequest: allValuesMatch
  };
  report.reads.push({ tool: 'bitwig_get_notes', success: true, verified: true });

  report.effectVerified = allCellsOn && allValuesMatch;
  report.classification = report.effectVerified
    ? expectEditedNote ? 'NATIVE_NOTE_EDIT_EFFECT_CONFIRMED_AFTER_UNKNOWN' : 'NATIVE_NOTE_SET_EFFECT_CONFIRMED_AFTER_UNKNOWN'
    : expectEditedNote ? 'NATIVE_NOTE_EDIT_EFFECT_NOT_CONFIRMED' : 'NATIVE_NOTE_SET_EFFECT_NOT_CONFIRMED';
  report.failureCode = report.effectVerified ? null : 'EXPECTED_NOTE_SET_STATE_NOT_OBSERVED';
} catch (error) {
  report.failureCode = /^[A-Z0-9_:-]{1,120}$/.test(error?.message ?? '') ? error.message
    : error?.name === 'AssertionError' ? 'READ_ASSERTION_FAILED' : 'UNCLASSIFIED_READ_FAILURE';
  if (typeof error?.message === 'string') {
    report.failureName = typeof error.name === 'string' ? error.name : 'Error';
    report.failureDiagnostic = error.message.split('\n')[0].replace(/(bearer|token|secret|password)\s*[:=]?\s*\S+/gi, '$1 [redacted]').slice(0, 180);
  }
  report.classification = 'NATIVE_READ_BLOCKED';
} finally {
  try { service?.serial?.stopAccepting(); } catch {}
  try { await service?.serial?.drain(); } catch {}
  bridge.close();
  report.completedAt = new Date().toISOString();
  const reportPath = resolve(runDirectory, 'RESULT.json');
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx' });
  process.stdout.write(`${JSON.stringify({ ...report, reportPath })}\n`);
}

if (!report.effectVerified) process.exitCode = 1;
