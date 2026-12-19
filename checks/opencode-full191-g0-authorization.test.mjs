import assert from 'node:assert/strict';
import test from 'node:test';
import {
  FULL191_G0_AUTHORIZATION_MAX_AGE_MS,
  FULL191_G0_EXPECTED_HOST_PROCESS_PATH,
  validateFull191G0Authorization
} from '../src/opencode-full191-g0-authorization.mjs';

const NOW = Date.parse('2026-10-23T14:00:00.000Z');
const EXPECTED = Object.freeze({
  port: 52390,
  projectName: 'MCP TEST OpenCode Full191 A1 20261023',
  extensionName: 'Bitwig API MCP OpenCode Full191 TEST 20261023T043803877Z',
  extensionId: '9d697558-f990-473b-809a-e74f92051e1b',
  extensionBuildId: 'a43e687943ec815b8b774404d1c2ca451065470e63865c14848b0477c42af485',
  backendBuildId: 'cc53b711f479ddc441e797059aab7adfa6c03869f18a71a1aafa6735be3f5824',
  archiveSha256: '6d8ae4807e5eeb50740b476b244abbc01efede24281f86517e8bead78d32c9b8',
  reads: [
    'project.getRootTrackGroup.channelId',
    'application.projectName',
    'project.getRootTrackGroup.channelId'
  ],
  host: Object.freeze({
    pid: 90210,
    processStartedAt: '2026-10-23T13:40:00.000Z',
    processPath: FULL191_G0_EXPECTED_HOST_PROCESS_PATH
  })
});

function decision(overrides = {}) {
  return {
    schemaVersion: 1,
    status: 'G0_READ_ONLY_USER_AUTHORIZED',
    authorizationKind: 'READ_ONLY_G0',
    authorizationRecordedAt: '2026-10-23T13:59:00.000Z',
    authorizationExpiresAt: '2026-10-23T14:29:00.000Z',
    host: { ...EXPECTED.host, bridgePort: EXPECTED.port },
    scope: {
      expectedExactProjectName: EXPECTED.projectName,
      extensionName: EXPECTED.extensionName,
      extensionId: EXPECTED.extensionId,
      extensionBuildId: EXPECTED.extensionBuildId,
      backendBuildId: EXPECTED.backendBuildId,
      archiveSha256: EXPECTED.archiveSha256
    },
    reads: [...EXPECTED.reads],
    writes: [],
    permissions: { nativeWritesAllowed: false, liveManifestAllowed: false },
    ...overrides
  };
}

test('accepts a fresh, exact, read-only G0 authorization for one candidate host and scope', () => {
  assert.equal(validateFull191G0Authorization(decision(), EXPECTED, NOW), Date.parse('2026-10-23T13:59:00.000Z'));
});

test('rejects A1 and other non-read-only authorization statuses', () => {
  assert.throws(() => validateFull191G0Authorization(decision({ status: 'A1_USER_AUTHORIZED' }), EXPECTED, NOW), /FULL191_G0_AUTH_NOT_READ_ONLY/);
});

test('rejects any write permission, manifest permission, or write tool entry', () => {
  assert.throws(() => validateFull191G0Authorization(decision({ writes: ['bitwig_create_track'] }), EXPECTED, NOW), /FULL191_G0_AUTH_WRITE_SCOPE_NOT_EMPTY/);
  assert.throws(() => validateFull191G0Authorization(decision({ permissions: { nativeWritesAllowed: true, liveManifestAllowed: false } }), EXPECTED, NOW), /FULL191_G0_AUTH_NATIVE_WRITES_ALLOWED/);
  assert.throws(() => validateFull191G0Authorization(decision({ permissions: { nativeWritesAllowed: false, liveManifestAllowed: true } }), EXPECTED, NOW), /FULL191_G0_AUTH_MANIFEST_ALLOWED/);
});

test('rejects mismatched host, project, extension, backend, archive, or read scope', () => {
  const cases = [
    [{ host: { ...decision().host, pid: 90211 } }, /FULL191_G0_AUTH_PID_MISMATCH/],
    [{ host: { ...decision().host, processPath: 'C:\\#PortableApps\\BitwigStudio6Portable\\BitwigStudioApp.exe' } }, /FULL191_G0_AUTH_PROCESS_PATH_MISMATCH/],
    [{ scope: { ...decision().scope, expectedExactProjectName: 'Other Project' } }, /FULL191_G0_AUTH_PROJECT_MISMATCH/],
    [{ scope: { ...decision().scope, extensionId: '00000000-0000-0000-0000-000000000000' } }, /FULL191_G0_AUTH_EXTENSION_ID_MISMATCH/],
    [{ scope: { ...decision().scope, backendBuildId: 'other-build' } }, /FULL191_G0_AUTH_BACKEND_BUILD_MISMATCH/],
    [{ scope: { ...decision().scope, archiveSha256: 'other-hash' } }, /FULL191_G0_AUTH_ARCHIVE_HASH_MISMATCH/],
    [{ reads: ['application.projectName'] }, /FULL191_G0_AUTH_READ_SCOPE_MISMATCH/]
  ];
  for (const [overrides, pattern] of cases) {
    assert.throws(() => validateFull191G0Authorization(decision(overrides), EXPECTED, NOW), pattern);
  }
});

test('rejects stale, expired, future, and overlong authorizations', () => {
  assert.throws(() => validateFull191G0Authorization(decision({ authorizationRecordedAt: new Date(NOW - FULL191_G0_AUTHORIZATION_MAX_AGE_MS - 1).toISOString() }), EXPECTED, NOW), /FULL191_G0_AUTH_STALE/);
  assert.throws(() => validateFull191G0Authorization(decision({ authorizationExpiresAt: new Date(NOW).toISOString() }), EXPECTED, NOW), /FULL191_G0_AUTH_EXPIRED/);
  assert.throws(() => validateFull191G0Authorization(decision({ authorizationRecordedAt: new Date(NOW + 1).toISOString() }), EXPECTED, NOW), /FULL191_G0_AUTH_TIME_INVALID/);
  assert.throws(() => validateFull191G0Authorization(decision({ authorizationExpiresAt: new Date(NOW + FULL191_G0_AUTHORIZATION_MAX_AGE_MS + 1).toISOString() }), EXPECTED, NOW), /FULL191_G0_AUTH_EXPIRY_TOO_LONG/);
});

test('rejects unknown fields so a read-only consent cannot carry hidden privileges', () => {
  assert.throws(() => validateFull191G0Authorization(decision({ approvedTools: { write: ['bitwig_create_track'] } }), EXPECTED, NOW), /FULL191_G0_AUTH_SCHEMA_KEYS_INVALID/);
  assert.throws(() => validateFull191G0Authorization(decision({ host: { ...decision().host, bridgePort: EXPECTED.port, extra: true } }), EXPECTED, NOW), /FULL191_G0_AUTH_HOST_KEYS_INVALID/);
});
