import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assessNativeScopeWriterOwner } from '../src/legacy/native-scope-writer-lock.mjs';

const current = { pid: 100, processStart: '2026-11-01T10:00:00Z', executable: 'C:\\node.exe', name: 'node.exe', commandLine: 'node caller.mjs' };
const owner = { version: 2, token: '11111111-1111-4111-8111-111111111111', pid: 200, processStart: '2026-10-30T10:00:00Z', executable: 'C:\\node.exe' };
const bytes = value => Buffer.from(JSON.stringify(value) + '\n');
const legacy = Buffer.from('11111111-1111-4111-8111-111111111111\n');
const check = (lock, processes) => assessNativeScopeWriterOwner(lock, [current, ...processes], current.pid);
const code = (callback, expected) => assert.throws(callback, error => error.code === expected);

test('known owner absent and complete census allows an orphan assessment', () => {
  assert.equal(check(bytes(owner), []).ownerStatus, 'owner_pid_absent');
});
test('same PID and same OS birth identity is an active writer', () => {
  code(() => check(bytes(owner), [{ ...current, ...owner }]), 'WRITER_ACTIVE');
});
test('PID reuse is distinguished using OS process birth identity', () => {
  const result = check(bytes(owner), [{ pid: owner.pid, processStart: '2026-11-01T10:00:00Z', executable: 'C:\\editor.exe', name: 'editor.exe', commandLine: 'editor' }]);
  assert.equal(result.ownerStatus, 'owner_pid_reused');
});
test('PID reuse still blocks if its replacement is a possible server writer', () => {
  code(() => check(bytes(owner), [{ ...current, pid: owner.pid, commandLine: 'node src/server.mjs' }]), 'WRITER_ACTIVE');
});
test('same birth identity with conflicting executable remains unknown', () => {
  code(() => check(bytes(owner), [{ ...current, ...owner, executable: 'C:\\unexpected.exe' }]), 'WRITER_OWNER_UNKNOWN');
});
test('legacy UUID locks need census and may never rely on PID guesses', () => {
  assert.equal(check(legacy, []).ownerKind, 'legacy_uuid');
  code(() => check(legacy, [{ ...current, pid: 200, commandLine: 'node C:\\project\\src\\server.mjs' }]), 'WRITER_ACTIVE');
});
test('unreadable Node command line and dynamic entrypoints block recovery', () => {
  code(() => check(legacy, [{ ...current, pid: 200, commandLine: null }]), 'WRITER_OWNER_UNKNOWN');
  code(() => check(legacy, [{ ...current, pid: 200, commandLine: 'node --input-type=module -e "import(x)"' }]), 'WRITER_ACTIVE');
});
test('missing owner birth time and malformed legacy records remain unknown', () => {
  code(() => check(bytes({ ...owner, processStart: '' }), []), 'WRITER_OWNER_UNKNOWN');
  code(() => check(Buffer.from('stale\n'), []), 'WRITER_OWNER_UNKNOWN');
});
test('malformed v2 token and injected record fields cannot weaken owner checks', () => {
  code(() => check(bytes({ ...owner, token: '-'.repeat(36) }), []), 'WRITER_OWNER_UNKNOWN');
  code(() => check(bytes({ ...owner, kind: 'legacy_uuid' }), [{ ...current, ...owner }]), 'WRITER_OWNER_UNKNOWN');
  code(() => check(bytes({ ...owner, extra: true }), []), 'WRITER_OWNER_UNKNOWN');
});
test('incomplete census and missing recovery process fail closed', () => {
  code(() => check(legacy, [{ ...current, pid: 200, processStart: null }]), 'WRITER_OWNER_UNKNOWN');
  code(() => assessNativeScopeWriterOwner(legacy, [], current.pid), 'WRITER_OWNER_UNKNOWN');
  code(() => assessNativeScopeWriterOwner(legacy, [{ ...current, pid: 200 }], current.pid), 'WRITER_OWNER_UNKNOWN');
});
