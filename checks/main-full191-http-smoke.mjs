import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFile } from 'node:fs/promises';
import net from 'node:net';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { definitions as integratedDefinitions, startServer as startIntegratedServer } from '../src/server.mjs';
import { explicitObjectUnion } from '../src/main-source/explicit-object-union.mjs';
import { startServer as startPinnedServer } from '../release-candidates/remote-pages-20261011-c3b9962933e7/src/server.mjs';
import { startIsolatedServer } from '../test/fixtures/isolated-server.mjs';

class IsolatedBridge extends EventEmitter {
  connected = false;
  compatible = false;
  state = null;
  lifecycleStatus = 'ISOLATED_HTTP_SMOKE_NO_BITWIG';
  callCount = 0;
  connect() {}
  close() {}
  async call() {
    this.callCount++;
    throw new Error('Bridge calls are forbidden in this test');
  }
}

async function freeLoopbackPort() {
  const probe = net.createServer();
  await new Promise((resolve, reject) => {
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', resolve);
  });
  const port = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
  }
  return value;
}

async function inspectLocalImportClosure(entry) {
  const candidateRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const visited = new Set();
  const missing = [];
  const outside = [];
  const staticImport = /(?:^|\n)\s*(?:import|export)\s+(?:[^'";]*?\s+from\s+)?['"]([^'"]+)['"]/g;
  const dynamicImport = /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
  const inside = (file) => {
    const rel = relative(candidateRoot, file);
    return rel !== '' && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
  };
  async function visit(file) {
    file = resolve(file);
    if (!inside(file)) {
      outside.push(file);
      return;
    }
    if (visited.has(file)) return;
    visited.add(file);
    let source;
    try {
      source = await readFile(file, 'utf8');
    } catch (error) {
      missing.push({ file: relative(candidateRoot, file), code: error.code ?? 'READ_FAILED' });
      return;
    }
    const specifiers = new Set([
      ...[...source.matchAll(staticImport)].map((match) => match[1]),
      ...[...source.matchAll(dynamicImport)].map((match) => match[1])
    ]);
    for (const specifier of specifiers) {
      if (specifier.startsWith('file:')) {
        outside.push({ from: relative(candidateRoot, file), specifier });
        continue;
      }
      if (!specifier.startsWith('.')) continue;
      const target = resolve(dirname(file), specifier);
      if (!inside(target)) {
        outside.push({ from: relative(candidateRoot, file), specifier });
        continue;
      }
      try {
        await readFile(target);
      } catch (error) {
        missing.push({ from: relative(candidateRoot, file), specifier, code: error.code ?? 'READ_FAILED' });
        continue;
      }
      await visit(target);
    }
  }
  await visit(entry);
  return { modules: visited.size, missing, outside };
}

function assertCompatibleSchema(before, after, path, additions) {
  if (Array.isArray(before)) {
    assert.ok(Array.isArray(after), `${path} stopped being an array`);
    assert.equal(after.length, before.length, `${path} changed array alternatives or values`);
    before.forEach((value, index) => assertCompatibleSchema(value, after[index], `${path}[${index}]`, additions));
    return;
  }
  if (before && typeof before === 'object') {
    assert.ok(after && typeof after === 'object' && !Array.isArray(after), `${path} stopped being an object`);
    let allowedProjectionKeys = new Set();
    const variants = before.oneOf ?? before.anyOf;
    if (before.type === undefined && after.type === 'object' && Array.isArray(variants) && variants.length >= 2 && variants.every((variant) => variant?.type === 'object')) {
      const input = {
        ...(before.oneOf ? { oneOf: after.oneOf } : { anyOf: after.anyOf }),
        ...(before.description === undefined ? {} : { description: before.description })
      };
      const projection = explicitObjectUnion(input);
      assert.equal(after.type, projection.type, `${path} changed the object-union type projection`);
      assert.deepEqual(canonical(after.properties), canonical(projection.properties), `${path} changed the object-union property projection`);
      assert.deepEqual(after.required ?? [], projection.required ?? [], `${path} changed the object-union required projection`);
      assert.equal(after.description, projection.description, `${path} changed the object-union description projection`);
      allowedProjectionKeys = new Set(['type', 'properties', 'required', 'description'].filter((key) => !Object.hasOwn(before, key)));
    }
    for (const [key, value] of Object.entries(before)) {
      assert.ok(Object.hasOwn(after, key), `${path} lost schema key ${key}`);
      if (key === 'properties') {
        assert.ok(after.properties && typeof after.properties === 'object', `${path}.properties stopped being an object`);
        for (const [property, schema] of Object.entries(value)) {
          assert.ok(Object.hasOwn(after.properties, property), `${path} lost input property ${property}`);
          assertCompatibleSchema(schema, after.properties[property], `${path}.${property}`, additions);
        }
        for (const property of Object.keys(after.properties)) {
          if (!Object.hasOwn(value, property)) additions.push(`${path}.${property}`);
        }
      } else if (key === 'required') {
        assert.deepEqual([...after[key]].sort(), [...value].sort(), `${path}.required changed`);
      } else {
        assertCompatibleSchema(value, after[key], `${path}.${key}`, additions);
      }
    }
    for (const key of Object.keys(after)) {
      assert.ok(Object.hasOwn(before, key) || allowedProjectionKeys.has(key), `${path} added non-property schema key ${key}`);
    }
    return;
  }
  assert.deepEqual(after, before, `${path} changed`);
}

async function connectToServer(startServer, name, { isolated = false } = {}) {
  const port = await freeLoopbackPort();
  const bridge = new IsolatedBridge();
  const runtime = isolated
    ? await startIsolatedServer(startServer, { port, bridge })
    : await startServer({ port, bridge });
  const endpoint = `http://127.0.0.1:${port}`;
  const client = new Client({ name, version: '1.0.0' });
  const transport = new StreamableHTTPClientTransport(new URL(`${endpoint}/mcp`));
  try {
    const health = await fetch(`${endpoint}/health`).then((response) => response.json());
    const version = await fetch(`${endpoint}/version`).then((response) => response.json());
    await client.connect(transport);
    const tools = await client.listTools();
    const resources = await client.listResources();
    return { port, bridge, runtime, client, health, version, tools: tools.tools, resources: resources.resources };
  } catch (error) {
    await client.close().catch(() => {});
    await runtime.close().catch(() => {});
    throw error;
  }
}

let pinned;
let integrated;
try {
  pinned = await connectToServer(startPinnedServer, 'main-full191-baseline-http-smoke');
  const importClosure = await inspectLocalImportClosure(resolve(dirname(fileURLToPath(import.meta.url)), '../src/server.mjs'));
  assert.deepEqual(importClosure.missing, [], 'integrated source has unresolved local imports');
  assert.deepEqual(importClosure.outside, [], 'integrated source imports files outside its candidate directory');
  integrated = await connectToServer(startIntegratedServer, 'main-full191-integrated-http-smoke', { isolated: true });

  assert.equal(pinned.health.ok, true);
  assert.equal(pinned.health.bitwigConnected, false);
  assert.equal(pinned.version.buildId, 'c3b9962933e7fff63f10c30940ac801fed63eb6216769362b6e0eec67ec187d3');
  assert.equal(pinned.tools.length, 93);
  assert.equal(new Set(pinned.tools.map((tool) => tool.name)).size, 93);

  assert.equal(integrated.health.ok, true);
  assert.equal(integrated.health.bitwigConnected, false);
  const expectedIntegratedBuild = JSON.parse(await readFile(resolve(dirname(fileURLToPath(import.meta.url)), '../build-info.json'), 'utf8'));
  assert.equal(integrated.version.buildId, expectedIntegratedBuild.buildId);
  assert.equal(integrated.tools.length, integratedDefinitions.length);
  assert.equal(new Set(integrated.tools.map((tool) => tool.name)).size, integratedDefinitions.length);
  assert.ok(integrated.tools.some((tool) => tool.name === 'bitwig_set_absolute_midi_note'));

  // Exercise one pure local metadata handler through the integrated MCP HTTP route.
  // The pinned historical server has no test-only audit injection, so keep it to read-only discovery.
  const integratedCapabilities = await integrated.client.callTool({
    name: 'bitwig_get_capabilities',
    arguments: { area: 'Parameter', limit: 5 }
  });
  assert.notEqual(integratedCapabilities.isError, true, 'integrated capability handler returned an MCP error');
  assert.equal(integratedCapabilities.structuredContent.bitwigConnected, false, 'integrated capability handler contacted a DAW');
  assert.ok(integratedCapabilities.structuredContent.methodCount > 5, 'integrated capability handler returned an incomplete registry slice');

  const pinnedByName = new Map(pinned.tools.map((tool) => [tool.name, tool]));
  const integratedByName = new Map(integrated.tools.map((tool) => [tool.name, tool]));
  const missing = [...pinnedByName.keys()].filter((name) => !integratedByName.has(name));
  assert.deepEqual(missing, [], 'all pinned tool names must remain in the integrated registry');

  const additionalProperties = [];
  let descriptionDifferences = 0;
  for (const [name, before] of pinnedByName) {
    const after = integratedByName.get(name);
    const beforeSchema = before.inputSchema ?? {};
    const afterSchema = after.inputSchema ?? {};
    assertCompatibleSchema(beforeSchema, afterSchema, name, additionalProperties);
    // get_notes can navigate the grid. Its historical readOnly=true hint was
    // unsafe; require precisely that reviewed correction and preserve every
    // other pinned annotation without a blanket compatibility exception.
    const expectedAnnotations = name === 'bitwig_get_notes'
      ? { ...before.annotations, readOnlyHint: false }
      : before.annotations ?? {};
    if (name === 'bitwig_get_notes') assert.equal(before.annotations?.readOnlyHint, true, 'pinned get_notes baseline changed');
    assert.deepEqual(canonical(after.annotations ?? {}), canonical(expectedAnnotations), `${name} changed MCP annotations`);
    if ((after.description ?? '') !== (before.description ?? '')) descriptionDifferences++;
  }

  const pinnedResourceUris = pinned.resources.map((resource) => resource.uri).sort();
  const integratedResourceUris = integrated.resources.map((resource) => resource.uri).sort();
  assert.deepEqual(integratedResourceUris, pinnedResourceUris, 'MCP resource URIs must not be duplicated or removed');
  assert.equal(pinned.bridge.callCount, 0);
  assert.equal(integrated.bridge.callCount, 0);

  process.stdout.write(`${JSON.stringify({
    status: 'MAIN_FULL191_PLUS_ABSOLUTE_MIDI_HTTP_INTEGRATION_PASS',
    pinned: { buildId: pinned.version.buildId, tools: pinned.tools.length, resources: pinnedResourceUris.length },
    integrated: { buildId: integrated.version.buildId, tools: integrated.tools.length, resources: integratedResourceUris.length },
    integratedToolDefinitions: integratedDefinitions.length,
    additiveAbsoluteMidiToolPresent: integratedByName.has('bitwig_set_absolute_midi_note'),
    pinnedNamesPreserved: pinnedByName.size,
    missingPinnedNames: missing.length,
    localImportClosureModules: importClosure.modules,
    addedOptionalInputProperties: [...new Set(additionalProperties)],
    descriptionDifferences,
    offlineToolCalls: { pinned: 'none (read-only discovery only)', integrated: 'bitwig_get_capabilities', bridgeCalls: 0 },
    bitwigConnected: integrated.health.bitwigConnected,
    bridgeCalls: pinned.bridge.callCount + integrated.bridge.callCount,
    nativeBitwigAcceptance: false
  }, null, 2)}\n`);
} finally {
  if (integrated) {
    await integrated.client.close().catch(() => {});
    await integrated.runtime.close();
  }
  if (pinned) {
    await pinned.client.close().catch(() => {});
    await pinned.runtime.close();
  }
}

