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
const EXPECTED_READ_TOOLS = Object.freeze([
  'bitwig_list_tracks',
  'bitwig_get_track',
  'bitwig_list_scenes',
  'bitwig_list_clips',
  'bitwig_transport'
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
  report.lastResponseEnvelope = {
    tool: name,
    isError: typeof response?.isError === 'boolean' ? response.isError : null,
    responseKeys: response && typeof response === 'object' ? Object.keys(response).sort() : [],
    structuredContentKeys: value && typeof value === 'object' && !Array.isArray(value)
      ? Object.keys(value).sort() : [],
    success: typeof value?.success === 'boolean' ? value.success : null,
    verified: typeof value?.verified === 'boolean' ? value.verified : null,
    executed: typeof value?.executed === 'boolean' ? value.executed : null,
    executionUnknown: typeof value?.executionUnknown === 'boolean' ? value.executionUnknown : null,
    safeErrorCode: /^[A-Z0-9_]{1,100}$/.test(value?.error?.code ?? '') ? value.error.code : null
  };
  assert.notEqual(response?.isError, true, name.toUpperCase() + '_MCP_ERROR');
  assert.ok(value && typeof value === 'object' && !Array.isArray(value), name.toUpperCase() + '_STRUCTURED_RESULT_MISSING');
  assert.equal(value.success, true, name.toUpperCase() + '_SUCCESS_NOT_CONFIRMED');
  assert.equal(value.verified, true, name.toUpperCase() + '_READBACK_UNVERIFIED');
  assert.notEqual(value.executed, true, name.toUpperCase() + '_NOT_READ_ONLY');
  assert.notEqual(value.executionUnknown, true, name.toUpperCase() + '_EXECUTION_UNKNOWN');
  assert.notEqual(value.guardExecutionUnknown, true, name.toUpperCase() + '_GUARD_UNKNOWN');
  report.steps.push({
    tool: name,
    success: true,
    verified: true,
    executed: typeof value.executed === 'boolean' ? value.executed : null,
    resultSha256: createHash('sha256').update(JSON.stringify(value)).digest('hex')
  });
  return value;
}

function safeRouterStartupCode(stderr) {
  const match = stderr.match(/(?:^|\r?\n)OPENCODE_SLIM_ROUTER_START_FAILED code=([A-Z0-9_]{1,100})(?:\r?\n|$)/);
  return match?.[1] ?? null;
}

const [manifestPath] = process.argv.slice(2);
assert.ok(typeof manifestPath === 'string' && resolve(manifestPath) === manifestPath, 'ABSOLUTE_MANIFEST_REQUIRED');
assert.equal(dirname(manifestPath).toLocaleLowerCase('en-US'), SESSION_DIRECTORY.toLocaleLowerCase('en-US'),
  'LIVE_MANIFEST_OUTSIDE_SESSION_DIRECTORY');
assert.match(basename(manifestPath), /^[0-9a-f-]{36}\.json$/i, 'LIVE_MANIFEST_FILENAME_INVALID');
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
assert.equal(manifest.status, 'AUTHORIZED', 'LIVE_MANIFEST_NOT_AUTHORIZED');
assert.equal(manifest.scope?.project, EXPECTED_PROJECT, 'PROJECT_SCOPE_MISMATCH');
assert.deepEqual(manifest.approval?.approvedTools?.read, EXPECTED_READ_TOOLS, 'READ_SCOPE_MISMATCH');
assert.deepEqual(manifest.approval?.approvedTools?.write, [], 'WRITE_SCOPE_NOT_EMPTY');
assert.ok(manifest.expiresAt && Date.parse(manifest.expiresAt) > Date.now(), 'LIVE_MANIFEST_EXPIRED');
assert.ok(Number.isSafeInteger(manifest.approval?.maxRoutedCalls)
  && manifest.approval.maxRoutedCalls >= EXPECTED_READ_TOOLS.length
  && manifest.approval.maxRoutedCalls <= 24, 'READ_CALL_BUDGET_INVALID');

const runId = new Date().toISOString().replace(/[-:.]/g, '') + '-' + randomUUID().slice(0, 8);
const runDirectory = resolve(RUNS, 'native-receiptfix-readonly-router-' + runId);
await mkdir(runDirectory, { recursive: false });
const report = {
  schemaVersion: 1,
  runId,
  startedAt: new Date().toISOString(),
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
  searchFoundListTracks: false,
  describedOriginalContracts: [],
  steps: [],
  instrumentTrack: null,
  sceneInventory: null,
  scene1Slot: null,
  transport: null,
  nativeRequests: 0,
  phase: 'startup',
  lastResponseEnvelope: null,
  nativeWrites: 0,
  modelRequests: 0,
  retries: 0,
  failureCode: null
};
const client = new Client({ name: 'bitwig-opencode-slim-receiptfix-readonly-router-probe', version: '1' });
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [RUNNER, '--binding', BINDING],
  cwd: ROOT,
  env: safeEnv(manifestPath),
  stderr: 'pipe'
});
let routerStderr = '';
transport.stderr?.on('data', chunk => {
  if (routerStderr.length < 4096) routerStderr += chunk.toString('utf8').slice(0, 4096 - routerStderr.length);
});

try {
  await client.connect(transport);
  report.phase = 'router_discovery';
  const listed = await client.listTools();
  report.routerTools = listed.tools.map(tool => tool.name);
  assert.deepEqual(report.routerTools, OPENCODE_ROUTER_TOOLS.map(tool => tool.name), 'ROUTER_DISCOVERY_MISMATCH');

  const groups = (await client.callTool({ name: 'bitwig_catalog_groups', arguments: {} })).structuredContent;
  assert.equal(groups?.catalogToolCount, 191, 'ORIGINAL_CATALOG_COUNT_MISMATCH');
  report.catalogToolCount = groups.catalogToolCount;

  const search = (await client.callTool({
    name: 'bitwig_catalog_search',
    arguments: { query: 'list tracks', group: 'tracks-instruments', limit: 12 }
  })).structuredContent;
  report.searchFoundListTracks = Array.isArray(search?.matches)
    && search.matches.some(match => match.name === 'bitwig_list_tracks');
  assert.equal(report.searchFoundListTracks, true, 'ORIGINAL_TRACK_READ_NOT_SEARCHABLE');

  const described = (await client.callTool({
    name: 'bitwig_catalog_describe',
    arguments: { names: EXPECTED_READ_TOOLS }
  })).structuredContent;
  const describedNames = (described?.tools ?? []).map(item => item?.tool?.name);
  assert.deepEqual(describedNames, EXPECTED_READ_TOOLS, 'ORIGINAL_READ_CONTRACTS_MISSING');
  report.describedOriginalContracts = described.tools.map(item => ({
    name: item.tool.name,
    readOnlyHint: item.tool.annotations?.readOnlyHint ?? null,
    schemaSha256: createHash('sha256').update(JSON.stringify(item.tool.inputSchema)).digest('hex')
  }));

  report.phase = 'bitwig_list_tracks';
  const tracksResponse = await client.callTool({
    name: 'bitwig_catalog_call',
    arguments: { name: 'bitwig_list_tracks', arguments: {} }
  });
  report.nativeRequests++;
  const tracks = checkedRead(tracksResponse, 'bitwig_list_tracks', report);
  const instrumentTracks = (tracks.tracks ?? []).filter(track =>
    track.name === 'Inst 1' && track.type === 'Instrument' && typeof track.id === 'string');
  assert.equal(instrumentTracks.length, 1, 'EXPECTED_INSTRUMENT_TRACK_NOT_UNIQUE');
  const candidate = instrumentTracks[0];
  report.instrumentTrack = {
    id: candidate.id,
    name: candidate.name,
    type: candidate.type
  };
  const trackRef = { id: candidate.id, name: candidate.name, nameMatch: 'exact' };

  report.phase = 'bitwig_get_track';
  const trackResponse = await client.callTool({
    name: 'bitwig_catalog_call',
    arguments: { name: 'bitwig_get_track', arguments: { track: trackRef } }
  });
  report.nativeRequests++;
  const track = checkedRead(trackResponse, 'bitwig_get_track', report);
  assert.equal(track.track?.id, candidate.id, 'TRACK_ID_MISMATCH');
  assert.equal(track.track?.name, candidate.name, 'TRACK_NAME_MISMATCH');
  assert.equal(track.track?.type, 'Instrument', 'TRACK_TYPE_MISMATCH');
  report.instrumentTrack.arm = typeof track.track.arm === 'boolean' ? track.track.arm : null;

  report.phase = 'bitwig_list_scenes';
  const scenesResponse = await client.callTool({
    name: 'bitwig_catalog_call',
    arguments: { name: 'bitwig_list_scenes', arguments: { offset: 0, limit: 1024 } }
  });
  report.nativeRequests++;
  const scenes = checkedRead(scenesResponse, 'bitwig_list_scenes', report);
  const sceneRows = Array.isArray(scenes.items) ? scenes.items : [];
  assert.equal(scenes.complete, true, 'SCENE_INVENTORY_INCOMPLETE');
  report.sceneInventory = {
    complete: true,
    totalItems: scenes.totalItems ?? null,
    sceneIndexes: sceneRows.map(row => row.sceneIndex ?? row.index ?? null)
  };
  assert.ok(sceneRows.some(row => (row.sceneIndex ?? row.index) === 1), 'SCENE_1_MISSING');

  report.phase = 'bitwig_list_clips';
  const slotResponse = await client.callTool({
    name: 'bitwig_catalog_call',
    arguments: {
      name: 'bitwig_list_clips',
      arguments: { track: { id: candidate.id }, offset: 1, limit: 1 }
    }
  });
  report.nativeRequests++;
  const slot = checkedRead(slotResponse, 'bitwig_list_clips', report);
  assert.equal(Array.isArray(slot.items) && slot.items.length, 1, 'SCENE_1_SLOT_NOT_UNIQUE');
  const slotRow = slot.items[0];
  assert.equal(slotRow.sceneIndex ?? slotRow.index ?? slotRow.slotIndex, 1, 'SCENE_1_SLOT_MISMATCH');
  report.scene1Slot = {
    sceneIndex: 1,
    hasContent: slotRow.hasContent ?? null,
    clipId: slotRow.clip?.id ?? slotRow.clipId ?? slotRow.id ?? null,
    clipName: slotRow.clip?.name ?? slotRow.name ?? null,
    lengthBeats: slotRow.clip?.lengthBeats ?? slotRow.lengthBeats ?? null
  };

  report.phase = 'bitwig_transport';
  const transportResponse = await client.callTool({
    name: 'bitwig_catalog_call',
    arguments: { name: 'bitwig_transport', arguments: { action: 'get' } }
  });
  report.nativeRequests++;
  const transportState = checkedRead(transportResponse, 'bitwig_transport', report);
  report.transport = transportState.data ?? transportState.actual ?? transportState.state ?? null;

  report.classification = 'NATIVE_ROUTER_READ_PASS';
  report.finishedAt = new Date().toISOString();
} catch (error) {
  report.classification = 'NATIVE_ROUTER_READ_INCOMPLETE';
  report.failurePhase = report.phase;
  report.failureCode = /^[A-Z0-9_]{1,100}$/.test(error?.message ?? '') ? error.message : 'NATIVE_ROUTER_READ_FAILED';
  report.failureName = /^[A-Za-z][A-Za-z0-9_]{0,80}$/.test(error?.name ?? '') ? error.name : null;
  report.finishedAt = new Date().toISOString();
  report.routerStartupErrorCode = safeRouterStartupCode(routerStderr);
  report.stderrSha256 = createHash('sha256').update(routerStderr).digest('hex');
  process.exitCode = 1;
} finally {
  await client.close().catch(() => {});
  await transport.close().catch(() => {});
  report.finishedAt ??= new Date().toISOString();
  const reportPath = resolve(runDirectory, 'RESULT.json');
  await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
  process.stdout.write(JSON.stringify({
    classification: report.classification,
    reportPath,
    nativeRequests: report.nativeRequests,
    nativeWrites: report.nativeWrites,
    modelRequests: report.modelRequests,
    failureCode: report.failureCode
  }, null, 2) + '\n');
}
