import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import childProcess from 'node:child_process';
import { validateHostNodeVersion, validateLockedDependency, withOfflineHostImportGuards } from '../scripts/check-controlled-host-entry-20261019.mjs';

for (const version of ['v22.19.0', '22.20.0', 'v24.0.0', 'v26.7.0']) {
  test('accept bounded supported Node version ' + version, () => validateHostNodeVersion(version));
}

test('network connect is rejected before delivery and original function is restored', async () => {
  const original = net.createConnection;
  await assert.rejects(withOfflineHostImportGuards(() => net.createConnection({ host: '127.0.0.1', port: 1 })), /FORBIDDEN_EFFECT/);
  assert.equal(net.createConnection, original);
});
test('listener creation is rejected before binding', async () => {
  const server = new net.Server();
  await assert.rejects(withOfflineHostImportGuards(() => server.listen(0, '127.0.0.1')), /FORBIDDEN_EFFECT/);
  assert.equal(server.listening, false);
});
test('subprocess spawn is rejected without launching a child', async () => {
  const original = childProcess.spawn;
  await assert.rejects(withOfflineHostImportGuards(() => childProcess.spawn(process.execPath, ['--version'])), /FORBIDDEN_EFFECT/);
  assert.equal(childProcess.spawn, original);
});
test('fetch is rejected and restored even for a local data URL', async () => {
  const original = globalThis.fetch;
  await assert.rejects(withOfflineHostImportGuards(() => fetch('data:application/json,{}')), /FORBIDDEN_EFFECT/);
  assert.equal(globalThis.fetch, original);
});
test('import failure restores guards without changing original error', async () => {
  const original = net.createConnection, error = new Error('synthetic failed import');
  await assert.rejects(withOfflineHostImportGuards(() => { throw error; }), candidate => candidate === error);
  assert.equal(net.createConnection, original);
});
test('an internally swallowed effect attempt cannot be presented as a clean import', async () => {
  await assert.rejects(withOfflineHostImportGuards(() => {
    try { net.connect({ host: '127.0.0.1', port: 1 }); } catch {}
    return 'apparently imported';
  }), /internally swallowed effect/);
});
for (const version of ['v20.20.0', 'v22.18.9', 'unknown', 'v26.7.0-injected']) {
  test('reject unsupported or ambiguous Node version ' + version, () => assert.throws(() => validateHostNodeVersion(version)));
}
test('matching package version and actual package identity pass pure policy', () => {
  validateLockedDependency('zod', { name: 'zod', version: '4.6.5' }, { version: '4.6.5' });
});
for (const [name, installed, locked] of [
  ['identity mismatch', { name: 'other', version: '4.6.5' }, { version: '4.6.5' }],
  ['version mismatch', { name: 'zod', version: '4.6.4' }, { version: '4.6.5' }],
  ['missing lock', { name: 'zod', version: '4.6.5' }, undefined],
  ['missing installed metadata', undefined, { version: '4.6.5' }]
]) {
  test('reject ' + name + ' before importing the host', () => assert.throws(() => validateLockedDependency('zod', installed, locked)));
}
