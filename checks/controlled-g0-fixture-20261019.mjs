import { readFile } from 'node:fs/promises';
import { controlledG0Requests } from '../scripts/check-controlled-g0-plan-20261019.mjs';
import { controlledBuildId } from '../scripts/controlled-host-scope-20261019.mjs';
export const planBytes = await readFile(new URL('../docs/MUSIC_MVP_NATIVE_ACCEPTANCE_PLAN_20261018.json', import.meta.url));
export const currentPlan = JSON.parse(planBytes.toString('utf8').replace(/^\uFEFF/, ''));
// A denied RAM-only fixture remains testable after genuine consent changes.
// Never rewrite the actual authorization plan to create a negative test.
export const deniedPlan = structuredClone(currentPlan);
Object.assign(deniedPlan, { personalWorkReadyConfirmed: false, nativeActionsAllowed: false, userDecision: 'CONDITIONAL_NATIVE_RELEASE_PENDING_READY_CONFIRMATION' });
const project = 'MCP TEST SYNTHETIC G0 ONLY';
const instance = '10000000-0000-4000-8000-000000000001';
export function readyPlan() {
  const plan = structuredClone(currentPlan);
  Object.assign(plan, { personalWorkReadyConfirmed: true, nativeActionsAllowed: true, userDecision: 'CONDITIONAL_NATIVE_RELEASE_READY_CONFIRMED' });
  plan.controlledHostStartTarget = { expectedProjectName: project, file: 'C:/synthetic-fixture/never-opened.bwproject', sha256: 'a'.repeat(64) };
  return plan;
}
export function health() {
  return { ok: true, bitwigConnected: true, buildMatches: true, pendingCommands: 0,
    state: { buildId: controlledBuildId, projectName: project, extensionInstanceId: instance },
    bridgeLifecycle: { generation: 1, scopeGeneration: 0, connected: true, pending: 0 },
    nativeSafety: { quarantined: false, unidentifiedFailure: false, capacityExceeded: false, blockedScopeCount: 0 } };
}
export function frames() {
  const values = { 'project.getRootTrackGroup.exists': true, 'application.projectName': project, 'project.getRootTrackGroup.channelId': 'synthetic-root',
    'transport.isPlaying': false, 'transport.isArrangerRecordEnabled': false, 'transport.isArrangerAutomationWriteEnabled': false, 'transport.isClipLauncherAutomationWriteEnabled': false,
    'cursorTrack.exists': true, 'cursorTrack.channelId': 'synthetic-track', 'cursorTrack.mute': true, 'cursorTrack.arm': false };
  return controlledG0Requests().map((request, index) => {
    let r;
    if (request.name === 'bitwig_api_read') r = { success: true, verified: true, executed: true, executionUnknown: false, target: request.arguments.path, context: 'synthetic-stable-context', observedRevision: 1, value: values[request.arguments.path] };
    if (request.name === 'bitwig_get_capabilities') r = { success: true, verified: false, inventoryVerifiedFromLocalDocumentation: true, bitwigConnected: true,
      runtime: { success: true, verified: true, executed: false, state: 'OBSERVED_BINDING_REGISTRY', data: { apiVersion: 25, registrySnapshotScoped: true, bindingPage: { prefix: 'transport', offset: 0, limit: 2, totalBindings: 1, returnedBindings: 1, bindings: [{ handle: 'transport', bindingRegistered: true, scopeAvailableAtRead: true, exists: true, publicInterfaces: ['com.bitwig.extension.controller.api.Transport'] }] } } } };
    if (request.name === 'bitwig_get_track_bank_window') r = { success: true, verified: true, executed: false, action: 'state', scope: 'tracks', getterPasses: 2, rowFreshnessMode: 'stableGetters', rowGetterFreshnessVerified: true, trackDetailValuesVerified: true, newWindowItemsVerified: true,
      actual: { project, projectRootId: 'synthetic-root', buildId: controlledBuildId, extensionInstanceId: instance, scope: 'tracks', profile: 'track', exists: true, itemsIncluded: true, context: 'synthetic-bank-context', count: 1, offset: 0, size: 16, items: [{ id: 'synthetic-track', exists: true, bankIndex: 0, windowIndex: 0, mute: true, arm: false }] } };
    if (request.name === 'bitwig_list_actions') r = { success: true, verified: true, state: 'TARGET_STATE_READ', data: [{ id: 'synthetic-read-only-catalog', name: 'Synthetic', menu: '' }] };
    r.requestId = '30000000-0000-4000-8000-' + index.toString(16).padStart(12, '0');
    return { request, response: { structuredContent: r }, healthBefore: health(), healthAfter: health() };
  });
}
