import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { createService, definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const definitionsByName = new Map(definitions.map(definition => [definition.name, definition]));
const context = 'offline-note-handler-context';
const extensionInstanceId = '00000000-0000-4000-8000-000000000002';

const cases = [
  {
    tool: 'bitwig_select_note',
    input: {
      context, step: 3, pitch: 64, expectedCurrent: false,
      clearCurrentSelection: false, confirm: true,
      allowUnverifiedSelectionOutsideTarget: true,
    },
    command: {
      op: 'noteSelection', context, step: 3, pitch: 64, expectedCurrent: false,
      clearCurrentSelection: false, confirm: true,
      allowUnverifiedSelectionOutsideTarget: true, cursor: 'track', channel: 0, dryRun: false,
    },
  },
  {
    tool: 'bitwig_transform_notes',
    input: {
      context, confirm: true,
      transform: {
        action: 'moveStep',
        notes: [{ step: 3, pitch: 64, expectedCurrent: { velocity: 0.5 }, dx: 1, dy: 0 }],
      },
    },
    command: {
      op: 'transformNotes', context, confirm: true, cursor: 'track', dryRun: false,
      action: 'moveStep',
      notes: [{ channel: 0, step: 3, pitch: 64, expectedCurrent: { velocity: 0.5 }, dx: 1, dy: 0 }],
    },
  },
  {
    tool: 'bitwig_set_absolute_midi_note',
    input: {
      context, expectedExtensionInstanceId: extensionInstanceId, step: 7,
      midiNote: 72, velocity: 96, duration: 0.75, confirm: true,
    },
    command: {
      op: 'writeAbsoluteMidiNote', context, expectedExtensionInstanceId: extensionInstanceId,
      step: 7, midiNote: 72, channel: 0, velocity: 96, duration: 0.75,
      confirm: true, dryRun: false,
    },
  },
  {
    tool: 'bitwig_play_timed_note',
    input: {
      port: 2, context, confirm: true, allowUnverifiedDestination: true,
      pitch: 60, velocity: 100, durationMs: 250, acknowledgeDeferredRelease: true,
    },
    command: {
      op: 'midi', action: 'playTimed', port: 2, context, confirm: true,
      allowUnverifiedDestination: true, dryRun: false, pitch: 60, velocity: 100,
      durationMs: 250, acknowledgeDeferredRelease: true,
    },
  },
  {
    tool: 'bitwig_note_input_panic',
    input: {
      port: 2, context, confirm: true, allowUnverifiedDestination: true,
      acknowledgeAllSoundOff: true,
    },
    command: {
      op: 'midi', action: 'panic', port: 2, context, confirm: true,
      allowUnverifiedDestination: true, dryRun: false, acknowledgeAllSoundOff: true,
    },
  },
  {
    tool: 'bitwig_set_note_input_key_translation',
    input: {
      port: 1, configurationContext: context, confirm: true,
      allowUnverifiedProcessing: true, table: Array.from({ length: 128 }, (_, index) => index),
    },
    command: {
      op: 'midi', action: 'keyTranslation', port: 1, configurationContext: context,
      confirm: true, allowUnverifiedProcessing: true, dryRun: false,
      table: Array.from({ length: 128 }, (_, index) => index),
    },
  },
  {
    tool: 'bitwig_set_note_input_velocity_translation',
    input: {
      port: 1, configurationContext: context, confirm: true,
      allowUnverifiedProcessing: true, table: Array.from({ length: 128 }, (_, index) => index),
    },
    command: {
      op: 'midi', action: 'velocityTranslation', port: 1, configurationContext: context,
      confirm: true, allowUnverifiedProcessing: true, dryRun: false,
      table: Array.from({ length: 128 }, (_, index) => index),
    },
  },
  {
    tool: 'bitwig_configure_note_input_mpe',
    input: {
      port: 1, configurationContext: context, confirm: true,
      allowUnverifiedProcessing: true, enabled: true, baseChannel: 15, pitchBendRange: 48,
    },
    command: {
      op: 'midi', action: 'expressiveMidi', port: 1, configurationContext: context,
      confirm: true, allowUnverifiedProcessing: true, dryRun: false,
      enabled: true, baseChannel: 15, pitchBendRange: 48,
    },
  },
  {
    tool: 'bitwig_map_note_input_aftertouch',
    input: {
      port: 1, configurationContext: context, confirm: true,
      allowUnverifiedProcessing: true, channel: 15, expression: 'TIMBRE_UP', pitchRange: 12,
    },
    command: {
      op: 'midi', action: 'aftertouchExpression', port: 1, configurationContext: context,
      confirm: true, allowUnverifiedProcessing: true, dryRun: false,
      channel: 15, expression: 'TIMBRE_UP', pitchRange: 12,
    },
  },
];

for (const { tool, input, command } of cases) {
  test(tool + ' validates its input schema and dispatches the documented offline command', async () => {
    const definition = definitionsByName.get(tool);
    assert.ok(definition, tool + ' is registered');
    const parsed = z.object(definition.schema).parse(input);
    const calls = [];
    const service = {
      call: async actual => {
        calls.push(structuredClone(actual));
        return { success: true, verified: false, executed: false, executionUnknown: false, receiptId: 'offline-only' };
      },
    };

    const result = await definition.handler(service, parsed);

    assert.deepEqual(calls, [command]);
    assert.equal(result.receiptId, 'offline-only');
  });
}

test('note and MIDI input cases pass through the registered MCP SDK call handler', async () => {
  const calls = [];
  const session = await connectOfflineMcpClient({
    async call(command) {
      calls.push(structuredClone(command));
      return {success: true, verified: false, executed: false, executionUnknown: false, receiptId: 'offline-only'};
    },
  });
  try {
    for (const scenario of cases) {
      const definition = definitionsByName.get(scenario.tool);
      const response = await session.client.callTool({name: scenario.tool, arguments: scenario.input});
      assert.notEqual(response.isError, true, `${scenario.tool} returned an MCP error`);
      assert.equal(response.structuredContent.success, true, `${scenario.tool} lost its synthetic receipt`);
      assert.deepEqual(calls.at(-1), scenario.command, `${scenario.tool} changed its command`);
    }
    assert.equal(calls.length, cases.length);
  } finally {
    await session.close();
  }
});

test('read, write, edit, and delete note tools pass through the registered MCP SDK call handler', async () => {
  const sdkCases = [
    ['bitwig_get_notes', 'notes', {cursor: 'selection', context: 'selection-context', channel: 15}],
    ['bitwig_set_notes', 'writeNotes', {cursor: 'selection', context: 'selection-context', confirm: true, notes: [{step: 3, pitch: 64, velocity: 96, duration: 0.5}]}],
    ['bitwig_edit_notes', 'editNotes', {cursor: 'selection', context: 'selection-context', confirm: true, notes: [{step: 3, pitch: 64, expectedCurrent: {velocity: 0.5}, changes: {velocity: 0.75}}]}],
    ['bitwig_delete_notes', 'deleteNotes', {cursor: 'selection', context: 'selection-context', confirm: true, notes: [{step: 3, pitch: 64, expectedCurrent: {velocity: 0.5}}]}],
  ];
  const calls = [];
  const session = await connectOfflineMcpClient({
    async call(command) {
      calls.push(structuredClone(command));
      return {success: true, verified: false, executed: false, executionUnknown: false, receiptId: 'offline-note-write'};
    },
  });
  try {
    for (const [tool, op, input] of sdkCases) {
      const definition = definitionsByName.get(tool);
      const parsed = z.object(definition.schema).parse(input);
      const response = await session.client.callTool({name: tool, arguments: input});
      assert.notEqual(response.isError, true, `${tool} returned an MCP error`);
      assert.equal(response.structuredContent.success, true, `${tool} lost its synthetic receipt`);
      assert.deepEqual(calls.at(-1), {op, ...parsed}, `${tool} changed its note command`);
    }
    assert.equal(calls.length, sdkCases.length);
  } finally {
    await session.close();
  }
});

test('bitwig_delete_notes schema-validates a targeted note and quarantines unknown execution without retry', async () => {
  const definition = definitionsByName.get('bitwig_delete_notes');
  assert.ok(definition, 'bitwig_delete_notes is registered');
  const input = {
    cursor: 'selection', context, confirm: true,
    notes: [{ step: 3, pitch: 64, expectedCurrent: { velocity: 0.5 } }],
  };
  const parsed = z.object(definition.schema).strict().parse(input);
  assert.throws(() => z.object(definition.schema).strict().parse({ ...input, notes: [] }));
  const unknownReceipt = {
    success: false,
    verified: false,
    executed: null,
    executionUnknown: true,
    noAutomaticRetry: true,
    state: 'EXECUTION_UNKNOWN',
    error: { code: 'EXECUTION_UNKNOWN' },
  };
  const commands = [];
  const bridge = {
    connected: true,
    compatible: true,
    state: {
      buildId: 'd'.repeat(64),
      extensionInstanceId: '00000000-0000-4000-8000-000000000054',
    },
    async call(command) {
      commands.push(structuredClone(command));
      return unknownReceipt;
    },
  };
  const service = createService(bridge);

  const result = await definition.handler(service, parsed);

  assert.deepEqual(commands, [{ op: 'deleteNotes', ...parsed }]);
  assert.equal(commands.length, 1);
  assert.strictEqual(result, unknownReceipt);
  assert.equal(result.executed, null);
  assert.equal(result.executionUnknown, true);
  assert.equal(service.nativeSafety.status.quarantined, true);

  await assert.rejects(
    definition.handler(service, parsed),
    error => error.code === 'NATIVE_SCOPE_QUARANTINED',
  );
  assert.equal(commands.length, 1);
});

test('bitwig_play_timed_note preserves an unknown Bridge receipt and quarantines without retry', async () => {
  const definition = definitionsByName.get('bitwig_play_timed_note');
  assert.ok(definition, 'bitwig_play_timed_note is registered');
  const parsed = z.object(definition.schema).strict().parse({
    port: 2,
    context,
    confirm: true,
    allowUnverifiedDestination: true,
    pitch: 60,
    velocity: 100,
    durationMs: 250,
    acknowledgeDeferredRelease: true,
  });
  const unknownReceipt = {
    success: false,
    verified: false,
    executed: null,
    executionUnknown: true,
    noAutomaticRetry: true,
    state: 'EXECUTION_UNKNOWN',
    error: { code: 'EXECUTION_UNKNOWN' },
  };
  const commands = [];
  const bridge = {
    connected: true,
    compatible: true,
    state: {
      buildId: 'b'.repeat(64),
      extensionInstanceId: '00000000-0000-4000-8000-000000000052',
    },
    async call(command) {
      commands.push(structuredClone(command));
      return unknownReceipt;
    },
  };
  const service = createService(bridge);

  const result = await definition.handler(service, parsed);

  assert.deepEqual(commands, [{
    op: 'midi',
    action: 'playTimed',
    ...parsed,
  }]);
  assert.equal(commands.length, 1);
  assert.strictEqual(result, unknownReceipt);
  assert.equal(result.executed, null);
  assert.equal(result.executionUnknown, true);
  assert.equal(service.nativeSafety.status.quarantined, true);

  await assert.rejects(
    definition.handler(service, parsed),
    error => error.code === 'NATIVE_SCOPE_QUARANTINED',
  );
  assert.equal(commands.length, 1);
});

test('bitwig_note_input_panic preserves an unknown Bridge receipt and never repeats the panic command', async () => {
  const definition = definitionsByName.get('bitwig_note_input_panic');
  assert.ok(definition, 'bitwig_note_input_panic is registered');
  const parsed = z.object(definition.schema).strict().parse({
    port: 2,
    context,
    confirm: true,
    allowUnverifiedDestination: true,
    acknowledgeAllSoundOff: true,
  });
  const unknownReceipt = {
    success: false,
    verified: false,
    executed: null,
    executionUnknown: true,
    noAutomaticRetry: true,
    state: 'EXECUTION_UNKNOWN',
    error: { code: 'EXECUTION_UNKNOWN' },
  };
  const commands = [];
  const bridge = {
    connected: true,
    compatible: true,
    state: {
      buildId: 'c'.repeat(64),
      extensionInstanceId: '00000000-0000-4000-8000-000000000053',
    },
    async call(command) {
      commands.push(structuredClone(command));
      return unknownReceipt;
    },
  };
  const service = createService(bridge);

  const result = await definition.handler(service, parsed);

  assert.deepEqual(commands, [{
    op: 'midi',
    action: 'panic',
    ...parsed,
  }]);
  assert.equal(commands.length, 1);
  assert.strictEqual(result, unknownReceipt);
  assert.equal(result.executed, null);
  assert.equal(result.executionUnknown, true);
  assert.equal(service.nativeSafety.status.quarantined, true);

  await assert.rejects(
    definition.handler(service, parsed),
    error => error.code === 'NATIVE_SCOPE_QUARANTINED',
  );
  assert.equal(commands.length, 1);
});

test('bitwig_transform_notes routes the guarded clip-wide quantize action as a dry-run', async () => {
  const definition = definitionsByName.get('bitwig_transform_notes');
  assert.ok(definition, 'bitwig_transform_notes is registered');
  const parsed = z.object(definition.schema).parse({
    context,
    confirm: true,
    dryRun: true,
    transform: { action: 'quantizeClip', wholeClip: true, amount: 0.375 },
  });
  const calls = [];
  const receipt = { success: true, verified: false, executed: false, executionUnknown: false, state: 'DRY_RUN' };
  const service = {
    call: async actual => {
      calls.push(structuredClone(actual));
      return receipt;
    },
  };

  const result = await definition.handler(service, parsed);

  assert.deepEqual(calls, [{
    op: 'transformNotes',
    context,
    confirm: true,
    cursor: 'track',
    dryRun: true,
    action: 'quantizeClip',
    wholeClip: true,
    amount: 0.375,
  }]);
  assert.equal(result, receipt);
});

test('bitwig_select_note passes a schema-valid dry-run and matching synthetic selection context through MCP SDK', async () => {
  const definition = definitionsByName.get('bitwig_select_note');
  assert.ok(definition, 'bitwig_select_note is registered');
  const input = z.object(definition.schema).parse({
    cursor: 'track', context, channel: 0, step: 3, pitch: 64,
    expectedCurrent: false, clearCurrentSelection: false, confirm: true,
    allowUnverifiedSelectionOutsideTarget: true, dryRun: true,
  });
  const note = { state: 'NoteOn', channel: 0, step: 3, pitch: 64, velocity: 0.5, duration: 1 };
  const before = { selected: false, note, context };
  const receipt = {
    success: true,
    verified: false,
    executed: false,
    executionUnknown: false,
    guardExecutionUnknown: false,
    state: 'DRY_RUN',
    cursor: 'track',
    channel: 0,
    step: 3,
    pitch: 64,
    clearCurrentSelection: false,
    noOp: false,
    getterPasses: 0,
    before,
    actual: before,
    verificationScope: 'explicit_current_grid_target_selection_and_its_public_expression_getters_only',
    selectionOutsideTargetVerified: false,
    fullEditorSelectionVerified: false,
    fullClipVerified: false,
    persistentClipIdentityVerified: false,
    audioVerified: false,
    rollbackPerformed: false,
    noAutomaticRetry: true,
    noteSelectionWritesUncertain: false,
  };
  const commands = [];
  const session = await connectOfflineMcpClient({
    async call(command) {
      commands.push(structuredClone(command));
      return receipt;
    },
  });

  try {
    const response = await session.client.callTool({ name: 'bitwig_select_note', arguments: input });
    assert.equal(response.isError, false);
    assert.deepEqual(commands, [{ op: 'noteSelection', ...input }]);
    assert.equal(commands.length, 1);
    const { requestId, preview, ...sdkResult } = response.structuredContent;
    assert.ok(requestId);
    assert.deepEqual(sdkResult, receipt);
    assert.equal(preview.requested, true);
    assert.deepEqual(preview.target, { cursor: 'track' });
    assert.equal(preview.targetMutationVerifiedByPreview, false);
    assert.equal(preview.currentStateReadbackReported, false);
    assert.equal(preview.preparationNavigation, 'POSSIBLE');
    assert.equal(sdkResult.executed, false);
    assert.equal(sdkResult.verified, false);
    assert.deepEqual(sdkResult.before, sdkResult.actual);
    assert.equal(sdkResult.before.context, input.context);
  } finally {
    await session.close();
  }
});

test('bitwig_configure_note_input_mpe passes an explicit SDK dry-run without MIDI send', async () => {
  const definition = definitionsByName.get('bitwig_configure_note_input_mpe');
  assert.ok(definition, 'bitwig_configure_note_input_mpe is registered');
  const input = z.object(definition.schema).parse({
    port: 1,
    configurationContext: context,
    confirm: true,
    allowUnverifiedProcessing: true,
    dryRun: true,
    enabled: true,
    baseChannel: 15,
    pitchBendRange: 48,
  });
  const receipt = {
    success: true,
    verified: false,
    executed: false,
    executionUnknown: false,
    state: 'DRY_RUN',
    port: input.port,
    target: 'tracks.0.noteInput',
    action: 'expressiveMidi',
    requested: { enabled: true, baseChannel: 15, pitchBendRange: 48 },
    configurationValuesReadbackAvailable: false,
    processingEffectVerified: false,
    inputIdleVerified: false,
    atomic: false,
    noAutomaticRetry: true,
    executionScope: 'requested_note_input_configuration_setter_only',
    guardGetterEnteredApiCalls: 12,
    guardGetterReturnedApiCalls: 12,
    guardGetterScope: 'sampled_transport_and_includeInAllInputs_only',
  };
  const commands = [];
  let midiSendCalls = 0;
  const session = await connectOfflineMcpClient({
    async call(command) {
      commands.push(structuredClone(command));
      return receipt;
    },
    async send() {
      midiSendCalls += 1;
      throw new Error('The synthetic SDK dry-run fixture must never send MIDI.');
    },
  });

  try {
    const response = await session.client.callTool({ name: 'bitwig_configure_note_input_mpe', arguments: input });
    assert.equal(response.isError, false);
    assert.deepEqual(commands, [{ op: 'midi', action: 'expressiveMidi', ...input }]);
    assert.equal(commands.length, 1);
    assert.equal(midiSendCalls, 0);
    const { requestId, preview, ...sdkResult } = response.structuredContent;
    assert.ok(requestId);
    assert.deepEqual(sdkResult, receipt);
    assert.equal(preview.requested, true);
    assert.equal(preview.target, null);
    assert.equal(preview.targetEvidence, 'REQUEST_SELECTOR_ONLY');
    assert.equal(preview.targetMutationVerifiedByPreview, false);
    assert.equal(sdkResult.executed, false);
    assert.equal(sdkResult.state, 'DRY_RUN');
    assert.equal(sdkResult.configurationValuesReadbackAvailable, false);
  } finally {
    await session.close();
  }
});

test('note and MIDI tools preserve confirmation guards in their schemas', () => {
  for (const tool of [
    'bitwig_select_note',
    'bitwig_transform_notes',
    'bitwig_set_absolute_midi_note',
    'bitwig_play_timed_note',
    'bitwig_note_input_panic',
    'bitwig_set_note_input_key_translation',
    'bitwig_set_note_input_velocity_translation',
    'bitwig_configure_note_input_mpe',
    'bitwig_map_note_input_aftertouch',
  ]) {
    const definition = definitionsByName.get(tool);
    assert.ok(definition, tool + ' is registered');
    const required = Object.keys(definition.schema).filter(key => key === 'confirm');
    assert.deepEqual(required, ['confirm']);
  }
});

test('note input configuration schemas reject out-of-range maps and expression settings', () => {
  const parse = (tool, input) => {
    const definition = definitionsByName.get(tool);
    assert.ok(definition, tool + ' is registered');
    return z.object(definition.schema).parse(input);
  };
  const base = {
    port: 0, configurationContext: context, confirm: true,
    allowUnverifiedProcessing: true,
  };
  const keyMap = Array.from({ length: 128 }, (_, index) => index);

  assert.doesNotThrow(() => parse('bitwig_set_note_input_key_translation', { ...base, table: keyMap }));
  assert.throws(() => parse('bitwig_set_note_input_key_translation', { ...base, table: keyMap.slice(1) }));
  assert.throws(() => parse('bitwig_set_note_input_key_translation', { ...base, table: [-2, ...keyMap.slice(1)] }));
  assert.throws(() => parse('bitwig_set_note_input_velocity_translation', { ...base, table: [128, ...keyMap.slice(1)] }));
  assert.doesNotThrow(() => parse('bitwig_set_note_input_velocity_translation', { ...base, table: [-1, ...keyMap.slice(1)] }));

  assert.doesNotThrow(() => parse('bitwig_configure_note_input_mpe', {
    ...base, enabled: true, baseChannel: 0, pitchBendRange: 1,
  }));
  assert.throws(() => parse('bitwig_configure_note_input_mpe', {
    ...base, enabled: true, baseChannel: 1, pitchBendRange: 48,
  }));
  assert.throws(() => parse('bitwig_configure_note_input_mpe', {
    ...base, enabled: true, baseChannel: 15, pitchBendRange: 97,
  }));

  assert.doesNotThrow(() => parse('bitwig_map_note_input_aftertouch', {
    ...base, channel: 15, expression: 'TIMBRE_UP', pitchRange: 24,
  }));
  assert.throws(() => parse('bitwig_map_note_input_aftertouch', {
    ...base, channel: 16, expression: 'TIMBRE_UP', pitchRange: 12,
  }));
  assert.throws(() => parse('bitwig_map_note_input_aftertouch', {
    ...base, channel: 15, expression: 'MOD_WHEEL', pitchRange: 12,
  }));
  assert.throws(() => parse('bitwig_map_note_input_aftertouch', {
    ...base, channel: 15, expression: 'PITCH_UP', pitchRange: 25,
  }));
});

test('bitwig_set_notes changes only an offline synthetic store and bitwig_get_notes reads the result through the MCP SDK', async () => {
  const initialNote = { channel: 0, step: 0, pitch: 60, velocity: 72, duration: 0.25 };
  const requestedNote = { channel: 0, step: 3, pitch: 64, velocity: 96, duration: 0.5 };
  const noteKey = note => `${note.channel}:${note.step}:${note.pitch}`;
  const noteStore = new Map([[noteKey(initialNote), structuredClone(initialNote)]]);
  const calls = [];
  const syntheticReceipt = data => ({
    success: true,
    verified: false,
    executed: false,
    executionUnknown: false,
    state: 'OFFLINE_SYNTHETIC_ONLY',
    verificationScope: 'offline_in_memory_note_store_only',
    nativeBitwigVerified: false,
    data,
  });
  const session = await connectOfflineMcpClient({
    async call(command) {
      calls.push(structuredClone(command));
      if (command.op === 'notes') {
        return syntheticReceipt({ notes: [...noteStore.values()].map(note => structuredClone(note)) });
      }
      if (command.op === 'writeNotes') {
        for (const note of command.notes) {
          const stored = { channel: note.channel ?? command.channel ?? 0, ...note };
          noteStore.set(noteKey(stored), structuredClone(stored));
        }
        return syntheticReceipt({
          fixtureStateChanged: true,
          fixtureNoteCount: noteStore.size,
        });
      }
      throw new Error(`Unexpected offline note operation: ${command.op}`);
    },
  });

  try {
    const readInput = { cursor: 'selection', context: 'selection-context', channel: 0 };
    const before = await session.client.callTool({ name: 'bitwig_get_notes', arguments: readInput });
    assert.notEqual(before.isError, true);
    assert.deepEqual(before.structuredContent.data.notes, [initialNote]);
    assert.equal(before.structuredContent.nativeBitwigVerified, false);

    const writeInput = {
      cursor: 'selection',
      context: 'selection-context',
      confirm: true,
      notes: [{ step: 3, pitch: 64, velocity: 96, duration: 0.5 }],
    };
    const write = await session.client.callTool({ name: 'bitwig_set_notes', arguments: writeInput });
    assert.notEqual(write.isError, true);
    assert.equal(write.structuredContent.state, 'OFFLINE_SYNTHETIC_ONLY');
    assert.equal(write.structuredContent.verified, false);
    assert.equal(write.structuredContent.executed, false);
    assert.equal(write.structuredContent.data.fixtureStateChanged, true);
    assert.equal(write.structuredContent.data.fixtureNoteCount, 2);

    const after = await session.client.callTool({ name: 'bitwig_get_notes', arguments: readInput });
    assert.notEqual(after.isError, true);
    assert.deepEqual(after.structuredContent.data.notes, [initialNote, requestedNote]);
    assert.equal(after.structuredContent.nativeBitwigVerified, false);
    assert.deepEqual(calls.map(command => command.op), ['notes', 'writeNotes', 'notes']);
    assert.equal(noteStore.size, 2, 'the synthetic fixture must contain the added note after the SDK readback');
  } finally {
    await session.close();
  }
});
