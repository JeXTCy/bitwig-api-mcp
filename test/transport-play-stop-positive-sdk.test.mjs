import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const transportTool = definitions.find(definition => definition.name === 'bitwig_transport');
const projectIdentity = { project: 'Offline Transport Play Stop', projectRootId: 'offline-transport-root' };
const extensionScope = {
  buildId: 'f'.repeat(64),
  extensionInstanceId: '00000000-0000-4000-8000-000000000221',
};

function transportPage(playing, revision) {
  const target = 'transport.isPlaying';
  const sample = {
    target,
    context: `offline-play-stop-getter:revision-${revision}`,
    value: playing,
    observedRevision: revision,
  };
  const entry = { target, verified: true, state: 'PUBLIC_GETTER_READ', sample };
  return {
    success: true,
    verified: true,
    executed: false,
    executionUnknown: false,
    state: 'OFFLINE_SYNTHETIC_READBACK',
    projectIdentity,
    data: { [target]: sample },
    entries: [entry],
    coverage: {
      prefix: 'transport.',
      offset: 0,
      limit: 256,
      totalRegisteredValues: 1,
      returnedEntries: 1,
      nextOffset: null,
      valuesRead: 1,
      unavailableTargets: 0,
      failedValues: 0,
    },
    nativeBitwigVerified: false,
  };
}

test('registered transport play and stop actions have separate synthetic getter readbacks', async () => {
  assert.ok(transportTool, 'the Full192 registry contains bitwig_transport');

  let playing = false;
  let revision = 1;
  const commands = [];
  const bridge = {
    connected: true,
    compatible: true,
    syntheticOnly: true,
    state: extensionScope,
  };
  const service = {
    bridge,
    async invoke(path, method, args, verifyPath, expected, options = {}) {
      return this.call({
        op: 'invoke',
        path,
        method,
        args,
        verifyPath,
        expected,
        dryRun: options.dryRun ?? false,
      });
    },
    async call(command) {
      commands.push(structuredClone(command));
      if (command.op === 'invoke') {
        assert.equal(command.path, 'transport');
        assert.deepEqual(command.args, []);
        assert.equal(command.verifyPath, 'transport.isPlaying');
        assert.equal(command.expected, command.method === 'play');
        assert.equal(command.dryRun, false);
        assert.ok(['play', 'stop'].includes(command.method));
        playing = command.method === 'play';
        revision += 1;
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_ONLY',
          actual: playing,
          nativeBitwigVerified: false,
        };
      }
      if (command.op === 'sessionSnapshot' && command.path === 'transport.') {
        assert.deepEqual(command, { op: 'sessionSnapshot', path: 'transport.', offset: 0, limit: 256 });
        return transportPage(playing, revision);
      }
      if (command.op === 'projectIdentity') {
        return { success: true, verified: true, executed: false, executionUnknown: false, data: projectIdentity };
      }
      throw new Error(`unexpected synthetic transport operation: ${command.op}/${command.action}`);
    },
  };
  const session = await connectOfflineMcpClient(service);

  async function action(action) {
    return session.client.callTool({
      name: transportTool.name,
      arguments: z.object(transportTool.schema).strict().parse({ action, dryRun: false }),
    });
  }

  async function readback(expectedPlaying) {
    const response = await action('get');
    assert.equal(response.isError, false, JSON.stringify(response.structuredContent));
    assert.equal(response.structuredContent.success, true);
    assert.equal(response.structuredContent.verified, true);
    assert.equal(response.structuredContent.executed, false);
    assert.equal(response.structuredContent.data['transport.isPlaying'].value, expectedPlaying);
    assert.equal(response.structuredContent.data['transport.isPlaying'].observedRevision, revision);
    assert.equal(response.structuredContent.nativeBitwigVerified, undefined);
  }

  try {
    const started = await action('play');
    assert.equal(started.isError, false, JSON.stringify(started.structuredContent));
    assert.equal(started.structuredContent.success, true);
    assert.equal(started.structuredContent.verified, true);
    assert.equal(started.structuredContent.executed, true);
    assert.equal(started.structuredContent.actual, true);
    assert.equal(started.structuredContent.nativeBitwigVerified, false);
    await readback(true);

    const stopped = await action('stop');
    assert.equal(stopped.isError, false, JSON.stringify(stopped.structuredContent));
    assert.equal(stopped.structuredContent.success, true);
    assert.equal(stopped.structuredContent.verified, true);
    assert.equal(stopped.structuredContent.executed, true);
    assert.equal(stopped.structuredContent.actual, false);
    assert.equal(stopped.structuredContent.nativeBitwigVerified, false);
    await readback(false);

    assert.deepEqual(commands.map(command => [command.op, command.method, command.action]), [
      ['invoke', 'play', undefined],
      ['sessionSnapshot', undefined, undefined],
      ['projectIdentity', undefined, undefined],
      ['invoke', 'stop', undefined],
      ['sessionSnapshot', undefined, undefined],
      ['projectIdentity', undefined, undefined],
    ]);
    assert.equal(bridge.syntheticOnly, true);
  } finally {
    await session.close();
  }
});
