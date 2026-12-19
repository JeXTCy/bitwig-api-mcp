import test from 'node:test';
import assert from 'node:assert/strict';
import { createService, definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const byName = new Map(definitions.map(definition => [definition.name, definition]));
const path = 'tracks.0.devices.0.parameters.filter';
const context = 'synthetic-parameter-automation-context';
const projectRootId = 'synthetic-project-root';

test('registered parameter automation delete clears one synthetic flag and a separate SDK getter reads it back', async () => {
  assert.ok(byName.has('bitwig_delete_parameter_automation'));
  assert.ok(byName.has('bitwig_get_parameter_automation'));

  let hasAutomation = true;
  let automationRevision = 22;
  const commands = [];
  const bridge = {
    connected: false,
    compatible: false,
    state: null,
    async call(command) {
      commands.push(structuredClone(command));
      assert.equal(command.path, path);

      if (command.op === 'parameterAutomation' && command.action === 'state') {
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          state: 'SYNTHETIC_PARAMETER_AUTOMATION_STATE',
          nativeBitwigVerified: false,
          data: {
            parameterPath: path,
            parameterName: 'Filter',
            hasAutomation,
            automationRevision,
            projectRootId,
            context,
            ownerBindingKnown: true,
            pageBindingReady: true,
            activeTransportOrAutomationWrite: false,
            clearSupportedInBinding: true,
            parameterIdentityVerified: false,
            automationPointsVerified: false,
            verificationScope: 'public_parameter_hasAutomation_and_observed_owner_page_binding',
          },
        };
      }

      assert.equal(command.op, 'parameterAutomation');
      assert.equal(command.action, 'clear');
      assert.equal(command.expectedName, 'Filter');
      assert.equal(command.expectedCurrent, true);
      assert.equal(command.confirm, true);
      assert.equal(command.dryRun, false);
      assert.equal(command.context, context);
      assert.equal(hasAutomation, true, 'the synthetic state must be active before the one clear');

      hasAutomation = false;
      automationRevision += 1;
      return {
        success: true,
        verified: true,
        executed: true,
        executionUnknown: false,
        state: 'SYNTHETIC_PARAMETER_AUTOMATION_CLEARED',
        path,
        previous: true,
        actual: false,
        context,
        automationRevision,
        nativeBitwigVerified: false,
      };
    },
  };
  const service = createService(bridge);
  const session = await connectOfflineMcpClient(service);
  try {
    const clearResponse = await session.client.callTool({
      name: 'bitwig_delete_parameter_automation',
      arguments: {
        path,
        expectedName: 'Filter',
        expectedCurrent: true,
        confirm: true,
        dryRun: false,
      },
    });

    assert.equal(clearResponse.isError, false);
    assert.equal(clearResponse.structuredContent.success, true);
    assert.equal(clearResponse.structuredContent.verified, true);
    assert.equal(clearResponse.structuredContent.executed, true);
    assert.equal(clearResponse.structuredContent.actual, false);
    assert.equal(clearResponse.structuredContent.nativeBitwigVerified, false);

    const readbackResponse = await session.client.callTool({
      name: 'bitwig_get_parameter_automation',
      arguments: { path },
    });
    assert.equal(readbackResponse.isError, false);
    assert.equal(readbackResponse.structuredContent.success, true);
    assert.equal(readbackResponse.structuredContent.verified, true);
    assert.equal(readbackResponse.structuredContent.data.hasAutomation, false);
    assert.equal(readbackResponse.structuredContent.data.automationRevision, 23);
    assert.equal(readbackResponse.structuredContent.data.automationPointsVerified, false);
    assert.equal(readbackResponse.structuredContent.nativeBitwigVerified, false);

    assert.deepEqual(commands.map(command => command.action), ['state', 'clear', 'state']);
    assert.equal(commands.filter(command => command.action === 'clear').length, 1);
    assert.equal(bridge.connected, false, 'synthetic bridge is disconnected from Bitwig');
    assert.equal(service.nativeSafety.status.quarantined, false, 'the synthetic receipts are complete and known');
  } finally {
    await session.close();
  }
});
