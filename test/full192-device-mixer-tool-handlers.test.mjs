import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { createService, definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const byName = new Map(definitions.map(definition => [definition.name, definition]));
const context = 'offline-device-tool-context';
const track = { id: 'track-01' };
const device = { id: 'device-01' };
const sharedReceipt = {
  success: true,
  verified: false,
  executed: false,
  executionUnknown: false,
  state: 'OFFLINE_FIXTURE',
};

const writeContext = {
  context,
  confirm: true,
  dryRun: true,
};

const directCallCases = [
  {
    tool: 'bitwig_get_ranged_value',
    input: { path: 'tracks.0.volume' },
    command: parsed => ({ op: 'rangedValue', path: parsed.path }),
  },
  {
    tool: 'bitwig_get_parameter_automation',
    input: { path: 'tracks.0.devices.0.parameters.gain' },
    command: parsed => ({ op: 'parameterAutomation', action: 'state', path: parsed.path }),
  },
  {
    tool: 'bitwig_list_bound_parameters',
    input: { path: 'cursorDevice' },
    command: parsed => ({ op: 'boundParameters', ...parsed }),
  },
  {
    tool: 'bitwig_set_bound_parameter',
    input: {
      path: 'cursorDevice.remoteControls.0',
      parameterId: 'gain',
      context,
      value: 0.65,
    },
    command: parsed => ({ op: 'setDirect', ...parsed }),
  },
  {
    tool: 'bitwig_get_drum_pad_bank',
    input: {},
    command: parsed => ({ op: 'drumPadControl', action: 'state', ...parsed }),
  },
  {
    tool: 'bitwig_set_drum_pad_value',
    input: {
      request: {
        ...writeContext,
        index: 2,
        expectedPadId: 'pad-channel-id',
        property: 'volume',
        value: 0.5,
        expectedCurrent: 0.75,
        allowUnverifiedAudibleImpact: true,
      },
    },
    command: parsed => ({ op: 'drumPadControl', action: 'set', ...parsed.request }),
  },
  {
    tool: 'bitwig_select_drum_pad',
    input: {
      ...writeContext,
      index: 3,
      expectedPadId: 'pad-channel-id',
      expectedCurrent: false,
      acknowledgeSelectionChange: true,
    },
    command: parsed => ({ op: 'drumPadControl', action: 'select', ...parsed }),
  },
  {
    tool: 'bitwig_scroll_drum_pad_bank',
    input: {
      context,
      targetOffset: 16,
      expectedCurrentOffset: 0,
      expectedCount: 128,
      confirm: true,
      acknowledgeBankRetarget: true,
    },
    command: parsed => ({ op: 'drumPadControl', action: 'scroll', ...parsed }),
  },
  {
    tool: 'bitwig_get_drum_pad_mix_state',
    input: {},
    command: parsed => ({ op: 'drumPadMix', action: 'state', ...parsed }),
  },
  {
    tool: 'bitwig_unmute_all_drum_pads',
    input: {
      ...writeContext,
      expectedCurrent: true,
      acknowledgeDeviceWideChange: true,
      allowUnverifiedAudibleImpact: true,
    },
    command: parsed => ({ op: 'drumPadMix', action: 'unmute', ...parsed }),
  },
  {
    tool: 'bitwig_unsolo_all_drum_pads',
    input: {
      ...writeContext,
      expectedCurrent: true,
      acknowledgeDeviceWideChange: true,
      allowUnverifiedAudibleImpact: true,
    },
    command: parsed => ({ op: 'drumPadMix', action: 'unsolo', ...parsed }),
  },
  {
    tool: 'bitwig_get_groove_profile',
    input: {},
    command: parsed => ({ op: 'grooveProfile', action: 'state', ...parsed }),
  },
  {
    tool: 'bitwig_apply_groove_profile',
    input: {
      context,
      expectedCurrent: {
        enabled: 0, shuffleAmount: 0, shuffleRate: 0,
        accentAmount: 0, accentRate: 0, accentPhase: 0,
      },
      changes: { shuffleAmount: 0.2, enabled: 1 },
      confirm: true,
      acknowledgeProjectWideChange: true,
      dryRun: true,
    },
    command: parsed => ({ op: 'grooveProfile', action: 'apply', ...parsed }),
  },
  {
    tool: 'bitwig_get_project_mix_state',
    input: {},
    command: parsed => ({ op: 'projectMix', action: 'state', ...parsed }),
  },
  {
    tool: 'bitwig_unsolo_project',
    input: {
      ...writeContext,
      expectedCurrent: true,
      acknowledgeProjectWideChange: true,
      allowUnverifiedAudibleImpact: true,
    },
    command: parsed => ({ op: 'projectMix', action: 'unsolo', ...parsed }),
  },
  {
    tool: 'bitwig_unmute_project',
    input: {
      ...writeContext,
      expectedCurrent: true,
      acknowledgeProjectWideChange: true,
      allowUnverifiedAudibleImpact: true,
    },
    command: parsed => ({ op: 'projectMix', action: 'unmute', ...parsed }),
  },
  {
    tool: 'bitwig_unarm_project',
    input: {
      ...writeContext,
      expectedCurrent: true,
      acknowledgeProjectWideChange: true,
      allowUnverifiedAudibleImpact: true,
    },
    command: parsed => ({ op: 'projectMix', action: 'unarm', ...parsed }),
  },
  {
    tool: 'bitwig_get_cursor_device_state',
    input: {},
    command: parsed => ({ op: 'cursorDeviceControls', action: 'state', ...parsed }),
  },
  {
    tool: 'bitwig_set_cursor_device_enabled',
    input: {
      ...writeContext,
      expectedCurrent: true,
      value: false,
      allowUnverifiedAudibleImpact: true,
    },
    command: parsed => ({ op: 'cursorDeviceControls', action: 'enabled', ...parsed }),
  },
  {
    tool: 'bitwig_set_cursor_device_view',
    input: {
      ...writeContext,
      expectedCurrent: false,
      value: true,
      property: 'expanded',
      acknowledgeViewChange: true,
    },
    command: parsed => ({ op: 'cursorDeviceControls', action: 'view', ...parsed }),
  },
  {
    tool: 'bitwig_navigate_device_cursor',
    input: {
      ...writeContext,
      direction: 'next',
      expectedPosition: 1,
      expectedName: 'Observed Device',
      acknowledgeCursorRetarget: true,
    },
    command: parsed => ({ op: 'cursorDeviceControls', action: 'navigate', ...parsed }),
  },
  {
    tool: 'bitwig_get_device_sibling_chain',
    input: {},
    command: parsed => ({ op: 'deviceSiblingChain', ...parsed }),
  },
  {
    tool: 'bitwig_set_send_value',
    input: {
      request: {
        path: 'tracks.0',
        expectedChannelId: 'track-channel-id',
        expectedProjectRootId: 'project-root-id',
        expectedExtensionInstanceId: '00000000-0000-4000-8000-000000000003',
        sendIndex: 0,
        expectedSendName: 'FX 1',
        context,
        expectedCurrent: 0,
        value: 0.3,
        confirm: true,
        dryRun: true,
      },
    },
    command: parsed => ({ op: 'sendValue', ...parsed.request }),
  },
];

for (const { tool, input, command } of directCallCases) {
  test(tool + ' validates its Zod shape and dispatches the expected synthetic command', async () => {
    const definition = byName.get(tool);
    assert.ok(definition, tool + ' is present in the registry');
    const parsed = z.object(definition.schema).parse(input);
    const calls = [];
    const service = {
      call: async actual => {
        calls.push(structuredClone(actual));
        return sharedReceipt;
      },
    };

    const result = await definition.handler(service, parsed);

    assert.deepEqual(calls, [command(parsed)]);
    assert.equal(result, sharedReceipt);
  });
}

test('device and mixer dispatch cases pass through the registered MCP SDK call handler', async () => {
  const calls = [];
  const session = await connectOfflineMcpClient({
    async call(command) { calls.push(structuredClone(command)); return sharedReceipt; },
  });
  try {
    for (const scenario of directCallCases) {
      const definition = byName.get(scenario.tool);
      const parsed = z.object(definition.schema).parse(scenario.input);
      const response = await session.client.callTool({name: scenario.tool, arguments: scenario.input});
      assert.notEqual(response.isError, true, `${scenario.tool} returned an MCP error`);
      assert.equal(response.structuredContent.success, true, `${scenario.tool} lost its synthetic receipt`);
      assert.deepEqual(calls.at(-1), scenario.command(parsed), `${scenario.tool} changed its command`);
    }
    assert.equal(calls.length, directCallCases.length);
  } finally {
    await session.close();
  }
});

async function callThroughOfflineMcp(tool, input, service) {
  const session = await connectOfflineMcpClient(service);
  try {
    const response = await session.client.callTool({ name: tool, arguments: input });
    assert.equal(response.isError, false, `${tool} MCP SDK call succeeds`);
    assert.ok(response.structuredContent, `${tool} returns structured content`);
    return response.structuredContent;
  } finally {
    await session.close();
  }
}

test('bitwig_list_bound_parameters returns concrete synthetic parameter data through the registered MCP SDK', async () => {
  const input = z.object(byName.get('bitwig_list_bound_parameters').schema).parse({ path: 'cursorDevice' });
  const commands = [];
  const receipt = {
    success: true,
    verified: true,
    state: 'TARGET_STATE_READ',
    data: {
      context: 'offline-cursor-device-parameters-context',
      parameters: [
        {
          id: 'gain',
          name: 'Gain',
          normalized: 0.61,
          revision: 4,
          observedAt: 1_798_000_000_000,
          display: '-3.2 dB',
          displayRevision: 2,
        },
        {
          id: 'cutoff',
          name: 'Cutoff',
          normalized: 0.37,
          revision: 7,
          observedAt: 1_798_000_000_010,
          display: '1.4 kHz',
          displayRevision: 3,
        },
      ],
    },
  };
  const result = await callThroughOfflineMcp('bitwig_list_bound_parameters', input, {
    async call(command) {
      commands.push(structuredClone(command));
      return receipt;
    },
  });

  assert.deepEqual(commands, [{ op: 'boundParameters', path: 'cursorDevice' }]);
  const { requestId, ...sdkResult } = result;
  assert.match(requestId, /^[0-9a-f-]{36}$/i);
  assert.deepEqual(sdkResult, receipt);
  assert.equal(sdkResult.data.context, 'offline-cursor-device-parameters-context');
  assert.deepEqual(sdkResult.data.parameters.map(({ id, name, normalized, revision, display }) => ({
    id, name, normalized, revision, display,
  })), [
    { id: 'gain', name: 'Gain', normalized: 0.61, revision: 4, display: '-3.2 dB' },
    { id: 'cutoff', name: 'Cutoff', normalized: 0.37, revision: 7, display: '1.4 kHz' },
  ]);
});

test('remaining device reads and guarded parent-navigation DryRun pass through the MCP SDK', async t => {
  await t.test('bitwig_list_devices', async () => {
    const input = z.object(byName.get('bitwig_list_devices').schema).parse({ track });
    const calls = [];
    const receipt = { success: true, count: 1, devices: [{ id: device.id, name: 'Synth' }] };
    const result = await callThroughOfflineMcp('bitwig_list_devices', input, {
      async listDevices(actualTrack) {
        calls.push(structuredClone(actualTrack));
        return receipt;
      },
    });

    assert.deepEqual(calls, [input.track]);
    const { requestId, ...sdkResult } = result;
    assert.match(requestId, /^[0-9a-f-]{36}$/i);
    assert.deepEqual(sdkResult, receipt);
  });

  await t.test('bitwig_list_device_parameters', async () => {
    const input = z.object(byName.get('bitwig_list_device_parameters').schema).parse({ track, device });
    const calls = [];
    const receipt = {
      success: true,
      device: { id: device.id, name: 'Synth' },
      parameters: [{ id: 'gain', name: 'Gain', value: 0.5 }],
    };
    const result = await callThroughOfflineMcp('bitwig_list_device_parameters', input, {
      async parameters(actualTrack, actualDevice) {
        calls.push({ track: structuredClone(actualTrack), device: structuredClone(actualDevice) });
        return receipt;
      },
    });

    assert.deepEqual(calls, [{ track: input.track, device: input.device }]);
    const { requestId, ...sdkResult } = result;
    assert.match(requestId, /^[0-9a-f-]{36}$/i);
    assert.deepEqual(sdkResult, receipt);
  });

  await t.test('bitwig_get_parameter', async () => {
    const input = z.object(byName.get('bitwig_get_parameter').schema).parse({
      track,
      device,
      parameter: { name: 'Gain' },
    });
    const calls = [];
    const result = await callThroughOfflineMcp('bitwig_get_parameter', input, {
      async parameters(actualTrack, actualDevice) {
        calls.push({ track: structuredClone(actualTrack), device: structuredClone(actualDevice) });
        return {
          device: { id: device.id, name: 'Synth' },
          parameters: [{ id: 'gain', name: 'Gain', value: 0.5 }],
        };
      },
    });

    assert.deepEqual(calls, [{ track: input.track, device: input.device }]);
    const { requestId, ...sdkResult } = result;
    assert.match(requestId, /^[0-9a-f-]{36}$/i);
    assert.equal(sdkResult.success, true);
    assert.equal(sdkResult.verified, true);
    assert.deepEqual(sdkResult.parameter, { id: 'gain', name: 'Gain', value: 0.5, index: 0 });
  });

  await t.test('bitwig_get_device_container_state', async () => {
    const input = z.object(byName.get('bitwig_get_device_container_state').schema).parse({ kind: 'features' });
    const calls = [];
    const result = await callThroughOfflineMcp('bitwig_get_device_container_state', input, {
      async call(command) {
        calls.push(structuredClone(command));
        return sharedReceipt;
      },
    });

    assert.deepEqual(calls, [{
      op: 'deviceContainerNavigation',
      action: 'state',
      kind: 'features',
      boundary: 'first',
    }]);
    const { requestId, ...sdkResult } = result;
    assert.match(requestId, /^[0-9a-f-]{36}$/i);
    assert.deepEqual(sdkResult, sharedReceipt);
  });

  await t.test('bitwig_device_container_window read-only state', async () => {
    const input = z.object(byName.get('bitwig_device_container_window').schema).parse({
      action: 'state',
      kind: 'layer',
      scope: 'containers',
      includeItems: false,
    });
    const calls = [];
    const result = await callThroughOfflineMcp('bitwig_device_container_window', input, {
      async call(command) {
        calls.push(structuredClone(command));
        return sharedReceipt;
      },
    });

    assert.deepEqual(calls, [{
      op: 'deviceContainerWindow',
      action: 'state',
      kind: 'layer',
      scope: 'containers',
      includeItems: false,
    }]);
    const { requestId, ...sdkResult } = result;
    assert.match(requestId, /^[0-9a-f-]{36}$/i);
    assert.deepEqual(sdkResult, sharedReceipt);
  });

  await t.test('bitwig_navigate_parent_device dry run', async () => {
    const input = z.object(byName.get('bitwig_navigate_parent_device').schema).parse({
      ...writeContext,
      expectedName: 'Observed Parent',
      expectedPosition: 0,
      acknowledgeCursorRetarget: true,
      targetPath: 'tracks.0.devices.0',
    });
    const calls = [];
    const result = await callThroughOfflineMcp('bitwig_navigate_parent_device', input, {
      async call(command) {
        calls.push(structuredClone(command));
        return sharedReceipt;
      },
    });

    assert.deepEqual(calls, [{
      op: 'deviceContainerNavigation',
      action: 'parent',
      kind: 'parent',
      ...input,
    }]);
    assert.equal(calls[0].dryRun, true);
    assert.equal(result.executed, false);
    assert.equal(result.executionUnknown, false);
  });
});

test('remaining schema-guarded device operations pass through the MCP SDK only as DryRun', async t => {
  const dryRunReceipt = {
    success: true,
    verified: false,
    executed: false,
    executionUnknown: false,
    state: 'DRY_RUN',
  };

  await t.test('bitwig_enter_device_chain', async () => {
    const input = z.object(byName.get('bitwig_enter_device_chain').schema).parse({
      context,
      expectedName: 'Observed Layer',
      expectedPosition: 0,
      confirm: true,
      dryRun: true,
      acknowledgeCursorRetarget: true,
      kind: 'layer',
      index: 1,
      boundary: 'first',
    });
    const calls = [];
    const result = await callThroughOfflineMcp('bitwig_enter_device_chain', input, {
      async call(command) {
        calls.push(structuredClone(command));
        return dryRunReceipt;
      },
    });

    assert.deepEqual(calls, [{ op: 'deviceContainerNavigation', action: 'enter', ...input }]);
    assert.equal(calls[0].dryRun, true);
    assert.equal(result.state, 'DRY_RUN');
    assert.equal(result.executed, false);
    assert.equal(result.executionUnknown, false);
    assert.equal(result.preview.requested, true);
    assert.equal(result.preview.targetMutationVerifiedByPreview, false);
  });

  await t.test('bitwig_increment_value', async () => {
    const input = z.object(byName.get('bitwig_increment_value').schema).parse({
      path: 'tracks.0.volume',
      delta: 0.1,
      expectedCurrent: 0.5,
      confirm: true,
      dryRun: true,
    });
    const calls = [];
    const result = await callThroughOfflineMcp('bitwig_increment_value', input, {
      async increment(path, delta, args) {
        calls.push([path, delta, structuredClone(args)]);
        return dryRunReceipt;
      },
    });

    assert.deepEqual(calls, [[input.path, input.delta, input]]);
    assert.equal(calls[0][2].dryRun, true);
    assert.equal(result.state, 'DRY_RUN');
    assert.equal(result.executed, false);
    assert.equal(result.executionUnknown, false);
    assert.equal(result.preview.requested, true);
    assert.equal(result.preview.targetMutationVerifiedByPreview, false);
  });

  await t.test('bitwig_delete_parameter_automation', async () => {
    const input = z.object(byName.get('bitwig_delete_parameter_automation').schema).parse({
      path: 'tracks.0.devices.0.parameters.gain',
      expectedName: 'Gain',
      expectedCurrent: false,
      confirm: true,
      dryRun: true,
    });
    const calls = [];
    const result = await callThroughOfflineMcp('bitwig_delete_parameter_automation', input, {
      async clearParameterAutomation(args) {
        calls.push(structuredClone(args));
        return dryRunReceipt;
      },
    });

    assert.deepEqual(calls, [input]);
    assert.equal(calls[0].dryRun, true);
    assert.equal(result.state, 'DRY_RUN');
    assert.equal(result.executed, false);
    assert.equal(result.executionUnknown, false);
    assert.equal(result.preview.requested, true);
    assert.equal(result.preview.targetMutationVerifiedByPreview, false);
  });
});

test('bitwig_bind_device SDK route records the binding request only in a disconnected synthetic service', async () => {
  const input = z.object(byName.get('bitwig_bind_device').schema).parse({ track, device });
  const deviceCalls = [];
  const invokeCalls = [];
  const receipt = {
    success: true,
    verified: false,
    executed: false,
    executionUnknown: false,
    state: 'OFFLINE_SYNTHETIC_BIND',
  };
  const service = {
    bridge: { connected: false, compatible: false, state: null },
    async device(actualTrack, actualDevice) {
      deviceCalls.push({ track: structuredClone(actualTrack), device: structuredClone(actualDevice) });
      return { handle: 'tracks.0.devices.1' };
    },
    async invoke(...args) {
      invokeCalls.push(structuredClone(args));
      return receipt;
    },
  };

  const result = await callThroughOfflineMcp('bitwig_bind_device', input, service);

  assert.deepEqual(deviceCalls, [{ track: input.track, device: input.device }]);
  assert.deepEqual(invokeCalls, [[
    'cursorDevice',
    'selectDevice',
    [{ handle: 'tracks.0.devices.1' }],
    'cursorDevice.equals.tracks.0.devices.1',
    true,
  ]]);
  assert.equal(service.bridge.connected, false);
  const { requestId, ...sdkResult } = result;
  assert.match(requestId, /^[0-9a-f-]{36}$/i);
  assert.deepEqual(sdkResult, receipt);
});

test('bitwig_set_bound_parameter unknown receipt blocks a second call through the real service adapter', async () => {
  const definition = byName.get('bitwig_set_bound_parameter');
  const parsed = z.object(definition.schema).parse({
    path: 'cursorDevice.remoteControls.0',
    parameterId: 'gain',
    context,
    value: 0.65,
  });
  const commands = [];
  const bridge = {
    connected: true,
    compatible: true,
    state: {
      buildId: 'b'.repeat(64),
      extensionInstanceId: '00000000-0000-4000-8000-000000000043',
    },
    async call(command) {
      commands.push(structuredClone(command));
      return {
        success: false,
        verified: false,
        executed: null,
        executionUnknown: true,
        state: 'EXECUTION_UNKNOWN',
      };
    },
  };
  const service = createService(bridge);

  const first = await definition.handler(service, parsed);

  assert.deepEqual(commands, [{ op: 'setDirect', ...parsed }]);
  assert.equal(first.executionUnknown, true);
  assert.equal(service.nativeSafety.status.quarantined, true);
  await assert.rejects(
    definition.handler(service, parsed),
    error => error.code === 'NATIVE_SCOPE_QUARANTINED',
  );
  assert.equal(commands.length, 1);
});

test('bitwig_list_devices forwards the track target to the service adapter', async () => {
  const definition = byName.get('bitwig_list_devices');
  const parsed = z.object(definition.schema).parse({ track });
  const calls = [];
  const receipt = { success: true, devices: [{ id: 'device-01' }] };
  const service = {
    listDevices: async actual => {
      calls.push(structuredClone(actual));
      return receipt;
    },
  };

  const result = await definition.handler(service, parsed);

  assert.deepEqual(calls, [parsed.track]);
  assert.equal(result, receipt);
});

test('bitwig_list_device_parameters forwards both pinned targets to the service adapter', async () => {
  const definition = byName.get('bitwig_list_device_parameters');
  const parsed = z.object(definition.schema).parse({ track, device });
  const calls = [];
  const receipt = { device, parameters: [{ id: 'gain', name: 'Gain', value: 0.5 }] };
  const service = {
    parameters: async (actualTrack, actualDevice) => {
      calls.push({ track: structuredClone(actualTrack), device: structuredClone(actualDevice) });
      return receipt;
    },
  };

  const result = await definition.handler(service, parsed);

  assert.deepEqual(calls, [{ track: parsed.track, device: parsed.device }]);
  assert.equal(result, receipt);
});

test('bitwig_get_parameter resolves the selected named parameter from synthetic device data', async () => {
  const definition = byName.get('bitwig_get_parameter');
  const parsed = z.object(definition.schema).parse({ track, device, parameter: { name: 'Gain' } });
  const calls = [];
  const service = {
    parameters: async (actualTrack, actualDevice) => {
      calls.push({ track: structuredClone(actualTrack), device: structuredClone(actualDevice) });
      return {
        device: { id: device.id, name: 'Synth' },
        parameters: [{ id: 'gain', name: 'Gain', value: 0.5 }],
      };
    },
  };

  const result = await definition.handler(service, parsed);

  assert.deepEqual(calls, [{ track: parsed.track, device: parsed.device }]);
  assert.equal(result.success, true);
  assert.equal(result.verified, true);
  assert.equal(result.parameter.id, 'gain');
  assert.equal(result.parameter.name, 'Gain');
  assert.equal(result.parameter.value, 0.5);
  assert.equal(result.parameter.index, 0);
});

test('bitwig_get_parameter rejects duplicate exact names from synthetic device data', async () => {
  const definition = byName.get('bitwig_get_parameter');
  const parsed = z.object(definition.schema).parse({ track, device, parameter: { name: 'Gain' } });
  const calls = [];
  const service = {
    parameters: async (actualTrack, actualDevice) => {
      calls.push({ track: structuredClone(actualTrack), device: structuredClone(actualDevice) });
      return {
        device: { id: device.id, name: 'Synth' },
        parameters: [
          { id: 'gain-a', name: 'Gain', value: 0.25 },
          { id: 'gain-b', name: 'Gain', value: 0.75 },
        ],
      };
    },
  };

  await assert.rejects(
    definition.handler(service, parsed),
    error => error.code === 'AMBIGUOUS_PARAMETER',
  );

  assert.deepEqual(calls, [{ track: parsed.track, device: parsed.device }]);
});

test('bitwig_set_parameter does not dispatch when its parameter target is ambiguous or missing', async () => {
  const definition = byName.get('bitwig_set_parameter');
  const cases = [
    {
      parameter: { name: 'Gain' },
      parameters: [
        { id: 'gain-a', name: 'Gain', value: 0.25 },
        { id: 'gain-b', name: 'Gain', value: 0.75 },
      ],
      errorCode: 'AMBIGUOUS_PARAMETER',
    },
    {
      parameter: { id: 'missing-gain' },
      parameters: [{ id: 'gain', name: 'Gain', value: 0.5 }],
      errorCode: 'PARAMETER_NOT_FOUND',
    },
  ];

  for (const scenario of cases) {
    const parsed = z.object(definition.schema).parse({
      track,
      device,
      parameter: scenario.parameter,
      value: 0.7,
      confirm: true,
      dryRun: false,
    });
    const parameterReads = [];
    const directWrites = [];
    const service = {
      async parameters(actualTrack, actualDevice) {
        parameterReads.push({ track: structuredClone(actualTrack), device: structuredClone(actualDevice) });
        return {
          device: { id: device.id, slot: 'tracks.0.devices.0', context: 'device-context' },
          parameters: scenario.parameters,
        };
      },
      async call(command) {
        directWrites.push(structuredClone(command));
        return { success: true, verified: true, executed: true };
      },
    };

    await assert.rejects(
      definition.handler(service, parsed),
      error => error.code === scenario.errorCode,
    );

    assert.deepEqual(parameterReads, [{ track: parsed.track, device: parsed.device }]);
    assert.deepEqual(directWrites, []);
  }
});

test('bitwig_bind_device resolves the device handle before selecting it in a fake cursor', async () => {
  const definition = byName.get('bitwig_bind_device');
  const parsed = z.object(definition.schema).parse({ track, device });
  const deviceCalls = [];
  const invokeCalls = [];
  const service = {
    device: async (actualTrack, actualDevice) => {
      deviceCalls.push({ track: structuredClone(actualTrack), device: structuredClone(actualDevice) });
      return { handle: 'tracks.0.devices.1' };
    },
    invoke: async (...args) => {
      invokeCalls.push(args);
      return { success: true, verified: true, executed: true, executionUnknown: false };
    },
  };

  const result = await definition.handler(service, parsed);

  assert.deepEqual(deviceCalls, [{ track: parsed.track, device: parsed.device }]);
  assert.deepEqual(invokeCalls, [[
    'cursorDevice',
    'selectDevice',
    [{ handle: 'tracks.0.devices.1' }],
    'cursorDevice.equals.tracks.0.devices.1',
    true,
  ]]);
  assert.equal(result.success, true);
  assert.equal(result.verified, true);
});

test('bitwig_get_device_container_state performs only a synthetic features-state request', async () => {
  const definition = byName.get('bitwig_get_device_container_state');
  const parsed = z.object(definition.schema).parse({ kind: 'features' });
  const calls = [];
  const service = {
    call: async actual => {
      calls.push(structuredClone(actual));
      return sharedReceipt;
    },
  };

  const result = await definition.handler(service, parsed);

  assert.deepEqual(calls, [{ op: 'deviceContainerNavigation', action: 'state', kind: 'features', boundary: 'first' }]);
  assert.equal(result, sharedReceipt);
});

test('bitwig_device_container_window performs only a synthetic state-window request', async () => {
  const definition = byName.get('bitwig_device_container_window');
  const parsed = z.object(definition.schema).parse({
    action: 'state',
    kind: 'layer',
    scope: 'containers',
    includeItems: false,
  });
  const calls = [];
  const service = {
    call: async actual => {
      calls.push(structuredClone(actual));
      return sharedReceipt;
    },
  };

  const result = await definition.handler(service, parsed);

  assert.deepEqual(calls, [{
    op: 'deviceContainerWindow',
    action: 'state',
    kind: 'layer',
    scope: 'containers',
    includeItems: false,
  }]);
  assert.equal(result, sharedReceipt);
});

test('bitwig_device_container_window routes a guarded absolute-scroll dry-run once', async () => {
  const definition = byName.get('bitwig_device_container_window');
  const parsed = z.object(definition.schema).parse({
    action: 'scroll',
    kind: 'layer',
    scope: 'containers',
    context: 'fresh-layer-scroll-context',
    offset: 8,
    expectedCurrent: 0,
    confirm: true,
    dryRun: true,
    acknowledgeWindowRetarget: true,
  });
  const calls = [];
  const service = {
    call: async actual => {
      calls.push(structuredClone(actual));
      return sharedReceipt;
    },
  };

  const result = await definition.handler(service, parsed);

  assert.deepEqual(calls, [{
    op: 'deviceContainerWindow',
    action: 'scroll',
    kind: 'layer',
    scope: 'containers',
    context: 'fresh-layer-scroll-context',
    offset: 8,
    expectedCurrent: 0,
    confirm: true,
    dryRun: true,
    acknowledgeWindowRetarget: true,
  }]);
  assert.equal(result, sharedReceipt);
});

test('bitwig_enter_device_chain maps a validated DryRun into the synthetic navigation service', async () => {
  const definition = byName.get('bitwig_enter_device_chain');
  const parsed = z.object(definition.schema).parse({
    context,
    expectedName: 'Observed Layer',
    expectedPosition: 0,
    confirm: true,
    dryRun: true,
    acknowledgeCursorRetarget: true,
    kind: 'layer',
    index: 1,
    boundary: 'first',
  });
  const calls = [];
  const service = {
    call: async actual => {
      calls.push(structuredClone(actual));
      return sharedReceipt;
    },
  };

  const result = await definition.handler(service, parsed);

  assert.equal(parsed.dryRun, true);
  assert.deepEqual(calls, [{
    op: 'deviceContainerNavigation',
    action: 'enter',
    ...parsed,
  }]);
  assert.equal(result, sharedReceipt);
});

test('bitwig_navigate_parent_device maps a validated DryRun into the synthetic navigation service', async () => {
  const definition = byName.get('bitwig_navigate_parent_device');
  const parsed = z.object(definition.schema).parse({
    context,
    expectedName: 'Observed Parent',
    expectedPosition: 0,
    confirm: true,
    dryRun: true,
    acknowledgeCursorRetarget: true,
    targetPath: 'tracks.0.devices.0',
  });
  const calls = [];
  const service = {
    call: async actual => {
      calls.push(structuredClone(actual));
      return sharedReceipt;
    },
  };

  const result = await definition.handler(service, parsed);

  assert.equal(parsed.dryRun, true);
  assert.deepEqual(calls, [{
    op: 'deviceContainerNavigation',
    action: 'parent',
    kind: 'parent',
    ...parsed,
  }]);
  assert.equal(result, sharedReceipt);
});

test('bitwig_increment_value passes its validated DryRun only to an in-memory increment mock', async () => {
  const definition = byName.get('bitwig_increment_value');
  const parsed = z.object(definition.schema).parse({
    path: 'tracks.0.volume',
    delta: 0.1,
    expectedCurrent: 0.5,
    confirm: true,
    dryRun: true,
  });
  const calls = [];
  const service = {
    increment: async (...args) => {
      calls.push(structuredClone(args));
      return sharedReceipt;
    },
  };

  const result = await definition.handler(service, parsed);

  assert.equal(parsed.dryRun, true);
  assert.deepEqual(calls, [[parsed.path, parsed.delta, parsed]]);
  assert.equal(result, sharedReceipt);
});

test('bitwig_increment_value passes the service pre-read context and expected value to its dry-run command', async () => {
  const definition = byName.get('bitwig_increment_value');
  const parsed = z.object(definition.schema).parse({
    path: 'tracks.0.volume',
    delta: 0.1,
    expectedCurrent: 0.4,
    confirm: true,
    dryRun: true,
  });
  const commands = [];
  const service = createService({
    async call(command) {
      commands.push(structuredClone(command));
      if (command.op === 'read') {
        return {
          success: true,
          verified: true,
          executed: false,
          value: 0.4,
          context: 'observed-volume-context',
          observedRevision: 7,
        };
      }
      if (command.op === 'increment') {
        return {
          success: true,
          verified: false,
          executed: false,
          state: 'DRY_RUN',
          previous: 0.4,
          requested: 0.5,
        };
      }
      throw new Error(`unexpected bridge command: ${command.op}`);
    },
  });

  const result = await definition.handler(service, parsed);

  assert.deepEqual(commands, [
    { op: 'read', path: parsed.path, mode: 'normalized' },
    {
      ...parsed,
      op: 'increment',
      context: 'observed-volume-context',
    },
  ]);
  assert.equal(result.state, 'DRY_RUN');
  assert.equal(result.executed, false);
});

test('bitwig_delete_parameter_automation passes its validated DryRun only to an in-memory clear mock', async () => {
  const definition = byName.get('bitwig_delete_parameter_automation');
  const parsed = z.object(definition.schema).parse({
    path: 'tracks.0.devices.0.parameters.gain',
    expectedName: 'Gain',
    expectedCurrent: false,
    confirm: true,
    dryRun: true,
  });
  const calls = [];
  const service = {
    clearParameterAutomation: async actual => {
      calls.push(structuredClone(actual));
      return sharedReceipt;
    },
  };

  const result = await definition.handler(service, parsed);

  assert.equal(parsed.dryRun, true);
  assert.deepEqual(calls, [parsed]);
  assert.equal(result, sharedReceipt);
});

test('bitwig_delete_parameter_automation refuses an unverified status before dispatching clear', async () => {
  const definition = byName.get('bitwig_delete_parameter_automation');
  const parsed = z.object(definition.schema).parse({
    path: 'tracks.0.devices.0.parameters.gain',
    expectedName: 'Gain',
    expectedCurrent: true,
    confirm: true,
    dryRun: false,
  });
  const commands = [];
  const service = createService({
    connected: true,
    compatible: true,
    state: {
      buildId: 'a'.repeat(64),
      extensionInstanceId: '00000000-0000-4000-8000-000000000042',
    },
    async call(command) {
      commands.push(structuredClone(command));
      assert.deepEqual(command, {
        op: 'parameterAutomation', action: 'state', path: parsed.path,
      });
      return {
        success: true,
        verified: false,
        executed: false,
        data: { context: 'synthetic-context', hasAutomation: true },
      };
    },
  });

  await assert.rejects(
    definition.handler(service, parsed),
    error => error.code === 'READBACK_FAILED',
  );

  assert.deepEqual(commands, [{
    op: 'parameterAutomation', action: 'state', path: parsed.path,
  }]);
});

test('bitwig_get_ranged_value preserves concrete synthetic public-getter fields through the MCP SDK', async () => {
  const input = z.object(byName.get('bitwig_get_ranged_value').schema).parse({
    path: 'tracks.0.devices.0.parameters.gain',
  });
  const commands = [];
  const receipt = {
    success: true,
    verified: true,
    executed: false,
    executionUnknown: false,
    state: 'PUBLIC_RANGED_GETTERS_VERIFIED',
    target: input.path,
    getterPasses: 2,
    laterControllerTickReadback: true,
    observerRevisionCreated: false,
    data: {
      normalized: 0.42,
      raw: 63,
      display: '63.0 dB',
      subscribed: true,
      observedRevision: 7,
      valueObserverReady: true,
      displayObservedRevision: 4,
      displayObserverReady: true,
      rawUnit: null,
      rawRangeKnown: false,
      normalizedSource: 'RangedValue.get',
      rawSource: 'RangedValue.getRaw',
    },
  };
  const result = await callThroughOfflineMcp('bitwig_get_ranged_value', input, {
    async call(command) { commands.push(structuredClone(command)); return receipt; },
  });

  assert.deepEqual(commands, [{ op: 'rangedValue', path: input.path }]);
  const { requestId, ...sdkResult } = result;
  assert.match(requestId, /^[0-9a-f-]{36}$/i);
  assert.deepEqual(sdkResult, receipt);
  assert.equal(sdkResult.data.normalized, 0.42);
  assert.equal(sdkResult.data.raw, 63);
  assert.equal(sdkResult.data.display, '63.0 dB');
  assert.equal(sdkResult.observerRevisionCreated, false);
});

test('bitwig_get_parameter_automation preserves the synthetic read-only status and scope through the MCP SDK', async () => {
  const input = z.object(byName.get('bitwig_get_parameter_automation').schema).parse({
    path: 'tracks.0.devices.0.parameters.gain',
  });
  const commands = [];
  const receipt = {
    success: true,
    verified: true,
    executed: false,
    executionUnknown: false,
    state: 'SYNTHETIC_PARAMETER_AUTOMATION_READ',
    data: {
      parameterPath: input.path,
      parameterName: 'Gain',
      hasAutomation: true,
      automationRevision: 12,
      projectRootId: 'offline-project-root',
      context: 'offline-parameter-context',
      ownerBindingKnown: true,
      pageBindingReady: true,
      activeTransportOrAutomationWrite: false,
      clearSupportedInBinding: true,
      parameterIdentityVerified: false,
      automationPointsVerified: false,
      verificationScope: 'public_parameter_hasAutomation_and_observed_owner_page_binding',
    },
  };
  const result = await callThroughOfflineMcp('bitwig_get_parameter_automation', input, {
    async call(command) { commands.push(structuredClone(command)); return receipt; },
  });

  assert.deepEqual(commands, [{ op: 'parameterAutomation', action: 'state', path: input.path }]);
  const { requestId, ...sdkResult } = result;
  assert.match(requestId, /^[0-9a-f-]{36}$/i);
  assert.deepEqual(sdkResult, receipt);
  assert.equal(sdkResult.data.hasAutomation, true);
  assert.equal(sdkResult.data.clearSupportedInBinding, true);
  assert.equal(sdkResult.data.parameterIdentityVerified, false);
  assert.equal(sdkResult.data.automationPointsVerified, false);
});
