import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { OPENCODE_ROUTER_TOOLS } from '../src/opencode-slim-tool-router.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const RUNNER = resolve(ROOT, 'scripts/run-opencode-slim-router-stdio.mjs');
const BINDING = resolve(ROOT, 'src/opencode-slim-router-binding.mjs');
const RUN_ID = `${new Date().toISOString().replace(/[-:.]/g, '')}-${randomUUID().slice(0, 8)}`;
const RUN_DIR = resolve(ROOT, 'drafts/opencode-installed-profile-discovery-20261023/runs', RUN_ID);
const EXPECTED_TOOLS = OPENCODE_ROUTER_TOOLS.map(tool => tool.name);
const EXPECTED_ORIGINALS = [
  'bitwig_create_track',
  'bitwig_insert_device',
  'bitwig_create_note_clip',
  'bitwig_set_notes',
  'bitwig_edit_notes',
  'bitwig_create_cue_marker'
];
const SEARCH_QUERIES = [
  ['bitwig_create_track', 'bitwig_create_track create instrument track'],
  ['bitwig_insert_device', 'bitwig_insert_device insert Polysynth instrument device'],
  ['bitwig_create_note_clip', 'bitwig_create_note_clip create Launcher MIDI clip'],
  ['bitwig_set_notes', 'bitwig_set_notes set MIDI notes'],
  ['bitwig_edit_notes', 'bitwig_edit_notes edit existing MIDI note pitch duration velocity'],
  ['bitwig_create_cue_marker', 'bitwig_create_cue_marker create song cue marker']
];

function summarizeContract(item) {
  const schema = item?.tool?.inputSchema;
  return {
    name: item?.tool?.name ?? null,
    required: Array.isArray(schema?.required) ? schema.required : [],
    properties: schema?.properties && typeof schema.properties === 'object' ? Object.keys(schema.properties).sort() : []
  };
}

const report = {
  schemaVersion: 1,
  runId: RUN_ID,
  status: 'OPENCODE_PRODUCTION_ROUTER_READONLY_NOT_VERIFIED',
  classification: 'OFFLINE_PASS_PENDING_ASSERTIONS',
  runtime: 'production stdio router binding without session manifest',
  routerTools: [],
  catalogToolCount: null,
  catalogMode: null,
  dispatchedOriginalTools: [],
  verifiedOriginalContracts: [],
  bitwigBridgeCalls: 0,
  bitwigNativeCalls: 0,
  modelRequests: 0,
  rawStderrPersisted: false,
  rawToolResultsPersisted: false,
  failureCode: null
};

const client = new Client({ name: 'opencode-production-router-readonly-probe', version: '1' });
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [RUNNER, '--binding', BINDING],
  cwd: ROOT,
  stderr: 'pipe'
});
let stderr = Buffer.alloc(0);
transport.stderr?.on('data', chunk => { stderr = Buffer.concat([stderr, chunk]); });

try {
  await mkdir(RUN_DIR, { recursive: true });
  await client.connect(transport);
  const listed = await client.listTools();
  report.routerTools = listed.tools.map(tool => tool.name);
  assert.deepEqual(report.routerTools, EXPECTED_TOOLS, 'PRODUCTION_ROUTER_TOOLS_LIST_MISMATCH');

  const groups = await client.callTool({ name: 'bitwig_catalog_groups', arguments: {} });
  const groupData = groups.structuredContent;
  assert.equal(groupData?.catalogToolCount, 191, 'PRODUCTION_CATALOG_COUNT_MISMATCH');
  assert.equal(groupData?.dispatchAvailable, false, 'CATALOG_ONLY_MODE_DISPATCH_AVAILABLE');
  assert.equal(groupData?.executionMode, 'CATALOG_ONLY_NO_LIVE_SESSION', 'CATALOG_ONLY_MODE_MISMATCH');
  report.catalogToolCount = groupData.catalogToolCount;
  report.catalogMode = groupData.executionMode;
  report.groups = Array.isArray(groupData.groups) ? groupData.groups.map(group => ({ id: group.id, toolCount: group.toolCount })) : [];

  const searches = [];
  for (const [name, query] of SEARCH_QUERIES) {
    const result = await client.callTool({ name: 'bitwig_catalog_search', arguments: { query, limit: 12 } });
    const matches = Array.isArray(result.structuredContent?.matches) ? result.structuredContent.matches : [];
    assert.ok(matches.some(match => match.name === name), `PRODUCTION_CATALOG_SEARCH_MISSING_${name.toUpperCase()}`);
    searches.push({ name, query, matches: matches.filter(match => match.name === name).map(match => match.name) });
  }

  const described = await client.callTool({ name: 'bitwig_catalog_describe', arguments: { names: EXPECTED_ORIGINALS } });
  const contracts = Array.isArray(described.structuredContent?.tools) ? described.structuredContent.tools.map(summarizeContract) : [];
  assert.deepEqual(contracts.map(contract => contract.name).sort(), [...EXPECTED_ORIGINALS].sort(), 'PRODUCTION_CONTRACT_DESCRIPTION_MISMATCH');
  for (const contract of contracts) {
    assert.ok(contract.required.length > 0, `PRODUCTION_CONTRACT_REQUIRED_FIELDS_MISSING_${contract.name?.toUpperCase()}`);
    assert.ok(contract.properties.length > 0, `PRODUCTION_CONTRACT_PROPERTIES_MISSING_${contract.name?.toUpperCase()}`);
  }
  report.verifiedOriginalContracts = contracts;
  report.searchResults = searches;
  report.classification = 'OFFLINE_PASS';
  report.status = 'OPENCODE_PRODUCTION_ROUTER_READONLY_PASS';
} catch (error) {
  report.failureCode = /^[A-Z][A-Z0-9_:-]{2,119}$/.test(error?.message ?? '') ? error.message : 'PROBE_FAILED';
  report.classification = 'OFFLINE_FAIL';
  report.status = 'OPENCODE_PRODUCTION_ROUTER_READONLY_FAIL';
} finally {
  await client.close().catch(() => {});
  report.routerStderrBytes = stderr.length;
  report.routerStderrSha256 = createHash('sha256').update(stderr).digest('hex');
  await writeFile(resolve(RUN_DIR, 'RESULT.json'), `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx' });
}

process.stdout.write(`${JSON.stringify({ ...report, reportPath: resolve(RUN_DIR, 'RESULT.json') })}\n`);
if (report.classification !== 'OFFLINE_PASS') process.exitCode = 1;
