import assert from 'node:assert/strict';
import test from 'node:test';
import { z } from 'zod';
import { createService, definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const project = 'Offline API Invoke Positive Test';
const extensionInstanceId = '00000000-0000-4000-8000-000000000319';
const buildId = 'f'.repeat(64);
const context = 'synthetic-application-panel-layout-context';
const target = 'application.panelLayout';
const apiCall = 'public abstract void com.bitwig.extension.controller.api.Application.setPanelLayout(java.lang.String)';

test('MCP SDK bitwig_api_invoke models one panel layout transition and verifies it with separate getter reads', async () => {
  const definition = definitions.find(item => item.name === 'bitwig_api_invoke');
  assert.ok(definition, 'the registered MCP tool is available');

  const args = z.object(definition.schema).strict().parse({
    path: 'application',
    method: 'setPanelLayout',
    args: ['Mixer'],
    context,
    confirm: true,
    verifyPath: target,
    expected: 'Mixer',
    verifyMode: 'normalized',
    dryRun: false,
    preconditions: [],
  });

  const commands = [];
  const getterReads = [];
  let panelLayout = 'Arrange';
  let panelLayoutRevision = 1;
  let transitions = 0;

  const readPanelLayout = async path => {
    assert.equal(path, target, `unexpected synthetic getter path ${path}`);
    const sample = {
      success: true,
      verified: true,
      executed: false,
      executionUnknown: false,
      value: panelLayout,
      observedRevision: panelLayoutRevision,
      context,
    };
    getterReads.push(structuredClone(sample));
    return sample;
  };

  const bridge = {
    connected: true,
    compatible: true,
    syntheticOnly: true,
    connectionGeneration: 1,
    scopeGeneration: 1,
    state: { projectName: project, extensionInstanceId, buildId },
    async call(command) {
      commands.push(structuredClone(command));

      if (command.op === 'read') {
        return readPanelLayout(command.path);
      }

      assert.equal(command.op, 'invoke', 'only the registered API invocation mutates the fixture');
      assert.equal(transitions, 0, 'the synthetic method may run only once');
      assert.deepEqual(command, { op: 'invoke', ...args }, 'the MCP handler forwards the exact API request');
      assert.equal(command.path, 'application');
      assert.equal(command.method, 'setPanelLayout');
      assert.deepEqual(command.args, ['Mixer']);
      assert.equal(command.verifyPath, target);
      assert.equal(command.expected, 'Mixer');
      assert.equal(command.confirm, true);
      assert.equal(command.dryRun, false);

      const previous = panelLayout;
      assert.equal(previous, 'Arrange', 'the fixture begins with a distinct observed layout');
      transitions += 1;
      panelLayout = command.args[0];
      panelLayoutRevision += 1;

      // The receipt is computed from two separate reads of the mutated fixture state.
      const firstRead = await readPanelLayout(command.verifyPath);
      const secondRead = await readPanelLayout(command.verifyPath);
      const verified = firstRead.value === command.expected
        && secondRead.value === command.expected
        && firstRead.observedRevision > 1
        && secondRead.observedRevision >= firstRead.observedRevision;

      return {
        success: verified,
        verified,
        executed: true,
        executionUnknown: false,
        state: verified ? 'TARGET_STATE_VERIFIED' : 'READBACK_MISMATCH',
        target: command.verifyPath,
        previous,
        actual: secondRead.value,
        requested: command.expected,
        apiCall,
        getterPasses: 2,
        verificationScope: 'synthetic_in_memory_panelLayout_transition_and_two_separate_getter_reads',
        nativeCallEvidence: {
          available: true,
          coverage: 'synthetic_public_api_call_fixture',
          entered: 1,
          returned: 1,
          effectsTruncated: false,
          untrackedMutationPossible: false,
          effects: [{ target: command.path, apiCall, returned: true }],
        },
        nativeBitwigVerified: false,
      };
    },
  };

  const service = createService(bridge);
  const session = await connectOfflineMcpClient(service);
  let response;
  let independentRead;
  try {
    response = await session.client.callTool({ name: definition.name, arguments: args });
    assert.equal(response.isError, false, JSON.stringify(response.structuredContent));
    independentRead = await service.read(target);
  } finally {
    await session.close();
  }

  const receipt = response.structuredContent;
  assert.equal(receipt.success, true);
  assert.equal(receipt.verified, true);
  assert.equal(receipt.executed, true);
  assert.equal(receipt.executionUnknown, false);
  assert.equal(receipt.state, 'TARGET_STATE_VERIFIED');
  assert.equal(receipt.target, target);
  assert.equal(receipt.previous, 'Arrange');
  assert.equal(receipt.actual, 'Mixer');
  assert.equal(receipt.requested, 'Mixer');
  assert.equal(receipt.getterPasses, 2);
  assert.equal(receipt.verificationScope, 'synthetic_in_memory_panelLayout_transition_and_two_separate_getter_reads');
  assert.equal(receipt.nativeBitwigVerified, false);
  assert.deepEqual(receipt.nativeCallEvidence.effects, [{ target: 'application', apiCall, returned: true }]);

  assert.equal(transitions, 1, 'exactly one in-memory API transition occurred');
  assert.equal(commands.filter(command => command.op === 'invoke').length, 1, 'the MCP request dispatched exactly one invoke');
  assert.equal(commands.find(command => command.op === 'invoke').dryRun, false);
  assert.equal(getterReads.length, 3, 'two getter samples build the receipt and a later service read is independent');
  assert.ok(getterReads.slice(0, 2).every(sample => sample.value === 'Mixer'));
  assert.equal(commands.filter(command => command.op === 'read').length, 1, 'the final independent read is a separate bridge getter command');
  assert.equal(getterReads[2].value, 'Mixer');
  assert.equal(independentRead.value, 'Mixer', 'a separate service getter confirms the fixture state after the SDK call');
  assert.equal(independentRead.verified, true);
  assert.equal(bridge.syntheticOnly, true);
  assert.equal(service.nativeSafety.status.quarantined, false);
});
