// Offline-only contract comparison. createMcp registers handlers but does not
// connect a Bridge or contact a running MCP/Bitwig process.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createMcp as createWorkspaceMcp } from '../src/server.mjs';
import { readCandidateCatalog } from '../checks/opencode-slim-router-fixture.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const manifest = JSON.parse(await readFile(resolve(ROOT, 'docs/CURRENT_RELEASE.json'), 'utf8'));
const releaseModule = await import(pathToFileURL(manifest.serverEntrypoint).href);
const reportPath = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021/CATALOG_PARITY_20261021.json');
const contract = tool => ({
  name: tool.name,
  description: tool.description,
  inputSchema: tool.inputSchema,
  ...(tool.annotations === undefined ? {} : { annotations: tool.annotations })
});
const sha = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

async function readInMemoryCatalog(createServer) {
  const server = createServer({});
  const client = new Client({ name: 'offline-catalog-parity-audit', version: '1' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  try {
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    const result = await client.listTools();
    assert.equal(result.nextCursor, undefined, 'CATALOG_PAGING_UNSUPPORTED');
    return structuredClone(result.tools);
  } finally {
    await client.close();
    await server.close();
  }
}

function compare(label, source, original) {
  const expected = new Map(original.map(tool => [tool.name, contract(tool)]));
  const seen = new Set();
  const common = [];
  const changed = [];
  const additional = [];
  for (const tool of source) {
    assert.ok(!seen.has(tool.name), `${label}_DUPLICATE_TOOL_NAME`);
    seen.add(tool.name);
    const baseline = expected.get(tool.name);
    if (!baseline) { additional.push(tool.name); continue; }
    common.push(tool.name);
    if (!isDeepStrictEqual(contract(tool), baseline)) changed.push(tool.name);
  }
  return {
    label,
    toolCount: source.length,
    catalogSha256: sha(source.map(contract)),
    originalContractsPresent: common.length,
    originalContractsExact: common.length - changed.length,
    changedOriginalContracts: changed,
    namesNotInOriginalCatalog: additional,
    missingOriginalContracts: original.filter(tool => !seen.has(tool.name)).map(tool => tool.name)
  };
}

const original = await readCandidateCatalog();
assert.equal(original.length, 191);
const workspace = await readInMemoryCatalog(createWorkspaceMcp);
const release = await readInMemoryCatalog(releaseModule.createMcp);
const comparisons = [compare('workspace', workspace, original), compare('manifested_release', release, original)];
const report = {
  status: 'OFFLINE_CATALOG_PARITY_AUDIT_COMPLETE',
  generatedAt: new Date().toISOString(),
  executionClass: 'OFFLINE_IN_MEMORY_ONLY',
  originalCatalog: { toolCount: original.length, sha256: sha(original.map(contract)) },
  manifestedRelease: { buildId: manifest.buildId, serverEntrypoint: manifest.serverEntrypoint },
  comparisons,
  nativeRequests: 0,
  externalMcpConnections: 0,
  bitwigBridgeConnections: 0
};
await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx' });
process.stdout.write(`${JSON.stringify({
  status: report.status,
  original: report.originalCatalog.toolCount,
  workspace: comparisons[0].toolCount,
  workspaceExact: comparisons[0].originalContractsExact,
  workspaceMissing: comparisons[0].missingOriginalContracts.length,
  release: comparisons[1].toolCount,
  releaseExact: comparisons[1].originalContractsExact,
  releaseMissing: comparisons[1].missingOriginalContracts.length,
  releaseChanged: comparisons[1].changedOriginalContracts.length,
  releaseAdditional: comparisons[1].namesNotInOriginalCatalog.length,
  nativeRequests: report.nativeRequests,
  reportPath
})}\n`);
