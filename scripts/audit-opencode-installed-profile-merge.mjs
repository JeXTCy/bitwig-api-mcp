import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { createOpenCodeSlimStdioRouterConfig, mergeOpenCodeSlimV1StdioConfig, SLIM_ROUTER_AGENT_ID, SLIM_ROUTER_MCP_ID } from '../src/opencode-slim-client-config.mjs';
import { OPENCODE_ROUTER_TOOLS } from '../src/opencode-slim-tool-router.mjs';

const root = resolve(import.meta.dirname, '..');
const profilePath = resolve(homedir(), '.config/opencode/opencode.json');
const runId = `${new Date().toISOString().replace(/[-:.]/g, '')}-${randomUUID().slice(0, 8)}`;
const runDirectory = resolve(root, 'drafts/opencode-installed-profile-merge-20261023/runs', runId);
const runFile = resolve(runDirectory, 'RESULT.json');

function safeFailureCode(error) {
  const message = error?.message;
  if (typeof message !== 'string') return 'UNCLASSIFIED';
  const match = message.match(/^(?:AssertionError \[ERR_ASSERTION\]: )?([A-Z][A-Z0-9_]{1,100})(?=:|\s|$)/);
  return match?.[1] ?? 'UNCLASSIFIED';
}

const originalBytes = await readFile(profilePath);
const originalHash = createHash('sha256').update(originalBytes).digest('hex');
const existing = JSON.parse(originalBytes.toString('utf8'));

const report = {
  schemaVersion: 1,
  runId,
  status: 'OPEN',
  classification: 'OFFLINE_PASS_PENDING_ASSERTIONS',
  test: 'Pure in-memory merge against the installed OpenCode V1 profile',
  configSha256: originalHash,
  globalConfigWritten: false,
  globalConfigChanged: 'not_checked',
  opencodeStarted: false,
  mcpDiscoveryCalled: false,
  providerRequests: 0,
  modelRequests: 0,
  bitwigBridgeCalls: 0,
  nativeWrites: 0,
  secretsCopiedOrReported: false
};

try {
  assert.ok(existing && typeof existing === 'object' && !Array.isArray(existing), 'INSTALLED_PROFILE_INVALID');
  assert.ok(typeof existing.model === 'string' && existing.model.includes('/'), 'INSTALLED_DEFAULT_MODEL_REQUIRED');
  const modelSeparator = existing.model.indexOf('/');
  const providerId = existing.model.slice(0, modelSeparator);
  const model = existing.model.slice(modelSeparator + 1);
  assert.equal(Object.hasOwn(existing, 'agents') || Object.hasOwn(existing, 'providers'), false, 'INSTALLED_PROFILE_NOT_V1');

  const before = structuredClone(existing);
  const routerConfig = createOpenCodeSlimStdioRouterConfig({
    command: [process.execPath, resolve(root, 'scripts/run-opencode-slim-router-stdio.mjs'), '--binding', resolve(root, 'checks/opencode-slim-stdio-fixture.mjs')],
    cwd: root,
    providerId,
    model,
    contextLimit: 16384,
    outputLimit: 512
  });
  const merged = mergeOpenCodeSlimV1StdioConfig(existing, routerConfig);

  assert.deepEqual(existing, before, 'MERGE_MUTATED_INPUT_PROFILE');
  assert.equal(merged.model, before.model, 'DEFAULT_MODEL_CHANGED');
  assert.equal(merged.small_model, before.small_model, 'SMALL_MODEL_CHANGED');
  assert.deepEqual(merged.permission, before.permission, 'GLOBAL_PERMISSIONS_CHANGED');
  assert.deepEqual(merged.share, before.share, 'SHARE_SETTING_CHANGED');
  for (const [name, entry] of Object.entries(before.mcp ?? {})) {
    assert.deepEqual(merged.mcp[name], entry, `EXISTING_MCP_ENTRY_CHANGED:${name}`);
  }
  for (const [name, entry] of Object.entries(before.agent ?? {})) {
    assert.deepEqual(merged.agent[name], entry, `EXISTING_AGENT_CHANGED:${name}`);
  }
  for (const [id, entry] of Object.entries(before.provider ?? {})) {
    assert.ok(merged.provider[id], `EXISTING_PROVIDER_REMOVED:${id}`);
    for (const [key, value] of Object.entries(entry)) {
      if (id === providerId && key === 'models') continue;
      assert.deepEqual(merged.provider[id][key], value, `EXISTING_PROVIDER_SETTING_CHANGED:${id}:${key}`);
    }
    if (id === providerId) {
      for (const [modelId, modelEntry] of Object.entries(entry.models ?? {})) {
        assert.deepEqual(merged.provider[id].models[modelId], modelEntry, `EXISTING_MODEL_CHANGED:${id}:${modelId}`);
      }
    }
  }

  const slimAgent = merged.agent?.[SLIM_ROUTER_AGENT_ID];
  assert.ok(slimAgent && slimAgent.permission, 'SLIM_AGENT_PERMISSION_REQUIRED');
  assert.equal(slimAgent.permission['*'], 'deny', 'SLIM_AGENT_DEFAULT_MUST_DENY');
  const explicitlyAllowed = Object.entries(slimAgent.permission).filter(([, effect]) => effect === 'allow').map(([name]) => name).sort();
  const expectedAllowed = OPENCODE_ROUTER_TOOLS.map(tool => `${SLIM_ROUTER_MCP_ID}_${tool.name}`).sort();
  assert.deepEqual(explicitlyAllowed, expectedAllowed, 'SLIM_AGENT_MUST_ALLOW_ONLY_FOUR_ROUTER_TOOLS');

  const afterBytes = await readFile(profilePath);
  const afterHash = createHash('sha256').update(afterBytes).digest('hex');
  assert.equal(afterHash, originalHash, 'INSTALLED_PROFILE_CHANGED_DURING_READ_ONLY_AUDIT');
  report.globalConfigChanged = false;

  report.status = 'OFFLINE_PROFILE_MERGE_PREFLIGHT_PASS';
  report.classification = 'OFFLINE_PASS';
  report.profileVersion = 'V1';
  report.originalMcpEntryCount = Object.keys(before.mcp ?? {}).length;
  report.mergedMcpEntryCount = Object.keys(merged.mcp ?? {}).length;
  report.slimRouterEntryAddedInMemory = Object.hasOwn(merged.mcp, SLIM_ROUTER_MCP_ID);
  report.legacyBitwigEntryPreservedInMemory = before.mcp?.['bitwig-mcp'] === undefined || JSON.stringify(merged.mcp['bitwig-mcp']) === JSON.stringify(before.mcp['bitwig-mcp']);
  report.existingMcpEntriesPreserved = true;
  report.existingAgentsPreserved = true;
  report.existingProvidersAndModelsPreserved = true;
  report.defaultModelPreserved = true;
  report.globalPermissionsPreserved = true;
  report.slimAgentAllowsExactlyFourRouterTools = explicitlyAllowed.length === 4;
  report.installedProfileUnchanged = true;
  report.routerUsesFixtureBinding = true;
} catch (error) {
  report.status = 'OFFLINE_PROFILE_MERGE_PREFLIGHT_FAILED';
  report.classification = 'OFFLINE_FAIL';
  report.failureCode = safeFailureCode(error);
}

await mkdir(runDirectory, { recursive: true });
await writeFile(runFile, `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx' });
process.stdout.write(`${JSON.stringify({ ...report, reportPath: runFile })}\n`);
if (report.status !== 'OFFLINE_PROFILE_MERGE_PREFLIGHT_PASS') process.exitCode = 1;
