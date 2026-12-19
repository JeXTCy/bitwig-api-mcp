import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const byName = new Map(definitions.map(definition => [definition.name, definition]));
const context = 'offline-synthetic-browser-results-context';
const initialResults = [
  { index: 7, name: 'Synthetic Bass', isSelected: false },
  { index: 8, name: 'Synthetic Lead', isSelected: false },
  { index: 9, name: 'Synthetic Pad', isSelected: true },
];

test('registered browser result selection changes one synthetic row and a separate result-window getter reads it back', async () => {
  const select = byName.get('bitwig_select_browser_result');
  const window = byName.get('bitwig_get_browser_result_window');
  assert.ok(select, 'the Full192 registry contains bitwig_select_browser_result');
  assert.ok(window, 'the Full192 registry contains bitwig_get_browser_result_window');

  let results = structuredClone(initialResults);
  const commands = [];
  let selectionCalls = 0;
  const service = {
    bridge: { connected: false, compatible: false, state: null },
    async call(command) {
      commands.push(structuredClone(command));
      assert.equal(command.op, 'browserResults');

      if (command.action === 'window') {
        assert.equal(command.scope, 'results');
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_ONLY',
          context,
          actual: {
            exists: true,
            queryEpoch: 4,
            itemCount: results.length,
            results: structuredClone(results),
          },
          verificationScope: 'in_memory_fixture_only',
          nativeBitwigVerified: false,
        };
      }

      assert.equal(command.action, 'select');
      assert.equal(command.context, context);
      assert.equal(command.index, 8);
      assert.equal(command.expectedName, 'Synthetic Lead');
      assert.equal(command.expectedCurrent, false);
      assert.equal(command.dryRun, false);
      selectionCalls += 1;
      results = results.map(result => ({ ...result, isSelected: result.index === command.index }));
      return {
        success: true,
        verified: true,
        executed: true,
        executionUnknown: false,
        state: 'OFFLINE_SYNTHETIC_ONLY',
        actual: { index: command.index, name: command.expectedName, isSelected: true },
        verificationScope: 'in_memory_fixture_only',
        nativeBitwigVerified: false,
      };
    },
  };
  const session = await connectOfflineMcpClient(service);

  try {
    const initial = await session.client.callTool({
      name: window.name,
      arguments: z.object(window.schema).strict().parse({ scope: 'results' }),
    });
    assert.equal(initial.isError, false, JSON.stringify(initial.structuredContent));
    assert.equal(initial.structuredContent.verified, true);
    assert.equal(initial.structuredContent.nativeBitwigVerified, false);
    assert.deepEqual(initial.structuredContent.actual.results, initialResults);

    const selected = await session.client.callTool({
      name: select.name,
      arguments: z.object(select.schema).strict().parse({
        context: initial.structuredContent.context,
        confirm: true,
        dryRun: false,
        index: 8,
        expectedName: 'Synthetic Lead',
        expectedCurrent: false,
        allowUnverifiedAudition: true,
      }),
    });
    assert.equal(selected.isError, false, JSON.stringify(selected.structuredContent));
    assert.equal(selected.structuredContent.success, true);
    assert.equal(selected.structuredContent.verified, true);
    assert.equal(selected.structuredContent.executed, true);
    assert.equal(selected.structuredContent.nativeBitwigVerified, false);

    const readback = await session.client.callTool({
      name: window.name,
      arguments: { scope: 'results' },
    });
    assert.equal(readback.isError, false, JSON.stringify(readback.structuredContent));
    assert.equal(readback.structuredContent.nativeBitwigVerified, false);
    assert.deepEqual(readback.structuredContent.actual.results, [
      { index: 7, name: 'Synthetic Bass', isSelected: false },
      { index: 8, name: 'Synthetic Lead', isSelected: true },
      { index: 9, name: 'Synthetic Pad', isSelected: false },
    ]);
    assert.equal(selectionCalls, 1, 'exactly one synthetic selection transition occurred');
    assert.deepEqual(commands.map(({ action }) => action), ['window', 'select', 'window']);
    assert.equal(service.bridge.connected, false, 'the SDK fixture is disconnected from Bitwig');
  } finally {
    await session.close();
  }
});
