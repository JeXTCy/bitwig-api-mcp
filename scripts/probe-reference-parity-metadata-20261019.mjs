// Pinned reference metadata only. Never invoke a tool, provider or MCP server.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { withOfflineHostImportGuards } from './check-controlled-host-entry-20261019.mjs';
assert.equal(process.argv.length, 2);
const root = fileURLToPath(new URL('../', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = bytes => JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, ''));
const catalog = json(await readFile(resolve(root, 'docs/REFERENCE_REPOSITORY_REVIEW_CATALOG_20261012.json')));
assert.equal(catalog.commit, '360cca5eebd0d898b79e3bfc3a8ef0503b059f34');
for (const file of catalog.files) assert.equal(sha(await readFile(resolve(root, 'research/beat-twin', file.path))), file.sha256, file.path);

const { value: metadata, attempts } = await withOfflineHostImportGuards(async () => {
  const reference = await import(pathToFileURL(resolve(root, 'research/beat-twin/index.ts')));
  const ordinary = reference.getToolDefinitions({ env: {} });
  const all = reference.getToolDefinitions({ env: { BITWIG_MCP_ENABLE_WRITES: '1' } });
  const discovery = reference.getToolDefinitions({ env: { BITWIG_MCP_ENABLE_WRITES: '1', BITWIG_MCP_TOOL_DISCOVERY: '1' } });
  assert.equal(reference.TOOL_SPECS.length, 190);
  assert.equal(new Set(reference.TOOL_SPECS.map(tool => tool.name)).size, 190);
  assert.equal(ordinary.length, 43); assert.equal(all.length, 190); assert.equal(discovery.length, 194);
  assert.deepEqual(reference.PERSISTENCE_TOOL_SPECS.map(tool => tool.name), ['application_list_actions', 'project_save', 'project_save_as']);
  assert.equal(reference.TOOL_SPECS.some(tool => tool.name === 'arranger_cues_color'), false);
  const selectedNames = ['application_list_actions', 'project_save', 'project_save_as', 'arranger_cues_list', 'arranger_get_cue_markers', 'arranger_cues_jump', 'arranger_jump_to_cue_marker', 'arranger_cues_create', 'transport_add_cue_marker', 'arranger_zoom', 'bitwig_arrangement_plan'];
  const selected = selectedNames.map(name => {
    const tool = reference.TOOL_SPECS.find(tool => tool.name === name); assert.ok(tool, name);
    return { name, method: tool.method ?? null, policy: tool.policy, handlerCalled: false };
  });
  for (const [a, b] of [['arranger_cues_list', 'arranger_get_cue_markers'], ['arranger_cues_jump', 'arranger_jump_to_cue_marker']]) {
    assert.equal(selected.find(tool => tool.name === a).method, selected.find(tool => tool.name === b).method);
  }
  return { registered: 190, defaultDefinitions: 43, allPolicyDefinitions: 190, includingDiscoveryWrappers: 194,
    beforePersistenceRegistration: 190 - reference.PERSISTENCE_TOOL_SPECS.length,
    beforePersistenceDefaultReads: 43 - reference.PERSISTENCE_TOOL_SPECS.filter(tool => tool.policy === 'read').length,
    addedPersistenceNames: reference.PERSISTENCE_TOOL_SPECS.map(tool => tool.name), selected };
});
const report = { timestamp: new Date().toISOString(), status: 'PINNED_REFERENCE_METADATA_PROJECTIONS_VERIFIED_NO_TOOL_EXECUTION',
  referenceCommit: catalog.commit, freshUpstreamFetch: false, referenceFileHashesVerified: catalog.files.length,
  metadata, localEnvironmentObjectsOnly: true, processEnvironmentChanged: false,
  guardedEffectAttempts: attempts, metadataProjectionCalls: 3, toolHandlerCalls: 0,
  mcpServersCreated: 0, nativeCalls: 0, hostStarts: 0, nativeAccepted: false, fullGoalComplete: false };
await writeFile(resolve(root, 'docs/REFERENCE_PARITY_CATALOG_METADATA_20261019.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify({ status: report.status, metadataProjectionCalls: 3, registered: metadata.registered,
  defaultDefinitions: metadata.defaultDefinitions, includingDiscoveryWrappers: metadata.includingDiscoveryWrappers,
  catalogHashes: catalog.files.length, guardedEffectAttempts: attempts.length, toolHandlerCalls: 0, nativeCalls: 0 }));
