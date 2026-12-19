import test from 'node:test';
import assert from 'node:assert/strict';
import { createService, definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const byName = new Map(definitions.map(definition => [definition.name, definition]));
const path = 'tracks.0.volume';
const context = 'synthetic-generic-increment-context';

test('bitwig_increment_value changes one synthetic public value and a separate SDK read verifies it', async () => {
  assert.ok(byName.has('bitwig_increment_value'));
  assert.ok(byName.has('bitwig_api_read'));

  let value = 0.25;
  let revision = 11;
  const commands = [];
  const bridge = {
    connected: false,
    compatible: false,
    state: null,
    async call(command) {
      commands.push(structuredClone(command));
      assert.equal(command.path, path);

      if (command.op === 'read') {
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          value,
          context,
          observedRevision: revision,
          nativeBitwigVerified: false,
        };
      }

      assert.equal(command.op, 'increment');
      assert.equal(command.delta, 0.15);
      assert.equal(command.expectedCurrent, 0.25);
      assert.equal(command.confirm, true);
      assert.equal(command.dryRun, false);
      assert.equal(command.mode, 'normalized');
      assert.equal(command.context, context);
      assert.equal(value, 0.25, 'the synthetic public value has the expected pre-write value');

      const previous = value;
      value += command.delta;
      revision += 1;
      return {
        success: true,
        verified: true,
        executed: true,
        executionUnknown: false,
        state: 'SYNTHETIC_INCREMENT_VERIFIED',
        path,
        previous,
        requested: value,
        actual: value,
        context,
        observedRevision: revision,
        nativeBitwigVerified: false,
      };
    },
  };

  const service = createService(bridge);
  const session = await connectOfflineMcpClient(service);
  try {
    const incrementResponse = await session.client.callTool({
      name: 'bitwig_increment_value',
      arguments: {
        path,
        delta: 0.15,
        expectedCurrent: 0.25,
        confirm: true,
        dryRun: false,
      },
    });

    assert.equal(incrementResponse.isError, false, JSON.stringify(incrementResponse.structuredContent));
    assert.equal(incrementResponse.structuredContent.success, true);
    assert.equal(incrementResponse.structuredContent.verified, true);
    assert.equal(incrementResponse.structuredContent.executed, true);
    assert.equal(incrementResponse.structuredContent.previous, 0.25);
    assert.equal(incrementResponse.structuredContent.actual, 0.4);
    assert.equal(incrementResponse.structuredContent.nativeBitwigVerified, false);

    const readbackResponse = await session.client.callTool({
      name: 'bitwig_api_read',
      arguments: { path, mode: 'normalized' },
    });
    assert.equal(readbackResponse.isError, false);
    assert.equal(readbackResponse.structuredContent.success, true);
    assert.equal(readbackResponse.structuredContent.verified, true);
    assert.equal(readbackResponse.structuredContent.value, 0.4);
    assert.equal(readbackResponse.structuredContent.observedRevision, 12);
    assert.equal(readbackResponse.structuredContent.nativeBitwigVerified, false);

    assert.deepEqual(commands.map(command => command.op), ['read', 'increment', 'read']);
    assert.equal(commands.filter(command => command.op === 'increment').length, 1);
    assert.equal(service.nativeSafety.status.quarantined, false);
    assert.equal(bridge.connected, false, 'the synthetic bridge is disconnected from Bitwig');
  } finally {
    await session.close();
  }
});
