import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { OPENCODE_ROUTER_TOOLS } from '../src/opencode-slim-tool-router.mjs';
import { validateOpenCodeSlimLiveSessionManifest } from '../src/opencode-slim-live-binding.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const RUNNER = resolve(ROOT, 'scripts/run-opencode-slim-router-stdio.mjs');
const BINDING = resolve(ROOT, 'src/opencode-slim-router-binding.mjs');
const SESSION_DIRECTORY = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021/sessions');
const BUILD_INFO_PATH = resolve(ROOT, 'release-candidates/note-preflight-evidence-20261010/build-info.json');
const RUN_DIRECTORY = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021/runs');
const EXPECTED_TOOL_NAMES = OPENCODE_ROUTER_TOOLS.map(tool => tool.name);
const SHA256 = /^[0-9a-f]{64}$/i;
const MANIFEST_FILENAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}.json$/i;

function parseManifestPath(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    strict: true,
    allowPositionals: false,
    options: { manifest: { type: 'string' } }
  });
  assert.equal(positionals.length, 0, 'POSITIONALS_NOT_ALLOWED');
  assert.ok(typeof values.manifest === 'string' && resolve(values.manifest) === values.manifest, 'ABSOLUTE_MANIFEST_REQUIRED');
  assert.equal(dirname(values.manifest).toLowerCase(), SESSION_DIRECTORY.toLowerCase(), 'MANIFEST_DIRECTORY_MISMATCH');
  assert.match(basename(values.manifest), MANIFEST_FILENAME, 'MANIFEST_FILENAME_INVALID');
  return values.manifest;
}

function summarizeTrack(track) {
  assert.ok(track && typeof track === 'object', 'TRACK_ENTRY_INVALID');
  assert.equal(typeof track.id, 'string', 'TRACK_ID_MISSING');
  assert.equal(typeof track.name, 'string', 'TRACK_NAME_MISSING');
  return {
    id: track.id,
    name: track.name,
    type: typeof track.type === 'string' ? track.type : null,
    arm: typeof track.arm === 'boolean' ? track.arm : null,
    mute: typeof track.mute === 'boolean' ? track.mute : null,
    solo: typeof track.solo === 'boolean' ? track.solo : null,
    index: Number.isSafeInteger(track.index) ? track.index : null,
    position: Number.isSafeInteger(track.position) ? track.position : null
  };
}

function safeCode(error) {
  const message = error?.message;
  if (typeof message !== 'string') return 'PROBE_FAILED';
  const match = message.match(/^(?:AssertionError [[^]]+]:\s*)?([A-Z][A-Z0-9_:-]{1,100})(?=\s|$)/);
  return match?.[1] ?? 'PROBE_FAILED';
}

const manifestPath = parseManifestPath(process.argv.slice(2));
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
const buildInfo = JSON.parse(await readFile(BUILD_INFO_PATH, 'utf8'));
assert.match(buildInfo.buildId ?? '', SHA256, 'BACKEND_BUILD_ID_INVALID');
validateOpenCodeSlimLiveSessionManifest(manifest, { expectedBackendBuildId: buildInfo.buildId });
assert.equal(manifest.scope.project, 'MCP TEST OpenCode Full191 A1 20261023', 'PROJECT_MISMATCH');
assert.equal(manifest.host.pid, 48512, 'HOST_PID_MISMATCH');
assert.equal(manifest.host.port, 63949, 'HOST_PORT_MISMATCH');
assert.deepEqual(manifest.approval.approvedTools.read, ['bitwig_list_tracks'], 'READ_SCOPE_MISMATCH');
assert.deepEqual(manifest.approval.approvedTools.write, [], 'WRITE_SCOPE_NOT_EMPTY');
assert.equal(manifest.approval.maxRoutedCalls, 1, 'CALL_BUDGET_MISMATCH');

const runId = new Date().toISOString().replace(/[-:.]/g, '') + '-' + randomUUID().slice(0, 8);
const runDirectory = resolve(RUN_DIRECTORY, 'native-track-read-' + runId);
await mkdir(RUN_DIRECTORY, { recursive: true });
await mkdir(runDirectory, { recursive: false });
const report = {
  schemaVersion: 1,
  runId,
  startedAt: new Date().toISOString(),
  executionMode: 'DETERMINISTIC_MCP_STDIO_NO_MODEL',
  status: 'NATIVE_READ_INCOMPLETE',
  classification: 'NATIVE_PENDING',
  scope: {
    project: manifest.scope.project,
    projectRootId: manifest.scope.projectRootId,
    buildId: manifest.scope.buildId,
    extensionInstanceId: manifest.scope.extensionInstanceId,
    hostPid: manifest.host.pid,
    bridgePort: manifest.host.port
  },
  routerTools: [],
  catalogToolCount: null,
  searchedOriginalTool: null,
  describedOriginalContract: null,
  originalToolRead: null,
  tracks: null,
  nativeWrites: 0,
  modelRequests: 0,
  automaticRetries: 0,
  rawToolResultsPersisted: false,
  rawRouterStderrPersisted: false,
  failureCode: null
};

const client = new Client({ name: 'opencode-slim-live-track-read-probe', version: '1' });
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [RUNNER, '--binding', BINDING],
  cwd: ROOT,
  env: { ...process.env, OPENCODE_SLIM_SESSION_MANIFEST: manifestPath },
  stderr: 'pipe'
});
let stderrBytes = 0;
let stderrHash = createHash('sha256');
transport.stderr?.on('data', chunk => {
  stderrBytes += chunk.length;
  stderrHash.update(chunk);
});

async function call(name, args) {
  const response = await client.callTool({ name, arguments: args });
  assert.equal(response?.isError, false, 'MCP_TOOL_ERROR');
  return response?.structuredContent;
}

try {
  await client.connect(transport);
  const listed = await client.listTools();
  report.routerTools = listed.tools.map(tool => tool.name);
  assert.deepEqual(report.routerTools, EXPECTED_TOOL_NAMES, 'ROUTER_DISCOVERY_MISMATCH');

  const groups = await call('bitwig_catalog_groups', {});
  assert.equal(groups?.catalogToolCount, 191, 'ORIGINAL_CATALOG_COUNT_MISMATCH');
  report.catalogToolCount = groups.catalogToolCount;

  const search = await call('bitwig_catalog_search', { query: 'bitwig_list_tracks list tracks', limit: 8 });
  assert.ok(search?.matches?.some(item => item.name === 'bitwig_list_tracks'), 'ORIGINAL_TOOL_SEARCH_MISSING');
  report.searchedOriginalTool = 'bitwig_list_tracks';

  const described = await call('bitwig_catalog_describe', { names: ['bitwig_list_tracks'] });
  const contract = described?.tools?.find(item => item?.tool?.name === 'bitwig_list_tracks')?.tool;
  assert.ok(contract?.inputSchema && typeof contract.inputSchema === 'object', 'ORIGINAL_CONTRACT_MISSING');
  assert.deepEqual(contract.inputSchema.properties ?? {}, {}, 'LIST_TRACKS_SCHEMA_NOT_EMPTY_OBJECT');
  report.describedOriginalContract = {
    name: contract.name,
    schemaSha256: createHash('sha256').update(JSON.stringify(contract.inputSchema)).digest('hex'),
    required: Array.isArray(contract.inputSchema.required) ? contract.inputSchema.required : [],
    properties: Object.keys(contract.inputSchema.properties ?? {}).sort()
  };

  const value = await call('bitwig_catalog_call', { name: 'bitwig_list_tracks', arguments: {} });
  report.originalToolRead = {
    name: 'bitwig_list_tracks',
    success: value?.success === true,
    verified: value?.verified === true,
    executed: typeof value?.executed === 'boolean' ? value.executed : null,
    executionUnknown: value?.executionUnknown === true,
    extensionBindingVerified: value?.extensionBindingVerified === true,
    projectScope: value?.projectScope && typeof value.projectScope === 'object' ? {
      project: value.projectScope.project ?? null,
      projectRootId: value.projectScope.projectRootId ?? null,
      buildId: value.projectScope.buildId ?? null,
      extensionInstanceId: value.projectScope.extensionInstanceId ?? null,
      rootRevision: Number.isSafeInteger(value.projectScope.rootRevision) ? value.projectScope.rootRevision : null,
      nameRevision: Number.isSafeInteger(value.projectScope.nameRevision) ? value.projectScope.nameRevision : null
    } : null
  };
  assert.equal(value?.success, true, 'TRACK_READ_FAILED');
  assert.equal(value?.verified, true, 'TRACK_READ_UNVERIFIED');
  assert.ok(value?.executed === undefined || typeof value.executed === 'boolean', 'TRACK_READ_EXECUTION_METADATA_INVALID');
  assert.notEqual(value?.executionUnknown, true, 'TRACK_READ_EXECUTION_UNKNOWN');
  assert.equal(value?.extensionBindingVerified, true, 'EXTENSION_BINDING_UNVERIFIED');
  assert.equal(value?.projectScope?.project, manifest.scope.project, 'PROJECT_SCOPE_NAME_MISMATCH');
  assert.equal(value?.projectScope?.projectRootId, manifest.scope.projectRootId, 'PROJECT_SCOPE_ROOT_MISMATCH');
  assert.ok(Array.isArray(value.tracks), 'TRACK_ARRAY_MISSING');
  assert.equal(Number.isSafeInteger(value.count), true, 'TRACK_COUNT_MISSING');
  assert.equal(value.count, value.tracks.length, 'TRACK_COUNT_MISMATCH');
  const tracks = value.tracks.map(summarizeTrack);
  assert.equal(new Set(tracks.map(track => track.id)).size, tracks.length, 'DUPLICATE_TRACK_ID');
  report.originalToolRead.executed = typeof value.executed === 'boolean' ? value.executed : null;
  report.originalToolRead.projectScope = {
    project: value.projectScope.project,
    projectRootId: value.projectScope.projectRootId,
    buildId: value.projectScope.buildId,
    extensionInstanceId: value.projectScope.extensionInstanceId,
    rootRevision: value.projectScope.rootRevision,
    nameRevision: value.projectScope.nameRevision
  };
  report.tracks = { count: value.count, items: tracks };
  report.status = 'NATIVE_READ_PASS';
  report.classification = 'NATIVE_READ_PASS';
} catch (error) {
  report.failureCode = safeCode(error);
  const verifiedReadReceived = report.originalToolRead?.success === true && report.originalToolRead?.verified === true;
  report.status = verifiedReadReceived ? 'NATIVE_READ_INCOMPLETE' : 'NATIVE_READ_FAIL';
  report.classification = report.status;
} finally {
  await client.close().catch(() => {});
  report.routerStderr = { bytes: stderrBytes, sha256: stderrHash.digest('hex') };
  const reportPath = resolve(runDirectory, 'RESULT.json');
  await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
  process.stdout.write(JSON.stringify({ ...report, reportPath }) + '\n');
}

if (report.classification !== 'NATIVE_READ_PASS') process.exitCode = 1;
