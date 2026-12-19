import assert from 'node:assert/strict';
import test from 'node:test';
import { z } from 'zod';
import { createService, definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const project = 'Offline Browser Cancel Test';
const projectRootId = 'offline-browser-cancel-root';
const extensionInstanceId = '00000000-0000-4000-8000-000000000321';
const buildId = 'b'.repeat(64);

function publicCallEvidence(effects = []) {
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

test('registered browser cancel closes one synthetic popup and a separate public getter confirms it', async () => {
  const windowTool = definitions.find(item => item.name === 'bitwig_get_browser_result_window');
  const cancelTool = definitions.find(item => item.name === 'bitwig_cancel_browser');
  assert.ok(windowTool, 'the registered browser session getter is available');
  assert.ok(cancelTool, 'the registered browser cancel tool is available');

  const windowArgs = z.object(windowTool.schema).strict().parse({ scope: 'session' });
  const commands = [];
  const existsGetterReads = [];
  let browserOpen = true;
  let existsRevision = 9;
  let cancelDispatches = 0;

  const readPopupExists = async phase => {
    const sample = { value: browserOpen, observedRevision: existsRevision, phase };
    existsGetterReads.push(structuredClone(sample));
    return sample;
  };
  const sessionState = sample => ({
    'application.projectName': project,
    'project.getRootTrackGroup.channelId': projectRootId,
    'project.getRootTrackGroup.exists': true,
    'popupBrowser.exists': sample.value,
    context: `synthetic-browser-session-${sample.value ? 'open' : 'closed'}-${sample.observedRevision}`,
    observedRevisions: {
      'application.projectName': 1,
      'project.getRootTrackGroup.channelId': 1,
      'project.getRootTrackGroup.exists': 1,
      'popupBrowser.exists': sample.observedRevision,
    },
    scope: 'session',
    writesUncertainUntilReload: false,
    browserTargetIdentityKnown: false,
  });

  const bridge = {
    connected: true,
    compatible: true,
    syntheticOnly: true,
    state: { projectName: project, extensionInstanceId, buildId },
    async call(command) {
      commands.push(structuredClone(command));

      if (command.op === 'browserResults' && command.action === 'window') {
        assert.deepEqual(command, { op: 'browserResults', action: 'window', ...windowArgs });
        const sample = await readPopupExists('public_session_getter');
        const snapshot = sessionState(sample);
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          state: 'OBSERVED_STATE_READ',
          action: 'window',
          before: structuredClone(snapshot),
          actual: structuredClone(snapshot),
          actualSnapshotPhase: 'same_thread_session_getter',
          noOp: false,
          getterPasses: 2,
          browserTargetIdentityKnown: false,
          insertionVerified: false,
          audioVerified: false,
          undoVerified: false,
          noAutomaticRetry: true,
          automaticRollback: false,
          writesUncertainUntilReload: false,
          executionScope: 'requested_browser_session_getters_only',
          verificationScope: 'synthetic_public_popup_exists_getter',
          nativeCallEvidence: publicCallEvidence(),
          guardCallEvidence: publicCallEvidence([{
            target: 'popupBrowser.exists',
            apiCall: 'ObjectProxy.exists()',
            returned: true,
          }]),
          nativeBitwigVerified: false,
        };
      }

      assert.equal(command.op, 'browserResults');
      assert.equal(command.action, 'cancel');
      assert.equal(cancelDispatches, 0, 'only one synthetic cancel dispatch is allowed');
      const beforeSample = await readPopupExists('cancel_preflight');
      const before = sessionState(beforeSample);
      const cancelArgs = z.object(cancelTool.schema).strict().parse({
        context: before.context,
        confirm: true,
        dryRun: false,
        acknowledgeBrowserCancellation: true,
      });
      assert.deepEqual(command, { op: 'browserResults', action: 'cancel', ...cancelArgs });
      assert.equal(command.context, before.context, 'cancel uses the fresh open-session context from the public getter');
      assert.equal(command.confirm, true);
      assert.equal(command.dryRun, false);
      assert.equal(command.acknowledgeBrowserCancellation, true);
      assert.equal(beforeSample.value, true, 'the fixture starts with the popup open');

      cancelDispatches += 1;
      browserOpen = false;
      existsRevision += 1;
      const firstLaterSample = await readPopupExists('later_tick_1');
      const secondLaterSample = await readPopupExists('later_tick_2');
      const verified = firstLaterSample.value === false
        && secondLaterSample.value === false
        && firstLaterSample.observedRevision === beforeSample.observedRevision + 1
        && secondLaterSample.observedRevision === firstLaterSample.observedRevision;
      const actual = sessionState(secondLaterSample);
      const cancelEffect = {
        target: 'popupBrowser',
        apiCall: 'PopupBrowser.cancel()',
        returned: true,
      };

      return {
        success: verified,
        verified,
        executed: true,
        executionUnknown: false,
        guardExecutionUnknown: false,
        state: verified ? 'TARGET_STATE_VERIFIED' : 'READBACK_MISMATCH',
        action: 'cancel',
        before,
        actual,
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
        executionScope: 'requested_browser_selection_or_cancellation_only',
        verificationScope: 'synthetic_browser_closed_only_two_later_getter_samples',
        guardCallEvidence: publicCallEvidence([
          { target: 'popupBrowser.exists', apiCall: 'ObjectProxy.exists()', returned: true },
          { target: 'popupBrowser.exists', apiCall: 'ObjectProxy.exists()', returned: true },
        ]),
        nativeCallEvidence: publicCallEvidence([cancelEffect]),
        nativeBitwigVerified: false,
      };
    },
  };

  const service = createService(bridge);
  const session = await connectOfflineMcpClient(service);
  let before;
  let cancelled;
  let after;
  try {
    before = await session.client.callTool({ name: windowTool.name, arguments: windowArgs });
    assert.equal(before.isError, false, JSON.stringify(before.structuredContent));
    assert.equal(before.structuredContent.actual['popupBrowser.exists'], true);

    const cancelArgs = z.object(cancelTool.schema).strict().parse({
      context: before.structuredContent.actual.context,
      confirm: true,
      dryRun: false,
      acknowledgeBrowserCancellation: true,
    });
    cancelled = await session.client.callTool({ name: cancelTool.name, arguments: cancelArgs });
    assert.equal(cancelled.isError, false, JSON.stringify(cancelled.structuredContent));

    after = await session.client.callTool({ name: windowTool.name, arguments: windowArgs });
    assert.equal(after.isError, false, JSON.stringify(after.structuredContent));
  } finally {
    await session.close();
  }

  const receipt = cancelled.structuredContent;
  assert.equal(receipt.success, true);
  assert.equal(receipt.verified, true);
  assert.equal(receipt.executed, true);
  assert.equal(receipt.executionUnknown, false);
  assert.equal(receipt.state, 'TARGET_STATE_VERIFIED');
  assert.equal(receipt.action, 'cancel');
  assert.equal(receipt.before['popupBrowser.exists'], true);
  assert.equal(receipt.actual['popupBrowser.exists'], false);
  assert.equal(receipt.getterPasses, 2);
  assert.equal(receipt.noAutomaticRetry, true);
  assert.equal(receipt.browserTargetIdentityKnown, false);
  assert.equal(receipt.insertionVerified, false);
  assert.equal(receipt.audioVerified, false);
  assert.equal(receipt.undoVerified, false);
  assert.equal(receipt.nativeBitwigVerified, false);
  assert.equal(receipt.verificationScope, 'synthetic_browser_closed_only_two_later_getter_samples');
  assert.deepEqual(receipt.nativeCallEvidence.effects, [{
    target: 'popupBrowser',
    apiCall: 'PopupBrowser.cancel()',
    returned: true,
  }]);

  const independentWindow = after.structuredContent;
  assert.equal(independentWindow.action, 'window');
  assert.equal(independentWindow.actual.scope, 'session');
  assert.equal(independentWindow.actual['popupBrowser.exists'], false,
    'a separate registered public session getter reads the synthetic closed state');
  assert.equal(independentWindow.nativeBitwigVerified, false);
  assert.equal(cancelDispatches, 1, 'the popup cancel was dispatched exactly once');
  assert.equal(commands.filter(command => command.action === 'cancel').length, 1);
  assert.equal(commands.filter(command => command.action === 'window').length, 2,
    'the public getter reads the session before and after cancel');
  assert.equal(existsGetterReads.filter(sample => sample.phase === 'later_tick_1' || sample.phase === 'later_tick_2').length, 2);
  assert.ok(existsGetterReads.filter(sample => sample.phase.startsWith('later_tick_')).every(sample => sample.value === false));
  assert.equal(bridge.syntheticOnly, true);
  assert.equal(service.nativeSafety.status.quarantined, false);
});
