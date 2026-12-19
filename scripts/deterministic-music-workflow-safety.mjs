import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';

const sha256 = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const safeBoolean = value => typeof value === 'boolean' ? value : null;
const MARKER_TRANSPORT_FLAGS = Object.freeze([
  'transport.isPlaying',
  'transport.isArrangerRecordEnabled',
  'transport.isArrangerAutomationWriteEnabled',
  'transport.isClipLauncherAutomationWriteEnabled'
]);
const HELD_HOST = Object.freeze({ pid: 48512, processStartedAt: '2026-10-23T19:40:20.2066292Z' });
const EXCLUDED_PID = 81416;
const EXCLUDED_PORT = 8877;
export const MIDI_CONTINUATION_WRITE_TOOLS = Object.freeze([
  'bitwig_create_scene',
  'bitwig_create_note_clip',
  'bitwig_set_notes',
  'bitwig_edit_notes'
]);
export const MIDI_CONTINUATION_REQUIRED_READ_TOOLS = Object.freeze([
  'bitwig_list_tracks',
  'bitwig_get_track',
  'bitwig_list_devices',
  'bitwig_get_device',
  'bitwig_list_scenes',
  'bitwig_list_clips',
  'bitwig_get_notes',
  'bitwig_api_read',
  'bitwig_transport'
]);
// Successful continuation: 6 catalog calls plus 21 original-tool calls.
export const MIDI_CONTINUATION_REQUIRED_ROUTED_CALLS = 27;

function need(condition, code) {
  if (!condition) throw new Error(code);
}

export function assertVerifiedSceneInventory(sceneInventory, { clipAlreadyVerified = false } = {}) {
  need(sceneInventory?.complete === true, 'SCENE_INVENTORY_NOT_COMPLETE');
  need(sceneInventory.totalItems === 1, 'VERIFIED_SCENE_BASELINE_COUNT_MISMATCH');
  need(Array.isArray(sceneInventory.items) && sceneInventory.items.length === 1,
    'VERIFIED_SCENE_INVENTORY_INCOMPLETE');
  need((sceneInventory.items[0].sceneIndex ?? sceneInventory.items[0].index) === 0,
    'VERIFIED_SCENE_INDEX_MISMATCH');
  if (!clipAlreadyVerified) {
    need(sceneInventory.items[0].clipCount === 0, 'VERIFIED_SCENE_NOT_EMPTY');
  }
  return 1;
}

export function oneSlotLauncherReadArguments(trackId, offset = 0) {
  need(typeof trackId === 'string' && trackId.length > 0 && trackId.length <= 256,
    'MUSIC_TRACK_ID_INVALID');
  need(Number.isSafeInteger(offset) && offset >= 0, 'MUSIC_SLOT_OFFSET_INVALID');
  return Object.freeze({
    track: Object.freeze({ id: trackId, nameMatch: 'exact' }),
    offset,
    limit: 1
  });
}

export function assertNativeReadSourceForMidiContinuation(report, expected = {}) {
  need(report?.classification === 'NATIVE_READ_PASS', 'SOURCE_NATIVE_READ_NOT_PASS');
  need(report?.executionMode === 'DETERMINISTIC_FULL191_BACKEND_DIRECT_NO_MODEL_NO_WRITES',
    'SOURCE_NATIVE_READ_MODE_MISMATCH');
  const scope = report.scope;
  need(scope?.projectName === expected.project, 'SOURCE_PROJECT_MISMATCH');
  need(scope?.projectRootId === expected.projectRootId, 'SOURCE_PROJECT_ROOT_MISMATCH');
  need(scope?.extensionBuildId === expected.buildId, 'SOURCE_BUILD_MISMATCH');
  need(scope?.backendBuildId === expected.backendBuildId, 'SOURCE_BACKEND_BUILD_MISMATCH');
  need(scope?.extensionInstanceId === expected.extensionInstanceId, 'SOURCE_EXTENSION_INSTANCE_MISMATCH');
  need(scope?.pid === expected.hostPid, 'SOURCE_HOST_MISMATCH');
  need(scope?.port === expected.port, 'SOURCE_PORT_MISMATCH');
  need(Number.isSafeInteger(report.nativeWrites) && report.nativeWrites === 0, 'SOURCE_READ_CONTAINS_WRITES');
  need(Number.isSafeInteger(report.modelRequests) && report.modelRequests === 0, 'SOURCE_READ_CONTAINS_MODEL_CALLS');
  need(Number.isSafeInteger(report.automaticRetries) && report.automaticRetries === 0, 'SOURCE_READ_CONTAINS_RETRIES');

  const track = report.instrumentTrack;
  need(track?.success === true && track?.verified === true, 'SOURCE_TRACK_NOT_VERIFIED');
  need(typeof track.id === 'string' && track.id.length > 0 && track.id.length <= 256, 'SOURCE_TRACK_ID_INVALID');
  need(typeof track.name === 'string' && track.name.length > 0 && track.type === 'Instrument',
    'SOURCE_TRACK_IDENTITY_INVALID');
  need(typeof track.arm === 'boolean', 'SOURCE_TRACK_ARM_NOT_OBSERVED');

  const device = report.polysynth;
  need(device?.success === true && device?.verified === true, 'SOURCE_DEVICE_NOT_VERIFIED');
  need(typeof device.id === 'string' && device.id === track.id + '/device/' + device.index,
    'SOURCE_DEVICE_ID_INVALID');
  need(device.name === 'Polysynth' && device.type === 'instrument' && device.index === 0,
    'SOURCE_DEVICE_IDENTITY_INVALID');

  const reads = report.reads;
  need(Array.isArray(reads), 'SOURCE_READ_LIST_MISSING');
  for (const name of ['bitwig_list_tracks', 'bitwig_get_track', 'bitwig_list_devices', 'bitwig_get_device']) {
    need(reads.some(item => item?.tool === name && item.success === true && item.verified === true),
      'SOURCE_INDEPENDENT_READ_MISSING');
  }
  return Object.freeze({ trackId: track.id, trackName: track.name, deviceId: device.id });
}

function sortMarkerRows(rows) {
  return rows.map(({ name, positionBeats }) => ({ name, positionBeats }))
    .sort((a, b) => a.positionBeats - b.positionBeats || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

export function verifiedCueMarkerWindow(value, expectedProjectRootId) {
  need(value?.success === true && value.verified === true && value.executed === false
    && value.executionUnknown !== true && value.guardExecutionUnknown !== true, 'MUSIC_MARKER_WINDOW_NOT_CONFIRMED');
  need(value.markerRowsVerified === true && Array.isArray(value.markerRows), 'MUSIC_MARKER_ROWS_NOT_VERIFIED');
  const actual = value.actual;
  need(actual?.projectRootId === expectedProjectRootId, 'MUSIC_MARKER_PROJECT_MISMATCH');
  need(actual.complete === true && actual.offset === 0, 'MUSIC_MARKER_WINDOW_NOT_COMPLETE');
  need(Number.isSafeInteger(actual.capacity) && actual.capacity >= 1 && actual.capacity <= 256
    && Number.isSafeInteger(actual.totalCount) && actual.totalCount >= 0 && actual.totalCount <= actual.capacity,
  'MUSIC_MARKER_WINDOW_COUNTS_INVALID');
  need(Array.isArray(actual.items) && actual.items.length === actual.capacity, 'MUSIC_MARKER_WINDOW_ITEMS_INCOMPLETE');
  need(typeof actual.context === 'string' && actual.context.length > 0 && actual.context.length <= 131072,
    'MUSIC_MARKER_CONTEXT_MISSING');

  const observedRows = [];
  for (let index = 0; index < actual.capacity; index++) {
    const item = actual.items[index];
    need(item && item.index === index && item.slot === index && item.handle === `markers.${index}`
      && item.exists === (index < actual.totalCount), 'MUSIC_MARKER_WINDOW_ROW_INVALID');
    if (item.exists) {
      need(typeof item.name === 'string' && Number.isFinite(item.position) && item.position >= 0,
        'MUSIC_MARKER_WINDOW_ROW_INVALID');
      observedRows.push({ name: item.name, positionBeats: item.position });
    }
  }
  const rows = sortMarkerRows(observedRows);
  need(isDeepStrictEqual(value.markerRows, rows), 'MUSIC_MARKER_ROWS_DIVERGE_FROM_INDEXED_WINDOW');
  return Object.freeze({ rows, totalCount: actual.totalCount, capacity: actual.capacity, context: actual.context });
}

export function stableCueMarkerBaseline(first, second, expectedProjectRootId) {
  const before = verifiedCueMarkerWindow(first, expectedProjectRootId);
  const current = verifiedCueMarkerWindow(second, expectedProjectRootId);
  need(before.totalCount === current.totalCount && before.capacity === current.capacity
    && isDeepStrictEqual(before.rows, current.rows), 'MUSIC_MARKER_BASELINE_CHANGED');
  return current;
}

export function cueMarkerTargetFromTransportState(value, { project, projectRootId } = {}) {
  need(value?.success === true && value.verified === true && value.executed === false
    && value.executionUnknown !== true && value.guardExecutionUnknown !== true && value.action === 'state',
  'MUSIC_TRANSPORT_STATE_NOT_CONFIRMED');
  const actual = value.actual;
  need(actual && typeof actual === 'object' && !Array.isArray(actual), 'MUSIC_TRANSPORT_STATE_MISSING');
  need(actual['application.projectName'] === project
    && actual['project.getRootTrackGroup.channelId'] === projectRootId,
  'MUSIC_TRANSPORT_PROJECT_MISMATCH');
  need(typeof actual.context === 'string' && actual.context.length > 0 && actual.context.length <= 32768,
    'MUSIC_TRANSPORT_CONTEXT_MISSING');
  const position = actual['transport.playPosition'];
  need(Number.isFinite(position) && position >= 0 && position <= Number.MAX_SAFE_INTEGER
    && actual['transport.getPosition'] === position, 'MUSIC_TRANSPORT_POSITION_DIVERGENCE');
  for (const flag of MARKER_TRANSPORT_FLAGS) need(actual[flag] === false, 'MUSIC_TRANSPORT_WRITE_ACTIVE');
  return Object.freeze({ position, context: actual.context });
}

export function assertCueMarkerPositionAvailable(rows, position) {
  need(Array.isArray(rows) && Number.isFinite(position) && position >= 0,
    'MUSIC_MARKER_TARGET_INVALID');
  need(rows.every(row => row.positionBeats !== position), 'MUSIC_MARKER_POSITION_ALREADY_OCCUPIED');
  return position;
}

export function assertDeterministicMusicWorkflowManifest(manifest, {
  project,
  hostPid,
  port,
  writeTools,
  requiredReadTools,
  minimumCalls
} = {}) {
  need(manifest?.status === 'AUTHORIZED', 'MANIFEST_NOT_AUTHORIZED');
  need(/^MCP TEST OpenCode [\p{L}\p{N} _.-]{1,80}$/u.test(manifest.scope?.project ?? ''),
    'PROJECT_NOT_NAMED_AS_ISOLATED_TEST');
  need(manifest.scope?.project === project, 'MANIFEST_PROJECT_MISMATCH');
  assertFreshDeterministicMusicHost(manifest.host);
  need(manifest.host?.pid === hostPid, 'MANIFEST_HOST_MISMATCH');
  need(manifest.host?.port === port, 'MANIFEST_PORT_MISMATCH');
  need(isDeepStrictEqual(manifest.approval?.approvedTools?.write, writeTools), 'MANIFEST_WRITE_SCOPE_MISMATCH');
  const reads = manifest.approval?.approvedTools?.read;
  need(Array.isArray(reads) && requiredReadTools.every(name => reads.includes(name)), 'MANIFEST_REQUIRED_READ_SCOPE_MISSING');
  need(Number.isSafeInteger(minimumCalls) && Number.isSafeInteger(manifest.approval?.maxRoutedCalls)
    && manifest.approval.maxRoutedCalls >= minimumCalls, 'MANIFEST_ROUTED_CALL_BUDGET_TOO_SMALL');
  return true;
}

export function assertFreshDeterministicMusicHost(host) {
  need(Number.isSafeInteger(host?.pid) && host.pid > 0, 'MANIFEST_HOST_PID_INVALID');
  need(Number.isSafeInteger(host?.port) && host.port > 0 && host.port <= 65535, 'MANIFEST_HOST_PORT_INVALID');
  need(typeof host.processStartedAt === 'string' && Number.isFinite(Date.parse(host.processStartedAt)),
    'MANIFEST_HOST_START_INVALID');
  need(host.pid !== EXCLUDED_PID, 'MANIFEST_EXCLUDED_HOST_PID');
  need(host.port !== EXCLUDED_PORT, 'MANIFEST_EXCLUDED_HOST_PORT');
  need(!(host.pid === HELD_HOST.pid && host.processStartedAt === HELD_HOST.processStartedAt),
    'MANIFEST_HELD_HOST_FORBIDDEN');
  return Object.freeze({ pid: host.pid, port: host.port, processStartedAt: host.processStartedAt });
}

export function assertDeterministicMusicWriteReceipt(value, toolName) {
  const proof = value?.routerVerification;
  if (proof?.state === 'TARGET_STATE_VERIFIED') {
    need(['bitwig_set_notes', 'bitwig_edit_notes'].includes(toolName), 'ROUTER_NOTE_PROOF_TOOL_INVALID');
    need(proof.targetStateVerified === true, 'ROUTER_NOTE_TARGET_STATE_NOT_VERIFIED');
    need(proof.evidence === 'INDEPENDENT_BITWIG_NOTE_WINDOW_READBACK_AFTER_DISPATCH', 'ROUTER_NOTE_PROOF_EVIDENCE_INVALID');
    need(proof.verificationCode === 'NOTE_TARGET_STATE_TRANSITION_MATCHED', 'ROUTER_NOTE_PROOF_CODE_INVALID');
    need(proof.noAutomaticRetry === true, 'ROUTER_NOTE_RETRY_POLICY_NOT_CONFIRMED');
    need(proof.executionUnknown === false && value.executed === true, 'ROUTER_NOTE_EXECUTION_NOT_CONFIRMED');
    need(value.executionUnknown !== true && value.executionUncertain !== true
      && value.guardExecutionUnknown !== true && value.scopeUncertain !== true,
    'ROUTER_NOTE_SCOPE_OR_EXECUTION_UNCERTAIN');
    return 'ROUTER_TARGET_STATE_VERIFIED_EXECUTION_CONFIRMED';
  }
  need(value?.success === true, 'WRITE_SUCCESS_NOT_CONFIRMED');
  need(value?.verified === true, 'WRITE_NOT_VERIFIED');
  need(value?.executed === true, 'WRITE_EXECUTION_NOT_CONFIRMED');
  need(value.executionUnknown !== true && value.executionUncertain !== true
    && value.guardExecutionUnknown !== true && value.scopeUncertain !== true,
  'WRITE_SCOPE_OR_EXECUTION_UNCERTAIN');
  return 'BACKEND_WRITE_RECEIPT_CONFIRMED';
}

export function assertNativeMusicWorkflowCoverage(expectedWriteTools, coverage) {
  need(Array.isArray(expectedWriteTools) && expectedWriteTools.length > 0
    && new Set(expectedWriteTools).size === expectedWriteTools.length, 'NATIVE_WRITE_EXPECTATION_INVALID');
  need(isDeepStrictEqual(coverage?.attempted, expectedWriteTools), 'NATIVE_WRITE_ATTEMPT_SCOPE_MISMATCH');
  need(isDeepStrictEqual(coverage?.executed, expectedWriteTools), 'NATIVE_WRITE_EXECUTION_COVERAGE_INCOMPLETE');
  need(isDeepStrictEqual(coverage?.independentlyVerified, expectedWriteTools), 'NATIVE_WRITE_READBACK_COVERAGE_INCOMPLETE');
  need(Array.isArray(coverage?.unknown) && coverage.unknown.length === 0, 'NATIVE_WRITE_EXECUTION_OR_READBACK_UNKNOWN');
  need(Array.isArray(coverage?.notExecuted) && coverage.notExecuted.length === 0, 'NATIVE_WRITE_NOT_EXECUTED');
  need(coverage?.pendingVerification === null, 'NATIVE_WRITE_READBACK_PENDING');
  return true;
}

export function cueMarkerRowsAfterCreate(beforeRows, marker) {
  need(Array.isArray(beforeRows) && marker && typeof marker.name === 'string'
    && Number.isFinite(marker.positionBeats) && marker.positionBeats >= 0,
  'MUSIC_MARKER_EXPECTED_ROW_INVALID');
  assertCueMarkerPositionAvailable(beforeRows, marker.positionBeats);
  return sortMarkerRows([...beforeRows, marker]);
}

function safeErrorCode(value) {
  if (typeof value !== 'string') return null;
  return /^[A-Z][A-Z0-9_:-]{1,79}$/.test(value) ? value : 'ERROR_CODE_REDACTED';
}

export function summarizeToolResult(value) {
  const state = value?.state;
  const stateSummary = state == null
    ? null
    : typeof state === 'string'
      ? 'STRING_STATE_REDACTED'
      : 'STRUCTURED_STATE_REDACTED';

  return {
    success: safeBoolean(value?.success),
    verified: safeBoolean(value?.verified),
    executed: safeBoolean(value?.executed),
    executionUnknown: safeBoolean(value?.executionUnknown),
    state: stateSummary,
    errorCode: safeErrorCode(value?.error?.code),
    resultSha256: sha256(value ?? null)
  };
}

export function observedBooleanBySuffix(value, suffix) {
  const found = [];
  const visit = current => {
    if (!current || typeof current !== 'object') return;
    if (Array.isArray(current)) {
      for (const item of current) visit(item);
      return;
    }
    for (const [key, item] of Object.entries(current)) {
      if ((key === suffix || key.endsWith('.' + suffix))
        && item && typeof item === 'object' && typeof item.value === 'boolean') found.push(item.value);
      visit(item);
    }
  };
  visit(value);
  return found.length > 0 && found.every(item => item === found[0]) ? found[0] : null;
}

export function assertMidiWriteReadiness({ trackArm, transportSnapshot } = {}) {
  need(typeof trackArm === 'boolean', 'MIDI_TRACK_ARM_STATE_NOT_OBSERVED');
  const transportFlags = Object.freeze({
    isPlaying: observedBooleanBySuffix(transportSnapshot, 'isPlaying'),
    isArrangerRecordEnabled: observedBooleanBySuffix(transportSnapshot, 'isArrangerRecordEnabled'),
    isArrangerAutomationWriteEnabled: observedBooleanBySuffix(transportSnapshot, 'isArrangerAutomationWriteEnabled'),
    isClipLauncherAutomationWriteEnabled: observedBooleanBySuffix(transportSnapshot, 'isClipLauncherAutomationWriteEnabled')
  });
  need(Object.values(transportFlags).every(value => value === false), 'MIDI_TRANSPORT_OR_AUTOMATION_NOT_SAFE');
  return Object.freeze({ trackArm, transportFlags });
}
