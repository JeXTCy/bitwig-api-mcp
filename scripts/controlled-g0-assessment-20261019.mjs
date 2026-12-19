// Pure incremental transcript assessment. No provider, file, network or cleanup IO.
import { isDeepStrictEqual } from 'node:util';
import { assertControlledHostPlan, controlledBuildId } from './controlled-host-scope-20261019.mjs';
import { validateControlledG0Plan } from './check-controlled-g0-plan-20261019.mjs';
class G0AssessmentError extends Error {}
export const controlledG0AssessmentErrorCode = error => error instanceof G0AssessmentError ? error.message : 'G0_ASSESSMENT_INVALID';
const need = (condition, code) => { if (!condition) throw new G0AssessmentError(code); };
const text = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 32768;
const integer = value => Number.isSafeInteger(value) && value >= 0;
const uuid = value => typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value);
function unknown(r) {
  if (!r || typeof r !== 'object') return false;
  return Object.hasOwn(r, 'executed') && typeof r.executed !== 'boolean' ||
    ['executionUnknown', 'guardExecutionUnknown', 'getterExecutionUnknown', 'executionUncertain', 'writesUncertainUntilReload'].some(k => Object.hasOwn(r, k) && (typeof r[k] !== 'boolean' || r[k] === true)) ||
    r.state === 'EXECUTION_UNKNOWN' || r.nativeCallEvidence?.untrackedMutationPossible === true ||
    ['runtime', 'bindingContextReadEvidence', 'getterReadEvidence'].some(k => Object.hasOwn(r, k) && (!r[k] || typeof r[k] !== 'object' || Array.isArray(r[k]) || unknown(r[k])));
}
export function createControlledG0Assessment(plan) {
  const target = assertControlledHostPlan(plan);
  const projectName = target.expectedProjectName;
  const requests = structuredClone(validateControlledG0Plan(plan));
  let index = 0, held = false, binding = null, rootId = null, cursorId = null, bankChecked = false;
  let phase = 'IDLE', pendingResponseId = null;
  const first = new Map(), responseIds = new Set();
  function health(h) {
    need(h?.ok === true && h.bitwigConnected === true && h.buildMatches === true, 'G0_CONNECTION_NOT_CONFIRMED');
    need(h.state?.buildId === controlledBuildId && h.state.projectName === projectName && uuid(h.state.extensionInstanceId), 'G0_HEALTH_IDENTITY_MISMATCH');
    const life = h.bridgeLifecycle, safety = h.nativeSafety;
    need(h.pendingCommands === 0 && life?.connected === true && life.pending === 0 && integer(life.generation) && life.generation > 0 && integer(life.scopeGeneration), 'G0_LIFECYCLE_NOT_IDLE');
    need(safety?.quarantined === false && safety.unidentifiedFailure === false && safety.capacityExceeded === false && safety.blockedScopeCount === 0, 'G0_NATIVE_SCOPE_NOT_CLEAR');
    const observed = [h.state.buildId, h.state.extensionInstanceId, life.generation, life.scopeGeneration];
    if (binding === null) binding = observed;
    else need(isDeepStrictEqual(binding, observed), 'G0_INSTANCE_OR_EPOCH_CHANGED');
  }
  function read(request, r) {
    const path = request.arguments.path;
    need(r.success === true && r.verified === true && r.target === path && text(r.context) && integer(r.observedRevision) && r.observedRevision > 0, 'G0_GETTER_WITNESS_INCOMPLETE');
    if (path === 'application.projectName') need(r.value === projectName, 'G0_PROJECT_MISMATCH');
    else if (path.endsWith('.exists')) need(r.value === true, 'G0_TARGET_NOT_PRESENT');
    else if (path.endsWith('.channelId')) {
      need(text(r.value), 'G0_ID_MISSING');
      if (path === 'project.getRootTrackGroup.channelId') rootId ??= r.value;
      else cursorId ??= r.value;
    } else if (path.startsWith('transport.')) need(r.value === false, 'G0_TRANSPORT_ACTIVE_OR_UNKNOWN');
    else need(typeof r.value === 'boolean', 'G0_CURSOR_SAFETY_UNKNOWN');
    const witness = { value: r.value, revision: r.observedRevision, context: r.context };
    if (first.has(path)) need(isDeepStrictEqual(first.get(path), witness), 'G0_GETTER_VALUE_REVISION_OR_CONTEXT_CHANGED');
    else first.set(path, structuredClone(witness));
  }
  function capabilities(r) {
    const runtime = r.runtime, page = runtime?.data?.bindingPage;
    need(r.success === true && r.inventoryVerifiedFromLocalDocumentation === true && r.bitwigConnected === true, 'G0_LOCAL_CAPABILITIES_NOT_CONFIRMED');
    need(runtime?.success === true && runtime.verified === true && runtime.executed === false && runtime.state === 'OBSERVED_BINDING_REGISTRY' &&
      runtime.data?.apiVersion === 25 && runtime.data.registrySnapshotScoped === true && page?.prefix === 'transport' && page.offset === 0 && page.limit === 2 &&
      Array.isArray(page.bindings) && integer(page.totalBindings) && integer(page.returnedBindings) && page.totalBindings >= page.returnedBindings &&
      page.returnedBindings === page.bindings.length && page.bindings.length > 0 && page.bindings.length <= 2 &&
      page.bindings.some(b => b.handle === 'transport' && b.bindingRegistered === true && b.scopeAvailableAtRead === true && b.exists === true &&
        Array.isArray(b.publicInterfaces) && b.publicInterfaces.includes('com.bitwig.extension.controller.api.Transport')), 'G0_NATIVE_CAPABILITIES_NOT_CONFIRMED');
  }
  function window(r) {
    const a = r.actual;
    need(r.success === true && r.verified === true && r.executed === false && r.action === 'state' && r.scope === 'tracks' &&
      r.rowFreshnessMode === 'stableGetters' && r.rowGetterFreshnessVerified === true && r.trackDetailValuesVerified === true &&
      r.newWindowItemsVerified === true && integer(r.getterPasses) && r.getterPasses >= 2, 'G0_BANK_GETTERS_NOT_CONFIRMED');
    need(a?.project === projectName && a.projectRootId === rootId && a.buildId === binding[0] && a.extensionInstanceId === binding[1], 'G0_BANK_IDENTITY_MISMATCH');
    need(a.scope === 'tracks' && a.profile === 'track' && a.exists === true && a.itemsIncluded === true && text(a.context) &&
      integer(a.count) && integer(a.offset) && integer(a.size) && a.size > 0 && a.size <= 256 && a.offset <= a.count && Array.isArray(a.items) &&
      a.items.length === Math.min(a.size, a.count - a.offset), 'G0_BANK_WINDOW_INCOMPLETE');
    need(new Set(a.items.map(row => row.id)).size === a.items.length && a.items.every((row, i) => text(row.id) && row.exists === true && row.windowIndex === i && row.bankIndex === a.offset + i), 'G0_BANK_ROW_IDENTITY_INCOMPLETE');
    const rows = a.items.filter(row => row.id === cursorId);
    need(rows.length === 1 && rows[0].mute === first.get('cursorTrack.mute').value && rows[0].arm === first.get('cursorTrack.arm').value, 'G0_CURSOR_BANK_SAFETY_DISAGREES');
    bankChecked = true;
  }
  function actions(r) {
    need(r.success === true && r.verified === true && r.state === 'TARGET_STATE_READ' && Array.isArray(r.data) && r.data.length > 0 && r.data.length <= 10000 &&
      new Set(r.data.map(a => a.id)).size === r.data.length && r.data.every(a => text(a.id) && typeof a.name === 'string' && typeof a.menu === 'string'), 'G0_ACTION_CATALOG_NOT_CONFIRMED');
  }
  const guarded = fn => (...args) => {
    need(!held, 'G0_ASSESSMENT_HELD');
    try { return fn(...args); }
    catch (error) { held = true; throw new G0AssessmentError(controlledG0AssessmentErrorCode(error)); }
  };
  const begin = guarded(({ request, healthBefore }) => {
        need(phase === 'IDLE', 'G0_ASSESSMENT_PHASE_INVALID');
        need(index < requests.length && isDeepStrictEqual(request, requests[index]), 'G0_REQUEST_SEQUENCE_MISMATCH');
        health(healthBefore);
        phase = 'REQUEST_BEGUN';
  });
  const observeResponse = guarded(response => {
        need(phase === 'REQUEST_BEGUN', 'G0_ASSESSMENT_PHASE_INVALID');
        need(response && (!Object.hasOwn(response, 'isError') || response.isError === false) && response.structuredContent && !unknown(response.structuredContent), 'G0_RESPONSE_UNKNOWN_OR_INVALID');
        const r = response.structuredContent, request = requests[index];
        need(uuid(r.requestId) && !responseIds.has(r.requestId.toLowerCase()), 'G0_RESPONSE_ID_MISSING_OR_REUSED');
        if (request.name === 'bitwig_api_read') read(request, r);
        else if (request.name === 'bitwig_get_capabilities') capabilities(r);
        else if (request.name === 'bitwig_get_track_bank_window') window(r);
        else actions(r);
        pendingResponseId = r.requestId.toLowerCase();
        phase = 'RESPONSE_CONFIRMED';
  });
  const complete = guarded(healthAfter => {
        need(phase === 'RESPONSE_CONFIRMED', 'G0_ASSESSMENT_PHASE_INVALID');
        health(healthAfter);
        responseIds.add(pendingResponseId);
        pendingResponseId = null;
        index++;
        phase = 'IDLE';
        return { acceptedSamples: index, complete: index === requests.length, nativeG0Passed: false, writeAuthorizationGranted: false };
  });
  return {
    begin, observeResponse, complete,
    accept({ request, response, healthBefore, healthAfter }) {
      begin({ request, healthBefore }); observeResponse(response); return complete(healthAfter);
    },
    finish() {
      need(!held, 'G0_ASSESSMENT_HELD');
      if (phase !== 'IDLE' || index !== requests.length || !bankChecked) { held = true; throw new G0AssessmentError('G0_TRANSCRIPT_INCOMPLETE'); }
      return { acceptedBoundedTranscript: true, samples: index, instanceAndEpochStable: true, sampledRootStable: true,
        cursorBankSafetyMatches: true, nativeG0Passed: false, writeAuthorizationGranted: false,
        activeProjectFileVerified: false, completeTrackInventoryVerified: false, atomicSnapshot: false };
    },
    get status() { return { acceptedSamples: index, held, phase, complete: !held && index === requests.length, nativeG0Passed: false, writeAuthorizationGranted: false }; }
  };
}
