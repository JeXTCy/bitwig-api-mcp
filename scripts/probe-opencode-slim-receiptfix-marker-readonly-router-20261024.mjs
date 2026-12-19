import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { OPENCODE_ROUTER_TOOLS } from '../src/opencode-slim-tool-router.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const RUNNER = resolve(ROOT, 'scripts/run-opencode-slim-router-stdio.mjs');
const BINDING = resolve(ROOT, 'src/opencode-slim-router-binding.mjs');
const RUNS = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021/runs');
const SESSION_DIRECTORY = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021/sessions');
const EXPECTED_PROJECT = 'MCP TEST OpenCode ReceiptFix 20261024';
const TARGET_SCENE_INDEX = 2;
const READ_TOOLS = Object.freeze([
  'bitwig_list_tracks',
  'bitwig_get_track',
  'bitwig_list_scenes',
  'bitwig_list_clips',
  'bitwig_transport',
  'bitwig_cue_markers',
  'bitwig_nudge_transport'
]);

function safeEnv(manifestPath) {
  const env = {};
  for (const key of ['PATH', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA']) {
    if (typeof process.env[key] === 'string') env[key] = process.env[key];
  }
  env.OPENCODE_SLIM_SESSION_MANIFEST = manifestPath;
  return env;
}

function checkedRead(response, name, report) {
  const value = response?.structuredContent;
  assert.notEqual(response?.isError, true, `${name.toUpperCase()}_MCP_ERROR`);
  assert.ok(value && typeof value === 'object' && !Array.isArray(value), `${name.toUpperCase()}_STRUCTURED_RESULT_MISSING`);
  assert.equal(value.success, true, `${name.toUpperCase()}_SUCCESS_NOT_CONFIRMED`);
  assert.equal(value.verified, true, `${name.toUpperCase()}_READBACK_UNVERIFIED`);
  assert.notEqual(value.executed, true, `${name.toUpperCase()}_NOT_READ_ONLY`);
  assert.notEqual(value.executionUnknown, true, `${name.toUpperCase()}_EXECUTION_UNKNOWN`);
  assert.notEqual(value.guardExecutionUnknown, true, `${name.toUpperCase()}_GUARD_UNKNOWN`);
  report.reads.push({
    tool: name,
    success: true,
    verified: true,
    executed: typeof value.executed === 'boolean' ? value.executed : null,
    resultSha256: createHash('sha256').update(JSON.stringify(value)).digest('hex')
  });
  return value;
}

const [manifestPath] = process.argv.slice(2);
assert.ok(typeof manifestPath === 'string' && resolve(manifestPath) === manifestPath, 'ABSOLUTE_MANIFEST_REQUIRED');
assert.equal(dirname(manifestPath).toLocaleLowerCase('en-US'), SESSION_DIRECTORY.toLocaleLowerCase('en-US'),
  'LIVE_MANIFEST_OUTSIDE_SESSION_DIRECTORY');
assert.match(basename(manifestPath), /^[0-9a-f-]{36}\.json$/i, 'LIVE_MANIFEST_FILENAME_INVALID');
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
assert.equal(manifest.status, 'AUTHORIZED', 'LIVE_MANIFEST_NOT_AUTHORIZED');
assert.equal(manifest.scope?.project, EXPECTED_PROJECT, 'PROJECT_SCOPE_MISMATCH');
assert.deepEqual(manifest.approval?.approvedTools?.read, READ_TOOLS, 'READ_SCOPE_MISMATCH');
assert.deepEqual(manifest.approval?.approvedTools?.write, [], 'WRITE_SCOPE_NOT_EMPTY');
assert.ok(manifest.expiresAt && Date.parse(manifest.expiresAt) > Date.now(), 'LIVE_MANIFEST_EXPIRED');
assert.ok(Number.isSafeInteger(manifest.approval?.maxRoutedCalls)
  && manifest.approval.maxRoutedCalls >= READ_TOOLS.length
  && manifest.approval.maxRoutedCalls <= 24, 'READ_CALL_BUDGET_INVALID');

const runId = new Date().toISOString().replace(/[-:.]/g, '') + '-' + randomUUID().slice(0, 8);
const runDirectory = resolve(RUNS, 'receiptfix-marker-readonly-router-' + runId);
await mkdir(runDirectory, { recursive: false });
const report = {
  schemaVersion: 1,
  runId,
  startedAt: new Date().toISOString(),
  finishedAt: null,
  classification: 'NATIVE_ROUTER_READ_INCOMPLETE',
  executionMode: 'DETERMINISTIC_MCP_STDIO_FULL191_ROUTER_READ_ONLY_NO_MODEL',
  manifestPath,
  sessionId: manifest.sessionId,
  scope: {
    project: manifest.scope.project,
    projectRootId: manifest.scope.projectRootId,
    rootRevision: manifest.scope.rootRevision,
    projectNameRevision: manifest.scope.projectNameRevision,
    extensionInstanceId: manifest.scope.extensionInstanceId,
    buildId: manifest.scope.buildId,
    backendBuildId: manifest.scope.backendBuildId,
    hostPid: manifest.host.pid,
    bridgePort: manifest.host.port
  },
  routerTools: [],
  catalogToolCount: null,
  describedOriginalContracts: [],
  reads: [],
  instrumentTrack: null,
  sceneInventory: null,
  targetScene: { sceneIndex: TARGET_SCENE_INDEX, slot: null },
  cueMarkerWindow: null,
  transportState: null,
  nativeRequests: 0,
  nativeWrites: 0,
  modelRequests: 0,
  retries: 0,
  failureCode: null
};
const client = new Client({ name: 'bitwig-opencode-slim-receiptfix-marker-readonly-probe', version: '1' });
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [RUNNER, '--binding', BINDING],
  cwd: ROOT,
  env: safeEnv(manifestPath),
  stderr: 'pipe'
});

try {
  await client.connect(transport);
  const listed = await client.listTools();
  report.routerTools = listed.tools.map(tool => tool.name);
  assert.deepEqual(report.routerTools, OPENCODE_ROUTER_TOOLS.map(tool => tool.name), 'ROUTER_DISCOVERY_MISMATCH');

  const groups = (await client.callTool({ name: 'bitwig_catalog_groups', arguments: {} })).structuredContent;
  assert.equal(groups?.catalogToolCount, 191, 'ORIGINAL_CATALOG_COUNT_MISMATCH');
  report.catalogToolCount = groups.catalogToolCount;

  const search = (await client.callTool({
    name: 'bitwig_catalog_search',
    arguments: { query: 'cue markers transport state', limit: 12 }
  })).structuredContent;
  const expectedSearchNames = ['bitwig_cue_markers', 'bitwig_nudge_transport'];
  assert.equal(expectedSearchNames.every(name => search?.matches?.some(match => match.name === name)), true,
    'ORIGINAL_MARKER_READS_NOT_SEARCHABLE');

  const described = (await client.callTool({
    name: 'bitwig_catalog_describe',
    arguments: { names: READ_TOOLS }
  })).structuredContent;
  const describedNames = (described?.tools ?? []).map(item => item?.tool?.name);
  assert.deepEqual(describedNames, READ_TOOLS, 'ORIGINAL_READ_CONTRACTS_MISSING');
  report.describedOriginalContracts = described.tools.map(item => ({
    name: item.tool.name,
    schemaSha256: createHash('sha256').update(JSON.stringify(item.tool.inputSchema)).digest('hex')
  }));

  const callOriginal = async (name, args) => {
    const response = await client.callTool({
      name: 'bitwig_catalog_call',
      arguments: { name, arguments: args }
    });
    report.nativeRequests++;
    return checkedRead(response, name, report);
  };

  const tracks = await callOriginal('bitwig_list_tracks', {});
  const instruments = (tracks.tracks ?? []).filter(track =>
    track.name === 'Inst 1' && track.type === 'Instrument' && typeof track.id === 'string');
  assert.equal(instruments.length, 1, 'EXPECTED_INSTRUMENT_TRACK_NOT_UNIQUE');
  const candidate = instruments[0];
  report.instrumentTrack = { id: candidate.id, name: candidate.name, type: candidate.type };
  const trackRef = { id: candidate.id, name: candidate.name, nameMatch: 'exact' };

  const track = await callOriginal('bitwig_get_track', { track: trackRef });
  assert.equal(track.track?.id, candidate.id, 'TRACK_ID_MISMATCH');
  assert.equal(track.track?.name, candidate.name, 'TRACK_NAME_MISMATCH');
  assert.equal(track.track?.type, 'Instrument', 'TRACK_TYPE_MISMATCH');
  report.instrumentTrack.arm = typeof track.track.arm === 'boolean' ? track.track.arm : null;

  const scenes = await callOriginal('bitwig_list_scenes', { offset: 0, limit: 1024 });
  const sceneRows = Array.isArray(scenes.items) ? scenes.items : [];
  assert.equal(scenes.complete, true, 'SCENE_INVENTORY_INCOMPLETE');
  assert.ok(sceneRows.some(row => (row.sceneIndex ?? row.index) === TARGET_SCENE_INDEX), 'TARGET_SCENE_MISSING');
  report.sceneInventory = {
    complete: true,
    totalItems: scenes.totalItems ?? null,
    sceneIndexes: sceneRows.map(row => row.sceneIndex ?? row.index ?? null)
  };

  const slotResponse = await callOriginal('bitwig_list_clips', {
    track: { id: candidate.id }, offset: TARGET_SCENE_INDEX, limit: 1
  });
  assert.equal(Array.isArray(slotResponse.items) && slotResponse.items.length === 1, true, 'TARGET_SLOT_NOT_UNIQUE');
  const slot = slotResponse.items[0];
  assert.equal(slot.sceneIndex ?? slot.index ?? slot.slotIndex, TARGET_SCENE_INDEX, 'TARGET_SLOT_INDEX_MISMATCH');
  report.targetScene.slot = {
    hasContent: slot.hasContent ?? null,
    clipId: slot.clip?.id ?? slot.clipId ?? slot.id ?? null,
    clipName: slot.clip?.name ?? slot.name ?? null,
    lengthBeats: slot.clip?.lengthBeats ?? slot.lengthBeats ?? null
  };

  const markers = await callOriginal('bitwig_cue_markers', { request: { action: 'window' } });
  assert.equal(markers.markerRowsVerified, true, 'MARKER_WINDOW_NOT_VERIFIED');
  assert.ok(Array.isArray(markers.markerRows), 'MARKER_ROWS_MISSING');
  report.cueMarkerWindow = {
    markerRowsVerified: true,
    complete: markers.actual?.complete ?? markers.complete ?? null,
    totalItems: markers.actual?.totalItems ?? markers.totalItems ?? null,
    offset: markers.actual?.offset ?? markers.offset ?? null,
    markerRows: markers.markerRows.map(row => ({ name: row.name, positionBeats: row.positionBeats }))
  };

  const transportState = await callOriginal('bitwig_nudge_transport', { request: { action: 'state' } });
  report.transportState = transportState.actual ?? transportState.data ?? transportState;

  report.classification = 'NATIVE_ROUTER_READ_PASS';
} catch (error) {
  report.failureCode = /^[A-Z0-9_]{1,100}$/.test(error?.message ?? '') ? error.message : 'NATIVE_ROUTER_READ_FAILED';
  process.exitCode = 1;
} finally {
  await client.close().catch(() => {});
  await transport.close().catch(() => {});
  report.finishedAt = new Date().toISOString();
  const reportPath = resolve(runDirectory, 'RESULT.json');
  await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
  process.stdout.write(JSON.stringify({
    classification: report.classification,
    reportPath,
    catalogToolCount: report.catalogToolCount,
    nativeRequests: report.nativeRequests,
    nativeWrites: report.nativeWrites,
    modelRequests: report.modelRequests,
    failureCode: report.failureCode
  }, null, 2) + '\n');
}
