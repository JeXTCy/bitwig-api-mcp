// Offline import/dependency evidence only. Never call startServer or Bridge.connect.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lstat, readFile, realpath } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { syncBuiltinESMExports } from 'node:module';
import net from 'node:net';
import http from 'node:http';
import https from 'node:https';
import dgram from 'node:dgram';
import childProcess from 'node:child_process';

export function validateHostNodeVersion(version) {
  assert.match(version, /^v?\d+\.\d+\.\d+$/);
  const [major, minor] = version.replace(/^v/, '').split('.').map(Number);
  assert.ok(major > 22 || major === 22 && minor >= 19, 'Node >=22.19.0 required by this host.');
}
export function validateLockedDependency(name, installed, locked) {
  assert.equal(installed?.name, name, 'Resolved package identity differs.');
  assert.ok(typeof locked?.version === 'string' && locked.version.length > 0, 'Lock entry missing.');
  assert.equal(installed.version, locked.version, 'Installed package differs from lock.');
}

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = bytes => JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, ''));
const root = fileURLToPath(new URL('../', import.meta.url));
async function regularBytes(path) {
  const stat = await lstat(path);
  assert.ok(stat.isFile() && !stat.isSymbolicLink(), 'Regular file required.');
  assert.equal((await realpath(path)).toLowerCase(), resolve(path).toLowerCase(), 'Redirected file path.');
  return readFile(path);
}

export async function withOfflineHostImportGuards(importer) {
  const attempts = [], restores = [];
  function guard(object, key, category) {
    const original = object[key];
    object[key] = () => { attempts.push(category + ':' + key); throw Error('OFFLINE_HOST_IMPORT_FORBIDDEN_EFFECT'); };
    restores.push(() => { object[key] = original; });
  }
  for (const key of ['createConnection', 'connect']) guard(net, key, 'network');
  guard(net.Socket.prototype, 'connect', 'network');
  guard(net.Server.prototype, 'listen', 'listener');
  guard(dgram, 'createSocket', 'network');
  for (const api of [http, https]) for (const key of ['request', 'get']) guard(api, key, 'network');
  guard(globalThis, 'fetch', 'network');
  for (const key of ['spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork']) guard(childProcess, key, 'subprocess');
  syncBuiltinESMExports();
  try {
    const value = await importer();
    assert.deepEqual(attempts, [], 'Even an internally swallowed effect attempt invalidates this offline import.');
    return { value, attempts };
  } finally {
    for (const restore of restores.reverse()) restore();
    syncBuiltinESMExports();
  }
}

export async function checkControlledHostEntry() {
  assert.ok(process.execArgv.includes('--experimental-import-meta-resolve'), 'Use --experimental-import-meta-resolve to resolve against the actual server entry.');
  validateHostNodeVersion(process.version);
  const proofBytes = await regularBytes(resolve(root, 'docs/SCOPE_TERMINAL_FINAL_OFFLINE_VERIFIED_20261019.json'));
  assert.equal(sha(proofBytes), 'f39289b6e5ea39ab24edc60e1fb0bc6850df0e9a10cb22870f9b8af2cc393d3a');
  const proof = json(proofBytes), development = resolve(root, 'release-candidates/note-preflight-evidence-20261010');
  assert.equal(proof.candidateBuildId, 'cc53b711f479ddc441e797059aab7adfa6c03869f18a71a1aafa6735be3f5824');
  assert.equal(proof.sourceTree.length, 409);
  for (const file of proof.sourceTree) {
    const path = resolve(development, file.path);
    assert.ok(path.toLowerCase().startsWith(development.toLowerCase() + sep));
    const bytes = await regularBytes(path);
    assert.equal(sha(bytes), file.sha256, file.path);
    assert.equal(bytes.length, file.bytes);
  }
  const entry = resolve(development, 'src/server.mjs');
  const pkg = json(await regularBytes(resolve(development, 'package.json')));
  const lock = json(await regularBytes(resolve(development, 'package-lock.json')));
  const dependencies = [];
  for (const name of Object.keys(pkg.dependencies)) {
    const packagePath = resolve(development, 'node_modules', name, 'package.json');
    const bytes = await regularBytes(packagePath), installed = json(bytes);
    validateLockedDependency(name, installed, lock.packages['node_modules/' + name]);
    dependencies.push({ name, version: installed.version, packageJsonSha256: sha(bytes) });
  }
  assert.equal(dependencies.length, 7);
  const specifiers = ['@modelcontextprotocol/sdk/server/mcp.js', '@modelcontextprotocol/sdk/types.js', 'express', 'zod'];
  const resolvedEntries = [];
  for (const specifier of specifiers) {
    const path = fileURLToPath(import.meta.resolve(specifier, pathToFileURL(entry)));
    assert.ok(path.toLowerCase().startsWith(resolve(development, 'node_modules').toLowerCase() + sep));
    resolvedEntries.push({ specifier, path, sha256: sha(await regularBytes(path)) });
  }

  // All attempts fail locally before provider or OS effects. Restore builtins
  // even on import failure. No production module is imported before guards.
  const { value: module, attempts } = await withOfflineHostImportGuards(async () => {
    const module = await import(pathToFileURL(entry));
    assert.equal(typeof module.startServer, 'function');
    assert.equal(typeof module.createService, 'function');
    assert.equal(typeof module.createMcp, 'function');
    assert.equal(module.definitions.length, 191);
    assert.equal(new Set(module.definitions.map(d => d.name)).size, 191);
    return module;
  });
  return {
    timestamp: new Date().toISOString(), status: 'CONTROLLED_HOST_ENTRY_IMPORTED_OFFLINE_NO_PROVIDER_START',
    candidateBuildId: proof.candidateBuildId, serverEntry: entry, serverEntrySha256: sha(await regularBytes(entry)),
    nodeVersion: process.version, nodeExecutable: process.execPath,
    currentProductFilesVerified: 409, directDependencies: dependencies, resolvedEntries,
    importedRegisteredDefinitions: module.definitions.length,
    effectAttempts: attempts, hostStarts: 0, bridgeConnectCalls: 0, nativeCalls: 0,
    startServerCalled: false, dependencyTreeFullByteIntegrityVerified: false,
    runtimeDynamicProviderPathsExercised: false, authorizationGranted: false, nativeVerified: false
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  assert.equal(process.argv.length, 2, 'No arguments accepted.');
  console.log(JSON.stringify(await checkControlledHostEntry()));
}
