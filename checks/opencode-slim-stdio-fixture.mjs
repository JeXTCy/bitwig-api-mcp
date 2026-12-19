import assert from 'node:assert/strict';
import { createMockBackend, fixtureScope, readCandidateCatalog } from './opencode-slim-router-fixture.mjs';

const TARGET_READ = 'bitwig_get_metronome_settings';

export async function createOpenCodeSlimRouterBinding() {
  const catalog = await readCandidateCatalog();
  assert.equal(catalog.length, 191);
  const calls = [];
  const result = {
    success: true,
    verified: true,
    executed: false,
    executionUnknown: false,
    requestId: 'stdio-offline-mock-result-1',
    mockBackend: true,
    state: 'OFFLINE_MOCK_ONLY',
    data: { metronomeEnabled: false, tickPlayback: false }
  };
  return {
    catalog,
    scope: fixtureScope,
    observeScope: async () => ({ scopeVerified: true, executionUnknown: false, observedAt: Date.now(), scope: structuredClone(fixtureScope) }),
    admit: async request => request.name === TARGET_READ && Object.keys(request.arguments ?? {}).length === 0,
    verifyResult: async (request, response, scope) => request.name === TARGET_READ && scope.project === fixtureScope.project &&
      response.structuredContent?.mockBackend === true && response.structuredContent?.executed === false,
    record: async () => true,
    backendFactory: () => createMockBackend({ catalog, calls, result })
  };
}
