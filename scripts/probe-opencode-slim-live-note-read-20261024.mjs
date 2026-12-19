import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { OPENCODE_ROUTER_TOOLS } from '../src/opencode-slim-tool-router.mjs';
import { validateOpenCodeSlimLiveSessionManifest } from '../src/opencode-slim-live-binding.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const RUNNER = resolve(ROOT, 'scripts/run-opencode-slim-router-stdio.mjs');
const BINDING = resolve(ROOT, 'src/opencode-slim-router-binding.mjs');
const SESSION_DIRECTORY = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021/sessions');
const BUILD_INFO_PATH = resolve(ROOT, 'release-candidates/note-preflight-evidence-20261010/build-info.json');
const RUN_DIRECTORY = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021/runs');
const PROJECT = 'MCP TEST OpenCode Native 20261024';
const CELLS = Object.freeze([
  { step: 0, pitch: 60 },
  { step: 4, pitch: 64 },
  { step: 8, pitch: 67 },
  { step: 12, pitch: 72 }
]);
const EXPECTED_ROUTER_TOOLS = OPENCODE_ROUTER_TOOLS.map(tool => tool.name);
const UUID_JSON = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.json$/i;
const closeTo = (actual, expected, tolerance = 1e-5) => Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance;

function parseOptions(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    strict: true,
    allowPositionals: false,
    options: { manifest: { type: 'string' } }
  });
  assert.equal(positionals.length, 0, 'POSITIONALS_NOT_ALLOWED');
  assert.ok(typeof values.manifest === 'string' && resolve(values.manifest) === values.manifest, 'ABSOLUTE_MANIFEST_REQUIRED');
  assert.equal(dirname(values.manifest).toLocaleLowerCase('en-US'), SESSION_DIRECTORY.toLocaleLowerCase('en-US'), 'MANIFEST_DIRECTORY_MISMATCH');
  assert.match(basename(values.manifest), UUID_JSON, 'MANIFEST_FILENAME_INVALID');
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

function safeCode(error) {
  const message = error?.message;
  if (typeof message !== 'string') return 'NOTE_READ_PROBE_FAILED';
  const match = message.match(/^(?:AssertionError \[[^\]]+\]:\s*)?([A-Z][A-Z0-9_:-]{1,100})(?=\s|$)/);
  return match?.[1] ?? 'NOTE_READ_PROBE_FAILED';
}

const manifestPath = parseOptions(process.argv.slice(2));
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
const buildInfo = JSON.parse(await readFile(BUILD_INFO_PATH, 'utf8'));
validateOpenCodeSlimLiveSessionManifest(manifest, { expectedBackendBuildId: buildInfo.buildId });
assert.equal(manifest.scope.project, PROJECT, 'PROJECT_MISMATCH');
assert.equal(manifest.host.pid, 48512, 'HOST_PID_MISMATCH');
assert.equal(manifest.host.port, 60783, 'HOST_PORT_MISMATCH');
assert.deepEqual(manifest.approval.approvedTools.read, ['bitwig_get_notes'], 'READ_SCOPE_MISMATCH');
assert.deepEqual(manifest.approval.approvedTools.write, ['bitwig_set_notes', 'bitwig_edit_notes'], 'WRITE_SCOPE_MISMATCH');
assert.equal(manifest.approval.maxRoutedCalls, 1, 'CALL_BUDGET_MISMATCH');

const runId = `${new Date().toISOString().replace(/[-:.]/g, '')}-${randomUUID().slice(0, 8)}`;
const runDirectory = resolve(RUN_DIRECTORY, `native-note-read-${runId}`);
await mkdir(runDirectory, { recursive: false });
const report = {
  schemaVersion: 1,
  runId,
  startedAt: new Date().toISOString(),
  status: 'NATIVE_NOTE_READ_INCOMPLETE',
  classification: 'NATIVE_NOTE_READ_INCOMPLETE',
  executionMode: 'DETERMINISTIC_MCP_STDIO_NO_MODEL_READ_ONLY_PRECHECK',
  manifestPath,
  sessionId: manifest.sessionId,
  scope: {
    project: manifest.scope.project,
    projectRootId: manifest.scope.projectRootId,
    rootRevision: manifest.scope.rootRevision,
    projectNameRevision: manifest.scope.projectNameRevision,
    extensionInstanceId: manifest.scope.extensionInstanceId,
    extensionBuildId: manifest.scope.buildId,
    backendBuildId: manifest.scope.backendBuildId,
    hostPid: manifest.host.pid,
    bridgePort: manifest.host.port
  },
  routerTools: [],
  originalCatalogToolCount: null,
  describedOriginalContract: null,
  originalRead: null,
  noteState: null,
  nativeWrites: 0,
  modelRequests: 0,
  automaticRetries: 0,
  mutatingCallsSkipped: true,
  skipReason: 'Prior set_notes and edit_notes calls were UNKNOWN at the router but their effects were independently confirmed; no retry is permitted.',
  rawToolResultsPersisted: false,
  failureCode: null
};

const client = new Client({ name: 'opencode-slim-live-note-read-probe', version: '1' });
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [RUNNER, '--binding', BINDING],
  cwd: ROOT,
  env: safeEnv(manifestPath),
  stderr: 'pipe'
});
let stderrBytes = 0;
const stderrHash = createHash('sha256');
transport.stderr?.on('data', chunk => {
  stderrBytes += chunk.length;
  stderrHash.update(chunk);
});

try {
  await client.connect(transport);
  const listed = await client.listTools();
  report.routerTools = listed.tools.map(tool => tool.name);
  assert.deepEqual(report.routerTools, EXPECTED_ROUTER_TOOLS, 'ROUTER_DISCOVERY_MISMATCH');

  const groups = await client.callTool({ name: 'bitwig_catalog_groups', arguments: {} });
  assert.equal(groups.isError, false, 'CATALOG_GROUPS_FAILED');
  report.originalCatalogToolCount = groups.structuredContent?.catalogToolCount;
  assert.equal(report.originalCatalogToolCount, 191, 'ORIGINAL_CATALOG_COUNT_MISMATCH');

  const described = await client.callTool({ name: 'bitwig_catalog_describe', arguments: { names: ['bitwig_get_notes'] } });
  assert.equal(described.isError, false, 'GET_NOTES_CONTRACT_DESCRIBE_FAILED');
  const tool = described.structuredContent?.tools?.find(item => item?.tool?.name === 'bitwig_get_notes')?.tool;
  assert.ok(tool?.inputSchema && typeof tool.inputSchema === 'object', 'GET_NOTES_ORIGINAL_CONTRACT_MISSING');
  report.describedOriginalContract = {
    name: tool.name,
    schemaSha256: createHash('sha256').update(JSON.stringify(tool.inputSchema)).digest('hex'),
    readOnlyHint: tool.annotations?.readOnlyHint === true
  };

  const response = await client.callTool({
    name: 'bitwig_catalog_call',
    arguments: {
      name: 'bitwig_get_notes',
      arguments: { cursor: 'selection', channel: 0 }
    }
  });
  assert.equal(response?.isError, false, 'GET_NOTES_ROUTER_ERROR');
  const value = response?.structuredContent;
  assert.ok(value && typeof value === 'object', 'GET_NOTES_RESULT_MISSING');
  assert.equal(value.success, true, 'GET_NOTES_SUCCESS_NOT_CONFIRMED');
  assert.equal(value.verified, true, 'GET_NOTES_READBACK_UNVERIFIED');
  assert.notEqual(value.executionUnknown, true, 'GET_NOTES_EXECUTION_UNKNOWN');
  assert.notEqual(value.guardExecutionUnknown, true, 'GET_NOTES_GUARD_UNKNOWN');
  assert.equal(value.data?.notesReadbackVerified, true, 'NOTES_NOT_INDEPENDENTLY_READ_BACK');
  assert.ok(Number.isSafeInteger(value.data?.matchingReadPasses) && value.data.matchingReadPasses >= 2,
    'NOTE_GETTER_PASSES_INCOMPLETE');
  assert.equal(value.data?.cursor, 'selection', 'NOTE_CURSOR_MISMATCH');
  assert.equal(value.data?.contextUnchanged, true, 'NOTE_CONTEXT_CHANGED');

  const notes = value.data.notes.map(note => ({
    channel: note.channel,
    step: note.step,
    pitch: note.pitch,
    state: note.state,
    velocity: note.velocity,
    duration: note.duration,
    transpose: note.transpose
  }));
  const actualByCell = new Map(notes.map(note => [`${note.channel}:${note.step}:${note.pitch}`, note]));
  const targetNotes = CELLS.map(cell => actualByCell.get(`0:${cell.step}:${cell.pitch}`));
  const exactState = targetNotes.length === 4
    && targetNotes.every(note => note?.state === 'NoteOn')
    && closeTo(targetNotes[0]?.velocity, 0.7)
    && closeTo(targetNotes[0]?.duration, 0.75)
    && closeTo(targetNotes[0]?.transpose, 2)
    && targetNotes.slice(1).every(note => note
      && closeTo(note.velocity, 64 / 127, 0.01)
      && closeTo(note.duration, 0.5)
      && closeTo(note.transpose, 0));
  report.originalRead = {
    name: 'bitwig_get_notes',
    success: true,
    verified: true,
    notesReadbackVerified: true,
    matchingReadPasses: value.data.matchingReadPasses,
    contextUnchanged: value.data.contextUnchanged,
    bindingRoot: value.data.bindingRoot,
    scopeCheckedBeforeAndAfterByRouter: true,
    noteCount: notes.length
  };
  report.noteState = {
    expectedCells: CELLS.map(cell => ({ ...cell })),
    notes,
    requestedNoteStateObserved: exactState
  };
  report.status = exactState ? 'NATIVE_NOTE_STATE_CONFIRMED' : 'NATIVE_NOTE_STATE_DIVERGED';
  report.classification = exactState ? 'NATIVE_PASS' : 'NATIVE_PARTIAL';
  report.failureCode = exactState ? null : 'EXPECTED_NOTE_STATE_NOT_OBSERVED';
} catch (error) {
  report.failureCode = safeCode(error);
  report.status = 'NATIVE_NOTE_READ_INCOMPLETE';
  report.classification = 'NATIVE_INCOMPLETE';
} finally {
  await client.close().catch(() => {});
  report.completedAt = new Date().toISOString();
  report.routerStderr = { bytes: stderrBytes, sha256: stderrHash.digest('hex'), rawPersisted: false };
  const reportPath = resolve(runDirectory, 'RESULT.json');
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx' });
  process.stdout.write(JSON.stringify({ ...report, reportPath }, null, 2) + '\n');
}

if (report.classification !== 'NATIVE_PASS') process.exitCode = 1;
