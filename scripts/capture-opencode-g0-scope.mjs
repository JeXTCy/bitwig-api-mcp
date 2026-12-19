import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createG0ProjectFrameGate } from '../src/opencode-g0-project-gate.mjs';

const execFileAsync = promisify(execFile);
const root = resolve(import.meta.dirname, '..');
const HELD_BITWIG_PIDS = new Set([40260, 47188, 50056, 5624]);
const buildDir = resolve(root, 'drafts/opencode-dynamic-tool-router-20261021/isolated-test-extension-2026-10-22T03-58-47-791Z-eae475b9');
const metadata = JSON.parse(await readFile(join(buildDir, 'ISOLATED_EXTENSION_BUILD.json'), 'utf8'));
const expectedBackendBuild = JSON.parse(await readFile(join(root, 'release-candidates/note-preflight-evidence-20261010/build-info.json'), 'utf8')).buildId;
const installedArchive = resolve(process.env.USERPROFILE, 'Documents/Bitwig Studio/Extensions/Bitwig-API-MCP-OpenCode-Test.bwextension');
const installedBytes = await readFile(installedArchive);
const installedSha256 = createHash('sha256').update(installedBytes).digest('hex');

assert.equal(metadata.status, 'ISOLATED_EXTENSION_BUILT_AND_BYTECODE_VERIFIED', 'G0_EXTENSION_BUILD_UNVERIFIED');
assert.equal(metadata.bridgePort, 8877, 'G0_TEST_PORT_MISMATCH');
assert.equal(metadata.backendBuildId, expectedBackendBuild, 'G0_BACKEND_BUILD_MISMATCH');
assert.equal(installedSha256, metadata.archiveSha256, 'G0_INSTALLED_EXTENSION_HASH_MISMATCH');
assert.equal(installedBytes.byteLength, metadata.archiveBytes, 'G0_INSTALLED_EXTENSION_SIZE_MISMATCH');

const processScript = [
  "$ErrorActionPreference='Stop'",
  '$targetPort=8877',
  '$owners=@(Get-NetTCPConnection -State Listen -LocalPort $targetPort -ErrorAction Stop | Where-Object { $_.LocalAddress -eq \'127.0.0.1\' } | Select-Object -ExpandProperty OwningProcess -Unique)',
  'if($owners.Count -ne 1){throw \'G0_BRIDGE_OWNER_AMBIGUOUS\'}',
  '$pidValue=[int]$owners[0]',
  'if(@(40260,47188,50056,5624) -contains $pidValue){throw \'G0_HELD_HOST_FORBIDDEN\'}',
  '$process=Get-Process -Id $pidValue -ErrorAction Stop',
  'if($process.ProcessName -ne \'BitwigStudioApp\'){throw \'G0_PROCESS_NAME_MISMATCH\'}',
  '[ordered]@{port=$targetPort;pid=$pidValue;serverPid=$pidValue;processName=$process.ProcessName;listening=$true;processStartedAt=$process.StartTime.ToUniversalTime().ToString(\'o\')} | ConvertTo-Json -Compress'
].join(';');
const { stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', processScript], {
  windowsHide: true,
  timeout: 5000,
  maxBuffer: 4096
});
const host = JSON.parse(stdout.trim());
assert.equal(host.port, 8877, 'G0_PROCESS_PORT_MISMATCH');
assert.equal(host.pid, host.serverPid, 'G0_PROCESS_LEASE_MISMATCH');
assert.equal(host.listening, true, 'G0_BRIDGE_NOT_LISTENING');
assert.equal(host.processName, 'BitwigStudioApp', 'G0_PROCESS_NAME_MISMATCH');
assert.equal(HELD_BITWIG_PIDS.has(host.pid), false, 'G0_HELD_HOST_FORBIDDEN');

const runtimeRoot = join(root, 'drafts/opencode-dynamic-tool-router-20261021/preflights', `g0-${randomUUID()}`);
await mkdir(dirname(runtimeRoot), { recursive: true });
await mkdir(runtimeRoot, { recursive: false });
process.env.BITWIG_MCP_RUNTIME_ROOT = runtimeRoot;
const backend = await import(pathToFileURL(join(root, 'src/opencode-full191-backend.mjs')).href);
const bridge = new backend.Bridge(host.port);
bridge.expectedBuildId = metadata.extensionBuildId;

const expectedProjectName = 'MCP TEST OpenCode A1 20261022';
const frameGate = createG0ProjectFrameGate(expectedProjectName);
function waitForState(timeoutMs = 30000) {
  return new Promise((resolveState, rejectState) => {
    let timer;
    const cleanup = () => {
      clearTimeout(timer);
      bridge.removeListener('event', onEvent);
    };
    const onEvent = message => {
      if (message?.event !== 'state') return;
      // Bitwig can emit an initial state frame for the still-active tab while
      // the user is switching projects. Do not enter the scope-read phase
      // until the fresh bridge frame names this exact A1 TEST project.
      const state = frameGate.observe(message);
      if (!state) return;
      cleanup();
      resolveState(state);
    };
    timer = setTimeout(() => {
      cleanup();
      const snapshot = frameGate.snapshot();
      const error = new Error(snapshot.framesObserved ? 'G0_EXPECTED_TEST_PROJECT_NOT_OBSERVED' : 'G0_BRIDGE_STATE_TIMEOUT');
      error.g0FrameEvidence = snapshot;
      rejectState(error);
    }, timeoutMs);
    bridge.on('event', onEvent);
    bridge.connect();
  });
}

let service;
let phase = 'G0_TARGET_PROJECT_FRAME_WAIT';
let scopeReadRequestsAttempted = 0;
let scopeReadResponsesReturned = 0;
let report;
let failure;
try {
  const state = await waitForState();
  phase = 'G0_BRIDGE_AND_EXTENSION_IDENTITY';
  assert.equal(bridge.connected, true, 'G0_BRIDGE_DISCONNECTED');
  assert.equal(bridge.compatible, true, 'G0_EXTENSION_BUILD_MISMATCH');
  assert.equal(state.buildId, metadata.extensionBuildId, 'G0_EXTENSION_BUILD_MISMATCH');
  assert.match(state.extensionInstanceId ?? '', /^[0-9a-f-]{36}$/i, 'G0_EXTENSION_INSTANCE_ID_INVALID');
  assert.ok(frameGate.snapshot().exactTargetObserved, 'G0_PROJECT_NOT_ISOLATED_TEST');

  service = backend.createService(bridge);
  const generation = bridge.connectionGeneration;
  const scopeGeneration = bridge.scopeGeneration;
  phase = 'G0_READ_ONLY_SCOPE_READS';
  const readScopeValue = async path => {
    scopeReadRequestsAttempted++;
    const result = await service.read(path, 'normalized');
    scopeReadResponsesReturned++;
    return result;
  };
  const reads = await service.serial.run(async () => [
    await readScopeValue('project.getRootTrackGroup.channelId'),
    await readScopeValue('application.projectName'),
    await readScopeValue('project.getRootTrackGroup.channelId')
  ]);
  for (const result of reads) {
    assert.equal(result.success, true, 'G0_SCOPE_READ_FAILED');
    assert.equal(result.verified, true, 'G0_SCOPE_READ_UNVERIFIED');
    assert.ok(Number.isSafeInteger(result.observedRevision) && result.observedRevision > 0, 'G0_SCOPE_REVISION_MISSING');
  }
  assert.equal(bridge.connected, true, 'G0_BRIDGE_DISCONNECTED_DURING_SCOPE_READ');
  assert.equal(bridge.compatible, true, 'G0_EXTENSION_BUILD_CHANGED');
  assert.equal(bridge.connectionGeneration, generation, 'G0_CONNECTION_CHANGED_DURING_SCOPE_READ');
  assert.equal(bridge.scopeGeneration, scopeGeneration, 'G0_SCOPE_CHANGED_DURING_SCOPE_READ');
  assert.equal(reads[0].value, reads[2].value, 'G0_PROJECT_ROOT_CHANGED_DURING_READ');
  assert.equal(reads[0].observedRevision, reads[2].observedRevision, 'G0_PROJECT_ROOT_REVISION_CHANGED');
  assert.ok(reads[1].value === state.projectName, 'G0_PROJECT_NAME_HANDSHAKE_MISMATCH');
  assert.ok(typeof reads[0].value === 'string' && reads[0].value.length >= 1 && reads[0].value.length <= 256, 'G0_PROJECT_ROOT_ID_INVALID');

  phase = 'G0_READBACK_VERIFIED';
  report = {
    status: 'G0_SCOPE_VERIFIED_READ_ONLY',
    capturedAt: new Date().toISOString(),
    host,
    extension: {
      extensionName: metadata.extensionName,
      extensionId: metadata.extensionId,
      extensionInstanceId: state.extensionInstanceId,
      bridgePort: host.port,
      buildId: state.buildId,
      installedArchiveSha256: installedSha256,
      backendBuildId: metadata.backendBuildId
    },
    scope: {
      projectName: reads[1].value,
      projectRootId: reads[0].value,
      rootRevision: reads[0].observedRevision,
      projectNameRevision: reads[1].observedRevision,
      connectionGeneration: generation,
      scopeGeneration
    },
    reads: [
      'project.getRootTrackGroup.channelId',
      'application.projectName',
      'project.getRootTrackGroup.channelId'
    ],
    frameGate: frameGate.snapshot(),
    scopeReadRequestsAttempted,
    scopeReadResponsesReturned,
    authorizedManifestCreated: false,
    routedCalls: 0,
    nativeWrites: 0
  };
} catch (error) {
  failure = error;
  const message = typeof error?.message === 'string' && /^[A-Z0-9_]{1,100}$/.test(error.message)
    ? error.message
    : 'G0_PREFLIGHT_FAILED';
  report = {
    status: message,
    capturedAt: new Date().toISOString(),
    host,
    extension: {
      extensionName: metadata.extensionName,
      extensionId: metadata.extensionId,
      bridgePort: host.port,
      extensionBuildId: metadata.extensionBuildId,
      installedArchiveSha256: installedSha256,
      backendBuildId: metadata.backendBuildId
    },
    expectedProjectName,
    phase,
    frameGate: error?.g0FrameEvidence ?? frameGate.snapshot(),
    scopeReadRequestsAttempted,
    scopeReadResponsesReturned,
    authorizedManifestCreated: false,
    routedCalls: 0,
    nativeWrites: 0,
    excludedPid40260Contacted: false
  };
} finally {
  if (service?.serial?.stopAccepting) service.serial.stopAccepting();
  if (service?.serial?.drain) await service.serial.drain();
  bridge.close();
}
const reportPath = join(runtimeRoot, 'G0_PREFLIGHT_RESULT.json');
await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
process.stdout.write(JSON.stringify({ status: report.status, reportPath, host, extension: report.extension, scope: report.scope ?? null, frameGate: report.frameGate ?? null, nativeWrites: 0 }, null, 2) + '\n');
if (failure) {
  process.stderr.write(`${report.status}\n`);
  process.exitCode = 1;
}
