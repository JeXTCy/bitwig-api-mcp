// Read-only binding of external host tooling. No authorization or provider start.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lstat, readFile, realpath } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const requiredHarnessSources = Object.freeze([
  'scripts/start-controlled-native-host-20261019.ps1',
  'scripts/run-controlled-native-host-20261019.mjs',
  'scripts/controlled-host-scope-20261019.mjs',
  'scripts/controlled-host-start-policy-20261019.ps1',
  'scripts/controlled-native-install-policy-20261019.ps1',
  'scripts/install-controlled-native-candidate-20261019.ps1',
  'scripts/controlled-native-install-io-20261019.ps1',
  'scripts/bitwig-process-guard.ps1',
  'scripts/check-controlled-native-candidate-20261019.mjs',
  'scripts/check-controlled-host-entry-20261019.mjs',
  'scripts/native-receipt-sink.mjs',
  'scripts/check-controlled-host-harness-20261019.mjs'
]);
const allowed = new Set([...requiredHarnessSources,
  'checks/controlled-host-scope-20261019.test.mjs',
  'checks/test-controlled-host-start-20261019.ps1',
  'checks/controlled-host-harness-binding-20261019.test.mjs',
  'checks/test-controlled-native-install-io-20261019.ps1'
]);
const proofRelative = 'docs/CONTROLLED_HOST_START_IMPLEMENTATION_20261019.json';
const hashPattern = /^[a-f0-9]{64}$/;
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const json = bytes => JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, ''));

export function validateHarnessManifest(manifest) {
  assert.equal(manifest?.candidateBuildId, 'cc53b711f479ddc441e797059aab7adfa6c03869f18a71a1aafa6735be3f5824', 'HARNESS_BUILD_MISMATCH');
  assert.equal(manifest?.candidateArchiveSha256, '2c075c66dc0b3d75942371c7a2aaf93a8a080426c2b99de397dc78cfa8ba896b', 'HARNESS_ARCHIVE_MISMATCH');
  assert.ok(Array.isArray(manifest.sourceFiles), 'HARNESS_SOURCE_LIST_MISSING');
  const seen = new Set();
  for (const file of manifest.sourceFiles) {
    assert.ok(typeof file?.path === 'string' && allowed.has(file.path), 'HARNESS_SOURCE_PATH_NOT_ALLOWED');
    assert.ok(!seen.has(file.path.toLowerCase()), 'HARNESS_SOURCE_DUPLICATE');
    assert.ok(typeof file.sha256 === 'string' && hashPattern.test(file.sha256), 'HARNESS_SOURCE_HASH_INVALID');
    seen.add(file.path.toLowerCase());
  }
  for (const path of requiredHarnessSources) assert.ok(seen.has(path.toLowerCase()), 'HARNESS_REQUIRED_SOURCE_MISSING: ' + path);
  return manifest.sourceFiles;
}

async function regularBytes(path) {
  const stat = await lstat(path);
  assert.ok(stat.isFile() && !stat.isSymbolicLink() && stat.size <= 1048576, 'HARNESS_REGULAR_BOUNDED_FILE_REQUIRED');
  assert.equal((await realpath(path)).toLowerCase(), resolve(path).toLowerCase(), 'HARNESS_REDIRECTED_PATH');
  return readFile(path);
}

export async function auditBoundHostHarness(base, plan) {
  const binding = plan?.controlledHostStartImplementation;
  assert.equal(binding?.proof, proofRelative, 'HARNESS_PROOF_PATH_NOT_ALLOWED');
  assert.ok(typeof binding.sha256 === 'string' && hashPattern.test(binding.sha256), 'HARNESS_PROOF_HASH_INVALID');
  const proofBytes = await regularBytes(resolve(base, proofRelative));
  assert.equal(hash(proofBytes), binding.sha256, 'HARNESS_PROOF_HASH_CHANGED');
  const manifest = json(proofBytes), files = validateHarnessManifest(manifest);
  for (const file of files) assert.equal(hash(await regularBytes(resolve(base, file.path))), file.sha256, 'HARNESS_SOURCE_HASH_CHANGED: ' + file.path);
  return {
    timestamp: new Date().toISOString(), status: 'CONTROLLED_HOST_HARNESS_SOURCE_FILES_HASH_BOUND',
    candidateBuildId: manifest.candidateBuildId, proof: proofRelative, proofSha256: binding.sha256,
    requiredRuntimeSourcesVerified: requiredHarnessSources.length, declaredSourceFilesVerified: files.length,
    filesWritten: 0, hostStarts: 0, nativeCalls: 0, authorizationGranted: false,
    testOrNativeAcceptanceGrantedByHashCheck: false
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  assert.equal(process.argv.length, 2, 'No options or alternate directories accepted.');
  const root = fileURLToPath(new URL('../', import.meta.url));
  console.log(JSON.stringify(await auditBoundHostHarness(root, json(await regularBytes(resolve(root, 'docs/MUSIC_MVP_NATIVE_ACCEPTANCE_PLAN_20261018.json'))))));
}
