import test from 'node:test';
import assert from 'node:assert/strict';
import { createService, definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const byName = new Map(definitions.map(definition => [definition.name, definition]));
const initialContext = 'synthetic-transport-automation-context-before';
const resultingContext = 'synthetic-transport-automation-context-after';
const buildId = 'c'.repeat(64);
const extensionInstanceId = '30000000-0000-4000-8000-000000000001';

test('registered transport automation setter updates one synthetic public flag and a separate state read confirms it', async () => {
  assert.ok(byName.has('bitwig_transport_automation'));

  let arrangerWrite = false;
  const commands = [];
  const bridge = {
    connected: false,
    compatible: false,
    state: { buildId, extensionInstanceId },
    async call(command) {
      commands.push(structuredClone(command));
      assert.equal(command.op, 'transportAutomation');

      if (command.action === 'state') {
        const context = arrangerWrite ? resultingContext : initialContext;
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          state: 'SYNTHETIC_TRANSPORT_AUTOMATION_STATE',
          action: 'state',
          actual: {
            isArrangerAutomationWriteEnabled: arrangerWrite,
            isClipLauncherAutomationWriteEnabled: false,
            automationWriteMode: 'latch',
            isAutomationOverrideActive: false,
            isPlaying: false,
            isArrangerRecordEnabled: false,
            context,
          },
          context,
          automationContentVerified: false,
          nativeBitwigVerified: false,
        };
      }

      assert.equal(command.action, 'arrangerWrite');
      assert.equal(command.value, true);
      assert.equal(command.expectedCurrent, false);
      assert.equal(command.context, initialContext);
      assert.equal(command.confirm, true);
      assert.equal(command.allowWhilePlaying, false);
      assert.equal(command.dryRun, false);
      assert.equal(arrangerWrite, false, 'the synthetic flag starts disabled before the one setter');
      arrangerWrite = true;
      return {
        success: true,
        verified: true,
        executed: true,
        executionUnknown: false,
        state: 'SYNTHETIC_TARGET_STATE_VERIFIED',
        action: 'arrangerWrite',
        previous: false,
        requested: true,
        actual: {
          isArrangerAutomationWriteEnabled: true,
          isClipLauncherAutomationWriteEnabled: false,
          automationWriteMode: 'latch',
          isAutomationOverrideActive: false,
          isPlaying: false,
          isArrangerRecordEnabled: false,
          context: resultingContext,
        },
        context: initialContext,
        automationContentVerified: false,
        nativeBitwigVerified: false,
      };
    },
  };

  const service = createService(bridge);
  const session = await connectOfflineMcpClient(service);
  try {
    const before = await session.client.callTool({
      name: 'bitwig_transport_automation',
      arguments: { request: { action: 'state' } },
    });
    assert.equal(before.isError, false);
    assert.equal(before.structuredContent.actual.isArrangerAutomationWriteEnabled, false);
    assert.equal(before.structuredContent.automationContentVerified, false);

    const write = await session.client.callTool({
      name: 'bitwig_transport_automation',
      arguments: {
        request: {
          action: 'arrangerWrite',
          value: true,
          expectedCurrent: false,
          context: before.structuredContent.context,
          confirm: true,
          allowWhilePlaying: false,
          dryRun: false,
        },
      },
    });
    assert.equal(write.isError, false);
    assert.equal(write.structuredContent.success, true);
    assert.equal(write.structuredContent.verified, true);
    assert.equal(write.structuredContent.executed, true);
    assert.equal(write.structuredContent.actual.isArrangerAutomationWriteEnabled, true);
    assert.equal(write.structuredContent.actual.isClipLauncherAutomationWriteEnabled, false);
    assert.equal(write.structuredContent.automationContentVerified, false);
    assert.equal(write.structuredContent.nativeBitwigVerified, false);

    const readback = await session.client.callTool({
      name: 'bitwig_transport_automation',
      arguments: { request: { action: 'state' } },
    });
    assert.equal(readback.isError, false);
    assert.equal(readback.structuredContent.verified, true);
    assert.equal(readback.structuredContent.actual.isArrangerAutomationWriteEnabled, true);
    assert.equal(readback.structuredContent.actual.isClipLauncherAutomationWriteEnabled, false);
    assert.equal(readback.structuredContent.actual.automationWriteMode, 'latch');

    assert.deepEqual(commands.map(command => command.action), ['state', 'arrangerWrite', 'state']);
    assert.equal(commands.filter(command => command.action === 'arrangerWrite').length, 1);
    assert.equal(bridge.connected, false, 'synthetic bridge is disconnected from Bitwig');
    assert.equal(service.nativeSafety.status.quarantined, false, 'complete known synthetic receipts do not quarantine');
  } finally {
    await session.close();
  }
});
