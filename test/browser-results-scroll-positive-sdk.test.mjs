import assert from 'node:assert/strict';
import test from 'node:test';
import { z } from 'zod';
import { createService, definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const project = 'Offline Browser Results Scroll Test';
const extensionInstanceId = '00000000-0000-4000-8000-000000000325';
const buildId = 'f'.repeat(64);
const totalCount = 64;
const names = Array.from({ length: totalCount }, (_, index) => `Synthetic Result ${index}`);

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

test('registered browser result scroll changes one synthetic offset and a separate getter reads the new window', async () => {
  const windowTool = definitions.find(item => item.name === 'bitwig_get_browser_result_window');
  const scrollTool = definitions.find(item => item.name === 'bitwig_scroll_browser_result_window');
  assert.ok(windowTool, 'the registered results-window getter is available');
  assert.ok(scrollTool, 'the registered results-window scroll tool is available');

  const windowArgs = z.object(windowTool.schema).strict().parse({ scope: 'results' });
  let offset = 0;
  let scrollRevision = 17;
  let scrollDispatches = 0;
  const commands = [];

  const snapshot = (includeItems = true) => {
    const visibleCount = Math.min(32, totalCount - offset);
    const items = includeItems
      ? Array.from({ length: visibleCount }, (_, bankIndex) => ({
        index: offset + bankIndex,
        bankIndex,
        name: names[offset + bankIndex],
        selected: false,
        persistentIdKnown: false,
      }))
      : null;
    const observedRevisions = {
      'application.projectName': 1,
      'project.getRootTrackGroup.channelId': 1,
      'project.getRootTrackGroup.exists': 1,
      'popupBrowser.exists': 4,
      'popupBrowser.title': 3,
      'popupBrowser.selectedContentTypeIndex': 2,
      'popupBrowser.selectedContentTypeName': 2,
      'popupBrowser.canAudition': 2,
      'popupBrowser.shouldAudition': 2,
      'popupBrowser.resultsColumn.exists': 2,
      'popupBrowser.resultsColumn.entryCount': 2,
      'browserResults.exists': 2,
      'browserResults.itemCount': 2,
      'browserResults.scrollPosition': scrollRevision,
    };
    if (includeItems) {
      for (let bankIndex = 0; bankIndex < visibleCount; bankIndex += 1) {
        for (const field of ['exists', 'name', 'isSelected']) {
          observedRevisions[`browserResults.${bankIndex}.${field}`] = scrollRevision;
        }
      }
    }
    return {
      exists: true,
      queryEpoch: 9,
      totalCount,
      offset,
      selectedIndexInWindow: -1,
      items,
      complete: includeItems && offset === 0 && totalCount <= 32,
      context: `synthetic-browser-results-${offset}-${scrollRevision}`,
      observedRevisions,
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
        const actual = snapshot(true);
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
          verificationScope: 'synthetic_current_result_window_getter',
          nativeCallEvidence: callEvidence(),
          nativeBitwigVerified: false,
        };
      }

      const before = snapshot(true);
      const scrollArgs = z.object(scrollTool.schema).strict().parse({
        context: before.context,
        confirm: true,
        dryRun: false,
        expectedCurrent: offset,
        offset: 32,
        acknowledgeWindowRetarget: true,
      });
      assert.deepEqual(command, { op: 'browserResults', action: 'scroll', ...scrollArgs });
      assert.equal(command.context, before.context, 'scroll uses the fresh results-window context');
      assert.equal(command.expectedCurrent, 0);
      assert.equal(command.offset, 32);
      assert.equal(command.dryRun, false);
      assert.equal(before.offset, 0);
      assert.equal(before.items.length, 32);
      assert.equal(before.items[0].index, 0);
      assert.equal(before.items[0].name, names[0]);
      assert.equal(before.items[31].index, 31);
      assert.equal(before.items[31].name, names[31]);
      assert.equal(scrollDispatches, 0, 'only one synthetic offset setter is allowed');

      scrollDispatches += 1;
      offset = command.offset;
      scrollRevision += 1;
      const firstLaterRead = snapshot(false);
      const secondLaterRead = snapshot(false);
      const verified = firstLaterRead.offset === command.offset
        && secondLaterRead.offset === command.offset
        && firstLaterRead.observedRevisions['browserResults.scrollPosition']
          > before.observedRevisions['browserResults.scrollPosition']
        && secondLaterRead.context === firstLaterRead.context;
      const effect = {
        target: 'browserResults.scrollPosition',
        apiCall: 'SettableIntegerValue.set(int)',
        returned: true,
      };
      return {
        success: verified,
        verified,
        executed: true,
        executionUnknown: false,
        guardExecutionUnknown: false,
        state: verified ? 'TARGET_STATE_VERIFIED' : 'READBACK_MISMATCH',
        action: 'scroll',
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
        writesUncertainUntilReload: false,
        executionScope: 'synthetic_result_bank_absolute_offset_only',
        verificationScope: 'synthetic_absolute_result_offset_two_later_metadata_samples',
        requiresFreshWindowReadBeforeFurtherWrites: true,
        windowItemsSampledAfterWrite: false,
        allNewWindowMetadataCallbackConfirmed: false,
        selectionOutsideWindowVerified: false,
        nativeCallEvidence: callEvidence([effect]),
        nativeBitwigVerified: false,
      };
    },
  };

  const service = createService(bridge);
  const session = await connectOfflineMcpClient(service);
  let before;
  let scrolled;
  let readback;
  try {
    before = await session.client.callTool({ name: windowTool.name, arguments: windowArgs });
    assert.equal(before.isError, false, JSON.stringify(before.structuredContent));
    assert.equal(before.structuredContent.actual.scope, 'results');
    assert.equal(before.structuredContent.actual.offset, 0);
    assert.equal(before.structuredContent.actual.items.length, 32);
    assert.equal(before.structuredContent.actual.items[0].index, 0);
    assert.equal(before.structuredContent.actual.items[0].name, names[0]);
    assert.equal(before.structuredContent.actual.items[31].index, 31);
    assert.equal(before.structuredContent.actual.items[31].name, names[31]);

    const scrollArgs = z.object(scrollTool.schema).strict().parse({
      context: before.structuredContent.actual.context,
      confirm: true,
      dryRun: false,
      expectedCurrent: before.structuredContent.actual.offset,
      offset: 32,
      acknowledgeWindowRetarget: true,
    });
    scrolled = await session.client.callTool({ name: scrollTool.name, arguments: scrollArgs });
    assert.equal(scrolled.isError, false, JSON.stringify(scrolled.structuredContent));

    readback = await session.client.callTool({ name: windowTool.name, arguments: windowArgs });
    assert.equal(readback.isError, false, JSON.stringify(readback.structuredContent));
  } finally {
    await session.close();
  }

  const receipt = scrolled.structuredContent;
  assert.equal(receipt.success, true);
  assert.equal(receipt.verified, true);
  assert.equal(receipt.executed, true);
  assert.equal(receipt.executionUnknown, false);
  assert.equal(receipt.state, 'TARGET_STATE_VERIFIED');
  assert.equal(receipt.action, 'scroll');
  assert.equal(receipt.getterPasses, 2);
  assert.equal(receipt.before.offset, 0);
  assert.equal(receipt.actual.offset, 32);
  assert.equal(receipt.actual.items, null);
  assert.equal(receipt.windowItemsSampledAfterWrite, false);
  assert.equal(receipt.requiresFreshWindowReadBeforeFurtherWrites, true);
  assert.equal(receipt.insertionVerified, false);
  assert.equal(receipt.audioVerified, false);
  assert.equal(receipt.undoVerified, false);
  assert.equal(receipt.nativeBitwigVerified, false);
  assert.equal(receipt.nativeCallEvidence.entered, 1);
  assert.equal(receipt.nativeCallEvidence.returned, 1);
  assert.equal(receipt.nativeCallEvidence.effects[0].target, 'browserResults.scrollPosition');
  assert.equal(receipt.nativeCallEvidence.effects[0].apiCall, 'SettableIntegerValue.set(int)');

  const independentWindow = readback.structuredContent;
  assert.equal(independentWindow.success, true);
  assert.equal(independentWindow.verified, true);
  assert.equal(independentWindow.executed, false);
  assert.equal(independentWindow.actual.scope, 'results');
  assert.equal(independentWindow.actual.offset, 32);
  assert.equal(independentWindow.actual.totalCount, totalCount);
  assert.equal(independentWindow.actual.items.length, 32);
  assert.equal(independentWindow.actual.items[0].index, 32);
  assert.equal(independentWindow.actual.items[0].bankIndex, 0);
  assert.equal(independentWindow.actual.items[0].name, names[32]);
  assert.equal(independentWindow.actual.items[31].index, 63);
  assert.equal(independentWindow.actual.items[31].name, names[63]);
  assert.equal(independentWindow.actual.items.every(item => item.selected === false), true);
  assert.equal(independentWindow.nativeBitwigVerified, false);

  assert.equal(scrollDispatches, 1, 'exactly one synthetic result-window scroll was dispatched');
  assert.deepEqual(commands.map(command => `${command.action}:${command.scope ?? ''}`), [
    'window:results',
    'scroll:',
    'window:results',
  ]);
  assert.equal(bridge.connected, false);
  assert.equal(bridge.syntheticOnly, true);
});
