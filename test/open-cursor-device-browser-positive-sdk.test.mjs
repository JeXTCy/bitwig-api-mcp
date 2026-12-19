import assert from 'node:assert/strict';
import test from 'node:test';
import { z } from 'zod';
import { createService, definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const project = 'Offline Cursor Browser Open Test';
const extensionInstanceId = '00000000-0000-4000-8000-000000000322';
const buildId = 'c'.repeat(64);
const cursorContext = 'synthetic-pinned-cursor-device-context';

test('registered cursor device browser open dispatches once and a separate session getter reads the popup open', async () => {
  const stateTool = definitions.find(item => item.name === 'bitwig_get_cursor_device_state');
  const openTool = definitions.find(item => item.name === 'bitwig_open_cursor_device_browser');
  const windowTool = definitions.find(item => item.name === 'bitwig_get_browser_result_window');
  assert.ok(stateTool, 'the registered cursor state getter is available');
  assert.ok(openTool, 'the registered cursor browser tool is available');
  assert.ok(windowTool, 'the registered browser session getter is available');

  const stateArgs = z.object(stateTool.schema).strict().parse({});
  const windowArgs = z.object(windowTool.schema).strict().parse({ scope: 'session' });
  const commands = [];
  let popupOpen = false;
  let popupRevision = 15;
  let browseCalls = 0;

  const nativeEvidence = (target, apiCall) => ({
    available: true,
    coverage: 'synthetic_public_api_fixture',
    entered: target ? 1 : 0,
    returned: target ? 1 : 0,
    effectsTruncated: false,
    untrackedMutationPossible: false,
    effects: target ? [{ target, apiCall, returned: true }] : [],
  });
  const sessionSnapshot = () => ({
    'application.projectName': project,
    'project.getRootTrackGroup.channelId': 'synthetic-cursor-browser-root',
    'project.getRootTrackGroup.exists': true,
    'popupBrowser.exists': popupOpen,
    context: `synthetic-popup-session-${popupOpen ? 'open' : 'closed'}-${popupRevision}`,
    observedRevisions: {
      'application.projectName': 1,
      'project.getRootTrackGroup.channelId': 1,
      'project.getRootTrackGroup.exists': 1,
      'popupBrowser.exists': popupRevision,
    },
    scope: 'session',
    writesUncertainUntilReload: false,
    browserTargetIdentityKnown: false,
  });

  const bridge = {
    connected: false,
    compatible: false,
    syntheticOnly: true,
    state: { projectName: project, extensionInstanceId, buildId },
    async call(command) {
      commands.push(structuredClone(command));

      if (command.op === 'cursorDeviceControls' && command.action === 'state') {
        assert.deepEqual(command, { op: 'cursorDeviceControls', action: 'state', ...stateArgs });
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          state: 'OBSERVED_STATE_READ',
          action: 'state',
          actual: {
            context: cursorContext,
            'cursorDevice.exists': true,
            'cursorDevice.name': 'Synthetic Cursor Device',
            'cursorDevice.position': 0,
            'cursorDevice.isPinned': true,
            'deviceProbe.exists': true,
            'deviceProbe.isPinned': true,
            'cursorDevice.equals.deviceProbe': true,
            'popupBrowser.exists': popupOpen,
          },
          getterPasses: 2,
          devicePersistentIdKnown: false,
          nativeBitwigVerified: false,
          nativeCallEvidence: nativeEvidence(),
        };
      }

      if (command.op === 'cursorDeviceControls' && command.action === 'browse') {
        const args = z.object(openTool.schema).strict().parse({
          context: cursorContext,
          confirm: true,
          dryRun: false,
          placement: 'before',
          acknowledgeBrowserTarget: true,
          allowUnverifiedAudibleImpact: true,
        });
        assert.deepEqual(command, { op: 'cursorDeviceControls', action: 'browse', ...args });
        assert.equal(command.context, cursorContext, 'open uses the fresh synthetic cursor-state context');
        assert.equal(command.placement, 'before');
        assert.equal(command.dryRun, false);
        assert.equal(command.prepareDeviceCommit, undefined, 'this test does not prepare a device commit');
        assert.equal(popupOpen, false, 'the synthetic popup starts closed');
        assert.equal(browseCalls, 0, 'the synthetic insertion-point browse can run only once');

        browseCalls += 1;
        const before = sessionSnapshot();
        popupOpen = true;
        popupRevision += 1;
        const firstLaterRead = sessionSnapshot();
        const secondLaterRead = sessionSnapshot();
        const verified = firstLaterRead['popupBrowser.exists'] === true
          && secondLaterRead['popupBrowser.exists'] === true
          && firstLaterRead.observedRevisions['popupBrowser.exists'] === before.observedRevisions['popupBrowser.exists'] + 1
          && secondLaterRead.observedRevisions['popupBrowser.exists'] === firstLaterRead.observedRevisions['popupBrowser.exists'];

        return {
          success: verified,
          verified,
          executed: true,
          executionUnknown: false,
          guardExecutionUnknown: false,
          state: verified ? 'TARGET_STATE_VERIFIED' : 'READBACK_MISMATCH',
          action: 'browse',
          target: 'cursorDevice.beforeDeviceInsertionPoint',
          before,
          actual: secondLaterRead,
          actualSnapshotPhase: 'later_readback',
          getterPasses: verified ? 2 : 0,
          audioVerified: false,
          undoVerified: false,
          devicePersistentIdKnown: false,
          pluginWindowVisuallyVerified: false,
          insertionVerified: false,
          browserTargetReusableByBrowserLoad: false,
          noAutomaticRetry: true,
          automaticRollback: false,
          executionScope: 'requested_cursor_device_mutation_only',
          verificationScope: 'synthetic_popup_open_only_two_later_exists_getters',
          nativeCallEvidence: nativeEvidence('cursorDevice.beforeDeviceInsertionPoint', 'InsertionPoint.browse()'),
          nativeBitwigVerified: false,
        };
      }

      if (command.op === 'browserResults' && command.action === 'window') {
        assert.deepEqual(command, { op: 'browserResults', action: 'window', ...windowArgs });
        const snapshot = sessionSnapshot();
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
          getterPasses: 2,
          browserTargetIdentityKnown: false,
          insertionVerified: false,
          audioVerified: false,
          undoVerified: false,
          noAutomaticRetry: true,
          executionScope: 'synthetic_public_browser_session_getter',
          verificationScope: 'synthetic_popup_exists_getter',
          nativeCallEvidence: nativeEvidence(),
          nativeBitwigVerified: false,
        };
      }

      throw new Error(`unexpected synthetic browser operation: ${JSON.stringify(command)}`);
    },
  };

  const service = createService(bridge);
  const session = await connectOfflineMcpClient(service);
  let cursorState;
  let opened;
  let browserWindow;
  try {
    cursorState = await session.client.callTool({ name: stateTool.name, arguments: stateArgs });
    assert.equal(cursorState.isError, false, JSON.stringify(cursorState.structuredContent));
    assert.equal(cursorState.structuredContent.actual['cursorDevice.equals.deviceProbe'], true);
    assert.equal(cursorState.structuredContent.actual.context, cursorContext);

    const openArgs = z.object(openTool.schema).strict().parse({
      context: cursorState.structuredContent.actual.context,
      confirm: true,
      dryRun: false,
      placement: 'before',
      acknowledgeBrowserTarget: true,
      allowUnverifiedAudibleImpact: true,
    });
    opened = await session.client.callTool({ name: openTool.name, arguments: openArgs });
    assert.equal(opened.isError, false, JSON.stringify(opened.structuredContent));

    browserWindow = await session.client.callTool({ name: windowTool.name, arguments: windowArgs });
    assert.equal(browserWindow.isError, false, JSON.stringify(browserWindow.structuredContent));
  } finally {
    await session.close();
  }

  const receipt = opened.structuredContent;
  assert.equal(receipt.success, true);
  assert.equal(receipt.verified, true);
  assert.equal(receipt.executed, true);
  assert.equal(receipt.executionUnknown, false);
  assert.equal(receipt.state, 'TARGET_STATE_VERIFIED');
  assert.equal(receipt.action, 'browse');
  assert.equal(receipt.getterPasses, 2);
  assert.equal(receipt.actual['popupBrowser.exists'], true);
  assert.equal(receipt.insertionVerified, false);
  assert.equal(receipt.browserTargetReusableByBrowserLoad, false);
  assert.equal(receipt.audioVerified, false);
  assert.equal(receipt.undoVerified, false);
  assert.equal(receipt.nativeBitwigVerified, false);

  assert.equal(browserWindow.structuredContent.action, 'window');
  assert.equal(browserWindow.structuredContent.actual.scope, 'session');
  assert.equal(browserWindow.structuredContent.actual['popupBrowser.exists'], true,
    'the separately registered public getter reads the synthetic popup as open');
  assert.equal(browserWindow.structuredContent.nativeBitwigVerified, false);
  assert.equal(browseCalls, 1, 'one synthetic browse call was dispatched');
  assert.equal(commands.filter(command => command.action === 'browse').length, 1);
  assert.deepEqual(commands.map(command => `${command.op}:${command.action}`), [
    'cursorDeviceControls:state',
    'cursorDeviceControls:browse',
    'browserResults:window',
  ]);
  assert.equal(bridge.syntheticOnly, true);
  assert.equal(service.nativeSafety.status.quarantined, false);
});
