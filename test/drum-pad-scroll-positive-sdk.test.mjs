import test from 'node:test';
import assert from 'node:assert/strict';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const byName = new Map(definitions.map(definition => [definition.name, definition]));
const targetOffset = 16;

function syntheticBank(offset, epoch) {
  const pads = Array.from({ length: 16 }, (_, index) => {
    const absoluteIndex = offset + index;
    const binding = `synthetic-drum-pad-${absoluteIndex}-epoch-${epoch}`;
    return {
      index,
      absoluteIndex,
      binding,
      identityKnown: true,
      fields: {
        exists: {
          known: true,
          value: true,
          revision: epoch,
          binding: `${binding}.exists`,
        },
        channelId: {
          known: true,
          value: `synthetic-pad-channel-${absoluteIndex}`,
          revision: epoch,
          binding: `${binding}.channelId`,
        },
      },
      allFieldsKnown: false,
    };
  });

  return {
    context: 'synthetic-fresh-drum-pad-bank-context',
    pads,
    offset,
    count: 32,
    capacity: 16,
    completeProjectCoverage: false,
    allVisibleFieldsKnown: false,
    allVisibleIdentitiesKnown: true,
    observerEpoch: epoch,
    midiNoteMappingKnown: false,
    rawRangeKnown: false,
    devicePersistentIdKnown: false,
    nativeCallbackOwnerTagAvailable: false,
  };
}

test('bitwig_scroll_drum_pad_bank dispatches one synthetic SDK write and a separate getter reads back offset and pad rows', async () => {
  const scrollTool = byName.get('bitwig_scroll_drum_pad_bank');
  const getterTool = byName.get('bitwig_get_drum_pad_bank');
  assert.ok(scrollTool, 'the registered MCP tool list contains bitwig_scroll_drum_pad_bank');
  assert.ok(getterTool, 'the registered MCP tool list contains bitwig_get_drum_pad_bank');

  let offset = 0;
  let epoch = 7;
  let scrollWrites = 0;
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
          actual: syntheticBank(offset, epoch),
          nativeBitwigVerified: false,
        };
      }

      if (command.action !== 'scroll') {
        throw new Error(`unexpected synthetic drum-pad action ${command.action}`);
      }

      scrollWrites++;
      assert.equal(command.context, 'synthetic-fresh-drum-pad-bank-context');
      assert.equal(command.targetOffset, targetOffset);
      assert.equal(command.expectedCurrentOffset, offset);
      assert.equal(command.expectedCount, 32);
      assert.equal(command.confirm, true);
      assert.equal(command.acknowledgeBankRetarget, true);
      assert.equal(command.dryRun, false);

      const before = syntheticBank(offset, epoch);
      offset = command.targetOffset;
      epoch++;
      const actual = syntheticBank(offset, epoch);
      return {
        success: true,
        verified: true,
        executed: true,
        executionUnknown: false,
        state: 'SYNTHETIC_TARGET_STATE_VERIFIED',
        action: 'scroll',
        previous: before.offset,
        requested: command.targetOffset,
        before,
        actual,
        getterPasses: 2,
        audioVerified: false,
        undoVerified: false,
        midiNoteMappingKnown: false,
        noAutomaticRetry: true,
        automaticRollback: false,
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
    assert.equal(before.structuredContent.actual.count, 32);
    assert.equal(before.structuredContent.actual.allVisibleIdentitiesKnown, true);
    assert.equal(before.structuredContent.nativeBitwigVerified, false);

    const scroll = await session.client.callTool({
      name: scrollTool.name,
      arguments: {
        context: before.structuredContent.actual.context,
        targetOffset,
        expectedCurrentOffset: before.structuredContent.actual.offset,
        expectedCount: before.structuredContent.actual.count,
        confirm: true,
        acknowledgeBankRetarget: true,
        dryRun: false,
      },
    });
    assert.equal(scroll.isError, false, JSON.stringify(scroll.structuredContent));
    assert.equal(scroll.structuredContent.success, true);
    assert.equal(scroll.structuredContent.executed, true);
    assert.equal(scroll.structuredContent.verified, true);
    assert.equal(scroll.structuredContent.previous, 0);
    assert.equal(scroll.structuredContent.requested, targetOffset);
    assert.equal(scroll.structuredContent.actual.offset, targetOffset);
    assert.equal(scroll.structuredContent.nativeBitwigVerified, false);
    assert.equal(scroll.structuredContent.audioVerified, false);

    const readback = await session.client.callTool({ name: getterTool.name, arguments: {} });
    assert.equal(readback.isError, false, JSON.stringify(readback.structuredContent));
    assert.equal(readback.structuredContent.success, true);
    assert.equal(readback.structuredContent.executed, false);
    assert.equal(readback.structuredContent.actual.context, before.structuredContent.actual.context);
    assert.equal(readback.structuredContent.actual.offset, targetOffset);
    assert.equal(readback.structuredContent.actual.count, 32);
    assert.equal(readback.structuredContent.actual.capacity, 16);
    assert.equal(readback.structuredContent.actual.allVisibleIdentitiesKnown, true);
    assert.equal(readback.structuredContent.actual.pads.length, 16);
    for (let index = 0; index < 16; index++) {
      const pad = readback.structuredContent.actual.pads[index];
      const absoluteIndex = targetOffset + index;
      assert.equal(pad.index, index);
      assert.equal(pad.absoluteIndex, absoluteIndex);
      assert.equal(pad.identityKnown, true);
      assert.equal(pad.fields.exists.known, true);
      assert.equal(pad.fields.exists.value, true);
      assert.equal(pad.fields.channelId.known, true);
      assert.equal(pad.fields.channelId.value, `synthetic-pad-channel-${absoluteIndex}`);
      assert.notEqual(pad.binding, before.structuredContent.actual.pads[index].binding);
    }
    assert.equal(readback.structuredContent.actual.allVisibleFieldsKnown, false);
    assert.equal(readback.structuredContent.nativeBitwigVerified, false);

    assert.equal(scrollWrites, 1, 'exactly one synthetic scroll setter was dispatched');
    assert.equal(getterCalls, 2, 'separate registered getters supplied the fresh context and post-write readback');
    assert.deepEqual(commands.map(({ action }) => action), ['state', 'scroll', 'state']);
    assert.equal(service.bridge.connected, false, 'the offline synthetic service is disconnected from Bitwig');
  } finally {
    await session.close();
  }
});
