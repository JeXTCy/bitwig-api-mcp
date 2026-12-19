import assert from 'node:assert/strict';

// This reconciles only the concrete, already recorded validator error. It never
// clears a native UNKNOWN, retries a write, or certifies a fresh application state.
export function assessRecordedP3(rows) {
  assert.equal(rows.at(-1)?.type, 'held');
  assert.equal(rows.some(r => r.type === 'unconfirmed_receipt'), false);
  const requests = rows.filter(r => r.type === 'request_reserved');
  const responses = rows.filter(r => r.type === 'response_received');
  assert.equal(requests.length, 18);
  assert.equal(responses.length, requests.length);
  for (let i = 0; i < requests.length; i++) {
    assert.equal(requests[i].ordinal, i + 1);
    assert.equal(responses[i].ordinal, i + 1);
    assert.equal(responses[i].result.success, true);
    assert.equal(responses[i].result.verified, true);
    const unsafe = v => v && typeof v === 'object' && (v.executed === null ||
      ['executionUnknown', 'guardExecutionUnknown', 'getterExecutionUnknown', 'executionUncertain', 'writesUncertainUntilReload'].some(k => Object.hasOwn(v, k) && v[k] !== false) ||
      ['EXECUTION_UNKNOWN', 'READBACK_MISMATCH'].includes(v.state) || Object.values(v).some(unsafe));
    assert.equal(Boolean(unsafe(responses[i].result)), false);
  }
  const writes = requests.filter(r => r.semanticWrite);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].ordinal, 17);
  assert.equal(writes[0].tool, 'bitwig_batch');
  assert.equal(writes[0].arguments.steps.length, 1);
  const step = writes[0].arguments.steps[0];
  assert.equal(step.tool, 'bitwig_insert_device');
  assert.equal(step.arguments.expectedDeviceName, 'Polysynth');
  const batch = responses[16].result;
  assert.equal(batch.state, 'BATCH_TARGETS_VERIFIED');
  assert.equal(batch.receipts.length, 1);
  const insert = batch.receipts[0].result;
  assert.equal(insert.state, 'TARGET_STATE_VERIFIED');
  assert.equal(insert.executed, true);
  assert.equal(insert.beforeCount, 0);
  assert.equal(insert.actualCount, 1);
  assert.equal(insert.verificationScope, 'two_later_chain_inventories_exact_append_labels');
  assert.equal(insert.trackId, step.arguments.track.id);
  assert.equal(responses[17].result.trackId, insert.trackId);
  assert.equal(responses[17].result.count, 1);
  const device = responses[17].result.devices[0];
  assert.equal(device.id, insert.device.id);
  assert.equal(device.name, 'Polysynth');
  assert.equal(device.type, 'instrument');
  assert.equal(insert.device.type, 'instrument');
  return {
    status: 'RECORDED_P3_LOCAL_VALIDATOR_CASE_MISMATCH_NATIVE_INSERT_CONFIRMED',
    localExpectedIncorrect: 'Instrument', nativeObserved: 'instrument',
    trackId: insert.trackId, deviceId: device.id, semanticWrites: 1,
    nativeInsertionVerifiedFromRecordedReceipts: true, nativeUnknownFound: false,
    heldJournalPreserved: true, freshNativeStateVerified: false,
    retryInsertionAllowed: false, cleanupAllowedByThisAssessment: false,
    nextSafeStep: 'Separate read-only reconciliation with fresh identity and lifecycle guards; never replay insert.'
  };
}
