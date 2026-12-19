import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openNativeScopeQuarantineLedger, nativeScopeQuarantineLedgerFiles as files } from '../src/legacy/native-scope-quarantine-ledger.mjs';
import { createNativeScopeAdmissionRuntime } from '../src/legacy/native-scope-admission-runtime.mjs';

const hash = value => createHash('sha256').update(value).digest('hex');
const oldProject = 'MCP TEST Historical Known Unverified';
const scope = (overrides = {}) => ({ buildId: 'qa-new-build', extensionInstanceId: '22222222-2222-4222-8222-222222222222', projectNameHash: hash('MCP TEST Fresh QA'), rootIdHash: hash('new-root'), apiVersion: 25, bitwigVersion: '6.1', ...overrides });
async function fixture(run) {
  const directory = await mkdtemp(join(tmpdir(), 'full192-independent-qa-'));
  let ledger;
  try {
    ledger = await openNativeScopeQuarantineLedger(directory, { initialize: true, legacyProcessHold: {
      buildId: 'qa-legacy-build', extensionInstanceId: '11111111-1111-4111-8111-111111111111',
      projectNameHash: hash(oldProject), apiVersion: 25, bitwigVersion: '6.1', blockedScopeCount: 1,
      unidentifiedFailure: false, capacityExceeded: false, reasonCode: 'LEGACY_PROCESS_QUARANTINE',
    } });
    await run({ directory, get ledger() { return ledger; }, async reopen() { await ledger.close(); ledger = await openNativeScopeQuarantineLedger(directory); return ledger; } });
  } finally { await ledger?.close(); await rm(directory, { recursive: true, force: true }); }
}
const admissionOptions = { userConfirmed: true, approvalRef: 'FULL192-INDEPENDENT-OFFLINE-QA', allowedOperations: ['bitwig_set_absolute_midi_note'], maxDispatches: 2 };

test('historical project remains blocked across build, extension and root changes without any Bridge RPC', async () => fixture(async f => {
  const before = await readFile(join(f.directory, files.ledger));
  for (const identity of [scope(), scope({ buildId: 'another-build', extensionInstanceId: '33333333-3333-4333-8333-333333333333', rootIdHash: hash('another-root') })]) {
    await assert.rejects(f.ledger.admitTestScope({ ...identity, projectNameHash: hash(oldProject) }, admissionOptions), { code: 'TEST_ADMISSION_REJECTED' });
    let calls = 0;
    const runtime = createNativeScopeAdmissionRuntime({ ledger: f.ledger, bridge: {
      connected: true, compatible: true, connectionGeneration: 1, scopeGeneration: 1,
      state: { ...identity, projectName: oldProject }, async call() { calls++; assert.fail('historical scope must be blocked before RPC'); },
    } });
    assert.equal((await runtime.probeScope()).blockedByLegacyProject, true);
    await assert.rejects(runtime.admitCurrentTestScope(admissionOptions), { code: 'TEST_SCOPE_BLOCKED' });
    assert.equal(calls, 0);
  }
  assert.deepEqual(await readFile(join(f.directory, files.ledger)), before, 'failed historical admissions do not rewrite history');
  await f.reopen();
  assert.equal(f.ledger.isLegacyObservedProjectNameHashBlocked(hash(oldProject)), true);
}));

test('absolute MIDI local-cell success cannot clear executed-unverified quarantine after replay', async () => fixture(async f => {
  const oldBytes = await readFile(join(f.directory, files.ledger));
  const marker = await readFile(join(f.directory, files.marker));
  const fresh = scope();
  await f.ledger.admitTestScope(fresh, admissionOptions);
  const { intentId } = await f.ledger.beginDispatchIntent(fresh, 'bitwig_set_absolute_midi_note');
  await f.ledger.recordDispatchReceipt(intentId, { executed: true, verified: false });
  await f.ledger.recordToolTerminal(intentId, { success: false, executed: true, verified: false });
  assert.equal(f.ledger.status.globalUnknown, false, 'known returned write is not invented UNKNOWN');
  assert.equal(f.ledger.status.unresolvedIntentCount, 0);
  assert.equal(f.ledger.isScopeAllowed(fresh, 'bitwig_set_absolute_midi_note'), false);
  assert.equal(f.ledger.status.quarantinedScopeCount, 1);
  const after = await readFile(join(f.directory, files.ledger));
  assert.deepEqual(after.subarray(0, oldBytes.length), oldBytes, 'all legacy bytes remain an unchanged prefix');
  await f.reopen();
  assert.equal(f.ledger.status.legacyBlockedScopeCount, 1);
  assert.equal(f.ledger.status.quarantinedScopeCount, 1);
  assert.equal(f.ledger.isLegacyObservedProjectNameHashBlocked(hash(oldProject)), true);
  assert.equal(f.ledger.isScopeAllowed(fresh, 'bitwig_set_absolute_midi_note'), false);
  assert.deepEqual(await readFile(join(f.directory, files.marker)), marker);
}));

test('closing with unresolved intent preserves bytes and restart refuses all new admissions', async () => fixture(async f => {
  await f.ledger.admitTestScope(scope(), admissionOptions);
  await f.ledger.beginDispatchIntent(scope(), 'bitwig_set_absolute_midi_note');
  const before = await readFile(join(f.directory, files.ledger));
  await f.reopen();
  assert.equal(f.ledger.status.unresolvedIntentCount, 1);
  assert.equal(f.ledger.status.globalUnknown, false, 'an unresolved intent blocks independently without inventing a GLOBAL_UNKNOWN event');
  assert.equal(f.ledger.isScopeAllowed(scope(), 'bitwig_set_absolute_midi_note'), false);
  await assert.rejects(f.ledger.admitTestScope(scope({ projectNameHash: hash('MCP TEST Another') }), admissionOptions), { code: 'UNRESOLVED_INTENT' });
  assert.deepEqual(await readFile(join(f.directory, files.ledger)), before, 'replay and denial never manufacture a repair event');
}));
