import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { openNativeScopeQuarantineLedger } from '../src/legacy/native-scope-quarantine-ledger.mjs';

const fail = code => { throw new Error(code); };
const sha256 = value => createHash('sha256').update(value, 'utf8').digest('hex');
const healthResponse = await fetch('http://127.0.0.1:8875/health', { signal: AbortSignal.timeout(5000) }).catch(() => null);
if (!healthResponse?.ok) fail('LEGACY_HEALTH_UNAVAILABLE');
const health = await healthResponse.json().catch(() => null);
const state = health?.state;
if (health?.ok !== true || health.nativeSafety?.quarantined !== true || health.nativeSafety?.unidentifiedFailure !== false || health.nativeSafety?.capacityExceeded !== false || !Number.isSafeInteger(health.nativeSafety?.blockedScopeCount) || health.nativeSafety.blockedScopeCount < 1) fail('LEGACY_QUARANTINE_NOT_MIGRATABLE');
if (health.bitwigConnected !== true || health.buildMatches !== true || state?.apiVersion !== 25 || state?.requiredApiVersion !== 25 || state?.bitwigVersion !== '6.1' || typeof state?.projectName !== 'string' || !state.projectName.trim() || typeof state?.buildId !== 'string' || typeof state?.extensionInstanceId !== 'string') fail('LEGACY_RUNTIME_IDENTITY_UNVERIFIED');

let auditText;
try { auditText = await readFile(resolve('logs/audit.jsonl'), 'utf8'); }
catch { fail('LEGACY_AUDIT_UNAVAILABLE'); }
const events = auditText.split('\n').filter(Boolean).map(line => {
  try { return JSON.parse(line); } catch { return null; }
}).filter(event => event && (event.tool === 'bitwig_get_notes' || event.tool?.startsWith('bitwig_')));
const trigger = events.at(-1);
if (trigger?.tool !== 'bitwig_get_notes' || trigger.state !== 'COMMAND_EXECUTED' || trigger.executed !== true || trigger.verified !== false || trigger.error !== 'VERIFICATION_UNAVAILABLE') fail('LEGACY_QUARANTINE_TRIGGER_NOT_CONFIRMED');

const ledger = await openNativeScopeQuarantineLedger(resolve('logs'), {
  initialize: true,
  legacyProcessHold: {
    buildId: state.buildId,
    extensionInstanceId: state.extensionInstanceId,
    projectNameHash: sha256(state.projectName),
    apiVersion: state.apiVersion,
    bitwigVersion: state.bitwigVersion,
    blockedScopeCount: health.nativeSafety.blockedScopeCount,
    unidentifiedFailure: health.nativeSafety.unidentifiedFailure,
    capacityExceeded: health.nativeSafety.capacityExceeded,
    reasonCode: 'LEGACY_PROCESS_QUARANTINE',
  },
});
try {
  console.log(JSON.stringify({
    status: 'LEGACY_PROCESS_HOLD_PERSISTED',
    ledgerId: ledger.status.ledgerId,
    sequence: ledger.status.sequence,
    quarantinedScopeCount: ledger.status.quarantinedScopeCount,
    legacyProcessHoldPresent: ledger.status.legacyProcessHoldPresent,
    legacyObservedProjectCount: ledger.status.legacyObservedProjectCount,
    defaultLocked: ledger.status.defaultLocked,
    globalUnknown: ledger.status.globalUnknown,
    unresolvedIntentCount: ledger.status.unresolvedIntentCount,
    persistentAcrossRestart: ledger.status.persistentAcrossRestart,
    trigger: { timestamp: trigger.timestamp, tool: trigger.tool, state: trigger.state, executed: trigger.executed, verified: trigger.verified, error: trigger.error },
    projectNamePersistedAsHashOnly: true,
    nativeHandlerCalled: false,
  }));
} finally {
  await ledger.close();
}
