import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { ORIGINAL_TOOL_CATALOG_COUNT, ORIGINAL_TOOL_CATALOG_SHA256 } from '../src/opencode-slim-tool-router.mjs';

const root = resolve(import.meta.dirname, '..');
const releaseManifest = JSON.parse(await readFile(resolve(root, 'docs/CURRENT_RELEASE.json'), 'utf8'));
const modules = [
  ['source62', await import(pathToFileURL(resolve(root, 'src/server.mjs')).href)],
  ['full191', await import(pathToFileURL(resolve(root, 'src/opencode-full191-backend.mjs')).href)],
  ['release93', await import(pathToFileURL(resolve(releaseManifest.serverEntrypoint)).href)]
];

async function discover([label, module]) {
  assert.equal(typeof module.createMcp, 'function', `${label}_MCP_FACTORY_REQUIRED`);
  const server = module.createMcp({});
  const client = new Client({ name: `catalog-reconciliation-${label}`, version: '1' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  try {
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    const result = await client.listTools();
    assert.equal(result.nextCursor, undefined, `${label}_CATALOG_PAGING_UNEXPECTED`);
    return result.tools;
  } finally {
    await client.close();
    await server.close();
  }
}

function same(left, right) {
  return JSON.stringify(left) === JSON.stringify(right);
}

function branchKey(schema) {
  for (const key of ['action', 'kind', 'type']) {
    const value = schema?.properties?.[key]?.const;
    if (value !== undefined) return `${key}:${JSON.stringify(value)}`;
  }
  return null;
}

function schemaCompatibilityErrors(older, current, path = '$') {
  const errors = [];
  if (!older || !current || typeof older !== 'object' || typeof current !== 'object') return errors;

  if (older.type !== undefined) {
    const acceptedTypes = Array.isArray(current.type) ? current.type : [current.type];
    if (current.type !== undefined && !acceptedTypes.includes(older.type)) errors.push(`${path}.type`);
  }
  if (older.const !== undefined && current.const !== older.const) errors.push(`${path}.const`);
  if (Array.isArray(older.enum) && Array.isArray(current.enum)) {
    for (const value of older.enum) if (!current.enum.some(candidate => same(value, candidate))) errors.push(`${path}.enum`);
  } else if (Array.isArray(older.enum) && current.const !== undefined && !older.enum.some(value => same(value, current.const))) {
    errors.push(`${path}.enum/const`);
  }
  for (const key of ['minimum', 'exclusiveMinimum', 'minLength', 'minItems', 'minProperties']) {
    if (older[key] !== undefined && current[key] !== undefined && current[key] > older[key]) errors.push(`${path}.${key}`);
  }
  for (const key of ['maximum', 'exclusiveMaximum', 'maxLength', 'maxItems', 'maxProperties']) {
    if (older[key] !== undefined && current[key] !== undefined && current[key] < older[key]) errors.push(`${path}.${key}`);
  }
  if (older.pattern !== undefined && current.pattern !== older.pattern) errors.push(`${path}.pattern`);
  if (older.additionalProperties === false && current.additionalProperties !== false) errors.push(`${path}.additionalProperties`);
  if (older.additionalProperties === true && current.additionalProperties === false) errors.push(`${path}.additionalProperties`);

  if (Array.isArray(older.required)) {
    const currentRequired = new Set(current.required ?? []);
    for (const key of currentRequired) if (!older.required.includes(key)) errors.push(`${path}.required(${key})`);
  }
  if (older.properties && current.properties) {
    for (const [key, schema] of Object.entries(older.properties)) {
      if (!Object.hasOwn(current.properties, key)) errors.push(`${path}.properties.${key}`);
      else errors.push(...schemaCompatibilityErrors(schema, current.properties[key], `${path}.properties.${key}`));
    }
  } else if (older.properties && !current.properties) {
    errors.push(`${path}.properties`);
  }
  if (older.items && current.items) errors.push(...schemaCompatibilityErrors(older.items, current.items, `${path}.items`));

  for (const keyword of ['oneOf', 'anyOf']) {
    if (!Array.isArray(older[keyword])) continue;
    if (!Array.isArray(current[keyword])) {
      errors.push(`${path}.${keyword}`);
      continue;
    }
    for (const oldBranch of older[keyword]) {
      const key = branchKey(oldBranch);
      const match = key === null
        ? current[keyword].find(candidate => same(candidate, oldBranch))
        : current[keyword].find(candidate => branchKey(candidate) === key);
      if (!match) errors.push(`${path}.${keyword}[${key ?? 'branch'}]`);
      else errors.push(...schemaCompatibilityErrors(oldBranch, match, `${path}.${keyword}[${key ?? 'branch'}]`));
    }
  }
  return errors;
}

test('the promoted full backend is the verified 191-tool superset of source and current release catalogs', async t => {
  const catalogs = new Map(await Promise.all(modules.map(async entry => [entry[0], await discover(entry)])));
  const full = catalogs.get('full191');
  assert.equal(full.length, ORIGINAL_TOOL_CATALOG_COUNT);
  assert.equal(new Set(full.map(tool => tool.name)).size, ORIGINAL_TOOL_CATALOG_COUNT);
  assert.equal(full.length, 191);
  const fullDefinitions = modules.find(([label]) => label === 'full191')[1].definitions;
  assert.equal(fullDefinitions.length, 191, 'FULL191_DEFINITION_COUNT_MISMATCH');
  assert.equal(new Set(fullDefinitions.map(definition => definition.name)).size, 191, 'FULL191_DUPLICATE_DEFINITION');
  assert.ok(fullDefinitions.every(definition => typeof definition.handler === 'function'), 'FULL191_CALLABLE_HANDLER_REQUIRED');
  assert.equal(new Set(modules.map(([name]) => name)).size, 3);

  const fullByName = new Map(full.map(tool => [tool.name, tool]));
  const compatibility = {};
  for (const label of ['source62', 'release93']) {
    const older = catalogs.get(label);
    compatibility[label] = { count: older.length, exactContracts: 0, changedContracts: 0 };
    for (const oldTool of older) {
      const current = fullByName.get(oldTool.name);
      assert.ok(current, `${label}_TOOL_MISSING_FROM_FULL191:${oldTool.name}`);
      assert.deepEqual(
        schemaCompatibilityErrors(oldTool.inputSchema, current.inputSchema),
        [],
        `${label}_SCHEMA_COMPATIBILITY_REGRESSION:${oldTool.name}`
      );
      if (oldTool.annotations?.destructiveHint === true) assert.equal(current.annotations?.destructiveHint, true, `${oldTool.name}_DESTRUCTIVE_HINT_DOWNGRADED`);
      if (oldTool.annotations?.readOnlyHint === false) assert.equal(current.annotations?.readOnlyHint, false, `${oldTool.name}_READ_ONLY_HINT_DOWNGRADED`);
      if (oldTool.annotations?.openWorldHint === false) assert.equal(current.annotations?.openWorldHint, false, `${oldTool.name}_OPEN_WORLD_HINT_DOWNGRADED`);
      if (same(oldTool, current)) compatibility[label].exactContracts++;
      else compatibility[label].changedContracts++;
    }
  }

  assert.equal(compatibility.source62.exactContracts, 41);
  assert.equal(compatibility.source62.changedContracts, 21);
  assert.equal(compatibility.release93.exactContracts, 82);
  assert.equal(compatibility.release93.changedContracts, 11);
  assert.equal(compatibility.source62.count, 62);
  assert.equal(compatibility.release93.count, 93);
  assert.equal(full.map(tool => tool.name).sort().length, 191);

  const { createHash } = await import('node:crypto');
  const contract = tool => ({
    name: tool.name,
    description: tool.description,
    inputSchema: tool.inputSchema,
    ...(tool.annotations === undefined ? {} : { annotations: tool.annotations })
  });
  const digest = createHash('sha256').update(JSON.stringify(full.map(contract))).digest('hex');
  assert.equal(digest, ORIGINAL_TOOL_CATALOG_SHA256, 'ROUTER_AND_FULL191_WIRE_CATALOG_DIVERGED');
  t.diagnostic(JSON.stringify({
    status: 'OFFLINE_FULL191_CATALOG_RECONCILIATION_PASS',
    counts: { source: 62, currentRelease: 93, promotedFullBackend: 191 },
    legacyNamesPreserved: true,
    legacySchemaConstraintsPreserved: true,
    existingWriteSafetyHintsPreserved: true,
    exactContractMatches: { source62: 41, release93: 82 },
    changedButCompatibleContracts: { source62: 21, release93: 11 },
    fullCatalogSha256: digest,
    nativeDispatches: 0
  }));
});
