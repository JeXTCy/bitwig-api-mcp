import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const byName = new Map(definitions.map(definition => [definition.name, definition]));
const context = 'offline-mix-transport-context';
const scope = {
  project: 'Offline Mix Transport Test',
  projectRootId: '00000000-0000-4000-8000-000000000010',
  extensionInstanceId: '00000000-0000-4000-8000-000000000011',
  buildId: 'a'.repeat(64),
};
const track = { id: 'track-01' };
const receipt = {
  success: true,
  verified: false,
  executed: false,
  executionUnknown: false,
  state: 'OFFLINE_FIXTURE',
};
const syntheticReadbackFixtures = new Map([
  ['bitwig_get_performance_mix', {
    success: true, verified: true, executed: false, executionUnknown: false,
    state: 'SYNTHETIC_PERFORMANCE_MIX_READ', profile: 'project',
    before: { profile: 'project', values: { crossfadeNormalized: 0.62, fillActive: true } },
    actual: { profile: 'project', values: { crossfadeNormalized: 0.62, fillActive: true } },
  }],
  ['bitwig_get_arranger_loop', {
    success: true, verified: true, executed: false, executionUnknown: false,
    guardExecutionUnknown: false, state: 'SYNTHETIC_ARRANGER_LOOP_READ',
    before: { startBeats: 8, durationBeats: 32, endBeats: 40, unit: 'quarter_notes_regardless_of_time_signature' },
    actual: { startBeats: 8, durationBeats: 32, endBeats: 40, unit: 'quarter_notes_regardless_of_time_signature' },
  }],
  ['bitwig_get_master_recording_state', {
    success: true, verified: true, executed: false, executionUnknown: false,
    guardExecutionUnknown: false, action: 'state', state: 'SYNTHETIC_MASTER_RECORDING_READ',
    before: { active: false, milliseconds: null, durationRelevant: false, durationUnit: 'milliseconds_only_while_active' },
    actual: { active: false, milliseconds: null, durationRelevant: false, durationUnit: 'milliseconds_only_while_active' },
    recordingFile: null, audioVerified: false,
  }],
  ['bitwig_get_metronome_settings', {
    success: true, verified: true, executed: false, executionUnknown: false,
    state: 'SYNTHETIC_METRONOME_PREFERENCES_READ', profile: 'metronome',
    before: {
      metronomeEnabled: false, tickPlayback: true, audibleDuringPreRoll: false,
      volumeNormalized: 0.4, volumeDisplay: '-12.0 dB',
    },
    actual: {
      metronomeEnabled: false, tickPlayback: true, audibleDuringPreRoll: false,
      volumeNormalized: 0.4, volumeDisplay: '-12.0 dB',
    },
  }],
  ['bitwig_get_recording_settings', {
    success: true, verified: true, executed: false, executionUnknown: false,
    state: 'SYNTHETIC_RECORDING_PREFERENCES_READ', profile: 'recording',
    before: {
      arrangerOverdub: false, launcherOverdub: true, punchIn: false,
      punchOut: false, preRoll: 'two_bars',
    },
    actual: {
      arrangerOverdub: false, launcherOverdub: true, punchIn: false,
      punchOut: false, preRoll: 'two_bars',
    },
  }],
]);
const writeBase = {
  expectedScope: scope,
  context,
  confirm: true,
  dryRun: true,
};

const dispatchCases = [
  {
    tool: 'bitwig_get_performance_mix',
    input: {},
    expected: () => ({ op: 'performanceMix', action: 'state', profile: 'project' }),
  },
  {
    tool: 'bitwig_configure_performance_mix',
    input: {
      ...writeBase,
      acknowledgePerformanceMixChange: true,
      expectedCurrent: { crossfadeNormalized: 0.5, fillActive: false },
      changes: { crossfadeNormalized: 0.7 },
    },
    expected: parsed => ({ op: 'performanceMix', action: 'set', profile: 'project', ...parsed }),
  },
  {
    tool: 'bitwig_get_track_crossfade',
    input: {},
    expected: () => ({ op: 'performanceMix', action: 'state', profile: 'track' }),
  },
  {
    tool: 'bitwig_set_track_crossfade',
    input: {
      ...writeBase,
      acknowledgePerformanceMixChange: true,
      expectedTrackId: track.id,
      expectedCurrent: { crossFadeMode: 'AB' },
      changes: { crossFadeMode: 'A' },
    },
    expected: parsed => ({ op: 'performanceMix', action: 'set', profile: 'track', ...parsed }),
  },
  {
    tool: 'bitwig_get_metronome_settings',
    input: {},
    expected: () => ({ op: 'transportPreferences', action: 'state', profile: 'metronome' }),
  },
  {
    tool: 'bitwig_configure_metronome',
    input: {
      ...writeBase,
      acknowledgeTransportPreferencesChange: true,
      expectedCurrent: {
        metronomeEnabled: false,
        tickPlayback: false,
        audibleDuringPreRoll: false,
        volumeNormalized: 0.5,
      },
      changes: { metronomeEnabled: true, volumeNormalized: 0.65 },
    },
    expected: parsed => ({ op: 'transportPreferences', action: 'set', profile: 'metronome', ...parsed }),
  },
  {
    tool: 'bitwig_get_recording_settings',
    input: {},
    expected: () => ({ op: 'transportPreferences', action: 'state', profile: 'recording' }),
  },
  {
    tool: 'bitwig_configure_recording',
    input: {
      ...writeBase,
      acknowledgeTransportPreferencesChange: true,
      expectedCurrent: {
        arrangerOverdub: false,
        launcherOverdub: false,
        punchIn: false,
        punchOut: false,
        preRoll: 'none',
      },
      changes: { preRoll: 'two_bars', punchIn: true },
    },
    expected: parsed => ({ op: 'transportPreferences', action: 'set', profile: 'recording', ...parsed }),
  },
  {
    tool: 'bitwig_get_arranger_loop',
    input: {},
    expected: () => ({ op: 'arrangerLoopState', action: 'state' }),
  },
  {
    tool: 'bitwig_set_arranger_loop',
    input: {
      ...writeBase,
      acknowledgeArrangerLoopChange: true,
      expectedCurrent: { startBeats: 0, durationBeats: 16, enabled: false },
      startBeats: 8,
      endBeats: 40,
      enabled: true,
    },
    expected: parsed => ({ op: 'arrangerLoopState', action: 'set', ...parsed }),
  },
  {
    tool: 'bitwig_get_master_recording_state',
    input: {},
    expected: () => ({ op: 'masterRecording', action: 'state' }),
  },
  {
    tool: 'bitwig_set_master_recording_active',
    input: {
      ...writeBase,
      acknowledgeProjectMasterRecordingAndUnverifiedFile: true,
      expectedCurrent: false,
      value: true,
    },
    expected: parsed => ({ op: 'masterRecording', action: 'set', ...parsed }),
  },
  {
    tool: 'bitwig_get_track_monitoring',
    input: {},
    expected: () => ({ op: 'trackMonitoring', action: 'state' }),
  },
  {
    tool: 'bitwig_configure_track_monitoring',
    input: {
      ...writeBase,
      acknowledgeMonitoringChange: true,
      expectedTrackId: track.id,
      expectedCurrent: {
        monitorMode: 'AUTO',
        isMonitoring: false,
        hasNoteInputSelected: true,
        hasAudioInputSelected: false,
      },
      monitorMode: 'OFF',
    },
    expected: parsed => ({ op: 'trackMonitoring', action: 'set', ...parsed }),
  },
  {
    tool: 'bitwig_get_punch_recording_region',
    input: {},
    expected: () => ({ op: 'punchRecordingRegion', action: 'state' }),
  },
  {
    tool: 'bitwig_launch_cue_marker',
    input: {
      request: {
        action: 'launch',
        expectedScope: scope,
        context,
        index: 2,
        expectedName: 'Bridge',
        expectedMarkerPositionBeats: 32,
        expectedPlaying: false,
        quantized: true,
        targetWindowBeats: 0.5,
        confirm: true,
        acknowledgePlaybackStartOrJump: true,
        acknowledgeUnverifiedMarkerIdentity: true,
        acknowledgeNoAutomaticRollback: true,
        dryRun: true,
      },
    },
    expected: parsed => ({ op: 'cueLaunch', ...parsed.request }),
  },
  {
    tool: 'bitwig_configure_punch_recording_region',
    input: {
      ...writeBase,
      acknowledgeSharedLoopSelectorChange: true,
      expectedCurrent: {
        startBeats: 0,
        durationBeats: 16,
        loopEnabled: false,
        inBeats: 0,
        outBeats: 16,
        punchIn: false,
        punchOut: false,
      },
      startBeats: 8,
      endBeats: 32,
      punchIn: true,
      punchOut: true,
    },
    expected: parsed => ({ op: 'punchRecordingRegion', action: 'set', ...parsed }),
  },
  {
    tool: 'bitwig_get_send_bank',
    input: { request: { path: 'tracks.0', expectedChannelId: track.id } },
    expected: parsed => ({ op: 'sendBankState', ...parsed.request }),
  },
  {
    tool: 'bitwig_sample_parameter_modulation',
    input: { path: 'cursorDevice.parameters.0', sampleCount: 4 },
    expected: parsed => ({ op: 'parameterModulationSamples', ...parsed }),
  },
  {
    tool: 'bitwig_select_active_device_chain',
    input: { request: { action: 'state' } },
    expected: parsed => ({ op: 'chainSelector', ...parsed.request }),
  },
  {
    tool: 'bitwig_select_active_device_chain',
    input: {
      request: {
        action: 'select',
        expectedScope: scope,
        context,
        expectedCurrentIndex: 0,
        index: 1,
        expectedLayerId: 'layer-id-01',
        expectedLayerName: 'Synthetic Layer',
        confirm: true,
        allowUnverifiedAudibleImpact: true,
        acknowledgeActiveChainChange: true,
        acknowledgeNoAutomaticRollback: true,
        dryRun: true,
      },
    },
    expected: parsed => ({ op: 'chainSelector', ...parsed.request }),
  },
];

for (const scenario of dispatchCases) {
  test(scenario.tool + ' validates its offline schema and dispatches one synthetic command', async () => {
    const definition = byName.get(scenario.tool);
    assert.ok(definition, scenario.tool + ' is registered');
    const parsed = z.object(definition.schema).strict().parse(scenario.input);
    const calls = [];
    const service = {
      call: async command => {
        calls.push(structuredClone(command));
        return receipt;
      },
    };

    const result = await definition.handler(service, parsed);

    assert.deepEqual(calls, [scenario.expected(parsed)]);
    assert.equal(result, receipt);
  });
}

test('mix and transport cases pass through the registered MCP SDK call handler with semantic read fixtures', async () => {
  const calls = [];
  const session = await connectOfflineMcpClient({
    async call(command) {
      calls.push(structuredClone(command));
      const semanticFixture = command.op === 'performanceMix' && command.action === 'state' && command.profile === 'project'
        ? syntheticReadbackFixtures.get('bitwig_get_performance_mix')
        : command.op === 'arrangerLoopState' && command.action === 'state'
          ? syntheticReadbackFixtures.get('bitwig_get_arranger_loop')
          : command.op === 'masterRecording' && command.action === 'state'
            ? syntheticReadbackFixtures.get('bitwig_get_master_recording_state')
            : command.op === 'transportPreferences' && command.action === 'state' && command.profile === 'metronome'
              ? syntheticReadbackFixtures.get('bitwig_get_metronome_settings')
              : command.op === 'transportPreferences' && command.action === 'state' && command.profile === 'recording'
                ? syntheticReadbackFixtures.get('bitwig_get_recording_settings')
            : null;
      return semanticFixture ?? receipt;
    },
  });
  try {
    for (const scenario of dispatchCases) {
      const definition = byName.get(scenario.tool);
      const parsed = z.object(definition.schema).strict().parse(scenario.input);
      const response = await session.client.callTool({name: scenario.tool, arguments: scenario.input});
      assert.notEqual(response.isError, true, `${scenario.tool} returned an MCP error`);
      assert.equal(response.structuredContent.success, true, `${scenario.tool} lost its synthetic receipt`);
      assert.deepEqual(calls.at(-1), scenario.expected(parsed), `${scenario.tool} changed its command`);
      if (syntheticReadbackFixtures.has(scenario.tool)) {
        const { requestId: _requestId, ...structuredReadback } = response.structuredContent;
        assert.deepEqual(structuredReadback, syntheticReadbackFixtures.get(scenario.tool),
          `${scenario.tool} preserves the synthetic semantic readback through MCP`);
      }
    }
    assert.equal(calls.length, dispatchCases.length);
  } finally {
    await session.close();
  }
});

test('bitwig_configure_recording rejects an incomplete expected group before service dispatch', async () => {
  const definition = byName.get('bitwig_configure_recording');
  assert.ok(definition);
  const calls = [];
  const service = {
    call: async command => {
      calls.push(structuredClone(command));
      return receipt;
    },
  };

  await assert.rejects(async () => {
    const parsed = z.object(definition.schema).strict().parse({
      ...writeBase,
      acknowledgeTransportPreferencesChange: true,
      expectedCurrent: {
        arrangerOverdub: false,
        launcherOverdub: false,
        punchIn: false,
        preRoll: 'none',
      },
      changes: { punchIn: true },
    });
    return definition.handler(service, parsed);
  }, error => {
    assert.equal(error.name, 'ZodError');
    assert.ok(error.issues.some(issue => issue.path.join('.') === 'expectedCurrent.punchOut'));
    return true;
  });

  assert.deepEqual(calls, []);
});

test('bitwig_get_send_bank resolves a synthetic track target before its bank read', async () => {
  const definition = byName.get('bitwig_get_send_bank');
  const parsed = z.object(definition.schema).strict().parse({ request: { track } });
  const calls = [];
  const trackCalls = [];
  const service = {
    track: async target => {
      trackCalls.push(structuredClone(target));
      return { id: track.id, handle: 'tracks.3' };
    },
    call: async command => {
      calls.push(structuredClone(command));
      return receipt;
    },
  };

  const result = await definition.handler(service, parsed);

  assert.deepEqual(trackCalls, [parsed.request.track]);
  assert.deepEqual(calls, [{ op: 'sendBankState', path: 'tracks.3', expectedChannelId: track.id }]);
  assert.equal(result.targetResolutionMayPageBanks, true);
  assert.equal(result.bankPagingChanged, null);
  assert.equal(result.success, receipt.success);
});

test('bitwig_configure_send fails closed offline before any synthetic send access', async () => {
  const definition = byName.get('bitwig_configure_send');
  const parsed = z.object(definition.schema).strict().parse({
    expectedScope: scope,
    request: {
      action: 'read',
      path: 'tracks.0',
      expectedChannelId: track.id,
      sendIndex: 0,
      expectedSendName: 'FX 1',
    },
  });
  const calls = [];
  const service = {
    bridge: { connected: false, compatible: false, state: {} },
    call: async command => {
      calls.push(structuredClone(command));
      return receipt;
    },
  };

  const result = await definition.handler(service, parsed);

  assert.deepEqual(calls, []);
  assert.equal(result.success, false);
  assert.equal(result.verified, false);
  assert.equal(result.executed, false);
  assert.equal(result.executionUnknown, false);
  assert.equal(result.state, 'SEND_CONTROLS_STOPPED');
  assert.equal(result.error.code, 'BITWIG_NOT_CONNECTED');
});

test('bitwig_configure_send dry-run request passes through MCP SDK and remains fail-closed offline', async () => {
  const definition = byName.get('bitwig_configure_send');
  const parsed = z.object(definition.schema).strict().parse({
    expectedScope: scope,
    request: {
      action: 'update',
      path: 'tracks.0',
      expectedChannelId: track.id,
      sendIndex: 0,
      expectedSendName: 'FX 1',
      expectedCurrent: { sendMode: 'AUTO', enabled: true },
      changes: { sendMode: 'PRE' },
      confirm: true,
      dryRun: true,
    },
  });
  const calls = [];
  const service = {
    bridge: { connected: false, compatible: false, state: {} },
    call: async command => {
      calls.push(structuredClone(command));
      return receipt;
    },
  };
  const session = await connectOfflineMcpClient(service);

  try {
    const response = await session.client.callTool({
      name: 'bitwig_configure_send',
      arguments: parsed,
    });

    assert.equal(response.isError, true, 'the SDK marks the fail-closed handler receipt as an MCP error');
    assert.equal(response.structuredContent.success, false);
    assert.equal(response.structuredContent.verified, false);
    assert.equal(response.structuredContent.executed, false);
    assert.equal(response.structuredContent.executionUnknown, false);
    assert.equal(response.structuredContent.state, 'SEND_CONTROLS_STOPPED');
    assert.equal(response.structuredContent.error.code, 'BITWIG_NOT_CONNECTED');
    assert.deepEqual(calls, [], 'offline dry-run must stop before synthetic send access');
  } finally {
    await session.close();
  }
});

test('bitwig_configure_send MCP SDK dry-run accepts a complete synthetic send binding without a setter', async () => {
  const definition = byName.get('bitwig_configure_send');
  const parsed = z.object(definition.schema).strict().parse({
    expectedScope: scope,
    request: {
      action: 'update',
      path: 'tracks.0',
      expectedChannelId: track.id,
      sendIndex: 0,
      expectedSendName: 'FX 1',
      expectedCurrent: { sendMode: 'AUTO', enabled: true },
      changes: { sendMode: 'PRE' },
      confirm: true,
      dryRun: true,
    },
  });
  const sendPath = 'tracks.0.sends.0';
  const observed = new Map([
    ['project.getRootTrackGroup.channelId', scope.projectRootId],
    ['application.projectName', scope.project],
    ['project.getRootTrackGroup.exists', true],
    ['tracks.0.exists', true],
    ['tracks.0.channelId', track.id],
    ['tracks.0.name', 'Synthetic Bass'],
    ['tracks.0.sendBank.exists', true],
    ['tracks.0.sendBank.scrollPosition', 0],
    ['tracks.0.sendBank.itemCount', 1],
    [`${sendPath}.exists`, true],
    [`${sendPath}.name`, 'FX 1'],
    [`${sendPath}.hasAutomation`, false],
    [`${sendPath}.sendMode`, 'AUTO'],
    [`${sendPath}.isEnabled`, true],
    ['transport.isPlaying', false],
    ['transport.isArrangerRecordEnabled', false],
    ['transport.isArrangerAutomationWriteEnabled', false],
    ['transport.isClipLauncherAutomationWriteEnabled', false],
  ]);
  const preconditions = [...observed].map(([path, value]) => ({ path, value, observedRevision: 1 }));
  const activityPaths = [
    `${sendPath}.hasAutomation`,
    'transport.isPlaying',
    'transport.isArrangerRecordEnabled',
    'transport.isArrangerAutomationWriteEnabled',
    'transport.isClipLauncherAutomationWriteEnabled',
  ];
  const syntheticState = {
    success: true,
    verified: true,
    executed: false,
    sendControlsVersion: 1,
    getterPasses: 2,
    destinationIdentityVerified: false,
    data: {
      project: scope.project,
      projectRootId: scope.projectRootId,
      path: 'tracks.0',
      channelId: track.id,
      sendIndex: 0,
      sendName: 'FX 1',
      sendPath,
      identity: Object.fromEntries(preconditions
        .filter(item => item.path !== `${sendPath}.sendMode` && item.path !== `${sendPath}.isEnabled`)
        .map(item => [item.path, [item.value, item.observedRevision]])),
      contexts: { sendMode: 'synthetic-send-mode-context', enabled: 'synthetic-send-enabled-context' },
      values: { sendMode: 'AUTO', enabled: true },
      level: 0.4,
      isPreFader: false,
      preconditions,
      activity: Object.fromEntries(activityPaths.map(path => [path, observed.get(path)])),
    },
  };
  const calls = [];
  let setters = 0;
  let invokes = 0;
  const service = {
    bridge: {
      connected: true,
      compatible: true,
      state: {
        buildId: scope.buildId,
        extensionInstanceId: scope.extensionInstanceId,
        sendControlsVersion: 1,
      },
    },
    async call(command) {
      calls.push(structuredClone(command));
      assert.equal(command.op, 'sendControlsState', 'only the synthetic state read is allowed');
      return structuredClone(syntheticState);
    },
    async set() { setters++; throw new Error('dry-run must not call a setter'); },
    async invoke() { invokes++; throw new Error('dry-run must not invoke a mutation'); },
  };
  const session = await connectOfflineMcpClient(service);

  try {
    const response = await session.client.callTool({ name: 'bitwig_configure_send', arguments: parsed });

    assert.equal(response.isError, false, 'synthetic connected SDK dry-run succeeds');
    const result = response.structuredContent;
    assert.equal(result.success, true);
    assert.equal(result.verified, false);
    assert.equal(result.executed, false);
    assert.equal(result.executionUnknown, false);
    assert.equal(result.state, 'DRY_RUN');
    assert.deepEqual(result.previous, { sendMode: 'AUTO', enabled: true });
    assert.deepEqual(result.requested, { sendMode: 'PRE', enabled: true });
    assert.deepEqual(result.fieldOrder, ['sendMode']);
    assert.equal(result.destinationIdentityVerified, false);
    assert.equal(result.audioVerified, false);
    assert.equal(result.persistenceVerified, false);
    assert.deepEqual(calls, [{
      op: 'sendControlsState',
      path: 'tracks.0',
      expectedChannelId: track.id,
      sendIndex: 0,
      expectedSendName: 'FX 1',
      expectedProjectRootId: scope.projectRootId,
      expectedProjectName: scope.project,
      expectedExtensionInstanceId: scope.extensionInstanceId,
    }]);
    assert.equal(setters, 0);
    assert.equal(invokes, 0);
  } finally {
    await session.close();
  }
});

test('bitwig_get_track_meters resolves the synthetic track and keeps the observed binding in its request', async () => {
  const definition = byName.get('bitwig_get_track_meters');
  const parsed = z.object(definition.schema).strict().parse({ track });
  const trackCalls = [];
  const calls = [];
  const service = {
    track: async target => {
      trackCalls.push(structuredClone(target));
      return { id: track.id, handle: 'tracks.5', context: 'offline-track-context' };
    },
    call: async command => {
      calls.push(structuredClone(command));
      return receipt;
    },
  };

  const result = await definition.handler(service, parsed);

  assert.deepEqual(trackCalls, [parsed.track]);
  assert.deepEqual(calls, [{
    op: 'meters',
    path: 'tracks.5',
    expectedChannelId: track.id,
    context: 'offline-track-context',
  }]);
  assert.equal(result, receipt);
});

test('bitwig_get_track_meters passes through the registered MCP SDK client with its synthetic track binding', async () => {
  const definition = byName.get('bitwig_get_track_meters');
  const parsed = z.object(definition.schema).strict().parse({ track });
  const trackCalls = [];
  const calls = [];
  const service = {
    track: async target => {
      trackCalls.push(structuredClone(target));
      return { id: track.id, handle: 'tracks.5', context: 'offline-track-context' };
    },
    call: async command => {
      calls.push(structuredClone(command));
      return {
        success: true,
        verified: true,
        executed: false,
        executionUnknown: false,
        state: 'SYNTHETIC_METER_READ',
        data: {
          channelId: track.id,
          meter: {
            rmsLeft: { value: 256, normalized: 256 / 1023, observedAt: 1000, channelId: track.id, callbackSequence: 1 },
            peakLeft: { value: 512, normalized: 512 / 1023, observedAt: 1000, channelId: track.id, callbackSequence: 2 },
            rmsRight: { value: 128, normalized: 128 / 1023, observedAt: 1000, channelId: track.id, callbackSequence: 3 },
            peakRight: { value: 768, normalized: 768 / 1023, observedAt: 1000, channelId: track.id, callbackSequence: 4 },
          },
          resolution: 1024,
          physicalDbMapping: 'not_provided_by_api',
          normalizedScaleMeaning: 'fraction_of_observer_steps_not_proven_linear_audio_amplitude',
          currentSignalMeasurementVerified: false,
        },
        sourceBindingVerified: true,
        newMeterObserversCreated: false,
        audioVerified: false,
      };
    },
  };
  const session = await connectOfflineMcpClient(service);

  try {
    const response = await session.client.callTool({
      name: 'bitwig_get_track_meters',
      arguments: parsed,
    });

    assert.equal(response.isError, false);
    assert.equal(response.structuredContent.success, true);
    assert.equal(response.structuredContent.verified, true);
    assert.equal(response.structuredContent.executed, false);
    assert.equal(response.structuredContent.data.channelId, track.id);
    assert.deepEqual(Object.fromEntries(Object.entries(response.structuredContent.data.meter)
      .map(([field, sample]) => [field, sample.value])), {
      rmsLeft: 256, peakLeft: 512, rmsRight: 128, peakRight: 768,
    });
    assert.equal(response.structuredContent.data.resolution, 1024);
    assert.equal(response.structuredContent.data.physicalDbMapping, 'not_provided_by_api');
    assert.equal(response.structuredContent.data.currentSignalMeasurementVerified, false);
    assert.equal(response.structuredContent.audioVerified, false);
    assert.deepEqual(trackCalls, [parsed.track]);
    assert.deepEqual(calls, [{
      op: 'meters',
      path: 'tracks.5',
      expectedChannelId: track.id,
      context: 'offline-track-context',
    }]);
  } finally {
    await session.close();
  }
});

test('bitwig_get_capabilities returns local inventory and marks runtime bindings unavailable offline', async () => {
  const definition = byName.get('bitwig_get_capabilities');
  const parsed = z.object(definition.schema).strict().parse({ area: 'Parameter', offset: 0, limit: 3 });
  const calls = [];
  const service = {
    bridge: { connected: false },
    call: async command => {
      calls.push(structuredClone(command));
      return receipt;
    },
  };

  const result = await definition.handler(service, parsed);

  assert.deepEqual(calls, []);
  assert.equal(result.success, true);
  assert.equal(result.verified, false);
  assert.equal(result.inventoryVerifiedFromLocalDocumentation, true);
  assert.equal(result.bitwigConnected, false);
  assert.equal(result.offset, 0);
  assert.ok(result.methods.length <= parsed.limit);
  assert.equal(result.runtime.reason, 'EXTENSION_NOT_CONNECTED');
});

function registeredPage(prefix) {
  const target = prefix + 'syntheticValue';
  const sample = { target, context: 'offline-snapshot-context', value: 'synthetic' };
  return {
    success: true,
    verified: true,
    executed: false,
    executionUnknown: false,
    projectIdentity: { project: scope.project, projectRootId: scope.projectRootId },
    data: { [target]: sample },
    entries: [{ target, verified: true, sample }],
    coverage: {
      prefix,
      offset: 0,
      limit: 256,
      totalRegisteredValues: 1,
      returnedEntries: 1,
      nextOffset: null,
      valuesRead: 1,
      unavailableTargets: 0,
      failedValues: 0,
    },
  };
}

test('bitwig_get_arranger_state reads only complete Arranger and Transport windows unless cursor cells are requested', async () => {
  const definition = byName.get('bitwig_get_arranger_state');
  const parsed = z.object(definition.schema).strict().parse({});
  const calls = [];
  const service = {
    bridge: {
      connected: true,
      compatible: true,
      state: { extensionInstanceId: scope.extensionInstanceId, buildId: scope.buildId },
    },
    call: async command => {
      calls.push(structuredClone(command));
      if (command.op === 'projectIdentity') {
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          data: { project: scope.project, projectRootId: scope.projectRootId },
        };
      }
      assert.equal(command.op, 'sessionSnapshot');
      return registeredPage(command.path);
    },
  };

  const result = await definition.handler(service, parsed);

  assert.equal(result.success, true);
  assert.equal(result.verified, true);
  assert.equal(result.executed, false);
  assert.equal(result.state, 'REGISTERED_STATE_WINDOWS_READ');
  assert.deepEqual(Object.keys(result.sections), ['arranger', 'transport']);
  assert.ok(Object.values(result.sections).every(section => section.complete));
  assert.deepEqual(result.arrangerClip, {});
  assert.equal(result.arrangerCursorSample.requested, false);
  assert.deepEqual(calls.map(command => command.op), [
    'sessionSnapshot', 'sessionSnapshot', 'projectIdentity',
  ]);
  assert.deepEqual(calls.slice(0, 2).map(command => command.path), [
    'arranger.', 'transport.',
  ]);
});
