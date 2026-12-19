import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const byName = new Map(definitions.map(definition => [definition.name, definition]));
const context = 'synthetic-project-mix-context';
const initial = {
  context,
  hasSoloedTracks: true,
  hasMutedTracks: true,
  hasArmedTracks: true,
};
const changes = [
  { tool: 'bitwig_unsolo_project', action: 'unsolo', target: 'hasSoloedTracks' },
  { tool: 'bitwig_unmute_project', action: 'unmute', target: 'hasMutedTracks' },
  { tool: 'bitwig_unarm_project', action: 'unarm', target: 'hasArmedTracks' },
];

function receipt(action, actual, executed) {
  return {
    success: true,
    verified: true,
    executed,
    executionUnknown: false,
    state: 'OFFLINE_SYNTHETIC_ONLY',
    action,
    actual: structuredClone(actual),
    nativeBitwigVerified: false,
    individualTrackValuesVerified: false,
    audioVerified: false,
    undoVerified: false,
  };
}

for (const scenario of changes) {
  test(`${scenario.tool} clears one synthetic project aggregate and the separate SDK getter reads it back`, async () => {
    const setter = byName.get(scenario.tool);
    const getter = byName.get('bitwig_get_project_mix_state');
    assert.ok(setter, `the Full192 registry contains ${scenario.tool}`);
    assert.ok(getter, 'the Full192 registry contains bitwig_get_project_mix_state');

    const setArgs = z.object(setter.schema).strict().parse({
      context,
      expectedCurrent: true,
      confirm: true,
      acknowledgeProjectWideChange: true,
      allowUnverifiedAudibleImpact: true,
      dryRun: false,
    });
    const getArgs = z.object(getter.schema).strict().parse({});
    const values = structuredClone(initial);
    const calls = [];
    let syntheticMutationCount = 0;

    const service = {
      bridge: { connected: false, state: null },
      async call(command) {
        calls.push(structuredClone(command));
        if (command.op !== 'projectMix') throw new Error(`unexpected synthetic operation ${command.op}`);

        if (command.action === 'state') return receipt('state', values, false);

        assert.equal(command.action, scenario.action);
        assert.equal(command.context, context);
        assert.equal(command.expectedCurrent, true);
        assert.equal(command.confirm, true);
        assert.equal(command.acknowledgeProjectWideChange, true);
        assert.equal(command.allowUnverifiedAudibleImpact, true);
        assert.equal(command.dryRun, false);
        assert.equal(values[scenario.target], true);

        values[scenario.target] = false;
        syntheticMutationCount++;
        return receipt(scenario.action, values, true);
      },
    };

    const session = await connectOfflineMcpClient(service);
    try {
      const before = await session.client.callTool({ name: getter.name, arguments: getArgs });
      assert.equal(before.isError, false, JSON.stringify(before.structuredContent));
      assert.equal(before.structuredContent.success, true);
      assert.equal(before.structuredContent.verified, true);
      assert.equal(before.structuredContent.executed, false);
      assert.equal(before.structuredContent.state, 'OFFLINE_SYNTHETIC_ONLY');
      assert.equal(before.structuredContent.actual[scenario.target], true);
      assert.equal(before.structuredContent.nativeBitwigVerified, false);

      const setResponse = await session.client.callTool({ name: scenario.tool, arguments: setArgs });
      assert.equal(setResponse.isError, false, JSON.stringify(setResponse.structuredContent));
      assert.equal(setResponse.structuredContent.success, true);
      assert.equal(setResponse.structuredContent.verified, true);
      assert.equal(setResponse.structuredContent.executed, true);
      assert.equal(setResponse.structuredContent.executionUnknown, false);
      assert.equal(setResponse.structuredContent.state, 'OFFLINE_SYNTHETIC_ONLY');
      assert.equal(setResponse.structuredContent.actual[scenario.target], false);
      assert.equal(setResponse.structuredContent.nativeBitwigVerified, false);
      assert.equal(setResponse.structuredContent.individualTrackValuesVerified, false);
      assert.equal(setResponse.structuredContent.audioVerified, false);

      const after = await session.client.callTool({ name: getter.name, arguments: getArgs });
      assert.equal(after.isError, false, JSON.stringify(after.structuredContent));
      assert.equal(after.structuredContent.success, true);
      assert.equal(after.structuredContent.verified, true);
      assert.equal(after.structuredContent.executed, false);
      assert.equal(after.structuredContent.actual[scenario.target], false);
      assert.equal(after.structuredContent.nativeBitwigVerified, false);
      assert.equal(syntheticMutationCount, 1, 'exactly one synthetic project-wide update occurred');
      assert.deepEqual(calls.map(({ action }) => action), ['state', scenario.action, 'state']);
      assert.equal(service.bridge.connected, false, 'the offline SDK fixture is disconnected from Bitwig');
    } finally {
      await session.close();
    }
  });
}
