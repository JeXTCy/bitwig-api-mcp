import assert from 'node:assert/strict';
import test from 'node:test';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const project = {
  project: 'Offline Track Activation',
  projectRootId: '10000000-0000-4000-8000-000000000001',
};
const extension = {
  extensionInstanceId: '20000000-0000-4000-8000-000000000001',
  buildId: 'a'.repeat(64),
};
const context = 'synthetic-track-activation-context';

function createService() {
  const values = {
    'tracks.0.channelId': 'track-1',
    'tracks.0.name': 'Lead',
    'tracks.0.isActivated': true,
    'tracks.0.mute': false,
  };
  const revisions = new Map(Object.keys(values).map(path => [path, 1]));
  const commands = [];

  const read = async path => {
    assert.ok(Object.hasOwn(values, path), `unexpected synthetic read ${path}`);
    return {
      success: true,
      verified: true,
      executed: false,
      executionUnknown: false,
      value: values[path],
      context,
      observedRevision: revisions.get(path),
    };
  };

  const service = {
    synthetic: true,
    nativeBitwigVerified: false,
    bridge: { connected: true, compatible: true, state: extension },
    commands,
    async track(target) {
      assert.deepEqual(target, { id: 'track-1', nameMatch: 'exact' });
      return { id: 'track-1', name: 'Lead', handle: 'tracks.0', context };
    },
    async read(path) {
      return read(path);
    },
    async set(path, value, options = {}) {
      const before = await read(path);
      assert.equal(options.expectedCurrent, undefined, 'the public tool schema has no expectedCurrent field');
      return service.call({
        ...options,
        op: 'set',
        path,
        value,
        expectedCurrent: before.value,
        context: before.context,
      });
    },
    async call(command) {
      commands.push(structuredClone(command));
      if (command.op === 'projectIdentity') {
        return { success: true, verified: true, executed: false, data: project };
      }
      if (command.op === 'read') return read(command.path);
      if (command.op === 'set') {
        assert.equal(command.path, 'tracks.0.isActivated');
        assert.equal(command.value, false);
        assert.equal(command.expectedCurrent, true);
        assert.equal(command.context, context);
        assert.equal(command.confirm, true);
        assert.equal(command.dryRun, false);
        assert.equal(values[command.path], true, 'target starts active before the one set');
        values[command.path] = false;
        revisions.set(command.path, revisions.get(command.path) + 1);
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          state: 'TARGET_STATE_VERIFIED',
          actual: false,
          nativeBitwigVerified: false,
        };
      }
      if (command.op === 'sessionSnapshot') {
        assert.deepEqual(command, {
          op: 'sessionSnapshot', path: 'tracks.0.', offset: 0, limit: 256,
        });
        const entries = Object.keys(values).sort().map(target => {
          const sample = {
            target,
            context,
            value: values[target],
            observedRevision: revisions.get(target),
          };
          return { target, verified: true, state: 'PUBLIC_GETTER_READ', sample };
        });
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          projectIdentity: project,
          entries,
          data: Object.fromEntries(entries.map(entry => [entry.target, entry.sample])),
          coverage: {
            prefix: 'tracks.0.', offset: 0, limit: 256,
            totalRegisteredValues: entries.length,
            returnedEntries: entries.length,
            nextOffset: null,
            valuesRead: entries.length,
            unavailableTargets: 0,
            failedValues: 0,
          },
        };
      }
      throw new Error(`unexpected synthetic operation ${command.op}`);
    },
  };
  return service;
}

test('MCP SDK bitwig_set_track_property changes synthetic isActivated and separate get_track reads it back', async () => {
  const setTool = definitions.find(item => item.name === 'bitwig_set_track_property');
  const getTool = definitions.find(item => item.name === 'bitwig_get_track');
  assert.ok(setTool);
  assert.ok(getTool);

  const setArgs = z.object(setTool.schema).strict().parse({
    track: { id: 'track-1' },
    property: 'isActivated',
    value: false,
    confirm: true,
    dryRun: false,
  });
  const getArgs = z.object(getTool.schema).strict().parse({ track: { id: 'track-1' } });
  const service = createService();
  const session = await connectOfflineMcpClient(service);

  try {
    const setResponse = await session.client.callTool({
      name: 'bitwig_set_track_property',
      arguments: setArgs,
    });
    assert.equal(setResponse.isError, false, JSON.stringify(setResponse.structuredContent));
    assert.equal(setResponse.structuredContent.success, true);
    assert.equal(setResponse.structuredContent.verified, true);
    assert.equal(setResponse.structuredContent.executed, true);
    assert.equal(setResponse.structuredContent.actual, false);
    assert.equal(setResponse.structuredContent.nativeBitwigVerified, false);

    const getResponse = await session.client.callTool({
      name: 'bitwig_get_track',
      arguments: getArgs,
    });
    assert.equal(getResponse.isError, false, JSON.stringify(getResponse.structuredContent));
    assert.equal(getResponse.structuredContent.success, true);
    assert.equal(getResponse.structuredContent.verified, true);
    assert.equal(getResponse.structuredContent.executed, false);
    assert.equal(getResponse.structuredContent.state['tracks.0.isActivated'].value, false);
    assert.equal(getResponse.structuredContent.state['tracks.0.mute'].value, false);
    assert.equal(service.commands.filter(command => command.op === 'set').length, 1);
    assert.equal(service.commands.filter(command => command.op === 'sessionSnapshot').length, 1);
    assert.equal(service.synthetic, true);
    assert.equal(service.nativeBitwigVerified, false);
    assert.equal(service.bridge.state, extension);
  } finally {
    await session.close();
  }
});
