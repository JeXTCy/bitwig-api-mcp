import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  adaptLegacyOpenCodeSlimA1Decision,
  issueOpenCodeSlimLiveManifestFromLegacyA1,
  legacyOpenCodeSlimA1RemainingTtlMs
} from '../src/opencode-slim-live-a1-adapter.mjs';
import { adaptNarrowLegacyOpenCodeSlimA1Decision } from '../scripts/opencode-slim-narrow-a1.mjs';

const READS = [
  'bitwig_list_tracks', 'bitwig_get_track', 'bitwig_find_device_files', 'bitwig_list_devices',
  'bitwig_get_device', 'bitwig_get_notes', 'bitwig_get_arranger_state', 'bitwig_list_clips',
  'bitwig_list_scenes', 'bitwig_api_read', 'bitwig_transport', 'bitwig_nudge_transport', 'bitwig_cue_markers'
];
const READS_WITHOUT_MARKER_CONTEXT = READS.filter(name => name !== 'bitwig_nudge_transport');
const WRITES = [
  'bitwig_create_track', 'bitwig_insert_device', 'bitwig_create_scene', 'bitwig_create_note_clip',
  'bitwig_set_notes', 'bitwig_edit_notes', 'bitwig_create_cue_marker'
];
const NOW = Date.parse('2026-10-23T12:14:38Z');
const BACKEND_BUILD_ID = 'cc53b711f479ddc441e797059aab7adfa6c03869f18a71a1aafa6735be3f5824';
const FIXTURE_HOST_START = new Date(NOW - 60_000).toISOString();
const FIXTURE_INSTANCE_ID = '6c601953-ea16-4a73-9abe-c067496c31ba';
const FIXTURE_ROOT_ID = 'root-fixture-99001';

function makeLegacyDecision() {
  return {
    schemaVersion: 1,
    status: 'A1_USER_AUTHORIZED',
    approvalRecordedAt: '2026-10-23T12:13:38Z',
    host: { bridgeAddress: '127.0.0.1', bridgePort: 52390, excludedPid: 81416, excludedPort: 8877 },
    scope: {
      extensionName: 'Bitwig API MCP OpenCode Full191 TEST 20261023T043803877Z',
      extensionId: '9d697558-f990-473b-809a-e74f92051e1b',
      extensionBuildId: 'a43e687943ec815b8b774404d1c2ca451065470e63865c14848b0477c42af485',
      backendBuildId: 'cc53b711f479ddc441e797059aab7adfa6c03869f18a71a1aafa6735be3f5824',
      projectNamePrefix: 'MCP TEST OpenCode Full191 A1 ',
      expectedExactProjectName: 'MCP TEST OpenCode Full191 A1 20261023'
    },
    approvedTools: {
      read: [...READS],
      conditionalRead: {
        bitwig_api_read: 'Only path=launcherSelection.getLoopLength and mode=normalized',
        bitwig_list_clips: 'Only track.id plus one slot (limit=1)',
  bitwig_list_scenes: 'Only complete inventory with offset=0 and limit=1024',
        bitwig_transport: 'Only action=get',
        bitwig_nudge_transport: 'Only request.action=state',
        bitwig_cue_markers: 'Only request.action=window'
      },
      write: [...WRITES]
    },
    executionStatus: {
      authorizationFreshnessExpiresAt: '2026-10-23T12:33:38Z',
      manualUiInstallationApproved: true,
      candidateArchiveHashVerified: true,
      candidateArchiveSha256: '6d8ae4807e5eeb50740b476d244abbc01efede24281f86517e8bead78d32c9b8',
      authorizedHostPid: 99001,
      authorizedHostProcessStartedAt: FIXTURE_HOST_START,
      authorizedExtensionInstanceId: FIXTURE_INSTANCE_ID,
      authorizedProjectRootId: FIXTURE_ROOT_ID,
      authorizedRootRevision: 11,
      authorizedProjectNameRevision: 12,
      prohibitedOperations: ['Arranger write', 'Save', 'Reopen']
    },
    userReply: 'Ja, 20 Minuten freigeben'
  };
}

function makeG0(decision) {
  const pid = 99001;
  return {
    status: 'G0_SCOPE_VERIFIED_READ_ONLY',
    capturedAt: new Date(NOW - 1000).toISOString(),
    host: {
      port: decision.host.bridgePort, pid, serverPid: pid, processName: 'BitwigStudioApp',
      listening: true, processStartedAt: FIXTURE_HOST_START
    },
    extension: {
      extensionName: decision.scope.extensionName,
      extensionId: decision.scope.extensionId,
      extensionInstanceId: FIXTURE_INSTANCE_ID,
      bridgePort: decision.host.bridgePort,
      buildId: decision.scope.extensionBuildId,
      installedArchiveSha256: decision.executionStatus.candidateArchiveSha256,
      backendBuildId: decision.scope.backendBuildId
    },
    scope: {
      projectName: decision.scope.expectedExactProjectName,
      projectRootId: FIXTURE_ROOT_ID,
      rootRevision: 11,
      projectNameRevision: 12,
      connectionGeneration: 3,
      scopeGeneration: 4
    },
    reads: [
      'project.getRootTrackGroup.channelId',
      'application.projectName',
      'project.getRootTrackGroup.channelId'
    ],
    frameGate: { framesObserved: 2, exactTargetFramesObserved: 1, exactTargetObserved: true },
    scopeReadRequestsAttempted: 3,
    scopeReadResponsesReturned: 3,
    authorizedManifestCreated: false,
    routedCalls: 0,
    nativeWrites: 0
  };
}

test('legacy direct A1 maps to issuer evidence without widening the bounded write allowlist', () => {
  const decision = makeLegacyDecision();
  const mapped = adaptLegacyOpenCodeSlimA1Decision(decision, { sourceSha256: 'f'.repeat(64) });
  assert.equal(mapped.status, decision.status);
  assert.equal(mapped.approvalRecordedAt, decision.approvalRecordedAt);
  assert.equal(mapped.host.bridgePort, decision.host.bridgePort);
  assert.equal(mapped.host.excludedPid, decision.host.excludedPid);
  assert.deepEqual(mapped.scope, decision.scope);
  assert.deepEqual(mapped.approvedTools.read, READS);
  assert.deepEqual(mapped.approvedTools.write, WRITES);
  assert.deepEqual(mapped.explicitlyNotApproved, ['Arranger write', 'Save', 'Reopen']);
  assert.match(mapped.decisionId, /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
  assert.deepEqual(decision.approvedTools.write, WRITES);
});

test('legacy A1 accepts the previously approved read scope without adding marker context', () => {
  const decision = makeLegacyDecision();
  decision.approvedTools.read = [...READS_WITHOUT_MARKER_CONTEXT];
  delete decision.approvedTools.conditionalRead.bitwig_nudge_transport;

  const mapped = adaptLegacyOpenCodeSlimA1Decision(decision, { sourceSha256: 'a'.repeat(64) });
  assert.deepEqual(mapped.approvedTools.read, READS_WITHOUT_MARKER_CONTEXT);
  assert.equal(mapped.approvedTools.read.includes('bitwig_nudge_transport'), false);
  assert.equal(Object.hasOwn(mapped.approvedTools.conditionalRead, 'bitwig_nudge_transport'), false);
  assert.deepEqual(mapped.approvedTools.write, WRITES);
});

test('legacy A1 without scene-read scope remains valid but cannot authorize the scene inventory', () => {
  const decision = makeLegacyDecision();
  decision.approvedTools.read = decision.approvedTools.read.filter(name => name !== 'bitwig_list_scenes');
  delete decision.approvedTools.conditionalRead.bitwig_list_scenes;
  const mapped = adaptLegacyOpenCodeSlimA1Decision(decision, { sourceSha256: 'c'.repeat(64) });
  assert.equal(mapped.approvedTools.read.includes('bitwig_list_scenes'), false);
  assert.equal(Object.hasOwn(mapped.approvedTools.conditionalRead, 'bitwig_list_scenes'), false);
});

test('legacy A1 accepts an exact minimal read subset and only its required conditions', () => {
  const decision = makeLegacyDecision();
  const reads = [
    'bitwig_get_track', 'bitwig_list_devices', 'bitwig_get_device', 'bitwig_get_notes',
    'bitwig_list_clips', 'bitwig_list_scenes', 'bitwig_api_read', 'bitwig_transport'
  ];
  const conditionalRead = Object.fromEntries(Object.entries(decision.approvedTools.conditionalRead)
    .filter(([name]) => reads.includes(name)));
  decision.approvedTools.read = reads;
  decision.approvedTools.conditionalRead = conditionalRead;
  const mapped = adaptLegacyOpenCodeSlimA1Decision(decision, { sourceSha256: '9'.repeat(64) });
  assert.deepEqual(mapped.approvedTools.read, reads);
  assert.deepEqual(mapped.approvedTools.conditionalRead, conditionalRead);

  decision.approvedTools.conditionalRead = { ...conditionalRead, bitwig_cue_markers: 'Only request.action=window' };
  assert.throws(() => adaptLegacyOpenCodeSlimA1Decision(decision, { sourceSha256: '8'.repeat(64) }),
    /LIVE_SESSION_LEGACY_A1_CONDITIONAL_READ_SCOPE_MISMATCH/);
});

test('manifest CLI adapter preserves a direct A1 write subset and its denials', () => {
  const decision = makeLegacyDecision();
  const approvedWrites = ['bitwig_create_note_clip', 'bitwig_set_notes', 'bitwig_edit_notes'];
  decision.approvedTools.write = [...approvedWrites];
  decision.executionStatus.prohibitedOperations = [
    'bitwig_create_track', 'bitwig_insert_device', 'bitwig_create_cue_marker',
    'Arranger write', 'Save', 'Reopen', 'automatic retry after timeout or UNKNOWN',
    'modify existing seed track', 'PID 81416', 'port 8877'
  ];

  const mapped = adaptNarrowLegacyOpenCodeSlimA1Decision(decision, {
    sourceSha256: 'b'.repeat(64),
    now: NOW
  });
  assert.deepEqual(mapped.decision.approvedTools.write, approvedWrites);
  assert.deepEqual(mapped.decision.explicitlyNotApproved, decision.executionStatus.prohibitedOperations);
  assert.equal(mapped.decision.explicitlyNotApproved.includes('Arranger write'), true);
  assert.equal(mapped.ttlMs, 19 * 60 * 1000);
  assert.throws(() => adaptNarrowLegacyOpenCodeSlimA1Decision({
    ...decision,
    approvedTools: { ...decision.approvedTools, write: [...approvedWrites, 'bitwig_save_project'] }
  }, { sourceSha256: 'c'.repeat(64), now: NOW }), /LIVE_SESSION_LEGACY_A1_WRITE_SCOPE_MISMATCH/);
});

test('manifest CLI adapter permits only the explicitly authorized scene plus remaining MIDI writes', () => {
  const decision = makeLegacyDecision();
  const approvedWrites = [
    'bitwig_create_scene', 'bitwig_create_note_clip', 'bitwig_set_notes', 'bitwig_edit_notes'
  ];
  decision.approvedTools.write = [...approvedWrites];
  decision.executionStatus.prohibitedOperations = [
    'bitwig_create_track', 'bitwig_insert_device', 'bitwig_create_cue_marker',
    'Arranger write', 'Save', 'Reopen', 'automatic retry after timeout or UNKNOWN',
    'modify existing seed track', 'PID 81416', 'port 8877'
  ];

  const mapped = adaptNarrowLegacyOpenCodeSlimA1Decision(decision, {
    sourceSha256: 'd'.repeat(64),
    now: NOW
  });
  assert.deepEqual(mapped.decision.approvedTools.write, approvedWrites);
  assert.deepEqual(mapped.decision.explicitlyNotApproved, decision.executionStatus.prohibitedOperations);
});

test('legacy A1 adapter rejects broadened writes and read conditions', () => {
  const broadenedWrite = makeLegacyDecision();
  broadenedWrite.approvedTools.write.push('bitwig_save_project');
  assert.throws(() => adaptLegacyOpenCodeSlimA1Decision(broadenedWrite), /LIVE_SESSION_LEGACY_A1_WRITE_SCOPE_MISMATCH/);

  const broadenedRead = makeLegacyDecision();
  broadenedRead.approvedTools.conditionalRead.bitwig_cue_markers = 'Any marker action';
  assert.throws(() => adaptLegacyOpenCodeSlimA1Decision(broadenedRead), /LIVE_SESSION_LEGACY_A1_CONDITIONAL_READ_SCOPE_MISMATCH/);

  const removedRestriction = makeLegacyDecision();
  removedRestriction.executionStatus.prohibitedOperations = ['Save'];
  assert.throws(() => adaptLegacyOpenCodeSlimA1Decision(removedRestriction), /LIVE_SESSION_LEGACY_A1_RESTRICTIONS_MISMATCH/);
});

test('legacy A1 expiry bounds the issued manifest lifetime', () => {
  const decision = makeLegacyDecision();
  assert.equal(legacyOpenCodeSlimA1RemainingTtlMs(decision, Date.parse('2026-10-23T12:14:38Z')), 19 * 60 * 1000);
  assert.equal(legacyOpenCodeSlimA1RemainingTtlMs(decision, Date.parse('2026-10-23T12:30:00Z')), 3 * 60 * 1000 + 38 * 1000);
  assert.throws(() => legacyOpenCodeSlimA1RemainingTtlMs(decision, Date.parse('2026-10-23T12:33:38Z')), /LIVE_SESSION_LEGACY_A1_EXPIRED/);
});

test('legacy A1 issuer writes an adapted manifest only into the supplied isolated directory', async t => {
  const legacyDecision = makeLegacyDecision();
  const manifestDirectory = await mkdtemp(join(tmpdir(), 'opencode-legacy-a1-issuer-'));
  t.after(() => rm(manifestDirectory, { recursive: true, force: true }));
  const sessionId = 'fb3a3387-f0e2-4af9-9c85-8771f1f01cb2';
  const result = await issueOpenCodeSlimLiveManifestFromLegacyA1({
    legacyDecision,
    sourceSha256: 'e'.repeat(64),
    g0: makeG0(legacyDecision),
    manifestDirectory,
    now: NOW,
    expectedBackendBuildId: BACKEND_BUILD_ID,
    createSessionId: () => sessionId
  });
  const manifest = JSON.parse(await readFile(result.manifestPath, 'utf8'));
  assert.equal(result.sessionId, sessionId);
  assert.equal(manifest.host.port, 52390);
  assert.equal(manifest.scope.project, 'MCP TEST OpenCode Full191 A1 20261023');
  assert.deepEqual(manifest.approval.approvedTools.write, WRITES);
  assert.equal(Date.parse(manifest.expiresAt), Date.parse(legacyDecision.executionStatus.authorizationFreshnessExpiresAt));
  assert.deepEqual(await readdir(manifestDirectory), [`${sessionId}.json`]);
});
