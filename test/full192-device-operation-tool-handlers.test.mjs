import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const byName = new Map(definitions.map(definition => [definition.name, definition]));
const extensionInstanceId = '00000000-0000-4000-8000-000000000042';
const buildId = 'a'.repeat(64);
const project = 'Offline Device Fixture';
const projectRootId = 'offline-project-root';

function tool(name) {
  const definition = byName.get(name);
  assert.ok(definition, `${name} is registered`);
  return definition;
}

function parse(name, input) {
  return z.object(tool(name).schema).parse(input);
}

function scopedBridge(extraState = {}) {
  return {
    connected: true,
    compatible: true,
    state: { extensionInstanceId, buildId, ...extraState },
  };
}

function scopeRead(path) {
  const values = {
    'project.getRootTrackGroup.channelId': projectRootId,
    'application.projectName': project,
    'project.getRootTrackGroup.exists': true,
  };
  assert.ok(path in values, `unexpected scope read ${path}`);
  return { value: values[path], observedRevision: 1 };
}

test('bitwig_insert_device forwards a validated VST3 request as a synthetic dry-run', async () => {
  const input = parse('bitwig_insert_device', {
    track: { id: 'track-01' },
    source: { kind: 'vst3', id: 'b'.repeat(32) },
    expectedDeviceName: 'Fixture Synth',
    confirm: true,
    dryRun: true,
  });
  const calls = [];
  let focusCalls = 0;
  const service = {
    bridge: scopedBridge(),
    async read(path) { return scopeRead(path); },
    async focusTrack(target) {
      focusCalls++;
      assert.equal(target.id, 'track-01');
      return { id: 'track-01', name: 'Fixture Track', isMaster: false };
    },
    async listDevices(target) {
      assert.deepEqual(target, { id: 'track-01' });
      return { success: true, count: 0, devices: [] };
    },
    async call(command) {
      calls.push(structuredClone(command));
      if (command.op === 'inspect') return { success: true, data: { context: 'insert-context' } };
      if (command.op === 'invoke') return { success: true, verified: false, executed: false, state: 'DRY_RUN' };
      throw new Error(`unexpected command ${command.op}`);
    },
  };

  const result = await tool('bitwig_insert_device').handler(service, input);

  assert.equal(focusCalls, 2);
  assert.equal(result.state, 'DRY_RUN');
  assert.equal(result.executed, false);
  const insert = calls.find(command => command.op === 'invoke');
  assert.equal(insert.path, 'cursorTrack.endOfDeviceChainInsertionPoint');
  assert.equal(insert.method, 'insertVST3Device');
  assert.deepEqual(insert.args, ['b'.repeat(32)]);
  assert.equal(insert.dryRun, true);
});

test('bitwig_get_device verifies a synthetic registered value page under the expected project scope', async () => {
  const input = parse('bitwig_get_device', {
    track: { id: 'track-01' },
    device: { id: 'device-01' },
  });
  const target = 'devices.0.name';
  const sample = { target, context: 'device-context', value: 'EQ+' };
  const snapshot = {
    success: true,
    verified: true,
    executed: false,
    projectIdentity: { project, projectRootId },
    coverage: {
      prefix: 'devices.0.',
      offset: 0,
      limit: 256,
      totalRegisteredValues: 1,
      returnedEntries: 1,
      nextOffset: null,
      valuesRead: 1,
      unavailableTargets: 0,
      failedValues: 0,
    },
    entries: [{ target, verified: true, sample }],
    data: { [target]: sample },
  };
  const calls = [];
  const service = {
    bridge: scopedBridge(),
    async device(track, device) {
      assert.deepEqual(track, input.track);
      assert.deepEqual(device, input.device);
      return { id: 'device-01', handle: 'devices.0', name: 'EQ+', context: 'device-context' };
    },
    async call(command) {
      calls.push(structuredClone(command));
      if (command.op === 'projectIdentity') {
        return { success: true, executed: false, data: { project, projectRootId } };
      }
      if (command.op === 'read') {
        assert.equal(command.path, target);
        return { success: true, verified: true, executed: false, value: 'EQ+', context: 'device-context' };
      }
      if (command.op === 'sessionSnapshot') {
        assert.equal(command.path, 'devices.0.');
        assert.equal(command.offset, 0);
        assert.equal(command.limit, 256);
        return snapshot;
      }
      throw new Error(`unexpected command ${command.op}`);
    },
  };

  const result = await tool('bitwig_get_device').handler(service, input);

  assert.equal(result.success, true);
  assert.equal(result.verified, true);
  assert.equal(result.device.name, 'EQ+');
  assert.deepEqual(result.state[target], sample);
  assert.equal(calls.filter(command => command.op === 'sessionSnapshot').length, 1);
});

test('bitwig_set_parameter resolves a synthetic parameter and sends only a dry-run direct set', async () => {
  const input = parse('bitwig_set_parameter', {
    track: { id: 'track-01' },
    device: { id: 'device-01' },
    parameter: { id: 'gain' },
    value: 0.7,
    confirm: true,
    dryRun: true,
  });
  const calls = [];
  const service = {
    async parameters(track, device) {
      assert.deepEqual(track, input.track);
      assert.deepEqual(device, input.device);
      return {
        device: { id: 'device-01', slot: 'tracks.0.devices.0', context: 'device-context' },
        parameters: [{ id: 'gain', name: 'Gain', value: 0.4 }],
      };
    },
    async call(command) {
      calls.push(structuredClone(command));
      return { success: true, verified: false, executed: false, state: 'DRY_RUN' };
    },
  };

  const result = await tool('bitwig_set_parameter').handler(service, input);

  assert.equal(result.state, 'DRY_RUN');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].op, 'setDirect');
  assert.equal(calls[0].slot, 'tracks.0.devices.0');
  assert.equal(calls[0].parameterId, 'gain');
  assert.equal(calls[0].context, 'device-context');
  assert.equal(calls[0].value, 0.7);
  assert.equal(calls[0].dryRun, true);
});

test('bitwig_increment_bound_parameter dry-run performs scoped synthetic reads without incrementing', async () => {
  const input = parse('bitwig_increment_bound_parameter', {
    expectedScope: { project, projectRootId, extensionInstanceId, buildId },
    path: 'devices.0',
    parameterId: 'gain',
    context: 'device-context',
    expectedCurrent: 0.5,
    expectedParameterName: 'Gain',
    delta: 0.1,
    confirm: true,
    dryRun: true,
  });
  const calls = [];
  const service = {
    bridge: scopedBridge({ directParameterIncrementVersion: 1 }),
    async read(path) { return scopeRead(path); },
    async call(command) {
      calls.push(structuredClone(command));
      if (command.op === 'readDirect') {
        return {
          success: true,
          verified: true,
          executed: false,
          path: 'devices.0',
          parameterId: 'gain',
          context: 'device-context',
          normalized: 0.5,
          revision: 7,
          name: 'Gain',
        };
      }
      throw new Error(`unexpected command ${command.op}`);
    },
  };

  const result = await tool('bitwig_increment_bound_parameter').handler(service, input);

  assert.equal(result.success, true);
  assert.equal(result.state, 'DRY_RUN');
  assert.equal(result.previous, 0.5);
  assert.equal(result.requested, 0.6);
  assert.equal(calls.filter(command => command.op === 'readDirect').length, 2);
  assert.equal(calls.some(command => command.op === 'incrementDirect'), false);
});

test('bitwig_parameter_reset forwards state and dry-run reset requests to the synthetic service', async () => {
  const calls = [];
  const service = {
    async call(command) {
      calls.push(structuredClone(command));
      return { success: true, verified: false, executed: false, state: 'DRY_RUN' };
    },
  };
  const stateInput = parse('bitwig_parameter_reset', {
    request: { action: 'state', path: 'tracks.0.volume' },
  });
  const resetInput = parse('bitwig_parameter_reset', {
    request: {
      action: 'reset',
      path: 'tracks.0.volume',
      expectedName: 'Volume',
      expectedCurrent: 0.7,
      expectedRevision: 2,
      context: 'volume-context',
      expectedAfter: 0.5,
      confirm: true,
      dryRun: true,
    },
  });

  const state = await tool('bitwig_parameter_reset').handler(service, stateInput);
  const reset = await tool('bitwig_parameter_reset').handler(service, resetInput);

  assert.equal(state.state, 'DRY_RUN');
  assert.equal(reset.state, 'DRY_RUN');
  assert.deepEqual(calls, [
    { op: 'parameterReset', action: 'state', path: 'tracks.0.volume' },
    { op: 'parameterReset', ...resetInput.request },
  ]);
});

async function callThroughOfflineMcp(name, input, service) {
  const session = await connectOfflineMcpClient(service);
  try {
    const response = await session.client.callTool({ name, arguments: input });
    assert.equal(response.isError, false, `${name} MCP SDK call succeeds`);
    assert.ok(response.structuredContent, `${name} returns structured content`);
    return response.structuredContent;
  } finally {
    await session.close();
  }
}

test('device operation tools pass their schema-valid offline cases through the registered MCP SDK client', async t => {
  await t.test('bitwig_insert_device', async () => {
    const input = parse('bitwig_insert_device', {
      track: { id: 'track-01' },
      source: { kind: 'vst3', id: 'b'.repeat(32) },
      expectedDeviceName: 'Fixture Synth',
      confirm: true,
      dryRun: true,
    });
    const calls = [];
    let focusCalls = 0;
    const service = {
      bridge: scopedBridge(),
      async read(path) { return scopeRead(path); },
      async focusTrack(target) {
        focusCalls++;
        assert.equal(target.id, 'track-01');
        return { id: 'track-01', name: 'Fixture Track', isMaster: false };
      },
      async listDevices(target) {
        assert.deepEqual(target, { id: 'track-01' });
        return { success: true, count: 0, devices: [] };
      },
      async call(command) {
        calls.push(structuredClone(command));
        if (command.op === 'inspect') return { success: true, data: { context: 'insert-context' } };
        if (command.op === 'invoke') return { success: true, verified: false, executed: false, state: 'DRY_RUN' };
        throw new Error(`unexpected command ${command.op}`);
      },
    };

    const result = await callThroughOfflineMcp('bitwig_insert_device', input, service);

    assert.equal(focusCalls, 2);
    assert.equal(result.state, 'DRY_RUN');
    assert.equal(result.executed, false);
    const insert = calls.find(command => command.op === 'invoke');
    assert.equal(insert.path, 'cursorTrack.endOfDeviceChainInsertionPoint');
    assert.equal(insert.method, 'insertVST3Device');
    assert.deepEqual(insert.args, ['b'.repeat(32)]);
    assert.equal(insert.dryRun, true);
  });

  await t.test('bitwig_get_device', async () => {
    const input = parse('bitwig_get_device', {
      track: { id: 'track-01' },
      device: { id: 'device-01' },
    });
    const target = 'devices.0.name';
    const sample = { target, context: 'device-context', value: 'EQ+' };
    const snapshot = {
      success: true,
      verified: true,
      executed: false,
      projectIdentity: { project, projectRootId },
      coverage: {
        prefix: 'devices.0.',
        offset: 0,
        limit: 256,
        totalRegisteredValues: 1,
        returnedEntries: 1,
        nextOffset: null,
        valuesRead: 1,
        unavailableTargets: 0,
        failedValues: 0,
      },
      entries: [{ target, verified: true, sample }],
      data: { [target]: sample },
    };
    const calls = [];
    const service = {
      bridge: scopedBridge(),
      async device(track, device) {
        assert.deepEqual(track, input.track);
        assert.deepEqual(device, input.device);
        return { id: 'device-01', handle: 'devices.0', name: 'EQ+', context: 'device-context' };
      },
      async call(command) {
        calls.push(structuredClone(command));
        if (command.op === 'projectIdentity') {
          return { success: true, executed: false, data: { project, projectRootId } };
        }
        if (command.op === 'read') {
          assert.equal(command.path, target);
          return { success: true, verified: true, executed: false, value: 'EQ+', context: 'device-context' };
        }
        if (command.op === 'sessionSnapshot') {
          assert.equal(command.path, 'devices.0.');
          assert.equal(command.offset, 0);
          assert.equal(command.limit, 256);
          return snapshot;
        }
        throw new Error(`unexpected command ${command.op}`);
      },
    };

    const result = await callThroughOfflineMcp('bitwig_get_device', input, service);

    assert.equal(result.success, true);
    assert.equal(result.verified, true);
    assert.equal(result.device.name, 'EQ+');
    assert.deepEqual(result.state[target], sample);
    assert.equal(calls.filter(command => command.op === 'sessionSnapshot').length, 1);
  });

  await t.test('bitwig_set_parameter', async () => {
    const input = parse('bitwig_set_parameter', {
      track: { id: 'track-01' },
      device: { id: 'device-01' },
      parameter: { id: 'gain' },
      value: 0.7,
      confirm: true,
      dryRun: true,
    });
    const calls = [];
    const service = {
      async parameters(track, device) {
        assert.deepEqual(track, input.track);
        assert.deepEqual(device, input.device);
        return {
          device: { id: 'device-01', slot: 'tracks.0.devices.0', context: 'device-context' },
          parameters: [{ id: 'gain', name: 'Gain', value: 0.4 }],
        };
      },
      async call(command) {
        calls.push(structuredClone(command));
        return { success: true, verified: false, executed: false, state: 'DRY_RUN' };
      },
    };

    const result = await callThroughOfflineMcp('bitwig_set_parameter', input, service);

    assert.equal(result.state, 'DRY_RUN');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].op, 'setDirect');
    assert.equal(calls[0].slot, 'tracks.0.devices.0');
    assert.equal(calls[0].parameterId, 'gain');
    assert.equal(calls[0].context, 'device-context');
    assert.equal(calls[0].value, 0.7);
    assert.equal(calls[0].dryRun, true);
  });

  await t.test('bitwig_increment_bound_parameter', async () => {
    const input = parse('bitwig_increment_bound_parameter', {
      expectedScope: { project, projectRootId, extensionInstanceId, buildId },
      path: 'devices.0',
      parameterId: 'gain',
      context: 'device-context',
      expectedCurrent: 0.5,
      expectedParameterName: 'Gain',
      delta: 0.1,
      confirm: true,
      dryRun: true,
    });
    const calls = [];
    const service = {
      bridge: scopedBridge({ directParameterIncrementVersion: 1 }),
      async read(path) { return scopeRead(path); },
      async call(command) {
        calls.push(structuredClone(command));
        if (command.op === 'readDirect') {
          return {
            success: true,
            verified: true,
            executed: false,
            path: 'devices.0',
            parameterId: 'gain',
            context: 'device-context',
            normalized: 0.5,
            revision: 7,
            name: 'Gain',
          };
        }
        throw new Error(`unexpected command ${command.op}`);
      },
    };

    const result = await callThroughOfflineMcp('bitwig_increment_bound_parameter', input, service);

    assert.equal(result.success, true);
    assert.equal(result.state, 'DRY_RUN');
    assert.equal(result.previous, 0.5);
    assert.equal(result.requested, 0.6);
    assert.equal(calls.filter(command => command.op === 'readDirect').length, 2);
    assert.equal(calls.some(command => command.op === 'incrementDirect'), false);
  });

  await t.test('bitwig_parameter_reset state request', async () => {
    const calls = [];
    const service = {
      async call(command) {
        calls.push(structuredClone(command));
        return { success: true, verified: false, executed: false, state: 'DRY_RUN' };
      },
    };
    const input = parse('bitwig_parameter_reset', {
      request: { action: 'state', path: 'tracks.0.volume' },
    });

    const result = await callThroughOfflineMcp('bitwig_parameter_reset', input, service);

    assert.equal(result.state, 'DRY_RUN');
    assert.deepEqual(calls, [{ op: 'parameterReset', action: 'state', path: 'tracks.0.volume' }]);
  });

  await t.test('bitwig_parameter_reset dry-run reset request', async () => {
    const calls = [];
    const service = {
      async call(command) {
        calls.push(structuredClone(command));
        return { success: true, verified: false, executed: false, state: 'DRY_RUN' };
      },
    };
    const input = parse('bitwig_parameter_reset', {
      request: {
        action: 'reset',
        path: 'tracks.0.volume',
        expectedName: 'Volume',
        expectedCurrent: 0.7,
        expectedRevision: 2,
        context: 'volume-context',
        expectedAfter: 0.5,
        confirm: true,
        dryRun: true,
      },
    });

    const result = await callThroughOfflineMcp('bitwig_parameter_reset', input, service);

    assert.equal(result.state, 'DRY_RUN');
    assert.deepEqual(calls, [{ op: 'parameterReset', ...input.request }]);
  });
});
