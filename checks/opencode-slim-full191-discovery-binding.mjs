// OpenCode CLI integration fixture. It uses the genuine promoted 191-handler
// backend for MCP registration and catalog discovery, but deliberately never
// connects the Bridge or admits a routed Bitwig operation.
import assert from 'node:assert/strict';
import { isAbsolute, resolve } from 'node:path';

const scope = Object.freeze({
  project: 'OFFLINE-CATALOG-DISCOVERY-ONLY',
  buildId: 'a'.repeat(64),
  extensionInstanceId: '10000000-0000-4000-8000-000000000001',
  projectRootId: 'offline-catalog-root',
  rootRevision: 1,
  nameRevision: 1,
  connectionGeneration: 1,
  scopeGeneration: 0
});

export async function createOpenCodeSlimRouterBinding() {
  const runtimeRoot = process.env.OPENCODE_SLIM_CATALOG_RUNTIME_ROOT;
  assert.ok(typeof runtimeRoot === 'string' && isAbsolute(runtimeRoot), 'CATALOG_FIXTURE_RUNTIME_ROOT_REQUIRED');
  process.env.BITWIG_MCP_RUNTIME_ROOT = resolve(runtimeRoot);

  const [backend, bindingModule] = await Promise.all([
    import('../src/opencode-full191-backend.mjs'),
    import('../src/opencode-slim-bitwig-binding.mjs')
  ]);
  assert.equal(backend.definitions.length, 191, 'CATALOG_FIXTURE_FULL191_REQUIRED');

  const bridge = new backend.Bridge(0);
  const service = backend.createService(bridge);
  assert.equal(bridge.socket, null, 'CATALOG_FIXTURE_MUST_NOT_CONNECT_BRIDGE');
  return bindingModule.createOpenCodeSlimBitwigBinding({
    service,
    scope,
    observeScope: async () => ({ scopeVerified: true, executionUnknown: false, observedAt: Date.now(), scope }),
    admit: async () => false,
    verifyResult: async () => false,
    record: async () => { throw new Error('CATALOG_FIXTURE_ROUTED_BACKEND_CALL_FORBIDDEN'); },
    closeService: async () => {
      service.serial.stopAccepting();
      await service.serial.drain();
      bridge.close();
    },
    maxCalls: 1
  });
}
