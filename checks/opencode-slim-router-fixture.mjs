import assert from 'node:assert/strict';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { createMcp } from '../drafts/launcher-four-note-post-runtime-20261021/candidate-node.mjs';

export const fixtureScope = Object.freeze({
  project: 'MCP TEST Slim Router Offline',
  buildId: 'a'.repeat(64),
  extensionInstanceId: '10000000-0000-4000-8000-000000000001',
  projectRootId: 'offline-root',
  rootRevision: 1,
  nameRevision: 1,
  connectionGeneration: 1,
  scopeGeneration: 0
});

export async function readCandidateCatalog() {
  // createMcp only registers handlers here; this fixture supplies no Bridge,
  // and performs only SDK tools/list over an in-memory transport.
  const source = createMcp({});
  const client = new Client({ name: 'offline-canonical-catalog-reader', version: '1' });
  const [clientTransport, sourceTransport] = InMemoryTransport.createLinkedPair();
  await source.connect(sourceTransport);
  await client.connect(clientTransport);
  try {
    const listed = await client.listTools();
    assert.equal(listed.nextCursor, undefined);
    return structuredClone(listed.tools);
  } finally {
    await client.close();
    await source.close();
  }
}

export function createMockBackend({ catalog, calls, result = { success: true, verified: true, executed: true, requestId: 'offline-result-1', tracks: [] }, isError = false, mutateCatalog } = {}) {
  const tools = mutateCatalog ? mutateCatalog(structuredClone(catalog)) : structuredClone(catalog);
  const backend = new Server({ name: 'offline-scoped-mock-backend', version: '1' }, { capabilities: { tools: {} } });
  backend.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }));
  backend.setRequestHandler(CallToolRequestSchema, async request => {
    calls.push(structuredClone(request.params));
    const value = structuredClone(typeof result === 'function' ? result(request.params) : result);
    return { content: [{ type: 'text', text: JSON.stringify(value) }], structuredContent: value, isError };
  });
  return backend;
}

export async function connectRouter(router) {
  const server = router.createMcp();
  const client = new Client({ name: 'ordinary-opencode-compatible-sdk-client', version: '1' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  return {
    server,
    client,
    async close() {
      await client.close();
      await router.close();
    }
  };
}

export function routerCallbacks({ calls = [], allowed = () => true, verify = () => true, scope = fixtureScope } = {}) {
  const events = [];
  const madeBackends = [];
  return {
    events,
    madeBackends,
    options(catalog, extra = {}) {
      return {
        catalog,
        scope,
        observeScope: async () => ({ scopeVerified: true, executionUnknown: false, observedAt: Date.now(), scope: structuredClone(scope) }),
        admit: async request => { events.push({ callback: 'admit', name: request.name }); return allowed(request); },
        verifyResult: async request => { events.push({ callback: 'verify', name: request.name }); return verify(request); },
        record: async event => { events.push({ callback: 'record', type: event.type, tool: event.tool, ...(event.failureClass === undefined ? {} : { failureClass: event.failureClass }), ...(event.failureCode === undefined ? {} : { failureCode: event.failureCode }), ...(event.receipt === undefined ? {} : { receipt: structuredClone(event.receipt) }) }); return true; },
        backendFactory: () => {
          extra.onBackendCreate?.();
          const backend = createMockBackend({ catalog, calls, result: extra.result, isError: extra.isError, mutateCatalog: extra.mutateCatalog });
          madeBackends.push(backend);
          return backend;
        },
        ...extra.options
      };
    }
  };
}
