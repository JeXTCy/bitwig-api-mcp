import assert from 'node:assert/strict';
import {
  adaptLegacyOpenCodeSlimA1Decision,
  legacyOpenCodeSlimA1RemainingTtlMs
} from '../src/opencode-slim-live-a1-adapter.mjs';

const FULL_LEGACY_WRITE_SCOPE = Object.freeze([
  'bitwig_create_track',
  'bitwig_insert_device',
  'bitwig_create_scene',
  'bitwig_create_note_clip',
  'bitwig_set_notes',
  'bitwig_edit_notes',
  'bitwig_create_cue_marker'
]);

export function adaptNarrowLegacyOpenCodeSlimA1Decision(legacyDecision, { sourceSha256, now = Date.now() } = {}) {
  assert.ok(legacyDecision?.approvedTools && Array.isArray(legacyDecision.approvedTools.write),
    'LIVE_SESSION_LEGACY_A1_WRITE_TOOLS_INVALID');
  const approvedWrites = [...legacyDecision.approvedTools.write];
  assert.ok(approvedWrites.length >= 1 && approvedWrites.length <= FULL_LEGACY_WRITE_SCOPE.length,
    'LIVE_SESSION_LEGACY_A1_WRITE_SCOPE_MISMATCH');
  assert.equal(new Set(approvedWrites).size, approvedWrites.length,
    'LIVE_SESSION_LEGACY_A1_WRITE_SCOPE_MISMATCH');
  assert.equal(approvedWrites.every(name => FULL_LEGACY_WRITE_SCOPE.includes(name)), true,
    'LIVE_SESSION_LEGACY_A1_WRITE_SCOPE_MISMATCH');

  const prohibitedOperations = legacyDecision.executionStatus?.prohibitedOperations;
  assert.ok(Array.isArray(prohibitedOperations), 'LIVE_SESSION_LEGACY_A1_RESTRICTIONS_MISMATCH');
  assert.equal(approvedWrites.some(name => prohibitedOperations.includes(name)), false,
    'LIVE_SESSION_A1_APPROVAL_CONFLICTS_WITH_DENIAL');

  // The legacy adapter validates the original six-tool envelope. Validate that envelope,
  // then carry only the direct user's narrower write set into the live issuer.
  const validationDecision = {
    ...legacyDecision,
    approvedTools: {
      ...legacyDecision.approvedTools,
      write: [...FULL_LEGACY_WRITE_SCOPE]
    },
    executionStatus: {
      ...legacyDecision.executionStatus,
      prohibitedOperations: prohibitedOperations.filter(name => !FULL_LEGACY_WRITE_SCOPE.includes(name))
    }
  };
  const validated = adaptLegacyOpenCodeSlimA1Decision(validationDecision, { sourceSha256 });
  const ttlMs = legacyOpenCodeSlimA1RemainingTtlMs(legacyDecision, now);
  return Object.freeze({
    decision: Object.freeze({
      ...validated,
      approvedTools: Object.freeze({
        ...validated.approvedTools,
        write: Object.freeze(approvedWrites)
      }),
      explicitlyNotApproved: Object.freeze([...prohibitedOperations]),
      executionStatus: Object.freeze({
        ...validated.executionStatus,
        ...legacyDecision.executionStatus,
        prohibitedOperations: Object.freeze([...prohibitedOperations])
      })
    }),
    ttlMs
  });
}
