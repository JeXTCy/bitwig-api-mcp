import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import { oneSlotLauncherReadArguments } from './deterministic-music-workflow-safety.mjs';
import { createG0ProjectFrameGate } from '../src/opencode-g0-project-gate.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const RUN_ROOT = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021/runs');
const execFileAsync = promisify(execFile);
const g0Path = process.argv[2];
assert.ok(g0Path && resolve(g0Path) === g0Path, 'ABSOLUTE_G0_REPORT_REQUIRED');
const g0 = JSON.parse(await readFile(g0Path, 'utf8'));
assert.equal(g0.status, 'G0_SCOPE_VERIFIED_READ_ONLY', 'FRESH_G0_NOT_PASSED');
assert.equal(Date.now() - Date.parse(g0.capturedAt) <= 5 * 60_000, true, 'G0_STALE');
assert.equal(g0.nativeWrites, 0, 'G0_CONTAINED_WRITES');
assert.equal(g0.authorizedManifestCreated, false, 'G0_ALREADY_USED');
assert.equal(g0.host.pid, g0.host.serverPid, 'G0_HOST_PID_MISMATCH');
assert.equal(g0.extension.bridgePort, g0.host.port, 'G0_EXTENSION_PORT_MISMATCH');
assert.equal(g0.scope.projectName, 'MCP TEST OpenCode ReceiptFix 20261024', 'G0_PROJECT_MISMATCH');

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
  'if($p.ProcessName -ne \'BitwigStudioApp\'){throw \'HOST_PROCESS_NAME_MISMATCH\'}',
  '[ordered]@{port=$port;pid=$owner;startedAt=$p.StartTime.ToUniversalTime().ToString(\'o\');path=$w.ExecutablePath} | ConvertTo-Json -Compress'
].join(';');
const hostOutput = await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], {
  windowsHide: true, timeout: 15_000, maxBuffer: 4096
});
const host = JSON.parse(hostOutput.stdout.trim());
assert.equal(host.pid, g0.host.pid, 'HOST_PID_CHANGED');
assert.equal(host.port, g0.host.port, 'HOST_PORT_CHANGED');
assert.equal(host.path, g0.host.processPath, 'HOST_PATH_CHANGED');
assert.ok(Math.abs(Date.parse(host.startedAt) - Date.parse(g0.host.processStartedAt)) <= 1000, 'HOST_START_CHANGED');

const runId = `${new Date().toISOString().replace(/[-:.]/g, '')}-${randomUUID().slice(0, 8)}`;
const runDirectory = resolve(RUN_ROOT, `receiptfix-readonly-${runId}`);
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
  errors: [],
  nativeWrites: 0,
  modelRequests: 0
};
let service;

function waitForState() {
  return new Promise((resolveState, rejectState) => {
    const timer = setTimeout(() => finish(new Error('BRIDGE_STATE_TIMEOUT')), 15_000);
    const gate = createG0ProjectFrameGate(g0.scope.projectName);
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

try {
  const state = await waitForState();
  assert.equal(bridge.connected, true, 'BRIDGE_DISCONNECTED');
  assert.equal(bridge.compatible, true, 'BRIDGE_INCOMPATIBLE');
  assert.equal(state.buildId, g0.extension.buildId, 'EXTENSION_BUILD_CHANGED');
  assert.equal(state.extensionInstanceId, g0.extension.extensionInstanceId, 'EXTENSION_INSTANCE_CHANGED');
  service = backend.createService(bridge);
  const scopeRead = async () => service.serial.run(async () => {
    const rootBefore = await service.read('project.getRootTrackGroup.channelId', 'normalized');
    const name = await service.read('application.projectName', 'normalized');
    const rootAfter = await service.read('project.getRootTrackGroup.channelId', 'normalized');
    for (const row of [rootBefore, name, rootAfter]) assert.equal(row.success && row.verified, true, 'PROJECT_SCOPE_READ_FAILED');
    assert.equal(rootBefore.value, g0.scope.projectRootId, 'PROJECT_ROOT_CHANGED');
    assert.equal(rootAfter.value, g0.scope.projectRootId, 'PROJECT_ROOT_CHANGED');
    assert.equal(rootBefore.observedRevision, rootAfter.observedRevision, 'PROJECT_ROOT_REVISION_CHANGED');
    assert.equal(name.value, g0.scope.projectName, 'PROJECT_NAME_CHANGED');
    return { root: rootBefore.value, rootRevision: rootBefore.observedRevision, name: name.value, nameRevision: name.observedRevision };
  });
  const scopeBefore = await scopeRead();
  const callRead = async (name, args) => {
    const definition = backend.definitions.find(row => row.name === name);
    assert.ok(definition, `TOOL_NOT_REGISTERED:${name}`);
    const parsed = (definition.publishedInputSchema ?? definition.schema)?.parse?.(args) ?? args;
    const value = await service.serial.run(() => definition.handler(service, parsed));
    const entry = { tool: name, success: value?.success === true, verified: value?.verified === true };
    if (value?.projectScope) entry.projectScope = value.projectScope;
    if (entry.success !== true || entry.verified !== true) {
      entry.safeCode = value?.error?.code ?? value?.error ?? 'READ_NOT_VERIFIED';
      report.errors.push({ tool: name, safeCode: entry.safeCode });
    }
    report.reads.push(entry);
    return value;
  };

  const tracks = await callRead('bitwig_list_tracks', {});
  report.trackInventory = (tracks.tracks ?? []).map(track => ({ id: track.id ?? null, name: track.name ?? null, type: track.type ?? null }));
  report.instrumentTracks = [];
  for (const track of tracks.tracks ?? []) {
    if (track.type !== 'Instrument' || typeof track.id !== 'string') continue;
    const ref = { id: track.id, name: track.name, nameMatch: 'exact' };
    const trackState = await callRead('bitwig_get_track', { track: ref });
    const trackRow = {
      id: trackState.track?.id ?? track.id,
      name: trackState.track?.name ?? track.name,
      type: trackState.track?.type ?? track.type,
      arm: typeof trackState.track?.arm === 'boolean' ? trackState.track.arm : null,
      devices: null
    };
    report.instrumentTracks.push(trackRow);
    try {
      const devices = await callRead('bitwig_list_devices', { track: ref });
      trackRow.devices = (devices.devices ?? []).map(device => ({
        id: device.id ?? null, index: device.index ?? null,
        name: device.name ?? null, type: device.type ?? null
      }));
    } catch (error) {
      report.errors.push({
        tool: 'bitwig_list_devices',
        safeCode: String(error?.message ?? 'DEVICE_INVENTORY_BLOCKED').split('\n', 1)[0].slice(0, 140)
      });
    }
  }
  const scenes = await callRead('bitwig_list_scenes', { offset: 0, limit: 1024 });
  report.scenes = { complete: scenes.complete === true, totalItems: scenes.totalItems ?? null, items: scenes.items ?? null };
  const firstInstrument = report.instrumentTracks[0];
  if (firstInstrument?.id) {
    const clips = await callRead('bitwig_list_clips', oneSlotLauncherReadArguments(firstInstrument.id, 0));
    report.firstInstrumentSlot = { totalItems: clips.totalItems ?? null, items: clips.items ?? null };
    const firstSlot = clips.items?.[0];
    if (firstSlot?.hasContent === true) {
      try {
        const notes = await callRead('bitwig_get_notes', { cursor: 'selection', channel: 0 });
        report.selectedNotes = notes.data?.notes ?? notes.notes ?? null;
        report.noteContextAvailable = typeof notes.data?.context === 'string' && notes.data.context.length > 0;
      } catch (error) {
        report.errors.push({ tool: 'bitwig_get_notes', safeCode: String(error?.message ?? 'NOTE_READ_FAILED').split('\n', 1)[0] });
      }
    } else {
      report.selectedNotes = null;
      report.noteContextAvailable = false;
      report.noteReadSkipped = 'FIRST_INSTRUMENT_SLOT_EMPTY';
    }
  }
  const transport = await callRead('bitwig_transport', { action: 'get' });
  report.transport = transport.data ?? transport.actual ?? transport.state ?? null;
  const scopeAfter = await scopeRead();
  assert.deepEqual(scopeAfter, scopeBefore, 'PROJECT_SCOPE_CHANGED_DURING_READS');
  assert.equal(bridge.connected, true, 'BRIDGE_DISCONNECTED_AFTER_READS');
  assert.equal(bridge.compatible, true, 'BRIDGE_BECAME_INCOMPATIBLE');
  assert.equal(bridge.connectionGeneration, g0.scope.connectionGeneration, 'BRIDGE_CONNECTION_GENERATION_CHANGED');
  assert.equal(bridge.scopeGeneration, g0.scope.scopeGeneration, 'BRIDGE_SCOPE_GENERATION_CHANGED');
  report.classification = report.errors.length === 0 ? 'NATIVE_READ_PASS' : 'NATIVE_READ_PARTIAL';
  report.finishedAt = new Date().toISOString();
} catch (error) {
  report.classification = 'NATIVE_READ_BLOCKED';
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
