// Pure readiness and bridge-boundary policy; never connects a provider itself.
export const controlledBuildId = 'a1dedf67e25dda245f9953dea6df1848253621a43fc5a3639d20b44d6a61366c';
export function assertControlledHostPlan(plan) {
  if (plan?.personalWorkReadyConfirmed !== true || plan?.nativeActionsAllowed !== true ||
      plan?.userDecision !== 'CONDITIONAL_NATIVE_RELEASE_READY_CONFIRMED') throw Error('NATIVE_TEST_READY_CONFIRMATION_MISSING');
  if (plan.candidateBuildId !== controlledBuildId ||
      plan.candidateArchiveSha256 !== '3011c587b54c4333b891e76f94a0926447e22931eac38a521cb3597c06ed21a0') throw Error('CONTROLLED_HOST_CANDIDATE_MISMATCH');
  if (!plan.protectedProjects?.includes('New 1') || !plan.protectedProjects?.includes('all personal projects')) throw Error('CONTROLLED_HOST_PERSONAL_PROTECTION_MISSING');
  const target = plan.controlledHostStartTarget;
  if (typeof target?.expectedProjectName !== 'string' || !/^MCP TEST [^\r\n]{1,200}$/.test(target.expectedProjectName) ||
      typeof target?.file !== 'string' || !/^[a-f0-9]{64}$/.test(target?.sha256 ?? '')) throw Error('CONTROLLED_HOST_OWN_TEST_TARGET_NOT_PREPARED');
  return target;
}

export function protectControlledHostBridge(bridge, target, record, makeError, makeGateError = makeError) {
  const original = bridge.call.bind(bridge);
  let instance = null, epochs = null, root = null, nameRevision = null, held = false;
  bridge.call = async (command, ...rest) => {
    if (held) throw makeGateError('STALE_TARGET', 'Eigener Host-Scope gehalten; kein weiterer Bridgeaufruf.');
    const state = bridge.state, connection = bridge.connectionGeneration, scope = bridge.scopeGeneration;
    if (!bridge.connected || bridge.compatible !== true || state?.buildId !== controlledBuildId ||
        state?.projectName !== target.expectedProjectName ||
        !/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(state?.extensionInstanceId ?? '') ||
        instance !== null && instance !== state.extensionInstanceId ||
        !Number.isSafeInteger(connection) || connection < 1 || !Number.isSafeInteger(scope) || scope < 0 ||
        epochs !== null && (epochs.connection !== connection || epochs.scope !== scope)) {
      held = true;
      throw makeGateError('STALE_TARGET', 'Eigene TEST-Projekt-/Build-/Instanzbindung nicht bestaetigt; keine native Anfrage.');
    }
    instance ??= state.extensionInstanceId;
    epochs ??= { connection, scope };
    const request = structuredClone(command);
    let result, failure;
    try { result = await original(command, ...rest); } catch (error) { failure = error; held = true; }
    const after = bridge.state;
    let identityMatches = true;
    // Observe only a root read already requested by the caller. Heartbeats do
    // not contain a root ID. This does not add a read or establish full G0.
    if (command.op === 'read' && command.path === 'project.getRootTrackGroup.channelId') {
      identityMatches = result?.success === true && result?.verified === true &&
        typeof result.value === 'string' && result.value.length > 0 &&
        Number.isSafeInteger(result.observedRevision) && result.observedRevision > 0;
      if (identityMatches) {
        const observed = { id: result.value, revision: result.observedRevision };
        if (root === null) root = observed;
        else identityMatches = root.id === observed.id && root.revision === observed.revision;
      }
    }
    if (command.op === 'read' && command.path === 'application.projectName') {
      identityMatches = result?.success === true && result?.verified === true && result.value === target.expectedProjectName &&
        Number.isSafeInteger(result.observedRevision) && result.observedRevision > 0;
      if (identityMatches) {
        if (nameRevision === null) nameRevision = result.observedRevision;
        else identityMatches = nameRevision === result.observedRevision;
      }
    }
    if (command.op === 'read' && command.path === 'project.getRootTrackGroup.exists') {
      identityMatches = result?.success === true && result?.verified === true && result.value === true;
    }
    const ownScopeAfter = bridge.connected && bridge.compatible === true &&
      after?.projectName === target.expectedProjectName && after?.buildId === controlledBuildId && after?.extensionInstanceId === instance &&
      bridge.connectionGeneration === epochs.connection && bridge.scopeGeneration === epochs.scope && identityMatches;
    if (!ownScopeAfter) held = true;
    try {
      await record({ at: new Date().toISOString(), extensionInstanceId: instance,
        connectionGeneration: epochs.connection, scopeGeneration: epochs.scope, sampledRootBound: root !== null,
        ownScopeBefore: true, ownScopeAfter,
        request, resultReceived: !failure, ...(failure ? { error: { kind: 'BRIDGE_CALL_REJECTED', executionUnknown: true } } :
          ownScopeAfter ? { result } : { resultOmittedAfterScopeChange: true, executionUnknown: true }) });
    } catch {
      held = true;
      throw makeError('EXECUTION_UNKNOWN', 'Bridgebeleg konnte nicht gesichert werden; keine weiteren Aufrufe.');
    }
    if (failure) throw failure;
    if (!ownScopeAfter) throw makeError('EXECUTION_UNKNOWN', 'Scope nach Bridgeaufruf nicht bestaetigt; keine weiteren Aufrufe.');
    if (result?.executionUnknown === true || result?.guardExecutionUnknown === true || result?.executed === null || typeof result?.success !== 'boolean') held = true;
    return result;
  };
  return bridge;
}
