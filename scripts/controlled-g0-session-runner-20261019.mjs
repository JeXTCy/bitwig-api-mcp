// Composes existing G0 pieces. No implicit IO or authorization from filenames.
import { assertControlledHostPlan } from './controlled-host-scope-20261019.mjs';
import { collectControlledG0 } from './controlled-g0-collector-20261019.mjs';
export function checkControlledG0OpenWitness(plan, witness, host, now = Date.now()) {
  const target = assertControlledHostPlan(plan);
  const need = (condition, code) => { if (!condition) throw Error(code); };
  const observed = typeof witness?.observedAt === 'string' ? Date.parse(witness.observedAt) : NaN;
  need(Number.isSafeInteger(now) && Number.isFinite(observed) && observed <= now && now - observed <= 1800000,
    'G0_OWN_TEST_OPEN_WITNESS_MISSING_OR_STALE');
  const human = witness.source === 'DIRECT_HUMAN_MESSAGE_IN_CURRENT_CHAT' && witness.decision === 'ONLY_PREPARED_OWN_TEST_OPEN';
  const agent = witness.source === 'AGENT_COMPUTER_USE_WINDOW_OBSERVATION' && witness.decision === 'PREPARED_OWN_TEST_ACTIVE_NO_PERSONAL_TABS' &&
    witness.openDialogFileValue === target.file && witness.openActionConfirmed === true &&
    witness.observedWindowTitle === 'Bitwig Studio - ' + target.expectedProjectName &&
    witness.observedApp === 'process:C:\\Program Files\\Bitwig Studio\\bin\\BitwigStudioApp.exe' &&
    Array.isArray(witness.visibleProjectTabs) && witness.visibleProjectTabs.includes(target.expectedProjectName) &&
    witness.visibleProjectTabs.length > 0 && witness.visibleProjectTabs.every(x => typeof x === 'string' && /^MCP TEST [^\r\n]{1,200}$/.test(x));
  need((human || agent) &&
    witness.personalProjectsOpen === false && witness.expectedProjectName === target.expectedProjectName &&
    witness.file === target.file && witness.sha256 === target.sha256, 'G0_OWN_TEST_OPEN_WITNESS_NOT_CONFIRMED');
  need(host?.status === 'OWN_PROCESS_LISTENER_HTTP_BUILD_VERIFIED_NATIVE_G0_PENDING' && host.identityAndHttpVerified === true &&
    host.candidateBuildId === plan.candidateBuildId && Number.isSafeInteger(host.pid) && host.pid > 0 &&
    typeof host.processStartedAt === 'string' && Number.isFinite(Date.parse(host.processStartedAt)) &&
    witness.hostPid === host.pid && witness.hostStartedAt === host.processStartedAt, 'G0_OWN_HOST_RECEIPT_MISMATCH');
  return { openWitnessSource: witness.source, humanReportedOwnFile: human, humanReportedNoPersonalTabs: human,
    agentObservedOwnFile: agent, agentObservedNoPersonalTabs: agent, hostPid: host.pid,
    activeFileIndependentlyVerified: false, nativePermissionGrantedByThisFunction: false };
}
export async function runControlledG0Session({ plan, witness, host, now, adapters, reserveJournal, verifyJournal, verifyFilesAfter, signal }) {
  const snapshot = structuredClone(plan);
  const openEvidence = checkControlledG0OpenWitness(snapshot, witness, host, now);
  if (typeof verifyJournal !== 'function' || typeof verifyFilesAfter !== 'function') throw Error('G0_SESSION_READBACK_CALLBACKS_REQUIRED');
  const collected = await collectControlledG0({ plan: snapshot, adapters, reserveJournal, signal });
  if (collected.held) return { ...collected, boundedTranscriptIndependentlyReadBack: false };
  // Only local file reads may happen after collection. No extra native request.
  try {
    const replay = await verifyJournal(snapshot);
    if (replay?.journalReadbackVerified !== true || replay.byteChainVerified !== true || replay.transcriptConsistent !== true ||
      replay.samples !== 25 || replay.nativeG0Passed !== false || replay.writeAuthorizationGranted !== false ||
      collected.submittedToolRequests !== 25 || collected.durablyRecordedSamples !== 25) throw Error('INVALID_REPLAY');
    if (await verifyFilesAfter() !== true) throw Error('FILE_CHANGED');
    return { ...collected, status: 'G0_BOUNDED_READS_COLLECTED_AND_FILE_REASSESSED', journalReadbackVerified: true,
      boundedTranscriptIndependentlyReadBack: true, ...openEvidence, nativeProvenanceVerifiedByRunner: false,
      activeFileIndependentlyVerified: false, nativeG0Passed: false, writeAuthorizationGranted: false };
  } catch {
    return { ...collected, status: 'G0_SESSION_FINAL_FILE_EVIDENCE_HELD', held: true, code: 'G0_FINAL_FILE_EVIDENCE_NOT_CONFIRMED',
      journalReadbackVerified: false, boundedTranscriptIndependentlyReadBack: false, nativeG0Passed: false, writeAuthorizationGranted: false };
  }
}
