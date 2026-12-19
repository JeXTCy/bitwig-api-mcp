import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertNativeReadSourceForMidiContinuation,
  assertFreshDeterministicMusicHost,
  assertDeterministicMusicWriteReceipt,
  assertNativeMusicWorkflowCoverage,
  assertMidiWriteReadiness,
  assertDeterministicMusicWorkflowManifest,
  assertCueMarkerPositionAvailable,
  cueMarkerRowsAfterCreate,
  cueMarkerTargetFromTransportState,
  MIDI_CONTINUATION_REQUIRED_ROUTED_CALLS,
  MIDI_CONTINUATION_REQUIRED_READ_TOOLS,
  MIDI_CONTINUATION_WRITE_TOOLS,
  oneSlotLauncherReadArguments,
  observedBooleanBySuffix,
  stableCueMarkerBaseline,
  summarizeToolResult
} from '../scripts/deterministic-music-workflow-safety.mjs';
import { isOpenCodeSlimConditionalRead } from '../src/opencode-slim-read-policy.mjs';

const projectRootId = 'root-id';
const markerReadTools = ['bitwig_cue_markers', 'bitwig_nudge_transport'];
const workflowWriteTools = [
  'bitwig_create_track', 'bitwig_insert_device', 'bitwig_create_scene', 'bitwig_create_note_clip',
  'bitwig_set_notes', 'bitwig_edit_notes', 'bitwig_create_cue_marker'
];
function workflowManifest(overrides = {}) {
  return {
    status: 'AUTHORIZED',
    host: { pid: 65001, port: 61234, processStartedAt: '2026-10-24T14:00:00.000Z' },
    scope: { project: 'MCP TEST OpenCode Full191 A1 20261023' },
    approval: { approvedTools: { read: [...markerReadTools], write: [...workflowWriteTools] }, maxRoutedCalls: 24 },
    ...overrides
  };
}
function markerWindow(rows, context) {
  const capacity = 4;
  const bySlot = [...rows].sort((a, b) => a.positionBeats - b.positionBeats || a.name.localeCompare(b.name));
  const items = Array.from({ length: capacity }, (_, index) => ({
    index,
    slot: index,
    handle: `markers.${index}`,
    exists: index < bySlot.length,
    ...(bySlot[index] ? { name: bySlot[index].name, position: bySlot[index].positionBeats } : {})
  }));
  return {
    success: true,
    verified: true,
    executed: false,
    markerRowsVerified: true,
    markerRows: [...rows].sort((a, b) => a.positionBeats - b.positionBeats || a.name.localeCompare(b.name)),
    actual: { projectRootId, complete: true, offset: 0, capacity, totalCount: rows.length, context, items }
  };
}

function transportState(overrides = {}) {
  return {
    success: true,
    verified: true,
    executed: false,
    action: 'state',
    actual: {
      context: 'fresh-transport-context',
      'application.projectName': 'MCP TEST OpenCode Full191 A1 20261023',
      'project.getRootTrackGroup.channelId': projectRootId,
      'transport.playPosition': 16,
      'transport.getPosition': 16,
      'transport.isPlaying': false,
      'transport.isArrangerRecordEnabled': false,
      'transport.isArrangerAutomationWriteEnabled': false,
      'transport.isClipLauncherAutomationWriteEnabled': false,
      ...overrides
    }
  };
}

test('tool summaries redact structured and string states without losing a result fingerprint', () => {
  const opaque = 'opaque-context-6df8c75e-62fc-4bc2-9ba3-72b41de12b16';
  const structured = summarizeToolResult({
    success: true,
    verified: true,
    executed: false,
    executionUnknown: false,
    state: { clipContext: opaque, nested: { selectionContext: opaque } },
    error: { code: 'MCP_ERROR' }
  });
  const stringState = summarizeToolResult({ state: opaque });

  assert.equal(structured.state, 'STRUCTURED_STATE_REDACTED');
  assert.equal(stringState.state, 'STRING_STATE_REDACTED');
  assert.equal(structured.success, true);
  assert.equal(structured.verified, true);
  assert.equal(structured.executed, false);
  assert.equal(structured.errorCode, 'MCP_ERROR');
  assert.match(structured.resultSha256, /^[a-f0-9]{64}$/);
  assert.doesNotMatch(JSON.stringify({ structured, stringState }), /opaque-context-6df8c75e/);
});

test('tool summaries reject untyped claims and unsafe error codes', () => {
  const summary = summarizeToolResult({
    success: 'yes',
    verified: { value: true },
    executed: 1,
    executionUnknown: null,
    error: { code: 'MCP_ERROR: private-context-123' }
  });

  assert.equal(summary.success, null);
  assert.equal(summary.verified, null);
  assert.equal(summary.executed, null);
  assert.equal(summary.executionUnknown, null);
  assert.equal(summary.errorCode, 'ERROR_CODE_REDACTED');
  assert.doesNotMatch(JSON.stringify(summary), /private-context-123/);
});

test('one-slot launcher read stays inside the exact approved request shape', () => {
  const arguments_ = oneSlotLauncherReadArguments('track-1');
  assert.deepEqual(arguments_, {
    track: { id: 'track-1', nameMatch: 'exact' }, offset: 0, limit: 1
  });
  assert.equal(oneSlotLauncherReadArguments('track-1', 3).offset, 3);
  assert.equal(isOpenCodeSlimConditionalRead({ name: 'bitwig_list_clips', arguments: arguments_ }), true);
  assert.equal(isOpenCodeSlimConditionalRead({
    name: 'bitwig_list_clips',
    arguments: { ...arguments_, track: { id: 'track-1', name: 'Instrument', nameMatch: 'exact' } }
  }), false);
  assert.throws(() => oneSlotLauncherReadArguments(''), /MUSIC_TRACK_ID_INVALID/);
  assert.throws(() => oneSlotLauncherReadArguments('track-1', -1), /MUSIC_SLOT_OFFSET_INVALID/);
});

test('arm and mute extraction accepts only unambiguous observed booleans', () => {
  assert.equal(observedBooleanBySuffix({
    tracks: [{ arm: { value: true }, mute: { value: false } }]
  }, 'arm'), true);
  assert.equal(observedBooleanBySuffix({
    tracks: [{ arm: { value: true } }, { arm: { value: true } }]
  }, 'arm'), true);
  assert.equal(observedBooleanBySuffix({
    tracks: [{ arm: { value: true } }, { arm: { value: false } }]
  }, 'arm'), null);
  assert.equal(observedBooleanBySuffix({ track: { arm: true } }, 'arm'), null);
  assert.equal(observedBooleanBySuffix({ track: { arm: { value: false } } }, 'mute'), null);
});

test('MIDI writes may target the owned armed instrument only with stopped transport and all record/automation flags off', () => {
  const transportSnapshot = {
    'transport.isPlaying': { value: false },
    'transport.isArrangerRecordEnabled': { value: false },
    'transport.isArrangerAutomationWriteEnabled': { value: false },
    'transport.isClipLauncherAutomationWriteEnabled': { value: false }
  };
  const result = assertMidiWriteReadiness({ trackArm: true, transportSnapshot });
  assert.equal(result.trackArm, true);
  assert.throws(() => assertMidiWriteReadiness({
    trackArm: true,
    transportSnapshot: { ...transportSnapshot, 'transport.isPlaying': { value: true } }
  }), /MIDI_TRANSPORT_OR_AUTOMATION_NOT_SAFE/);
  assert.throws(() => assertMidiWriteReadiness({ trackArm: null, transportSnapshot }), /MIDI_TRACK_ARM_STATE_NOT_OBSERVED/);
});

test('MIDI continuation binds a verified no-write native read to the exact host, project, track and Polysynth', () => {
  const report = {
    classification: 'NATIVE_READ_PASS',
    executionMode: 'DETERMINISTIC_FULL191_BACKEND_DIRECT_NO_MODEL_NO_WRITES',
    scope: {
      projectName: 'MCP TEST OpenCode Native 20261024',
      projectRootId: 'project-root-1',
      extensionBuildId: 'a'.repeat(64),
      extensionInstanceId: 'extension-instance-1',
      backendBuildId: 'b'.repeat(64),
      pid: 48512,
      port: 60783
    },
    reads: ['bitwig_list_tracks', 'bitwig_get_track', 'bitwig_list_devices', 'bitwig_get_device']
      .map(tool => ({ tool, success: true, verified: true })),
    instrumentTrack: {
      id: 'track-id',
      name: 'Existing Instrument',
      type: 'Instrument',
      arm: true,
      success: true,
      verified: true
    },
    polysynth: {
      id: 'track-id/device/0',
      index: 0,
      name: 'Polysynth',
      type: 'instrument',
      success: true,
      verified: true
    },
    nativeWrites: 0,
    modelRequests: 0,
    automaticRetries: 0
  };
  const expected = {
    project: report.scope.projectName,
    projectRootId: report.scope.projectRootId,
    buildId: report.scope.extensionBuildId,
    extensionInstanceId: report.scope.extensionInstanceId,
    backendBuildId: report.scope.backendBuildId,
    hostPid: report.scope.pid,
    port: report.scope.port
  };
  assert.deepEqual(assertNativeReadSourceForMidiContinuation(report, expected), {
    trackId: 'track-id',
    trackName: 'Existing Instrument',
    deviceId: 'track-id/device/0'
  });
  assert.deepEqual(MIDI_CONTINUATION_WRITE_TOOLS, [
    'bitwig_create_scene', 'bitwig_create_note_clip', 'bitwig_set_notes', 'bitwig_edit_notes'
  ]);
  assert.equal(MIDI_CONTINUATION_REQUIRED_ROUTED_CALLS, 27);
  assert.equal(MIDI_CONTINUATION_REQUIRED_READ_TOOLS.includes('bitwig_create_track'), false);

  for (const [changed, scope] of [
    ['project', { ...expected, project: 'MCP TEST Other' }],
    ['port', { ...expected, port: 63949 }],
    ['build', { ...expected, buildId: 'c'.repeat(64) }],
    ['backend build', { ...expected, backendBuildId: 'd'.repeat(64) }]
  ]) {
    assert.throws(() => assertNativeReadSourceForMidiContinuation(report, scope), /SOURCE_/,
      'scope mismatch: ' + changed);
  }
  assert.throws(() => assertNativeReadSourceForMidiContinuation({ ...report, nativeWrites: 1 }, expected),
    /SOURCE_READ_CONTAINS_WRITES/);
});

test('cue-marker baseline requires complete same-project indexed windows and permits fresh contexts', () => {
  const rows = [{ name: 'Verse', positionBeats: 16 }, { name: 'Intro', positionBeats: 0 }];
  const baseline = stableCueMarkerBaseline(markerWindow(rows, 'context-1'), markerWindow(rows, 'context-2'), projectRootId);
  assert.deepEqual(baseline.rows, [
    { name: 'Intro', positionBeats: 0 },
    { name: 'Verse', positionBeats: 16 }
  ]);
  assert.equal(baseline.totalCount, 2);
  assert.equal(baseline.capacity, 4);
  assert.equal(baseline.context, 'context-2');

  const incomplete = markerWindow(rows, 'context-3');
  incomplete.actual.complete = false;
  assert.throws(() => stableCueMarkerBaseline(markerWindow(rows, 'context-1'), incomplete, projectRootId), /MUSIC_MARKER_WINDOW_NOT_COMPLETE/);
  assert.throws(() => stableCueMarkerBaseline(markerWindow(rows, 'context-1'), markerWindow(rows, 'context-2'), 'other-root'), /MUSIC_MARKER_PROJECT_MISMATCH/);
  assert.throws(() => stableCueMarkerBaseline(markerWindow(rows, 'context-1'), markerWindow([{ name: 'Drop', positionBeats: 32 }], 'context-2'), projectRootId), /MUSIC_MARKER_BASELINE_CHANGED/);
});

test('cue-marker target uses equal stopped transport getters from the intended project', () => {
  const target = cueMarkerTargetFromTransportState(transportState(), {
    project: 'MCP TEST OpenCode Full191 A1 20261023', projectRootId
  });
  assert.deepEqual(target, { position: 16, context: 'fresh-transport-context' });
  assert.throws(() => cueMarkerTargetFromTransportState(transportState({ 'transport.getPosition': 16.001 }), {
    project: 'MCP TEST OpenCode Full191 A1 20261023', projectRootId
  }), /MUSIC_TRANSPORT_POSITION_DIVERGENCE/);
  assert.throws(() => cueMarkerTargetFromTransportState(transportState({ 'transport.isArrangerAutomationWriteEnabled': true }), {
    project: 'MCP TEST OpenCode Full191 A1 20261023', projectRootId
  }), /MUSIC_TRANSPORT_WRITE_ACTIVE/);
  assert.throws(() => cueMarkerTargetFromTransportState(transportState(), {
    project: 'OTHER PROJECT', projectRootId
  }), /MUSIC_TRANSPORT_PROJECT_MISMATCH/);
});

test('cue-marker creation plan refuses occupied positions and preserves the complete baseline', () => {
  const rows = [{ name: 'Intro', positionBeats: 0 }, { name: 'Verse', positionBeats: 16 }];
  assert.equal(assertCueMarkerPositionAvailable(rows, 32), 32);
  assert.throws(() => assertCueMarkerPositionAvailable(rows, 16), /MUSIC_MARKER_POSITION_ALREADY_OCCUPIED/);
  assert.deepEqual(cueMarkerRowsAfterCreate(rows, { name: 'Drop', positionBeats: 32 }), [
    { name: 'Intro', positionBeats: 0 },
    { name: 'Verse', positionBeats: 16 },
    { name: 'Drop', positionBeats: 32 }
  ]);
});

test('music runner manifest requires its exact write scope, conditional reads and a complete call budget', () => {
  const options = {
    project: 'MCP TEST OpenCode Full191 A1 20261023',
    hostPid: 65001,
    port: 61234,
    writeTools: workflowWriteTools,
    requiredReadTools: markerReadTools,
    minimumCalls: 24
  };
  assert.equal(assertDeterministicMusicWorkflowManifest(workflowManifest(), options), true);
  for (const read of markerReadTools) {
    const manifest = workflowManifest();
    manifest.approval.approvedTools.read = markerReadTools.filter(name => name !== read);
    assert.throws(() => assertDeterministicMusicWorkflowManifest(manifest, options), /MANIFEST_REQUIRED_READ_SCOPE_MISSING/);
  }
  const lowBudget = workflowManifest();
  lowBudget.approval.maxRoutedCalls = 23;
  assert.throws(() => assertDeterministicMusicWorkflowManifest(lowBudget, options), /MANIFEST_ROUTED_CALL_BUDGET_TOO_SMALL/);
  const changedWrites = workflowManifest();
  changedWrites.approval.approvedTools.write.pop();
  assert.throws(() => assertDeterministicMusicWorkflowManifest(changedWrites, options), /MANIFEST_WRITE_SCOPE_MISMATCH/);
});

test('music workflow refuses held or explicitly excluded Bitwig hosts before session startup', () => {
  assert.deepEqual(assertFreshDeterministicMusicHost(workflowManifest().host), {
    pid: 65001, port: 61234, processStartedAt: '2026-10-24T14:00:00.000Z'
  });
  assert.throws(() => assertFreshDeterministicMusicHost({
    pid: 48512, port: 60783, processStartedAt: '2026-10-23T19:40:20.2066292Z'
  }), /MANIFEST_HELD_HOST_FORBIDDEN/);
  assert.throws(() => assertFreshDeterministicMusicHost({
    pid: 81416, port: 52390, processStartedAt: '2026-10-24T14:00:00.000Z'
  }), /MANIFEST_EXCLUDED_HOST_PID/);
  assert.throws(() => assertFreshDeterministicMusicHost({
    pid: 65001, port: 8877, processStartedAt: '2026-10-24T14:00:00.000Z'
  }), /MANIFEST_EXCLUDED_HOST_PORT/);
});

test('deterministic runner requires certain execution for a note target-state router proof', () => {
  assert.equal(assertDeterministicMusicWriteReceipt({ success: true, verified: true, executed: true }, 'bitwig_create_track'),
    'BACKEND_WRITE_RECEIPT_CONFIRMED');
  const proof = {
    targetStateVerified: true,
    state: 'TARGET_STATE_VERIFIED',
    evidence: 'INDEPENDENT_BITWIG_NOTE_WINDOW_READBACK_AFTER_DISPATCH',
    executionUnknown: false,
    noAutomaticRetry: true,
    verificationCode: 'NOTE_TARGET_STATE_TRANSITION_MATCHED'
  };
  assert.equal(assertDeterministicMusicWriteReceipt({ success: false, verified: false, executed: true, routerVerification: proof }, 'bitwig_set_notes'),
    'ROUTER_TARGET_STATE_VERIFIED_EXECUTION_CONFIRMED');
  assert.throws(() => assertDeterministicMusicWriteReceipt({
    success: false, verified: false, executed: null,
    routerVerification: { ...proof, executionUnknown: true }
  }, 'bitwig_set_notes'), /ROUTER_NOTE_EXECUTION_NOT_CONFIRMED/);
  assert.throws(() => assertDeterministicMusicWriteReceipt({
    success: false, verified: false, routerVerification: proof
  }, 'bitwig_set_notes'), /ROUTER_NOTE_EXECUTION_NOT_CONFIRMED/);
  assert.throws(() => assertDeterministicMusicWriteReceipt({
    success: false, verified: false, executed: true, routerVerification: proof
  }, 'bitwig_create_cue_marker'), /ROUTER_NOTE_PROOF_TOOL_INVALID/);
});

test('deterministic runner grants NATIVE_PASS only after every exact write has independent readback', () => {
  const writes = ['bitwig_create_track', 'bitwig_set_notes'];
  const coverage = {
    attempted: [...writes],
    executed: [...writes],
    independentlyVerified: [...writes],
    unknown: [],
    notExecuted: [],
    pendingVerification: null
  };
  assert.equal(assertNativeMusicWorkflowCoverage(writes, coverage), true);
  assert.throws(() => assertNativeMusicWorkflowCoverage(writes, {
    ...coverage,
    independentlyVerified: ['bitwig_create_track']
  }), /NATIVE_WRITE_READBACK_COVERAGE_INCOMPLETE/);
  assert.throws(() => assertNativeMusicWorkflowCoverage(writes, {
    ...coverage,
    unknown: ['bitwig_set_notes']
  }), /NATIVE_WRITE_EXECUTION_OR_READBACK_UNKNOWN/);
  assert.throws(() => assertNativeMusicWorkflowCoverage(writes, {
    ...coverage,
    attempted: ['bitwig_create_track']
  }), /NATIVE_WRITE_ATTEMPT_SCOPE_MISMATCH/);
});
