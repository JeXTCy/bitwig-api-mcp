// Pure structural gates for a future, separate V2 lifecycle entry. No IO,
// process action, provider request or new permission is performed here.
import assert from 'node:assert/strict';
import { assertControlledHostPlan } from './controlled-host-scope-20261019.mjs';
import { checkControlledG0OpenWitness } from './controlled-g0-session-runner-20261019.mjs';

export const reopenV2RequiredSources = Object.freeze([
  'scripts/run-cc53b7-reopen-readonly-host-v2-20261019.mjs',
  'scripts/cc53b7-reopen-readonly-policy-v2-20261019.mjs',
  'scripts/cc53b7-reopen-readonly-policy-20261019.mjs',
  'scripts/cc53b7-reopen-v2-readiness-20261019.mjs',
  'scripts/check-controlled-g0-entry-sources-20261019.mjs'
]);

export function validateReopenV2Readiness(plan, checkpoint, now = Date.now()) {
  assert.equal(plan?.mode, 'EXPLICIT_NEW_READ_ONLY_HOST_AFTER_OWN_SAVED_REOPEN', 'V2_READ_ONLY_MODE_REQUIRED');
  const target = assertControlledHostPlan(plan);
  // Current held scopes cannot be cleared by a fresh file, a passing test or
  // a new bootstrap. Resolution belongs to the separately documented workflow.
  assert.equal(checkpoint?.currentScopeHeld, false, 'V2_PRIOR_NATIVE_SCOPE_STILL_HELD');
  assert.equal(checkpoint.nativeActionsAllowedByCurrentDecision, true, 'V2_CURRENT_TEST_AUTHORITY_MISSING');
  assert.equal(checkpoint.candidateBuildId, plan.candidateBuildId, 'V2_CURRENT_BUILD_MISMATCH');
  assert.ok(Array.isArray(plan.sources), 'V2_SOURCE_MANIFEST_REQUIRED');
  assert.deepEqual(plan.sources.map(x => x.path).sort(), [...reopenV2RequiredSources].sort(), 'V2_COMPLETE_EXACT_SOURCE_SET_REQUIRED');
  assert.equal(new Set(plan.sources.map(x => x.path)).size, reopenV2RequiredSources.length, 'V2_DUPLICATE_SOURCE');
  for (const source of plan.sources) assert.match(source.sha256 ?? '', /^[a-f0-9]{64}$/, 'V2_SOURCE_DIGEST_REQUIRED');
  // Reuse the already tested agent/human witness policy. In particular,
  // future timestamps, personal tabs and an unconfirmed Open are rejected.
  const open = checkControlledG0OpenWitness(plan, plan.uiOpenWitness, plan.currentHostReceipt, now);
  return {
    status: 'V2_READINESS_STRUCTURE_VALIDATED_NOT_NATIVE_ACCEPTED', target,
    ...open, priorScopeResolutionProvenByThisFunction: false,
    nativePermissionGrantedByThisFunction: false, nativeG0Passed: false,
    providerCalls: 0, processActions: 0
  };
}
