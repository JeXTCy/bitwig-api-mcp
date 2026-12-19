import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createOpenCodeSlimToolRouter } from '../src/opencode-slim-tool-router.mjs';
import {
  createOpenCodeSlimBitwigBinding,
  createOpenCodeSlimBitwigMusicWorkflowBinding,
  getFull191BackendDefinitionStatus,
  readFull191BackendCatalog
} from '../src/opencode-slim-bitwig-binding.mjs';
import { fixtureScope } from './opencode-slim-router-fixture.mjs';

test('the promoted 191-handler backend registers an exact full MCP catalog without connecting Bitwig', async () => {
  const bridge = { connectCalls: 0, closeCalls: 0 };
  const serviceCalls = [];
  const service = {
    bridge,
    async call(command) { serviceCalls.push(structuredClone(command)); throw new Error('NO_NATIVE_CALL_ALLOWED_IN_DISCOVERY_TEST'); },
    serial: { run: operation => operation() }
  };
  const status = getFull191BackendDefinitionStatus();
  assert.deepEqual(status, {
    source: 'src/opencode-full191-backend.mjs',
    promotedFrom: 'drafts/launcher-four-note-post-runtime-20261021/candidate-node.mjs',
    definitions: 191,
    uniqueNames: 191,
    callableHandlers: 191
  });

  const promotedSource = await readFile(new URL('../src/opencode-full191-backend.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(promotedSource, /file:\/\/\/C:\/Users\/JeXTCy-Razer\/source\/bitwig-api-mcp\//);
  assert.doesNotMatch(promotedSource, /launcher-four-note-runtime-20261021/);
  assert.doesNotMatch(promotedSource, /import\.meta\.url === pathToFileURL/);

  const catalog = await readFull191BackendCatalog({ service });
  assert.equal(catalog.length, 191);
  assert.deepEqual(serviceCalls, []);
  assert.equal(bridge.connectCalls, 0);

  const lifecycleEvents = [];
  const binding = await createOpenCodeSlimBitwigBinding({
    service,
    scope: fixtureScope,
    observeScope: async () => ({ scopeVerified: true, executionUnknown: false, observedAt: Date.now(), scope: structuredClone(fixtureScope) }),
    admit: async () => { lifecycleEvents.push('admit'); return true; },
    verifyResult: async () => { lifecycleEvents.push('verify'); return true; },
    record: async () => { lifecycleEvents.push('record'); return true; },
    closeService: async () => { bridge.closeCalls++; }
  });
  const router = createOpenCodeSlimToolRouter(binding);
  try {
    const initialized = await router.initialize();
    assert.equal(initialized.catalogTools, 191);
    assert.equal(initialized.forwarded, 0);
    assert.equal(initialized.verified, 0);
    assert.equal(initialized.failure, null);
    assert.deepEqual(lifecycleEvents, []);
    assert.deepEqual(serviceCalls, []);
    assert.equal(bridge.connectCalls, 0);
  } finally {
    await router.close();
    await binding.close();
    await binding.close();
  }
  assert.equal(bridge.closeCalls, 1);
});

test('music binding keeps the 191 catalog but requires per-request approval before any write dispatch', async () => {
  let bridgeCalls = 0;
  let approvalCalls = 0;
  let closeCalls = 0;
  const service = {
    bridge: { connected: false, compatible: false, state: null, close() { closeCalls++; } },
    async call() { bridgeCalls++; throw new Error('OFFLINE_WRITE_MUST_NOT_REACH_BACKEND'); },
    async read() { bridgeCalls++; throw new Error('OFFLINE_SCOPE_READ_MUST_NOT_RUN'); },
    serial: { run: operation => operation(), stopAccepting() {}, async drain() {} }
  };
  const binding = await createOpenCodeSlimBitwigMusicWorkflowBinding({
    service,
    scope: fixtureScope,
    observeScope: async () => ({ scopeVerified: true, executionUnknown: false, observedAt: Date.now(), scope: structuredClone(fixtureScope) }),
    admit: async request => { approvalCalls++; return request.name === 'bitwig_create_track' && false; },
    record: async () => true,
    closeService: async () => { service.bridge.close(); }
  });
  const router = createOpenCodeSlimToolRouter(binding);
  const server = router.createMcp();
  const client = new Client({ name: 'music-binding-offline-approval-gate', version: '1' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  try {
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    assert.equal((await router.initialize()).catalogTools, 191);
    assert.deepEqual((await client.listTools()).tools.map(tool => tool.name), [
      'bitwig_catalog_groups', 'bitwig_catalog_search', 'bitwig_catalog_describe', 'bitwig_catalog_call'
    ]);
    await assert.rejects(client.callTool({ name: 'bitwig_catalog_call', arguments: {
      name: 'bitwig_create_track', arguments: { type: 'instrument', position: -1, confirm: true, dryRun: false }
    } }), /ROUTED_CALL_NOT_ADMITTED/);
    assert.equal(router.status().forwarded, 0);
    assert.equal(router.status().failure, 'ROUTED_CALL_NOT_ADMITTED');
    assert.equal(approvalCalls, 1);
    assert.equal(bridgeCalls, 0);
  } finally {
    await client.close().catch(() => {});
    await router.close().catch(() => {});
    await binding.close().catch(() => {});
  }
  assert.equal(closeCalls, 1);
});

test('music binding propagates a revoked live authorization to the router before backend admission', async () => {
  let bridgeCalls = 0;
  let approvalCalls = 0;
  const service = {
    bridge: { connected: false, compatible: false, state: null, close() {} },
    async call() { bridgeCalls++; throw new Error('EXPIRED_SESSION_MUST_NOT_REACH_BACKEND'); },
    async read() { bridgeCalls++; throw new Error('EXPIRED_SESSION_MUST_NOT_READ_BACKEND'); },
    serial: { run: operation => operation(), stopAccepting() {}, async drain() {} }
  };
  const binding = await createOpenCodeSlimBitwigMusicWorkflowBinding({
    service,
    scope: fixtureScope,
    observeScope: async () => ({ scopeVerified: true, executionUnknown: false, observedAt: Date.now(), scope: structuredClone(fixtureScope) }),
    admit: async () => { approvalCalls++; return true; },
    authorizationActive: () => false,
    record: async () => true,
    closeService: async () => {}
  });
  const router = createOpenCodeSlimToolRouter(binding);
  const client = new Client({ name: 'expired-live-authorization-router', version: '1' });
  const server = router.createMcp();
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  try {
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    const failure = await client.callTool({
      name: 'bitwig_catalog_call',
      arguments: { name: 'bitwig_get_capabilities', arguments: {} }
    }).catch(error => error);
    assert.match(failure.message, /ROUTER_LIVE_SESSION_EXPIRED/);
    assert.equal(approvalCalls, 0);
    assert.equal(bridgeCalls, 0);
    assert.equal(router.status().forwarded, 0);
  } finally {
    await client.close().catch(() => {});
    await router.close().catch(() => {});
    await binding.close().catch(() => {});
  }
});

test('music binding exposes only a safe verifier gate code when scope proof fails', async () => {
  const bridge = {
    connected: true,
    compatible: true,
    state: {
      projectName: 'DIFFERENT_PROJECT',
      buildId: fixtureScope.buildId,
      extensionInstanceId: fixtureScope.extensionInstanceId
    },
    connectionGeneration: fixtureScope.connectionGeneration,
    scopeGeneration: fixtureScope.scopeGeneration,
    closeCalls: 0,
    close() { this.closeCalls++; }
  };
  const service = {
    bridge,
    async call() { throw new Error('NO_BACKEND_CALL_EXPECTED'); },
    async read() { throw new Error('NO_SCOPE_READ_EXPECTED'); },
    serial: { run: operation => operation(), stopAccepting() {}, async drain() {} }
  };
  const binding = await createOpenCodeSlimBitwigMusicWorkflowBinding({
    service,
    scope: fixtureScope,
    observeScope: async () => ({ scopeVerified: true, executionUnknown: false, observedAt: Date.now(), scope: structuredClone(fixtureScope) }),
    admit: async () => true,
    record: async () => true,
    closeService: async () => bridge.close()
  });
  try {
    await assert.rejects(binding.verifyResult(
      { name: 'bitwig_transport', arguments: { action: 'get' } },
      { isError: false, structuredContent: { success: true, verified: true, executed: false } },
      fixtureScope
    ), error => error.message === 'MUSIC_WORKFLOW_SCOPE_NOT_CURRENT');
  } finally {
    await binding.close();
  }
  assert.equal(bridge.closeCalls, 1);
});

