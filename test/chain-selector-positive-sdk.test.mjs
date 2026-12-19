import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const project = 'Offline Chain Selector Readback';
const projectRootId = 'offline-chain-selector-root';
const extensionInstanceId = '00000000-0000-4000-8000-000000000193';
const buildId = 'b'.repeat(64);
const layers = [
  { index: 0, channelId: 'layer-id-00', name: 'Synthetic Layer A' },
  { index: 1, channelId: 'layer-id-01', name: 'Synthetic Layer B' },
];
const guardPaths = [
  'transport.exists',
  'transport.isPlaying',
  'transport.isArrangerRecordEnabled',
  'transport.isArrangerOverdubEnabled',
  'transport.isClipLauncherOverdubEnabled',
  'transport.isArrangerAutomationWriteEnabled',
  'transport.isClipLauncherAutomationWriteEnabled',
];

function revisions(indexRevision, activeIdRevision, activeNameRevision) {
  return {
    'chainSelector.exists': 4,
    'chainSelector.activeChainIndex': indexRevision,
    'chainSelector.chainCount': 6,
    'chainSelector.activeChain.exists': 7,
    'chainSelector.activeChain.name': activeNameRevision,
    'chainSelector.activeChain.channelId': activeIdRevision,
    'application.projectName': 8,
    'project.getRootTrackGroup.channelId': 9,
    'project.getRootTrackGroup.exists': 10,
    'transport.exists': 11,
    'transport.isPlaying': 12,
    'transport.isArrangerRecordEnabled': 13,
    'transport.isArrangerOverdubEnabled': 14,
    'transport.isClipLauncherOverdubEnabled': 15,
    'transport.isArrangerAutomationWriteEnabled': 16,
    'transport.isClipLauncherAutomationWriteEnabled': 17,
  };
}

function sample(activeIndex, callbackRevisions, readGeneration) {
  const active = layers[activeIndex];
  const values = {
    'chainSelector.exists': true,
    'chainSelector.activeChainIndex': activeIndex,
    'chainSelector.chainCount': layers.length,
    'chainSelector.activeChain.exists': true,
    'chainSelector.activeChain.name': active.name,
    'chainSelector.activeChain.channelId': active.channelId,
    'application.projectName': project,
    'project.getRootTrackGroup.channelId': projectRootId,
    'project.getRootTrackGroup.exists': true,
    'transport.exists': true,
    'transport.isPlaying': false,
    'transport.isArrangerRecordEnabled': false,
    'transport.isArrangerOverdubEnabled': false,
    'transport.isClipLauncherOverdubEnabled': false,
    'transport.isArrangerAutomationWriteEnabled': false,
    'transport.isClipLauncherAutomationWriteEnabled': false,
  };
  return {
    values,
    observedRevisions: callbackRevisions,
    layerWindow: {
      kind: 'layer',
      scope: 'containers',
      offset: 0,
      capacity: 8,
      count: layers.length,
      items: structuredClone(layers),
    },
    activeIndexMappingInVisibleWindow: true,
  };
}

function stateReceipt(actual, readGeneration) {
  return {
    success: true,
    verified: true,
    executed: false,
    executionUnknown: false,
    guardExecutionUnknown: false,
    action: 'state',
    state: 'OBSERVED_STATE_READ',
    before: structuredClone(actual),
    actual,
    context: `synthetic-chain-selector-context-${readGeneration}`,
    issuedReadGeneration: readGeneration,
    index: actual.values['chainSelector.activeChainIndex'],
    previousIndex: -1,
    noOp: false,
    getterPasses: 0,
    commandContextConsumed: false,
    writesUncertainUntilReload: false,
    noAutomaticRetry: true,
    automaticRollback: false,
    atomic: false,
    verificationScope: 'active_chain_index_and_active_layer_uuid_name_against_independent_existing_probe_layer_window',
    guardCallEvidence: { nativeCallEvidence: [] },
    audioVerified: false,
    undoVerified: false,
    persistenceVerified: false,
    devicePersistentIdKnown: false,
    launcherRecordingStateVerified: false,
    gridModulesVerified: false,
    nativeBitwigVerified: false,
  };
}

test('registered bitwig_select_active_device_chain selects one synthetic visible layer and a separate state readback confirms it', async () => {
  const selectTool = definitions.find(definition => definition.name === 'bitwig_select_active_device_chain');
  assert.ok(selectTool, 'the Full192 registry contains bitwig_select_active_device_chain');

  const stateArgs = z.object(selectTool.schema).strict().parse({ request: { action: 'state' } });
  const selectArgs = z.object(selectTool.schema).strict().parse({
    request: {
      action: 'select',
      expectedScope: { project, projectRootId, buildId, extensionInstanceId },
      context: 'synthetic-chain-selector-context-7',
      expectedCurrentIndex: 0,
      index: 1,
      expectedLayerId: layers[1].channelId,
      expectedLayerName: layers[1].name,
      confirm: true,
      allowUnverifiedAudibleImpact: true,
      acknowledgeActiveChainChange: true,
      acknowledgeNoAutomaticRollback: true,
      dryRun: false,
    },
  });

  let activeIndex = 0;
  let readGeneration = 6;
  let callbackRevisions = revisions(20, 30, 40);
  const commands = [];
  const selectionFrames = [];
  const bridge = { connected: false, compatible: false, state: null };
  const service = {
    bridge,
    async call(command) {
      commands.push(structuredClone(command));
      assert.equal(command.op, 'chainSelector', 'the registered MCP handler uses the typed chain-selector route');

      if (command.action === 'state') {
        readGeneration += 1;
        const actual = sample(activeIndex, callbackRevisions, readGeneration);
        return stateReceipt(actual, readGeneration);
      }

      assert.equal(command.action, 'select');
      assert.deepEqual(command, {
        op: 'chainSelector',
        ...selectArgs.request,
      }, 'selection forwards the exact validated scope, context, guards and visible-layer identity');
      const before = sample(activeIndex, callbackRevisions, readGeneration);
      assert.deepEqual(command.expectedScope, { project, projectRootId, buildId, extensionInstanceId });
      assert.equal(before.values['application.projectName'], command.expectedScope.project);
      assert.equal(before.values['project.getRootTrackGroup.channelId'], command.expectedScope.projectRootId);
      assert.equal(command.context, 'synthetic-chain-selector-context-7');
      assert.equal(command.expectedCurrentIndex, 0);
      assert.equal(command.index, 1);
      assert.equal(command.expectedLayerId, layers[1].channelId);
      assert.equal(command.expectedLayerName, layers[1].name);
      for (const path of guardPaths) {
        assert.equal(before.values[path], path === 'transport.exists' ? true : false, `${path} is freshly guarded`);
      }
      assert.equal(before.values['chainSelector.activeChainIndex'], 0);
      assert.equal(before.values['chainSelector.activeChain.channelId'], layers[0].channelId);
      assert.deepEqual(before.layerWindow.items, layers);

      activeIndex = 1;
      callbackRevisions = revisions(21, 31, 41);
      const firstLaterFrame = sample(activeIndex, callbackRevisions, readGeneration);
      const secondLaterFrame = sample(activeIndex, callbackRevisions, readGeneration);
      selectionFrames.push(firstLaterFrame, secondLaterFrame);
      assert.ok(firstLaterFrame.observedRevisions['chainSelector.activeChainIndex'] > before.observedRevisions['chainSelector.activeChainIndex']);
      assert.ok(firstLaterFrame.observedRevisions['chainSelector.activeChain.channelId'] > before.observedRevisions['chainSelector.activeChain.channelId']);
      assert.deepEqual(secondLaterFrame, firstLaterFrame, 'two later callback-backed frames are stable');
      assert.deepEqual(firstLaterFrame.layerWindow.items, before.layerWindow.items,
        'the independent visible layer bank preserves both layer UUIDs and names');

      return {
        success: true,
        verified: true,
        executed: true,
        executionUnknown: false,
        guardExecutionUnknown: false,
        action: 'select',
        state: 'TARGET_STATE_VERIFIED',
        before,
        actual: firstLaterFrame,
        context: command.context,
        issuedReadGeneration: readGeneration,
        index: 1,
        previousIndex: 0,
        noOp: false,
        getterPasses: 2,
        commandContextConsumed: true,
        writesUncertainUntilReload: false,
        noAutomaticRetry: true,
        automaticRollback: false,
        atomic: false,
        verificationScope: 'active_chain_index_and_active_layer_uuid_name_against_independent_existing_probe_layer_window',
        guardCallEvidence: { nativeCallEvidence: [{ api: 'SettableIntegerValue.set(int)', target: 'chainSelector.activeChainIndex', returned: true }] },
        audioVerified: false,
        undoVerified: false,
        persistenceVerified: false,
        devicePersistentIdKnown: false,
        launcherRecordingStateVerified: false,
        gridModulesVerified: false,
        nativeBitwigVerified: false,
      };
    },
  };
  const session = await connectOfflineMcpClient(service);

  try {
    const before = await session.client.callTool({ name: selectTool.name, arguments: stateArgs });
    assert.equal(before.isError, false, JSON.stringify(before.structuredContent));
    assert.equal(before.structuredContent.success, true);
    assert.equal(before.structuredContent.verified, true);
    assert.equal(before.structuredContent.executed, false);
    assert.equal(before.structuredContent.action, 'state');
    assert.equal(before.structuredContent.actual.values['chainSelector.activeChainIndex'], 0);
    assert.equal(before.structuredContent.actual.values['chainSelector.activeChain.channelId'], layers[0].channelId);
    assert.equal(before.structuredContent.context, selectArgs.request.context);
    for (const path of guardPaths) {
      assert.equal(before.structuredContent.actual.values[path], path === 'transport.exists' ? true : false);
    }

    const selected = await session.client.callTool({ name: selectTool.name, arguments: selectArgs });
    assert.equal(selected.isError, false, JSON.stringify(selected.structuredContent));
    assert.equal(selected.structuredContent.success, true);
    assert.equal(selected.structuredContent.verified, true);
    assert.equal(selected.structuredContent.executed, true);
    assert.equal(selected.structuredContent.executionUnknown, false);
    assert.equal(selected.structuredContent.guardExecutionUnknown, false);
    assert.equal(selected.structuredContent.state, 'TARGET_STATE_VERIFIED');
    assert.equal(selected.structuredContent.previousIndex, 0);
    assert.equal(selected.structuredContent.index, 1);
    assert.equal(selected.structuredContent.actual.values['chainSelector.activeChain.channelId'], layers[1].channelId);
    assert.equal(selected.structuredContent.actual.values['chainSelector.activeChain.name'], layers[1].name);
    assert.equal(selected.structuredContent.getterPasses, 2);
    assert.equal(selected.structuredContent.commandContextConsumed, true);
    assert.equal(selected.structuredContent.noAutomaticRetry, true);
    assert.equal(selected.structuredContent.automaticRollback, false);
    assert.equal(selected.structuredContent.atomic, false);
    assert.equal(selected.structuredContent.audioVerified, false);
    assert.equal(selected.structuredContent.persistenceVerified, false);
    assert.equal(selected.structuredContent.nativeBitwigVerified, false);

    const after = await session.client.callTool({ name: selectTool.name, arguments: stateArgs });
    assert.equal(after.isError, false, JSON.stringify(after.structuredContent));
    assert.equal(after.structuredContent.success, true);
    assert.equal(after.structuredContent.verified, true);
    assert.equal(after.structuredContent.executed, false);
    assert.equal(after.structuredContent.action, 'state');
    assert.equal(after.structuredContent.actual.values['chainSelector.activeChainIndex'], 1);
    assert.equal(after.structuredContent.actual.values['chainSelector.activeChain.channelId'], layers[1].channelId);
    assert.equal(after.structuredContent.actual.values['chainSelector.activeChain.name'], layers[1].name);
    assert.deepEqual(after.structuredContent.actual.layerWindow.items, layers,
      'the separate registered state getter preserves the neighboring layer');
    assert.equal(after.structuredContent.actual.activeIndexMappingInVisibleWindow, true);
    for (const path of guardPaths) {
      assert.equal(after.structuredContent.actual.values[path], path === 'transport.exists' ? true : false);
    }
    assert.equal(after.structuredContent.audioVerified, false);
    assert.equal(after.structuredContent.persistenceVerified, false);
    assert.equal(after.structuredContent.nativeBitwigVerified, false);

    assert.deepEqual(commands.map(command => command.action), ['state', 'select', 'state']);
    assert.equal(commands.filter(command => command.action === 'select').length, 1,
      'exactly one selection dispatch is sent');
    assert.ok(commands.every(command => command.op === 'chainSelector'),
      'the MCP path sends no navigation, pin, audio, or unrelated operation');
    assert.equal(selectionFrames.length, 2);
    assert.deepEqual(selectionFrames[1], selectionFrames[0]);
    assert.equal(bridge.connected, false, 'the fixture has no connection to Bitwig');
  } finally {
    await session.close();
  }
});
