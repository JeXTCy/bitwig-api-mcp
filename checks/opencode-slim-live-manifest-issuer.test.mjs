import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  buildOpenCodeSlimLiveSessionManifestFromEvidence,
  issueOpenCodeSlimLiveSessionManifest
} from '../src/opencode-slim-live-manifest-issuer.mjs';

const NOW = Date.parse('2026-10-22T18:00:00.000Z');
const BACKEND_BUILD_ID = 'a'.repeat(64);
const EXTENSION_BUILD_ID = 'b'.repeat(64);
const EXTENSION_ID = '2ac2a1e1-3185-42cd-8f71-bf337a14e2b4';
const INSTANCE_ID = '2db80e30-f2f6-412a-995d-247c4f99e38d';
const DECISION_ID = '8a5c8617-4f52-4c6e-9f8a-d0b0f1222e4f';
const A0_READS = Object.freeze([
  'bitwig_list_tracks', 'bitwig_get_track', 'bitwig_list_devices', 'bitwig_get_device',
  'bitwig_list_scenes', 'bitwig_list_clips', 'bitwig_transport', 'bitwig_cue_markers',
  'bitwig_nudge_transport'
]);

function makeEvidence({ approvedAt = NOW - 1000, capturedAt = NOW - 500, pid = 60999, projectName = 'MCP TEST OpenCode Manifest Fixture' } = {}) {
  const processStartedAt = new Date(NOW - 60 * 60 * 1000).toISOString();
  const projectRootId = 'root-fixture-9';
  return {
    decision: {
      schemaVersion: 1,
      status: 'A1_USER_AUTHORIZED',
      decisionId: DECISION_ID,
      approvalRecordedAt: new Date(approvedAt).toISOString(),
      source: 'Direct user reply in this conversation: A1: Writes freigeben',
      projectIntent: 'One new Bitwig instance with one isolated, unsaved TEST project',
      host: { bridgePort: 8877, excludedPid: 40260 },
      scope: {
        extensionName: 'Bitwig API MCP OpenCode Test',
        extensionId: EXTENSION_ID,
        extensionBuildId: EXTENSION_BUILD_ID,
        backendBuildId: BACKEND_BUILD_ID,
        projectNamePrefix: 'MCP TEST OpenCode ',
        expectedExactProjectName: 'MCP TEST OpenCode Manifest Fixture'
      },
      approvedTools: {
        read: [
          'bitwig_list_tracks', 'bitwig_get_track', 'bitwig_find_device_files', 'bitwig_list_devices',
          'bitwig_get_device', 'bitwig_get_notes', 'bitwig_get_arranger_state', 'bitwig_cue_markers',
          'bitwig_list_clips', 'bitwig_list_scenes', 'bitwig_api_read', 'bitwig_transport', 'bitwig_nudge_transport'
        ],
        conditionalRead: {
          bitwig_cue_markers: 'Only request.action=window',
          bitwig_list_scenes: 'Only complete inventory with offset=0 and limit=1024',
          bitwig_api_read: 'Only path=launcherSelection.getLoopLength and mode=normalized',
          bitwig_transport: 'Only action=get',
          bitwig_nudge_transport: 'Only request.action=state',
          bitwig_list_clips: 'Only track.id plus one slot (limit=1)'
        },
        write: [
          'bitwig_create_track', 'bitwig_insert_device', 'bitwig_create_scene', 'bitwig_create_note_clip',
          'bitwig_set_notes', 'bitwig_edit_notes', 'bitwig_create_cue_marker'
        ]
      },
      explicitlyNotApproved: [
        'Any Arranger write or clip placement', 'Project save, save-as, or reopen writes',
        'Any other Bitwig write tool', 'Any contact with PID 40260 or its port 8876',
        'Any retry after timeout, UNKNOWN, lost receipt, or scope change',
        'Reuse or reset of historical sessions, journals, or held scopes'
      ],
      executionStatus: {
        freshProjectScopeVerified: false, authorizedManifestCreated: false, nativeCalls: 0,
        authorizedHostPid: pid,
        authorizedHostProcessStartedAt: processStartedAt,
        authorizedExtensionInstanceId: INSTANCE_ID,
        authorizedProjectRootId: projectRootId,
        authorizedRootRevision: 11,
        authorizedProjectNameRevision: 12
      }
    },
    g0: {
      status: 'G0_SCOPE_VERIFIED_READ_ONLY',
      capturedAt: new Date(capturedAt).toISOString(),
      host: {
        port: 8877, pid, serverPid: pid, processName: 'BitwigStudioApp', listening: true,
        processStartedAt
      },
      extension: {
        extensionName: 'Bitwig API MCP OpenCode Test', extensionId: EXTENSION_ID,
        extensionInstanceId: INSTANCE_ID, bridgePort: 8877, buildId: EXTENSION_BUILD_ID,
        installedArchiveSha256: 'c'.repeat(64), backendBuildId: BACKEND_BUILD_ID
      },
      scope: {
        projectName, projectRootId, rootRevision: 11, projectNameRevision: 12,
        connectionGeneration: 3, scopeGeneration: 4
      },
      reads: [
        'project.getRootTrackGroup.channelId', 'application.projectName', 'project.getRootTrackGroup.channelId'
      ],
      frameGate: { framesObserved: 2, exactTargetFramesObserved: 1, exactTargetObserved: true, lastMismatchedProjectNameSha256: null },
      scopeReadRequestsAttempted: 3,
      scopeReadResponsesReturned: 3,
      authorizedManifestCreated: false,
      routedCalls: 0,
      nativeWrites: 0
    }
  };
}

function makeReadOnlyEvidence() {
  const evidence = makeEvidence();
  evidence.decision.status = 'A0_READ_ONLY_USER_AUTHORIZED';
  evidence.decision.source = 'Direct user request in the active goal: fresh native G0 and read-only router reads';
  evidence.decision.approvedTools.read = [...A0_READS];
  evidence.decision.approvedTools.conditionalRead = {
    bitwig_list_scenes: 'Only complete inventory with offset=0 and limit=1024',
    bitwig_list_clips: 'Only track.id plus one slot (limit=1)',
    bitwig_transport: 'Only action=get',
    bitwig_cue_markers: 'Only request.action=window',
    bitwig_nudge_transport: 'Only request.action=state'
  };
  evidence.decision.approvedTools.write = [];
  evidence.decision.explicitlyNotApproved = [
    'All Bitwig writes', 'Save', 'Reopen', 'Arranger placement',
    'Any retry after timeout or UNKNOWN'
  ];
  evidence.decision.executionStatus.authorizationFreshnessExpiresAt =
    new Date(NOW + 5 * 60 * 1000).toISOString();
  return evidence;
}

test('fresh direct A1 plus fresh read-only G0 produces a scoped manifest', () => {
  const evidence = makeEvidence();
  const manifest = buildOpenCodeSlimLiveSessionManifestFromEvidence({
    ...evidence,
    now: NOW,
    expectedBackendBuildId: BACKEND_BUILD_ID,
    createSessionId: () => 'bd1d326b-204d-42ce-bdd0-d692b475a922'
  });
  assert.equal(manifest.status, 'AUTHORIZED');
  assert.equal(manifest.host.pid, 60999);
  assert.equal(manifest.scope.project, 'MCP TEST OpenCode Manifest Fixture');
  assert.equal(manifest.scope.projectRootId, 'root-fixture-9');
  assert.equal(manifest.scope.rootRevision, 11);
  assert.equal(manifest.scope.projectNameRevision, 12);
  assert.equal(manifest.scope.extensionInstanceId, INSTANCE_ID);
  assert.equal(manifest.approval.approvedTools.write.length, 7);
  assert.equal(manifest.approval.approvedTools.read.includes('bitwig_cue_markers'), true);
  assert.equal(manifest.approval.approvedTools.read.includes('bitwig_transport'), true);
  assert.equal(Date.parse(manifest.expiresAt) <= NOW + 20 * 60 * 1000, true);
});

test('A0 issues a short-lived native router manifest with no write tools', () => {
  const evidence = makeReadOnlyEvidence();
  const manifest = buildOpenCodeSlimLiveSessionManifestFromEvidence({
    ...evidence,
    now: NOW,
    expectedBackendBuildId: BACKEND_BUILD_ID,
    ttlMs: 5 * 60 * 1000,
    maxRoutedCalls: 24,
    createSessionId: () => 'bd1d326b-204d-42ce-bdd0-d692b475a924'
  });
  assert.deepEqual(manifest.approval.approvedTools.read, A0_READS);
  assert.deepEqual(manifest.approval.approvedTools.write, []);
  assert.deepEqual(manifest.approval.approvedTools.read.filter(name =>
    name === 'bitwig_cue_markers' || name === 'bitwig_nudge_transport'),
  ['bitwig_cue_markers', 'bitwig_nudge_transport']);
  assert.equal(Date.parse(manifest.expiresAt), NOW + 5 * 60 * 1000);
  assert.equal(manifest.approval.maxRoutedCalls, 24);

  const writeAttemptGrant = makeReadOnlyEvidence();
  writeAttemptGrant.decision.approvedTools.write = ['bitwig_create_track'];
  assert.throws(() => buildOpenCodeSlimLiveSessionManifestFromEvidence({
    ...writeAttemptGrant, now: NOW, expectedBackendBuildId: BACKEND_BUILD_ID
  }), /LIVE_SESSION_A0_WRITE_SCOPE_NOT_EMPTY/);

  const unsafeReadGrant = makeReadOnlyEvidence();
  unsafeReadGrant.decision.approvedTools.read.push('bitwig_create_track');
  assert.throws(() => buildOpenCodeSlimLiveSessionManifestFromEvidence({
    ...unsafeReadGrant, now: NOW, expectedBackendBuildId: BACKEND_BUILD_ID
  }), /LIVE_SESSION_A0_READ_SCOPE_MISMATCH/);
});

test('manifest expiry is capped by the explicit A1 freshness deadline', () => {
  const evidence = makeEvidence();
  const approvedUntil = NOW + 9 * 60 * 1000;
  evidence.decision.executionStatus.authorizationFreshnessExpiresAt = new Date(approvedUntil).toISOString();
  const manifest = buildOpenCodeSlimLiveSessionManifestFromEvidence({
    ...evidence,
    now: NOW,
    expectedBackendBuildId: BACKEND_BUILD_ID,
    createSessionId: () => 'bd1d326b-204d-42ce-bdd0-d692b475a923'
  });
  assert.equal(Date.parse(manifest.expiresAt), approvedUntil);

  const expired = makeEvidence();
  expired.decision.executionStatus.authorizationFreshnessExpiresAt = new Date(NOW - 1).toISOString();
  assert.throws(() => buildOpenCodeSlimLiveSessionManifestFromEvidence({
    ...expired, now: NOW, expectedBackendBuildId: BACKEND_BUILD_ID
  }), /LIVE_SESSION_APPROVAL_EXPIRED/);
});

test('conditional read authorization rejects broadened API paths and transport actions', () => {
  const evidence = makeEvidence();
  evidence.decision.approvedTools.conditionalRead.bitwig_transport = 'Any transport action';
  assert.throws(() => buildOpenCodeSlimLiveSessionManifestFromEvidence({
    ...evidence, now: NOW, expectedBackendBuildId: BACKEND_BUILD_ID
  }), /LIVE_SESSION_A1_CONDITIONAL_READ_INVALID/);
  const broadClipRead = makeEvidence();
  broadClipRead.decision.approvedTools.conditionalRead.bitwig_list_clips = 'Any track and page size';
  assert.throws(() => buildOpenCodeSlimLiveSessionManifestFromEvidence({
    ...broadClipRead, now: NOW, expectedBackendBuildId: BACKEND_BUILD_ID
  }), /LIVE_SESSION_A1_CONDITIONAL_READ_INVALID/);
});

test('conditional read authorization rejects a condition for a tool absent from the read grant', () => {
  const evidence = makeEvidence();
  evidence.decision.approvedTools.read = evidence.decision.approvedTools.read
    .filter(name => name !== 'bitwig_list_scenes');
  evidence.decision.approvedTools.conditionalRead = Object.fromEntries(
    Object.entries(evidence.decision.approvedTools.conditionalRead)
      .filter(([name]) => name !== 'bitwig_list_scenes')
  );
  evidence.decision.approvedTools.conditionalRead.bitwig_list_scenes =
    'Only complete inventory with offset=0 and limit=1024';
  assert.throws(() => buildOpenCodeSlimLiveSessionManifestFromEvidence({
    ...evidence, now: NOW, expectedBackendBuildId: BACKEND_BUILD_ID
  }), /LIVE_SESSION_A1_CONDITIONAL_READ_SCOPE_MISMATCH/);
});

test('expired A1 evidence is rejected before manifest storage is created', async t => {
  const evidence = makeEvidence({ approvedAt: NOW - 31 * 60 * 1000 });
  const parent = await mkdtemp(join(tmpdir(), 'opencode-manifest-issuer-'));
  t.after(() => rm(parent, { recursive: true, force: true }));
  const missingDirectory = join(parent, 'sessions');
  await assert.rejects(issueOpenCodeSlimLiveSessionManifest({
    ...evidence, manifestDirectory: missingDirectory, now: NOW, expectedBackendBuildId: BACKEND_BUILD_ID
  }), { message: 'LIVE_SESSION_APPROVAL_STALE' });
  await assert.rejects(stat(missingDirectory), { code: 'ENOENT' });
});

test('G0 failures, stale scopes, held hosts and mismatched projects fail closed', () => {
  const cases = [
    { name: 'failed G0', mutate: e => { e.g0.status = 'G0_EXPECTED_TEST_PROJECT_NOT_OBSERVED'; }, code: 'LIVE_SESSION_G0_NOT_VERIFIED' },
    { name: 'stale G0', mutate: e => { e.g0.capturedAt = new Date(NOW - 6 * 60 * 1000).toISOString(); }, code: 'LIVE_SESSION_G0_STALE' },
    { name: 'historically held host', mutate: e => { e.g0.host.pid = 5624; e.g0.host.serverPid = 5624; }, code: 'LIVE_SESSION_PROCESS_LEASE_MISMATCH' },
    { name: 'currently quarantined host', mutate: e => { e.g0.host.pid = 81416; e.g0.host.serverPid = 81416; }, code: 'LIVE_SESSION_PROCESS_LEASE_MISMATCH' },
    { name: 'wrong project', mutate: e => { e.g0.scope.projectName = 'MCP TEST Four Notes Post 20261021'; }, code: 'LIVE_SESSION_PROJECT_NOT_EXPECTED_TEST' },
    { name: 'wrong backend build', mutate: e => { e.g0.extension.backendBuildId = 'd'.repeat(64); }, code: 'LIVE_SESSION_BACKEND_BUILD_MISMATCH' },
    { name: 'non-read-only G0', mutate: e => { e.g0.nativeWrites = 1; }, code: 'LIVE_SESSION_G0_NOT_READ_ONLY' }
  ];
  for (const item of cases) {
    const evidence = makeEvidence();
    item.mutate(evidence);
    assert.throws(() => buildOpenCodeSlimLiveSessionManifestFromEvidence({
      ...evidence, now: NOW, expectedBackendBuildId: BACKEND_BUILD_ID
    }), error => error.message.includes(item.code), item.name);
  }
  const mismatchCases = [
    ['unauthorized PID', e => { e.g0.host.pid = 60888; e.g0.host.serverPid = 60888; }, 'LIVE_SESSION_A1_HOST_PID_MISMATCH'],
    ['process start time', e => { e.g0.host.processStartedAt = new Date(NOW - 30_000).toISOString(); }, 'LIVE_SESSION_A1_HOST_START_MISMATCH'],
    ['extension instance', e => { e.g0.extension.extensionInstanceId = '5d7f92c4-35ed-4c75-9e81-132694452a44'; }, 'LIVE_SESSION_A1_EXTENSION_INSTANCE_MISMATCH'],
    ['project root', e => { e.g0.scope.projectRootId = 'another-root'; }, 'LIVE_SESSION_A1_PROJECT_ROOT_MISMATCH'],
    ['root revision', e => { e.g0.scope.rootRevision++; }, 'LIVE_SESSION_A1_ROOT_REVISION_MISMATCH'],
    ['project name revision', e => { e.g0.scope.projectNameRevision++; }, 'LIVE_SESSION_A1_NAME_REVISION_MISMATCH']
  ];
  for (const [name, mutate, code] of mismatchCases) {
    const evidence = makeEvidence();
    mutate(evidence);
    assert.throws(() => buildOpenCodeSlimLiveSessionManifestFromEvidence({
      ...evidence, now: NOW, expectedBackendBuildId: BACKEND_BUILD_ID
    }), error => error.message.includes(code), name);
  }
});

test('manifest write is exclusive and never pre-creates the live session directory', async t => {
  const evidence = makeEvidence();
  const manifestDirectory = await mkdtemp(join(tmpdir(), 'opencode-manifest-issuer-'));
  t.after(() => rm(manifestDirectory, { recursive: true, force: true }));
  const sessionId = 'bd1d326b-204d-42ce-bdd0-d692b475a922';
  const result = await issueOpenCodeSlimLiveSessionManifest({
    ...evidence, manifestDirectory, now: NOW, expectedBackendBuildId: BACKEND_BUILD_ID,
    createSessionId: () => sessionId
  });
  assert.equal(JSON.parse(await readFile(result.manifestPath, 'utf8')).sessionId, sessionId);
  assert.equal((await readdir(manifestDirectory)).includes(`${sessionId}.json`), true);
  await assert.rejects(stat(join(manifestDirectory, sessionId)), { code: 'ENOENT' });
  await assert.rejects(issueOpenCodeSlimLiveSessionManifest({
    ...evidence, manifestDirectory, now: NOW, expectedBackendBuildId: BACKEND_BUILD_ID,
    createSessionId: () => sessionId
  }), { code: 'EEXIST' });
});
