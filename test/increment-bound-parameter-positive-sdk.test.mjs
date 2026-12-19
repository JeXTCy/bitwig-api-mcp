import test from 'node:test';
import assert from 'node:assert/strict';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const byName = new Map(definitions.map(definition => [definition.name, definition]));
const project = 'Offline Increment Fixture';
const projectRootId = 'offline-project-root';
const extensionInstanceId = '00000000-0000-4000-8000-000000000042';
const buildId = 'a'.repeat(64);
const path = 'devices.0';
const parameterId = 'gain';
const context = 'synthetic-direct-parameter-context';

test('bitwig_increment_bound_parameter changes one synthetic normalized value and a separate SDK getter reads it back', async () => {
  assert.ok(byName.has('bitwig_increment_bound_parameter'));
  assert.ok(byName.has('bitwig_get_ranged_value'));

  let normalized = 0.4;
  let revision = 7;
  const calls = [];
  const scopeValues = {
    'project.getRootTrackGroup.channelId': projectRootId,
    'application.projectName': project,
    'project.getRootTrackGroup.exists': true,
  };
  const service = {
    synthetic: true,
    bridge: {
      connected: true,
      compatible: true,
      state: { extensionInstanceId, buildId, directParameterIncrementVersion: 1 },
    },
    async read(target) {
      assert.ok(Object.hasOwn(scopeValues, target), `unexpected synthetic scope read ${target}`);
      return { value: scopeValues[target], observedRevision: 1 };
    },
    async call(command) {
      calls.push(structuredClone(command));
      if (command.op === 'readDirect') {
        assert.equal(command.path, path);
        assert.equal(command.parameterId, parameterId);
        assert.equal(command.context, context);
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          path,
          parameterId,
          context,
          normalized,
          revision,
          name: 'Gain',
          nativeBitwigVerified: false,
        };
      }
      if (command.op === 'incrementDirect') {
        assert.equal(command.path, path);
        assert.equal(command.parameterId, parameterId);
        assert.equal(command.context, context);
        assert.equal(command.delta, 0.1);
        assert.equal(command.expectedCurrent, 0.4);
        assert.equal(command.expectedParameterRevision, 7);
        assert.equal(command.expectedParameterName, 'Gain');
        assert.equal(command.expectedExtensionInstanceId, extensionInstanceId);
        assert.equal(command.confirm, true);
        assert.equal(command.tolerance, 1e-6);
        assert.deepEqual(command.preconditions, [
          { path: 'project.getRootTrackGroup.channelId', value: projectRootId, observedRevision: 1 },
          { path: 'application.projectName', value: project, observedRevision: 1 },
        ]);
        normalized = 0.5;
        revision = 8;
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          target: `${path}/${parameterId}`,
          context,
          actual: normalized,
          getterPasses: 2,
          nativeBitwigVerified: false,
        };
      }
      if (command.op === 'rangedValue') {
        assert.equal(command.path, `${path}.${parameterId}`);
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          state: 'SYNTHETIC_INDEPENDENT_READBACK',
          target: command.path,
          getterPasses: 2,
          laterControllerTickReadback: true,
          observerRevisionCreated: false,
          data: {
            normalized,
            raw: normalized,
            display: `${Math.round(normalized * 100)}%`,
            subscribed: true,
            observedRevision: revision,
            valueObserverReady: true,
            displayObservedRevision: 3,
            displayObserverReady: true,
            rawUnit: null,
            rawRangeKnown: false,
            normalizedSource: 'SyntheticRangedValue.get',
            rawSource: 'SyntheticRangedValue.getRaw',
          },
          nativeBitwigVerified: false,
        };
      }
      throw new Error(`unexpected synthetic service command ${command.op}`);
    },
  };

  const session = await connectOfflineMcpClient(service);
  try {
    const incrementResponse = await session.client.callTool({
      name: 'bitwig_increment_bound_parameter',
      arguments: {
        expectedScope: { project, projectRootId, extensionInstanceId, buildId },
        path,
        parameterId,
        context,
        expectedCurrent: 0.4,
        expectedParameterName: 'Gain',
        delta: 0.1,
        confirm: true,
        dryRun: false,
      },
    });
    assert.equal(incrementResponse.isError, false);
    assert.equal(incrementResponse.structuredContent.success, true);
    assert.equal(incrementResponse.structuredContent.verified, true);
    assert.equal(incrementResponse.structuredContent.executed, true);
    assert.equal(incrementResponse.structuredContent.previous, 0.4);
    assert.equal(incrementResponse.structuredContent.requested, 0.5);
    assert.equal(incrementResponse.structuredContent.actual, 0.5);
    assert.equal(incrementResponse.structuredContent.nativeBitwigVerified, undefined);

    const rangedResponse = await session.client.callTool({
      name: 'bitwig_get_ranged_value',
      arguments: { path: `${path}.${parameterId}` },
    });
    assert.equal(rangedResponse.isError, false);
    assert.equal(rangedResponse.structuredContent.success, true);
    assert.equal(rangedResponse.structuredContent.data.normalized, 0.5);
    assert.equal(rangedResponse.structuredContent.nativeBitwigVerified, false);
    assert.equal(calls.filter(command => command.op === 'readDirect').length, 3);
    assert.equal(calls.filter(command => command.op === 'incrementDirect').length, 1);
    assert.equal(calls.filter(command => command.op === 'rangedValue').length, 1);
    assert.equal(service.synthetic, true);
    assert.equal(service.bridge.state.extensionInstanceId, extensionInstanceId);
  } finally {
    await session.close();
  }
});
