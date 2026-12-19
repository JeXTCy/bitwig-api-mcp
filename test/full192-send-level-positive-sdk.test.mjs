import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const scope = {
  project: 'Offline Send Level Test',
  projectRootId: '00000000-0000-4000-8000-000000000020',
  extensionInstanceId: '00000000-0000-4000-8000-000000000021',
  buildId: 'b'.repeat(64),
};
const path = 'tracks.0.sends.0.value';
const request = {
  path: 'tracks.0',
  expectedChannelId: 'track-channel-01',
  expectedProjectRootId: scope.projectRootId,
  expectedExtensionInstanceId: scope.extensionInstanceId,
  sendIndex: 0,
  expectedSendName: 'FX 1',
  context: 'synthetic-ranged-send-value-context',
  expectedCurrent: 0.2,
  value: 0.65,
  confirm: true,
  dryRun: false,
};

test('bitwig_set_send_value writes one synthetic level and ranged-value SDK readback sees it', async () => {
  const setter = definitions.find(item => item.name === 'bitwig_set_send_value');
  const getter = definitions.find(item => item.name === 'bitwig_get_ranged_value');
  assert.ok(setter, 'the Full192 registry contains bitwig_set_send_value');
  assert.ok(getter, 'the Full192 registry contains bitwig_get_ranged_value');

  const setArgs = z.object(setter.schema).strict().parse({ request });
  const getArgs = z.object(getter.schema).strict().parse({ path });
  let normalized = 0.2;
  const calls = [];
  const service = {
    async call(command) {
      calls.push(structuredClone(command));
      if (command.op === 'sendValue') {
        assert.equal(command.path, request.path);
        assert.equal(command.expectedChannelId, request.expectedChannelId);
        assert.equal(command.expectedProjectRootId, scope.projectRootId);
        assert.equal(command.expectedExtensionInstanceId, scope.extensionInstanceId);
        assert.equal(command.sendIndex, request.sendIndex);
        assert.equal(command.expectedSendName, request.expectedSendName);
        assert.equal(command.context, request.context);
        assert.equal(command.expectedCurrent, normalized);
        assert.equal(command.value, request.value);
        assert.equal(command.confirm, true);
        assert.equal(command.dryRun, false);
        normalized = command.value;
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_ONLY',
          requested: command.value,
          actual: normalized,
          nativeBitwigVerified: false,
          persistenceVerified: false,
        };
      }
      if (command.op === 'rangedValue') {
        assert.equal(command.path, path);
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_ONLY',
          data: { normalized },
          nativeBitwigVerified: false,
          persistenceVerified: false,
        };
      }
      throw new Error(`unexpected synthetic service operation: ${command.op}`);
    },
  };
  const session = await connectOfflineMcpClient(service);

  try {
    const setResponse = await session.client.callTool({
      name: 'bitwig_set_send_value',
      arguments: setArgs,
    });
    assert.equal(setResponse.isError, false);
    assert.equal(setResponse.structuredContent.success, true);
    assert.equal(setResponse.structuredContent.executed, true);
    assert.equal(setResponse.structuredContent.executionUnknown, false);
    assert.equal(setResponse.structuredContent.state, 'OFFLINE_SYNTHETIC_ONLY');
    assert.equal(setResponse.structuredContent.nativeBitwigVerified, false);

    const getResponse = await session.client.callTool({
      name: 'bitwig_get_ranged_value',
      arguments: getArgs,
    });
    assert.equal(getResponse.isError, false);
    assert.equal(getResponse.structuredContent.success, true);
    assert.equal(getResponse.structuredContent.data.normalized, 0.65);
    assert.equal(getResponse.structuredContent.nativeBitwigVerified, false);
    assert.equal(getResponse.structuredContent.persistenceVerified, false);
    assert.deepEqual(calls.map(command => command.op), ['sendValue', 'rangedValue']);
  } finally {
    await session.close();
  }
});
