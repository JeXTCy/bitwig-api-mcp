// Dependency-injected coordinator only. No default transport, endpoint or CLI.
import { createHash } from 'node:crypto';
import { createControlledG0Assessment, controlledG0AssessmentErrorCode } from './controlled-g0-assessment-20261019.mjs';
import { controlledG0Requests } from './check-controlled-g0-plan-20261019.mjs';
export async function collectControlledG0({ plan, adapters, reserveJournal, signal }) {
  const snapshot = structuredClone(plan);
  const assessment = createControlledG0Assessment(snapshot); // Before any callback or file reservation.
  if (typeof adapters?.health !== 'function' || typeof adapters?.callTool !== 'function' || typeof reserveJournal !== 'function') throw Error('G0_COLLECTOR_ADAPTERS_REQUIRED');
  if (signal?.aborted) throw Error('G0_COLLECTOR_CANCELLED');
  let journal = null, phase = 'RESERVATION', submitted = 0, recordedSamples = 0, held = false, code = null, summary = null;
  const cancelled = () => { if (signal?.aborted) { phase = 'CANCELLED'; throw Error('G0_COLLECTOR_CANCELLED'); } };
  try {
    journal = await reserveJournal({ buildId: snapshot.candidateBuildId, projectName: snapshot.controlledHostStartTarget.expectedProjectName,
      preparedFileSha256: snapshot.controlledHostStartTarget.sha256,
      planObjectSha256: createHash('sha256').update(JSON.stringify(snapshot)).digest('hex') });
    if (typeof journal?.record !== 'function' || typeof journal?.close !== 'function') throw Error('G0_COLLECTOR_JOURNAL_REQUIRED');
    for (const request of controlledG0Requests()) {
      cancelled(); phase = 'HEALTH_BEFORE'; const healthBefore = structuredClone(await adapters.health({ signal }));
      phase = 'BEGIN_ASSESSMENT'; assessment.begin({ request, healthBefore });
      phase = 'JOURNAL_REQUEST'; await journal.record({ type: 'request_reserved', ordinal: submitted + 1, request, healthBefore: journalHealth(healthBefore) });
      cancelled(); phase = 'TOOL_CALL'; submitted++; const response = structuredClone(await adapters.callTool(structuredClone(request), { signal }));
      phase = 'RESPONSE_ASSESSMENT'; assessment.observeResponse(response);
      phase = 'JOURNAL_RESPONSE'; await journal.record({ type: 'response_checked', ordinal: submitted, requestId: response.structuredContent.requestId });
      cancelled(); phase = 'HEALTH_AFTER'; const healthAfter = structuredClone(await adapters.health({ signal }));
      phase = 'COMPLETE_ASSESSMENT'; assessment.complete(healthAfter);
      // Raw payload is persisted only after the post-call own-scope check.
      phase = 'JOURNAL_SAMPLE'; await journal.record({ type: 'sample_accepted', ordinal: submitted, request,
        response: { structuredContent: response.structuredContent }, healthBefore: journalHealth(healthBefore), healthAfter: journalHealth(healthAfter) });
      recordedSamples++;
    }
    cancelled(); phase = 'FINISH_ASSESSMENT'; summary = assessment.finish();
    phase = 'JOURNAL_COMPLETED'; await journal.record({ type: 'completed', summary });
  } catch (error) {
    held = true;
    code = phase === 'CANCELLED' ? 'G0_COLLECTOR_CANCELLED' : phase.endsWith('ASSESSMENT') ? controlledG0AssessmentErrorCode(error) : phase.startsWith('JOURNAL') || phase === 'RESERVATION' ? 'G0_COLLECTOR_JOURNAL_FAILED' : 'G0_COLLECTOR_ADAPTER_FAILED';
    if (!phase.startsWith('JOURNAL') && phase !== 'RESERVATION' && journal && typeof journal.record === 'function') {
      try { await journal.record({ type: 'held', phase, code, submitted, assessedSamples: assessment.status.acceptedSamples, durablyRecordedSamples: recordedSamples, untrustedResponseOmitted: true }); }
      catch { code = 'G0_COLLECTOR_JOURNAL_FAILED'; }
    }
  } finally {
    // Local descriptor closure only. Never call a transport/client cleanup hook.
    if (journal && typeof journal.close === 'function') try { await journal.close(); } catch { held = true; code = 'G0_COLLECTOR_JOURNAL_FAILED'; }
  }
  return { status: held ? 'G0_COLLECTOR_HELD' : 'G0_BOUNDED_TRANSCRIPT_COLLECTED', held, code, submittedToolRequests: submitted,
    acceptedSamples: assessment.status.acceptedSamples, durablyRecordedSamples: recordedSamples, ...(held ? {} : { summary }),
    journalReadbackVerified: false, nativeG0Passed: false, writeAuthorizationGranted: false, automaticRetry: false, remoteCleanupCalled: false };
}
function journalHealth(h) {
  return { ok: h.ok, bitwigConnected: h.bitwigConnected, buildMatches: h.buildMatches, pendingCommands: h.pendingCommands,
    state: { buildId: h.state.buildId, projectName: h.state.projectName, extensionInstanceId: h.state.extensionInstanceId },
    bridgeLifecycle: { generation: h.bridgeLifecycle.generation, scopeGeneration: h.bridgeLifecycle.scopeGeneration, connected: h.bridgeLifecycle.connected, pending: h.bridgeLifecycle.pending },
    nativeSafety: { quarantined: h.nativeSafety.quarantined, unidentifiedFailure: h.nativeSafety.unidentifiedFailure, capacityExceeded: h.nativeSafety.capacityExceeded, blockedScopeCount: h.nativeSafety.blockedScopeCount } };
}
