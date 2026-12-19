// File-only binding for the client adapter; grants no native permission.
import assert from 'node:assert/strict';
import { readFile, readdir, lstat, realpath } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
export const g0SdkPrefix = 'release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/';
export const g0AdapterOwnSources = Object.freeze([
  'scripts/controlled-g0-mcp-adapter-20261019.mjs', 'scripts/check-controlled-g0-mcp-sources-20261019.mjs',
  'scripts/controlled-g0-assessment-20261019.mjs', 'scripts/controlled-g0-collector-20261019.mjs',
  'scripts/controlled-g0-attempt-journal-20261019.mjs', 'scripts/controlled-host-scope-20261019.mjs',
  'scripts/check-controlled-g0-plan-20261019.mjs', 'scripts/check-controlled-host-entry-20261019.mjs',
  'docs/SCOPE_TERMINAL_20261019_CONTRACTS.json'
]);
const proofPath = 'docs/CONTROLLED_G0_MCP_ADAPTER_PREPARATION_20261019.json';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = bytes => JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, ''));
async function regular(path) {
  const full = resolve(root, path), s = await lstat(full);
  assert.ok(s.isFile() && !s.isSymbolicLink() && s.size <= 8388608, 'G0_SOURCE_REGULAR_BOUNDED_FILE_REQUIRED');
  assert.equal((await realpath(full)).toLowerCase(), full.toLowerCase(), 'G0_SOURCE_REDIRECTED');
  return readFile(full);
}
export async function g0SdkRuntimePaths() {
  const paths = [];
  async function walk(path) {
    const full = resolve(root, path), s = await lstat(full);
    assert.ok(s.isDirectory() && !s.isSymbolicLink() && (await realpath(full)).toLowerCase() === full.toLowerCase(), 'G0_SDK_REDIRECTED_DIRECTORY');
    for (const entry of await readdir(resolve(root, path), { withFileTypes: true })) {
      assert.ok(!entry.isSymbolicLink(), 'G0_SDK_REDIRECTED_ENTRY');
      if (entry.isDirectory()) await walk(path + '/' + entry.name);
      else if (entry.isFile() && entry.name.endsWith('.js')) paths.push(path + '/' + entry.name);
    }
  }
  await walk(g0SdkPrefix + 'dist/esm');
  return [g0SdkPrefix + 'package.json', ...paths.sort()];
}
export async function auditControlledG0McpSources(plan) {
  const binding = plan?.controlledG0McpAdapterPreparation;
  assert.equal(binding?.path, proofPath, 'G0_ADAPTER_SOURCE_PROOF_REQUIRED');
  assert.match(binding.sha256 ?? '', /^[a-f0-9]{64}$/);
  const bytes = await regular(proofPath); assert.equal(sha(bytes), binding.sha256, 'G0_ADAPTER_PROOF_CHANGED');
  const proof = json(bytes), paths = [...g0AdapterOwnSources, ...await g0SdkRuntimePaths()].sort();
  assert.equal(proof.candidateBuildId, 'cc53b711f479ddc441e797059aab7adfa6c03869f18a71a1aafa6735be3f5824');
  assert.deepEqual(proof.runtimeSources.map(f => f.path).sort(), paths, 'G0_ADAPTER_SOURCE_SET_CHANGED');
  for (const f of proof.runtimeSources) assert.equal(sha(await regular(f.path)), f.sha256, 'G0_ADAPTER_SOURCE_BYTES_CHANGED: ' + f.path);
  assert.equal(json(await regular(g0SdkPrefix + 'package.json')).version, '1.32.0');
  const contracts = json(await regular('docs/SCOPE_TERMINAL_20261019_CONTRACTS.json'));
  assert.equal(contracts.candidateBuildId, proof.candidateBuildId); assert.equal(contracts.tools.length, 191);
  return { status: 'G0_MCP_ADAPTER_OWN_AND_SDK_SOURCE_BYTES_BOUND', proofSha256: binding.sha256,
    runtimeSourcesVerified: paths.length, sdkRuntimeFilesVerified: paths.length - g0AdapterOwnSources.length,
    expectedTools: contracts.tools, nativeCalls: 0, nativePermissionGranted: false, thirdPartyTransitiveDependenciesFullyVerified: false };
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  assert.equal(process.argv.length, 2);
  const plan = json(await regular('docs/MUSIC_MVP_NATIVE_ACCEPTANCE_PLAN_20261018.json'));
  const { expectedTools, ...report } = await auditControlledG0McpSources(plan);
  console.log(JSON.stringify({ ...report, registeredLocalToolMetadata: expectedTools.length, hostStarts: 0 }));
}
