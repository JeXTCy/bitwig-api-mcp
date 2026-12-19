import assert from 'node:assert/strict';
import test from 'node:test';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const project = { project: 'Offline Group Expansion', projectRootId: '10000000-0000-4000-8000-000000000001' };
const extension = { extensionInstanceId: '20000000-0000-4000-8000-000000000001', buildId: 'a'.repeat(64) };
const context = 'synthetic-group-expansion-context';

function service() {
  const values = {
    'tracks.0.channelId': 'group-1',
    'tracks.0.name': 'Group Bus',
    'tracks.0.isGroup': true,
    'tracks.0.isGroupExpanded': false,
  };
  const commands = [];
  const read = async path => {
    assert.ok(Object.hasOwn(values, path), `unexpected synthetic read ${path}`);
    return { success: true, verified: true, executed: false, executionUnknown: false, value: values[path], context, observedRevision: 1 };
  };
  const svc = {
    synthetic: true,
    nativeBitwigVerified: false,
    bridge: { connected: true, compatible: true, state: extension },
    commands,
    async track(target) {
      assert.deepEqual(target, { id: 'group-1', nameMatch: 'exact' });
      return { id: 'group-1', name: 'Group Bus', type: 'Group', isGroup: true, handle: 'tracks.0', context };
    },
    async read(path) { return read(path); },
    async set(path, value, options = {}) {
      const before = await read(path);
      return svc.call({ ...options, op: 'set', path, value, expectedCurrent: options.expectedCurrent ?? before.value, context: before.context });
    },
    async call(command) {
      commands.push(structuredClone(command));
      if (command.op === 'projectIdentity') return { success: true, verified: true, executed: false, data: project };
      if (command.op === 'read') return read(command.path);
      if (command.op === 'set') {
        assert.equal(command.path, 'tracks.0.isGroupExpanded');
        assert.equal(command.value, true);
        assert.equal(command.expectedCurrent, false);
        assert.equal(command.context, context);
        assert.equal(command.confirm, true);
        assert.equal(command.dryRun, false);
        assert.equal(values['tracks.0.isGroup'], true, 'the target track must be a group');
        values[command.path] = command.value;
        return { success: true, verified: true, executed: true, executionUnknown: false, state: 'TARGET_STATE_VERIFIED', actual: values[command.path], nativeBitwigVerified: false };
      }
      if (command.op === 'sessionSnapshot') {
        assert.deepEqual(command, { op: 'sessionSnapshot', path: 'tracks.0.', offset: 0, limit: 256 });
        const entries = Object.keys(values).sort().map(target => {
          const sample = { target, context, value: values[target] };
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
          coverage: { prefix: 'tracks.0.', offset: 0, limit: 256, totalRegisteredValues: entries.length, returnedEntries: entries.length, nextOffset: null, valuesRead: entries.length, unavailableTargets: 0, failedValues: 0 },
        };
      }
      throw new Error(`unexpected synthetic operation ${command.op}`);
    },
  };
  return svc;
}

test('MCP SDK expands one synthetic group track and a separate get_track readback preserves group identity', async () => {
  const setTool = definitions.find(item => item.name === 'bitwig_set_track_property');
  const getTool = definitions.find(item => item.name === 'bitwig_get_track');
  assert.ok(setTool);
  assert.ok(getTool);
  const setArgs = z.object(setTool.schema).strict().parse({ track: { id: 'group-1' }, property: 'isGroupExpanded', value: true, confirm: true, dryRun: false });
  const getArgs = z.object(getTool.schema).strict().parse({ track: { id: 'group-1' } });
  const svc = service();
  const session = await connectOfflineMcpClient(svc);
  try {
    const setResponse = await session.client.callTool({ name: 'bitwig_set_track_property', arguments: setArgs });
    assert.equal(setResponse.isError, false, JSON.stringify(setResponse.structuredContent));
    assert.equal(setResponse.structuredContent.success, true);
    assert.equal(setResponse.structuredContent.verified, true);
    assert.equal(setResponse.structuredContent.executed, true);
    assert.equal(setResponse.structuredContent.actual, true);
    assert.equal(setResponse.structuredContent.nativeBitwigVerified, false);

    const getResponse = await session.client.callTool({ name: 'bitwig_get_track', arguments: getArgs });
    assert.equal(getResponse.isError, false, JSON.stringify(getResponse.structuredContent));
    assert.equal(getResponse.structuredContent.success, true);
    assert.equal(getResponse.structuredContent.verified, true);
    assert.equal(getResponse.structuredContent.state['tracks.0.isGroup'].value, true);
    assert.equal(getResponse.structuredContent.state['tracks.0.isGroupExpanded'].value, true);
    assert.equal(svc.commands.filter(command => command.op === 'set').length, 1);
    assert.equal(svc.commands.filter(command => command.op === 'sessionSnapshot').length, 1);
    assert.equal(svc.nativeBitwigVerified, false);
  } finally {
    await session.close();
  }
});
