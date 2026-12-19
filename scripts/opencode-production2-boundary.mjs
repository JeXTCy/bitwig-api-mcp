// New, separately authorized lifecycle. Historical held scopes are never cleared.
import assert from 'node:assert/strict';
import { assertControlledHostPlan, protectControlledHostBridge } from './controlled-host-scope-20261019.mjs';
import { allowReopenReadCommand } from './cc53b7-reopen-readonly-policy-20261019.mjs';

export function validateProductionGroupEntry(plan, preflight, now = Date.now()) {
  const target = assertControlledHostPlan(plan);
  assert.equal(plan.decision, 'DIRECT_USER_AUTHORIZED_SEPARATE_CC53B7_TEST_20261020');
  assert.equal(plan.personalProjectActionsAllowed, false);
  assert.equal(plan.priorHeldScope?.held, true);
  assert.equal(plan.priorHeldScope.noFurtherNativeRequests, true);
  assert.equal(plan.priorHeldScope.historicalUnknownPreserved, true);
  assert.equal(plan.priorHeldScope.oldHostPid, 47188);
  for (const key of ['checkpointSha256', 'journalSha256']) assert.match(plan.priorHeldScope[key], /^[a-f0-9]{64}$/);
  assert.equal(target.expectedProjectName, 'MCP TEST OpenCode E2E 20261020');
  assert.equal(plan.extensionReplacementAllowed, false);
  assert.equal(plan.globalSettingsAllowed, false);
  assert.equal(plan.run?.directory, 'logs/opencode-transition-20261020/production2');
  assert.equal(plan.run.bridgeJournal, 'docs/OPENCODE_PRODUCTION2_BRIDGE_20261020.ndjson');
  assert.equal(plan.previousCompletedGroup?.status, 'SAVED_KNOWN_COMPLETE_NO_UNKNOWN');
  assert.equal(plan.previousCompletedGroup.hostPid, 22572);
  assert.equal(plan.previousCompletedGroup.savedSha256, plan.controlledHostStartTarget.sha256);
  assert.equal(preflight.previousCompletedHostPresent, false);
  const age = now - Date.parse(preflight?.observedAt);
  assert.ok(Number.isFinite(age) && age >= 0 && age <= 30000, 'FRESH_CLOSED_OS_PREFLIGHT_REQUIRED');
  assert.equal(plan.readOnlyHostHandoff?.pid,48564);
  assert.equal(plan.readOnlyHostHandoff?.knownReadOnlyComplete,true);
  assert.equal(preflight.previousReadOnlyHostPresent,false);
  assert.equal(preflight.bitwigProcessCount,1,'EXACT_ONE_OWN_TEST_APP_REQUIRED');
  assert.equal(preflight.ownTestUiConfirmed,true);
  assert.equal(preflight.bitwigBridgeOwnerMatches,true);
  assert.equal(preflight.oldHostPresent, false);
  assert.deepEqual(preflight.listenPorts, []);
  assert.equal(preflight.installedArchiveSha256, plan.candidateArchiveSha256);
  assert.equal(preflight.personalPreservationFileStable, true);
  return target;
}

export function createProductionGroupBoundary({ bridge, target, record, makeError, makeGateError }) {
  const guarded = protectControlledHostBridge(bridge, target, record, makeError, makeGateError);
  const delegate = guarded.call.bind(guarded);
  let mode = 'G0_READ_ONLY', held = false, mutationRequests = 0;
  const deny = code => { throw makeGateError(code, 'Separater TEST-Host verweigert diesen Auftrag vor nativem Dispatch.'); };
  guarded.call = async (command, ...rest) => {
    if (held) deny('OPENCODE_NATIVE_SCOPE_HELD');
    let read = true;
    try {
      if (!(command?.op === 'master' && command.action === undefined && command.navigate === undefined)) allowReopenReadCommand(command);
    } catch { read = false; }
    if (!read) {
      if (mode !== 'MUSIC_TEST') deny('OPENCODE_NATIVE_G0_REQUIRED');
      // This group cannot save/close/load projects, delete data or change global
      // settings. Direct generic invocation is confined to three exact routes.
      const c = command || {};
      const bounded = ['targetTrack', 'bindNoteCursor', 'writeNotes', 'editNotes', 'devices', 'parameters'].includes(c.op) ||
        c.op === 'deviceBankWindow' && c.action === 'state' ||
        c.op === 'set' && ['transport.tempo','transport.playStartPosition','transport.position'].includes(c.path) ||
        c.op === 'cueStructure' && c.action === 'create' ||
        c.op === 'cueMarkers' && c.action === 'rename' ||
        c.op === 'set' && /^tracks\.\d+\.(name|mute|arm|color)$/.test(c.path || '') ||
        c.op === 'invoke' && (
          c.path === 'application' && c.method === 'createInstrumentTrack' ||
          c.path === 'transport' && c.method === 'setPosition' ||
          /^cursorTrack\.clips\.\d+$/.test(c.path || '') && c.method === 'createEmptyClip' ||
          c.path === 'cursorTrack.endOfDeviceChainInsertionPoint' && c.method === 'insertFile'
        );
      if (!bounded) deny('OPENCODE_NATIVE_GROUP_OPERATION_DENIED');
      if (++mutationRequests > 256) { held = true; deny('OPENCODE_NATIVE_GROUP_BUDGET_EXCEEDED'); }
    }
    try {
      const result = await delegate(command, ...rest);
      // A known COMMAND_EXECUTED result can precede the semantic tool's own
      // independent getters. Only uncertainty holds this native boundary.
      if (result?.executionUnknown === true || result?.guardExecutionUnknown === true || result?.executed === null ||
          result?.nativeScopeHeld === true) held = true;
      return result;
    } catch (error) { held = true; throw error; }
  };
  return Object.freeze({ bridge: guarded,
    admit(scope) {
      if (held || mode !== 'G0_READ_ONLY' || scope?.project !== target.expectedProjectName ||
          scope.buildId !== bridge.state?.buildId || scope.extensionInstanceId !== bridge.state?.extensionInstanceId ||
          typeof scope.projectRootId !== 'string' || !scope.projectRootId) deny('OPENCODE_NATIVE_ADMISSION_REJECTED');
      mode = 'MUSIC_TEST';
    },
    hold() { held = true; },
    status() { return { mode, held, mutationRequests, automaticRetryAllowed: false, priorUnknownResolved: false }; }
  });
}
