import test from 'node:test';
import assert from 'node:assert/strict';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const byName = new Map(definitions.map(definition => [definition.name, definition]));
const previousSelectedIndex = 2;
const targetIndex = 3;
const targetPadId = `synthetic-pad-channel-${targetIndex}`;

function syntheticBank(selectedIndex, revision) {
  const pads = Array.from({ length: 16 }, (_, index) => {
    const binding = `synthetic-drum-pad-binding-${index}`;
    const field = (value, name) => ({
      known: true,
      value,
      revision,
      binding: `${binding}.${name}`,
    });

    return {
      index,
      absoluteIndex: index,
      binding,
      identityKnown: true,
      fields: {
        exists: field(true, 'exists'),
        channelId: field(`synthetic-pad-channel-${index}`, 'channelId'),
        selected: field(index === selectedIndex, 'selected'),
      },
      allFieldsKnown: false,
    };
  });

  return {
    context: `synthetic-drum-pad-bank-context-selection-${selectedIndex}-revision-${revision}`,
    pads,
    offset: 0,
    count: 16,
    capacity: 16,
    completeProjectCoverage: true,
    allVisibleFieldsKnown: false,
    allVisibleIdentitiesKnown: true,
    observerEpoch: revision,
    midiNoteMappingKnown: false,
    rawRangeKnown: false,
    devicePersistentIdKnown: false,
    nativeCallbackOwnerTagAvailable: false,
  };
}

test('bitwig_select_drum_pad dispatches one synthetic SDK selection and the separate bank getter reads it back', async () => {
  const selectTool = byName.get('bitwig_select_drum_pad');
  const getterTool = byName.get('bitwig_get_drum_pad_bank');
  assert.ok(selectTool, 'the registered MCP tool list contains bitwig_select_drum_pad');
  assert.ok(getterTool, 'the registered MCP tool list contains bitwig_get_drum_pad_bank');

  let selectedIndex = previousSelectedIndex;
  let revision = 4;
  let selectDispatches = 0;
  let getterCalls = 0;
  const commands = [];
  const service = {
    bridge: { connected: false, state: null },
    async call(command) {
      commands.push(structuredClone(command));
      if (command.op !== 'drumPadControl') {
        throw new Error(`unexpected synthetic operation ${command.op}`);
      }

      if (command.action === 'state') {
        getterCalls++;
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          state: 'SYNTHETIC_BANK_READBACK',
          action: 'state',
          actual: syntheticBank(selectedIndex, revision),
          nativeBitwigVerified: false,
        };
      }

      if (command.action !== 'select') {
        throw new Error(`unexpected synthetic drum-pad action ${command.action}`);
      }

      selectDispatches++;
      assert.equal(command.context, syntheticBank(selectedIndex, revision).context);
      assert.equal(command.index, targetIndex);
      assert.equal(command.expectedPadId, targetPadId);
      assert.equal(command.expectedCurrent, false);
      assert.equal(command.confirm, true);
      assert.equal(command.acknowledgeSelectionChange, true);
      assert.equal(command.dryRun, false);

      const before = syntheticBank(selectedIndex, revision);
      selectedIndex = targetIndex;
      revision++;
      const actual = syntheticBank(selectedIndex, revision);
      return {
        success: true,
        verified: true,
        executed: true,
        executionUnknown: false,
        state: 'SYNTHETIC_TARGET_STATE_VERIFIED',
        action: 'select',
        index: targetIndex,
        previous: false,
        requested: true,
        before,
        actual,
        getterPasses: 2,
        audioVerified: false,
        undoVerified: false,
        midiNoteMappingKnown: false,
        noAutomaticRetry: true,
        automaticRollback: false,
        subsequentCursorTargetEffectsVerified: false,
        nativeBitwigVerified: false,
      };
    },
  };

  const session = await connectOfflineMcpClient(service);
  try {
    const before = await session.client.callTool({ name: getterTool.name, arguments: {} });
    assert.equal(before.isError, false, JSON.stringify(before.structuredContent));
    assert.equal(before.structuredContent.success, true);
    assert.equal(before.structuredContent.actual.offset, 0);
    assert.equal(before.structuredContent.actual.pads[targetIndex].fields.exists.known, true);
    assert.equal(before.structuredContent.actual.pads[targetIndex].fields.exists.value, true);
    assert.equal(before.structuredContent.actual.pads[targetIndex].fields.channelId.known, true);
    assert.equal(before.structuredContent.actual.pads[targetIndex].fields.channelId.value, targetPadId);
    assert.equal(before.structuredContent.actual.pads[targetIndex].fields.selected.known, true);
    assert.equal(before.structuredContent.actual.pads[targetIndex].fields.selected.value, false);
    assert.equal(before.structuredContent.actual.pads[previousSelectedIndex].fields.selected.value, true);
    assert.equal(before.structuredContent.nativeBitwigVerified, false);

    const selection = await session.client.callTool({
      name: selectTool.name,
      arguments: {
        context: before.structuredContent.actual.context,
        index: targetIndex,
        expectedPadId: targetPadId,
        expectedCurrent: false,
        confirm: true,
        acknowledgeSelectionChange: true,
        dryRun: false,
      },
    });
    assert.equal(selection.isError, false, JSON.stringify(selection.structuredContent));
    assert.equal(selection.structuredContent.success, true);
    assert.equal(selection.structuredContent.executed, true);
    assert.equal(selection.structuredContent.verified, true);
    assert.equal(selection.structuredContent.index, targetIndex);
    assert.equal(selection.structuredContent.actual.pads[targetIndex].fields.selected.value, true);
    assert.equal(selection.structuredContent.nativeBitwigVerified, false);

    const readback = await session.client.callTool({ name: getterTool.name, arguments: {} });
    assert.equal(readback.isError, false, JSON.stringify(readback.structuredContent));
    assert.equal(readback.structuredContent.success, true);
    assert.equal(readback.structuredContent.executed, false);
    const targetPad = readback.structuredContent.actual.pads[targetIndex];
    assert.equal(targetPad.index, targetIndex);
    assert.equal(targetPad.absoluteIndex, targetIndex);
    assert.equal(targetPad.identityKnown, true);
    assert.equal(targetPad.fields.exists.known, true);
    assert.equal(targetPad.fields.exists.value, true);
    assert.equal(targetPad.fields.channelId.known, true);
    assert.equal(targetPad.fields.channelId.value, targetPadId);
    assert.equal(targetPad.binding, before.structuredContent.actual.pads[targetIndex].binding);
    assert.equal(targetPad.fields.selected.known, true);
    assert.equal(targetPad.fields.selected.value, true);
    assert.equal(readback.structuredContent.actual.pads[previousSelectedIndex].fields.selected.value, false);
    assert.equal(readback.structuredContent.nativeBitwigVerified, false);

    assert.equal(selectDispatches, 1, 'exactly one synthetic editor-selection command was dispatched');
    assert.equal(getterCalls, 2, 'separate registered getters supplied the preflight and post-selection readback');
    assert.deepEqual(commands.map(({ action }) => action), ['state', 'select', 'state']);
    assert.equal(service.bridge.connected, false, 'the offline synthetic service is disconnected from Bitwig');
  } finally {
    await session.close();
  }
});
