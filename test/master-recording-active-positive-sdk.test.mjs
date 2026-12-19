import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const scope = {
  project: 'Offline Active-State Test Project',
  projectRootId: 'offline-master-recording-root',
  extensionInstanceId: '00000000-0000-4000-8000-000000000021',
  buildId: 'b'.repeat(64),
};

function masterRecordingStateFixture() {
  let active = false;
  let context = 'synthetic-master-recorder-context-0';
  const calls = [];
  const service = {
    calls,
    async call(command) {
      calls.push(structuredClone(command));
      assert.equal(command.op, 'masterRecording');
      if (command.action === 'state') {
        return {
          success: true,
          verified: true,
          executed: false,
          action: 'state',
          state: 'OBSERVED_STATE_READ',
          actual: { active, context },
          syntheticFixture: 'offline_active_state_only',
        };
      }
      assert.equal(command.action, 'set');
      assert.deepEqual(command.expectedScope, scope);
      assert.equal(command.context, context, 'set uses the freshly read context');
      assert.equal(command.expectedCurrent, active, 'set uses the freshly read active value');
      assert.equal(command.value, true, 'fixture only permits the requested active state');
      assert.equal(command.confirm, true);
      assert.equal(command.acknowledgeProjectMasterRecordingAndUnverifiedFile, true);
      assert.equal(command.dryRun, false);

      const before = active;
      active = command.value;
      context = 'synthetic-master-recorder-context-1';
      return {
        success: true,
        verified: true,
        executed: true,
        action: 'set',
        state: 'TARGET_STATE_VERIFIED',
        before: { active: before },
        actual: { active },
        requested: true,
        verificationScope: 'synthetic_fixture_active_boolean_only',
        syntheticFixture: 'offline_active_state_only',
      };
    },
  };
  return { service };
}

test('registered master recording Active-state write is followed by a separate SDK state read', async () => {
  const getTool = definitions.find(item => item.name === 'bitwig_get_master_recording_state');
  const setTool = definitions.find(item => item.name === 'bitwig_set_master_recording_active');
  assert.ok(getTool, 'registered state reader exists');
  assert.ok(setTool, 'registered Active-state writer exists');

  const { service } = masterRecordingStateFixture();
  const session = await connectOfflineMcpClient(service);
  try {
    const initialRead = await session.client.callTool({ name: getTool.name, arguments: {} });
    assert.equal(initialRead.isError, false);
    const initial = initialRead.structuredContent;
    assert.equal(initial.success, true);
    assert.equal(initial.verified, true);
    assert.equal(initial.actual.active, false);
    assert.equal(initial.syntheticFixture, 'offline_active_state_only');

    const requestedArguments = {
      expectedScope: scope,
      context: initial.actual.context,
      value: true,
      expectedCurrent: initial.actual.active,
      confirm: true,
      acknowledgeProjectMasterRecordingAndUnverifiedFile: true,
      dryRun: false,
    };
    const input = z.object(setTool.schema).strict().parse(requestedArguments);
    const write = await session.client.callTool({ name: setTool.name, arguments: input });
    assert.equal(write.isError, false);
    const result = write.structuredContent;
    assert.equal(result.success, true);
    assert.equal(result.verified, true);
    assert.equal(result.executed, true);
    assert.equal(result.state, 'TARGET_STATE_VERIFIED');
    assert.equal(result.before.active, false);
    assert.equal(result.actual.active, true);
    assert.equal(result.requested, true);
    assert.equal(result.verificationScope, 'synthetic_fixture_active_boolean_only');
    assert.equal(result.syntheticFixture, 'offline_active_state_only');
    assert.equal(Object.hasOwn(result, 'recordingFile'), false, 'fixture makes no recording-file claim');

    const finalRead = await session.client.callTool({ name: getTool.name, arguments: {} });
    assert.equal(finalRead.isError, false);
    const finalState = finalRead.structuredContent;
    assert.equal(finalState.success, true);
    assert.equal(finalState.verified, true);
    assert.equal(finalState.action, 'state');
    assert.equal(finalState.actual.active, true);
    assert.equal(finalState.syntheticFixture, 'offline_active_state_only');
    assert.equal(Object.hasOwn(finalState, 'recordingFile'), false, 'separate readback makes no recording-file claim');

    assert.deepEqual(service.calls.map(command => [command.op, command.action]), [
      ['masterRecording', 'state'],
      ['masterRecording', 'set'],
      ['masterRecording', 'state'],
    ]);
    assert.equal(service.calls.filter(command => command.action === 'set').length, 1);
    assert.equal(service.calls[1].value, true);
  } finally {
    await session.close();
  }
});
