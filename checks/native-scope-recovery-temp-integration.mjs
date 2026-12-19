// Real Windows integration. Operates exclusively inside a fresh OS temp folder.
import assert from 'node:assert/strict';
import { mkdtemp, readFile, writeFile, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openNativeScopeQuarantineLedger, nativeScopeQuarantineLedgerFiles as names } from '../src/legacy/native-scope-quarantine-ledger.mjs';

const directory = await mkdtemp(join(tmpdir(), 'full192-recovery-integration-'));
let active;
try {
  active = await openNativeScopeQuarantineLedger(directory, { initialize: true, legacyHold: { oldExtensionInstanceId: '11111111-1111-4111-8111-111111111111', reasonCode: 'HISTORICAL_HOLD' } });
  const initialStatus = active.status;
  const before = Object.fromEntries(await Promise.all([names.ledger, names.marker].map(async name => [name, await readFile(join(directory, name))])));
  await assert.rejects(openNativeScopeQuarantineLedger(directory, { recoverWriterLock: { evidenceDirectory: join(directory, 'evidence') } }), error => error.code === 'WRITER_LOCKED');
  await active.close(); active = null;
  const legacyBytes = Buffer.from('22222222-2222-4222-8222-222222222222\n');
  await writeFile(join(directory, names.lock), legacyBytes);
  const originalLockInode = (await stat(join(directory, names.lock), { bigint: true })).ino;
  await assert.rejects(openNativeScopeQuarantineLedger(directory), error => error.code === 'WRITER_LOCKED');
  active = await openNativeScopeQuarantineLedger(directory, { recoverWriterLock: { evidenceDirectory: join(directory, 'evidence') } });
  assert.equal((await stat(join(directory, names.lock), { bigint: true })).ino, originalLockInode, 'reconciliation must retain the original lock file identity');
  assert.deepEqual(active.status, initialStatus);
  assert.ok(active.writerLockRecoveryEvidence);
  assert.deepEqual(await readFile(join(active.writerLockRecoveryEvidence, names.lock)), legacyBytes);
  for (const name of [names.ledger, names.marker]) {
    assert.deepEqual(await readFile(join(directory, name)), before[name]);
    assert.deepEqual(await readFile(join(active.writerLockRecoveryEvidence, name)), before[name]);
  }
  assert.equal((await readdir(active.writerLockRecoveryEvidence)).length, 4);
  const recoveredOwner = JSON.parse(await readFile(join(directory, names.lock), 'utf8'));
  assert.equal(recoveredOwner.version, 2);
  assert.equal(recoveredOwner.pid, process.pid);
  await active.close(); active = null;
  active = await openNativeScopeQuarantineLedger(directory);
  assert.deepEqual(active.status, initialStatus);
  await active.close(); active = null;
  const deadOwnerBytes = Buffer.from(JSON.stringify({ version: 2, token: '33333333-3333-4333-8333-333333333333', pid: 2147483647, processStart: '2026-10-30T10:00:00.0000000Z', executable: process.execPath }) + '\n');
  await writeFile(join(directory, names.lock), deadOwnerBytes);
  const contenders = await Promise.allSettled([0, 1].map(() => openNativeScopeQuarantineLedger(directory, { recoverWriterLock: { evidenceDirectory: join(directory, 'evidence') } })));
  assert.equal(contenders.filter(result => result.status === 'fulfilled').length, 1, 'exactly one reconciliation may own the writer');
  const rejected = contenders.find(result => result.status === 'rejected');
  assert.ok(['WRITER_LOCKED', 'WRITER_LOCK_CHANGED', 'WRITER_ACTIVE'].includes(rejected.reason.code));
  active = contenders.find(result => result.status === 'fulfilled').value;
  assert.deepEqual(active.status, initialStatus);
  await active.close(); active = null;
  await writeFile(join(directory, names.lock), 'unknown-owner-record\n');
  await assert.rejects(openNativeScopeQuarantineLedger(directory, { recoverWriterLock: { evidenceDirectory: join(directory, 'evidence') } }), error => error.code === 'WRITER_OWNER_UNKNOWN');
  assert.equal(await readFile(join(directory, names.lock), 'utf8'), 'unknown-owner-record\n');
  await writeFile(join(directory, names.lock), legacyBytes);
  await writeFile(join(directory, names.ledger), Buffer.concat([before[names.ledger], Buffer.from('partial')]));
  await assert.rejects(openNativeScopeQuarantineLedger(directory, { recoverWriterLock: { evidenceDirectory: join(directory, 'evidence') } }), error => error.code === 'LEDGER_PARTIAL_LINE');
  assert.deepEqual(await readFile(join(directory, names.lock)), legacyBytes, 'corrupt ledger must prevent lock adoption');
  assert.deepEqual(await readFile(join(directory, names.marker)), before[names.marker]);
  console.log('WINDOWS_TEMP_RECOVERY_INTEGRATION_PASS: active handle blocked; legacy orphan adopted in place; exact before-state evidence; unchanged ledger/marker/hold; normal restart; structured dead owner; concurrent recovery single winner; unknown owner and partial ledger fail closed');
} finally {
  await active?.close();
  await rm(directory, { recursive: true, force: true });
}
