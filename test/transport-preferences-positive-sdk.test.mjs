import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const scope = {
  project: 'Offline Transport Preferences Test',
  projectRootId: '00000000-0000-4000-8000-000000000030',
  extensionInstanceId: '00000000-0000-4000-8000-000000000031',
  buildId: 'c'.repeat(64),
};
const context = 'synthetic-metronome-preferences-context';
const initial = {
  metronomeEnabled: false,
  tickPlayback: false,
  audibleDuringPreRoll: false,
  volumeNormalized: 0.5,
};
const changes = { metronomeEnabled: true, volumeNormalized: 0.65 };

function readReceipt(settings) {
  return {
    success: true,
    verified: true,
    executed: false,
    executionUnknown: false,
    state: 'OFFLINE_SYNTHETIC_ONLY',
    profile: 'metronome',
    values: { ...settings },
    nativeBitwigVerified: false,
    persistenceVerified: false,
  };
}

test('bitwig_configure_metronome updates synthetic settings and a separate SDK getter reads them back', async () => {
  const setter = definitions.find(item => item.name === 'bitwig_configure_metronome');
  const getter = definitions.find(item => item.name === 'bitwig_get_metronome_settings');
  assert.ok(setter, 'the Full192 registry contains bitwig_configure_metronome');
  assert.ok(getter, 'the Full192 registry contains bitwig_get_metronome_settings');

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
      if (command.op === 'transportPreferences' && command.action === 'set' && command.profile === 'metronome') {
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
      if (command.op === 'transportPreferences' && command.action === 'state' && command.profile === 'metronome') {
        return readReceipt(current);
      }
      throw new Error(`unexpected synthetic service operation: ${command.op}/${command.action}/${command.profile}`);
    },
  };
  const session = await connectOfflineMcpClient(service);

  try {
    const updateResponse = await session.client.callTool({
      name: 'bitwig_configure_metronome',
      arguments: setArgs,
    });
    assert.equal(updateResponse.isError, false);
    assert.equal(updateResponse.structuredContent.success, true);
    assert.equal(updateResponse.structuredContent.executed, true);
    assert.equal(updateResponse.structuredContent.state, 'OFFLINE_SYNTHETIC_ONLY');
    assert.deepEqual(updateResponse.structuredContent.actual, {
      metronomeEnabled: true,
      tickPlayback: false,
      audibleDuringPreRoll: false,
      volumeNormalized: 0.65,
    });
    assert.equal(updateResponse.structuredContent.nativeBitwigVerified, false);

    const readResponse = await session.client.callTool({
      name: 'bitwig_get_metronome_settings',
      arguments: {},
    });
    assert.equal(readResponse.isError, false);
    assert.equal(readResponse.structuredContent.success, true);
    assert.deepEqual(readResponse.structuredContent.values, {
      metronomeEnabled: true,
      tickPlayback: false,
      audibleDuringPreRoll: false,
      volumeNormalized: 0.65,
    });
    assert.equal(readResponse.structuredContent.nativeBitwigVerified, false);
    assert.equal(readResponse.structuredContent.persistenceVerified, false);
    assert.deepEqual(calls.map(command => [command.op, command.action, command.profile]), [
      ['transportPreferences', 'set', 'metronome'],
      ['transportPreferences', 'state', 'metronome'],
    ]);
  } finally {
    await session.close();
  }
});
