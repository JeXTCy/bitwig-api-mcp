import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const byName = new Map(definitions.map(definition => [definition.name, definition]));
const scope = {
  project: 'Offline Performance Mix Test',
  projectRootId: '00000000-0000-4000-8000-000000000050',
  extensionInstanceId: '00000000-0000-4000-8000-000000000051',
  buildId: 'e'.repeat(64),
};
const context = 'synthetic-performance-mix-context';
const initial = { crossfadeNormalized: 0.5, fillActive: false };
const changes = { crossfadeNormalized: 0.73 };

function snapshot(values) {
  return {
    profile: 'project',
    values: structuredClone(values),
  };
}

test('registered performance mix setter updates one synthetic value and the separate SDK getter reads it back', async () => {
  const setter = byName.get('bitwig_configure_performance_mix');
  const getter = byName.get('bitwig_get_performance_mix');
  assert.ok(setter, 'the Full192 registry contains bitwig_configure_performance_mix');
  assert.ok(getter, 'the Full192 registry contains bitwig_get_performance_mix');

  const setInput = {
    expectedScope: scope,
    context,
    confirm: true,
    acknowledgePerformanceMixChange: true,
    dryRun: false,
    expectedCurrent: initial,
    changes,
  };
  const setArgs = z.object(setter.schema).strict().parse(setInput);
  const getArgs = z.object(getter.schema).strict().parse({});
  let current = structuredClone(initial);
  let syntheticMutationCount = 0;
  const calls = [];

  const service = {
    async call(command) {
      calls.push(structuredClone(command));

      if (command.op !== 'performanceMix' || command.profile !== 'project') {
        throw new Error(`unexpected synthetic service operation: ${command.op}/${command.action}`);
      }

      if (command.action === 'set') {
        assert.deepEqual(command.expectedScope, scope);
        assert.equal(command.context, context);
        assert.deepEqual(command.expectedCurrent, current);
        assert.deepEqual(command.changes, changes);
        assert.equal(command.confirm, true);
        assert.equal(command.acknowledgePerformanceMixChange, true);
        assert.equal(command.dryRun, false);

        const before = structuredClone(current);
        current = { ...current, ...command.changes };
        syntheticMutationCount += 1;
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_ONLY',
          profile: 'project',
          before: snapshot(before),
          actual: snapshot(current),
          audioVerified: false,
          persistenceVerified: false,
          nativeBitwigVerified: false,
        };
      }

      if (command.action === 'state') {
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_ONLY',
          profile: 'project',
          before: snapshot(current),
          actual: snapshot(current),
          audioVerified: false,
          persistenceVerified: false,
          nativeBitwigVerified: false,
        };
      }

      throw new Error(`unexpected synthetic performance mix action: ${command.action}`);
    },
  };
  const session = await connectOfflineMcpClient(service);

  try {
    const setResponse = await session.client.callTool({
      name: 'bitwig_configure_performance_mix',
      arguments: setArgs,
    });
    assert.equal(setResponse.isError, false, JSON.stringify(setResponse.structuredContent));
    assert.equal(setResponse.structuredContent.success, true);
    assert.equal(setResponse.structuredContent.verified, true);
    assert.equal(setResponse.structuredContent.executed, true);
    assert.equal(setResponse.structuredContent.executionUnknown, false);
    assert.equal(setResponse.structuredContent.state, 'OFFLINE_SYNTHETIC_ONLY');
    assert.deepEqual(setResponse.structuredContent.actual.values, {
      crossfadeNormalized: 0.73,
      fillActive: false,
    });
    assert.equal(setResponse.structuredContent.nativeBitwigVerified, false);

    const getResponse = await session.client.callTool({
      name: 'bitwig_get_performance_mix',
      arguments: getArgs,
    });
    assert.equal(getResponse.isError, false);
    assert.equal(getResponse.structuredContent.success, true);
    assert.equal(getResponse.structuredContent.verified, true);
    assert.equal(getResponse.structuredContent.executed, false);
    assert.equal(getResponse.structuredContent.state, 'OFFLINE_SYNTHETIC_ONLY');
    assert.deepEqual(getResponse.structuredContent.actual.values, {
      crossfadeNormalized: 0.73,
      fillActive: false,
    });
    assert.equal(getResponse.structuredContent.nativeBitwigVerified, false);

    assert.equal(syntheticMutationCount, 1, 'exactly one synthetic value update occurred');
    assert.deepEqual(calls, [
      { op: 'performanceMix', action: 'set', profile: 'project', ...setArgs },
      { op: 'performanceMix', action: 'state', profile: 'project' },
    ]);
    assert.equal(service.bridge.connected, false, 'the offline SDK fixture is disconnected from Bitwig');
  } finally {
    await session.close();
  }
});
