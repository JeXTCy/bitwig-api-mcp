import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const scope = {
  project: 'Offline Track Monitoring Test',
  projectRootId: '00000000-0000-4000-8000-000000000050',
  extensionInstanceId: '00000000-0000-4000-8000-000000000051',
  buildId: 'e'.repeat(64),
};
const context = 'synthetic-track-monitoring-context';
const initial = {
  monitorMode: 'AUTO',
  isMonitoring: false,
  hasNoteInputSelected: true,
  hasAudioInputSelected: false,
};

function receipt(values, { executed = false } = {}) {
  return {
    success: true,
    verified: true,
    executed,
    executionUnknown: false,
    state: 'OFFLINE_SYNTHETIC_ONLY',
    values: { ...values },
    nativeBitwigVerified: false,
    persistenceVerified: false,
  };
}

test('bitwig_configure_track_monitoring sets synthetic mode and a separate SDK getter reads it back', async () => {
  const setter = definitions.find(item => item.name === 'bitwig_configure_track_monitoring');
  const getter = definitions.find(item => item.name === 'bitwig_get_track_monitoring');
  assert.ok(setter, 'the Full192 registry contains bitwig_configure_track_monitoring');
  assert.ok(getter, 'the Full192 registry contains bitwig_get_track_monitoring');

  const setArgs = z.object(setter.schema).strict().parse({
    expectedScope: scope,
    expectedTrackId: 'track-01',
    context,
    expectedCurrent: initial,
    monitorMode: 'OFF',
    confirm: true,
    acknowledgeMonitoringChange: true,
    dryRun: false,
  });
  const current = { ...initial };
  const calls = [];
  const service = {
    async call(command) {
      calls.push(structuredClone(command));
      if (command.op === 'trackMonitoring' && command.action === 'set') {
        assert.equal(command.expectedTrackId, 'track-01');
        assert.equal(command.context, context);
        assert.deepEqual(command.expectedCurrent, initial);
        assert.equal(command.monitorMode, 'OFF');
        assert.equal(command.confirm, true);
        assert.equal(command.acknowledgeMonitoringChange, true);
        assert.equal(command.dryRun, false);
        current.monitorMode = command.monitorMode;
        return receipt(current, { executed: true });
      }
      if (command.op === 'trackMonitoring' && command.action === 'state') {
        return receipt(current);
      }
      throw new Error(`unexpected synthetic service operation: ${command.op}/${command.action}`);
    },
  };
  const session = await connectOfflineMcpClient(service);

  try {
    const updateResponse = await session.client.callTool({
      name: 'bitwig_configure_track_monitoring',
      arguments: setArgs,
    });
    assert.equal(updateResponse.isError, false);
    assert.equal(updateResponse.structuredContent.success, true);
    assert.equal(updateResponse.structuredContent.executed, true);
    assert.equal(updateResponse.structuredContent.state, 'OFFLINE_SYNTHETIC_ONLY');
    assert.deepEqual(updateResponse.structuredContent.values, {
      monitorMode: 'OFF',
      isMonitoring: false,
      hasNoteInputSelected: true,
      hasAudioInputSelected: false,
    });
    assert.equal(updateResponse.structuredContent.nativeBitwigVerified, false);

    const readResponse = await session.client.callTool({
      name: 'bitwig_get_track_monitoring',
      arguments: {},
    });
    assert.equal(readResponse.isError, false);
    assert.equal(readResponse.structuredContent.success, true);
    assert.deepEqual(readResponse.structuredContent.values, {
      monitorMode: 'OFF',
      isMonitoring: false,
      hasNoteInputSelected: true,
      hasAudioInputSelected: false,
    });
    assert.equal(readResponse.structuredContent.nativeBitwigVerified, false);
    assert.equal(readResponse.structuredContent.persistenceVerified, false);
    assert.deepEqual(calls.map(command => [command.op, command.action]), [
      ['trackMonitoring', 'set'],
      ['trackMonitoring', 'state'],
    ]);
  } finally {
    await session.close();
  }
});
