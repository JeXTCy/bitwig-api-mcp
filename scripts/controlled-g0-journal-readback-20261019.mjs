// Offline transcript replay. A consistent file is not live Bitwig provenance.
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { createControlledG0Assessment } from './controlled-g0-assessment-20261019.mjs';
import { controlledG0Requests } from './check-controlled-g0-plan-20261019.mjs';
import { readControlledG0Journal } from './controlled-g0-attempt-journal-20261019.mjs';
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const need = (value, code) => { if (!value) throw Error(code); };
const keys = (value, expected) => value && typeof value === 'object' && !Array.isArray(value) &&
  isDeepStrictEqual(Object.keys(value).sort(), [...expected].sort());

export function assessControlledG0JournalRecords(plan, journal) {
  // This also rejects absent genuine readiness before evaluating any transcript.
  const snapshot = structuredClone(plan), assessment = createControlledG0Assessment(snapshot);
  const header = journal?.header, metadata = header?.metadata, target = snapshot.controlledHostStartTarget;
  need(keys(header, ['type', 'formatVersion', 'attemptId', 'metadata', 'nativeG0Passed', 'writeAuthorizationGranted']) &&
    header.type === 'attempt_reserved' && header.formatVersion === 1 &&
    typeof header.attemptId === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(header.attemptId) &&
    header.nativeG0Passed === false && header.writeAuthorizationGranted === false, 'G0_READBACK_HEADER_INVALID');
  need(isDeepStrictEqual(metadata, { buildId: snapshot.candidateBuildId, projectName: target.expectedProjectName,
    planObjectSha256: hash(snapshot), preparedFileSha256: target.sha256 }), 'G0_READBACK_PLAN_OR_TARGET_MISMATCH');
  const requests = controlledG0Requests(), records = journal.records;
  need(Array.isArray(records) && records.length === requests.length * 3 + 1 && !records.some(r => r?.type === 'held'), 'G0_READBACK_NOT_COMPLETED');
  for (let i = 0; i < requests.length; i++) {
    const [reserved, response, sample] = records.slice(i * 3, i * 3 + 3), ordinal = i + 1;
    need(keys(reserved, ['type', 'ordinal', 'request', 'healthBefore']) && reserved.type === 'request_reserved' && reserved.ordinal === ordinal &&
      keys(response, ['type', 'ordinal', 'requestId']) && response.type === 'response_checked' && response.ordinal === ordinal &&
      keys(sample, ['type', 'ordinal', 'request', 'response', 'healthBefore', 'healthAfter']) && sample.type === 'sample_accepted' && sample.ordinal === ordinal,
    'G0_READBACK_RECORD_SEQUENCE_INVALID');
    need(isDeepStrictEqual(reserved.request, requests[i]) && isDeepStrictEqual(sample.request, requests[i]) &&
      isDeepStrictEqual(reserved.healthBefore, sample.healthBefore) && keys(sample.response, ['structuredContent']) &&
      response.requestId === sample.response.structuredContent?.requestId, 'G0_READBACK_WITNESS_DISAGREES');
    try { assessment.accept(sample); } catch { throw Error('G0_READBACK_SAMPLE_REJECTED'); }
  }
  const end = records.at(-1), summary = assessment.finish();
  need(keys(end, ['type', 'summary']) && end.type === 'completed' && isDeepStrictEqual(end.summary, summary), 'G0_READBACK_COMPLETION_DISAGREES');
  return { status: 'G0_COMPLETE_RECORD_SEQUENCE_REASSESSED', samples: requests.length, attemptId: header.attemptId,
    planObjectSha256: metadata.planObjectSha256, transcriptConsistent: true,
    byteChainVerified: false, journalReadbackVerified: false, nativeProvenanceVerified: false,
    nativeG0Passed: false, writeAuthorizationGranted: false, activeProjectFileVerified: false, atomicSnapshot: false };
}

export async function verifyControlledG0Journal(directory, plan) {
  // Validate the plan before even opening the local file. Never repair it.
  createControlledG0Assessment(structuredClone(plan));
  const journal = await readControlledG0Journal(directory);
  const result = assessControlledG0JournalRecords(plan, journal);
  return { ...result, status: 'G0_DURABLE_FILE_SEQUENCE_AND_BYTE_CHAIN_REASSESSED',
    byteChainVerified: true, journalReadbackVerified: true, lastRecordSha256: journal.lastSha256 };
}
