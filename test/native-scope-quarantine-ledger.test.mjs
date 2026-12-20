import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, test } from 'node:test';
import { openNativeScopeQuarantineLedger, nativeScopeQuarantineLedgerFiles } from '../src/legacy/native-scope-quarantine-ledger.mjs';

const directories = new Set();
afterEach(async () => {
  for (const directory of directories) await rm(directory, { recursive: true, force: true });
  directories.clear();
});

const OLD_EXTENSION_ID = '11111111-1111-4111-8111-111111111111';
const NEW_EXTENSION_ID = '22222222-2222-4222-8222-222222222222';
const INITIAL_HOLD = { oldExtensionInstanceId: OLD_EXTENSION_ID, reasonCode: 'PREVIOUS_UNKNOWN_SCOPE' };

async function makeDirectory() {
  const directory = await mkdtemp(join(tmpdir(), 'native-scope-quarantine-'));
  directories.add(directory);
  return directory;
}

function scope(overrides = {}) {
  return {
    buildId: 'bitwig-extension-build-1334',
    extensionInstanceId: NEW_EXTENSION_ID,
    projectNameHash: 'a'.repeat(64),
    rootIdHash: 'b'.repeat(64),
    apiVersion: 25,
    bitwigVersion: '6.1',
    ...overrides,
  };
}

async function initialized(directory, hold = INITIAL_HOLD) {
  return openNativeScopeQuarantineLedger(directory, { initialize: true, legacyHold: hold });
}

async function createUnknownIncident(ledger, targetScope = scope(), { leaveIntentOpen = false } = {}) {
  await ledger.admitTestScope(targetScope, {
    userConfirmed: true,
    approvalRef: `chat:incident-admission-${targetScope.extensionInstanceId}`,
    allowedOperations: ['bitwig_get_transport'],
    maxDispatches: 1,
  });
  const intent = await ledger.beginDispatchIntent(targetScope, 'bitwig_get_transport');
  await ledger.recordDispatchReceipt(intent.intentId, { executed: null, verified: false, executionUnknown: true });
  if (!leaveIntentOpen) await ledger.recordToolTerminal(intent.intentId, { success: false, executed: null, verified: false, executionUnknown: true });
  const incident = ledger.getGlobalUnknownReviewContext().incidents.find(entry => entry.sourceIntentId === intent.intentId);
  assert.ok(incident, 'UNKNOWN must be represented by a hash-bound incident');
  return { intent, incident };
}

function expectedHead(ledger) {
  const context = ledger.getGlobalUnknownReviewContext();
  return { expectedLedgerSequence: context.expectedLedgerSequence, expectedLedgerHash: context.expectedLedgerHash };
}

function incidents(ledger) {
  return ledger.getGlobalUnknownReviewContext().incidents;
}

async function reviewIncident(ledger, incident, {
  outcome = 'NO_EFFECT_CONFIRMED',
  approvalRef = 'chat:unknown-review',
} = {}) {
  return ledger.recordGlobalUnknownReview(incident.sequence, incident.hash, {
    ...expectedHead(ledger),
    outcome,
    evidenceHashes: ['f'.repeat(64)],
    approvalRef,
    userConfirmed: true,
  });
}

async function appendHashValidEvent(path, event) {
  const text = await readFile(path, 'utf8');
  const records = text.trimEnd().split('\n').map(line => JSON.parse(line));
  const previousHash = records.at(-1).hash;
  const body = { version: 1, sequence: records.length + 1, previousHash, event };
  const hash = createHash('sha256').update(JSON.stringify(body), 'utf8').digest('hex');
  await writeFile(path, `${text}${JSON.stringify({ ...body, hash })}\n`, 'utf8');
}

async function assertCode(promise, code) {
  await assert.rejects(promise, error => error?.code === code, `expected ledger error code ${code}`);
}

test('replays a valid hash chain and preserves the exact admitted TEST scope', async () => {
  const directory = await makeDirectory();
  const ledger = await initialized(directory);
  const admitted = await ledger.admitTestScope(scope(), {
    userConfirmed: true,
    approvalRef: 'chat:approval-1',
    allowedOperations: ['bitwig_get_transport'],
    maxDispatches: 1,
  });
  assert.equal(ledger.isScopeAllowed(scope(), 'bitwig_get_transport'), true);
  assert.equal(ledger.status.sequence, 3);
  await ledger.close();

  const replayed = await openNativeScopeQuarantineLedger(directory);
  assert.equal(replayed.status.ledgerId.length, 36);
  assert.equal(replayed.status.sequence, 3);
  assert.equal(replayed.isScopeAllowed(scope(), 'bitwig_get_transport'), true);
  assert.equal(replayed.isScopeAllowed(scope(), 'bitwig_get_tracks'), false);
  assert.equal(replayed.isScopeAllowed(scope({ rootIdHash: 'c'.repeat(64) }), 'bitwig_get_transport'), false);
  assert.equal(admitted.scopeHash.length, 64);
  await replayed.close();
});

test('detects ledger tampering through the event hash chain', async () => {
  const directory = await makeDirectory();
  const ledger = await initialized(directory);
  await ledger.close();
  const ledgerPath = resolve(directory, nativeScopeQuarantineLedgerFiles.ledger);
  const original = await readFile(ledgerPath, 'utf8');
  await writeFile(ledgerPath, original.replace('PREVIOUS_UNKNOWN_SCOPE', 'PREVIOUS_UNKNOWN_SCOPX'), 'utf8');

  await assertCode(openNativeScopeQuarantineLedger(directory), 'LEDGER_CORRUPT');
});

test('rejects a partial final JSONL line and does not repair it', async () => {
  const directory = await makeDirectory();
  const ledger = await initialized(directory);
  await ledger.close();
  const ledgerPath = resolve(directory, nativeScopeQuarantineLedgerFiles.ledger);
  await writeFile(ledgerPath, `${await readFile(ledgerPath, 'utf8')} {"partial":`, 'utf8');

  await assertCode(openNativeScopeQuarantineLedger(directory), 'LEDGER_PARTIAL_LINE');
  assert.match(await readFile(ledgerPath, 'utf8'), /\{"partial":$/);
});

test('replay of an unresolved dispatch intent globally blocks scopes and admissions', async () => {
  const directory = await makeDirectory();
  const ledger = await initialized(directory);
  await ledger.admitTestScope(scope(), {
    userConfirmed: true,
    approvalRef: 'chat:approval-unresolved',
    allowedOperations: ['bitwig_get_transport'],
    maxDispatches: 2,
  });
  const intent = await ledger.beginDispatchIntent(scope(), 'bitwig_get_transport');
  assert.equal(intent.intentId.length, 36);
  await ledger.close();

  const replayed = await openNativeScopeQuarantineLedger(directory);
  assert.equal(replayed.status.unresolvedIntentCount, 1);
  assert.equal(replayed.isScopeAllowed(scope(), 'bitwig_get_transport'), false);
  await assertCode(replayed.admitTestScope(scope({ projectNameHash: 'd'.repeat(64) }), {
    userConfirmed: true,
    approvalRef: 'chat:approval-after-restart',
    allowedOperations: ['bitwig_get_transport'],
  }), 'UNRESOLVED_INTENT');
  await replayed.close();
});

test('concurrent dispatch attempts serialize so only one intent is recorded', async () => {
  const directory = await makeDirectory();
  const ledger = await initialized(directory);
  await ledger.admitTestScope(scope(), {
    userConfirmed: true,
    approvalRef: 'chat:serialized-intent',
    allowedOperations: ['bitwig_get_transport'],
    maxDispatches: 2,
  });
  const outcomes = await Promise.allSettled([
    ledger.beginDispatchIntent(scope(), 'bitwig_get_transport'),
    ledger.beginDispatchIntent(scope(), 'bitwig_get_transport'),
  ]);
  assert.equal(outcomes.filter(outcome => outcome.status === 'fulfilled').length, 1);
  assert.equal(outcomes.filter(outcome => outcome.status === 'rejected' && outcome.reason?.code === 'UNRESOLVED_INTENT').length, 1);
  assert.equal(ledger.status.unresolvedIntentCount, 1);
  await ledger.close();

  const replayed = await openNativeScopeQuarantineLedger(directory);
  assert.equal(replayed.status.unresolvedIntentCount, 1);
  await replayed.close();
});

test('unbound GLOBAL_UNKNOWN is fail-closed and cannot be overruled by TEST admission', async () => {
  const directory = await makeDirectory();
  const ledger = await initialized(directory);
  await ledger.recordGlobalUnknown('UNIDENTIFIED_NATIVE_SCOPE');
  await ledger.close();

  const replayed = await openNativeScopeQuarantineLedger(directory);
  assert.equal(replayed.status.globalUnknown, true);
  assert.equal(replayed.isScopeAllowed(scope(), 'bitwig_get_transport'), false);
  await assertCode(replayed.admitTestScope(scope(), {
    userConfirmed: true,
    approvalRef: 'chat:cannot-override-unknown',
    allowedOperations: ['bitwig_get_transport'],
  }), 'GLOBAL_UNKNOWN_LOCKED');
  await replayed.close();
});

test('an UNKNOWN receipt records a global incident before close and preserves it across restart', async () => {
  const directory = await makeDirectory();
  const ledger = await initialized(directory);
  await ledger.admitTestScope(scope(), {
    userConfirmed: true,
    approvalRef: 'chat:unknown-receipt',
    allowedOperations: ['bitwig_get_transport'],
  });
  const intent = await ledger.beginDispatchIntent(scope(), 'bitwig_get_transport');
  await ledger.recordDispatchReceipt(intent.intentId, { executed: null, verified: false, executionUnknown: true });
  await ledger.close();

  const onDisk = await readFile(resolve(directory, nativeScopeQuarantineLedgerFiles.ledger), 'utf8');
  assert.match(onDisk, /"type":"GLOBAL_UNKNOWN"/);
  const replayed = await openNativeScopeQuarantineLedger(directory);
  assert.equal(replayed.status.globalUnknown, true);
  assert.equal(replayed.status.unresolvedIntentCount, 1);
  assert.equal(replayed.isScopeAllowed(scope(), 'bitwig_get_transport'), false);
  await replayed.close();
});

test('append-only UNKNOWN review records exact evidence but keeps the lock after replay', async () => {
  const directory = await makeDirectory();
  const ledger = await initialized(directory);
  const { incident } = await createUnknownIncident(ledger);
  assert.equal(Object.hasOwn(ledger.status, 'globalUnknownIncidents'), false, 'incident details stay out of the runtime safety status surface');
  assert.equal(Object.hasOwn(ledger.status, 'ledgerHeadHash'), false, 'the append head is available only through the explicit local review context');
  const beforeReview = await readFile(resolve(directory, nativeScopeQuarantineLedgerFiles.ledger), 'utf8');
  const review = await reviewIncident(ledger, incident, { approvalRef: 'chat:incident-review-only' });

  const afterReview = await readFile(resolve(directory, nativeScopeQuarantineLedgerFiles.ledger), 'utf8');
  assert.ok(afterReview.startsWith(beforeReview), 'review must append without changing prior ledger bytes');
  assert.equal(ledger.status.globalUnknown, true, 'a review alone does not release the incident');
  assert.equal(incidents(ledger)[0].reviewCount, 1);
  assert.equal(incidents(ledger)[0].latestReview.hash, review.reviewHash);
  assert.equal(ledger.isScopeAllowed(scope(), 'bitwig_get_transport'), false);
  await ledger.close();

  const replayed = await openNativeScopeQuarantineLedger(directory);
  assert.equal(replayed.status.globalUnknown, true);
  assert.equal(incidents(replayed)[0].released, false);
  assert.equal(incidents(replayed)[0].latestReview.sequence, review.reviewSequence);
  await assertCode(replayed.admitTestScope(scope({ projectNameHash: 'c'.repeat(64), rootIdHash: 'd'.repeat(64) }), {
    userConfirmed: true,
    approvalRef: 'chat:admission-still-blocked',
    allowedOperations: ['bitwig_get_transport'],
  }), 'GLOBAL_UNKNOWN_LOCKED');
  await replayed.close();
});

test('UNKNOWN review rejects stale heads, altered incident bindings, missing evidence, and absent confirmation without appending', async () => {
  const directory = await makeDirectory();
  const ledger = await initialized(directory);
  const { incident } = await createUnknownIncident(ledger);
  const path = resolve(directory, nativeScopeQuarantineLedgerFiles.ledger);
  const before = await readFile(path, 'utf8');
  const valid = {
    ...expectedHead(ledger),
    outcome: 'NO_EFFECT_CONFIRMED',
    evidenceHashes: ['e'.repeat(64)],
    approvalRef: 'chat:review-validation',
    userConfirmed: true,
  };

  await assertCode(ledger.recordGlobalUnknownReview(incident.sequence, '0'.repeat(64), valid), 'UNKNOWN_INCIDENT_MISMATCH');
  await assertCode(ledger.recordGlobalUnknownReview(incident.sequence, incident.hash, {
    ...valid,
    expectedLedgerSequence: valid.expectedLedgerSequence - 1,
  }), 'STALE_LEDGER_HEAD');
  await assertCode(ledger.recordGlobalUnknownReview(incident.sequence, incident.hash, { ...valid, evidenceHashes: [] }), 'INVALID_ARGUMENT');
  await assertCode(ledger.recordGlobalUnknownReview(incident.sequence, incident.hash, { ...valid, userConfirmed: false }), 'USER_CONFIRMATION_REQUIRED');
  assert.equal(await readFile(path, 'utf8'), before, 'rejected review attempts must leave the ledger byte-for-byte unchanged');
  assert.equal(ledger.status.globalUnknown, true);
  await ledger.close();
});

test('explicit UNKNOWN release needs its own confirmation, leaves the old scope blocked, and creates no admission', async () => {
  const directory = await makeDirectory();
  const ledger = await initialized(directory);
  const oldScope = scope();
  const { incident } = await createUnknownIncident(ledger, oldScope);
  const inconclusive = await reviewIncident(ledger, incident, { outcome: 'INCONCLUSIVE', approvalRef: 'chat:review-inconclusive' });
  const beforeRejectedRelease = await readFile(resolve(directory, nativeScopeQuarantineLedgerFiles.ledger), 'utf8');
  await assertCode(ledger.releaseGlobalUnknown(incident.sequence, incident.hash, inconclusive.reviewSequence, inconclusive.reviewHash, {
    ...expectedHead(ledger), approvalRef: 'chat:release-inconclusive', userConfirmed: true,
  }), 'UNKNOWN_REVIEW_INCONCLUSIVE');
  assert.equal(await readFile(resolve(directory, nativeScopeQuarantineLedgerFiles.ledger), 'utf8'), beforeRejectedRelease);

  const determinate = await reviewIncident(ledger, incident, { outcome: 'EFFECT_CONFIRMED_AND_CONTAINED', approvalRef: 'chat:review-contained' });
  const beforeRelease = await readFile(resolve(directory, nativeScopeQuarantineLedgerFiles.ledger), 'utf8');
  const releaseArgs = () => ({ ...expectedHead(ledger), approvalRef: 'chat:release-confirmed', userConfirmed: true });
  await assertCode(ledger.releaseGlobalUnknown(incident.sequence, incident.hash, determinate.reviewSequence, determinate.reviewHash, {
    ...releaseArgs(), expectedLedgerHash: '0'.repeat(64),
  }), 'STALE_LEDGER_HEAD');
  await assertCode(ledger.releaseGlobalUnknown(incident.sequence, incident.hash, determinate.reviewSequence, determinate.reviewHash, {
    ...releaseArgs(), approvalRef: 'chat:review-contained',
  }), 'INVALID_ARGUMENT');
  await assertCode(ledger.releaseGlobalUnknown(incident.sequence, incident.hash, determinate.reviewSequence + 1, determinate.reviewHash, releaseArgs()), 'UNKNOWN_REVIEW_MISMATCH');
  await assertCode(ledger.releaseGlobalUnknown(incident.sequence, incident.hash, determinate.reviewSequence, determinate.reviewHash, {
    ...releaseArgs(), userConfirmed: false,
  }), 'USER_CONFIRMATION_REQUIRED');
  assert.equal(await readFile(resolve(directory, nativeScopeQuarantineLedgerFiles.ledger), 'utf8'), beforeRelease, 'rejected releases must not append');

  const priorLedgerBytes = await readFile(resolve(directory, nativeScopeQuarantineLedgerFiles.ledger), 'utf8');
  const released = await ledger.releaseGlobalUnknown(incident.sequence, incident.hash, determinate.reviewSequence, determinate.reviewHash, releaseArgs());
  const afterRelease = await readFile(resolve(directory, nativeScopeQuarantineLedgerFiles.ledger), 'utf8');
  assert.ok(afterRelease.startsWith(priorLedgerBytes), 'release must append without rewriting the event history');
  assert.equal(released.status.globalUnknown, false);
  assert.equal(released.status.defaultLocked, true, 'the pre-existing hold remains');
  assert.equal(released.status.activeTestAdmissionCount, 0, 'the failed admission is revoked as part of quarantining its scope');
  assert.equal(ledger.isScopeAllowed(oldScope, 'bitwig_get_transport'), false);
  await assertCode(ledger.admitTestScope(oldScope, {
    userConfirmed: true, approvalRef: 'chat:old-scope-reuse', allowedOperations: ['bitwig_get_transport'],
  }), 'TEST_ADMISSION_REJECTED');
  await assertCode(ledger.admitTestScope(scope({ extensionInstanceId: '33333333-3333-4333-8333-333333333333' }), {
    userConfirmed: true, approvalRef: 'chat:same-project-new-extension', allowedOperations: ['bitwig_get_transport'],
  }), 'TEST_ADMISSION_REJECTED');

  const freshScope = scope({
    extensionInstanceId: '44444444-4444-4444-8444-444444444444',
    projectNameHash: 'c'.repeat(64),
    rootIdHash: 'd'.repeat(64),
  });
  assert.equal(ledger.isScopeAllowed(freshScope, 'bitwig_get_transport'), false, 'release must not create a new admission');
  const freshAdmission = await ledger.admitTestScope(freshScope, {
    userConfirmed: true,
    approvalRef: 'chat:fresh-scope-requires-separate-admission',
    allowedOperations: ['bitwig_get_transport'],
  });
  assert.equal(freshAdmission.status.globalUnknown, false);
  assert.equal(ledger.isScopeAllowed(freshScope, 'bitwig_get_transport'), true);
  await ledger.close();

  const replayed = await openNativeScopeQuarantineLedger(directory);
  assert.equal(replayed.status.globalUnknown, false);
  assert.equal(incidents(replayed)[0].released, true);
  assert.equal(replayed.isScopeAllowed(oldScope, 'bitwig_get_transport'), false);
  assert.equal(replayed.isScopeAllowed(freshScope, 'bitwig_get_transport'), true);
  await replayed.close();
});

test('a later UNKNOWN after an explicit release is a new incident and relocks the ledger', async () => {
  const directory = await makeDirectory();
  const ledger = await initialized(directory);
  const first = await createUnknownIncident(ledger, scope());
  const firstReview = await reviewIncident(ledger, first.incident, { approvalRef: 'chat:first-incident-review' });
  await ledger.releaseGlobalUnknown(first.incident.sequence, first.incident.hash, firstReview.reviewSequence, firstReview.reviewHash, {
    ...expectedHead(ledger), approvalRef: 'chat:first-incident-release', userConfirmed: true,
  });

  const nextScope = scope({
    extensionInstanceId: '33333333-3333-4333-8333-333333333333',
    projectNameHash: 'c'.repeat(64),
    rootIdHash: 'd'.repeat(64),
  });
  const second = await createUnknownIncident(ledger, nextScope);
  assert.equal(ledger.status.globalUnknown, true);
  assert.equal(incidents(ledger).length, 2);
  assert.equal(incidents(ledger)[0].released, true);
  assert.equal(incidents(ledger)[1].released, false);
  await ledger.close();

  const replayed = await openNativeScopeQuarantineLedger(directory);
  assert.equal(replayed.status.globalUnknown, true);
  assert.equal(incidents(replayed)[1].sourceIntentId, second.intent.intentId);
  assert.equal(replayed.isScopeAllowed(nextScope, 'bitwig_get_transport'), false);
  await replayed.close();
});

test('releasing one incident leaves a separate unbound UNKNOWN incident locked', async () => {
  const directory = await makeDirectory();
  const ledger = await initialized(directory);
  const first = await createUnknownIncident(ledger);
  await ledger.recordGlobalUnknown('SEPARATE_UNIDENTIFIED_FAILURE');
  assert.equal(incidents(ledger).length, 2);

  const review = await reviewIncident(ledger, first.incident, { approvalRef: 'chat:bound-incident-review' });
  await ledger.releaseGlobalUnknown(first.incident.sequence, first.incident.hash, review.reviewSequence, review.reviewHash, {
    ...expectedHead(ledger), approvalRef: 'chat:bound-incident-release', userConfirmed: true,
  });
  assert.equal(ledger.status.globalUnknown, true, 'the second, unbound incident remains unresolved');
  assert.equal(incidents(ledger).filter(entry => !entry.released).length, 1);
  assert.equal(incidents(ledger)[1].sourceIntentId, null);
  await assertCode(ledger.recordGlobalUnknownReview(incidents(ledger)[1].sequence, incidents(ledger)[1].hash, {
    ...expectedHead(ledger),
    outcome: 'NO_EFFECT_CONFIRMED', evidenceHashes: ['a'.repeat(64)], approvalRef: 'chat:unbound-review', userConfirmed: true,
  }), 'UNKNOWN_INCIDENT_UNBOUND');
  await ledger.close();

  const replayed = await openNativeScopeQuarantineLedger(directory);
  assert.equal(replayed.status.globalUnknown, true);
  assert.equal(incidents(replayed).filter(entry => !entry.released).length, 1);
  await replayed.close();
});

test('an open UNKNOWN intent cannot be reviewed or released', async () => {
  const directory = await makeDirectory();
  const ledger = await initialized(directory);
  const { incident } = await createUnknownIncident(ledger, scope(), { leaveIntentOpen: true });
  await assertCode(reviewIncident(ledger, incident), 'UNRESOLVED_INTENT');
  await assertCode(ledger.releaseGlobalUnknown(incident.sequence, incident.hash, 1, 'a'.repeat(64), {
    ...expectedHead(ledger), approvalRef: 'chat:open-intent-release', userConfirmed: true,
  }), 'UNRESOLVED_INTENT');
  assert.equal(ledger.status.globalUnknown, true);
  assert.equal(ledger.status.unresolvedIntentCount, 1);
  await ledger.close();
});

test('UNKNOWN receipt without its GLOBAL_UNKNOWN event remains locked and is not repaired on open', async () => {
  const directory = await makeDirectory();
  const ledger = await initialized(directory);
  await ledger.admitTestScope(scope(), {
    userConfirmed: true,
    approvalRef: 'chat:orphaned-unknown-receipt',
    allowedOperations: ['bitwig_get_transport'],
  });
  const intent = await ledger.beginDispatchIntent(scope(), 'bitwig_get_transport');
  await ledger.recordDispatchReceipt(intent.intentId, { executed: null, verified: false, executionUnknown: true });
  await ledger.close();

  const path = resolve(directory, nativeScopeQuarantineLedgerFiles.ledger);
  const complete = await readFile(path, 'utf8');
  const records = complete.trimEnd().split('\n');
  assert.equal(JSON.parse(records.at(-1)).event.type, 'GLOBAL_UNKNOWN');
  const prefixOnly = `${records.slice(0, -1).join('\n')}\n`;
  await writeFile(path, prefixOnly, 'utf8');

  const reopened = await openNativeScopeQuarantineLedger(directory);
  assert.equal(reopened.status.globalUnknown, true);
  assert.equal(reopened.getGlobalUnknownReviewContext().unmaterializedUnknowns.length, 1);
  assert.equal(incidents(reopened).length, 0);
  assert.equal(reopened.status.sequence, records.length - 1);
  await reopened.close();
  assert.equal(await readFile(path, 'utf8'), prefixOnly, 'reopen must not synthesize a missing incident event');
});

test('replay rejects a hash-valid release without a preceding valid review event', async () => {
  const directory = await makeDirectory();
  const ledger = await initialized(directory);
  const oldScope = scope();
  const { intent, incident } = await createUnknownIncident(ledger, oldScope);
  const forgedRelease = {
    type: 'GLOBAL_UNKNOWN_RELEASED',
    incidentSequence: incident.sequence,
    incidentHash: incident.hash,
    sourceIntentId: intent.intentId,
    scopeHash: intent.scopeHash,
    scope: oldScope,
    operation: 'bitwig_get_transport',
    triggerEvents: incident.triggerEvents,
    ...expectedHead(ledger),
    reviewSequence: ledger.status.sequence,
    reviewHash: 'a'.repeat(64),
    approvalRef: 'chat:forged-release',
    userConfirmed: true,
  };
  const path = resolve(directory, nativeScopeQuarantineLedgerFiles.ledger);
  await ledger.close();
  await appendHashValidEvent(path, forgedRelease);

  await assertCode(openNativeScopeQuarantineLedger(directory), 'LEDGER_CORRUPT');
});

test('old extension instance and quarantined old scope remain blocked', async () => {
  const directory = await makeDirectory();
  const ledger = await initialized(directory);
  const oldScope = scope({ extensionInstanceId: OLD_EXTENSION_ID, buildId: 'previous-build' });
  await ledger.quarantineScope(oldScope, 'STALE_EXTENSION_SCOPE');
  assert.equal(ledger.isScopeAllowed(oldScope, 'bitwig_get_transport'), false);
  await assertCode(ledger.admitTestScope(oldScope, {
    userConfirmed: true,
    approvalRef: 'chat:old-scope',
    allowedOperations: ['bitwig_get_transport'],
  }), 'TEST_ADMISSION_REJECTED');
  await assertCode(ledger.admitTestScope(scope({ extensionInstanceId: OLD_EXTENSION_ID, projectNameHash: 'd'.repeat(64) }), {
    userConfirmed: true,
    approvalRef: 'chat:old-extension-new-project',
    allowedOperations: ['bitwig_get_transport'],
  }), 'TEST_ADMISSION_REJECTED');
  await ledger.close();

  const replayed = await openNativeScopeQuarantineLedger(directory);
  assert.equal(replayed.isScopeAllowed(oldScope, 'bitwig_get_transport'), false);
  assert.equal(replayed.status.defaultLocked, true);
  await replayed.close();
});

test('migrates a process-wide hold without guessing the blocked scope and admits only a distinct exact TEST project', async () => {
  const directory = await makeDirectory();
  const observed = scope();
  const ledger = await openNativeScopeQuarantineLedger(directory, {
    initialize: true,
    legacyProcessHold: {
      buildId: observed.buildId,
      extensionInstanceId: observed.extensionInstanceId,
      projectNameHash: observed.projectNameHash,
      apiVersion: 25,
      bitwigVersion: '6.1',
      blockedScopeCount: 1,
      unidentifiedFailure: false,
      capacityExceeded: false,
      reasonCode: 'LEGACY_PROCESS_QUARANTINE',
    },
  });
  assert.equal(ledger.status.legacyProcessHoldPresent, true);
  assert.equal(ledger.status.legacyObservedProjectCount, 1);
  assert.equal(ledger.status.legacyBlockedScopeCount, 1);
  assert.equal(ledger.isLegacyObservedProjectNameHashBlocked(observed.projectNameHash), true);
  assert.equal(ledger.isLegacyObservedProjectNameHashBlocked('d'.repeat(64)), false);
  assert.equal(ledger.status.defaultLocked, true);
  assert.equal(ledger.status.globalUnknown, false);
  assert.equal(ledger.status.oldExtensionInstanceCount, 0, 'migration must not claim an unexported blocked extension id');
  assert.equal(ledger.isScopeAllowed(observed, 'bitwig_get_transport'), false);
  await assertCode(ledger.admitTestScope(observed, {
    userConfirmed: true,
    approvalRef: 'chat:legacy-project-must-stay-blocked',
    allowedOperations: ['bitwig_get_transport'],
  }), 'TEST_ADMISSION_REJECTED');
  await assertCode(ledger.admitTestScope(scope({
    extensionInstanceId: '33333333-3333-4333-8333-333333333333',
  }), {
    userConfirmed: true,
    approvalRef: 'chat:same-project-new-extension-still-blocked',
    allowedOperations: ['bitwig_get_transport'],
  }), 'TEST_ADMISSION_REJECTED');

  const freshProject = scope({ projectNameHash: 'c'.repeat(64) });
  const admission = await ledger.admitTestScope(freshProject, {
    userConfirmed: true,
    approvalRef: 'chat:new-isolated-test-project',
    allowedOperations: ['bitwig_get_transport'],
    maxDispatches: 1,
  });
  assert.equal(admission.scopeHash.length, 64);
  assert.equal(ledger.isScopeAllowed(freshProject, 'bitwig_get_transport'), true);
  assert.equal(ledger.isScopeAllowed(observed, 'bitwig_get_transport'), false);
  await ledger.close();

  const replayed = await openNativeScopeQuarantineLedger(directory);
  assert.equal(replayed.status.legacyProcessHoldPresent, true);
  assert.equal(replayed.status.globalUnknown, false);
  assert.equal(replayed.isScopeAllowed(freshProject, 'bitwig_get_transport'), true);
  assert.equal(replayed.isScopeAllowed(observed, 'bitwig_get_transport'), false);
  await replayed.close();
});

test('legacy process hold refuses unidentified, overflow, or wrong-version runtime state', async () => {
  const valid = {
    buildId: 'candidate-build',
    extensionInstanceId: NEW_EXTENSION_ID,
    projectNameHash: 'a'.repeat(64),
    apiVersion: 25,
    bitwigVersion: '6.1',
    blockedScopeCount: 1,
    unidentifiedFailure: false,
    capacityExceeded: false,
    reasonCode: 'LEGACY_PROCESS_QUARANTINE',
  };
  for (const override of [
    { unidentifiedFailure: true },
    { capacityExceeded: true },
    { apiVersion: 24 },
    { bitwigVersion: '6.0' },
    { blockedScopeCount: 0 },
  ]) {
    const directory = await makeDirectory();
    await assertCode(openNativeScopeQuarantineLedger(directory, {
      initialize: true,
      legacyProcessHold: { ...valid, ...override },
    }), 'INVALID_ARGUMENT');
  }
});

test('one exact scope is admitted once; altered or repeated scopes cannot dispatch', async () => {
  const directory = await makeDirectory();
  const ledger = await initialized(directory);
  await ledger.admitTestScope(scope(), {
    userConfirmed: true,
    approvalRef: 'chat:exact-scope-approval',
    allowedOperations: ['bitwig_get_transport'],
    maxDispatches: 1,
  });
  await assertCode(ledger.admitTestScope(scope(), {
    userConfirmed: true,
    approvalRef: 'chat:duplicate-scope',
    allowedOperations: ['bitwig_get_transport'],
  }), 'TEST_ADMISSION_REJECTED');
  assert.equal(ledger.isScopeAllowed(scope({ projectNameHash: 'e'.repeat(64) }), 'bitwig_get_transport'), false);
  await assertCode(ledger.beginDispatchIntent(scope({ projectNameHash: 'e'.repeat(64) }), 'bitwig_get_transport'), 'SCOPE_BLOCKED');

  const intent = await ledger.beginDispatchIntent(scope(), 'bitwig_get_transport');
  assert.equal(ledger.isDispatchIntentAllowed(intent.intentId, scope(), 'bitwig_get_transport'), true);
  await ledger.recordDispatchReceipt(intent.intentId, { executed: true, verified: true });
  await ledger.recordToolTerminal(intent.intentId, { success: true, executed: true, verified: true });
  assert.equal(ledger.isDispatchIntentAllowed(intent.intentId, scope(), 'bitwig_get_transport'), false);
  assert.equal(ledger.isScopeAllowed(scope(), 'bitwig_get_transport'), false, 'dispatch budget is consumed');
  await ledger.close();

  const replayed = await openNativeScopeQuarantineLedger(directory);
  assert.equal(replayed.status.unresolvedIntentCount, 0);
  assert.equal(replayed.isScopeAllowed(scope(), 'bitwig_get_transport'), false);
  await replayed.close();
});

test('executed but unverified terminal quarantines its scope across restart', async () => {
  const directory = await makeDirectory();
  const ledger = await initialized(directory);
  await ledger.admitTestScope(scope(), {
    userConfirmed: true,
    approvalRef: 'chat:terminal-quarantine',
    allowedOperations: ['bitwig_get_transport'],
    maxDispatches: 2,
  });
  const intent = await ledger.beginDispatchIntent(scope(), 'bitwig_get_transport');
  await ledger.recordToolTerminal(intent.intentId, { success: false, executed: true, verified: false });
  assert.equal(ledger.status.unresolvedIntentCount, 0);
  assert.equal(ledger.isScopeAllowed(scope(), 'bitwig_get_transport'), false);
  await ledger.close();

  const replayed = await openNativeScopeQuarantineLedger(directory);
  assert.equal(replayed.isScopeAllowed(scope(), 'bitwig_get_transport'), false);
  assert.equal(replayed.status.oldExtensionInstanceCount, 2);
  await replayed.close();
});

test('successful dry-run terminal may remain unverified when no native mutation executed', async () => {
  const directory = await makeDirectory();
  const ledger = await initialized(directory);
  await ledger.admitTestScope(scope(), {
    userConfirmed: true,
    approvalRef: 'chat:dry-run-no-mutation',
    allowedOperations: ['bitwig_get_transport'],
    maxDispatches: 1,
  });
  const intent = await ledger.beginDispatchIntent(scope(), 'bitwig_get_transport');
  await ledger.recordToolTerminal(intent.intentId, { success: true, executed: false, verified: false });
  assert.equal(ledger.status.unresolvedIntentCount, 0);
  assert.equal(ledger.status.globalUnknown, false);
  assert.equal(ledger.isScopeAllowed(scope(), 'bitwig_get_transport'), false, 'one-use admission is consumed');
  await ledger.close();

  const replayed = await openNativeScopeQuarantineLedger(directory);
  assert.equal(replayed.status.quarantinedScopeCount, 0);
  assert.equal(replayed.status.globalUnknown, false);
  await replayed.close();
});

test('missing initialized ledger cannot be recreated by initialization', async () => {
  const directory = await makeDirectory();
  const ledger = await initialized(directory);
  await ledger.close();
  await unlink(resolve(directory, nativeScopeQuarantineLedgerFiles.ledger));

  await assertCode(openNativeScopeQuarantineLedger(directory), 'LEDGER_MISSING');
  await assertCode(openNativeScopeQuarantineLedger(directory, { initialize: true, legacyHold: INITIAL_HOLD }), 'LEDGER_MISSING');
});

test('a pre-existing lock is never removed as a stale lock', async () => {
  const directory = await makeDirectory();
  const lockPath = resolve(directory, nativeScopeQuarantineLedgerFiles.lock);
  await writeFile(lockPath, 'stale-lock-from-previous-process\n', 'utf8');

  await assertCode(initialized(directory), 'WRITER_LOCKED');
  assert.equal(await readFile(lockPath, 'utf8'), 'stale-lock-from-previous-process\n');
});

test('a scope closed by SCOPE_QUARANTINE blocks new admissions sharing its root or project identity', async () => {
  // Native 2026-12-20: a second TEST copy of the same template kept rootIdHash b24ef195...
  // of the just-quarantined scope and was admitted anyway.
  const directory = await makeDirectory();
  const ledger = await initialized(directory);
  await ledger.admitTestScope(scope(), { userConfirmed: true, approvalRef: 'chat:first-copy', allowedOperations: ['bitwig_get_transport'] });
  await ledger.quarantineScope(scope(), 'TOOL_UNVERIFIED_TERMINAL');
  const otherInstance = '44444444-4444-4444-8444-444444444444';
  const sameRoot = scope({ extensionInstanceId: otherInstance, projectNameHash: 'c'.repeat(64) });
  await assertCode(ledger.admitTestScope(sameRoot, { userConfirmed: true, approvalRef: 'chat:same-root-copy', allowedOperations: ['bitwig_get_transport'] }), 'TEST_ADMISSION_REJECTED');
  const sameName = scope({ extensionInstanceId: otherInstance, rootIdHash: 'd'.repeat(64) });
  await assertCode(ledger.admitTestScope(sameName, { userConfirmed: true, approvalRef: 'chat:same-name-copy', allowedOperations: ['bitwig_get_transport'] }), 'TEST_ADMISSION_REJECTED');
  const fresh = scope({ extensionInstanceId: otherInstance, projectNameHash: 'e'.repeat(64), rootIdHash: 'f'.repeat(64) });
  await ledger.admitTestScope(fresh, { userConfirmed: true, approvalRef: 'chat:fresh-project', allowedOperations: ['bitwig_get_transport'] });
  await ledger.close();
  const replayed = await openNativeScopeQuarantineLedger(directory);
  await assertCode(replayed.admitTestScope(scope({ extensionInstanceId: '55555555-5555-4555-8555-555555555555', projectNameHash: '9'.repeat(64) }), { userConfirmed: true, approvalRef: 'chat:after-replay', allowedOperations: ['bitwig_get_transport'] }), 'TEST_ADMISSION_REJECTED');
  await replayed.close();
});
