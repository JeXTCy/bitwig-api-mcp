import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash } from 'node:crypto';
import { bridgeGateRejection, bridgeReceiptUncertainty } from './bridge-dispatch-scope.mjs';

const PROJECT_ROOT_PATH = 'project.getRootTrackGroup.channelId';
const PROJECT_NAME_PATH = 'application.projectName';
const UUID_RE = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const SHA256_RE = /^[a-f0-9]{64}$/i;
const LOCAL_ONLY_TOOLS = new Set(['bitwig_batch_status']);
const FORBIDDEN_TOOLS = new Set(['bitwig_batch']);
export const FULL192_TEST_WORKFLOW_TOOLS = Object.freeze([
  'bitwig_list_tracks',
  'bitwig_get_track',
  'bitwig_get_track_selection',
  'bitwig_create_track',
  'bitwig_select_track',
  'bitwig_list_devices',
  'bitwig_list_device_tree',
  'bitwig_list_device_parameters',
  'bitwig_insert_device',
  'bitwig_get_parameter',
  'bitwig_set_parameter',
  'bitwig_list_clips',
  'bitwig_create_note_clip',
  'bitwig_bind_note_clip',
  'bitwig_get_notes',
  'bitwig_set_absolute_midi_note',
]);
const sha256 = value => createHash('sha256').update(value, 'utf8').digest('hex');
const exactJson = value => JSON.stringify(value);

function connectionStamp(bridge) {
  const state = bridge?.state ?? {};
  return {
    buildId: state.buildId,
    extensionInstanceId: state.extensionInstanceId,
    projectName: state.projectName,
    apiVersion: state.apiVersion,
    bitwigVersion: state.bitwigVersion,
    connectionGeneration: bridge?.connectionGeneration ?? null,
    scopeGeneration: bridge?.scopeGeneration ?? null,
  };
}

function stableScopeStamp(value) {
  return {
    buildId: value.buildId,
    extensionInstanceId: value.extensionInstanceId,
    projectNameHash: value.projectNameHash,
    apiVersion: value.apiVersion,
    bitwigVersion: value.bitwigVersion,
    connectionGeneration: value.connectionGeneration,
    scopeGeneration: value.scopeGeneration,
  };
}

function assertBoundedProjectName(value) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 256 && !/[\u0000-\u001f\u007f]/.test(value);
}

function trustworthyRead(result, path) {
  // The API-25 extension reports executed=true when the requested public
  // getter returned. For these two scope fields that is safe only when the
  // receipt proves exactly one returned StringValue.get() and no untracked
  // mutation boundary. Treating every executed=true as a write failure made
  // the read-only admission probe reject its own successful getter.
  const evidence = result?.nativeCallEvidence;
  const effect = Array.isArray(evidence?.effects) && evidence.effects.length === 1
    ? evidence.effects[0]
    : null;
  return result?.success === true && result?.verified === true && result?.executed === true &&
    result?.executionScope === 'requested_public_getter_only' &&
    result?.executionUnknown === false && result?.guardExecutionUnknown !== true &&
    result?.bindingContextReadEvidence?.executionUnknown !== true &&
    evidence?.available === true && evidence?.coverage === 'instrumented_public_api_calls_only' &&
    evidence?.entered === 1 && evidence?.returned === 1 &&
    evidence?.effectsTruncated === false && evidence?.untrackedMutationPossible === false &&
    result?.enteredApiCalls === evidence.entered && result?.returnedApiCalls === evidence.returned &&
    effect?.target === path && effect?.apiCall === 'StringValue.get' && effect?.returned === true;
}

function outcomeFromResult(result, context) {
  const uncertain = context.executionUnknown || context.guardExecutionUnknown || result?.executionUnknown === true ||
    result?.executionUncertain === true || result?.guardExecutionUnknown === true ||
    result?.bindingContextReadEvidence?.executionUnknown === true || result?.executed === null;
  const observedExecuted = result?.executed;
  const executed = uncertain ? null : context.executed || observedExecuted === true ? true : false;
  const verified = result?.verified === true;
  const guardExecutionUnknown = !uncertain && context.guardExecutionUnknown;
  // A tool result may report success while one of its receipts stayed UNKNOWN or an
  // executed target stayed unverified. The ledger rejects such a successful terminal,
  // which previously left the intent open (native 2026-12-20, Seq. 1324). The durable
  // terminal therefore never claims success over uncertainty; the UNKNOWN stays visible.
  const success = result?.success === true && executed !== null && !uncertain && !guardExecutionUnknown && (executed !== true || verified);
  return {
    success,
    executed,
    verified,
    executionUnknown: uncertain,
    guardExecutionUnknown,
  };
}

/**
 * Durable native-call gate. Scope discovery uses only three allowlisted getters;
 * every public tool dispatch then requires one exact, single-use ledger intent.
 */
export function createNativeScopeAdmissionRuntime({ bridge, ledger, nativeSafety = null }) {
  if (!bridge || typeof bridge.call !== 'function') throw new TypeError('bridge.call is required');
  if (!ledger || typeof ledger.beginDispatchIntent !== 'function' || typeof ledger.recordDispatchReceipt !== 'function') {
    throw new TypeError('an open quarantine ledger is required');
  }
  const storage = new AsyncLocalStorage();
  let lastProbe = null;
  let probeBusy = false;

  const assertRuntimeIdentity = before => {
    const after = connectionStamp(bridge);
    if (bridge.connected !== true || bridge.compatible !== true || !UUID_RE.test(after.extensionInstanceId ?? '') ||
        typeof after.buildId !== 'string' || !after.buildId || after.apiVersion !== 25 || after.bitwigVersion !== '6.1' ||
        !assertBoundedProjectName(after.projectName) || exactJson(after) !== exactJson(before)) {
      throw bridgeGateRejection('NATIVE_SCOPE_UNVERIFIED', 'Verbindung, Build, Projekt oder Scope-Generation sind nicht stabil bestätigt.');
    }
    return after;
  };

  const readScopeField = async (path, expectedType) => {
    // The dedicated two-field scope route reads exactly one StringValue.
    // Generic Graph.value also builds a navigation context and reads the root
    // again; it is not the single-getter receipt this admission gate requires.
    const result = await bridge.call({ op: 'read', path, mode: 'normalized', scopeProbe: true });
    if (!trustworthyRead(result, path) || typeof result.value !== expectedType ||
        !Number.isSafeInteger(result.observedRevision) || result.observedRevision < 0) {
      throw bridgeGateRejection('NATIVE_SCOPE_UNVERIFIED', 'Die ausschließlich lesende Scope-Probe war nicht vollständig bestätigt.');
    }
    return result;
  };

  const probeScope = async () => {
    if (probeBusy) throw bridgeGateRejection('NATIVE_SCOPE_PROBE_BUSY', 'Eine Scope-Probe läuft bereits.');
    if (ledger.status.globalUnknown || ledger.status.unresolvedIntentCount > 0 || nativeSafety?.status?.quarantined === true) {
      throw bridgeGateRejection('NATIVE_SCOPE_QUARANTINED', 'Eine vorhandene UNKNOWN- oder Prozessquarantäne sperrt auch weitere native Probe-Reads.');
    }
    const currentProjectName = bridge.state?.projectName;
    if (assertBoundedProjectName(currentProjectName) && ledger.isLegacyObservedProjectNameHashBlocked(sha256(currentProjectName))) {
      const blocked = Object.freeze({ success: false, verified: true, projectName: currentProjectName, scope: null, blockedByLegacyProject: true, ledger: ledger.status });
      lastProbe = null;
      return blocked;
    }
    probeBusy = true;
    try {
      const before = connectionStamp(bridge);
      if (bridge.connected !== true || bridge.compatible !== true || !UUID_RE.test(before.extensionInstanceId ?? '') ||
          typeof before.buildId !== 'string' || !before.buildId || before.apiVersion !== 25 || before.bitwigVersion !== '6.1' ||
          !assertBoundedProjectName(before.projectName)) {
        throw bridgeGateRejection('NATIVE_SCOPE_UNVERIFIED', 'Verbundener API-25-Build oder Bitwig-6.1-Projektscope fehlt.');
      }
      const rootStart = await readScopeField(PROJECT_ROOT_PATH, 'string');
      const project = await readScopeField(PROJECT_NAME_PATH, 'string');
      const rootEnd = await readScopeField(PROJECT_ROOT_PATH, 'string');
      const after = assertRuntimeIdentity(before);
      if (!UUID_RE.test(rootStart.value) || rootStart.value !== rootEnd.value ||
          rootStart.observedRevision !== rootEnd.observedRevision || project.value !== before.projectName) {
        throw bridgeGateRejection('NATIVE_SCOPE_UNVERIFIED', 'Projektname oder Root-ID änderte sich während der Scope-Probe.');
      }
      const scope = Object.freeze({
        buildId: after.buildId,
        extensionInstanceId: after.extensionInstanceId.toLowerCase(),
        projectNameHash: sha256(project.value),
        rootIdHash: sha256(rootStart.value.toLowerCase()),
        apiVersion: after.apiVersion,
        bitwigVersion: after.bitwigVersion,
      });
      if (!SHA256_RE.test(scope.projectNameHash) || !SHA256_RE.test(scope.rootIdHash)) {
        throw bridgeGateRejection('NATIVE_SCOPE_UNVERIFIED', 'Scope-Hash konnte nicht gebildet werden.');
      }
      const result = Object.freeze({
        success: true,
        verified: true,
        projectName: project.value,
        scope,
        blockedByLegacyProject: ledger.isLegacyObservedProjectNameHashBlocked(scope.projectNameHash),
        ledger: ledger.status,
      });
      lastProbe = { ...result, stamp: stableScopeStamp({ ...scope, connectionGeneration: after.connectionGeneration, scopeGeneration: after.scopeGeneration }) };
      return result;
    } finally {
      probeBusy = false;
    }
  };

  const admitCurrentTestScope = async ({ userConfirmed, approvalRef, allowedOperations, maxDispatches = 1 } = {}) => {
    if (userConfirmed !== true) throw bridgeGateRejection('TEST_ADMISSION_REQUIRES_CONFIRMATION', 'Direkte Bestätigung für diesen isolierten TEST-Scope fehlt.');
    const probe = await probeScope();
    if (probe.blockedByLegacyProject) throw bridgeGateRejection('TEST_SCOPE_BLOCKED', 'Das im alten Prozess beobachtete Projekt bleibt gesperrt.');
    if (!/\bTEST\b/i.test(probe.projectName)) throw bridgeGateRejection('TEST_SCOPE_REQUIRED', 'Eine Freigabe ist nur für ein ausdrücklich als TEST benanntes Projekt möglich.');
    return ledger.admitTestScope(probe.scope, { userConfirmed: true, approvalRef, allowedOperations, maxDispatches });
  };

  const assertDispatch = command => {
    if (command?.op === 'batch') throw bridgeGateRejection('NATIVE_SCOPE_QUARANTINED', 'Batch-Aufträge sind für diesen isolierten Admission-Pfad gesperrt.');
    const context = storage.getStore();
    if (!context || !ledger.isDispatchIntentAllowed(context.intentId, context.scope, context.operation)) {
      throw bridgeGateRejection('NATIVE_SCOPE_QUARANTINED', 'Kein aktiver, persistierter Einzel-Intent für genau diesen Tool-Aufruf.');
    }
    const current = connectionStamp(bridge);
    const currentStamp = stableScopeStamp({
      buildId: current.buildId,
      extensionInstanceId: current.extensionInstanceId?.toLowerCase(),
      projectNameHash: assertBoundedProjectName(current.projectName) ? sha256(current.projectName) : '',
      apiVersion: current.apiVersion,
      bitwigVersion: current.bitwigVersion,
      connectionGeneration: current.connectionGeneration,
      scopeGeneration: current.scopeGeneration,
    });
    if (bridge.connected !== true || bridge.compatible !== true || exactJson(currentStamp) !== exactJson(context.stamp)) {
      throw bridgeGateRejection('NATIVE_SCOPE_BINDING_CHANGED', 'Projekt, Extension, Build oder Verbindung änderte sich während des MCP-Tool-Aufrufs.');
    }
    if (context.scope.extensionInstanceId !== current.extensionInstanceId?.toLowerCase() || context.scope.buildId !== current.buildId ||
        context.scope.projectNameHash !== currentStamp.projectNameHash) {
      throw bridgeGateRejection('NATIVE_SCOPE_BINDING_CHANGED', 'Aktueller Bridge-Scope stimmt nicht mit dem persistent zugelassenen Scope überein.');
    }
  };

  const recordReceipt = async result => {
    const context = storage.getStore();
    if (!context) throw bridgeGateRejection('NATIVE_SCOPE_QUARANTINED', 'Bridge-Receipt ohne öffentlichen MCP-Intent.');
    const uncertainty = bridgeReceiptUncertainty(result);
    const executed = [true, false, null].includes(result?.executed) ? result.executed : null;
    const executionUnknown = uncertainty.executionUnknown || executed === null;
    const guardExecutionUnknown = uncertainty.guardExecutionUnknown;
    await ledger.recordDispatchReceipt(context.intentId, {
      executed,
      verified: result?.verified === true,
      executionUnknown,
      guardExecutionUnknown,
    });
    context.receiptCount += 1;
    context.executed ||= executed === true;
    context.executionUnknown ||= executionUnknown;
    context.guardExecutionUnknown ||= guardExecutionUnknown;
  };

  const recordException = async () => {
    const context = storage.getStore();
    if (!context) return;
    await ledger.recordGlobalUnknown('DISPATCH_EXCEPTION', context.intentId);
    context.executionUnknown = true;
  };

  const runTool = async (operation, callback) => {
    if (LOCAL_ONLY_TOOLS.has(operation)) return callback();
    if (FORBIDDEN_TOOLS.has(operation)) throw bridgeGateRejection('NATIVE_SCOPE_QUARANTINED', 'Dieser Tool-Typ ist nicht für die isolierte Testfreigabe zugelassen.');
    if (typeof operation !== 'string' || !/^bitwig_[a-z0-9_]{1,96}$/.test(operation) || typeof callback !== 'function') {
      throw bridgeGateRejection('NATIVE_SCOPE_QUARANTINED', 'Ungültiger öffentlicher MCP-Tool-Scope.');
    }
    const probe = await probeScope();
    if (probe.blockedByLegacyProject) throw bridgeGateRejection('TEST_SCOPE_BLOCKED', 'Das im alten Prozess beobachtete Projekt bleibt gesperrt.');
    const intent = await ledger.beginDispatchIntent(probe.scope, operation).catch(error => {
      throw bridgeGateRejection(error?.code === 'GLOBAL_UNKNOWN_LOCKED' ? 'GLOBAL_UNKNOWN_LOCKED' : 'TEST_SCOPE_NOT_ADMITTED', 'Dieser exakte Scope und dieses Tool sind nicht persistent zugelassen.');
    });
    const current = connectionStamp(bridge);
    const context = {
      ...intent,
      operation,
      scope: probe.scope,
      stamp: stableScopeStamp({ ...probe.scope, connectionGeneration: current.connectionGeneration, scopeGeneration: current.scopeGeneration }),
      receiptCount: 0,
      executed: false,
      executionUnknown: false,
      guardExecutionUnknown: false,
    };
    let result;
    try {
      result = await storage.run(context, callback);
      const outcome = outcomeFromResult(result, context);
      await ledger.recordToolTerminal(intent.intentId, outcome);
      return result;
    } catch (error) {
      if (context.receiptCount > 0 && !context.executionUnknown && !context.guardExecutionUnknown) {
        context.executionUnknown = true;
        await ledger.recordGlobalUnknown('TOOL_HANDLER_EXCEPTION', intent.intentId).catch(() => {});
      }
      if (ledger.isDispatchIntentAllowed(intent.intentId, context.scope, operation)) {
        const outcome = outcomeFromResult(result ?? { success: false, executed: context.receiptCount > 0 ? null : false }, context);
        await ledger.recordToolTerminal(intent.intentId, outcome).catch(() => {});
      }
      throw error;
    }
  };

  const combinedStatus = processLocal => {
    const durable = ledger.status;
    return Object.freeze({
      ...processLocal,
      quarantined: processLocal.quarantined || durable.defaultLocked || durable.globalUnknown || durable.unresolvedIntentCount > 0,
      blockedScopeCount: Math.max(processLocal.blockedScopeCount ?? 0, durable.legacyBlockedScopeCount + durable.quarantinedScopeCount),
      unidentifiedFailure: processLocal.unidentifiedFailure || durable.globalUnknown,
      capacityExceeded: processLocal.capacityExceeded,
      automaticRecoveryAllowed: false,
      scope: 'persistent_ledger_and_bridge_process',
      persistentAcrossServerRestart: durable.persistentAcrossRestart,
      ledger: durable,
    });
  };

  return Object.freeze({
    get status() { return ledger.status; },
    probeScope,
    admitCurrentTestScope,
    assertDispatch,
    recordReceipt,
    recordException,
    runTool,
    combinedStatus,
    get latestProbe() { return lastProbe; },
  });
}
