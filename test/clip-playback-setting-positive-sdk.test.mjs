import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {definitions} from '../src/server.mjs';
import {connectOfflineMcpClient} from './fixtures/offline-mcp-client.mjs';

const context = createHash('sha256')
  .update('offline synthetic clip playback settings context')
  .digest('hex');

test('registered clip playback setter changes one synthetic value and a separate SDK read sees it', async () => {
  const state = {shuffle: false, revision: 1};
  const commands = [];
  const service = {
    bridge: {connected: false, state: null},
    serial: {pending: 0, run: operation => operation()},
    async call(command) {
      commands.push(structuredClone(command));
      assert.equal(command.op, 'clipPlaybackSettings');
      assert.equal(command.cursor, 'selection');

      if (command.action === 'read') {
        return {
          success: true,
          verified: true,
          executed: false,
          state: 'OFFLINE_SYNTHETIC_READ',
          cursor: command.cursor,
          actual: {
            context,
            settings: {shuffle: state.shuffle},
            observedRevisions: {shuffle: state.revision},
          },
          nativeBitwigVerified: false,
          offlineEvidence: 'OFFLINE_SYNTHETIC_ONLY',
        };
      }

      assert.equal(command.action, 'set');
      assert.equal(command.context, context);
      assert.equal(command.property, 'shuffle');
      assert.equal(command.expectedCurrent, state.shuffle);
      assert.equal(command.value, true);
      assert.equal(command.confirm, true);
      assert.equal(command.allowUnverifiedAudibleImpact, true);
      assert.equal(command.dryRun, false);

      const before = state.shuffle;
      state.shuffle = command.value;
      state.revision += 1;
      return {
        success: true,
        verified: true,
        executed: true,
        state: 'OFFLINE_SYNTHETIC_MUTATION',
        cursor: command.cursor,
        property: command.property,
        requested: command.value,
        before: {context, settings: {shuffle: before}},
        actual: {context, settings: {shuffle: state.shuffle}},
        noAutomaticRetry: true,
        nativeBitwigVerified: false,
        offlineEvidence: 'OFFLINE_SYNTHETIC_ONLY',
      };
    },
  };

  const getter = definitions.find(item => item.name === 'bitwig_get_clip_playback_settings');
  const setter = definitions.find(item => item.name === 'bitwig_set_clip_playback_setting');
  assert.ok(getter, 'the clip playback reader is registered');
  assert.ok(setter, 'the clip playback setter is registered');

  const session = await connectOfflineMcpClient(service);
  try {
    const before = await session.client.callTool({
      name: 'bitwig_get_clip_playback_settings',
      arguments: {cursor: 'selection'},
    });
    assert.equal(before.isError, false);
    assert.equal(before.structuredContent.actual.settings.shuffle, false);
    assert.equal(before.structuredContent.nativeBitwigVerified, false);

    const mutation = await session.client.callTool({
      name: 'bitwig_set_clip_playback_setting',
      arguments: {
        cursor: 'selection',
        context,
        setting: {property: 'shuffle', value: true, expectedCurrent: false},
        confirm: true,
        allowUnverifiedAudibleImpact: true,
        dryRun: false,
      },
    });
    assert.equal(mutation.isError, false);
    assert.equal(mutation.structuredContent.success, true);
    assert.equal(mutation.structuredContent.verified, true);
    assert.equal(mutation.structuredContent.executed, true);
    assert.equal(mutation.structuredContent.state, 'OFFLINE_SYNTHETIC_MUTATION');
    assert.equal(mutation.structuredContent.nativeBitwigVerified, false);

    const after = await session.client.callTool({
      name: 'bitwig_get_clip_playback_settings',
      arguments: {cursor: 'selection'},
    });
    assert.equal(after.isError, false);
    assert.equal(after.structuredContent.actual.settings.shuffle, true);
    assert.equal(after.structuredContent.actual.observedRevisions.shuffle, 2);
    assert.equal(after.structuredContent.nativeBitwigVerified, false);
    assert.deepEqual(commands.map(command => [command.op, command.action]), [
      ['clipPlaybackSettings', 'read'],
      ['clipPlaybackSettings', 'set'],
      ['clipPlaybackSettings', 'read'],
    ]);
    assert.equal(service.bridge.connected, false);
  } finally {
    await session.close();
  }
});
