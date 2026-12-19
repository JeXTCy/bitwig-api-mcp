import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { relative, resolve, sep } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { OPENCODE_ROUTER_TOOLS } from '../src/opencode-slim-tool-router.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const RUNS = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021/runs');
const ROUTER = resolve(ROOT, 'scripts/run-opencode-slim-router-stdio.mjs');
const BINDING = resolve(ROOT, 'src/opencode-slim-router-binding.mjs');
const EXPECTED = Object.freeze([
  { channel: 0, step: 0, pitch: 60 },
  { channel: 0, step: 4, pitch: 64 },
  { channel: 0, step: 8, pitch: 67 },
  { channel: 0, step: 12, pitch: 72 }
]);
const closeTo = (actual, expected, tolerance = 1e-5) => Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance;
const sha256 = value => createHash('sha256').update(value).digest('hex');

const { values, positionals } = parseArgs({
  args: process.argv.slice(2),
  strict: true,
  allowPositionals: false,
  options: {
    manifest: { type: 'string' },
    'source-readback': { type: 'string' },
    execute: { type: 'boolean', default: false }
  }
});
assert.equal(positionals.length, 0, 'POSITIONAL_ARGUMENT_NOT_ALLOWED');
assert.equal(values.execute, true, 'EXPLICIT_EXECUTE_REQUIRED');
assert.ok(typeof values.manifest === 'string' && resolve(values.manifest) === values.manifest, 'ABSOLUTE_MANIFEST_REQUIRED');
assert.ok(typeof values['source-readback'] === 'string' && resolve(values['source-readback']) === values['source-readback'],
  'ABSOLUTE_NOTE_READBACK_REQUIRED');
const manifest = JSON.parse(await readFile(values.manifest, 'utf8'));
const priorRead = JSON.parse(await readFile(values['source-readback'], 'utf8'));
assert.equal(priorRead.classification, 'NATIVE_NOTE_SET_EFFECT_CONFIRMED_AFTER_UNKNOWN', 'SET_EFFECT_NOT_INDEPENDENTLY_CONFIRMED');
assert.equal(priorRead.effectVerified, true, 'SET_EFFECT_NOT_VERIFIED');
assert.equal(manifest.scope?.project, 'MCP TEST OpenCode Native 20261024', 'MANIFEST_PROJECT_MISMATCH');
assert.equal(manifest.host?.pid, 48512, 'MANIFEST_PID_MISMATCH');
assert.equal(manifest.host?.port, 60783, 'MANIFEST_PORT_MISMATCH');
assert.deepEqual(manifest.approval?.approvedTools?.write, ['bitwig_edit_notes'], 'MANIFEST_MUST_ONLY_ALLOW_EDIT_NOTES');
assert.equal(manifest.approval?.approvedTools?.read.includes('bitwig_get_notes'), true, 'NOTES_READ_NOT_APPROVED');
const sourceRelative = relative(RUNS, values['source-readback']);
assert.ok(sourceRelative && sourceRelative !== '..' && !sourceRelative.startsWith('..' + sep)
  && !sourceRelative.startsWith(sep), 'SOURCE_READBACK_OUTSIDE_RUNS');

const runId = `${new Date().toISOString().replace(/[-:.]/g, '')}-${randomUUID().slice(0, 8)}`;
const runDirectory = resolve(RUNS, `deterministic-single-note-edit-${runId}`);
await mkdir(runDirectory, { recursive: false });
const report = {
  schemaVersion: 1,
  runId,
  startedAt: new Date().toISOString(),
  classification: 'NATIVE_NOTE_EDIT_PENDING',
  executionMode: 'DETERMINISTIC_MCP_STDIO_NO_MODEL',
  workflowMode: 'SINGLE_NOTE_EDIT_AFTER_INDEPENDENT_SET_VERIFICATION',
  scope: {
    project: manifest.scope.project,
    projectRootId: manifest.scope.projectRootId,
    extensionBuildId: manifest.scope.buildId,
    extensionInstanceId: manifest.scope.extensionInstanceId,
    hostPid: manifest.host.pid,
    bridgePort: manifest.host.port
  },
  priorSetEffectResult: values['source-readback'],
  routerTools: [],
  editContractSha256: null,
  preRead: null,
  editRequest: { step: 0, pitch: 60, changes: { velocity: 0.7, duration: 0.75, transpose: 2 } },
  postRead: null,
  writeCoverage: { attempted: [], executed: [], unknown: [], skipped: ['bitwig_set_notes'] },
  nativeWrites: 0,
  writeOutcomeUnknown: false,
  retries: 0,
  modelRequests: 0,
  arrangerWrite: false,
  saveOrReopen: false,
  rawToolResultsPersisted: false,
  rawContextsPersisted: false,
  failureCode: null
};

const client = new Client({ name: 'bitwig-single-note-edit-verification', version: '1' });
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [ROUTER, '--binding', BINDING],
  cwd: ROOT,
  env: { ...process.env, OPENCODE_SLIM_SESSION_MANIFEST: values.manifest },
  stderr: 'pipe'
});
let stderr = Buffer.alloc(0);
transport.stderr?.on('data', chunk => { stderr = Buffer.concat([stderr, chunk]); });
let writeWasSent = false;

async function callRouter(name, args) {
  return client.callTool({ name, arguments: args });
}

async function callRead(name, args) {
  assert.equal(manifest.approval.approvedTools.read.includes(name), true, 'READ_TOOL_OUTSIDE_SCOPE');
  const response = await callRouter('bitwig_catalog_call', { name, arguments: args });
  assert.equal(response?.isError, false, name.toUpperCase() + '_MCP_ERROR');
  const value = response?.structuredContent;
  assert.equal(value?.success, true, name.toUpperCase() + '_SUCCESS_NOT_CONFIRMED');
  assert.equal(value?.verified, true, name.toUpperCase() + '_NOT_VERIFIED');
  assert.notEqual(value?.executionUnknown, true, name.toUpperCase() + '_EXECUTION_UNKNOWN');
  return value;
}

function noteAt(notes, target) {
  return notes.find(note => note.channel === target.channel && note.step === target.step && note.pitch === target.pitch);
}

function assertInitialNoteGrid(notes) {
  assert.equal(notes.length, 4, 'INITIAL_NOTE_COUNT_MISMATCH');
  for (const target of EXPECTED) {
    const note = noteAt(notes, target);
    assert.ok(note && note.state === 'NoteOn', 'INITIAL_NOTE_CELL_MISMATCH');
    assert.ok(closeTo(note.velocity, 64 / 127, 0.01), 'INITIAL_NOTE_VELOCITY_MISMATCH');
    assert.ok(closeTo(note.duration, 0.5), 'INITIAL_NOTE_DURATION_MISMATCH');
    assert.ok(closeTo(note.transpose, 0), 'INITIAL_NOTE_TRANSPOSE_MISMATCH');
  }
}

try {
  await client.connect(transport);
  const listed = await client.listTools();
  report.routerTools = listed.tools.map(tool => tool.name);
  assert.deepEqual(report.routerTools, OPENCODE_ROUTER_TOOLS.map(tool => tool.name), 'ROUTER_DISCOVERY_MISMATCH');

  const search = await callRouter('bitwig_catalog_search', { query: 'edit MIDI note velocity duration transpose', limit: 12 });
  assert.equal(search.structuredContent?.matches?.some(item => item.name === 'bitwig_edit_notes'), true,
    'EDIT_NOTES_CATALOG_SEARCH_MISSING');
  const described = await callRouter('bitwig_catalog_describe', { names: ['bitwig_edit_notes'] });
  const contract = described.structuredContent?.tools?.find(item => item?.tool?.name === 'bitwig_edit_notes')?.tool;
  assert.ok(contract?.inputSchema, 'EDIT_NOTES_ORIGINAL_CONTRACT_MISSING');
  report.editContractSha256 = sha256(JSON.stringify(contract.inputSchema));

  const before = await callRead('bitwig_get_notes', { cursor: 'selection', channel: 0 });
  assert.equal(before.data?.notesReadbackVerified, true, 'PRE_EDIT_NOTE_READBACK_NOT_VERIFIED');
  assert.ok(typeof before.data?.context === 'string' && before.data.context.length > 0, 'PRE_EDIT_CONTEXT_MISSING');
  assertInitialNoteGrid(before.data.notes ?? []);
  const target = noteAt(before.data.notes, EXPECTED[0]);
  report.preRead = {
    verified: true,
    bindingRoot: before.data.bindingRoot ?? null,
    matchingReadPasses: Number.isSafeInteger(before.data.matchingReadPasses) ? before.data.matchingReadPasses : null,
    notes: before.data.notes.map(note => ({
      channel: note.channel, step: note.step, pitch: note.pitch, state: note.state,
      velocity: note.velocity, duration: note.duration, transpose: note.transpose
    }))
  };

  assert.equal(manifest.approval.approvedTools.write.includes('bitwig_edit_notes'), true, 'EDIT_NOTES_WRITE_NOT_APPROVED');
  report.writeCoverage.attempted.push('bitwig_edit_notes');
  writeWasSent = true;
  let response;
  try {
    response = await callRouter('bitwig_catalog_call', {
      name: 'bitwig_edit_notes',
      arguments: {
        cursor: 'selection',
        context: before.data.context,
        confirm: true,
        dryRun: false,
        notes: [{
          channel: target.channel,
          step: target.step,
          pitch: target.pitch,
          expectedCurrent: { velocity: target.velocity, duration: target.duration, transpose: target.transpose },
          changes: { velocity: 0.7, duration: 0.75, transpose: 2 }
        }]
      }
    });
  } catch {
    report.writeCoverage.unknown.push('bitwig_edit_notes');
    report.writeOutcomeUnknown = true;
    throw new Error('EDIT_NOTES_CALL_OUTCOME_UNKNOWN');
  }
  const written = response?.structuredContent;
  if (response?.isError === true || written?.success !== true || written?.verified !== true
    || written?.executionUnknown === true || written?.guardExecutionUnknown === true
    || written?.executed !== true) {
    report.writeCoverage.unknown.push('bitwig_edit_notes');
    report.writeOutcomeUnknown = true;
    throw new Error('EDIT_NOTES_CALL_OUTCOME_UNKNOWN');
  }
  report.writeCoverage.executed.push('bitwig_edit_notes');
  report.nativeWrites = 1;

  const after = await callRead('bitwig_get_notes', {
    cursor: 'selection', context: before.data.context, channel: 0,
    cells: EXPECTED.map(({ step, pitch }) => ({ step, pitch }))
  });
  assert.equal(after.data?.notesReadbackVerified, true, 'POST_EDIT_NOTE_READBACK_NOT_VERIFIED');
  assertInitialNoteGridAllowingEditedFirst(after.data.notes ?? []);
  const edited = noteAt(after.data.notes, EXPECTED[0]);
  assert.ok(closeTo(edited.velocity, 0.7), 'EDITED_VELOCITY_MISMATCH');
  assert.ok(closeTo(edited.duration, 0.75), 'EDITED_DURATION_MISMATCH');
  assert.ok(closeTo(edited.transpose, 2), 'EDITED_TRANSPOSE_MISMATCH');
  report.postRead = {
    verified: true,
    bindingRoot: after.data.bindingRoot ?? null,
    matchingReadPasses: Number.isSafeInteger(after.data.matchingReadPasses) ? after.data.matchingReadPasses : null,
    notes: after.data.notes.map(note => ({
      channel: note.channel, step: note.step, pitch: note.pitch, state: note.state,
      velocity: note.velocity, duration: note.duration, transpose: note.transpose
    })),
    editedNote: { step: edited.step, pitch: edited.pitch, effectivePitch: edited.pitch + edited.transpose,
      velocity: edited.velocity, duration: edited.duration, transpose: edited.transpose }
  };
  report.classification = 'NATIVE_NOTE_EDIT_PASS';
} catch (error) {
  report.failureCode = /^[A-Z0-9_:-]{1,120}$/.test(error?.message ?? '') ? error.message : 'UNCLASSIFIED_EDIT_FAILURE';
  if (writeWasSent && report.writeCoverage.unknown.length === 0) {
    report.writeCoverage.unknown.push('bitwig_edit_notes');
    report.writeOutcomeUnknown = true;
  }
  report.classification = report.writeOutcomeUnknown ? 'NATIVE_NOTE_EDIT_UNKNOWN'
    : report.writeCoverage.attempted.length ? 'NATIVE_NOTE_EDIT_PARTIAL' : 'NATIVE_NOTE_EDIT_BLOCKED';
} finally {
  await client.close().catch(() => {});
  report.completedAt = new Date().toISOString();
  report.routerStderrBytes = stderr.length;
  report.routerStderrSha256 = sha256(stderr);
  const reportPath = resolve(runDirectory, 'RESULT.json');
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx' });
  process.stdout.write(`${JSON.stringify({ ...report, reportPath })}\n`);
}

function assertInitialNoteGridAllowingEditedFirst(notes) {
  assert.equal(notes.length, 4, 'POST_EDIT_NOTE_COUNT_MISMATCH');
  for (const target of EXPECTED.slice(1)) {
    const note = noteAt(notes, target);
    assert.ok(note && note.state === 'NoteOn', 'UNEDITED_NOTE_CELL_MISMATCH');
    assert.ok(closeTo(note.velocity, 64 / 127, 0.01), 'UNEDITED_NOTE_VELOCITY_MISMATCH');
    assert.ok(closeTo(note.duration, 0.5), 'UNEDITED_NOTE_DURATION_MISMATCH');
    assert.ok(closeTo(note.transpose, 0), 'UNEDITED_NOTE_TRANSPOSE_MISMATCH');
  }
  const first = noteAt(notes, EXPECTED[0]);
  assert.ok(first && first.state === 'NoteOn', 'EDITED_NOTE_CELL_MISSING');
}

if (report.classification !== 'NATIVE_NOTE_EDIT_PASS') process.exitCode = 1;
