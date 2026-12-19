import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { lstat, mkdir, readFile, writeFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createG0ProjectFrameGate } from '../src/opencode-g0-project-gate.mjs';
import { safeG0ErrorCode } from '../src/opencode-g0-error-metadata.mjs';
import { isFull191G0HeldHostLease, powershellFull191G0HeldHostLeaseGuard } from './opencode-full191-g0-host-lease.mjs';
import { parseFull191G0Arguments } from './opencode-full191-g0-arguments.mjs';
import {
  FULL191_G0_EXPECTED_HOST_PROCESS_PATH,
  validateFull191G0Authorization
} from '../src/opencode-full191-g0-authorization.mjs';
import {hashFull191RuntimeSources} from './full191-runtime-source-binding.mjs';

const execFileAsync = promisify(execFile);
const ROOT = resolve(import.meta.dirname, '..');
const CANDIDATE_ROOT = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021');
const DEFAULT_CANDIDATE_DIRECTORY = resolve(CANDIDATE_ROOT, 'full191-isolated-test-20261024T135859705Z-runtime-9199b7b8');
const DEFAULT_CANDIDATE_METADATA_PATH = resolve(DEFAULT_CANDIDATE_DIRECTORY, 'ISOLATED_FULL191_EXTENSION_BUILD.json');
const BACKEND_BUILD_INFO_PATH = resolve(ROOT, 'release-candidates/note-preflight-evidence-20261010/build-info.json');
const INSTALLED_EXTENSION_DIRECTORY = resolve(process.env.USERPROFILE ?? '', 'Documents/Bitwig Studio/Extensions');
const DEFAULT_INSTALLED_ARCHIVE_PATH = resolve(INSTALLED_EXTENSION_DIRECTORY, 'Bitwig-API-MCP-OpenCode-Full191-NativeFix-20261024.bwextension');
const PREFLIGHT_ROOT = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021/preflights');
const EXPECTED = Object.freeze({
  defaultProjectName: 'MCP TEST OpenCode Native 20261024',
  backendBuildId: 'cc53b711f479ddc441e797059aab7adfa6c03869f18a71a1aafa6735be3f5824',
  excludedPids: new Set([81416, 5624, 40260, 47188, 50056])
});
const REQUIRED_READS = Object.freeze([
  'project.getRootTrackGroup.channelId', 'application.projectName', 'project.getRootTrackGroup.channelId'
]);
const G0_TIMEOUT_MS = 30_000;
const WINDOWS_HOST_INSPECTION_TIMEOUT_MS = 15_000;
const EXPECTED_HOST_PRODUCT_VERSION = '6.1.0';
const EXPECTED_REQUIRED_API_VERSION = 25;

function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

async function readJsonRegularFile(path, requiredRoot, filenamePattern, errorCode) {
  const pathFromRoot = relative(requiredRoot, path);
  assert.ok(pathFromRoot && pathFromRoot !== '..' && !pathFromRoot.startsWith(`..${sep}`) && !isAbsolute(pathFromRoot), errorCode);
  assert.match(pathFromRoot.split(sep)[0], filenamePattern, errorCode);
  const info = await lstat(path);
  assert.ok(info.isFile() && !info.isSymbolicLink(), 'FULL191_G0_INPUT_NOT_REGULAR_FILE');
  return JSON.parse(await readFile(path, 'utf8'));
}

async function validateCandidate(candidateMetadataPath, installedArchivePath) {
  const metadata = await readJsonRegularFile(candidateMetadataPath, CANDIDATE_ROOT, /^full191-isolated-test-[A-Z0-9T_-]+$/i, 'FULL191_G0_CANDIDATE_METADATA_PATH_INVALID');
  const backendInfo = JSON.parse(await readFile(BACKEND_BUILD_INFO_PATH, 'utf8'));
  assert.equal(metadata.status, 'OFFLINE_FULL191_EXTENSION_CANDIDATE_BUILT_AND_BYTECODE_VERIFIED', 'FULL191_G0_CANDIDATE_NOT_BUILT');
  assert.equal(metadata.runtimeBindingStatus, 'OFFLINE_RUNTIME_BINDING_PASS', 'FULL191_G0_RUNTIME_BINDING_MISSING');
  assert.equal(backendInfo.buildId, EXPECTED.backendBuildId, 'FULL191_G0_BACKEND_BUILD_MISMATCH');
  assert.equal(backendInfo.requiredApiVersion, EXPECTED_REQUIRED_API_VERSION, 'FULL191_G0_BACKEND_API_VERSION_MISMATCH');
  assert.match(metadata.extensionName ?? '', /^Bitwig API MCP OpenCode Full191 TEST /, 'FULL191_G0_CANDIDATE_NAME_MISMATCH');
  assert.match(metadata.extensionId ?? '', /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, 'FULL191_G0_CANDIDATE_ID_MISMATCH');
  assert.match(metadata.extensionBuildId ?? '', /^[0-9a-f]{64}$/i, 'FULL191_G0_CANDIDATE_BUILD_MISMATCH');
  assert.ok(Number.isSafeInteger(metadata.bridgePort) && metadata.bridgePort >= 1024 && metadata.bridgePort <= 65535, 'FULL191_G0_CANDIDATE_PORT_MISMATCH');
  assert.equal(metadata.bridgeAddress, '127.0.0.1', 'FULL191_G0_CANDIDATE_ADDRESS_MISMATCH');
  const candidateDirectory = dirname(candidateMetadataPath);
  const candidateArchive = resolve(ROOT, metadata.archive);
  const archivePathFromCandidate = relative(candidateDirectory, candidateArchive);
  assert.ok(archivePathFromCandidate && archivePathFromCandidate !== '..' && !archivePathFromCandidate.startsWith(`..${sep}`) && !isAbsolute(archivePathFromCandidate), 'FULL191_G0_CANDIDATE_ARCHIVE_PATH_INVALID');
  const archiveInfo = await lstat(candidateArchive);
  assert.ok(archiveInfo.isFile() && !archiveInfo.isSymbolicLink(), 'FULL191_G0_CANDIDATE_ARCHIVE_NOT_REGULAR_FILE');

  const runtimeBindingPath = resolve(ROOT, metadata.runtimeBinding ?? '');
  const runtimeBindingRelative = relative(candidateDirectory, runtimeBindingPath);
  assert.ok(runtimeBindingRelative && runtimeBindingRelative !== '..'
    && !runtimeBindingRelative.startsWith(`..${sep}`) && !isAbsolute(runtimeBindingRelative), 'FULL191_G0_RUNTIME_BINDING_PATH_INVALID');
  const runtimeBindingInfo = await lstat(runtimeBindingPath);
  assert.ok(runtimeBindingInfo.isFile() && !runtimeBindingInfo.isSymbolicLink(), 'FULL191_G0_RUNTIME_BINDING_NOT_REGULAR_FILE');
  const runtimeBinding = JSON.parse(await readFile(runtimeBindingPath, 'utf8'));
  assert.equal(runtimeBinding.status, 'OFFLINE_RUNTIME_BINDING_PASS', 'FULL191_G0_RUNTIME_BINDING_INVALID');
  assert.equal(runtimeBinding.liveBackendSha256, metadata.liveBackendSha256, 'FULL191_G0_RUNTIME_BINDING_HASH_MISMATCH');
  assert.equal(runtimeBinding.extensionId, metadata.extensionId, 'FULL191_G0_RUNTIME_BINDING_EXTENSION_MISMATCH');
  assert.equal(runtimeBinding.extensionBuildId, metadata.extensionBuildId, 'FULL191_G0_RUNTIME_BINDING_EXTENSION_MISMATCH');
  const currentRuntimeSources = await hashFull191RuntimeSources(ROOT);
  assert.deepEqual(runtimeBinding.sourceFiles, currentRuntimeSources.files, 'FULL191_G0_RUNTIME_SOURCE_SET_MISMATCH');
  assert.equal(currentRuntimeSources.sha256, metadata.liveBackendSha256, 'FULL191_G0_LIVE_BACKEND_SOURCE_CHANGED');

  const candidateArchiveBytes = await readFile(candidateArchive);
  assert.equal(sha256(candidateArchiveBytes), metadata.archiveSha256, 'FULL191_G0_CANDIDATE_ARCHIVE_HASH_MISMATCH');
  assert.equal(runtimeBinding.extensionArchiveSha256, metadata.archiveSha256, 'FULL191_G0_RUNTIME_BINDING_ARCHIVE_MISMATCH');
  const installedRelativePath = relative(INSTALLED_EXTENSION_DIRECTORY, installedArchivePath);
  assert.ok(installedRelativePath && !installedRelativePath.includes(sep) && /^[A-Za-z0-9._-]+\.bwextension$/i.test(installedRelativePath), 'FULL191_G0_INSTALLED_ARCHIVE_PATH_INVALID');
  const installedInfo = await lstat(installedArchivePath).catch(error => {
    if (error?.code === 'ENOENT') throw new Error('FULL191_G0_INSTALLED_ARCHIVE_MISSING');
    throw error;
  });
  assert.ok(installedInfo.isFile() && !installedInfo.isSymbolicLink(), 'FULL191_G0_INSTALLED_ARCHIVE_NOT_REGULAR_FILE');
  const installedArchiveBytes = await readFile(installedArchivePath).catch(error => {
    if (error?.code === 'ENOENT') throw new Error('FULL191_G0_INSTALLED_ARCHIVE_MISSING');
    throw error;
  });
  assert.equal(sha256(installedArchiveBytes), metadata.archiveSha256, 'FULL191_G0_INSTALLED_ARCHIVE_HASH_MISMATCH');
  return { metadata, backendInfo, installedArchiveSha256: sha256(installedArchiveBytes) };
}

async function inspectCandidateHost(port) {
  assert.ok(Number.isSafeInteger(port) && port >= 1024 && port <= 65535, 'FULL191_G0_PORT_MISMATCH');
  const ps = [
    "$ErrorActionPreference='Stop'",
    `$targetPort=${port}`,
    '$connections=@(Get-NetTCPConnection -State Listen -LocalPort $targetPort -ErrorAction SilentlyContinue | Where-Object { $_.LocalAddress -eq \'127.0.0.1\' })',
    'if($connections.Count -ne 1){throw \'FULL191_G0_CANDIDATE_LISTENER_MISSING_OR_AMBIGUOUS\'}',
    '$pidValue=[int]$connections[0].OwningProcess',
    'if(@(81416,5624,40260,47188,50056) -contains $pidValue){throw \'FULL191_G0_HELD_HOST_FORBIDDEN\'}',
    '$process=Get-Process -Id $pidValue -ErrorAction Stop',
    'if($process.ProcessName -ne \'BitwigStudioApp\'){throw \'FULL191_G0_PROCESS_NAME_MISMATCH\'}',
    '$processInfo=Get-CimInstance Win32_Process -Filter (\'ProcessId=\'+$pidValue) -ErrorAction Stop',
    '$processStartedAt=$process.StartTime.ToUniversalTime().ToString(\'o\')',
    powershellFull191G0HeldHostLeaseGuard(),
    `if($processInfo.ExecutablePath -ne '${FULL191_G0_EXPECTED_HOST_PROCESS_PATH.replaceAll("'", "''")}'){throw 'FULL191_G0_PROCESS_PATH_MISMATCH'}`,
    '$version=(Get-Item -LiteralPath $processInfo.ExecutablePath).VersionInfo.ProductVersion',
    `if($version -ne '${EXPECTED_HOST_PRODUCT_VERSION}'){throw 'FULL191_G0_HOST_VERSION_MISMATCH'}`,
    '[ordered]@{port=$targetPort;pid=$pidValue;serverPid=$pidValue;processName=$process.ProcessName;processStartedAt=$processStartedAt;processPath=$processInfo.ExecutablePath;version=$version;listening=$true} | ConvertTo-Json -Compress'
  ].join(';');
  let stdout;
  try {
    ({ stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], {
      windowsHide: true,
      timeout: WINDOWS_HOST_INSPECTION_TIMEOUT_MS,
      maxBuffer: 4096
    }));
  } catch (error) {
    const code = safeG0ErrorCode(error);
    throw new Error(code === 'FULL191_G0_CAPTURE_FAILED'
      ? 'FULL191_G0_HOST_INSPECTION_SUBPROCESS_FAILED'
      : code);
  }
  let host;
  try {
    host = JSON.parse(stdout.trim());
  } catch {
    throw new Error('FULL191_G0_HOST_INSPECTION_OUTPUT_INVALID');
  }
  assert.equal(host.port, port, 'FULL191_G0_PORT_MISMATCH');
  assert.equal(host.pid, host.serverPid, 'FULL191_G0_PROCESS_LEASE_MISMATCH');
  assert.equal(host.processPath, FULL191_G0_EXPECTED_HOST_PROCESS_PATH, 'FULL191_G0_PROCESS_PATH_MISMATCH');
  assert.equal(host.listening, true, 'FULL191_G0_BRIDGE_NOT_LISTENING');
  assert.equal(EXPECTED.excludedPids.has(host.pid), false, 'FULL191_G0_HELD_HOST_FORBIDDEN');
  assert.equal(isFull191G0HeldHostLease(host), false, 'FULL191_G0_HELD_HOST_FORBIDDEN');
  return host;
}

async function waitForExactProjectFrame(bridge, frameGate, projectName) {
  return new Promise((resolveState, rejectState) => {
    let timer;
    const cleanup = () => {
      clearTimeout(timer);
      bridge.removeListener('event', onEvent);
    };
    const onEvent = message => {
      if (message?.event !== 'state') return;
      const state = frameGate.observe(message);
      if (!state) return;
      cleanup();
      resolveState(state);
    };
    timer = setTimeout(() => {
      cleanup();
      rejectState(new Error(frameGate.snapshot().framesObserved
        ? 'FULL191_G0_EXPECTED_TEST_PROJECT_NOT_OBSERVED'
        : 'FULL191_G0_BRIDGE_STATE_TIMEOUT'));
    }, G0_TIMEOUT_MS);
    bridge.on('event', onEvent);
    bridge.connect();
  });
}

async function writeReport(report, stem) {
  await mkdir(PREFLIGHT_ROOT, { recursive: true });
  const stamp = new Date().toISOString().replaceAll(':', '').replaceAll('-', '');
  const reportPath = join(PREFLIGHT_ROOT, `${stem}_${stamp}_${randomUUID()}.json`);
  await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
  return reportPath;
}

async function main() {
  const argv = process.argv.slice(2);
  let authorizationPath;
  let candidateMetadataPath;
  let installedArchivePath;
  let projectName;
  let authorization;
  let metadata;
  let backendInfo;
  let installedArchiveSha256;
  let host;
  let authorizationAt;
  let preflightPhase = 'ARGUMENTS';
  try {
    ({ authorizationPath, candidateMetadataPath, installedArchivePath, projectName } = parseFull191G0Arguments(argv, {
      candidateMetadataPath: DEFAULT_CANDIDATE_METADATA_PATH,
      installedArchivePath: DEFAULT_INSTALLED_ARCHIVE_PATH,
      projectName: EXPECTED.defaultProjectName
    }));
    preflightPhase = 'AUTHORIZATION_FILE';
    authorization = await readJsonRegularFile(authorizationPath, resolve(ROOT, 'docs'), /^OPENCODE_NATIVE_G0_DECISION_[A-Z0-9_-]+\.json$/i, 'FULL191_G0_AUTH_PATH_INVALID');
    preflightPhase = 'CANDIDATE_AND_ARCHIVE';
    ({ metadata, backendInfo, installedArchiveSha256 } = await validateCandidate(candidateMetadataPath, installedArchivePath));
    preflightPhase = 'HOST_INSPECTION';
    host = await inspectCandidateHost(metadata.bridgePort);
    preflightPhase = 'AUTHORIZATION_SCOPE';
    authorizationAt = validateFull191G0Authorization(authorization, {
      port: metadata.bridgePort,
      host,
      projectName,
      extensionName: metadata.extensionName,
      extensionId: metadata.extensionId,
      extensionBuildId: metadata.extensionBuildId,
      backendBuildId: backendInfo.buildId,
      archiveSha256: installedArchiveSha256,
      reads: REQUIRED_READS
    });
  } catch (error) {
    const code = safeG0ErrorCode(error);
    process.stderr.write(`${code === 'FULL191_G0_CAPTURE_FAILED' ? `FULL191_G0_PREFLIGHT_${preflightPhase}_FAILED` : code}\n`);
    process.exitCode = 1;
    return;
  }

  await mkdir(PREFLIGHT_ROOT, { recursive: true });
  const runtimeRoot = join(PREFLIGHT_ROOT, `full191-g0-${randomUUID()}`);
  await mkdir(runtimeRoot, { recursive: false });
  process.env.BITWIG_MCP_RUNTIME_ROOT = runtimeRoot;
  const backend = await import(pathToFileURL(resolve(ROOT, 'src/opencode-full191-backend.mjs')).href);
  const bridge = new backend.Bridge(host.port);
  bridge.expectedBuildId = metadata.extensionBuildId;
  const frameGate = createG0ProjectFrameGate(projectName);
  let service;
  let report;
  let phase = 'G0_TARGET_PROJECT_FRAME_WAIT';
  let scopeReadRequestsAttempted = 0;
  let scopeReadResponsesReturned = 0;
  try {
    const state = await waitForExactProjectFrame(bridge, frameGate, projectName);
    assert.equal(bridge.connected, true, 'FULL191_G0_BRIDGE_DISCONNECTED');
    assert.equal(bridge.compatible, true, 'FULL191_G0_EXTENSION_BUILD_MISMATCH');
    assert.equal(state.buildId, metadata.extensionBuildId, 'FULL191_G0_EXTENSION_BUILD_MISMATCH');
    assert.match(state.extensionInstanceId ?? '', /^[0-9a-f-]{36}$/i, 'FULL191_G0_EXTENSION_INSTANCE_ID_INVALID');
    assert.equal(frameGate.snapshot().exactTargetObserved, true, 'FULL191_G0_PROJECT_NOT_ISOLATED_TEST');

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
      await readScopeValue(REQUIRED_READS[0]),
      await readScopeValue(REQUIRED_READS[1]),
      await readScopeValue(REQUIRED_READS[2])
    ]);
    for (const result of reads) {
      assert.equal(result.success, true, 'FULL191_G0_SCOPE_READ_FAILED');
      assert.equal(result.verified, true, 'FULL191_G0_SCOPE_READ_UNVERIFIED');
      assert.ok(Number.isSafeInteger(result.observedRevision) && result.observedRevision > 0, 'FULL191_G0_SCOPE_REVISION_MISSING');
    }
    assert.equal(bridge.connected, true, 'FULL191_G0_BRIDGE_DISCONNECTED_DURING_READS');
    assert.equal(bridge.compatible, true, 'FULL191_G0_EXTENSION_BUILD_CHANGED');
    assert.equal(bridge.connectionGeneration, generation, 'FULL191_G0_CONNECTION_CHANGED_DURING_READS');
    assert.equal(bridge.scopeGeneration, scopeGeneration, 'FULL191_G0_SCOPE_CHANGED_DURING_READS');
    assert.equal(reads[0].value, reads[2].value, 'FULL191_G0_PROJECT_ROOT_CHANGED_DURING_READS');
    assert.equal(reads[0].observedRevision, reads[2].observedRevision, 'FULL191_G0_PROJECT_ROOT_REVISION_CHANGED');
    assert.equal(reads[1].value, projectName, 'FULL191_G0_PROJECT_NAME_READBACK_MISMATCH');
    assert.ok(typeof reads[0].value === 'string' && reads[0].value.length >= 1 && reads[0].value.length <= 256, 'FULL191_G0_PROJECT_ROOT_ID_INVALID');

    phase = 'G0_PROCESS_LEASE_RECHECK';
    const hostAfterReads = await inspectCandidateHost(metadata.bridgePort);
    assert.equal(hostAfterReads.pid, host.pid, 'FULL191_G0_HOST_PID_CHANGED');
    assert.equal(hostAfterReads.processStartedAt, host.processStartedAt, 'FULL191_G0_HOST_START_CHANGED');
    assert.equal(hostAfterReads.processPath, host.processPath, 'FULL191_G0_HOST_PATH_CHANGED');

    phase = 'G0_READBACK_VERIFIED';
    report = {
      status: 'G0_SCOPE_VERIFIED_READ_ONLY',
      capturedAt: new Date().toISOString(),
      authorizationRecordedAt: authorization.authorizationRecordedAt,
      authorizationAgeMs: Date.now() - authorizationAt,
      host,
      extension: {
        extensionName: metadata.extensionName,
        extensionId: metadata.extensionId,
        extensionInstanceId: state.extensionInstanceId,
        bridgePort: host.port,
        buildId: state.buildId,
        installedArchiveSha256,
        backendBuildId: backendInfo.buildId,
        liveBackendSha256: metadata.liveBackendSha256
      },
      scope: {
        projectName: reads[1].value,
        projectRootId: reads[0].value,
        rootRevision: reads[0].observedRevision,
        projectNameRevision: reads[1].observedRevision,
        connectionGeneration: bridge.connectionGeneration,
        scopeGeneration: bridge.scopeGeneration
      },
      reads: REQUIRED_READS,
      frameGate: frameGate.snapshot(),
      bridgeStatus: {
        connected: bridge.connected,
        compatible: bridge.compatible,
        connectionGeneration: bridge.connectionGeneration,
        scopeGeneration: bridge.scopeGeneration,
        acceptedScopedEvents: bridge.acceptedScopedEvents,
        rejectedScopeEvents: bridge.rejectedScopeEvents,
        lifecycle: bridge.lifecycleStatus
      },
      scopeReadRequestsAttempted,
      scopeReadResponsesReturned,
      authorizedManifestCreated: false,
      routedCalls: 0,
      nativeWrites: 0,
      writeAuthorizationGrantedByG0: false
    };
  } catch (error) {
    const code = safeG0ErrorCode(error);
    report = {
      status: code,
      capturedAt: new Date().toISOString(),
      phase,
      host,
      expectedProjectName: projectName,
      extension: {
        extensionName: metadata.extensionName,
        extensionId: metadata.extensionId,
        bridgePort: host.port,
        extensionBuildId: metadata.extensionBuildId,
        installedArchiveSha256,
        backendBuildId: backendInfo.buildId
      },
      frameGate: frameGate.snapshot(),
      bridgeStatus: {
        connected: bridge.connected,
        compatible: bridge.compatible,
        connectionGeneration: bridge.connectionGeneration,
        scopeGeneration: bridge.scopeGeneration,
        acceptedScopedEvents: bridge.acceptedScopedEvents,
        rejectedScopeEvents: bridge.rejectedScopeEvents,
        lifecycle: bridge.lifecycleStatus
      },
      scopeReadRequestsAttempted,
      scopeReadResponsesReturned,
      authorizedManifestCreated: false,
      routedCalls: 0,
      nativeWrites: 0,
      writeAuthorizationGrantedByG0: false
    };
    const reportPath = await writeReport(report, 'G0_FULL191_CAPTURE_FAILED');
    process.stderr.write(`${code} report=${reportPath}\n`);
    process.exitCode = 1;
    return;
  } finally {
    if (service?.serial?.stopAccepting) service.serial.stopAccepting();
    if (service?.serial?.drain) await service.serial.drain();
    bridge.close();
  }

  const reportPath = await writeReport(report, 'G0_FULL191_SCOPE_VERIFIED_READ_ONLY');
  process.stdout.write(JSON.stringify({
    status: report.status,
    reportPath,
    host: report.host,
    extension: report.extension,
    scope: report.scope,
    frameGate: report.frameGate,
    bridgeStatus: report.bridgeStatus,
    scopeReadRequestsAttempted: report.scopeReadRequestsAttempted,
    nativeWrites: report.nativeWrites,
    authorizedManifestCreated: report.authorizedManifestCreated
  }, null, 2) + '\n');
}

main().catch(error => {
  process.stderr.write(`${safeG0ErrorCode(error)}\n`);
  process.exitCode = 1;
});
