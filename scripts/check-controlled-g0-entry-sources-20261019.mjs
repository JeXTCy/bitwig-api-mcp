// File-only entry binding. Does not read live receipts, credentials or endpoints.
import assert from 'node:assert/strict';
import { readFile, lstat, realpath } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { auditControlledG0McpSources } from './check-controlled-g0-mcp-sources-20261019.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
const proofPath = 'docs/CONTROLLED_G0_EXECUTABLE_PREPARATION_20261019.json';
const paths = ['scripts/check-controlled-g0-entry-sources-20261019.mjs', 'scripts/collect-controlled-g0-20261019.ps1',
  'scripts/run-controlled-g0-20261019.mjs', 'scripts/controlled-g0-session-runner-20261019.mjs', 'scripts/controlled-g0-journal-readback-20261019.mjs'];
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = bytes => JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, ''));
export async function readG0EntryFile(relative, limit = 8388608) {
  const full = resolve(root, relative), s = await lstat(full);
  assert.ok(s.isFile() && !s.isSymbolicLink() && s.size <= limit, 'G0_ENTRY_REGULAR_BOUNDED_FILE_REQUIRED');
  assert.equal((await realpath(full)).toLowerCase(), full.toLowerCase(), 'G0_ENTRY_REDIRECTED_FILE');
  return readFile(full);
}
export async function auditControlledG0EntrySources() {
  const checkpoint = json(await readG0EntryFile('docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json'));
  const binding = checkpoint.controlledG0ExecutablePreparation;
  assert.equal(binding?.path, proofPath, 'G0_ENTRY_PROOF_PATH_MISMATCH');
  const bytes = await readG0EntryFile(proofPath); assert.equal(sha(bytes), binding.sha256, 'G0_ENTRY_PROOF_CHANGED');
  const proof = json(bytes);
  assert.deepEqual(proof.runtimeSources.map(x => x.path).sort(), [...paths].sort(), 'G0_ENTRY_SOURCE_SET_CHANGED');
  for (const source of proof.runtimeSources) assert.equal(sha(await readG0EntryFile(source.path)), source.sha256, 'G0_ENTRY_SOURCE_CHANGED');
  const plan = json(await readG0EntryFile('docs/CONTROLLED_NATIVE_CC53B7_EXECUTED_READINESS_PLAN_20261019.json'));
  const sdk = await auditControlledG0McpSources(plan);
  return { status: 'G0_EXECUTABLE_SOURCE_BYTES_BOUND_NO_NATIVE_ACTION', entryRuntimeSourcesVerified: paths.length,
    sdkAndAssessmentSourcesVerified: sdk.runtimeSourcesVerified, nativeCalls: 0, hostStarts: 0,
    proofSha256: binding.sha256, authorizationGranted: false };
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  assert.equal(process.argv.length, 2); console.log(JSON.stringify(await auditControlledG0EntrySources()));
}
