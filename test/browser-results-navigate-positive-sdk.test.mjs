import assert from 'node:assert/strict';
import test from 'node:test';
import { z } from 'zod';
import { createService, definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const project = 'Offline Browser Results Navigate Test';
const extensionInstanceId = '00000000-0000-4000-8000-000000000323';
const buildId = 'd'.repeat(64);
const names = ['Synthetic Bass', 'Synthetic Lead', 'Synthetic Pad'];

function callEvidence(effects = []) {
  return {
    available: true,
    coverage: 'synthetic_public_api_fixture',
    entered: effects.length,
    returned: effects.length,
    effectsTruncated: false,
    untrackedMutationPossible: false,
    effects: structuredClone(effects),
  };
}

test('registered browser result navigate selects one synthetic row and a separate results getter reads it back', async () => {
  const windowTool = definitions.find(item => item.name === 'bitwig_get_browser_result_window');
  const navigateTool = definitions.find(item => item.name === 'bitwig_navigate_browser_results');
  assert.ok(windowTool, 'the registered browser results getter is available');
  assert.ok(navigateTool, 'the registered browser navigation tool is available');

  const windowArgs = z.object(windowTool.schema).strict().parse({ scope: 'results' });
  let selectedIndex = 0;
  let selectionRevision = 21;
  let navigateDispatches = 0;
  const commands = [];

  const snapshot = () => {
    const items = names.map((name, index) => ({
      index,
      bankIndex: index,
      name,
      selected: index === selectedIndex,
      persistentIdKnown: false,
    }));
    return {
      exists: true,
      queryEpoch: 4,
      totalCount: names.length,
      offset: 0,
      selectedIndexInWindow: selectedIndex,
      items,
      complete: true,
      context: `synthetic-browser-results-context-${selectionRevision}`,
      observedRevisions: {
        'popupBrowser.exists': 1,
        'browserResults.itemCount': 1,
        'browserResults.scrollPosition': 1,
        'browserResults.0.isSelected': selectionRevision,
        'browserResults.1.isSelected': selectionRevision,
        'browserResults.2.isSelected': selectionRevision,
      },
      scope: 'results',
      writesUncertainUntilReload: false,
      browserTargetIdentityKnown: false,
    };
  };

  const bridge = {
    connected: false,
    compatible: false,
    syntheticOnly: true,
    state: { projectName: project, extensionInstanceId, buildId },
    async call(command) {
      commands.push(structuredClone(command));

      if (command.op === 'browserResults' && command.action === 'window') {
        assert.deepEqual(command, { op: 'browserResults', action: 'window', ...windowArgs });
        const actual = snapshot();
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          state: 'OBSERVED_STATE_READ',
          action: 'window',
          before: structuredClone(actual),
          actual: structuredClone(actual),
          actualSnapshotPhase: 'synthetic_public_results_getter',
          noOp: false,
          getterPasses: 2,
          browserTargetIdentityKnown: false,
          insertionVerified: false,
          audioVerified: false,
          undoVerified: false,
          noAutomaticRetry: true,
          executionScope: 'synthetic_public_browser_results_getter',
          verificationScope: 'synthetic_current_results_and_selection_getter',
          nativeCallEvidence: callEvidence(),
          nativeBitwigVerified: false,
        };
      }

      assert.equal(command.op, 'browserResults');
      assert.equal(command.action, 'navigate');
      const before = snapshot();
      const navigateArgs = z.object(navigateTool.schema).strict().parse({
        context: before.context,
        confirm: true,
        dryRun: false,
        index: 1,
        expectedName: names[1],
        allowUnverifiedAudition: true,
        direction: 'next',
      });
      assert.deepEqual(command, { op: 'browserResults', action: 'navigate', ...navigateArgs });
      assert.equal(command.context, before.context, 'navigation uses the fresh results-window context');
      assert.equal(command.direction, 'next');
      assert.equal(command.index, 1);
      assert.equal(command.expectedName, 'Synthetic Lead');
      assert.equal(command.dryRun, false);
      assert.equal(before.selectedIndexInWindow, 0);
      assert.equal(before.items[0].selected, true);
      assert.equal(before.items[1].selected, false);
      assert.equal(navigateDispatches, 0, 'only one synthetic navigation dispatch is allowed');

      navigateDispatches += 1;
      selectedIndex = command.index;
      selectionRevision += 1;
      const firstLaterRead = snapshot();
      const secondLaterRead = snapshot();
      const verified = firstLaterRead.selectedIndexInWindow === command.index
        && secondLaterRead.selectedIndexInWindow === command.index
        && firstLaterRead.items[command.index].name === command.expectedName
        && secondLaterRead.items[command.index].name === command.expectedName
        && firstLaterRead.items[command.index].selected === true
        && secondLaterRead.items[command.index].selected === true
        && firstLaterRead.observedRevisions['browserResults.1.isSelected'] > before.observedRevisions['browserResults.1.isSelected']
        && secondLaterRead.context === firstLaterRead.context;

      const effect = {
        target: 'popupBrowser',
        apiCall: 'PopupBrowser.selectNextFile()',
        returned: true,
      };
      return {
        success: verified,
        verified,
        executed: true,
        executionUnknown: false,
        guardExecutionUnknown: false,
        state: verified ? 'TARGET_STATE_VERIFIED' : 'READBACK_MISMATCH',
        action: 'navigate',
        target: 'browserResults.1.isSelected',
        before,
        actual: secondLaterRead,
        actualSnapshotPhase: 'later_readback',
        noOp: false,
        getterPasses: verified ? 2 : 0,
        browserTargetIdentityKnown: false,
        insertionVerified: false,
        audioVerified: false,
        undoVerified: false,
        noAutomaticRetry: true,
        automaticRollback: false,
        executionScope: 'synthetic_popup_browser_selection_only',
        verificationScope: 'synthetic_expected_result_selection_two_later_getter_samples',
        nativeCallEvidence: callEvidence([effect]),
        nativeBitwigVerified: false,
      };
    },
  };

  const service = createService(bridge);
  const session = await connectOfflineMcpClient(service);
  let before;
  let navigated;
  let after;
  try {
    before = await session.client.callTool({ name: windowTool.name, arguments: windowArgs });
    assert.equal(before.isError, false, JSON.stringify(before.structuredContent));
    assert.equal(before.structuredContent.actual.selectedIndexInWindow, 0);
    assert.equal(before.structuredContent.actual.items[0].name, 'Synthetic Bass');

    const navigateArgs = z.object(navigateTool.schema).strict().parse({
      context: before.structuredContent.actual.context,
      confirm: true,
      dryRun: false,
      index: 1,
      expectedName: 'Synthetic Lead',
      allowUnverifiedAudition: true,
      direction: 'next',
    });
    navigated = await session.client.callTool({ name: navigateTool.name, arguments: navigateArgs });
    assert.equal(navigated.isError, false, JSON.stringify(navigated.structuredContent));

    after = await session.client.callTool({ name: windowTool.name, arguments: windowArgs });
    assert.equal(after.isError, false, JSON.stringify(after.structuredContent));
  } finally {
    await session.close();
  }

  const receipt = navigated.structuredContent;
  assert.equal(receipt.success, true);
  assert.equal(receipt.verified, true);
  assert.equal(receipt.executed, true);
  assert.equal(receipt.executionUnknown, false);
  assert.equal(receipt.state, 'TARGET_STATE_VERIFIED');
  assert.equal(receipt.action, 'navigate');
  assert.equal(receipt.getterPasses, 2);
  assert.equal(receipt.actual.selectedIndexInWindow, 1);
  assert.equal(receipt.actual.items[1].name, 'Synthetic Lead');
  assert.equal(receipt.actual.items[1].selected, true);
  assert.equal(receipt.insertionVerified, false);
  assert.equal(receipt.audioVerified, false);
  assert.equal(receipt.undoVerified, false);
  assert.equal(receipt.nativeBitwigVerified, false);

  const independentWindow = after.structuredContent;
  assert.equal(independentWindow.action, 'window');
  assert.equal(independentWindow.actual.scope, 'results');
  assert.equal(independentWindow.actual.selectedIndexInWindow, 1);
  assert.equal(independentWindow.actual.items[1].name, 'Synthetic Lead');
  assert.equal(independentWindow.actual.items[1].selected, true,
    'the separate registered results getter reads the synthetic selection');
  assert.equal(independentWindow.nativeBitwigVerified, false);
  assert.equal(navigateDispatches, 1, 'exactly one synthetic navigation was dispatched');
  assert.equal(commands.filter(command => command.action === 'navigate').length, 1);
  assert.deepEqual(commands.map(command => `${command.action}:${command.scope ?? command.direction ?? ''}`), [
    'window:results',
    'navigate:next',
    'window:results',
  ]);
  assert.equal(bridge.syntheticOnly, true);
  assert.equal(service.nativeSafety.status.quarantined, false);
});
