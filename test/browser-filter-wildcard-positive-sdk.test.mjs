import assert from 'node:assert/strict';
import test from 'node:test';
import { z } from 'zod';
import { createService, definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const project = 'Offline Browser Filter Wildcard Test';
const projectRootId = 'synthetic-browser-filter-root';
const extensionInstanceId = '00000000-0000-4000-8000-000000000324';
const buildId = 'e'.repeat(64);
const column = 'category';
const wildcardName = 'Any Category';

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

test('registered browser wildcard selection is read back by a separate filter-window getter', async () => {
  const controlTool = definitions.find(item => item.name === 'bitwig_browser_control');
  const selectTool = definitions.find(item => item.name === 'bitwig_select_browser_filter_wildcard');
  assert.ok(controlTool, 'the registered browser filter-window getter is available');
  assert.ok(selectTool, 'the registered browser wildcard selector is available');

  const filterWindowArgs = z.object(controlTool.schema).strict().parse({
    request: { action: 'filterWindow', column, includeWildcard: true },
  });
  const categoryItems = Array.from({ length: 16 }, (_, index) => ({
    index,
    bankIndex: index,
    name: `Synthetic Category ${index + 1}`,
    selected: false,
    hitCount: 1,
    persistentIdKnown: false,
  }));
  const commands = [];
  let wildcardSelected = false;
  let wildcardRevision = 12;
  let queryEpoch = 6;
  let wildcardDispatches = 0;
  let filterWindowReads = 0;

  const snapshot = () => {
    const context = `synthetic-category-filter-${queryEpoch}-${wildcardRevision}`;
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
      'browserFilters.category.scrollPosition': 2,
      'browserFilters.category.canScrollBackwards': 2,
      'browserFilters.category.canScrollForwards': 2,
      'popupBrowser.categoryColumn.getWildcardItem.exists': 2,
      'popupBrowser.categoryColumn.getWildcardItem.name': 2,
      'popupBrowser.categoryColumn.getWildcardItem.isSelected': wildcardRevision,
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
      'popupBrowser.categoryColumn.entryCount': categoryItems.length,
      'browserFilters.category.exists': true,
      'browserFilters.category.itemCount': categoryItems.length,
      'browserFilters.category.scrollPosition': 0,
      'browserFilters.category.canScrollBackwards': false,
      'browserFilters.category.canScrollForwards': false,
      'popupBrowser.categoryColumn.getWildcardItem.exists': true,
      'popupBrowser.categoryColumn.getWildcardItem.name': wildcardName,
      'popupBrowser.categoryColumn.getWildcardItem.isSelected': wildcardSelected,
      'popupBrowser.categoryColumn.getWildcardItem.hitCount': categoryItems.length,
    };
    categoryItems.forEach((item, index) => {
      values[`browserFilters.category.${index}.exists`] = true;
      values[`browserFilters.category.${index}.name`] = item.name;
      values[`browserFilters.category.${index}.isSelected`] = item.selected;
      values[`browserFilters.category.${index}.hitCount`] = item.hitCount;
      observedRevisions[`browserFilters.category.${index}.exists`] = 2;
      observedRevisions[`browserFilters.category.${index}.name`] = 2;
      observedRevisions[`browserFilters.category.${index}.isSelected`] = 2;
      observedRevisions[`browserFilters.category.${index}.hitCount`] = 2;
    });

    return {
      ...values,
      context,
      observedRevisions,
      scope: 'session',
      writesUncertainUntilReload: false,
      browserTargetIdentityKnown: false,
      column,
      columnName: 'Category',
      entryCount: categoryItems.length,
      bankItemCount: categoryItems.length,
      offset: 0,
      capacity: 16,
      items: structuredClone(categoryItems),
      windowItemsSampled: true,
      wildcard: {
        source: 'BrowserFilterColumn.getWildcardItem()',
        name: wildcardName,
        selected: wildcardSelected,
        hitCount: categoryItems.length,
        separateFromBankItems: true,
      },
      complete: true,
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
        const actual = snapshot();
        const getterEvidence = callEvidence([
          {
            target: 'popupBrowser.categoryColumn.getWildcardItem.name',
            apiCall: 'BrowserItem.name()',
            returned: wildcardName,
          },
          {
            target: 'popupBrowser.categoryColumn.getWildcardItem.isSelected',
            apiCall: 'BrowserItem.isSelected()',
            returned: wildcardSelected,
          },
          {
            target: 'browserFilters.category.scrollPosition',
            apiCall: 'Scrollable.scrollPosition()',
            returned: 0,
          },
        ]);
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
          verificationScope: 'synthetic_popup_session_and_explicit_wildcard_window_samples',
          guardCallEvidence: getterEvidence,
          nativeCallEvidence: callEvidence(),
          nativeBitwigVerified: false,
        };
      }

      assert.deepEqual(command, {
        op: 'browserFilters',
        action: 'wildcard',
        column,
        context: snapshot().context,
        confirm: true,
        dryRun: false,
        expectedName: wildcardName,
        expectedCurrent: false,
        allowUnverifiedAudition: true,
      });
      assert.equal(wildcardSelected, false, 'the synthetic wildcard starts unselected');
      assert.equal(wildcardDispatches, 0, 'only one synthetic wildcard setter is allowed');
      const before = snapshot();
      assert.equal(command.context, before.context, 'selection uses the fresh filter-window context');

      wildcardDispatches += 1;
      wildcardSelected = true;
      wildcardRevision += 1;
      queryEpoch += 1;
      const firstLaterRead = snapshot();
      const secondLaterRead = snapshot();
      const verified = firstLaterRead.wildcard.selected === true
        && secondLaterRead.wildcard.selected === true
        && firstLaterRead.wildcard.name === wildcardName
        && secondLaterRead.wildcard.name === wildcardName
        && firstLaterRead.column === column
        && secondLaterRead.column === column
        && firstLaterRead.offset === before.offset
        && secondLaterRead.offset === before.offset
        && firstLaterRead.observedRevisions['popupBrowser.categoryColumn.getWildcardItem.isSelected']
          > before.observedRevisions['popupBrowser.categoryColumn.getWildcardItem.isSelected']
        && secondLaterRead.context === firstLaterRead.context;
      const effect = {
        target: 'popupBrowser.categoryColumn.getWildcardItem.isSelected',
        apiCall: 'SettableBooleanValue.set(boolean)',
        returned: true,
      };

      return {
        success: verified,
        verified,
        executed: true,
        executionUnknown: false,
        guardExecutionUnknown: false,
        state: verified ? 'TARGET_STATE_VERIFIED' : 'READBACK_MISMATCH',
        action: 'wildcard',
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
        executionScope: 'synthetic_wildcard_selection_only',
        verificationScope: 'synthetic_wildcard_selected_in_two_later_samples',
        guardCallEvidence: callEvidence([
          {
            target: 'popupBrowser.categoryColumn.getWildcardItem.isSelected',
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
  let selected;
  let readback;
  try {
    before = await session.client.callTool({
      name: controlTool.name,
      arguments: filterWindowArgs,
    });
    assert.equal(before.isError, false, JSON.stringify(before.structuredContent));
    assert.equal(before.structuredContent.success, true);
    assert.equal(before.structuredContent.verified, true);
    assert.equal(before.structuredContent.executed, false);
    assert.equal(before.structuredContent.actual.scope, 'session');
    assert.equal(before.structuredContent.actual.column, column);
    assert.equal(before.structuredContent.actual.offset, 0);
    assert.equal(before.structuredContent.actual.wildcard.name, wildcardName);
    assert.equal(before.structuredContent.actual.wildcard.selected, false);
    assert.equal(before.structuredContent.nativeBitwigVerified, false);

    const selectArgs = z.object(selectTool.schema).strict().parse({
      column,
      context: before.structuredContent.actual.context,
      confirm: true,
      dryRun: false,
      expectedName: wildcardName,
      expectedCurrent: false,
      allowUnverifiedAudition: true,
    });
    selected = await session.client.callTool({ name: selectTool.name, arguments: selectArgs });
    assert.equal(selected.isError, false, JSON.stringify(selected.structuredContent));

    readback = await session.client.callTool({
      name: controlTool.name,
      arguments: filterWindowArgs,
    });
    assert.equal(readback.isError, false, JSON.stringify(readback.structuredContent));
  } finally {
    await session.close();
  }

  const receipt = selected.structuredContent;
  assert.equal(receipt.success, true);
  assert.equal(receipt.verified, true);
  assert.equal(receipt.executed, true);
  assert.equal(receipt.executionUnknown, false);
  assert.equal(receipt.state, 'TARGET_STATE_VERIFIED');
  assert.equal(receipt.action, 'wildcard');
  assert.equal(receipt.noOp, false);
  assert.equal(receipt.getterPasses, 2);
  assert.equal(receipt.before.wildcard.selected, false);
  assert.equal(receipt.actual.wildcard.name, wildcardName);
  assert.equal(receipt.actual.wildcard.selected, true);
  assert.equal(receipt.actual.column, column);
  assert.equal(receipt.actual.offset, 0);
  assert.notEqual(receipt.actual.context, before.structuredContent.actual.context);
  assert.equal(receipt.actual.observedRevisions['popupBrowser.categoryColumn.getWildcardItem.isSelected'],
    before.structuredContent.actual.observedRevisions['popupBrowser.categoryColumn.getWildcardItem.isSelected'] + 1);
  assert.equal(receipt.audioVerified, false);
  assert.equal(receipt.insertionVerified, false);
  assert.equal(receipt.undoVerified, false);
  assert.equal(receipt.nativeBitwigVerified, false);
  assert.equal(receipt.nativeCallEvidence.entered, 1);
  assert.equal(receipt.nativeCallEvidence.returned, 1);
  assert.equal(receipt.nativeCallEvidence.effects[0].target,
    'popupBrowser.categoryColumn.getWildcardItem.isSelected');
  assert.equal(receipt.nativeCallEvidence.effects[0].apiCall, 'SettableBooleanValue.set(boolean)');

  const independentFilterWindow = readback.structuredContent;
  assert.equal(independentFilterWindow.success, true);
  assert.equal(independentFilterWindow.verified, true);
  assert.equal(independentFilterWindow.executed, false);
  assert.equal(independentFilterWindow.actual.scope, 'session');
  assert.equal(independentFilterWindow.actual['application.projectName'], project);
  assert.equal(independentFilterWindow.actual['project.getRootTrackGroup.channelId'], projectRootId);
  assert.equal(independentFilterWindow.actual.column, column);
  assert.equal(independentFilterWindow.actual.offset, 0);
  assert.equal(independentFilterWindow.actual.wildcard.name, wildcardName);
  assert.equal(independentFilterWindow.actual.wildcard.selected, true);
  assert.equal(independentFilterWindow.nativeBitwigVerified, false);

  assert.equal(wildcardDispatches, 1, 'exactly one synthetic wildcard selection was dispatched');
  assert.equal(filterWindowReads, 2, 'fresh registered filter-window getter ran before and after the setter');
  assert.deepEqual(commands.map(command => `${command.op}:${command.action}`), [
    'browserControl:filterWindow',
    'browserFilters:wildcard',
    'browserControl:filterWindow',
  ]);
  assert.equal(bridge.connected, false);
  assert.equal(bridge.syntheticOnly, true);
});
