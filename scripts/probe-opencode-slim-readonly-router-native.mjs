import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { OPENCODE_ROUTER_TOOLS } from '../src/opencode-slim-tool-router.mjs';
import {
  observedBooleanBySuffix,
  oneSlotLauncherReadArguments
} from './deterministic-music-workflow-safety.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const RUNNER = resolve(ROOT, 'scripts/run-opencode-slim-router-stdio.mjs');
const BINDING = resolve(ROOT, 'src/opencode-slim-router-binding.mjs');
const RUNS = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021/runs');
const SESSION_DIRECTORY = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021/sessions');
const EXPECTED_PROJECT = 'MCP TEST OpenCode Native 20261024';
const EXPECTED_TRACK_ID = '37458c0e-7b9b-4648-9fc5-e1f5c025cef4';
const EXPECTED_TRACK_NAME = 'MCP OpenCode 20261024T074633974Z-a1189a1c Instrument';
const EXPECTED_DEVICE_ID = `${EXPECTED_TRACK_ID}/device/0`;
const EXPECTED_READ_TOOLS = Object.freeze([
  'bitwig_list_tracks', 'bitwig_get_track', 'bitwig_list_devices', 'bitwig_get_device',
  'bitwig_list_scenes', 'bitwig_list_clips', 'bitwig_transport'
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
  assert.equal(response?.isError, false, `${name.toUpperCase()}_MCP_ERROR`);
  const value = response?.structuredContent;
  assert.ok(value && typeof value === 'object' && !Array.isArray(value), `${name.toUpperCase()}_STRUCTURED_RESULT_MISSING`);
  assert.equal(value.success, true, `${name.toUpperCase()}_SUCCESS_NOT_CONFIRMED`);
  assert.equal(value.verified, true, `${name.toUpperCase()}_READBACK_UNVERIFIED`);
  assert.equal(value.executed, false, `${name.toUpperCase()}_NOT_READ_ONLY`);
  assert.notEqual(value.executionUnknown, true, `${name.toUpperCase()}_EXECUTION_UNKNOWN`);
  assert.notEqual(value.guardExecutionUnknown, true, `${name.toUpperCase()}_GUARD_UNKNOWN`);
  report.steps.push({
    tool: name,
    success: true,
    verified: true,
    executed: false,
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
assert.ok(Number.isSafeInteger(manifest.approval?.maxRoutedCalls)
  && manifest.approval.maxRoutedCalls >= 12 && manifest.approval.maxRoutedCalls <= 24,
'READ_CALL_BUDGET_INVALID');

const runId = `${new Date().toISOString().replace(/[-:.]/g, '')}-${randomUUID().slice(0, 8)}`;
const runDirectory = resolve(RUNS, `native-readonly-router-${runId}`);
await mkdir(runDirectory, { recursive: false });
const report = {
  schemaVersion: 1,
  runId,
  startedAt: new Date().toISOString(),
  classification: 'NATIVE_ROUTER_READ_INCOMPLETE',
  executionMode: 'DETERMINISTIC_MCP_STDIO_NO_MODEL_READ_ONLY_A0',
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
  catalogToolCount: null,
  routerTools: [],
  originalContracts: [],
  steps: [],
  routerStartupErrorCode: null,
  instrumentTrack: null,
  polysynth: null,
  launcher: null,
  transport: null,
  nativeRequests: 0,
  nativeWrites: 0,
  modelRequests: 0,
  retries: 0,
  failureCode: null
};

const client = new Client({ name: 'bitwig-opencode-slim-readonly-native-probe', version: '1' });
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
  const listed = await client.listTools();
  report.routerTools = listed.tools.map(tool => tool.name);
  assert.deepEqual(report.routerTools, OPENCODE_ROUTER_TOOLS.map(tool => tool.name), 'ROUTER_DISCOVERY_MISMATCH');

  const groups = await client.callTool({ name: 'bitwig_catalog_groups', arguments: {} });
  assert.equal(groups.structuredContent?.catalogToolCount, 191, 'ORIGINAL_CATALOG_COUNT_MISMATCH');
  report.catalogToolCount = groups.structuredContent.catalogToolCount;
  const descriptions = await client.callTool({
    name: 'bitwig_catalog_describe',
    arguments: { names: EXPECTED_READ_TOOLS }
  });
  const contracts = descriptions.structuredContent?.tools ?? [];
  const contractNames = contracts.map(item => item?.tool?.name);
  assert.deepEqual(contractNames.sort(), [...EXPECTED_READ_TOOLS].sort(), 'ORIGINAL_READ_CONTRACTS_MISSING');
  report.originalContracts = contracts.map(item => ({
    name: item.tool.name,
    schemaSha256: createHash('sha256').update(JSON.stringify(item.tool.inputSchema)).digest('hex')
  }));

  const tracks = checkedRead(await client.callTool({
    name: 'bitwig_catalog_call', arguments: { name: 'bitwig_list_tracks', arguments: {} }
  }), 'bitwig_list_tracks', report);
  report.nativeRequests++;
  const trackRows = (tracks.tracks ?? []).filter(item => item.id === EXPECTED_TRACK_ID
    && item.name === EXPECTED_TRACK_NAME && item.type === 'Instrument');
  assert.equal(trackRows.length, 1, 'INSTRUMENT_TRACK_NOT_UNIQUE');

  const trackRef = { id: EXPECTED_TRACK_ID, name: EXPECTED_TRACK_NAME, nameMatch: 'exact' };
  const track = checkedRead(await client.callTool({
    name: 'bitwig_catalog_call',
    arguments: { name: 'bitwig_get_track', arguments: { track: trackRef } }
  }), 'bitwig_get_track', report);
  report.nativeRequests++;
  assert.equal(track.track?.id, EXPECTED_TRACK_ID, 'TRACK_ID_MISMATCH');
  assert.equal(track.track?.name, EXPECTED_TRACK_NAME, 'TRACK_NAME_MISMATCH');
  assert.equal(track.track?.type, 'Instrument', 'TRACK_TYPE_MISMATCH');
  report.instrumentTrack = {
    id: track.track.id,
    name: track.track.name,
    type: track.track.type,
    arm: typeof track.track.arm === 'boolean' ? track.track.arm : null
  };

  const devices = checkedRead(await client.callTool({
    name: 'bitwig_catalog_call',
    arguments: { name: 'bitwig_list_devices', arguments: { track: trackRef } }
  }), 'bitwig_list_devices', report);
  report.nativeRequests++;
  const polysynthRows = (devices.devices ?? []).filter(item => item.id === EXPECTED_DEVICE_ID
    && item.name === 'Polysynth' && item.type === 'instrument' && item.index === 0);
  assert.equal(polysynthRows.length, 1, 'POLYSYNTH_NOT_UNIQUE');

  const device = checkedRead(await client.callTool({
    name: 'bitwig_catalog_call',
    arguments: {
      name: 'bitwig_get_device',
      arguments: { track: trackRef, device: { id: EXPECTED_DEVICE_ID, name: 'Polysynth', nameMatch: 'exact' } }
    }
  }), 'bitwig_get_device', report);
  report.nativeRequests++;
  assert.equal(device.device?.id, EXPECTED_DEVICE_ID, 'POLYSYNTH_ID_MISMATCH');
  assert.equal(device.device?.name, 'Polysynth', 'POLYSYNTH_NAME_MISMATCH');
  report.polysynth = {
    id: device.device.id,
    name: device.device.name,
    type: device.device.type ?? null,
    index: device.device.index ?? null
  };

  const scenes = checkedRead(await client.callTool({
    name: 'bitwig_catalog_call',
    arguments: { name: 'bitwig_list_scenes', arguments: { offset: 0, limit: 1024 } }
  }), 'bitwig_list_scenes', report);
  report.nativeRequests++;
  assert.equal(scenes.complete, true, 'SCENE_INVENTORY_INCOMPLETE');
  assert.equal(scenes.items?.length, scenes.totalItems, 'SCENE_COUNT_MISMATCH');

  const clips = checkedRead(await client.callTool({
    name: 'bitwig_catalog_call',
    arguments: { name: 'bitwig_list_clips', arguments: oneSlotLauncherReadArguments(EXPECTED_TRACK_ID, 0) }
  }), 'bitwig_list_clips', report);
  report.nativeRequests++;
  assert.ok(Number.isSafeInteger(clips.totalItems) && clips.totalItems === scenes.totalItems,
    'LAUNCHER_SCENE_COUNT_MISMATCH');
  assert.ok(Array.isArray(clips.items) && clips.items.length <= 1, 'LAUNCHER_SLOT_READ_NOT_BOUNDED');

  const transportState = checkedRead(await client.callTool({
    name: 'bitwig_catalog_call', arguments: { name: 'bitwig_transport', arguments: { action: 'get' } }
  }), 'bitwig_transport', report);
  report.nativeRequests++;
  report.launcher = {
    sceneCount: scenes.totalItems,
    firstSlotCount: clips.items.length,
    firstSlotHasContent: clips.items.length === 1 ? clips.items[0].hasContent : null
  };
  report.transport = transportState.data ?? transportState.actual ?? transportState.state ?? null;
  const transport = report.transport;
  report.transport = {
    isPlaying: observedBooleanBySuffix(transport, 'isPlaying'),
    isArrangerRecordEnabled: observedBooleanBySuffix(transport, 'isArrangerRecordEnabled'),
    isArrangerAutomationWriteEnabled: observedBooleanBySuffix(transport, 'isArrangerAutomationWriteEnabled'),
    isClipLauncherAutomationWriteEnabled: observedBooleanBySuffix(transport, 'isClipLauncherAutomationWriteEnabled')
  };
  assert.equal(report.nativeWrites, 0, 'READ_PROBE_CONTAINED_WRITES');
  assert.equal(report.nativeRequests, 7, 'NATIVE_READ_SET_INCOMPLETE');
  report.classification = 'NATIVE_ROUTER_READ_PASS';
} catch (error) {
  report.routerStartupErrorCode = safeRouterStartupCode(routerStderr);
  if (report.routerStartupErrorCode) report.failureCode = report.routerStartupErrorCode;
  else if (typeof error?.message === 'string' && /^[A-Z0-9_:-]{1,120}$/.test(error.message)) report.failureCode = error.message;
  else if (Number.isSafeInteger(error?.code) && error.code < 0) report.failureCode = `MCP_ERROR_${Math.abs(error.code)}`;
  else report.failureCode = 'NATIVE_ROUTER_READ_FAILED';
} finally {
  await client.close().catch(() => {});
  report.completedAt = new Date().toISOString();
  const reportPath = resolve(runDirectory, 'RESULT.json');
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx' });
  process.stdout.write(JSON.stringify({ ...report, reportPath }, null, 2) + '\n');
}

if (report.classification !== 'NATIVE_ROUTER_READ_PASS') process.exitCode = 1;
