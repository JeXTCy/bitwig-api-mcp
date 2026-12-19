import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import { createG0ProjectFrameGate } from '../src/opencode-g0-project-gate.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const RUNS = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021/runs');
const EXPECTED_PROJECT = 'MCP TEST OpenCode ReceiptFix 20261024';
const EXPECTED_TRACK = 'Inst 1';
const execFileAsync = promisify(execFile);
const [g0Path] = process.argv.slice(2);
assert.ok(typeof g0Path === 'string' && resolve(g0Path) === g0Path, 'ABSOLUTE_G0_REPORT_REQUIRED');
const g0 = JSON.parse(await readFile(g0Path, 'utf8'));
assert.equal(g0.status, 'G0_SCOPE_VERIFIED_READ_ONLY', 'FRESH_G0_REQUIRED');
assert.ok(Date.now() - Date.parse(g0.capturedAt) <= 5 * 60_000, 'G0_STALE');
assert.equal(g0.nativeWrites, 0, 'G0_CONTAINED_WRITES');
assert.equal(g0.authorizedManifestCreated, false, 'G0_ALREADY_USED');
assert.equal(g0.host.pid, g0.host.serverPid, 'G0_HOST_PID_MISMATCH');
assert.equal(g0.extension.bridgePort, g0.host.port, 'G0_PORT_MISMATCH');
assert.equal(g0.scope.projectName, EXPECTED_PROJECT, 'G0_PROJECT_MISMATCH');

const ps = [
  "$ErrorActionPreference='Stop'",
  `$port=${g0.host.port}`,
  `$expectedPid=${g0.host.pid}`,
  '$listeners=@(Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction Stop | Where-Object { $_.LocalAddress -eq \'127.0.0.1\' })',
  'if($listeners.Count -ne 1){throw \'HOST_LISTENER_AMBIGUOUS\'}',
  '$owner=[int]$listeners[0].OwningProcess',
  'if($owner -ne $expectedPid){throw \'HOST_PID_CHANGED\'}',
  '$p=Get-Process -Id $owner -ErrorAction Stop',
  '$w=Get-CimInstance Win32_Process -Filter (\'ProcessId=\'+$owner) -ErrorAction Stop',
  '[ordered]@{pid=$owner;startedAt=$p.StartTime.ToUniversalTime().ToString(\'o\');path=$w.ExecutablePath} | ConvertTo-Json -Compress'
].join(';');
const hostOutput = await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], {
  windowsHide: true,
  timeout: 15_000,
  maxBuffer: 4096
});
const host = JSON.parse(hostOutput.stdout.trim());
assert.equal(host.pid, g0.host.pid, 'HOST_PID_CHANGED');
assert.equal(host.path, g0.host.processPath, 'HOST_PATH_CHANGED');
assert.ok(Math.abs(Date.parse(host.startedAt) - Date.parse(g0.host.processStartedAt)) <= 1000,
  'HOST_START_CHANGED');

const runId = `${new Date().toISOString().replace(/[-:.]/g, '')}-${randomUUID().slice(0, 8)}`;
const runDirectory = resolve(RUNS, `receiptfix-independent-read-${runId}`);
await mkdir(runDirectory, { recursive: false });
process.env.BITWIG_MCP_RUNTIME_ROOT = runDirectory;
const backend = await import(pathToFileURL(resolve(ROOT, 'src/opencode-full191-backend.mjs')).href);
const bridge = new backend.Bridge(g0.host.port);
bridge.expectedBuildId = g0.extension.buildId;
const report = {
  schemaVersion: 1,
  runId,
  startedAt: new Date().toISOString(),
  classification: 'NATIVE_READ_INCOMPLETE',
  executionMode: 'DETERMINISTIC_FULL191_BACKEND_DIRECT_READ_ONLY_NO_MODEL',
  g0Report: g0Path,
  scope: {
    projectName: g0.scope.projectName,
    projectRootId: g0.scope.projectRootId,
    rootRevision: g0.scope.rootRevision,
    projectNameRevision: g0.scope.projectNameRevision,
    extensionInstanceId: g0.extension.extensionInstanceId,
    extensionBuildId: g0.extension.buildId,
    backendBuildId: g0.extension.backendBuildId,
    hostPid: g0.host.pid,
    port: g0.host.port
  },
  reads: [],
  nativeWrites: 0,
  modelRequests: 0,
  automaticRetries: 0
};
let service;

function waitForExactProjectFrame() {
  return new Promise((resolveState, rejectState) => {
    const gate = createG0ProjectFrameGate(EXPECTED_PROJECT);
    const timer = setTimeout(() => finish(new Error('BRIDGE_STATE_TIMEOUT')), 15_000);
    const onEvent = message => {
      if (message?.event !== 'state') return;
      const state = gate.observe(message);
      if (state) finish(null, state);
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

async function scopeRead() {
  return service.serial.run(async () => {
    const rootBefore = await service.read('project.getRootTrackGroup.channelId', 'normalized');
    const name = await service.read('application.projectName', 'normalized');
    const rootAfter = await service.read('project.getRootTrackGroup.channelId', 'normalized');
    for (const row of [rootBefore, name, rootAfter]) assert.equal(row.success && row.verified, true, 'SCOPE_READ_FAILED');
    assert.equal(rootBefore.value, g0.scope.projectRootId, 'PROJECT_ROOT_CHANGED');
    assert.equal(rootAfter.value, g0.scope.projectRootId, 'PROJECT_ROOT_CHANGED');
    assert.equal(rootBefore.observedRevision, rootAfter.observedRevision, 'PROJECT_ROOT_REVISION_CHANGED');
    assert.equal(name.value, EXPECTED_PROJECT, 'PROJECT_NAME_CHANGED');
    return { projectRootId: rootBefore.value, rootRevision: rootBefore.observedRevision, projectName: name.value };
  });
}

async function callRead(name, args) {
  const definition = backend.definitions.find(row => row.name === name);
  assert.ok(definition, `TOOL_NOT_REGISTERED:${name}`);
  const parsed = (definition.publishedInputSchema ?? definition.schema)?.parse?.(args) ?? args;
  const value = await service.serial.run(() => definition.handler(service, parsed));
  const row = { tool: name, success: value?.success === true, verified: value?.verified === true,
    executed: typeof value?.executed === 'boolean' ? value.executed : null };
  report.reads.push(row);
  assert.equal(row.success, true, `${name.toUpperCase()}_READ_FAILED`);
  assert.equal(row.verified, true, `${name.toUpperCase()}_READ_UNVERIFIED`);
  assert.notEqual(value?.executionUnknown, true, `${name.toUpperCase()}_EXECUTION_UNKNOWN`);
  assert.notEqual(value?.guardExecutionUnknown, true, `${name.toUpperCase()}_GUARD_UNKNOWN`);
  return value;
}

try {
  const state = await waitForExactProjectFrame();
  assert.equal(bridge.connected, true, 'BRIDGE_DISCONNECTED');
  assert.equal(bridge.compatible, true, 'BRIDGE_INCOMPATIBLE');
  assert.equal(state.buildId, g0.extension.buildId, 'EXTENSION_BUILD_CHANGED');
  assert.equal(state.extensionInstanceId, g0.extension.extensionInstanceId, 'EXTENSION_INSTANCE_CHANGED');
  service = backend.createService(bridge);
  const scopeBefore = await scopeRead();

  const tracks = await callRead('bitwig_list_tracks', {});
  const candidates = (tracks.tracks ?? []).filter(track => track.name === EXPECTED_TRACK
    && track.type === 'Instrument' && typeof track.id === 'string');
  assert.equal(candidates.length, 1, 'EXPECTED_INSTRUMENT_TRACK_NOT_UNIQUE');
  const candidate = candidates[0];
  const trackRef = { id: candidate.id, name: EXPECTED_TRACK, nameMatch: 'exact' };
  const track = await callRead('bitwig_get_track', { track: trackRef });
  assert.equal(track.track?.id, candidate.id, 'TRACK_ID_CHANGED');
  assert.equal(track.track?.name, EXPECTED_TRACK, 'TRACK_NAME_CHANGED');
  assert.equal(track.track?.type, 'Instrument', 'TRACK_TYPE_CHANGED');
  report.instrumentTrack = {
    id: candidate.id,
    name: EXPECTED_TRACK,
    type: 'Instrument',
    arm: typeof track.track.arm === 'boolean' ? track.track.arm : null
  };

  const scenes = await callRead('bitwig_list_scenes', { offset: 0, limit: 1024 });
  const sceneRows = Array.isArray(scenes.items) ? scenes.items : [];
  report.scenes = {
    complete: scenes.complete === true,
    totalItems: scenes.totalItems ?? null,
    sceneIndexes: sceneRows.map(row => row.sceneIndex ?? row.index ?? null)
  };
  assert.equal(scenes.complete, true, 'SCENE_INVENTORY_INCOMPLETE');
  assert.ok(sceneRows.some(row => (row.sceneIndex ?? row.index) === 1), 'SCENE_1_MISSING');

  const slot = await callRead('bitwig_list_clips', {
    track: { id: candidate.id, nameMatch: 'exact' }, offset: 1, limit: 1
  });
  const slotRow = Array.isArray(slot.items) && slot.items.length === 1 ? slot.items[0] : null;
  assert.ok(slotRow, 'SCENE_1_SLOT_NOT_UNIQUE');
  report.scene1Slot = {
    count: slot.items.length,
    sceneIndex: slotRow.sceneIndex ?? slotRow.index ?? slotRow.slotIndex ?? null,
    hasContent: slotRow.hasContent ?? null,
    clipId: slotRow.clip?.id ?? slotRow.clipId ?? slotRow.id ?? null,
    clipName: slotRow.clip?.name ?? slotRow.name ?? null,
    lengthBeats: slotRow.clip?.lengthBeats ?? slotRow.lengthBeats ?? null
  };

  const transport = await callRead('bitwig_transport', { action: 'get' });
  report.transport = transport.data ?? transport.actual ?? transport.state ?? null;
  const markers = await callRead('bitwig_cue_markers', { request: { action: 'window' } });
  report.cueMarkerWindow = {
    markerRowsVerified: markers.markerRowsVerified === true,
    markerRows: Array.isArray(markers.markerRows)
      ? markers.markerRows.map(row => ({ name: row.name ?? null, positionBeats: row.positionBeats ?? null }))
      : null
  };

  const scopeAfter = await scopeRead();
  assert.deepEqual(scopeAfter, scopeBefore, 'PROJECT_SCOPE_CHANGED_DURING_READS');
  assert.equal(bridge.connected, true, 'BRIDGE_DISCONNECTED_AFTER_READS');
  assert.equal(bridge.compatible, true, 'BRIDGE_BECAME_INCOMPATIBLE');
  assert.equal(bridge.connectionGeneration, g0.scope.connectionGeneration, 'BRIDGE_CONNECTION_GENERATION_CHANGED');
  assert.equal(bridge.scopeGeneration, g0.scope.scopeGeneration, 'BRIDGE_SCOPE_GENERATION_CHANGED');
  report.classification = 'NATIVE_READ_PASS';
  report.finishedAt = new Date().toISOString();
} catch (error) {
  report.classification = 'NATIVE_READ_PARTIAL';
  report.failureCode = String(error?.message ?? 'READ_PROBE_FAILED').split('\n', 1)[0].slice(0, 140);
  report.finishedAt = new Date().toISOString();
} finally {
  service?.serial?.stopAccepting?.();
  await service?.serial?.drain?.();
  bridge.close();
  const reportPath = join(runDirectory, 'RESULT.json');
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx' });
  process.stdout.write(`${JSON.stringify({ ...report, reportPath }, null, 2)}\n`);
}
if (report.classification !== 'NATIVE_READ_PASS') process.exitCode = 1;
