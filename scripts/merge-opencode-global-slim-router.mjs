import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { copyFile, open, readFile, rename, unlink } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import {
  createOpenCodeSlimStdioRouterConfig,
  mergeOpenCodeSlimV1StdioConfig,
  SLIM_ROUTER_AGENT_ID,
  SLIM_ROUTER_MCP_ID
} from '../src/opencode-slim-client-config.mjs';

const root = resolve(import.meta.dirname, '..');
const profilePath = resolve(homedir(), '.config/opencode/opencode.json');
const apply = process.argv.includes('--apply');
const expectedShaArg = process.argv.findIndex(value => value === '--expected-sha');
const expectedSha = expectedShaArg >= 0 ? process.argv[expectedShaArg + 1] : undefined;
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const approvalVariable = process.env.OPENCODE_SLIM_SESSION_MANIFEST;

assert.equal(approvalVariable, undefined, 'GLOBAL_LIVE_MANIFEST_ENVIRONMENT_FORBIDDEN');
if (apply) assert.match(expectedSha ?? '', /^[0-9a-f]{64}$/i, 'APPLY_REQUIRES_EXPECTED_CONFIG_SHA256');

const originalBytes = await readFile(profilePath);
const originalSha256 = sha256(originalBytes);
if (expectedSha !== undefined) assert.equal(originalSha256, expectedSha.toLowerCase(), 'GLOBAL_CONFIG_CHANGED_SINCE_REVIEW');
const existing = JSON.parse(originalBytes.toString('utf8'));
assert.ok(existing && typeof existing === 'object' && !Array.isArray(existing), 'GLOBAL_CONFIG_INVALID');
assert.equal(Object.hasOwn(existing, 'agents') || Object.hasOwn(existing, 'providers'), false, 'GLOBAL_CONFIG_V2_UNSUPPORTED');
assert.equal(typeof existing.model, 'string', 'GLOBAL_DEFAULT_MODEL_REQUIRED');

const providerId = 'kilo';
const model = 'cohere/north-mini-code:free';
const routerConfig = createOpenCodeSlimStdioRouterConfig({
  command: [
    process.execPath,
    resolve(root, 'scripts/run-opencode-slim-router-stdio.mjs'),
    '--binding',
    resolve(root, 'src/opencode-slim-router-binding.mjs')
  ],
  cwd: root,
  providerId,
  model,
  contextLimit: 16384,
  outputLimit: 512,
  configVersion: 'v1'
});
routerConfig.agent[SLIM_ROUTER_AGENT_ID].model = `${providerId}/${model}`;
const merged = mergeOpenCodeSlimV1StdioConfig(existing, routerConfig);
const alreadyPresent = isDeepStrictEqual(merged, existing);

assert.equal(merged.model, existing.model, 'GLOBAL_DEFAULT_MODEL_CHANGED');
assert.deepEqual(merged.permission, existing.permission, 'GLOBAL_PERMISSIONS_CHANGED');
for (const [name, value] of Object.entries(existing.mcp ?? {})) {
  assert.deepEqual(merged.mcp[name], value, `EXISTING_MCP_ENTRY_CHANGED:${name}`);
}
for (const [name, value] of Object.entries(existing.agent ?? {})) {
  assert.deepEqual(merged.agent[name], value, `EXISTING_AGENT_CHANGED:${name}`);
}
for (const [name, value] of Object.entries(existing.provider ?? {})) {
  if (name === providerId) continue;
  assert.deepEqual(merged.provider[name], value, `EXISTING_PROVIDER_CHANGED:${name}`);
}
assert.equal(merged.mcp[SLIM_ROUTER_MCP_ID].type, 'local');
assert.equal(merged.mcp[SLIM_ROUTER_MCP_ID].cwd, root);
assert.equal(merged.mcp[SLIM_ROUTER_MCP_ID].environment, undefined, 'LIVE_MANIFEST_MUST_NOT_BE_IN_CONFIG');
assert.equal(merged.agent[SLIM_ROUTER_AGENT_ID].model, `${providerId}/${model}`);
assert.equal(merged.agent[SLIM_ROUTER_AGENT_ID].permission['*'], 'deny');
assert.deepEqual(
  Object.entries(merged.agent[SLIM_ROUTER_AGENT_ID].permission)
    .filter(([, effect]) => effect === 'allow')
    .map(([name]) => name)
    .sort(),
  [
    `${SLIM_ROUTER_MCP_ID}_bitwig_catalog_call`,
    `${SLIM_ROUTER_MCP_ID}_bitwig_catalog_describe`,
    `${SLIM_ROUTER_MCP_ID}_bitwig_catalog_groups`,
    `${SLIM_ROUTER_MCP_ID}_bitwig_catalog_search`
  ].sort(),
  'SLIM_AGENT_MUST_ALLOW_ONLY_ROUTER_TOOLS'
);

const mergedBytes = Buffer.from(`${JSON.stringify(merged, null, 2)}\n`, 'utf8');
const mergedSha256 = sha256(mergedBytes);
let backupPath;
if (apply && !alreadyPresent) {
  const currentBytes = await readFile(profilePath);
  assert.equal(sha256(currentBytes), originalSha256, 'GLOBAL_CONFIG_CHANGED_BEFORE_REPLACE');
  const timestamp = new Date().toISOString().replace(/[-:.]/g, '');
  backupPath = `${profilePath}.backup-slim-router-${timestamp}-${randomUUID().slice(0, 8)}`;
  await copyFile(profilePath, backupPath, 1);
  assert.equal(sha256(await readFile(backupPath)), originalSha256, 'GLOBAL_CONFIG_BACKUP_HASH_MISMATCH');

  const tempPath = `${profilePath}.tmp-slim-router-${randomUUID()}`;
  let replaced = false;
  try {
    const handle = await open(tempPath, 'wx', 0o600);
    try {
      await handle.writeFile(mergedBytes);
      await handle.sync();
    } finally {
      await handle.close();
    }
    assert.equal(dirname(tempPath), dirname(profilePath));
    await rename(tempPath, profilePath);
    replaced = true;
    const savedBytes = await readFile(profilePath);
    assert.equal(sha256(savedBytes), mergedSha256, 'GLOBAL_CONFIG_READBACK_HASH_MISMATCH');
    const saved = JSON.parse(savedBytes.toString('utf8'));
    assert.equal(saved.model, existing.model, 'GLOBAL_DEFAULT_MODEL_READBACK_CHANGED');
    assert.equal(Object.keys(saved.mcp).length, Object.keys(existing.mcp ?? {}).length + 1, 'GLOBAL_MCP_COUNT_READBACK_MISMATCH');
    assert.equal(saved.mcp[SLIM_ROUTER_MCP_ID].type, 'local');
    assert.equal(saved.agent[SLIM_ROUTER_AGENT_ID].model, `${providerId}/${model}`);
    assert.equal(saved.mcp[SLIM_ROUTER_MCP_ID].environment, undefined);
  } catch (error) {
    await unlink(tempPath).catch(() => {});
    if (replaced) {
      const currentBytesAfterFailure = await readFile(profilePath).catch(() => null);
      if (currentBytesAfterFailure && sha256(currentBytesAfterFailure) === mergedSha256) {
        const restorePath = `${profilePath}.tmp-restore-${randomUUID()}`;
        await copyFile(backupPath, restorePath, 1);
        await rename(restorePath, profilePath);
      }
    }
    throw error;
  }
}

process.stdout.write(`${JSON.stringify({
  status: apply
    ? (alreadyPresent ? 'GLOBAL_SLIM_ROUTER_CONFIG_ALREADY_PRESENT_PASS' : 'GLOBAL_SLIM_ROUTER_CONFIG_APPLIED_READBACK_PASS')
    : 'GLOBAL_SLIM_ROUTER_CONFIG_DRY_RUN_PASS',
  classification: apply ? 'OFFLINE_PASS' : 'OFFLINE_DRY_RUN',
  profilePath,
  originalSha256,
  mergedSha256,
  backupPath: backupPath ?? null,
  originalMcpEntries: Object.keys(existing.mcp ?? {}).length,
  mergedMcpEntries: Object.keys(merged.mcp).length,
  alreadyPresent,
  existingEntriesPreserved: true,
  defaultModelPreserved: merged.model === existing.model,
  slimAgentModel: `${providerId}/${model}`,
  slimAgentAllowsExactlyFourRouterTools: true,
  liveSessionManifestConfigured: false,
  openCodeStarted: false,
  providerRequests: 0,
  modelRequests: 0,
  bridgeCalls: 0,
  nativeCalls: 0,
  secretValuesPrintedOrAddedToRepo: false
})}\n`);
