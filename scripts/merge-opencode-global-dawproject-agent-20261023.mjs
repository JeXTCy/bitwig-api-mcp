import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { open, readFile, rename, unlink } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';

const ROOT = resolve(import.meta.dirname, '..');
const profilePath = resolve(homedir(), '.config/opencode/opencode.json');
const apply = process.argv.includes('--apply');
const expectedArg = process.argv.findIndex(value => value === '--expected-sha');
const expectedSha = expectedArg >= 0 ? process.argv[expectedArg + 1] : undefined;
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const agentId = 'dawproject-arranger';
const mcpId = 'bitwig-dawproject-arrangement-export';
const toolName = `${mcpId}_dawproject_export_arrangement`;
const model = 'kilo/cohere/north-mini-code:free';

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
assert.ok(existing.mcp?.[mcpId]?.type === 'local' && existing.mcp[mcpId].enabled === true, 'DAWPROJECT_SERVER_NOT_ENABLED');
assert.ok(Array.isArray(existing.mcp[mcpId].command) && existing.mcp[mcpId].command.some(value => value.includes('src/opencode-dawproject-server.mjs')), 'DAWPROJECT_SERVER_COMMAND_MISMATCH');
assert.equal(resolve(existing.mcp[mcpId].cwd), ROOT, 'DAWPROJECT_SERVER_CWD_MISMATCH');
assert.equal(Boolean(existing.mcp[mcpId].environment && Object.keys(existing.mcp[mcpId].environment).length), false, 'DAWPROJECT_SERVER_UNEXPECTED_ENVIRONMENT');

const permission = { '*': 'deny', [toolName]: 'allow' };
const instructions = [
  `Use only the exact OpenCode tool ${toolName}.`,
  'Create MIDI tracks, arrangement clips, relative MIDI notes, and section markers that match the user request and the original tool schema.',
  'This tool writes a new DAWproject exchange file and verifies its stored bytes; it does not open Bitwig or change an existing Bitwig project.',
  'Never claim that Bitwig imported the file, that instruments were inserted, or that native Bitwig state was verified unless a separate authorized workflow independently reads that state.'
].join(' ');
const addition = {
  mode: 'primary',
  model,
  steps: 6,
  description: 'Erzeugt MIDI-Songstrukturen als DAWproject-Austauschdatei.',
  prompt: instructions,
  permission
};

const merged = structuredClone(existing);
if (Object.hasOwn(merged.agent ?? {}, agentId)) {
  assert.ok(isDeepStrictEqual(merged.agent[agentId], addition), 'DAWPROJECT_AGENT_CONFIG_CONFLICT');
} else {
  merged.agent ??= {};
  merged.agent[agentId] = structuredClone(addition);
}
for (const [name, value] of Object.entries(existing.agent ?? {})) {
  assert.deepEqual(merged.agent[name], value, `EXISTING_AGENT_CHANGED:${name}`);
}
for (const [name, value] of Object.entries(existing.mcp ?? {})) {
  assert.deepEqual(merged.mcp[name], value, `EXISTING_MCP_ENTRY_CHANGED:${name}`);
}
assert.equal(merged.model, existing.model, 'GLOBAL_DEFAULT_MODEL_CHANGED');
assert.deepEqual(merged.permission, existing.permission, 'GLOBAL_PERMISSION_CHANGED');
assert.equal(merged.agent[agentId].model, model);
assert.equal(merged.agent[agentId].permission['*'], 'deny');
assert.equal(merged.agent[agentId].permission[toolName], 'allow');
assert.deepEqual(Object.entries(merged.agent[agentId].permission).filter(([, effect]) => effect === 'allow').map(([name]) => name), [toolName]);

const alreadyPresent = isDeepStrictEqual(merged, existing);
const mergedBytes = Buffer.from(`${JSON.stringify(merged, null, 2)}\n`, 'utf8');
const mergedSha256 = sha256(mergedBytes);
let backupPath;
if (apply && !alreadyPresent) {
  assert.equal(sha256(await readFile(profilePath)), originalSha256, 'GLOBAL_CONFIG_CHANGED_BEFORE_REPLACE');
  const timestamp = new Date().toISOString().replace(/[-:.]/g, '');
  backupPath = `${profilePath}.backup-dawproject-agent-${timestamp}-${randomUUID().slice(0, 8)}`;
  await writeExclusive(backupPath, originalBytes);
  assert.equal(sha256(await readFile(backupPath)), originalSha256, 'GLOBAL_CONFIG_BACKUP_HASH_MISMATCH');
  const tempPath = `${profilePath}.tmp-dawproject-agent-${randomUUID()}`;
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
    assert.equal(saved.agent[agentId].model, model);
    assert.equal(saved.agent[agentId].permission['*'], 'deny');
    assert.equal(saved.agent[agentId].permission[toolName], 'allow');
    assert.equal(saved.model, existing.model, 'GLOBAL_DEFAULT_MODEL_READBACK_CHANGED');
  } catch (error) {
    await unlink(tempPath).catch(() => {});
    if (replaced) {
      const currentBytes = await readFile(profilePath).catch(() => null);
      if (currentBytes && sha256(currentBytes) === mergedSha256) {
        const restorePath = `${profilePath}.tmp-restore-${randomUUID()}`;
        await writeExclusive(restorePath, await readFile(backupPath));
        await rename(restorePath, profilePath);
      }
    }
    throw error;
  }
}

process.stdout.write(`${JSON.stringify({
  status: apply ? (alreadyPresent ? 'GLOBAL_DAWPROJECT_AGENT_ALREADY_PRESENT_PASS' : 'GLOBAL_DAWPROJECT_AGENT_APPLIED_READBACK_PASS') : 'GLOBAL_DAWPROJECT_AGENT_DRY_RUN_PASS',
  classification: apply ? 'OFFLINE_PASS' : 'OFFLINE_DRY_RUN',
  profilePath,
  originalSha256,
  mergedSha256,
  backupPath: backupPath ?? null,
  agentId,
  model,
  allowedTools: [toolName],
  existingAgentCount: Object.keys(existing.agent ?? {}).length,
  mergedAgentCount: Object.keys(merged.agent).length,
  existingMcpEntriesPreserved: true,
  defaultModelPreserved: merged.model === existing.model,
  globalPermissionsPreserved: isDeepStrictEqual(merged.permission, existing.permission),
  providerRequests: 0,
  modelRequests: 0,
  bridgeCalls: 0,
  nativeCalls: 0,
  secretValuesPrintedOrAdded: false
})}\n`);
