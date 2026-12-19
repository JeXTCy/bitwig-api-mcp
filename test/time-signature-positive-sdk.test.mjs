import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const definitionsByName = new Map(definitions.map(definition => [definition.name, definition]));
const expectedScope = {
  project: 'offline-time-signature-fixture',
  projectRootId: 'offline-root',
  extensionInstanceId: '00000000-0000-4000-8000-000000000000',
  buildId: '0'.repeat(64)
};
const context = 'offline-time-signature-context';

function parsedInput(name, input) {
  const definition = definitionsByName.get(name);
  assert.ok(definition, `${name} is registered`);
  return z.object(definition.schema).parse(input);
}

test('bitwig_set_time_signature updates synthetic state and a separate SDK read returns it', async () => {
  const calls = [];
  let state = {
    text: '4/4',
    numerator: 4,
    denominator: 4,
    ticks: 0,
    context,
    source: 'stateful synthetic fixture'
  };
  const service = {
    async call(command) {
      calls.push(structuredClone(command));
      if (command.op !== 'timeSignatureState') throw new Error(`Unexpected operation: ${command.op}`);
      if (command.action === 'state') {
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          state: 'SYNTHETIC_READBACK',
          data: structuredClone(state)
        };
      }
      assert.equal(command.action, 'set');
      assert.equal(command.expectedCurrent, state.text);
      assert.equal(command.dryRun, false);
      state = {
        ...state,
        text: `${command.numerator}/${command.denominator}`,
        numerator: command.numerator,
        denominator: command.denominator
      };
      return {
        success: true,
        verified: true,
        executed: true,
        executionUnknown: false,
        state: 'SYNTHETIC_TARGET_STATE_VERIFIED',
        requested: `${command.numerator}/${command.denominator}`,
        actual: structuredClone(state),
        noAutomaticRetry: true,
        persistenceVerified: false
      };
    }
  };

  const session = await connectOfflineMcpClient(service);
  try {
    const writeInput = parsedInput('bitwig_set_time_signature', {
      expectedScope,
      context,
      expectedCurrent: '4/4',
      numerator: 7,
      denominator: 8,
      confirm: true,
      acknowledgeTimeSignatureChange: true,
      dryRun: false
    });
    const write = await session.client.callTool({
      name: 'bitwig_set_time_signature',
      arguments: writeInput
    });

    assert.equal(write.isError, false);
    assert.equal(write.structuredContent.success, true);
    assert.equal(write.structuredContent.executed, true);
    assert.equal(write.structuredContent.verified, true);
    assert.equal(write.structuredContent.persistenceVerified, false);

    const read = await session.client.callTool({
      name: 'bitwig_get_time_signature',
      arguments: parsedInput('bitwig_get_time_signature', {})
    });
    assert.equal(read.isError, false);
    assert.equal(read.structuredContent.state, 'SYNTHETIC_READBACK');
    assert.deepEqual(read.structuredContent.data, {
      text: '7/8',
      numerator: 7,
      denominator: 8,
      ticks: 0,
      context,
      source: 'stateful synthetic fixture'
    });
    assert.deepEqual(calls.map(({ op, action }) => [op, action]), [
      ['timeSignatureState', 'set'],
      ['timeSignatureState', 'state']
    ]);
  } finally {
    await session.close();
  }
});
