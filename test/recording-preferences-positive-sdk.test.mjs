import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const scope = {
  project: 'Offline Recording Preferences Test',
  projectRootId: '00000000-0000-4000-8000-000000000040',
  extensionInstanceId: '00000000-0000-4000-8000-000000000041',
  buildId: 'd'.repeat(64),
};
const context = 'synthetic-recording-preferences-context';
const initial = {
  arrangerOverdub: false,
  launcherOverdub: false,
  punchIn: false,
  punchOut: false,
  preRoll: 'none',
};
const changes = { preRoll: 'two_bars', punchIn: true };

function readReceipt(settings) {
  return {
    success: true,
    verified: true,
    executed: false,
    executionUnknown: false,
    state: 'OFFLINE_SYNTHETIC_ONLY',
    profile: 'recording',
    values: { ...settings },
    nativeBitwigVerified: false,
    persistenceVerified: false,
  };
}

test('bitwig_configure_recording updates synthetic preferences and a separate SDK getter reads them back', async () => {
  const setter = definitions.find(item => item.name === 'bitwig_configure_recording');
  const getter = definitions.find(item => item.name === 'bitwig_get_recording_settings');
  assert.ok(setter, 'the Full192 registry contains bitwig_configure_recording');
  assert.ok(getter, 'the Full192 registry contains bitwig_get_recording_settings');

  const setArgs = z.object(setter.schema).strict().parse({
    expectedScope: scope,
    context,
    expectedCurrent: initial,
    changes,
    confirm: true,
    acknowledgeTransportPreferencesChange: true,
    dryRun: false,
  });
  const current = { ...initial };
  const calls = [];
  const service = {
    async call(command) {
      calls.push(structuredClone(command));
      if (command.op === 'transportPreferences' && command.action === 'set' && command.profile === 'recording') {
        assert.deepEqual(command.expectedCurrent, initial);
        assert.deepEqual(command.changes, changes);
        assert.equal(command.context, context);
        assert.equal(command.confirm, true);
        assert.equal(command.acknowledgeTransportPreferencesChange, true);
        assert.equal(command.dryRun, false);
        Object.assign(current, command.changes);
        return {
          ...readReceipt(current),
          verified: true,
          executed: true,
          requested: { ...command.changes },
          actual: { ...current },
        };
      }
      if (command.op === 'transportPreferences' && command.action === 'state' && command.profile === 'recording') {
        return readReceipt(current);
      }
      throw new Error(`unexpected synthetic service operation: ${command.op}/${command.action}/${command.profile}`);
    },
  };
  const session = await connectOfflineMcpClient(service);

  try {
    const updateResponse = await session.client.callTool({
      name: 'bitwig_configure_recording',
      arguments: setArgs,
    });
    assert.equal(updateResponse.isError, false);
    assert.equal(updateResponse.structuredContent.success, true);
    assert.equal(updateResponse.structuredContent.executed, true);
    assert.equal(updateResponse.structuredContent.state, 'OFFLINE_SYNTHETIC_ONLY');
    assert.deepEqual(updateResponse.structuredContent.actual, {
      arrangerOverdub: false,
      launcherOverdub: false,
      punchIn: true,
      punchOut: false,
      preRoll: 'two_bars',
    });
    assert.equal(updateResponse.structuredContent.nativeBitwigVerified, false);

    const readResponse = await session.client.callTool({
      name: 'bitwig_get_recording_settings',
      arguments: {},
    });
    assert.equal(readResponse.isError, false);
    assert.equal(readResponse.structuredContent.success, true);
    assert.deepEqual(readResponse.structuredContent.values, {
      arrangerOverdub: false,
      launcherOverdub: false,
      punchIn: true,
      punchOut: false,
      preRoll: 'two_bars',
    });
    assert.equal(readResponse.structuredContent.nativeBitwigVerified, false);
    assert.equal(readResponse.structuredContent.persistenceVerified, false);
    assert.deepEqual(calls.map(command => [command.op, command.action, command.profile]), [
      ['transportPreferences', 'set', 'recording'],
      ['transportPreferences', 'state', 'recording'],
    ]);
  } finally {
    await session.close();
  }
});
