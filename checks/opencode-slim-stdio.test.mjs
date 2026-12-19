import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { createOpenCodeSlimStdioRouterConfig, SLIM_ROUTER_AGENT_ID, SLIM_ROUTER_MCP_ID } from '../src/opencode-slim-client-config.mjs';
import { OPENCODE_ROUTER_TOOLS, createOpenCodeSlimToolRouter } from '../src/opencode-slim-tool-router.mjs';
import { connectRouter, fixtureScope, readCandidateCatalog, routerCallbacks } from './opencode-slim-router-fixture.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const RUNNER = resolve(ROOT, 'scripts/run-opencode-slim-router-stdio.mjs');
const FIXTURE = resolve(ROOT, 'checks/opencode-slim-stdio-fixture.mjs');

test('local OpenCode config uses the selected model provider and the standard local MCP command', () => {
  const config = createOpenCodeSlimStdioRouterConfig({
    command: [process.execPath, RUNNER, '--binding', FIXTURE],
    cwd: ROOT,
    model: 'minimax/minimax-m3.1-flash:free',
    contextLimit: 16384,
    outputLimit: 512,
    providerId: 'openrouter',
    providerBaseURL: undefined,
    modelOptions: { provider: { allow_fallbacks: false } }
  });
  assert.equal(config.model, 'openrouter/minimax/minimax-m3.1-flash:free');
  assert.deepEqual(config.enabled_providers, ['openrouter']);
  assert.deepEqual(config.mcp[SLIM_ROUTER_MCP_ID], {
    type: 'local',
    command: [process.execPath, RUNNER, '--binding', FIXTURE],
    cwd: ROOT,
    enabled: true,
    timeout: 60000
  });
  assert.equal(config.permission['*'], 'deny');
  for (const tool of OPENCODE_ROUTER_TOOLS) assert.equal(config.permission[`${SLIM_ROUTER_MCP_ID}_${tool.name}`], 'allow');
  assert.throws(() => createOpenCodeSlimStdioRouterConfig({ command: ['node', RUNNER, '--binding', FIXTURE], cwd: ROOT, model: 'm', contextLimit: 16384, providerId: 'openrouter' }), /LOCAL_ROUTER_EXECUTABLE_MUST_BE_ABSOLUTE/);
});

test('production OpenCode config passes only the fresh session manifest path to its local router process', () => {
  const sessionManifestPath = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021/sessions/19e86c37-fdc6-43b6-8f64-23c1ccde6e32/session.json');
  const config = createOpenCodeSlimStdioRouterConfig({
    command: [process.execPath, RUNNER, '--binding', resolve(ROOT, 'src/opencode-slim-live-binding.mjs')],
    cwd: ROOT,
    sessionManifestPath,
    model: 'minimax-m3.1-flash-free',
    contextLimit: 16384,
    providerId: 'opencode'
  });
  assert.deepEqual(config.mcp[SLIM_ROUTER_MCP_ID].environment, { OPENCODE_SLIM_SESSION_MANIFEST: sessionManifestPath });
  assert.equal(config.model, 'opencode/minimax-m3.1-flash-free');
  assert.throws(() => createOpenCodeSlimStdioRouterConfig({
    command: [process.execPath, RUNNER, '--binding', FIXTURE],
    cwd: ROOT,
    sessionManifestPath: 'session.json',
    model: 'm',
    contextLimit: 16384,
    providerId: 'opencode'
  }), /LIVE_SESSION_MANIFEST_PATH_MUST_BE_ABSOLUTE/);
});

test('production OpenCode config rejects a missing session manifest before it can create a dead MCP entry', () => {
  assert.throws(() => createOpenCodeSlimStdioRouterConfig({
    command: [process.execPath, RUNNER, '--binding', resolve(ROOT, 'src/opencode-slim-live-binding.mjs')],
    cwd: ROOT,
    model: 'minimax-m3.1-flash-free',
    contextLimit: 16384,
    providerId: 'opencode'
  }), /LIVE_SESSION_MANIFEST_REQUIRED_FOR_PRODUCTION_BINDING/);
});

test('OpenCode v2 local config targets the full production binding with direct slim tools', () => {
  const sessionManifestPath = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021/sessions/fresh-test-session/session.json');
  const config = createOpenCodeSlimStdioRouterConfig({
    command: [process.execPath, RUNNER, '--binding', resolve(ROOT, 'src/opencode-slim-live-binding.mjs')],
    cwd: ROOT,
    sessionManifestPath,
    configVersion: 'v2',
    model: 'minimax-m3.1-flash-free',
    contextLimit: 16384,
    providerId: 'opencode'
  });
  assert.equal(config.model, 'opencode/minimax-m3.1-flash-free');
  assert.equal(config.default_agent, SLIM_ROUTER_AGENT_ID);
  assert.deepEqual(config.mcp.servers[SLIM_ROUTER_MCP_ID], {
    type: 'local',
    command: [process.execPath, RUNNER, '--binding', resolve(ROOT, 'src/opencode-slim-live-binding.mjs')],
    cwd: ROOT,
    codemode: false,
    timeout: 60000,
    environment: { OPENCODE_SLIM_SESSION_MANIFEST: sessionManifestPath }
  });
  assert.equal(config.mcp[SLIM_ROUTER_MCP_ID], undefined);
  assert.equal(config.mcp.servers[SLIM_ROUTER_MCP_ID].enabled, undefined);
  assert.deepEqual(config.permissions.filter(rule => rule.effect === 'allow').map(rule => rule.action),
    OPENCODE_ROUTER_TOOLS.map(tool => `bitwig-slim_${tool.name}`));
});

test('stdio process fails closed without the required runtime callbacks', async () => {
  const catalog = await readCandidateCatalog();
  assert.equal(catalog.length, 191);
  assert.throws(() => createOpenCodeSlimToolRouter({ catalog, scope: fixtureScope }), /ROUTER_CALLBACK_REQUIRED/);
});

test('current released MCP catalog mismatch is held before any Bitwig tool is forwarded', async () => {
  const catalog = await readCandidateCatalog();
  const releaseManifest = JSON.parse(await readFile(resolve(ROOT, 'docs/CURRENT_RELEASE.json'), 'utf8'));
  const release = await import(pathToFileURL(releaseManifest.serverEntrypoint).href);
  assert.ok(release.definitions.length < catalog.length, 'CURRENT_RELEASE_ALREADY_HAS_THE_FULL_ROUTER_CATALOG');
  const calls = [];
  const audit = routerCallbacks({ calls });
  const options = audit.options(catalog, { options: { backendFactory: () => release.createMcp({}) } });
  const router = createOpenCodeSlimToolRouter(options);
  const link = await connectRouter(router);
  try {
    const response = await link.client.callTool({ name: 'bitwig_catalog_call', arguments: { name: 'bitwig_get_metronome_settings', arguments: {} } }).catch(error => ({ error }));
    assert.ok(response.error || response.isError === true);
    assert.equal(router.status().failure, 'ROUTER_BACKEND_CATALOG_MISMATCH');
    assert.equal(router.status().forwarded, 0);
    assert.deepEqual(calls, []);
  } finally {
    await link.close();
  }
});

test('OpenCode-compatible stdio process exposes four router tools and forwards one approved mock read', async () => {
  const client = new Client({ name: 'stdio-router-integration-test', version: '1' });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [RUNNER, '--binding', FIXTURE],
    cwd: ROOT,
    stderr: 'pipe'
  });
  const stderr = [];
  transport.stderr.on('data', chunk => stderr.push(chunk.toString('utf8')));
  try {
    await client.connect(transport);
    const listed = await client.listTools();
    assert.deepEqual(listed.tools.map(tool => tool.name), OPENCODE_ROUTER_TOOLS.map(tool => tool.name));
    const groups = await client.callTool({ name: 'bitwig_catalog_groups', arguments: {} });
    assert.equal(groups.structuredContent.catalogToolCount, 191);
    const search = await client.callTool({ name: 'bitwig_catalog_search', arguments: { query: 'metronome settings', limit: 8 } });
    assert.ok(search.structuredContent.matches.some(match => match.name === 'bitwig_get_metronome_settings'));
    const described = await client.callTool({ name: 'bitwig_catalog_describe', arguments: { names: ['bitwig_get_metronome_settings'] } });
    assert.equal(described.structuredContent.tools[0].tool.name, 'bitwig_get_metronome_settings');
    assert.equal(described.structuredContent.tools[0].tool.annotations.readOnlyHint, true);
    const result = await client.callTool({ name: 'bitwig_catalog_call', arguments: { name: 'bitwig_get_metronome_settings', arguments: {} } });
    assert.equal(result.isError, false);
    assert.equal(result.structuredContent.state, 'OFFLINE_MOCK_ONLY');
    assert.equal(result.structuredContent.mockBackend, true);
    assert.equal(result.structuredContent.executed, false);
    assert.equal(result.structuredContent.executionUnknown, false);
  } finally {
    await client.close();
  }
  assert.equal(stderr.join('').includes('OPENCODE_SLIM_ROUTER_START_FAILED'), false);
});
