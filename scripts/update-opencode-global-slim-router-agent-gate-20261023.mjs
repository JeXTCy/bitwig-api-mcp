import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { open, readFile, rename, unlink } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

const profilePath = resolve(homedir(), '.config/opencode/opencode.json');
const agentId = 'slim-router';
const model = 'kilo/cohere/north-mini-code:free';
const routerTools = [
  'bitwig-slim_bitwig_catalog_groups',
  'bitwig-slim_bitwig_catalog_search',
  'bitwig-slim_bitwig_catalog_describe',
  'bitwig-slim_bitwig_catalog_call'
];
const gateMarker = 'Before any original tool request, call bitwig_catalog_groups';
const gate = ' Before any original tool request, call bitwig_catalog_groups. If its result has executionMode equal to CATALOG_ONLY_NO_LIVE_SESSION or dispatchAvailable equal to false, stop immediately without calling bitwig_catalog_call and report that original contracts are readable but no live G0-bound session is connected. When those fields are absent, continue only under the separate user authorization and router-enforced manifest scope; never infer permission from catalog visibility.';
const apply = process.argv.includes('--apply');
const expectedIndex = process.argv.indexOf('--expected-sha');
const expectedSha = expectedIndex >= 0 ? process.argv[expectedIndex + 1] : undefined;
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');

async function writeExclusive(path, bytes) {
  const handle = await open(path, 'wx', 0o600);
  let complete = false;
  try {
    await handle.writeFile(bytes);
    await handle.sync();
    complete = true;
  } finally {
    await handle.close();
    if (!complete) await unlink(path).catch(() => {});
  }
}

assert.equal(process.env.OPENCODE_SLIM_SESSION_MANIFEST, undefined, 'LIVE_MANIFEST_ENVIRONMENT_FORBIDDEN');
if (apply) assert.match(expectedSha ?? '', /^[0-9a-f]{64}$/i, 'APPLY_REQUIRES_EXPECTED_CONFIG_SHA256');

const originalBytes = await readFile(profilePath);
const originalSha256 = sha256(originalBytes);
if (expectedSha !== undefined) assert.equal(originalSha256, expectedSha.toLowerCase(), 'GLOBAL_CONFIG_CHANGED_SINCE_REVIEW');
const existing = JSON.parse(originalBytes.toString('utf8'));
assert.ok(existing && typeof existing === 'object' && !Array.isArray(existing), 'GLOBAL_CONFIG_INVALID');
assert.equal(Object.hasOwn(existing, 'agents') || Object.hasOwn(existing, 'providers'), false, 'GLOBAL_CONFIG_V2_UNSUPPORTED');

const existingAgent = existing.agent?.[agentId];
assert.ok(existingAgent && typeof existingAgent.prompt === 'string', 'SLIM_ROUTER_AGENT_REQUIRED');
assert.equal(existingAgent.model, model, 'SLIM_ROUTER_MODEL_MISMATCH');
assert.equal(existingAgent.permission?.['*'], 'deny', 'SLIM_ROUTER_WILDCARD_PERMISSION_REQUIRED');
assert.deepEqual(Object.entries(existingAgent.permission).filter(([, effect]) => effect === 'allow').map(([name]) => name).sort(), [...routerTools].sort(), 'SLIM_ROUTER_ALLOWED_TOOLS_MISMATCH');
assert.ok(existing.mcp?.['bitwig-slim']?.enabled === true, 'SLIM_ROUTER_MCP_NOT_ENABLED');
assert.ok(existing.mcp['bitwig-slim'].command?.some(value => value.includes('opencode-slim-router-binding.mjs')), 'SLIM_ROUTER_CATALOG_BINDING_MISMATCH');

const merged = structuredClone(existing);
if (!merged.agent[agentId].prompt.includes(gateMarker)) merged.agent[agentId].prompt += gate;
assert.equal(merged.agent[agentId].model, existingAgent.model);
assert.deepEqual(merged.agent[agentId].permission, existingAgent.permission);
for (const [name, value] of Object.entries(existing.agent)) {
  if (name === agentId) continue;
  assert.deepEqual(merged.agent[name], value, 'OTHER_AGENT_CHANGED:' + name);
}
for (const [name, value] of Object.entries(existing.mcp)) {
  assert.deepEqual(merged.mcp[name], value, 'MCP_ENTRY_CHANGED:' + name);
}
assert.equal(merged.model, existing.model, 'GLOBAL_DEFAULT_MODEL_CHANGED');
assert.deepEqual(merged.permission, existing.permission, 'GLOBAL_PERMISSION_CHANGED');

const alreadyPresent = isDeepStrictEqual(merged, existing);
const mergedBytes = Buffer.from(JSON.stringify(merged, null, 2) + '\n', 'utf8');
const mergedSha256 = sha256(mergedBytes);
let backupPath;
if (apply && !alreadyPresent) {
  assert.equal(sha256(await readFile(profilePath)), originalSha256, 'GLOBAL_CONFIG_CHANGED_BEFORE_REPLACE');
  const timestamp = new Date().toISOString().replace(/[-:.]/g, '');
  backupPath = profilePath + '.backup-slim-router-gate-' + timestamp + '-' + randomUUID().slice(0, 8);
  await writeExclusive(backupPath, originalBytes);
  assert.equal(sha256(await readFile(backupPath)), originalSha256, 'GLOBAL_CONFIG_BACKUP_HASH_MISMATCH');
  const tempPath = profilePath + '.tmp-slim-router-gate-' + randomUUID();
  let replaced = false;
  try {
    const handle = await open(tempPath, 'wx', 0o600);
    try {
      await handle.writeFile(mergedBytes);
      await handle.sync();
    } finally {
      await handle.close();
    }
    assert.equal(dirname(tempPath), dirname(profilePath), 'GLOBAL_CONFIG_TEMP_NOT_SIBLING');
    await rename(tempPath, profilePath);
    replaced = true;
    const savedBytes = await readFile(profilePath);
    assert.equal(sha256(savedBytes), mergedSha256, 'GLOBAL_CONFIG_READBACK_HASH_MISMATCH');
    const saved = JSON.parse(savedBytes.toString('utf8'));
    assert.ok(saved.agent[agentId].prompt.includes(gateMarker), 'SLIM_ROUTER_GATE_READBACK_MISSING');
    assert.deepEqual(saved.agent[agentId].permission, existingAgent.permission, 'SLIM_ROUTER_PERMISSION_READBACK_CHANGED');
    assert.equal(saved.model, existing.model, 'GLOBAL_DEFAULT_MODEL_READBACK_CHANGED');
  } catch (error) {
    await unlink(tempPath).catch(() => {});
    if (replaced) {
      const currentBytes = await readFile(profilePath).catch(() => null);
      if (currentBytes && sha256(currentBytes) === mergedSha256) {
        const restorePath = profilePath + '.tmp-slim-router-restore-' + randomUUID();
        await writeExclusive(restorePath, await readFile(backupPath));
        await rename(restorePath, profilePath);
      }
    }
    throw error;
  }
}

process.stdout.write(JSON.stringify({
  status: apply ? (alreadyPresent ? 'SLIM_ROUTER_CATALOG_GATE_ALREADY_PRESENT_PASS' : 'SLIM_ROUTER_CATALOG_GATE_APPLIED_READBACK_PASS') : 'SLIM_ROUTER_CATALOG_GATE_DRY_RUN_PASS',
  classification: apply ? 'OFFLINE_PASS' : 'OFFLINE_DRY_RUN',
  profilePath,
  originalSha256,
  mergedSha256,
  backupPath: backupPath ?? null,
  agentId,
  model,
  allowedTools: routerTools,
  catalogGatePresent: merged.agent[agentId].prompt.includes(gateMarker),
  otherAgentsPreserved: true,
  allMcpEntriesPreserved: true,
  defaultModelPreserved: merged.model === existing.model,
  globalPermissionsPreserved: isDeepStrictEqual(merged.permission, existing.permission),
  modelRequests: 0,
  bridgeCalls: 0,
  nativeCalls: 0,
  secretValuesPrintedOrAdded: false
}) + '\n');

