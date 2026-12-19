// Actual MCP-SDK calls through an in-memory transport and an unreachable bridge.
// Does not start the host, listen on a port, load Bitwig or authorize native tests.
import assert from 'node:assert/strict';
import { access, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import { InMemoryTransport } from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/inMemory.js';
import { createMcp, createService } from '../release-candidates/note-preflight-evidence-20261010/src/server.mjs';
import { inspectDeviceSourceFile } from '../release-candidates/note-preflight-evidence-20261010/src/device-insertion.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = resolve(root, 'docs/CURRENT_97DF_MUSIC_SDK_OFFLINE_EVIDENCE_20261018.json');
await access(output).then(() => { throw new Error('EVIDENCE_ALREADY_EXISTS_NO_REPEAT'); }, error => {
  if (error.code !== 'ENOENT') throw error;
});
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = async path => JSON.parse((await readFile(resolve(root, path), 'utf8')).replace(/^\uFEFF/, ''));
const proofPath = 'docs/CONTROLLER_SCRIPT_ONLY_FINAL_OFFLINE_VERIFIED_20261018.json';
const proofBytes = await readFile(resolve(root, proofPath));
assert.equal(sha(proofBytes), 'bae992b4721c5b65a4d62dc609718ffb1b3ec6e1d01de318356cc422b4edfce4');
const proof = JSON.parse(proofBytes);
assert.equal(proof.candidateBuildId, '97df8be723a0252f8fd9b3435bed02585645c479486d8d861d654a773c05585b');
for (const file of proof.sourceTree) assert.equal(sha(await readFile(file.path)), file.sha256, file.path);
const build = await json('release-candidates/note-preflight-evidence-20261010/build-info.json');
assert.equal(build.buildId, proof.candidateBuildId);
const catalogPath = 'release-candidates/note-preflight-evidence-20261010/docs/DEVICE_FILE_CATALOG.json';
const catalog = await json(catalogPath);
assert.equal(resolve(catalog.directory).toLowerCase(), resolve('C:/Program Files/Bitwig Studio/Library/devices').toLowerCase());
const contracts = await json('docs/CONTROLLER_SCRIPT_ONLY_20261018_CONTRACTS.json');
assert.equal(contracts.candidateBuildId, proof.candidateBuildId);

let bridgeCalls = 0;
const bridge = Object.freeze({ connected: false, compatible: false, state: null,
  async call() { bridgeCalls++; assert.fail('NATIVE_ACCESS_FORBIDDEN_IN_OFFLINE_CHECK'); } });
const mcp = createMcp(createService(bridge));
const client = new Client({ name: 'current-candidate-offline-music-check', version: '20261018' });
const [serverTransport, clientTransport] = InMemoryTransport.createLinkedPair();
const receipts = [], filePreflights = [];
let tools, base, markers, capability;
const allowed = new Set(['bitwig_find_device_files', 'bitwig_get_capabilities', 'bitwig_build_production', 'bitwig_invoke_action']);
async function call(name, args) {
  assert.ok(allowed.has(name));
  const response = await client.callTool({ name, arguments: args });
  const result = response.structuredContent;
  assert.ok(result, 'Structured SDK result missing');
  receipts.push({ name, arguments: args, isError: response.isError === true, result });
  assert.equal(bridgeCalls, 0);
  return result;
}
try {
  await Promise.all([mcp.connect(serverTransport), client.connect(clientTransport)]);
  tools = JSON.parse(JSON.stringify((await client.listTools()).tools));
  assert.equal(tools.length, 191);
  assert.deepEqual(tools, contracts.tools);
  assert.equal(sha(JSON.stringify(tools)), contracts.toolContractsSha256);
  capability = await call('bitwig_get_capabilities', { area: 'ControllerHost', offset: 0, limit: 200 });
  assert.equal(capability.inventoryVerifiedFromLocalDocumentation, true);
  assert.equal(capability.bitwigConnected, false);
  assert.equal(capability.verified, false);
  assert.equal(capability.runtime.reason, 'EXTENSION_NOT_CONNECTED');
  const scriptOnly = capability.methods.filter(method => ['loadAPI', 'load', 'setShouldFailOnDeprecatedUse'].includes(method.method));
  assert.equal(scriptOnly.length, 3);
  for (const method of scriptOnly) {
    assert.equal(method.writable, false);
    assert.ok(method.reflectedMethods.every(overload => overload.runtimeCallable === false));
  }
  for (const query of ['Polysynth', 'FM-4', 'Drum Machine', 'Sampler']) {
    const result = await call('bitwig_find_device_files', { query, match: 'exact', limit: 8 });
    assert.equal(result.success, true);
    assert.equal(result.dawCallsIssued, 0);
    assert.equal(result.files.length, 1);
    assert.equal(result.nativeInsertionVerified, false);
    for (const file of result.files) {
      const inspected = await inspectDeviceSourceFile(file.source);
      assert.equal(inspected.sha256, file.sha256);
      assert.equal(inspected.bytes, file.bytes);
      filePreflights.push({ name: file.name, source: file.source, inspected,
        evidenceScope: 'actual_local_helper_not_sdk_insert_tool_or_native_insertion' });
    }
  }
  const baseInput = await json('docs/MUSIC_MVP_20261025_OFFLINE_TEMPLATE.json');
  const markerInput = await json('docs/MUSIC_MVP_20261025_DIRECT_MARKER_TEMPLATE.json');
  for (const input of [baseInput, markerInput]) {
    assert.equal(input.dryRun, true);
    assert.equal(input.expectedScope.buildId, '0'.repeat(64));
  }
  base = await call('bitwig_build_production', baseInput);
  markers = await call('bitwig_build_production', markerInput);
  for (const result of [base, markers]) {
    assert.equal(result.success, true);
    assert.equal(result.executed, false);
    assert.equal(result.verified, false);
    assert.equal(result.noteCount, 156);
    assert.equal(result.coverage.tracks, 4);
    assert.equal(result.coverage.clips, 20);
    for (const flag of ['arrangerTimelineVerified', 'persistenceVerified', 'audioVerified']) assert.equal(result[flag], false);
  }
  assert.equal(base.stepsPlanned, 84);
  assert.equal(markers.stepsPlanned, 105);
  assert.equal(markers.cueMarkerCount, 5);
  assert.equal(markers.cueMarkerMetadataVerified, false);
  const invalid = structuredClone(markerInput);
  delete invalid.cueMarkers.acknowledgeTransportPositionChanges;
  const rejected = await call('bitwig_build_production', invalid);
  assert.equal(rejected.error.code, 'INVALID_ARGUMENTS');
  assert.equal(rejected.executed, false);
  const guardRejected = await call('bitwig_invoke_action', { actionId: 'OFFLINE_NOT_A_NATIVE_ACTION', confirm: true, dryRun: true,
    projectGuard: { expectedScope: baseInput.expectedScope, expectedAction: { name: 'OFFLINE_ONLY', menu: 'OFFLINE_ONLY' }, requireStopped: true, expectedModified: true } });
  assert.equal(guardRejected.error.code, 'STALE_TARGET');
  assert.equal(guardRejected.executed, false);
} finally {
  await client.close();
  await mcp.close();
}
assert.equal(receipts.length, 9);
assert.equal(bridgeCalls, 0);
const evidence = { timestamp: new Date().toISOString(), status: 'CURRENT_CANDIDATE_ACTUAL_IN_MEMORY_SDK_MUSIC_PREFLIGHT_PASS',
  candidateBuildId: build.buildId, candidateProof: proofPath, productSourceFilesHashChecked: proof.sourceTree.length,
  toolCount: tools.length, toolContractsIdentical: true, actualSdkToolCalls: receipts.length,
  transport: 'MCP_SDK_IN_MEMORY_NO_LISTENER', ownHostStarted: false, nativeNetworkConnections: 0,
  receipts, filePreflights, bridgeCalls, nativeCalls: 0,
  functionalLocalPartialTools: ['bitwig_find_device_files', 'bitwig_build_production', 'bitwig_get_capabilities'],
  preDispatchRejectionOnlyTools: ['bitwig_invoke_action'],
  counts: { PASS_PARTIAL: 3, NOT_TESTED: 188, passFull: 0 }, countsScope: 'Offline functionality only; native variant matrix remains all191 NOT_TESTED.',
  nativeInsertionVerified: false, nativeProductionVerified: false, nativeMarkerVerified: false,
  nativeActionVerified: false, runtimeBindingsVerified: false, arrangerTimelineVerified: false,
  persistenceVerified: false, audioVerified: false, historicalDurationCauseProven: false,
  productBuilds: 0, uniqueProductTestsAdded: 0, secondBrainSynced: false, fullGoalComplete: false };
await writeFile(output, JSON.stringify(evidence, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify({ status: evidence.status, candidateBuildId: build.buildId, actualSdkToolCalls: receipts.length,
  localFilePreflights: filePreflights.length, toolCount: tools.length, bridgeCalls, nativeCalls: 0, output }));
