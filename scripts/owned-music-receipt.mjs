// Receipt policy for the bounded music fixture; does not relax Save or native guards.
// The cc53b7 note operations report a documented instrumentation gap even after
// two independent native getter ticks. Keep that gap visible; it is not proof
// of complete mutation tracking or persistence.
export function assessOwnedMusicReceipt(response, { tool, args }) {
  const r = response?.structuredContent, allowedTelemetry = new Set();
  if (tool === 'bitwig_batch' && args?.steps?.length === 1 && r?.receipts?.length === 1) {
    const requested = args.steps[0], receipt = r.receipts[0], note = receipt.result, telemetry = note?.nativeCallEvidence;
    if (['bitwig_set_notes','bitwig_edit_notes'].includes(requested.tool) && receipt.tool === requested.tool &&
        note.success === true && note.verified === true && note.executed === true && note.state === 'TARGET_STATE_VERIFIED' &&
        note.contextUnchanged === true && Number.isSafeInteger(note.matchingReadTicks) && note.matchingReadTicks >= 2 &&
        note.verificationSource === 'public_getters_two_later_controller_ticks' &&
        telemetry?.available === true && telemetry.coverage === 'instrumented_public_api_calls_only' &&
        telemetry.entered === 0 && telemetry.returned === 0 && telemetry.effectsTruncated === false &&
        telemetry.untrackedMutationPossible === true && Array.isArray(telemetry.effects) && telemetry.effects.length === 0) allowedTelemetry.add(telemetry);
  }
  const uncertain = v => v && typeof v === 'object' && (
    Object.hasOwn(v, 'executed') && typeof v.executed !== 'boolean' ||
    ['executionUnknown','guardExecutionUnknown','getterExecutionUnknown','executionUncertain','writesUncertainUntilReload'].some(k => Object.hasOwn(v, k) && v[k] !== false) ||
    ['EXECUTION_UNKNOWN','GUARD_READ_UNKNOWN','READBACK_MISMATCH'].includes(v.state) ||
    v.nativeCallEvidence?.untrackedMutationPossible === true && !allowedTelemetry.has(v.nativeCallEvidence) ||
    Object.values(v).some(uncertain)
  );
  const anyUncertainty = Boolean(uncertain(r));
  return { responseReceived: true, acceptedForIndependentTargetComparison: response?.isError !== true && r?.success === true && !anyUncertainty,
    anyUncertaintyReported: anyUncertainty, documentedNoteInstrumentationGap: allowedTelemetry.size === 1,
    completeMutationTrackingVerified: false, independentHarnessReadbackRequired: true, persistenceVerified: false,
    resultVerifiedReported: r?.verified === true, topLevelExecutedReported: typeof r?.executed === 'boolean' ? r.executed : null };
}
