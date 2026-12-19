import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { createService, definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const byName = new Map(definitions.map(definition => [definition.name, definition]));
const context = 'offline-tap-tempo-fresh-context';
const project = 'Offline Tap Tempo Test';
const extensionInstanceId = '00000000-0000-4000-8000-000000000306';
const buildId = 'd'.repeat(64);

const transportState = {
  projectName: project,
  projectRootId: 'offline-tap-tempo-root',
  extensionInstanceId,
  buildId,
  transport: {
    isPlaying: false,
    isArrangerRecordEnabled: false,
    isArrangerAutomationWriteEnabled: false,
    isClipLauncherAutomationWriteEnabled: false,
    tempo: 120,
  },
  context,
};

test('registered bitwig_tap_tempo sends one synthetic API pulse and fail-closes after its unverified outcome', async () => {
  const tapTool = byName.get('bitwig_tap_tempo');
  assert.ok(tapTool, 'the Full192 registry contains bitwig_tap_tempo');

  const stateArgs = z.object(tapTool.schema).strict().parse({ request: { action: 'state' } });
  const tapArgs = z.object(tapTool.schema).strict().parse({
    request: {
      action: 'tap',
      context,
      confirm: true,
      acknowledgeUnverifiedTempo: true,
      dryRun: false,
    },
  });
  const calls = [];
  const bridge = {
    connected: true,
    compatible: true,
    syntheticOnly: true,
    state: { projectName: project, extensionInstanceId, buildId },
    async call(command) {
      calls.push(structuredClone(command));
      assert.equal(command.op, 'transportNavigation');
      if (command.action === 'state') {
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          action: 'state',
          state: 'OBSERVED_STATE_READ',
          actual: structuredClone(transportState),
          before: structuredClone(transportState),
          tempoEffectVerified: false,
          nativeBitwigVerified: false,
        };
      }

      assert.deepEqual(command, { op: 'transportNavigation', ...tapArgs.request });
      return {
        success: false,
        verified: false,
        executed: true,
        executionUnknown: false,
        guardExecutionUnknown: false,
        action: 'tap',
        target: 'transport.tempo',
        previous: 120,
        requested: 'ONE_TAP_PULSE',
        actual: structuredClone(transportState),
        before: structuredClone(transportState),
        state: 'COMMAND_EXECUTED',
        noAutomaticRetry: true,
        tempoEffectVerified: false,
        verificationScope: 'single_public_tap_call_return_only',
        error: {
          code: 'VERIFICATION_UNAVAILABLE',
          message: 'Synthetic fixture: the tempo effect is intentionally not inferred.',
        },
        nativeBitwigVerified: false,
      };
    },
  };
  const service = createService(bridge);
  const session = await connectOfflineMcpClient(service);

  try {
    const before = await session.client.callTool({ name: tapTool.name, arguments: stateArgs });
    assert.notEqual(before.isError, true, JSON.stringify(before));
    assert.equal(before.structuredContent.verified, true);
    assert.equal(before.structuredContent.actual.transport.tempo, 120);

    const pulse = await session.client.callTool({ name: tapTool.name, arguments: tapArgs });
    assert.equal(pulse.isError, true, 'the SDK represents the deliberately unverified result as an MCP error');
    assert.equal(pulse.structuredContent.success, false);
    assert.equal(pulse.structuredContent.verified, false);
    assert.equal(pulse.structuredContent.executed, true);
    assert.equal(pulse.structuredContent.executionUnknown, false);
    assert.equal(pulse.structuredContent.state, 'COMMAND_EXECUTED');
    assert.equal(pulse.structuredContent.tempoEffectVerified, false);
    assert.equal(pulse.structuredContent.noAutomaticRetry, true);

    assert.equal(service.nativeSafety.status.quarantined, true, 'an executed but unverified mutation fail-closes the bridge scope');
    const after = await session.client.callTool({ name: tapTool.name, arguments: stateArgs });
    assert.equal(after.isError, true, 'the quarantined scope blocks the follow-up read');
    assert.match(after.content?.map(block => block.text || '').join('\n') || '', /NATIVE_SCOPE_QUARANTINED/);
    assert.deepEqual(calls.map(command => command.action), ['state', 'tap']);
    assert.equal(calls.filter(command => command.action === 'tap').length, 1);
    assert.equal(bridge.syntheticOnly, true, 'the in-memory bridge is marked synthetic');
    assert.equal(service.nativeSafety.status.quarantined, true);
  } finally {
    await session.close();
  }
});
