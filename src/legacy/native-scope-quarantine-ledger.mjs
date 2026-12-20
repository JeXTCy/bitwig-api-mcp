import { createHash, randomUUID } from 'node:crypto';
import { open, readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { TextDecoder } from 'node:util';
import { acquireNativeScopeWriterLock } from './native-scope-writer-lock.mjs';

const VERSION = 1;
const ZERO_HASH = '0'.repeat(64);
const LEDGER_NAME = 'native-scope-quarantine.jsonl';
const MARKER_NAME = '.native-scope-quarantine.initialized';
const LOCK_NAME = '.native-scope-quarantine.lock';
const SHA256_RE = /^[a-f0-9]{64}$/;
const UUID_RE = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const REASON_RE = /^[A-Z][A-Z0-9_]{0,63}$/;
const APPROVAL_REF_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const TOOL_RE = /^bitwig_[a-z0-9_]{1,96}$/;
const UNKNOWN_REVIEW_OUTCOMES = new Set(['NO_EFFECT_CONFIRMED', 'EFFECT_CONFIRMED_AND_CONTAINED', 'INCONCLUSIVE']);

// The hash chain detects partial edits, reordering, and accidental corruption.
// It is not a signature: OS permissions must protect both ledger and marker
// from an actor able to rewrite the complete history. Review and release
// confirmations are recorded assertions, not cryptographic identities.

export class NativeScopeLedgerError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'NativeScopeLedgerError';
    this.code = code;
  }
}

const fail = (code, message) => { throw new NativeScopeLedgerError(code, message); };
const sha256 = value => createHash('sha256').update(value, 'utf8').digest('hex');
const canonical = value => JSON.stringify(value);

function exactKeys(value, expected, context) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) fail('LEDGER_CORRUPT', `${context}: expected object`);
  const keys = Object.keys(value);
  if (keys.length !== expected.length || keys.some(key => !expected.includes(key))) {
    fail('LEDGER_CORRUPT', `${context}: unexpected or non-canonical fields`);
  }
}

function boundedText(value, name, max = 256) {
  if (typeof value !== 'string' || value.length < 1 || value.length > max || /[\u0000-\u001f\u007f]/.test(value)) {
    fail('INVALID_ARGUMENT', `${name} must be a bounded non-empty string`);
  }
  return value;
}

function reasonCode(value) {
  if (typeof value !== 'string' || !REASON_RE.test(value)) fail('INVALID_ARGUMENT', 'reasonCode must be an uppercase reason identifier');
  return value;
}

function uuid(value, name) {
  if (typeof value !== 'string' || !UUID_RE.test(value)) fail('INVALID_ARGUMENT', `${name} must be a UUID`);
  return value.toLowerCase();
}

function normalizeScope(input) {
  exactKeys(input, ['buildId', 'extensionInstanceId', 'projectNameHash', 'rootIdHash', 'apiVersion', 'bitwigVersion'], 'scope');
  const scope = {
    buildId: boundedText(input.buildId, 'buildId'),
    extensionInstanceId: uuid(input.extensionInstanceId, 'extensionInstanceId'),
    projectNameHash: typeof input.projectNameHash === 'string' ? input.projectNameHash.toLowerCase() : '',
    rootIdHash: typeof input.rootIdHash === 'string' ? input.rootIdHash.toLowerCase() : '',
    apiVersion: input.apiVersion,
    bitwigVersion: input.bitwigVersion,
  };
  if (!SHA256_RE.test(scope.projectNameHash) || !SHA256_RE.test(scope.rootIdHash)) fail('INVALID_ARGUMENT', 'projectNameHash and rootIdHash must be SHA-256 hex digests');
  if (scope.apiVersion !== 25 || scope.bitwigVersion !== '6.1') fail('INVALID_ARGUMENT', 'TEST admission is restricted to Bitwig Controller API 25 / Bitwig 6.1');
  return scope;
}

function scopeHash(scope) {
  return sha256(canonical([scope.buildId, scope.extensionInstanceId, scope.projectNameHash, scope.rootIdHash, scope.apiVersion, scope.bitwigVersion]));
}

function normalizeLegacyHold(input) {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) fail('INVALID_ARGUMENT', 'legacyHold is required for ledger initialization');
  const allowed = ['scopeHash', 'oldExtensionInstanceId', 'reasonCode'];
  if (Object.keys(input).some(key => !allowed.includes(key))) fail('INVALID_ARGUMENT', 'legacyHold contains unsupported fields');
  const hold = {
    scopeHash: input.scopeHash === undefined ? null : input.scopeHash,
    oldExtensionInstanceId: uuid(input.oldExtensionInstanceId, 'legacyHold.oldExtensionInstanceId'),
    reasonCode: reasonCode(input.reasonCode),
  };
  if (hold.scopeHash !== null && (typeof hold.scopeHash !== 'string' || !SHA256_RE.test(hold.scopeHash))) fail('INVALID_ARGUMENT', 'legacyHold.scopeHash must be null or a SHA-256 digest');
  return hold;
}

function normalizeLegacyProcessHold(input) {
  exactKeys(input, ['buildId', 'extensionInstanceId', 'projectNameHash', 'apiVersion', 'bitwigVersion', 'blockedScopeCount', 'unidentifiedFailure', 'capacityExceeded', 'reasonCode'], 'legacyProcessHold');
  const hold = {
    buildId: boundedText(input.buildId, 'legacyProcessHold.buildId'),
    extensionInstanceId: uuid(input.extensionInstanceId, 'legacyProcessHold.extensionInstanceId'),
    projectNameHash: typeof input.projectNameHash === 'string' ? input.projectNameHash.toLowerCase() : '',
    apiVersion: input.apiVersion,
    bitwigVersion: input.bitwigVersion,
    blockedScopeCount: input.blockedScopeCount,
    unidentifiedFailure: input.unidentifiedFailure,
    capacityExceeded: input.capacityExceeded,
    reasonCode: reasonCode(input.reasonCode),
  };
  if (!SHA256_RE.test(hold.projectNameHash) || hold.apiVersion !== 25 || hold.bitwigVersion !== '6.1') fail('INVALID_ARGUMENT', 'legacy process hold requires a project hash and Bitwig API 25 / Bitwig 6.1');
  if (!Number.isSafeInteger(hold.blockedScopeCount) || hold.blockedScopeCount < 1 || hold.unidentifiedFailure !== false || hold.capacityExceeded !== false) fail('INVALID_ARGUMENT', 'legacy process hold requires a known non-overflow quarantine with at least one blocked scope');
  return hold;
}

function normalizeAllowedOperations(value) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 64) fail('INVALID_ARGUMENT', 'allowedOperations must contain 1 to 64 tool names');
  const operations = [...value];
  if (operations.some(operation => typeof operation !== 'string' || !TOOL_RE.test(operation))) fail('INVALID_ARGUMENT', 'allowedOperations contains an invalid tool name');
  const unique = [...new Set(operations)].sort();
  if (unique.length !== operations.length) fail('INVALID_ARGUMENT', 'allowedOperations must not contain duplicates');
  return unique;
}

function normalizeApprovalRef(value) {
  if (typeof value !== 'string' || !APPROVAL_REF_RE.test(value)) fail('INVALID_ARGUMENT', 'approvalRef must be a bounded reference identifier');
  return value;
}

function normalizeEvidenceHashes(value) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 32) fail('INVALID_ARGUMENT', 'evidenceHashes must contain 1 to 32 SHA-256 digests');
  const hashes = value.map((hash, index) => {
    if (typeof hash !== 'string' || !SHA256_RE.test(hash)) fail('INVALID_ARGUMENT', `evidenceHashes[${index}] must be a SHA-256 hex digest`);
    return hash;
  });
  const unique = [...new Set(hashes)].sort();
  if (unique.length !== hashes.length) fail('INVALID_ARGUMENT', 'evidenceHashes must not contain duplicates');
  return unique;
}

function positiveSequence(value, name) {
  if (!Number.isSafeInteger(value) || value < 1) fail('INVALID_ARGUMENT', `${name} must be a positive sequence number`);
  return value;
}

function assertExpectedLedgerHead(event, sequence, previousHash, context) {
  if (!Number.isSafeInteger(event.expectedLedgerSequence) || event.expectedLedgerSequence !== sequence - 1 ||
      typeof event.expectedLedgerHash !== 'string' || !SHA256_RE.test(event.expectedLedgerHash) || event.expectedLedgerHash !== previousHash) {
    fail('LEDGER_CORRUPT', `${context} is not bound to the immediately preceding ledger head`);
  }
}

function assertOutcome(executed, verified, executionUnknown, guardExecutionUnknown, success = undefined) {
  if (executed !== true && executed !== false && executed !== null) fail('LEDGER_CORRUPT', 'executed must be true, false, or null');
  for (const flag of [verified, executionUnknown, guardExecutionUnknown]) if (typeof flag !== 'boolean') fail('LEDGER_CORRUPT', 'outcome flags must be boolean');
  if (success !== undefined && typeof success !== 'boolean') fail('LEDGER_CORRUPT', 'success must be boolean');
  if (success === true && (executed === null || executionUnknown || guardExecutionUnknown || executed === true && verified !== true)) fail('LEDGER_CORRUPT', 'successful terminal cannot hide unknown execution or an unverified executed target');
}

function createState(ledgerId) {
  return {
    ledgerId,
    hasHold: false,
    legacyHoldHashes: new Set(),
    legacyObservedProjectNameHashes: new Set(),
    legacyBlockedScopeCount: 0,
    quarantinedHashes: new Set(),
    oldExtensionIds: new Set(),
    quarantinedProjectNameHashes: new Set(),
    quarantinedRootIdHashes: new Set(),
    // Forward-only: identities of scopes closed by SCOPE_QUARANTINE. Consulted by new
    // admissions only, never by replay of historic TEST_SCOPE_ADMIT events.
    scopeQuarantineProjectNameHashes: new Set(),
    scopeQuarantineRootIdHashes: new Set(),
    globalUnknown: false,
    unknownReasons: [],
    globalUnknownIncidents: new Map(),
    unmaterializedUnknowns: new Map(),
    intents: new Map(),
    pending: new Set(),
    receipts: new Map(),
    admissions: new Map(),
    admissionByScope: new Map(),
    everAdmittedScopes: new Set(),
    revokedAdmissions: new Set(),
    dispatchCounts: new Map(),
    sequence: 0,
    headHash: ZERO_HASH,
  };
}

function findOpenIncidentForIntent(state, intentId) {
  if (intentId === null) return [...state.globalUnknownIncidents.values()].find(incident => !incident.released && incident.sourceIntentId === null) ?? null;
  return [...state.globalUnknownIncidents.values()].find(incident => !incident.released && incident.sourceIntentId === intentId) ?? null;
}

function refreshGlobalUnknown(state) {
  state.globalUnknown = state.unmaterializedUnknowns.size > 0 || [...state.globalUnknownIncidents.values()].some(incident => !incident.released);
}

function unknownTriggerRef(event, sequence, eventHash) {
  if (typeof eventHash !== 'string' || !SHA256_RE.test(eventHash)) fail('LEDGER_CORRUPT', 'UNKNOWN trigger lacks its verified ledger hash');
  return { sequence, hash: eventHash, eventType: event.type };
}

function recordUnknownTrigger(state, intentId, event, sequence, eventHash) {
  const trigger = unknownTriggerRef(event, sequence, eventHash);
  const incident = findOpenIncidentForIntent(state, intentId);
  if (incident) {
    incident.triggerEvents.push(trigger);
    incident.latestReview = null;
  } else {
    const refs = state.unmaterializedUnknowns.get(intentId) ?? [];
    refs.push(trigger);
    state.unmaterializedUnknowns.set(intentId, refs);
  }
  state.unknownReasons.push(event.type === 'DISPATCH_RECEIPT' ? 'RECEIPT_EXECUTION_UNKNOWN' : 'TERMINAL_EXECUTION_UNKNOWN');
  refreshGlobalUnknown(state);
}

function incidentScope(state, incident) {
  if (incident.sourceIntentId === null) return null;
  const intent = state.intents.get(incident.sourceIntentId);
  if (!intent) return null;
  const admission = state.admissions.get(intent.admissionId);
  return admission?.scope ?? null;
}

function assertIncidentBinding(state, incident, event, context) {
  const intent = incident.sourceIntentId === null ? null : state.intents.get(incident.sourceIntentId);
  const scope = incidentScope(state, incident);
  if (!intent || !scope || event.sourceIntentId !== incident.sourceIntentId || event.scopeHash !== intent.scopeHash ||
      event.operation !== intent.operation || canonical(event.scope) !== canonical(scope) || scopeHash(event.scope) !== intent.scopeHash) {
    fail('LEDGER_CORRUPT', `${context} does not bind the incident's exact admitted intent and scope`);
  }
}

function validateTriggerReferences(event, incident, context) {
  if (!Array.isArray(event.triggerEvents) || canonical(event.triggerEvents) !== canonical(incident.triggerEvents)) {
    fail('LEDGER_CORRUPT', `${context} does not cover the incident's exact UNKNOWN trigger events`);
  }
  for (const trigger of event.triggerEvents) {
    exactKeys(trigger, ['sequence', 'hash', 'eventType'], `${context} trigger`);
    if (!Number.isSafeInteger(trigger.sequence) || trigger.sequence < 1 || typeof trigger.hash !== 'string' || !SHA256_RE.test(trigger.hash) ||
        !['DISPATCH_RECEIPT', 'TOOL_TERMINAL'].includes(trigger.eventType)) fail('LEDGER_CORRUPT', `${context} contains an invalid UNKNOWN trigger reference`);
  }
}

function validateEvidenceHashesInEvent(value, context) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 32 ||
      value.some(hash => typeof hash !== 'string' || !SHA256_RE.test(hash))) fail('LEDGER_CORRUPT', `${context} evidence hashes are invalid`);
  const sorted = [...new Set(value)].sort();
  if (sorted.length !== value.length || canonical(sorted) !== canonical(value)) fail('LEDGER_CORRUPT', `${context} evidence hashes are not unique and canonical`);
}

function activeAdmission(state, id) {
  if (id === null || !state.admissions.has(id) || state.revokedAdmissions.has(id)) return null;
  return state.admissions.get(id);
}

function assertAdmissionEventAllowed(state, event, context = 'admission') {
  if (!state.hasHold) fail('LEDGER_CORRUPT', `${context}: a prior hold is required`);
  if (state.globalUnknown) fail('LEDGER_CORRUPT', `${context}: global UNKNOWN cannot be overridden`);
  if (state.pending.size > 0) fail('LEDGER_CORRUPT', `${context}: unresolved intent prevents admission`);
  const hash = scopeHash(event.scope);
  if (state.legacyObservedProjectNameHashes.has(event.scope.projectNameHash)) fail('LEDGER_CORRUPT', `${context}: the project observed during the legacy process hold cannot be admitted`);
  if (state.oldExtensionIds.has(event.scope.extensionInstanceId) || state.legacyHoldHashes.has(hash) || state.quarantinedHashes.has(hash) ||
      state.quarantinedProjectNameHashes.has(event.scope.projectNameHash) || state.quarantinedRootIdHashes.has(event.scope.rootIdHash)) {
    fail('LEDGER_CORRUPT', `${context}: an old or quarantined scope cannot be admitted`);
  }
  if (state.everAdmittedScopes.has(hash)) fail('LEDGER_CORRUPT', `${context}: scope admission cannot be reused`);
  if (state.admissions.has(event.admissionId)) fail('LEDGER_CORRUPT', `${context}: duplicate admission id`);
}

function reduceEvent(state, event, sequence, eventHash = null, previousHash = null) {
  if (event === null || typeof event !== 'object' || Array.isArray(event) || typeof event.type !== 'string') fail('LEDGER_CORRUPT', 'event must be a typed object');

  if (sequence === 1) {
    exactKeys(event, ['type', 'ledgerId'], 'GENESIS');
    if (event.type !== 'GENESIS' || !UUID_RE.test(event.ledgerId) || event.ledgerId !== state.ledgerId) fail('LEDGER_CORRUPT', 'invalid GENESIS');
    return;
  }
  if (sequence === 2 && event.type !== 'LEGACY_HOLD' && event.type !== 'LEGACY_PROCESS_HOLD') fail('LEDGER_CORRUPT', 'the initial legacy hold is required');

  switch (event.type) {
    case 'LEGACY_HOLD': {
      exactKeys(event, ['type', 'scopeHash', 'oldExtensionInstanceId', 'reasonCode'], 'LEGACY_HOLD');
      if (event.scopeHash !== null && (typeof event.scopeHash !== 'string' || !SHA256_RE.test(event.scopeHash))) fail('LEDGER_CORRUPT', 'invalid Legacy Hold scopeHash');
      if (typeof event.oldExtensionInstanceId !== 'string' || !UUID_RE.test(event.oldExtensionInstanceId)) fail('LEDGER_CORRUPT', 'invalid Legacy Hold extension instance');
      if (typeof event.reasonCode !== 'string' || !REASON_RE.test(event.reasonCode)) fail('LEDGER_CORRUPT', 'invalid Legacy Hold reasonCode');
      state.hasHold = true;
      state.oldExtensionIds.add(event.oldExtensionInstanceId.toLowerCase());
      if (event.scopeHash !== null) state.legacyHoldHashes.add(event.scopeHash);
      return;
    }
    case 'LEGACY_PROCESS_HOLD': {
      exactKeys(event, ['type', 'buildId', 'extensionInstanceId', 'projectNameHash', 'apiVersion', 'bitwigVersion', 'blockedScopeCount', 'unidentifiedFailure', 'capacityExceeded', 'reasonCode'], 'LEGACY_PROCESS_HOLD');
      const hold = normalizeLegacyProcessHold({
        buildId: event.buildId,
        extensionInstanceId: event.extensionInstanceId,
        projectNameHash: event.projectNameHash,
        apiVersion: event.apiVersion,
        bitwigVersion: event.bitwigVersion,
        blockedScopeCount: event.blockedScopeCount,
        unidentifiedFailure: event.unidentifiedFailure,
        capacityExceeded: event.capacityExceeded,
        reasonCode: event.reasonCode,
      });
      if (canonical(hold) !== canonical({
        buildId: event.buildId,
        extensionInstanceId: event.extensionInstanceId,
        projectNameHash: event.projectNameHash,
        apiVersion: event.apiVersion,
        bitwigVersion: event.bitwigVersion,
        blockedScopeCount: event.blockedScopeCount,
        unidentifiedFailure: event.unidentifiedFailure,
        capacityExceeded: event.capacityExceeded,
        reasonCode: event.reasonCode,
      })) fail('LEDGER_CORRUPT', 'legacy process hold is not canonical');
      state.hasHold = true;
      state.legacyObservedProjectNameHashes.add(hold.projectNameHash);
      state.legacyBlockedScopeCount = hold.blockedScopeCount;
      return;
    }
    case 'SCOPE_QUARANTINE': {
      exactKeys(event, ['type', 'scopeHash', 'extensionInstanceId', 'reasonCode'], 'SCOPE_QUARANTINE');
      if (typeof event.scopeHash !== 'string' || !SHA256_RE.test(event.scopeHash) || typeof event.extensionInstanceId !== 'string' || !UUID_RE.test(event.extensionInstanceId) || typeof event.reasonCode !== 'string' || !REASON_RE.test(event.reasonCode)) fail('LEDGER_CORRUPT', 'invalid SCOPE_QUARANTINE');
      state.hasHold = true;
      state.quarantinedHashes.add(event.scopeHash);
      state.oldExtensionIds.add(event.extensionInstanceId.toLowerCase());
      // A copied project file can keep the root identity of a closed scope (native
      // 2026-12-20: two TEST copies shared rootIdHash b24ef195...). Remember it for
      // future admissions without invalidating already replayed history.
      const closed = state.admissions.get(state.admissionByScope.get(event.scopeHash));
      if (closed) {
        state.scopeQuarantineProjectNameHashes.add(closed.scope.projectNameHash);
        state.scopeQuarantineRootIdHashes.add(closed.scope.rootIdHash);
      }
      return;
    }
    case 'GLOBAL_UNKNOWN': {
      exactKeys(event, ['type', 'reasonCode', 'sourceIntentId'], 'GLOBAL_UNKNOWN');
      if (typeof event.reasonCode !== 'string' || !REASON_RE.test(event.reasonCode) || event.sourceIntentId !== null && (typeof event.sourceIntentId !== 'string' || !UUID_RE.test(event.sourceIntentId))) fail('LEDGER_CORRUPT', 'invalid GLOBAL_UNKNOWN');
      if (typeof eventHash !== 'string' || !SHA256_RE.test(eventHash)) fail('LEDGER_CORRUPT', 'GLOBAL_UNKNOWN lacks a verified ledger hash');
      const sourceIntentId = event.sourceIntentId === null ? null : event.sourceIntentId.toLowerCase();
      if (sourceIntentId !== null && !state.intents.has(sourceIntentId)) fail('LEDGER_CORRUPT', 'GLOBAL_UNKNOWN references an unknown intent');
      if (findOpenIncidentForIntent(state, sourceIntentId)) fail('LEDGER_CORRUPT', 'duplicate unresolved GLOBAL_UNKNOWN incident');
      const triggerEvents = sourceIntentId === null ? [] : state.unmaterializedUnknowns.get(sourceIntentId) ?? [];
      if (sourceIntentId !== null) state.unmaterializedUnknowns.delete(sourceIntentId);
      state.globalUnknownIncidents.set(sequence, {
        sequence,
        hash: eventHash,
        reasonCode: event.reasonCode,
        sourceIntentId,
        triggerEvents: [...triggerEvents],
        reviews: [],
        latestReview: null,
        released: false,
        release: null,
      });
      state.unknownReasons.push(event.reasonCode);
      refreshGlobalUnknown(state);
      return;
    }
    case 'GLOBAL_UNKNOWN_REVIEWED': {
      exactKeys(event, ['type', 'incidentSequence', 'incidentHash', 'sourceIntentId', 'scopeHash', 'scope', 'operation', 'triggerEvents', 'expectedLedgerSequence', 'expectedLedgerHash', 'outcome', 'evidenceHashes', 'approvalRef', 'userConfirmed'], 'GLOBAL_UNKNOWN_REVIEWED');
      const incident = state.globalUnknownIncidents.get(event.incidentSequence);
      if (!Number.isSafeInteger(event.incidentSequence) || !incident || incident.hash !== event.incidentHash || incident.released) fail('LEDGER_CORRUPT', 'GLOBAL_UNKNOWN_REVIEWED references no matching unresolved incident');
      if (state.pending.size > 0 || state.unmaterializedUnknowns.size > 0) fail('LEDGER_CORRUPT', 'GLOBAL_UNKNOWN_REVIEWED cannot be appended with open intents or orphaned UNKNOWN triggers');
      assertExpectedLedgerHead(event, sequence, previousHash, 'GLOBAL_UNKNOWN_REVIEWED');
      assertIncidentBinding(state, incident, event, 'GLOBAL_UNKNOWN_REVIEWED');
      validateTriggerReferences(event, incident, 'GLOBAL_UNKNOWN_REVIEWED');
      if (!UNKNOWN_REVIEW_OUTCOMES.has(event.outcome) || typeof event.userConfirmed !== 'boolean' || event.userConfirmed !== true) fail('LEDGER_CORRUPT', 'GLOBAL_UNKNOWN_REVIEWED lacks an explicit supported review outcome and confirmation');
      validateEvidenceHashesInEvent(event.evidenceHashes, 'GLOBAL_UNKNOWN_REVIEWED');
      if (typeof event.approvalRef !== 'string' || !APPROVAL_REF_RE.test(event.approvalRef)) fail('LEDGER_CORRUPT', 'GLOBAL_UNKNOWN_REVIEWED approvalRef is invalid');
      const review = { sequence, hash: eventHash, outcome: event.outcome, approvalRef: event.approvalRef, evidenceHashes: [...event.evidenceHashes] };
      incident.reviews.push(review);
      incident.latestReview = review;
      return;
    }
    case 'GLOBAL_UNKNOWN_RELEASED': {
      exactKeys(event, ['type', 'incidentSequence', 'incidentHash', 'sourceIntentId', 'scopeHash', 'scope', 'operation', 'triggerEvents', 'expectedLedgerSequence', 'expectedLedgerHash', 'reviewSequence', 'reviewHash', 'approvalRef', 'userConfirmed'], 'GLOBAL_UNKNOWN_RELEASED');
      const incident = state.globalUnknownIncidents.get(event.incidentSequence);
      if (!Number.isSafeInteger(event.incidentSequence) || !incident || incident.hash !== event.incidentHash || incident.released) fail('LEDGER_CORRUPT', 'GLOBAL_UNKNOWN_RELEASED references no matching unresolved incident');
      assertExpectedLedgerHead(event, sequence, previousHash, 'GLOBAL_UNKNOWN_RELEASED');
      assertIncidentBinding(state, incident, event, 'GLOBAL_UNKNOWN_RELEASED');
      validateTriggerReferences(event, incident, 'GLOBAL_UNKNOWN_RELEASED');
      if (state.pending.size > 0 || state.unmaterializedUnknowns.size > 0) fail('LEDGER_CORRUPT', 'GLOBAL_UNKNOWN_RELEASED cannot clear while any intent or UNKNOWN trigger remains open');
      const review = incident.latestReview;
      if (!review || review.sequence !== event.reviewSequence || review.hash !== event.reviewHash ||
          !Number.isSafeInteger(event.reviewSequence) || typeof event.reviewHash !== 'string' || !SHA256_RE.test(event.reviewHash) ||
          review.outcome === 'INCONCLUSIVE') fail('LEDGER_CORRUPT', 'GLOBAL_UNKNOWN_RELEASED lacks a current determinate review');
      if (event.userConfirmed !== true || typeof event.approvalRef !== 'string' || !APPROVAL_REF_RE.test(event.approvalRef) || event.approvalRef === review.approvalRef) {
        fail('LEDGER_CORRUPT', 'GLOBAL_UNKNOWN_RELEASED requires a separate explicit approval reference');
      }
      const intent = state.intents.get(incident.sourceIntentId);
      const scope = incidentScope(state, incident);
      state.quarantinedHashes.add(intent.scopeHash);
      state.quarantinedProjectNameHashes.add(scope.projectNameHash);
      state.quarantinedRootIdHashes.add(scope.rootIdHash);
      state.oldExtensionIds.add(intent.extensionInstanceId);
      state.revokedAdmissions.add(intent.admissionId);
      incident.released = true;
      incident.release = { sequence, hash: eventHash, approvalRef: event.approvalRef };
      refreshGlobalUnknown(state);
      return;
    }
    case 'TEST_SCOPE_ADMIT': {
      exactKeys(event, ['type', 'admissionId', 'scope', 'allowedOperations', 'maxDispatches', 'userConfirmed', 'approvalRef'], 'TEST_SCOPE_ADMIT');
      if (typeof event.admissionId !== 'string' || !UUID_RE.test(event.admissionId)) fail('LEDGER_CORRUPT', 'invalid admissionId');
      const scope = normalizeScope(event.scope);
      if (canonical(scope) !== canonical(event.scope)) fail('LEDGER_CORRUPT', 'admission scope is not canonical');
      if (!Array.isArray(event.allowedOperations)) fail('LEDGER_CORRUPT', 'allowedOperations must be an array');
      const allowedOperations = normalizeAllowedOperations(event.allowedOperations);
      if (canonical(allowedOperations) !== canonical(event.allowedOperations)) fail('LEDGER_CORRUPT', 'allowedOperations are not canonical');
      if (!Number.isSafeInteger(event.maxDispatches) || event.maxDispatches < 1 || event.maxDispatches > 1000 || event.userConfirmed !== true) fail('LEDGER_CORRUPT', 'invalid admission limit or missing confirmation');
      if (typeof event.approvalRef !== 'string' || normalizeApprovalRef(event.approvalRef) !== event.approvalRef) fail('LEDGER_CORRUPT', 'invalid approvalRef');
      const normalizedEvent = { ...event, admissionId: event.admissionId.toLowerCase(), scope };
      assertAdmissionEventAllowed(state, normalizedEvent);
      state.admissions.set(normalizedEvent.admissionId, normalizedEvent);
      const hash = scopeHash(scope);
      state.admissionByScope.set(hash, normalizedEvent.admissionId);
      state.everAdmittedScopes.add(hash);
      state.dispatchCounts.set(normalizedEvent.admissionId, 0);
      return;
    }
    case 'TEST_SCOPE_REVOKED': {
      exactKeys(event, ['type', 'admissionId', 'reasonCode'], 'TEST_SCOPE_REVOKED');
      const id = typeof event.admissionId === 'string' ? event.admissionId.toLowerCase() : '';
      if (!UUID_RE.test(id) || !state.admissions.has(id) || state.revokedAdmissions.has(id) || typeof event.reasonCode !== 'string' || !REASON_RE.test(event.reasonCode)) fail('LEDGER_CORRUPT', 'invalid or duplicate TEST_SCOPE_REVOKED');
      state.revokedAdmissions.add(id);
      return;
    }
    case 'DISPATCH_INTENT': {
      exactKeys(event, ['type', 'intentId', 'scopeHash', 'extensionInstanceId', 'operation', 'admissionId'], 'DISPATCH_INTENT');
      const id = typeof event.intentId === 'string' ? event.intentId.toLowerCase() : '';
      const extId = typeof event.extensionInstanceId === 'string' ? event.extensionInstanceId.toLowerCase() : '';
      const admissionId = event.admissionId === null ? null : typeof event.admissionId === 'string' ? event.admissionId.toLowerCase() : '';
      if (!UUID_RE.test(id) || state.intents.has(id) || typeof event.scopeHash !== 'string' || !SHA256_RE.test(event.scopeHash) || !UUID_RE.test(extId) || typeof event.operation !== 'string' || !TOOL_RE.test(event.operation)) fail('LEDGER_CORRUPT', 'invalid DISPATCH_INTENT');
      const admission = activeAdmission(state, admissionId);
      if (!admission || state.globalUnknown || state.pending.size > 0 || admission.scope.extensionInstanceId !== extId || scopeHash(admission.scope) !== event.scopeHash || !admission.allowedOperations.includes(event.operation)) fail('LEDGER_CORRUPT', 'DISPATCH_INTENT is outside an active exact TEST admission');
      const count = state.dispatchCounts.get(admissionId) ?? 0;
      if (count >= admission.maxDispatches) fail('LEDGER_CORRUPT', 'TEST admission dispatch limit exceeded');
      const normalized = { ...event, intentId: id, extensionInstanceId: extId, admissionId };
      state.intents.set(id, normalized);
      state.pending.add(id);
      state.receipts.set(id, 0);
      state.dispatchCounts.set(admissionId, count + 1);
      return;
    }
    case 'DISPATCH_RECEIPT': {
      exactKeys(event, ['type', 'intentId', 'receiptNumber', 'executed', 'verified', 'executionUnknown', 'guardExecutionUnknown'], 'DISPATCH_RECEIPT');
      const id = typeof event.intentId === 'string' ? event.intentId.toLowerCase() : '';
      if (!state.pending.has(id) || !Number.isSafeInteger(event.receiptNumber) || event.receiptNumber !== (state.receipts.get(id) ?? 0) + 1) fail('LEDGER_CORRUPT', 'invalid or out-of-order DISPATCH_RECEIPT');
      assertOutcome(event.executed, event.verified, event.executionUnknown, event.guardExecutionUnknown);
      state.receipts.set(id, event.receiptNumber);
      if (event.executed === null || event.executionUnknown || event.guardExecutionUnknown) recordUnknownTrigger(state, id, event, sequence, eventHash);
      return;
    }
    case 'TOOL_TERMINAL': {
      exactKeys(event, ['type', 'intentId', 'success', 'executed', 'verified', 'executionUnknown', 'guardExecutionUnknown'], 'TOOL_TERMINAL');
      const id = typeof event.intentId === 'string' ? event.intentId.toLowerCase() : '';
      const intent = state.intents.get(id);
      if (!intent || !state.pending.has(id)) fail('LEDGER_CORRUPT', 'TOOL_TERMINAL has no unresolved intent');
      assertOutcome(event.executed, event.verified, event.executionUnknown, event.guardExecutionUnknown, event.success);
      state.pending.delete(id);
      if (event.executed === null || event.executionUnknown || event.guardExecutionUnknown) {
        recordUnknownTrigger(state, id, event, sequence, eventHash);
      } else if (event.executed === true && (!event.success || !event.verified)) {
        state.hasHold = true;
        state.quarantinedHashes.add(intent.scopeHash);
        state.oldExtensionIds.add(intent.extensionInstanceId);
      }
      return;
    }
    default:
      fail('LEDGER_CORRUPT', `unsupported event type: ${event.type}`);
  }
}

function parseLedger(text, markerLedgerId) {
  if (text.length === 0) fail('LEDGER_CORRUPT', 'ledger is empty');
  if (!text.endsWith('\n')) fail('LEDGER_PARTIAL_LINE', 'ledger has an incomplete final line');
  const lines = text.slice(0, -1).split('\n');
  if (lines.some(line => line.length === 0 || line.includes('\r'))) fail('LEDGER_CORRUPT', 'ledger contains an empty or non-canonical line');
  const state = createState(markerLedgerId);
  let previousHash = ZERO_HASH;
  for (let index = 0; index < lines.length; index += 1) {
    let envelope;
    try { envelope = JSON.parse(lines[index]); } catch { fail('LEDGER_CORRUPT', `invalid JSON at line ${index + 1}`); }
    exactKeys(envelope, ['version', 'sequence', 'previousHash', 'event', 'hash'], `line ${index + 1}`);
    if (canonical(envelope) !== lines[index]) fail('LEDGER_CORRUPT', `non-canonical JSON at line ${index + 1}`);
    if (envelope.version !== VERSION || envelope.sequence !== index + 1 || envelope.previousHash !== previousHash || typeof envelope.hash !== 'string' || !SHA256_RE.test(envelope.hash)) fail('LEDGER_CORRUPT', `invalid chain metadata at line ${index + 1}`);
    const body = { version: envelope.version, sequence: envelope.sequence, previousHash: envelope.previousHash, event: envelope.event };
    const calculatedHash = sha256(canonical(body));
    if (calculatedHash !== envelope.hash) fail('LEDGER_CORRUPT', `hash mismatch at line ${index + 1}`);
    if (index === 0) {
      exactKeys(envelope.event, ['type', 'ledgerId'], 'GENESIS');
      if (typeof envelope.event.ledgerId !== 'string' || envelope.event.ledgerId.toLowerCase() !== markerLedgerId) fail('LEDGER_CORRUPT', 'GENESIS does not match initialized marker');
    }
    reduceEvent(state, envelope.event, envelope.sequence, envelope.hash, envelope.previousHash);
    previousHash = envelope.hash;
  }
  if (lines.length < 2 || !state.hasHold) fail('LEDGER_CORRUPT', 'ledger lacks mandatory Genesis/Legacy Hold');
  state.sequence = lines.length;
  state.headHash = previousHash;
  return { state, previousHash, sequence: lines.length };
}

function decodeUtf8(buffer, context) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buffer); }
  catch { fail('LEDGER_CORRUPT', `${context} is not valid UTF-8`); }
}

async function exists(path) {
  try { await stat(path); return true; } catch (error) { if (error?.code === 'ENOENT') return false; throw error; }
}

async function readMarker(path) {
  let bytes;
  try { bytes = await readFile(path); } catch (error) {
    if (error?.code === 'ENOENT') fail('LEDGER_MISSING', 'initialized marker is missing; refusing automatic recovery');
    throw error;
  }
  return parseMarker(bytes);
}

function parseMarker(bytes) {
  const text = decodeUtf8(bytes, 'initialized marker');
  if (!text.endsWith('\n')) fail('LEDGER_CORRUPT', 'initialized marker is partial');
  let marker;
  try { marker = JSON.parse(text.slice(0, -1)); } catch { fail('LEDGER_CORRUPT', 'initialized marker is invalid JSON'); }
  exactKeys(marker, ['version', 'ledgerId'], 'initialized marker');
  if (canonical(marker) + '\n' !== text || marker.version !== VERSION || typeof marker.ledgerId !== 'string' || !UUID_RE.test(marker.ledgerId)) fail('LEDGER_CORRUPT', 'initialized marker is invalid or non-canonical');
  return marker.ledgerId.toLowerCase();
}

function unknownReviewContext(state) {
  const incidents = [...state.globalUnknownIncidents.values()].map(incident => {
    const intent = incident.sourceIntentId === null ? null : state.intents.get(incident.sourceIntentId) ?? null;
    const scope = intent === null ? null : incidentScope(state, incident);
    const reviewView = review => Object.freeze({ ...review, evidenceHashes: Object.freeze([...review.evidenceHashes]) });
    return Object.freeze({
      sequence: incident.sequence,
      hash: incident.hash,
      reasonCode: incident.reasonCode,
      sourceIntentId: incident.sourceIntentId,
      scopeHash: intent?.scopeHash ?? null,
      scope: scope === null ? null : Object.freeze({ ...scope }),
      operation: intent?.operation ?? null,
      triggerEvents: Object.freeze(incident.triggerEvents.map(trigger => Object.freeze({ ...trigger }))),
      reviewCount: incident.reviews.length,
      reviews: Object.freeze(incident.reviews.map(reviewView)),
      latestReview: incident.latestReview === null ? null : reviewView(incident.latestReview),
      released: incident.released,
      release: incident.release === null ? null : Object.freeze({ ...incident.release }),
    });
  });
  const unmaterializedUnknowns = [...state.unmaterializedUnknowns].map(([intentId, triggers]) => Object.freeze({
    intentId,
    triggerEvents: Object.freeze(triggers.map(trigger => Object.freeze({ ...trigger }))),
  }));
  return Object.freeze({
    ledgerId: state.ledgerId,
    expectedLedgerSequence: state.sequence,
    expectedLedgerHash: state.headHash,
    globalUnknown: state.globalUnknown,
    incidents: Object.freeze(incidents),
    unmaterializedUnknowns: Object.freeze(unmaterializedUnknowns),
  });
}

function snapshot(state) {
  return Object.freeze({
    ledgerId: state.ledgerId,
    sequence: state.sequence,
    quarantinedScopeCount: new Set([...state.quarantinedHashes, ...state.legacyHoldHashes]).size,
    legacyProcessHoldPresent: state.legacyObservedProjectNameHashes.size > 0,
    legacyObservedProjectCount: state.legacyObservedProjectNameHashes.size,
    legacyBlockedScopeCount: state.legacyBlockedScopeCount,
    oldExtensionInstanceCount: state.oldExtensionIds.size,
    globalUnknown: state.globalUnknown,
    globalUnknownReasons: Object.freeze([...state.unknownReasons]),
    unresolvedIntentCount: state.pending.size,
    defaultLocked: state.hasHold,
    activeTestAdmissionCount: [...state.admissions.keys()].filter(id => !state.revokedAdmissions.has(id)).length,
    persistentAcrossRestart: true,
  });
}

/**
 * Opens an append-only, single-writer quarantine ledger. Initialization is a
 * deliberate bootstrap and requires the prior extension instance to hold.
 * Existing ledgers and partial markers are never repaired. Stale writer locks
 * require explicit OS-backed reconciliation with durable before-state evidence.
 */
export async function openNativeScopeQuarantineLedger(directory, { initialize = false, legacyHold = null, legacyProcessHold = null, recoverWriterLock = null } = {}) {
  if (typeof directory !== 'string' || directory.length === 0) fail('INVALID_ARGUMENT', 'directory is required');
  if (typeof initialize !== 'boolean') fail('INVALID_ARGUMENT', 'initialize must be boolean');
  const dir = resolve(directory);
  const directoryStat = await stat(dir).catch(error => { if (error?.code === 'ENOENT') fail('LEDGER_MISSING', 'ledger directory does not exist'); throw error; });
  if (!directoryStat.isDirectory()) fail('INVALID_ARGUMENT', 'directory must be an existing directory');

  const ledgerPath = resolve(dir, LEDGER_NAME);
  const markerPath = resolve(dir, MARKER_NAME);
  const writerLock = await acquireNativeScopeWriterLock(dir, {
    recovery: recoverWriterLock,
    validateSnapshot: async files => {
      const ledgerId = parseMarker(files[MARKER_NAME]);
      parseLedger(decodeUtf8(files[LEDGER_NAME], 'ledger'), ledgerId);
    },
  });
  let lockOwned = true;
  const releaseOwnLock = async () => {
    if (!lockOwned) return;
    lockOwned = false;
    await writerLock.release();
  };

  let ledgerHandle;
  try {
    const markerExists = await exists(markerPath);
    const ledgerExists = await exists(ledgerPath);
    let ledgerId;
    let state;
    let previousHash = ZERO_HASH;
    let sequence = 0;

    if (!markerExists && !ledgerExists && initialize) {
      if ((legacyHold === null) === (legacyProcessHold === null)) fail('INVALID_ARGUMENT', 'exactly one initial legacy hold type is required');
      const hold = legacyProcessHold === null ? normalizeLegacyHold(legacyHold) : normalizeLegacyProcessHold(legacyProcessHold);
      ledgerId = randomUUID().toLowerCase();
      const markerText = `${canonical({ version: VERSION, ledgerId })}\n`;
      const markerHandle = await open(markerPath, 'wx', 0o600);
      try { await markerHandle.writeFile(markerText, 'utf8'); await markerHandle.sync(); } finally { await markerHandle.close(); }
      ledgerHandle = await open(ledgerPath, 'ax+', 0o600);
      state = createState(ledgerId);
      const appendInit = async event => {
        const body = { version: VERSION, sequence: sequence + 1, previousHash, event };
        const hash = sha256(canonical(body));
        const line = `${canonical({ ...body, hash })}\n`;
        await ledgerHandle.appendFile(line, 'utf8');
        await ledgerHandle.sync();
        sequence += 1;
        previousHash = hash;
        reduceEvent(state, event, sequence, hash, body.previousHash);
        state.sequence = sequence;
        state.headHash = hash;
      };
      await appendInit({ type: 'GENESIS', ledgerId });
      await appendInit(legacyProcessHold === null ? { type: 'LEGACY_HOLD', ...hold } : { type: 'LEGACY_PROCESS_HOLD', ...hold });
    } else {
      if (!markerExists || !ledgerExists) fail('LEDGER_MISSING', 'marker and ledger must both exist; automatic initialization or recovery is refused');
      if (initialize) fail('LEDGER_EXISTS', 'an existing ledger cannot be reinitialized');
      ledgerId = await readMarker(markerPath);
      let contents;
      try { contents = decodeUtf8(await readFile(ledgerPath), 'ledger'); } catch (error) { if (error?.code === 'ENOENT') fail('LEDGER_MISSING', 'ledger disappeared while opening'); throw error; }
      const replayed = parseLedger(contents, ledgerId);
      state = replayed.state;
      previousHash = replayed.previousHash;
      sequence = replayed.sequence;
      ledgerHandle = await open(ledgerPath, 'a+');
    }

    let poisoned = false;
    let closed = false;
    const assertWritable = () => {
      if (closed) fail('LEDGER_CLOSED', 'ledger is closed');
      if (poisoned) fail('LEDGER_POISONED', 'ledger append failed; reopen requires manual review');
      if (!lockOwned) fail('WRITER_LOCKED', 'writer lock is no longer owned');
    };
    const append = async event => {
      assertWritable();
      const body = { version: VERSION, sequence: sequence + 1, previousHash, event };
      const hash = sha256(canonical(body));
      const line = `${canonical({ ...body, hash })}\n`;
      try {
        await ledgerHandle.appendFile(line, 'utf8');
        await ledgerHandle.sync();
        reduceEvent(state, event, sequence + 1, hash, previousHash);
        sequence += 1;
        previousHash = hash;
        state.sequence = sequence;
        state.headHash = hash;
      } catch (error) {
        poisoned = true;
        throw error;
      }
    };
    state.sequence = sequence;

    const failUnknown = async (reason, intentId = null) => {
      if (!findOpenIncidentForIntent(state, intentId)) await append({ type: 'GLOBAL_UNKNOWN', reasonCode: reasonCode(reason), sourceIntentId: intentId });
    };
    const assertCurrentHead = (expectedSequence, expectedHash) => {
      const sequenceRef = positiveSequence(expectedSequence, 'expectedLedgerSequence');
      if (typeof expectedHash !== 'string' || !SHA256_RE.test(expectedHash)) fail('INVALID_ARGUMENT', 'expectedLedgerHash must be a SHA-256 hex digest');
      if (sequenceRef !== state.sequence || expectedHash !== state.headHash) fail('STALE_LEDGER_HEAD', 'ledger head changed; reread status and review before appending');
    };
    const findBoundIncident = (incidentSequence, incidentHash, action) => {
      const sequenceRef = positiveSequence(incidentSequence, 'incidentSequence');
      if (typeof incidentHash !== 'string' || !SHA256_RE.test(incidentHash)) fail('INVALID_ARGUMENT', 'incidentHash must be a SHA-256 hex digest');
      const incident = state.globalUnknownIncidents.get(sequenceRef);
      if (!incident || incident.hash !== incidentHash) fail('UNKNOWN_INCIDENT_MISMATCH', `${action} must reference the exact GLOBAL_UNKNOWN sequence and hash`);
      if (incident.released) fail('UNKNOWN_INCIDENT_RELEASED', `${action} cannot alter an already released incident`);
      if (!incidentScope(state, incident)) fail('UNKNOWN_INCIDENT_UNBOUND', `${action} requires an incident bound to an exact admitted intent and scope`);
      return incident;
    };
    const findAdmission = (scope, operation) => {
      const normalized = normalizeScope(scope);
      const hash = scopeHash(normalized);
      if (state.globalUnknown || state.pending.size > 0 || state.legacyObservedProjectNameHashes.has(normalized.projectNameHash) || state.oldExtensionIds.has(normalized.extensionInstanceId) || state.legacyHoldHashes.has(hash) || state.quarantinedHashes.has(hash) || state.quarantinedProjectNameHashes.has(normalized.projectNameHash) || state.quarantinedRootIdHashes.has(normalized.rootIdHash)) return null;
      const id = state.admissionByScope.get(hash);
      const admission = activeAdmission(state, id);
      if (!admission || canonical(admission.scope) !== canonical(normalized) || !admission.allowedOperations.includes(operation)) return null;
      if ((state.dispatchCounts.get(id) ?? 0) >= admission.maxDispatches) return null;
      return { id, admission, scope: normalized, hash };
    };

    let operationTail = Promise.resolve();
    let queuedOperations = 0;
    const enqueue = callback => (...args) => {
      queuedOperations += 1;
      const operation = operationTail.then(async () => {
        try { return await callback(...args); }
        finally { queuedOperations -= 1; }
      });
      operationTail = operation.catch(() => {});
      return operation;
    };

    const api = {
      writerLockRecoveryEvidence: writerLock.recoveryEvidence,
      get status() { return snapshot(state); },
      getGlobalUnknownReviewContext() {
        if (closed) fail('LEDGER_CLOSED', 'ledger is closed');
        if (poisoned) fail('LEDGER_POISONED', 'ledger append failed; reopen requires manual review');
        if (!lockOwned) fail('WRITER_LOCKED', 'writer lock is no longer owned');
        return unknownReviewContext(state);
      },
      isScopeAllowed(scope, operation) {
        try {
          if (closed || poisoned || !lockOwned || queuedOperations > 0 || typeof operation !== 'string' || !TOOL_RE.test(operation)) return false;
          return findAdmission(scope, operation) !== null;
        } catch { return false; }
      },
      isLegacyObservedProjectNameHashBlocked(projectNameHash) {
        return typeof projectNameHash === 'string' && SHA256_RE.test(projectNameHash.toLowerCase()) && state.legacyObservedProjectNameHashes.has(projectNameHash.toLowerCase());
      },
      isDispatchIntentAllowed(intentId, scope, operation) {
        try {
          if (closed || poisoned || !lockOwned || typeof operation !== 'string' || !TOOL_RE.test(operation)) return false;
          const id = uuid(intentId, 'intentId');
          const normalized = normalizeScope(scope);
          const intent = state.intents.get(id);
          if (!intent || !state.pending.has(id) || state.pending.size !== 1 || state.globalUnknown || intent.operation !== operation || intent.scopeHash !== scopeHash(normalized) || intent.extensionInstanceId !== normalized.extensionInstanceId) return false;
          const admission = activeAdmission(state, intent.admissionId);
          return !!admission && canonical(admission.scope) === canonical(normalized) && admission.allowedOperations.includes(operation);
        } catch { return false; }
      },
      appendLegacyHold: enqueue(async ({ scopeHash: heldHash = null, oldExtensionInstanceId, reasonCode: reason } = {}) => {
        assertWritable();
        const normalizedExt = uuid(oldExtensionInstanceId, 'oldExtensionInstanceId');
        if (heldHash !== null && (typeof heldHash !== 'string' || !SHA256_RE.test(heldHash))) fail('INVALID_ARGUMENT', 'scopeHash must be null or a SHA-256 digest');
        await append({ type: 'LEGACY_HOLD', scopeHash: heldHash, oldExtensionInstanceId: normalizedExt, reasonCode: reasonCode(reason) });
        return api.status;
      }),
      quarantineScope: enqueue(async (scope, reason) => {
        assertWritable();
        let normalized;
        try { normalized = normalizeScope(scope); } catch (error) { await failUnknown('UNIDENTIFIED_SCOPE'); throw error; }
        await append({ type: 'SCOPE_QUARANTINE', scopeHash: scopeHash(normalized), extensionInstanceId: normalized.extensionInstanceId, reasonCode: reasonCode(reason) });
        return api.status;
      }),
      recordGlobalUnknown: enqueue(async (reason, sourceIntentId = null) => {
        assertWritable();
        const normalizedReason = reasonCode(reason);
        const id = sourceIntentId === null ? null : uuid(sourceIntentId, 'sourceIntentId');
        if (id !== null && !state.intents.has(id)) fail('INVALID_ARGUMENT', 'sourceIntentId is not present in this ledger');
        if (!findOpenIncidentForIntent(state, id)) await append({ type: 'GLOBAL_UNKNOWN', reasonCode: normalizedReason, sourceIntentId: id });
        return api.status;
      }),
      recordGlobalUnknownReview: enqueue(async (incidentSequence, incidentHash, {
        expectedLedgerSequence,
        expectedLedgerHash,
        outcome,
        evidenceHashes,
        approvalRef,
        userConfirmed,
      } = {}) => {
        assertWritable();
        const incident = findBoundIncident(incidentSequence, incidentHash, 'review');
        if (state.pending.size > 0) fail('UNRESOLVED_INTENT', 'UNKNOWN review requires all dispatch intents to be terminal');
        if (state.unmaterializedUnknowns.size > 0) fail('UNKNOWN_TRIGGER_UNMATERIALIZED', 'UNKNOWN review requires every UNKNOWN trigger to be attached to an incident');
        if (!UNKNOWN_REVIEW_OUTCOMES.has(outcome)) fail('INVALID_ARGUMENT', 'outcome must be NO_EFFECT_CONFIRMED, EFFECT_CONFIRMED_AND_CONTAINED, or INCONCLUSIVE');
        if (userConfirmed !== true) fail('USER_CONFIRMATION_REQUIRED', 'explicit confirmation is required to append a GLOBAL_UNKNOWN review');
        const hashes = normalizeEvidenceHashes(evidenceHashes);
        const reference = normalizeApprovalRef(approvalRef);
        assertCurrentHead(expectedLedgerSequence, expectedLedgerHash);
        const intent = state.intents.get(incident.sourceIntentId);
        const boundScope = incidentScope(state, incident);
        await append({
          type: 'GLOBAL_UNKNOWN_REVIEWED',
          incidentSequence: incident.sequence,
          incidentHash: incident.hash,
          sourceIntentId: incident.sourceIntentId,
          scopeHash: intent.scopeHash,
          scope: boundScope,
          operation: intent.operation,
          triggerEvents: incident.triggerEvents.map(trigger => ({ ...trigger })),
          expectedLedgerSequence: state.sequence,
          expectedLedgerHash: state.headHash,
          outcome,
          evidenceHashes: hashes,
          approvalRef: reference,
          userConfirmed: true,
        });
        const review = incident.latestReview;
        return Object.freeze({ reviewSequence: review.sequence, reviewHash: review.hash, status: api.status });
      }),
      releaseGlobalUnknown: enqueue(async (incidentSequence, incidentHash, reviewSequence, reviewHash, {
        expectedLedgerSequence,
        expectedLedgerHash,
        approvalRef,
        userConfirmed,
      } = {}) => {
        assertWritable();
        const incident = findBoundIncident(incidentSequence, incidentHash, 'release');
        if (state.pending.size > 0) fail('UNRESOLVED_INTENT', 'UNKNOWN release requires all dispatch intents to be terminal');
        if (state.unmaterializedUnknowns.size > 0) fail('UNKNOWN_TRIGGER_UNMATERIALIZED', 'UNKNOWN release requires every UNKNOWN trigger to be attached to an incident');
        const review = incident.latestReview;
        if (!review || review.sequence !== reviewSequence || review.hash !== reviewHash) fail('UNKNOWN_REVIEW_MISMATCH', 'release must reference the latest review for this incident');
        if (review.outcome === 'INCONCLUSIVE') fail('UNKNOWN_REVIEW_INCONCLUSIVE', 'an inconclusive review cannot release UNKNOWN');
        if (userConfirmed !== true) fail('USER_CONFIRMATION_REQUIRED', 'a separate explicit confirmation is required to release GLOBAL_UNKNOWN');
        const reference = normalizeApprovalRef(approvalRef);
        if (reference === review.approvalRef) fail('INVALID_ARGUMENT', 'release approvalRef must differ from the review approvalRef');
        assertCurrentHead(expectedLedgerSequence, expectedLedgerHash);
        const intent = state.intents.get(incident.sourceIntentId);
        const boundScope = incidentScope(state, incident);
        await append({
          type: 'GLOBAL_UNKNOWN_RELEASED',
          incidentSequence: incident.sequence,
          incidentHash: incident.hash,
          sourceIntentId: incident.sourceIntentId,
          scopeHash: intent.scopeHash,
          scope: boundScope,
          operation: intent.operation,
          triggerEvents: incident.triggerEvents.map(trigger => ({ ...trigger })),
          expectedLedgerSequence: state.sequence,
          expectedLedgerHash: state.headHash,
          reviewSequence: review.sequence,
          reviewHash: review.hash,
          approvalRef: reference,
          userConfirmed: true,
        });
        const released = state.globalUnknownIncidents.get(incident.sequence).release;
        return Object.freeze({ releaseSequence: released.sequence, releaseHash: released.hash, status: api.status });
      }),
      admitTestScope: enqueue(async (scope, { userConfirmed, approvalRef, allowedOperations, maxDispatches = 1 } = {}) => {
        assertWritable();
        const normalized = normalizeScope(scope);
        if (userConfirmed !== true) fail('TEST_ADMISSION_REJECTED', 'explicit user confirmation is required');
        const operations = normalizeAllowedOperations(allowedOperations);
        const reference = normalizeApprovalRef(approvalRef);
        if (!Number.isSafeInteger(maxDispatches) || maxDispatches < 1 || maxDispatches > 1000) fail('INVALID_ARGUMENT', 'maxDispatches must be between 1 and 1000');
        const hash = scopeHash(normalized);
        if (!state.hasHold) fail('TEST_ADMISSION_REJECTED', 'a Legacy Hold or scope quarantine must exist first');
        if (state.globalUnknown) fail('GLOBAL_UNKNOWN_LOCKED', 'global UNKNOWN requires an explicit incident-bound review and release');
        if (state.pending.size > 0) fail('UNRESOLVED_INTENT', 'unresolved dispatch intent prevents TEST admission');
        if (state.legacyObservedProjectNameHashes.has(normalized.projectNameHash)) fail('TEST_ADMISSION_REJECTED', 'the project observed during the legacy process hold remains blocked');
        if (state.oldExtensionIds.has(normalized.extensionInstanceId) || state.legacyHoldHashes.has(hash) || state.quarantinedHashes.has(hash) || state.quarantinedProjectNameHashes.has(normalized.projectNameHash) || state.quarantinedRootIdHashes.has(normalized.rootIdHash)) fail('TEST_ADMISSION_REJECTED', 'old or quarantined scope remains permanently blocked');
        if (state.scopeQuarantineProjectNameHashes.has(normalized.projectNameHash) || state.scopeQuarantineRootIdHashes.has(normalized.rootIdHash)) fail('TEST_ADMISSION_REJECTED', 'project name or root identity of a quarantined scope remains blocked; use a genuinely new TEST project');
        if (state.everAdmittedScopes.has(hash)) fail('TEST_ADMISSION_REJECTED', 'scope admission is one-use and cannot be repeated');
        const event = { type: 'TEST_SCOPE_ADMIT', admissionId: randomUUID().toLowerCase(), scope: normalized, allowedOperations: operations, maxDispatches, userConfirmed: true, approvalRef: reference };
        await append(event);
        return Object.freeze({ admissionId: event.admissionId, scopeHash: hash, status: api.status });
      }),
      revokeTestScope: enqueue(async (admissionId, reason) => {
        assertWritable();
        const id = uuid(admissionId, 'admissionId');
        if (!activeAdmission(state, id)) fail('INVALID_ARGUMENT', 'active TEST admission not found');
        await append({ type: 'TEST_SCOPE_REVOKED', admissionId: id, reasonCode: reasonCode(reason) });
        return api.status;
      }),
      beginDispatchIntent: enqueue(async (scope, operation) => {
        assertWritable();
        let admission;
        try { admission = findAdmission(scope, operation); } catch (error) {
          await failUnknown('UNIDENTIFIED_SCOPE');
          throw error;
        }
        if (!admission) fail(state.globalUnknown ? 'GLOBAL_UNKNOWN_LOCKED' : state.pending.size ? 'UNRESOLVED_INTENT' : 'SCOPE_BLOCKED', 'scope is not admitted for this exact operation');
        const intentId = randomUUID().toLowerCase();
        await append({ type: 'DISPATCH_INTENT', intentId, scopeHash: admission.hash, extensionInstanceId: admission.scope.extensionInstanceId, operation, admissionId: admission.id });
        return Object.freeze({ intentId, scopeHash: admission.hash, admissionId: admission.id });
      }),
      recordDispatchReceipt: enqueue(async (intentId, { executed, verified, executionUnknown = false, guardExecutionUnknown = false } = {}) => {
        assertWritable();
        const id = uuid(intentId, 'intentId');
        if (!state.pending.has(id)) fail('INVALID_ARGUMENT', 'intent is not unresolved');
        assertOutcome(executed, verified, executionUnknown, guardExecutionUnknown);
        const receiptNumber = (state.receipts.get(id) ?? 0) + 1;
        await append({ type: 'DISPATCH_RECEIPT', intentId: id, receiptNumber, executed, verified, executionUnknown, guardExecutionUnknown });
        if (executed === null || executionUnknown || guardExecutionUnknown) await failUnknown('RECEIPT_EXECUTION_UNKNOWN', id);
        return api.status;
      }),
      recordToolTerminal: enqueue(async (intentId, { success, executed, verified, executionUnknown = false, guardExecutionUnknown = false } = {}) => {
        assertWritable();
        const id = uuid(intentId, 'intentId');
        if (!state.pending.has(id)) fail('INVALID_ARGUMENT', 'intent is not unresolved');
        assertOutcome(executed, verified, executionUnknown, guardExecutionUnknown, success);
        const intent = state.intents.get(id);
        await append({ type: 'TOOL_TERMINAL', intentId: id, success, executed, verified, executionUnknown, guardExecutionUnknown });
        if (executed === null || executionUnknown || guardExecutionUnknown) await failUnknown('TERMINAL_EXECUTION_UNKNOWN', id);
        else if (executed === true && (!success || !verified)) {
          await append({ type: 'SCOPE_QUARANTINE', scopeHash: intent.scopeHash, extensionInstanceId: intent.extensionInstanceId, reasonCode: 'TOOL_UNVERIFIED_TERMINAL' });
        }
        return api.status;
      }),
      close: enqueue(async () => {
        if (closed) return;
        closed = true;
        try { await ledgerHandle.close(); } finally { await releaseOwnLock(); }
      }),
    };

    return api;
  } catch (error) {
    try { if (ledgerHandle) await ledgerHandle.close(); } catch { /* preserve the original failure */ }
    await releaseOwnLock();
    throw error;
  }
}

export const nativeScopeQuarantineLedgerFiles = Object.freeze({ ledger: LEDGER_NAME, marker: MARKER_NAME, lock: LOCK_NAME });
