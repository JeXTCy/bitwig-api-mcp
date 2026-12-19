import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertOpenCodeSlimLiveAuthorizedBaseline,
  createOpenCodeSlimRouterBinding,
  processLeaseMatches,
  validateOpenCodeSlimLiveSessionManifest
} from '../src/opencode-slim-live-binding.mjs';
import { definitions } from '../src/opencode-full191-backend.mjs';
import { isOpenCodeSlimSafeReadRequest } from '../src/opencode-slim-read-policy.mjs';

const BACKEND_BUILD_ID = 'd9f5de360d505e33197757b148e24a3010768ba88e3beaf1f86bcda20381564f';
const EXTENSION_BUILD_ID = '8fe31198ff600d8c3cfc04b0a99f33436d31a09af1bc0b43cef97ed43de98ce1';
const NOW = Date.parse('2026-10-22T00:20:00.000Z');

function manifest(overrides = {}) {
  return {
    schemaVersion: 2,
    status: 'AUTHORIZED',
    sessionId: '19e86c37-fdc6-43b6-8f64-23c1ccde6e32',
    issuedAt: '2026-10-22T00:10:00.000Z',
    expiresAt: '2026-10-22T03:10:00.000Z',
    host: {
      port: 8877,
      pid: 43120,
      processStartedAt: '2026-10-22T00:08:00.000Z'
    },
    scope: {
      project: 'MCP TEST OpenCode Router 20261022',
      projectRootId: 'fresh-root-id',
      rootRevision: 11,
      projectNameRevision: 12,
      buildId: EXTENSION_BUILD_ID,
      backendBuildId: BACKEND_BUILD_ID,
      extensionInstanceId: 'c6277f92-d7c9-422b-b2e3-e532f436dc33'
    },
    approval: {
      decisionId: 'd2530e72-cc66-4db2-96f4-f41469b559fd',
      approvedAt: '2026-10-22T00:15:00.000Z',
      approvedTools: {
        read: ['bitwig_get_capabilities', 'bitwig_list_tracks'],
        write: ['bitwig_create_track']
      },
      maxRoutedCalls: 64
    },
    ...overrides
  };
}

test('fresh isolated session manifest binds distinct backend and extension builds', () => {
  const parsed = validateOpenCodeSlimLiveSessionManifest(manifest(), { now: NOW, expectedBackendBuildId: BACKEND_BUILD_ID });
  assert.equal(parsed.manifest.scope.projectRootId, 'fresh-root-id');
  assert.equal(parsed.manifest.approval.maxRoutedCalls, 64);
  assert.notEqual(parsed.manifest.scope.buildId, parsed.manifest.scope.backendBuildId);
});

test('initial live binding enforces the exact authorized project root and G0 revisions', () => {
  const expected = { projectRootId: 'fresh-root-id', rootRevision: 11, projectNameRevision: 12 };
  assertOpenCodeSlimLiveAuthorizedBaseline(expected, {
    projectRootId: 'fresh-root-id', rootRevision: 11, nameRevision: 12
  });
  for (const observed of [
    { projectRootId: 'other-root', rootRevision: 11, nameRevision: 12 },
    { projectRootId: 'fresh-root-id', rootRevision: 12, nameRevision: 12 },
    { projectRootId: 'fresh-root-id', rootRevision: 11, nameRevision: 13 }
  ]) {
    assert.throws(() => assertOpenCodeSlimLiveAuthorizedBaseline(expected, observed), /LIVE_SESSION_AUTHORIZED_/);
  }
});

test('a fresh user approval may predate the identity-bound manifest created after G0', () => {
  const value = manifest({
    issuedAt: '2026-10-22T00:16:00.000Z',
    expiresAt: '2026-10-22T03:16:00.000Z'
  });
  const parsed = validateOpenCodeSlimLiveSessionManifest(value, { now: NOW, expectedBackendBuildId: BACKEND_BUILD_ID });
  assert.ok(parsed.approvedAt < parsed.issuedAt);
  assert.equal(parsed.manifest.approval.decisionId, value.approval.decisionId);
});

test('session manifest rejects stale approval, non-test projects, backend mismatch and held hosts', () => {
  const cases = [
    [manifest({ schemaVersion: 1 }), /LIVE_SESSION_MANIFEST_VERSION_UNSUPPORTED/],
    [manifest({ status: 'PREPARED_NOT_AUTHORIZED' }), /LIVE_SESSION_NOT_AUTHORIZED/],
    [manifest({ issuedAt: '2026-10-21T23:00:00.000Z' }), /LIVE_SESSION_AUTHORIZATION_STALE/],
    [manifest({ expiresAt: '2026-10-22T00:19:00.000Z' }), /LIVE_SESSION_EXPIRY_INVALID/],
    [manifest({ host: { ...manifest().host, pid: 40260 } }), /LIVE_SESSION_HISTORIC_HOST_FORBIDDEN/],
    [manifest({ host: { ...manifest().host, pid: 47188 } }), /LIVE_SESSION_HISTORIC_HOST_FORBIDDEN/],
    [manifest({ host: { ...manifest().host, pid: 50056 } }), /LIVE_SESSION_HISTORIC_HOST_FORBIDDEN/],
    [manifest({ host: { ...manifest().host, pid: 5624 } }), /LIVE_SESSION_HISTORIC_HOST_FORBIDDEN/],
    [manifest({ host: { ...manifest().host, pid: 81416 } }), /LIVE_SESSION_HISTORIC_HOST_FORBIDDEN/],
    [manifest({ scope: { ...manifest().scope, project: 'New 1' } }), /LIVE_SESSION_PROJECT_NOT_ISOLATED_TEST/],
    [manifest({ scope: { ...manifest().scope, backendBuildId: '0'.repeat(64) } }), /LIVE_SESSION_BACKEND_BUILD_MISMATCH/]
  ];
  for (const [value, expected] of cases) {
    assert.throws(() => validateOpenCodeSlimLiveSessionManifest(value, { now: NOW, expectedBackendBuildId: BACKEND_BUILD_ID }), expected);
  }
});

test('session manifest rejects duplicate, overlapping and over-budget tool grants', () => {
  const duplicateRead = manifest();
  duplicateRead.approval.approvedTools.read.push('bitwig_list_tracks');
  assert.throws(() => validateOpenCodeSlimLiveSessionManifest(duplicateRead, { now: NOW }), /LIVE_SESSION_READ_TOOLS_INVALID/);

  const overlap = manifest();
  overlap.approval.approvedTools.read.push('bitwig_create_track');
  assert.throws(() => validateOpenCodeSlimLiveSessionManifest(overlap, { now: NOW }), /LIVE_SESSION_TOOL_PERMISSION_OVERLAP/);

  const tooManyWrites = manifest();
  tooManyWrites.approval.approvedTools.write = Array.from({ length: 9 }, (_, index) => 'bitwig_write_' + index);
  assert.throws(() => validateOpenCodeSlimLiveSessionManifest(tooManyWrites, { now: NOW }), /LIVE_SESSION_WRITE_TOOLS_INVALID/);
});

test('process lease binds a non-conflicting loopback listener to the exact PID and start time', () => {
  const expected = { port: 8877, pid: 43120, processStartedAt: '2026-10-22T00:08:00.000Z' };
  const observed = { ...expected, processName: 'BitwigStudioApp', serverPid: 43120, listening: true };
  assert.equal(processLeaseMatches(expected, observed), true);
  assert.equal(processLeaseMatches(expected, { ...observed, serverPid: 40260 }), false);
  const heldExpected = { ...expected, pid: 5624 };
  assert.equal(processLeaseMatches(heldExpected, { ...observed, pid: 5624, serverPid: 5624 }), false);
  const currentlyQuarantinedExpected = { ...expected, pid: 81416 };
  assert.equal(processLeaseMatches(currentlyQuarantinedExpected, { ...observed, pid: 81416, serverPid: 81416 }), false);
  assert.equal(processLeaseMatches(expected, { ...observed, listening: false }), false);
  assert.equal(processLeaseMatches(expected, { ...observed, processStartedAt: '2026-10-22T00:09:00.000Z' }), false);
  assert.equal(processLeaseMatches(expected, { ...observed, processName: 'node' }), false);
  assert.equal(processLeaseMatches(expected, { ...observed, port: 8876 }), false);
  assert.equal(processLeaseMatches({ ...expected, port: 8875 }, { ...observed, port: 8875 }), false);
  assert.equal(processLeaseMatches({ ...expected, port: 0 }, { ...observed, port: 0 }), false);
});

test('conditional mixed-tool reads are admitted only for exact, non-mutating forms', () => {
  const byName = new Map(definitions.map(definition => [definition.name, definition]));
  const safe = (name, args) => isOpenCodeSlimSafeReadRequest({ name, arguments: args }, byName.get(name));
  assert.equal(safe('bitwig_list_scenes', { offset: 0, limit: 1024 }), true);
  assert.equal(safe('bitwig_list_scenes', { offset: 1, limit: 1024 }), false);
  assert.equal(safe('bitwig_list_scenes', { offset: 0, limit: 128 }), false);
  assert.equal(safe('bitwig_transport', { action: 'get' }), true);
  assert.equal(safe('bitwig_transport', { action: 'play' }), false);
  assert.equal(safe('bitwig_transport', { action: 'get', value: 1 }), false);
  assert.equal(safe('bitwig_nudge_transport', { request: { action: 'state' } }), true);
  assert.equal(safe('bitwig_nudge_transport', { request: { action: 'nudge', deltaBeats: 1, expectedCurrent: 0, context: 'ctx', confirm: true } }), false);
  assert.equal(safe('bitwig_nudge_transport', { request: { action: 'state', confirm: true } }), false);
  assert.equal(safe('bitwig_list_clips', { track: { id: 'track-1' }, offset: 3, limit: 1 }), true);
  assert.equal(safe('bitwig_list_clips', { track: { id: 'track-1' }, offset: 3, limit: 128 }), false);
  assert.equal(safe('bitwig_list_clips', { track: { name: 'Bass' }, offset: 3, limit: 1 }), false);
  assert.equal(safe('bitwig_cue_markers', { request: { action: 'window' } }), true);
  assert.equal(safe('bitwig_cue_markers', { request: { action: 'rename' } }), false);
  assert.equal(safe('bitwig_api_read', { path: 'launcherSelection.getLoopLength', mode: 'normalized' }), true);
  assert.equal(safe('bitwig_api_read', { path: 'launcherSelection.getLoopLength', mode: 'raw' }), false);
  assert.equal(safe('bitwig_api_read', { path: 'transport.isPlaying', mode: 'normalized' }), false);
});

test('production binding refuses to inspect a host before an explicit manifest path exists', async () => {
  let processChecks = 0;
  await assert.rejects(
    createOpenCodeSlimRouterBinding({
      manifestPath: undefined,
      inspectHostProcess: async () => { processChecks++; return true; }
    }),
    /LIVE_SESSION_MANIFEST_PATH_REQUIRED/
  );
  assert.equal(processChecks, 0);
});
