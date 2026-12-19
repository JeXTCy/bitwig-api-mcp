import assert from 'node:assert/strict';
import test from 'node:test';
import { assertLiveReadGate } from './main-full191-live-read-gate.mjs';

const buildInfo = {
  buildId: 'full191-build-25',
  nativeExtensionBuildId: 'full191-build-25',
  requiredApiVersion: 25
};

function fixture() {
  return {
    health: {
      ok: true,
      bitwigConnected: true,
      buildMatches: true,
      pendingCommands: 0,
      nativeSafety: {
        quarantined: false,
        blockedScopeCount: 0,
        unidentifiedFailure: false,
        capacityExceeded: false
      },
      bridgeLifecycle: { connected: true, pending: 0, generation: 4, scopeGeneration: 2 },
      state: {
        apiVersion: 25,
        requiredApiVersion: 25,
        projectName: 'MCP TEST Full191 Music Workflow',
        buildId: 'full191-build-25',
        extensionInstanceId: 'test-extension-instance'
      }
    },
    version: {
      buildId: 'full191-build-25',
      nativeExtensionBuildId: 'full191-build-25',
      apiVersion: 25,
      requiredApiVersion: 25
    },
    buildInfo: structuredClone(buildInfo),
    expectedProject: 'MCP TEST Full191 Music Workflow'
  };
}

test('passes a clean source, extension, project, API and bridge preflight', () => {
  const result = assertLiveReadGate(fixture());
  assert.equal(result.passed, true);
  assert.equal(result.buildId, buildInfo.buildId);
  assert.equal(result.extensionInstanceId, 'test-extension-instance');
  assert.equal(result.bridgeGeneration, 4);
});

const blockedCases = [
  ['native quarantine', input => { input.health.nativeSafety.quarantined = true; }, 'NATIVE_SCOPE_QUARANTINED'],
  ['blocked native scope', input => { input.health.nativeSafety.blockedScopeCount = 1; }, 'BLOCKED_NATIVE_SCOPE'],
  ['missing native safety state', input => { delete input.health.nativeSafety; }, 'NATIVE_SCOPE_QUARANTINED'],
  ['unidentified native failure', input => { input.health.nativeSafety.unidentifiedFailure = true; }, 'UNIDENTIFIED_NATIVE_FAILURE'],
  ['native safety capacity exceeded', input => { input.health.nativeSafety.capacityExceeded = true; }, 'NATIVE_SAFETY_CAPACITY_EXCEEDED'],
  ['extension build mismatch', input => { input.health.buildMatches = false; }, 'EXTENSION_BUILD_MISMATCH'],
  ['wrong loaded build', input => { input.health.state.buildId = 'old-build'; }, 'HEALTH_SOURCE_BUILD_MISMATCH'],
  ['wrong source build in version', input => { input.version.buildId = 'old-build'; }, 'VERSION_SOURCE_BUILD_MISMATCH'],
  ['wrong native extension build in version', input => { input.version.nativeExtensionBuildId = 'old-build'; }, 'VERSION_EXTENSION_BUILD_MISMATCH'],
  ['source and extension build IDs disagree', input => { input.buildInfo.nativeExtensionBuildId = 'other-build'; }, 'SOURCE_BUILD_EXTENSION_ID_MISMATCH'],
  ['health API mismatch', input => { input.health.state.apiVersion = 24; }, 'API_VERSION_MISMATCH'],
  ['version API mismatch', input => { input.version.apiVersion = 24; }, 'VERSION_API_MISMATCH'],
  ['wrong project', input => { input.health.state.projectName = 'New 1'; }, 'EXPECTED_TEST_PROJECT_NOT_OPEN'],
  ['pending host command', input => { input.health.pendingCommands = 1; }, 'PENDING_COMMANDS'],
  ['pending bridge command', input => { input.health.bridgeLifecycle.pending = 1; }, 'BRIDGE_COMMANDS_PENDING'],
  ['disconnected bridge', input => { input.health.bridgeLifecycle.connected = false; }, 'BRIDGE_NOT_CONNECTED'],
  ['missing extension instance', input => { input.health.state.extensionInstanceId = ''; }, 'EXTENSION_INSTANCE_ID_MISSING']
];

for (const [label, mutate, code] of blockedCases) {
  test(`fails before MCP connection on ${label}`, () => {
    const input = fixture();
    mutate(input);
    assert.throws(() => assertLiveReadGate(input), error => error.message === `BEFORE_${code}`);
  });
}

test('repeats the exact gates after the read group', () => {
  const input = fixture();
  input.phase = 'after';
  input.health.nativeSafety.quarantined = true;
  assert.throws(() => assertLiveReadGate(input), error => error.message === 'AFTER_NATIVE_SCOPE_QUARANTINED');
});
