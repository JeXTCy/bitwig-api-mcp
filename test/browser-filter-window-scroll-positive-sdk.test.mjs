import assert from 'node:assert/strict';
import test from 'node:test';
import { z } from 'zod';
import { createService, definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const project = 'Offline Browser Filter Scroll Test';
const projectRootId = 'synthetic-browser-filter-scroll-root';
const extensionInstanceId = '00000000-0000-4000-8000-000000000326';
const buildId = 'a'.repeat(64);
const column = 'category';
const totalCount = 40;
const selectedIndex = 10;
const names = Array.from({ length: totalCount }, (_, index) => `Synthetic Category ${index}`);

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

test('registered browser filter scroll gets a fresh window readback with new items and stable selection', async () => {
  const controlTool = definitions.find(item => item.name === 'bitwig_browser_control');
  const scrollTool = definitions.find(item => item.name === 'bitwig_scroll_browser_filter_window');
  assert.ok(controlTool, 'the registered filter-window getter is available');
  assert.ok(scrollTool, 'the registered filter-window scroll tool is available');

  const filterWindowArgs = z.object(controlTool.schema).strict().parse({
    request: { action: 'filterWindow', column, includeWildcard: true },
  });
  let offset = 0;
  let scrollRevision = 13;
  let queryEpoch = 8;
  let scrollDispatches = 0;
  let filterWindowReads = 0;
  const commands = [];

  const snapshot = (includeItems = true) => {
    const context = `synthetic-category-filter-${queryEpoch}-${offset}-${scrollRevision}`;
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
      'popupBrowser.categoryColumn.exists': 2,
      'popupBrowser.categoryColumn.name': 2,
      'popupBrowser.categoryColumn.entryCount': 2,
      'browserFilters.category.exists': 2,
      'browserFilters.category.itemCount': 2,
      'browserFilters.category.scrollPosition': scrollRevision,
      'browserFilters.category.canScrollBackwards': 2,
      'browserFilters.category.canScrollForwards': 2,
      'popupBrowser.categoryColumn.getWildcardItem.exists': 2,
      'popupBrowser.categoryColumn.getWildcardItem.name': 2,
      'popupBrowser.categoryColumn.getWildcardItem.isSelected': 5,
      'popupBrowser.categoryColumn.getWildcardItem.hitCount': 2,
    };
    const values = {
      'application.projectName': project,
      'project.getRootTrackGroup.channelId': projectRootId,
      'project.getRootTrackGroup.exists': true,
      'popupBrowser.exists': true,
      'popupBrowser.title': 'Synthetic Browser',
      'popupBrowser.selectedContentTypeIndex': 0,
      'popupBrowser.selectedContentTypeName': 'Devices',
      'popupBrowser.canAudition': false,
      'popupBrowser.shouldAudition': false,
      'popupBrowser.categoryColumn.exists': true,
      'popupBrowser.categoryColumn.name': 'Category',
      'popupBrowser.categoryColumn.entryCount': totalCount,
      'browserFilters.category.exists': true,
      'browserFilters.category.itemCount': totalCount,
      'browserFilters.category.scrollPosition': offset,
      'browserFilters.category.canScrollBackwards': offset > 0,
      'browserFilters.category.canScrollForwards': offset + 16 < totalCount,
      'popupBrowser.categoryColumn.getWildcardItem.exists': true,
      'popupBrowser.categoryColumn.getWildcardItem.name': 'Any Category',
      'popupBrowser.categoryColumn.getWildcardItem.isSelected': false,
      'popupBrowser.categoryColumn.getWildcardItem.hitCount': totalCount,
    };
    for (let bankIndex = 0; bankIndex < Math.min(16, totalCount - offset); bankIndex += 1) {
      const globalIndex = offset + bankIndex;
      const selected = globalIndex === selectedIndex;
      for (const field of ['exists', 'name', 'isSelected', 'hitCount']) {
        observedRevisions[`browserFilters.category.${bankIndex}.${field}`] = scrollRevision;
      }
      values[`browserFilters.category.${bankIndex}.exists`] = true;
      values[`browserFilters.category.${bankIndex}.name`] = names[globalIndex];
      values[`browserFilters.category.${bankIndex}.isSelected`] = selected;
      values[`browserFilters.category.${bankIndex}.hitCount`] = 1;
    }

    const items = includeItems
      ? Array.from({ length: Math.min(16, totalCount - offset) }, (_, bankIndex) => {
        const index = offset + bankIndex;
        return {
          index,
          bankIndex,
          name: names[index],
          selected: index === selectedIndex,
          hitCount: 1,
          persistentIdKnown: false,
        };
      })
      : null;
    return {
      ...values,
      context,
      observedRevisions,
      scope: 'session',
      writesUncertainUntilReload: false,
      browserTargetIdentityKnown: false,
      column,
      columnName: 'Category',
      entryCount: totalCount,
      bankItemCount: totalCount,
      offset,
      capacity: 16,
      items,
      windowItemsSampled: includeItems,
      wildcard: {
        source: 'BrowserFilterColumn.getWildcardItem()',
        name: 'Any Category',
        selected: false,
        hitCount: totalCount,
        separateFromBankItems: true,
      },
      complete: includeItems && offset === 0 && totalCount <= 16,
      queryEpoch,
      entryCountAndBankCountRelationAssumed: false,
    };
  };

  const bridge = {
    connected: false,
    compatible: false,
    syntheticOnly: true,
    state: { projectName: project, projectRootId, extensionInstanceId, buildId },
    async call(command) {
      commands.push(structuredClone(command));

      if (command.op === 'browserControl' && command.action === 'filterWindow') {
        assert.deepEqual(command, {
          op: 'browserControl',
          action: 'filterWindow',
          column,
          includeWildcard: true,
        });
        filterWindowReads += 1;
        const actual = snapshot(true);
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          state: 'OBSERVED_STATE_READ',
          action: 'filterWindow',
          before: structuredClone(actual),
          actual: structuredClone(actual),
          actualSnapshotPhase: 'synthetic_public_filter_getter',
          noOp: false,
          getterPasses: 2,
          allNewWindowMetadataCallbackConfirmed: false,
          requiresFreshWindowReadBeforeFurtherWrites: false,
          selectionOutsideWindowVerified: false,
          audioVerified: false,
          insertionVerified: false,
          undoVerified: false,
          writesUncertainUntilReload: false,
          noAutomaticRetry: true,
          automaticRollback: false,
          executionScope: 'synthetic_filter_window_getter_only',
          verificationScope: 'synthetic_popup_session_and_explicit_filter_window_samples',
          guardCallEvidence: callEvidence([
            {
              target: 'browserFilters.category.scrollPosition',
              apiCall: 'Scrollable.scrollPosition()',
              returned: offset,
            },
            {
              target: 'popupBrowser.categoryColumn.getWildcardItem.isSelected',
              apiCall: 'BrowserItem.isSelected()',
              returned: false,
            },
          ]),
          nativeCallEvidence: callEvidence(),
          nativeBitwigVerified: false,
        };
      }

      assert.equal(command.op, 'browserFilters');
      assert.equal(command.action, 'scroll');
      const before = snapshot(true);
      const expectedCommand = {
        op: 'browserFilters',
        action: 'scroll',
        column,
        context: before.context,
        confirm: true,
        dryRun: false,
        expectedCurrent: before.offset,
        offset: 8,
        acknowledgeWindowRetarget: true,
      };
      assert.deepEqual(command, expectedCommand, 'scroll uses the fresh context and every required guard');
      assert.equal(command.context, before.context);
      assert.equal(command.expectedCurrent, 0);
      assert.equal(command.offset, 8);
      assert.equal(command.confirm, true);
      assert.equal(command.acknowledgeWindowRetarget, true);
      assert.equal(command.dryRun, false);
      assert.equal(before.items.length, 16);
      assert.equal(before.items[0].index, 0);
      assert.equal(before.items[15].index, 15);
      assert.equal(before.items[selectedIndex].selected, true);
      assert.equal(scrollDispatches, 0, 'only one synthetic filter-window scroll is allowed');

      scrollDispatches += 1;
      offset = command.offset;
      scrollRevision += 1;
      queryEpoch += 1;
      const firstLaterRead = snapshot(false);
      const secondLaterRead = snapshot(false);
      const targetRevision = 'browserFilters.category.scrollPosition';
      const selectionPath = 'popupBrowser.categoryColumn.getWildcardItem.isSelected';
      const verified = firstLaterRead.offset === command.offset
        && secondLaterRead.offset === command.offset
        && firstLaterRead.observedRevisions[targetRevision] > before.observedRevisions[targetRevision]
        && secondLaterRead.observedRevisions[targetRevision] > before.observedRevisions[targetRevision]
        && firstLaterRead.observedRevisions[selectionPath] === before.observedRevisions[selectionPath]
        && secondLaterRead.observedRevisions[selectionPath] === before.observedRevisions[selectionPath]
        && firstLaterRead.wildcard.selected === before.wildcard.selected
        && secondLaterRead.wildcard.selected === before.wildcard.selected
        && firstLaterRead.context === secondLaterRead.context;
      const effect = {
        target: targetRevision,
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
        allNewWindowMetadataCallbackConfirmed: false,
        requiresFreshWindowReadBeforeFurtherWrites: true,
        selectionOutsideWindowVerified: false,
        audioVerified: false,
        insertionVerified: false,
        undoVerified: false,
        writesUncertainUntilReload: false,
        noAutomaticRetry: true,
        automaticRollback: false,
        executionScope: 'synthetic_absolute_filter_window_offset_only',
        verificationScope: 'synthetic_absolute_filter_offset_two_later_stable_metadata_samples',
        guardCallEvidence: callEvidence([
          {
            target: targetRevision,
            apiCall: 'Scrollable.scrollPosition()',
            returned: 0,
          },
          {
            target: selectionPath,
            apiCall: 'BrowserItem.isSelected()',
            returned: false,
          },
        ]),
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
    before = await session.client.callTool({ name: controlTool.name, arguments: filterWindowArgs });
    assert.equal(before.isError, false, JSON.stringify(before.structuredContent));
    assert.equal(before.structuredContent.success, true);
    assert.equal(before.structuredContent.verified, true);
    assert.equal(before.structuredContent.executed, false);
    assert.equal(before.structuredContent.actual.scope, 'session');
    assert.equal(before.structuredContent.actual.column, column);
    assert.equal(before.structuredContent.actual.offset, 0);
    assert.equal(before.structuredContent.actual.items.length, 16);
    assert.equal(before.structuredContent.actual.items[0].name, names[0]);
    assert.equal(before.structuredContent.actual.items[15].name, names[15]);
    assert.equal(before.structuredContent.actual.items[selectedIndex].selected, true);
    assert.equal(before.structuredContent.actual.wildcard.selected, false);
    assert.equal(before.structuredContent.nativeBitwigVerified, false);

    const scrollArgs = z.object(scrollTool.schema).strict().parse({
      column,
      context: before.structuredContent.actual.context,
      confirm: true,
      dryRun: false,
      expectedCurrent: before.structuredContent.actual.offset,
      offset: 8,
      acknowledgeWindowRetarget: true,
    });
    scrolled = await session.client.callTool({ name: scrollTool.name, arguments: scrollArgs });
    assert.equal(scrolled.isError, false, JSON.stringify(scrolled.structuredContent));

    readback = await session.client.callTool({ name: controlTool.name, arguments: filterWindowArgs });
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
  assert.equal(receipt.noOp, false);
  assert.equal(receipt.getterPasses, 2);
  assert.equal(receipt.before.offset, 0);
  assert.equal(receipt.before.observedRevisions['browserFilters.category.scrollPosition'], 13);
  assert.equal(receipt.actual.offset, 8);
  assert.equal(receipt.actual.observedRevisions['browserFilters.category.scrollPosition'], 14);
  assert.equal(receipt.actual.items, null);
  assert.equal(receipt.actual.windowItemsSampled, false);
  assert.equal(receipt.allNewWindowMetadataCallbackConfirmed, false);
  assert.equal(receipt.requiresFreshWindowReadBeforeFurtherWrites, true);
  assert.equal(receipt.before.wildcard.selected, false);
  assert.equal(receipt.actual.wildcard.selected, false);
  assert.notEqual(receipt.actual.context, before.structuredContent.actual.context);
  assert.equal(receipt.insertionVerified, false);
  assert.equal(receipt.audioVerified, false);
  assert.equal(receipt.undoVerified, false);
  assert.equal(receipt.nativeBitwigVerified, false);
  assert.equal(receipt.nativeCallEvidence.entered, 1);
  assert.equal(receipt.nativeCallEvidence.returned, 1);
  assert.equal(receipt.nativeCallEvidence.effects[0].target, 'browserFilters.category.scrollPosition');
  assert.equal(receipt.nativeCallEvidence.effects[0].apiCall, 'SettableIntegerValue.set(int)');

  const independentWindow = readback.structuredContent;
  assert.equal(independentWindow.success, true);
  assert.equal(independentWindow.verified, true);
  assert.equal(independentWindow.executed, false);
  assert.equal(independentWindow.actual.scope, 'session');
  assert.equal(independentWindow.actual['application.projectName'], project);
  assert.equal(independentWindow.actual['project.getRootTrackGroup.channelId'], projectRootId);
  assert.equal(independentWindow.actual['popupBrowser.title'], 'Synthetic Browser');
  assert.equal(independentWindow.actual['popupBrowser.selectedContentTypeIndex'], 0);
  assert.equal(independentWindow.actual['popupBrowser.selectedContentTypeName'], 'Devices');
  assert.equal(independentWindow.actual.column, column);
  assert.equal(independentWindow.actual.offset, 8);
  assert.equal(independentWindow.actual.items.length, 16);
  assert.equal(independentWindow.actual.items[0].index, 8);
  assert.equal(independentWindow.actual.items[0].bankIndex, 0);
  assert.equal(independentWindow.actual.items[0].name, names[8]);
  assert.equal(independentWindow.actual.items[15].index, 23);
  assert.equal(independentWindow.actual.items[15].name, names[23]);
  assert.equal(independentWindow.actual.wildcard.selected, false);
  assert.equal(independentWindow.nativeBitwigVerified, false);
  for (const item of independentWindow.actual.items) {
    const previous = before.structuredContent.actual.items.find(candidate => candidate.index === item.index);
    if (previous) assert.equal(item.selected, previous.selected, `selection for overlapping item ${item.index} is unchanged`);
  }
  assert.equal(independentWindow.actual.items.find(item => item.index === selectedIndex).selected, true);

  assert.equal(scrollDispatches, 1, 'exactly one synthetic filter-window scroll was dispatched');
  assert.equal(filterWindowReads, 2, 'the registered filter-window getter ran before and after the scroll');
  assert.deepEqual(commands.map(command => `${command.op}:${command.action}`), [
    'browserControl:filterWindow',
    'browserFilters:scroll',
    'browserControl:filterWindow',
  ]);
  assert.equal(bridge.connected, false);
  assert.equal(bridge.syntheticOnly, true);
});
