import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const byName = new Map(definitions.map(definition => [definition.name, definition]));
const scope = {
  project: 'Offline Workspace View Test',
  projectRootId: '00000000-0000-4000-8000-000000000070',
  extensionInstanceId: '00000000-0000-4000-8000-000000000071',
  buildId: 'f'.repeat(64),
};
const context = 'synthetic-workspace-ui-context';
const target = {
  area: 'arranger',
  property: 'isTimelineVisible',
  expectedCurrent: false,
  value: true,
};
const initial = {
  'arranger.isTimelineVisible': false,
  'arranger.areCueMarkersVisible': true,
  'mixer.isDeviceSectionVisible': false,
};

function workspaceSnapshot(values) {
  return {
    values: structuredClone(values),
    context,
    syntheticPropertySubset: Object.keys(values).sort(),
    nativeBitwigVerified: false,
    fullNineteenValueCoverageVerified: false,
  };
}

test('registered workspace view setter changes one synthetic property and the separate SDK getter reads it back', async () => {
  const setter = byName.get('bitwig_set_workspace_view');
  const getter = byName.get('bitwig_get_workspace_state');
  assert.ok(setter, 'the Full192 registry contains bitwig_set_workspace_view');
  assert.ok(getter, 'the Full192 registry contains bitwig_get_workspace_state');

  const setInput = {
    expectedScope: scope,
    context,
    target,
    confirm: true,
    dryRun: false,
  };
  const setArgs = z.object(setter.schema).strict().parse(setInput);
  const getArgs = z.object(getter.schema).strict().parse({});
  const values = structuredClone(initial);
  const calls = [];
  let syntheticMutationCount = 0;

  const service = {
    async call(command) {
      calls.push(structuredClone(command));
      if (command.op !== 'workspaceUi') {
        throw new Error(`unexpected synthetic service operation: ${command.op}`);
      }

      if (command.action === 'set') {
        assert.deepEqual(command.expectedScope, scope);
        assert.equal(command.context, context);
        assert.deepEqual(command.target, target);
        assert.equal(values[`${command.target.area}.${command.target.property}`], command.target.expectedCurrent);
        assert.equal(command.confirm, true);
        assert.equal(command.dryRun, false);

        const beforeValues = structuredClone(values);
        values[`${command.target.area}.${command.target.property}`] = command.target.value;
        syntheticMutationCount += 1;
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          guardExecutionUnknown: false,
          action: 'set',
          state: 'OFFLINE_SYNTHETIC_ONLY',
          before: workspaceSnapshot(beforeValues),
          actual: workspaceSnapshot(values),
          target: `${command.target.area}.${command.target.property}`,
          previous: command.target.expectedCurrent,
          requested: command.target.value,
          noOp: false,
          getterPasses: 2,
          noAutomaticRetry: true,
          automaticRollback: false,
          atomic: false,
          verificationScope: 'synthetic_workspace_property_subset_only',
          keyboardFocus: null,
          clipboardContents: null,
          visualPixelsVerified: false,
          audioVerified: false,
          engineProcessingVerified: false,
          undoHistoryVerified: false,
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
          guardExecutionUnknown: false,
          action: 'state',
          state: 'OFFLINE_SYNTHETIC_ONLY',
          before: workspaceSnapshot(values),
          actual: workspaceSnapshot(values),
          getterPasses: 2,
          nativeBitwigVerified: false,
        };
      }

      throw new Error(`unexpected synthetic workspace action: ${command.action}`);
    },
  };
  const session = await connectOfflineMcpClient(service);

  try {
    const setResponse = await session.client.callTool({
      name: 'bitwig_set_workspace_view',
      arguments: setArgs,
    });
    assert.equal(setResponse.isError, false, JSON.stringify(setResponse.structuredContent));
    assert.equal(setResponse.structuredContent.success, true);
    assert.equal(setResponse.structuredContent.verified, true);
    assert.equal(setResponse.structuredContent.executed, true);
    assert.equal(setResponse.structuredContent.state, 'OFFLINE_SYNTHETIC_ONLY');
    assert.equal(setResponse.structuredContent.previous, false);
    assert.equal(setResponse.structuredContent.requested, true);
    assert.deepEqual(setResponse.structuredContent.actual.values, {
      'arranger.isTimelineVisible': true,
      'arranger.areCueMarkersVisible': true,
      'mixer.isDeviceSectionVisible': false,
    });
    assert.equal(setResponse.structuredContent.nativeBitwigVerified, false);
    assert.equal(setResponse.structuredContent.actual.fullNineteenValueCoverageVerified, false);

    const getResponse = await session.client.callTool({
      name: 'bitwig_get_workspace_state',
      arguments: getArgs,
    });
    assert.equal(getResponse.isError, false);
    assert.equal(getResponse.structuredContent.success, true);
    assert.equal(getResponse.structuredContent.verified, true);
    assert.equal(getResponse.structuredContent.executed, false);
    assert.equal(getResponse.structuredContent.state, 'OFFLINE_SYNTHETIC_ONLY');
    assert.deepEqual(getResponse.structuredContent.actual.values, {
      'arranger.isTimelineVisible': true,
      'arranger.areCueMarkersVisible': true,
      'mixer.isDeviceSectionVisible': false,
    });
    assert.deepEqual(getResponse.structuredContent.actual.syntheticPropertySubset, [
      'arranger.areCueMarkersVisible',
      'arranger.isTimelineVisible',
      'mixer.isDeviceSectionVisible',
    ]);
    assert.equal(getResponse.structuredContent.nativeBitwigVerified, false);
    assert.equal(getResponse.structuredContent.actual.fullNineteenValueCoverageVerified, false);

    assert.equal(syntheticMutationCount, 1, 'exactly one synthetic workspace property changed');
    assert.deepEqual(calls, [
      { op: 'workspaceUi', action: 'set', ...setArgs },
      { op: 'workspaceUi', action: 'state' },
    ]);
    assert.equal(service.bridge.connected, false, 'the offline SDK fixture is disconnected from Bitwig');
  } finally {
    await session.close();
  }
});
