import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { fixtureScope } from './opencode-slim-router-fixture.mjs';

test('the real promoted service routes search, describe and one safe original registry call without native access', async t => {
  const runtimeRoot = await mkdtemp(join(tmpdir(), 'codex-opencode-full191-offline-'));
  const journalPath = resolve(runtimeRoot, 'journal', 'router.ndjson');
  const previousRuntimeRoot = process.env.BITWIG_MCP_RUNTIME_ROOT;
  process.env.BITWIG_MCP_RUNTIME_ROOT = runtimeRoot;

  let service;
  let binding;
  let router;
  let client;
  let bridgeCalls = 0;
  let bridgeCloses = 0;
  let serviceCloses = 0;
  try {
    const backendUrl = pathToFileURL(resolve(import.meta.dirname, '../src/opencode-full191-backend.mjs'));
    backendUrl.searchParams.set('offline-runtime', `${process.pid}-${Date.now()}`);
    const { createService, createMcp, definitions } = await import(backendUrl.href);
    const { createOpenCodeSlimBitwigBinding } = await import('../src/opencode-slim-bitwig-binding.mjs');
    const { createOpenCodeSlimToolRouter } = await import('../src/opencode-slim-tool-router.mjs');
    const { verifyOpenCodeSlimJournal } = await import('../src/opencode-slim-durable-journal.mjs');

    const bridge = {
      connected: false,
      compatible: false,
      state: null,
      async call() {
        bridgeCalls++;
        throw new Error('OFFLINE_TEST_BRIDGE_MUST_NOT_BE_CALLED');
      },
      close() { bridgeCloses++; }
    };
    service = createService(bridge);
    const expectedArguments = { query: 'metronome settings', readOnly: true, offset: 0, limit: 8 };
    binding = await createOpenCodeSlimBitwigBinding({
      service,
      scope: fixtureScope,
      observeScope: async () => ({ scopeVerified: true, executionUnknown: false, observedAt: Date.now(), scope: structuredClone(fixtureScope) }),
      admit: async request => request.name === 'bitwig_search_tools' && JSON.stringify(request.arguments) === JSON.stringify(expectedArguments),
      verifyResult: async (request, response, postScope) => request.name === 'bitwig_search_tools'
        && JSON.stringify(postScope) === JSON.stringify(fixtureScope)
        && response.structuredContent?.state === 'REGISTRY_PAGE_VERIFIED'
        && response.structuredContent?.executed === false
        && response.structuredContent?.dawConnectionVerified === false
        && bridgeCalls === 0,
      journalPath,
      closeService: async () => {
        serviceCloses++;
        service.serial.stopAccepting();
        await service.serial.drain();
        bridge.close();
      },
      maxCalls: 1
    });

    assert.equal(definitions.length, 191);
    router = createOpenCodeSlimToolRouter(binding);
    const server = router.createMcp();
    client = new Client({ name: 'real-promoted-backend-offline-workflow', version: '1' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    await client.connect(clientTransport);

    const listed = await client.listTools();
    assert.deepEqual(listed.tools.map(tool => tool.name), [
      'bitwig_catalog_groups',
      'bitwig_catalog_search',
      'bitwig_catalog_describe',
      'bitwig_catalog_call'
    ]);

    const search = await client.callTool({
      name: 'bitwig_catalog_search',
      arguments: { query: 'metronome settings', offset: 0, limit: 8 }
    });
    assert.equal(search.isError, false);
    assert.ok(search.structuredContent.matches.some(tool => tool.name === 'bitwig_get_metronome_settings'));

    const describe = await client.callTool({
      name: 'bitwig_catalog_describe',
      arguments: { names: ['bitwig_search_tools'] }
    });
    assert.equal(describe.isError, false);
    assert.equal(describe.structuredContent.tools[0].tool.name, 'bitwig_search_tools');

    const routed = await client.callTool({
      name: 'bitwig_catalog_call',
      arguments: { name: 'bitwig_search_tools', arguments: expectedArguments }
    });
    assert.equal(routed.isError, false);
    assert.equal(routed.structuredContent.state, 'REGISTRY_PAGE_VERIFIED');
    assert.equal(routed.structuredContent.executed, false);
    assert.equal(routed.structuredContent.dawConnectionVerified, false);
    assert.ok(routed.structuredContent.tools.some(tool => tool.name === 'bitwig_get_metronome_settings'));
    assert.equal(bridgeCalls, 0);

    const journal = await verifyOpenCodeSlimJournal(journalPath);
    assert.equal(journal.entries, 2);
    assert.equal(journal.chainValid, true);
    assert.match(journal.finalHash, /^[a-f0-9]{64}$/);
    t.diagnostic(JSON.stringify({
      backendDefinitions: definitions.length,
      routerTools: listed.tools.length,
      routedTool: 'bitwig_search_tools',
      resultState: routed.structuredContent.state,
      journalEntries: journal.entries,
      bridgeCalls,
      nativeRequests: bridgeCalls
    }));
  } finally {
    await client?.close().catch(() => {});
    await router?.close().catch(() => {});
    await binding?.close().catch(() => {});
    if (previousRuntimeRoot === undefined) delete process.env.BITWIG_MCP_RUNTIME_ROOT;
    else process.env.BITWIG_MCP_RUNTIME_ROOT = previousRuntimeRoot;
    if (runtimeRoot.startsWith(resolve(tmpdir()) + (process.platform === 'win32' ? '\\' : '/'))
      && runtimeRoot.includes('codex-opencode-full191-offline-')) {
      await rm(runtimeRoot, { recursive: true, force: true });
    }
  }
  assert.equal(serviceCloses, 1);
  assert.equal(bridgeCloses, 1);
  assert.equal(bridgeCalls, 0);
});
