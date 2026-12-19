import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { assertMidiWriteReadiness, oneSlotLauncherReadArguments } from './deterministic-music-workflow-safety.mjs';
import { createG0ProjectFrameGate } from '../src/opencode-g0-project-gate.mjs';
import { isOpenCodeSlimSafeReadRequest } from '../src/opencode-slim-read-policy.mjs';

const execFileAsync = promisify(execFile);
const ROOT = resolve(import.meta.dirname, '..');
const RUN_ROOT = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021/runs');
const EXPECTED_PROJECT = 'MCP TEST OpenCode Native 20261024';
const EXPECTED_TRACK = 'MCP OpenCode 20261024T074633974Z-a1189a1c Instrument';
const EXPECTED_DEVICE = 'Polysynth';

function summarizeScope(value) {
  const scope = value?.projectScope;
  return scope && typeof scope === 'object' ? {
    project: scope.project ?? null,
    projectRootId: scope.projectRootId ?? null,
    buildId: scope.buildId ?? null,
    extensionInstanceId: scope.extensionInstanceId ?? null,
    rootRevision: Number.isSafeInteger(scope.rootRevision) ? scope.rootRevision : null,
    nameRevision: Number.isSafeInteger(scope.nameRevision) ? scope.nameRevision : null
  } : null;
}

async function inspectHost(expected) {
  const ps = [
    "$ErrorActionPreference='Stop'",
    `$port=${expected.host.port}`,
    `$expectedPid=${expected.host.pid}`,
    '$listeners=@(Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction Stop | Where-Object { $_.LocalAddress -eq \'127.0.0.1\' })',
    'if($listeners.Count -ne 1){throw \'HOST_LISTENER_AMBIGUOUS\'}',
    '$owner=[int]$listeners[0].OwningProcess',
    'if($owner -ne $expectedPid){throw \'HOST_PID_CHANGED\'}',
    '$p=Get-Process -Id $owner -ErrorAction Stop',
    '$w=Get-CimInstance Win32_Process -Filter (\'ProcessId=\'+$owner) -ErrorAction Stop',
    'if($p.ProcessName -ne \'BitwigStudioApp\'){throw \'HOST_PROCESS_NAME_MISMATCH\'}',
    'if($w.ExecutablePath -ne \'C:\\Program Files\\Bitwig Studio\\bin\\BitwigStudioApp.exe\'){throw \'HOST_PROCESS_PATH_MISMATCH\'}',
    '[ordered]@{port=$port;pid=$owner;startedAt=$p.StartTime.ToUniversalTime().ToString(\'o\');path=$w.ExecutablePath} | ConvertTo-Json -Compress'
  ].join(';');
  const { stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], {
    windowsHide: true,
    timeout: 5000,
    maxBuffer: 4096
  });
  const host = JSON.parse(stdout.trim());
  assert.equal(host.pid, expected.host.pid, 'HOST_PID_CHANGED');
  assert.equal(host.port, expected.host.port, 'HOST_PORT_CHANGED');
  assert.equal(host.path, expected.host.processPath, 'HOST_PROCESS_PATH_CHANGED');
  assert.ok(Math.abs(Date.parse(host.startedAt) - Date.parse(expected.host.processStartedAt)) <= 1000, 'HOST_START_CHANGED');
  return host;
}

function waitForState(bridge, expected) {
  return new Promise((resolveState, rejectState) => {
    const timer = setTimeout(() => finish(new Error('BRIDGE_STATE_TIMEOUT')), 15000);
    const frameGate = createG0ProjectFrameGate(expected.scope.projectName);
    const onEvent = message => {
      if (message?.event !== 'state') return;
      const state = frameGate.observe(message);
      if (!state) return;
      finish(null, state);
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
assert.ok(g0Path && resolve(g0Path) === g0Path, 'ABSOLUTE_G0_REPORT_REQUIRED');
const g0 = JSON.parse(await readFile(g0Path, 'utf8'));
assert.equal(g0.status, 'G0_SCOPE_VERIFIED_READ_ONLY', 'FRESH_G0_NOT_PASSED');
assert.equal(g0.scope.projectName, EXPECTED_PROJECT, 'PROJECT_NAME_MISMATCH');
assert.equal(g0.nativeWrites, 0, 'G0_CONTAINED_WRITES');
assert.equal(g0.extension.bridgePort, g0.host.port, 'G0_PORT_MISMATCH');
assert.match(g0.extension.buildId ?? '', /^[0-9a-f]{64}$/i, 'G0_BUILD_MISSING');
assert.equal(g0.extension.extensionId, '5c3b02e9-58f9-4d47-9aa1-7814b088876f', 'G0_EXTENSION_ID_MISMATCH');
assert.equal(g0.extension.backendBuildId, 'cc53b711f479ddc441e797059aab7adfa6c03869f18a71a1aafa6735be3f5824', 'G0_BACKEND_BUILD_MISMATCH');
await inspectHost(g0);

const runId = new Date().toISOString().replace(/[-:.]/g, '') + '-' + randomUUID().slice(0, 8);
const runDirectory = resolve(RUN_ROOT, 'native-g0-track-device-read-' + runId);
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
  g0Status: g0.status,
  scope: {
    projectName: g0.scope.projectName,
    projectRootId: g0.scope.projectRootId,
    rootRevision: g0.scope.rootRevision,
    extensionInstanceId: g0.extension.extensionInstanceId,
    extensionBuildId: g0.extension.buildId,
    backendBuildId: g0.extension.backendBuildId,
    pid: g0.host.pid,
    port: g0.host.port
  },
  reads: [],
  instrumentTrack: null,
  polysynth: null,
  launcherScenes: null,
  transport: null,
  nativeWrites: 0,
  modelRequests: 0,
  automaticRetries: 0,
  failureCode: null
};

try {
  const state = await waitForState(bridge, g0);
  assert.equal(bridge.connected, true, 'BRIDGE_DISCONNECTED');
  assert.equal(bridge.compatible, true, 'BRIDGE_BUILD_MISMATCH');
  assert.equal(state.buildId, g0.extension.buildId, 'EXTENSION_BUILD_MISMATCH');
  assert.equal(state.extensionInstanceId, g0.extension.extensionInstanceId, 'EXTENSION_INSTANCE_MISMATCH');
  service = backend.createService(bridge);

  const readScope = async () => service.serial.run(async () => {
    const rootBefore = await service.read('project.getRootTrackGroup.channelId', 'normalized');
    const name = await service.read('application.projectName', 'normalized');
    const rootAfter = await service.read('project.getRootTrackGroup.channelId', 'normalized');
    for (const value of [rootBefore, name, rootAfter]) {
      assert.equal(value.success, true, 'SCOPE_READ_FAILED');
      assert.equal(value.verified, true, 'SCOPE_READ_UNVERIFIED');
    }
    assert.equal(rootBefore.value, g0.scope.projectRootId, 'PROJECT_ROOT_CHANGED');
    assert.equal(rootAfter.value, g0.scope.projectRootId, 'PROJECT_ROOT_CHANGED');
    assert.equal(rootBefore.observedRevision, rootAfter.observedRevision, 'PROJECT_ROOT_REVISION_CHANGED');
    assert.equal(name.value, EXPECTED_PROJECT, 'PROJECT_NAME_CHANGED');
    return summarizeScope({ projectScope: {
      project: name.value,
      projectRootId: rootBefore.value,
      buildId: bridge.state.buildId,
      extensionInstanceId: bridge.state.extensionInstanceId,
      rootRevision: rootBefore.observedRevision,
      nameRevision: name.observedRevision
    } });
  });

  const beforeScope = await readScope();
  const callRead = async (name, args) => {
    const definition = backend.definitions.find(item => item.name === name);
    assert.ok(definition, 'BACKEND_TOOL_MISSING:' + name);
    const inputSchema = definition.publishedInputSchema ?? definition.schema;
    const parsed = typeof inputSchema?.parse === 'function' ? inputSchema.parse(args) : args;
    assert.equal(isOpenCodeSlimSafeReadRequest({ name, arguments: parsed }, definition), true,
      'READ_PROBE_TOOL_NOT_READ_ONLY:' + name);
    const value = await service.serial.run(() => definition.handler(service, parsed));
    assert.equal(value?.success, true, name + '_SUCCESS_NOT_CONFIRMED');
    assert.equal(value?.verified, true, name + '_READBACK_UNVERIFIED');
    assert.notEqual(value?.executionUnknown, true, name + '_EXECUTION_UNKNOWN');
    assert.notEqual(value?.guardExecutionUnknown, true, name + '_GUARD_UNKNOWN');
    report.reads.push({ tool: name, success: true, verified: true, projectScope: summarizeScope(value) });
    return value;
  };

  const tracks = await callRead('bitwig_list_tracks', {});
  const matches = (tracks.tracks ?? []).filter(track => track.name === EXPECTED_TRACK);
  assert.equal(matches.length, 1, 'INSTRUMENT_TRACK_NOT_UNIQUE');
  const trackState = await callRead('bitwig_get_track', { track: { name: EXPECTED_TRACK, nameMatch: 'exact' } });
  assert.equal(trackState.track?.id, matches[0].id, 'TRACK_ID_CHANGED_DURING_READ');
  assert.equal(trackState.track?.name, EXPECTED_TRACK, 'TRACK_NAME_MISMATCH');
  assert.equal(trackState.track?.type, 'Instrument', 'TRACK_NOT_INSTRUMENT');
  const trackRef = { id: trackState.track.id, name: trackState.track.name, nameMatch: 'exact' };
  report.instrumentTrack = {
    id: trackState.track.id,
    name: trackState.track.name,
    type: trackState.track.type,
    arm: typeof trackState.track.arm === 'boolean' ? trackState.track.arm : null,
    index: Number.isSafeInteger(trackState.track.index) ? trackState.track.index : null,
    position: Number.isSafeInteger(trackState.track.position) ? trackState.track.position : null,
    success: true,
    verified: true
  };

  const inventory = await callRead('bitwig_list_devices', { track: trackRef });
  const deviceMatches = (inventory.devices ?? []).filter(device => device.name === EXPECTED_DEVICE);
  assert.equal(deviceMatches.length, 1, 'POLYSYNTH_NOT_UNIQUE');
  const device = deviceMatches[0];
  const deviceRef = device.id
    ? { id: device.id, name: EXPECTED_DEVICE, nameMatch: 'exact' }
    : { index: device.index, name: EXPECTED_DEVICE, nameMatch: 'exact' };
  const deviceState = await callRead('bitwig_get_device', { track: trackRef, device: deviceRef });
  assert.equal(deviceState.device?.name, EXPECTED_DEVICE, 'POLYSYNTH_NAME_MISMATCH');
  report.polysynth = {
    id: deviceState.device?.id ?? device.id ?? null,
    index: Number.isSafeInteger(deviceState.device?.index) ? deviceState.device.index : null,
    name: deviceState.device?.name,
    type: deviceState.device?.type ?? null,
    success: true,
    verified: true
  };

  const clips = await callRead('bitwig_list_clips', oneSlotLauncherReadArguments(trackState.track.id, 0));
  const scenes = await callRead('bitwig_list_scenes', { offset: 0, limit: 1024 });
  assert.equal(scenes.complete, true, 'SCENE_INVENTORY_NOT_COMPLETE');
  assert.equal(scenes.items?.length, scenes.totalItems, 'SCENE_INVENTORY_COUNT_MISMATCH');
  report.launcherScenes = {
    sceneTotalItems: Number.isSafeInteger(scenes.totalItems) ? scenes.totalItems : null,
    scenePageCount: Array.isArray(scenes.items) ? scenes.items.length : null,
    totalItems: Number.isSafeInteger(clips.totalItems) ? clips.totalItems : null,
    firstSlotCount: Array.isArray(clips.items) ? clips.items.length : null,
    firstSlot: Array.isArray(clips.items) && clips.items.length === 1 ? {
      sceneIndex: clips.items[0].sceneIndex,
      hasContent: clips.items[0].hasContent
    } : null
  };
  const transport = await callRead('bitwig_transport', { action: 'get' });
  const transportSnapshot = transport.data ?? transport.actual ?? transport.state ?? null;
  const readiness = assertMidiWriteReadiness({ trackArm: trackState.track.arm, transportSnapshot });
  report.transport = readiness.transportFlags;

  const afterScope = await readScope();
  assert.deepEqual(afterScope, beforeScope, 'PROJECT_SCOPE_CHANGED_DURING_READS');
  assert.equal(bridge.connected, true, 'BRIDGE_DISCONNECTED_AFTER_READS');
  assert.equal(bridge.compatible, true, 'BRIDGE_BUILD_CHANGED_AFTER_READS');
  assert.equal(bridge.connectionGeneration, g0.scope.connectionGeneration, 'BRIDGE_CONNECTION_GENERATION_CHANGED');
  assert.equal(bridge.scopeGeneration, g0.scope.scopeGeneration, 'BRIDGE_SCOPE_GENERATION_CHANGED');
  await inspectHost(g0);
  report.classification = 'NATIVE_READ_PASS';
  report.finishedAt = new Date().toISOString();
} catch (error) {
  report.failureCode = typeof error?.message === 'string' ? error.message.slice(0, 140) : 'READ_PROBE_FAILED';
  report.finishedAt = new Date().toISOString();
} finally {
  if (service?.serial?.stopAccepting) service.serial.stopAccepting();
  if (service?.serial?.drain) await service.serial.drain();
  bridge.close();
  const reportPath = join(runDirectory, 'RESULT.json');
  await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
  process.stdout.write(JSON.stringify({ ...report, reportPath }, null, 2) + '\n');
}

if (report.classification !== 'NATIVE_READ_PASS') process.exitCode = 1;
