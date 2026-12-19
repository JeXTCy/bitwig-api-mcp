function fail(phase, code) {
  throw new Error(`${phase.toUpperCase()}_${code}`);
}

function requireEqual(phase, actual, expected, code) {
  if (actual !== expected) fail(phase, code);
}

export function assertLiveReadGate({ health, version, buildInfo, expectedProject, phase = 'before' }) {
  const prefix = String(phase).toLowerCase();
  const sourceBuildId = buildInfo?.buildId;
  const extensionBuildId = buildInfo?.nativeExtensionBuildId;
  const apiVersion = buildInfo?.requiredApiVersion;

  if (typeof sourceBuildId !== 'string' || sourceBuildId.length === 0) {
    fail(prefix, 'SOURCE_BUILD_ID_MISSING');
  }
  if (typeof extensionBuildId !== 'string' || extensionBuildId.length === 0) {
    fail(prefix, 'SOURCE_EXTENSION_BUILD_ID_MISSING');
  }
  requireEqual(prefix, sourceBuildId, extensionBuildId, 'SOURCE_BUILD_EXTENSION_ID_MISMATCH');
  if (!Number.isInteger(apiVersion) || apiVersion <= 0) {
    fail(prefix, 'SOURCE_API_VERSION_MISSING');
  }
  if (typeof expectedProject !== 'string' || expectedProject.trim().length === 0) {
    fail(prefix, 'EXPECTED_PROJECT_MISSING');
  }

  requireEqual(prefix, health?.ok, true, 'HEALTH_NOT_OK');
  requireEqual(prefix, health?.bitwigConnected, true, 'BITWIG_NOT_CONNECTED');
  requireEqual(prefix, health?.buildMatches, true, 'EXTENSION_BUILD_MISMATCH');
  requireEqual(prefix, health?.state?.buildId, sourceBuildId, 'HEALTH_SOURCE_BUILD_MISMATCH');
  requireEqual(prefix, health?.state?.apiVersion, apiVersion, 'API_VERSION_MISMATCH');
  requireEqual(prefix, health?.state?.requiredApiVersion, apiVersion, 'REQUIRED_API_VERSION_MISMATCH');
  requireEqual(prefix, health?.state?.projectName, expectedProject, 'EXPECTED_TEST_PROJECT_NOT_OPEN');
  requireEqual(prefix, health?.pendingCommands, 0, 'PENDING_COMMANDS');

  const extensionInstanceId = health?.state?.extensionInstanceId;
  if (typeof extensionInstanceId !== 'string' || extensionInstanceId.length === 0) {
    fail(prefix, 'EXTENSION_INSTANCE_ID_MISSING');
  }

  requireEqual(prefix, health?.nativeSafety?.quarantined, false, 'NATIVE_SCOPE_QUARANTINED');
  requireEqual(prefix, health?.nativeSafety?.blockedScopeCount, 0, 'BLOCKED_NATIVE_SCOPE');
  requireEqual(prefix, health?.nativeSafety?.unidentifiedFailure, false, 'UNIDENTIFIED_NATIVE_FAILURE');
  requireEqual(prefix, health?.nativeSafety?.capacityExceeded, false, 'NATIVE_SAFETY_CAPACITY_EXCEEDED');
  requireEqual(prefix, health?.bridgeLifecycle?.connected, true, 'BRIDGE_NOT_CONNECTED');
  requireEqual(prefix, health?.bridgeLifecycle?.pending, 0, 'BRIDGE_COMMANDS_PENDING');

  requireEqual(prefix, version?.buildId, sourceBuildId, 'VERSION_SOURCE_BUILD_MISMATCH');
  requireEqual(prefix, version?.nativeExtensionBuildId, extensionBuildId, 'VERSION_EXTENSION_BUILD_MISMATCH');
  requireEqual(prefix, version?.apiVersion, apiVersion, 'VERSION_API_MISMATCH');
  requireEqual(prefix, version?.requiredApiVersion, apiVersion, 'VERSION_REQUIRED_API_MISMATCH');

  return {
    phase: prefix,
    passed: true,
    buildId: sourceBuildId,
    nativeExtensionBuildId: extensionBuildId,
    apiVersion,
    projectName: expectedProject,
    extensionInstanceId,
    bridgeGeneration: health.bridgeLifecycle.generation,
    scopeGeneration: health.bridgeLifecycle.scopeGeneration
  };
}
