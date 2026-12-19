import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const scope = {
  project: 'Offline Punch Region Test',
  projectRootId: '00000000-0000-4000-8000-000000000060',
  extensionInstanceId: '00000000-0000-4000-8000-000000000061',
  buildId: 'f'.repeat(64),
};
const context = 'synthetic-punch-region-context';
const initial = {
  startBeats: 0,
  durationBeats: 16,
  loopEnabled: false,
  inBeats: 0,
  outBeats: 16,
  punchIn: false,
  punchOut: false,
};
const expectedAfter = {
  startBeats: 8,
  durationBeats: 24,
  loopEnabled: false,
  inBeats: 8,
  outBeats: 32,
  punchIn: true,
  punchOut: true,
};

function regionSnapshot(values) {
  return {
    values: { ...values },
    endBeats: values.startBeats + values.durationBeats,
    positionsMatchLoopSelectorObserved:
      values.inBeats === values.startBeats &&
      values.outBeats === values.startBeats + values.durationBeats,
    nonEmptyRegionObserved: values.durationBeats > 0,
    unit: 'quarter_notes_regardless_of_time_signature',
    context,
    scope: {
      'application.projectName': scope.project,
      'project.getRootTrackGroup.channelId': scope.projectRootId,
    },
    expectedScope: { ...scope },
    independentPunchRegion: false,
  };
}

test('bitwig_configure_punch_recording_region updates synthetic shared bounds and a separate SDK getter reads them back', async () => {
  const setter = definitions.find(item => item.name === 'bitwig_configure_punch_recording_region');
  const getter = definitions.find(item => item.name === 'bitwig_get_punch_recording_region');
  assert.ok(setter, 'the Full192 registry contains bitwig_configure_punch_recording_region');
  assert.ok(getter, 'the Full192 registry contains bitwig_get_punch_recording_region');

  const setArgs = z.object(setter.schema).strict().parse({
    expectedScope: scope,
    context,
    expectedCurrent: initial,
    startBeats: 8,
    endBeats: 32,
    punchIn: true,
    punchOut: true,
    confirm: true,
    acknowledgeSharedLoopSelectorChange: true,
    dryRun: false,
  });
  const getArgs = z.object(getter.schema).strict().parse({});
  let current = structuredClone(initial);
  const calls = [];
  let syntheticMutationCount = 0;
  const service = {
    async call(command) {
      calls.push(structuredClone(command));
      if (command.op === 'punchRecordingRegion' && command.action === 'set') {
        assert.deepEqual(command.expectedScope, scope);
        assert.equal(command.context, context);
        assert.deepEqual(command.expectedCurrent, current);
        assert.ok(command.endBeats > command.startBeats);
        assert.equal(command.startBeats, expectedAfter.startBeats);
        assert.equal(command.endBeats, expectedAfter.outBeats);
        assert.equal(command.punchIn, expectedAfter.punchIn);
        assert.equal(command.punchOut, expectedAfter.punchOut);
        assert.equal(command.confirm, true);
        assert.equal(command.acknowledgeSharedLoopSelectorChange, true);
        assert.equal(command.dryRun, false);

        const before = regionSnapshot(current);
        current = {
          ...current,
          startBeats: command.startBeats,
          durationBeats: command.endBeats - command.startBeats,
          inBeats: command.startBeats,
          outBeats: command.endBeats,
          punchIn: command.punchIn,
          punchOut: command.punchOut,
        };
        syntheticMutationCount += 1;
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          guardExecutionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_ONLY',
          before,
          actual: regionSnapshot(current),
          actualAfterLastSetterSampleAvailable: true,
          recordingStartCommandDispatched: false,
          recordingStartedVerified: false,
          loopPlaybackEnableSetterDispatched: false,
          audioVerified: false,
          undoVerified: false,
          persistenceVerified: false,
          nativeBitwigVerified: false,
        };
      }
      if (command.op === 'punchRecordingRegion' && command.action === 'state') {
        const snapshot = regionSnapshot(current);
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          guardExecutionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_ONLY',
          before: structuredClone(snapshot),
          actual: structuredClone(snapshot),
          recordingStartCommandDispatched: false,
          recordingStartedVerified: false,
          loopPlaybackEnableSetterDispatched: false,
          audioVerified: false,
          undoVerified: false,
          persistenceVerified: false,
          nativeBitwigVerified: false,
        };
      }
      throw new Error(`unexpected synthetic service operation: ${command.op}/${command.action}`);
    },
  };
  const session = await connectOfflineMcpClient(service);

  try {
    const setResponse = await session.client.callTool({
      name: 'bitwig_configure_punch_recording_region',
      arguments: setArgs,
    });
    assert.equal(setResponse.isError, false);
    assert.equal(setResponse.structuredContent.success, true);
    assert.equal(setResponse.structuredContent.executed, true);
    assert.equal(setResponse.structuredContent.executionUnknown, false);
    assert.equal(setResponse.structuredContent.state, 'OFFLINE_SYNTHETIC_ONLY');
    assert.deepEqual(setResponse.structuredContent.actual.values, expectedAfter);
    assert.equal(setResponse.structuredContent.actual.positionsMatchLoopSelectorObserved, true);
    assert.equal(setResponse.structuredContent.actual.independentPunchRegion, false);
    assert.equal(setResponse.structuredContent.recordingStartCommandDispatched, false);
    assert.equal(setResponse.structuredContent.recordingStartedVerified, false);
    assert.equal(setResponse.structuredContent.loopPlaybackEnableSetterDispatched, false);
    assert.equal(setResponse.structuredContent.nativeBitwigVerified, false);

    const readResponse = await session.client.callTool({
      name: 'bitwig_get_punch_recording_region',
      arguments: getArgs,
    });
    assert.equal(readResponse.isError, false);
    assert.equal(readResponse.structuredContent.success, true);
    assert.equal(readResponse.structuredContent.state, 'OFFLINE_SYNTHETIC_ONLY');
    assert.deepEqual(readResponse.structuredContent.actual.values, expectedAfter);
    assert.equal(readResponse.structuredContent.actual.endBeats, 32);
    assert.equal(readResponse.structuredContent.actual.positionsMatchLoopSelectorObserved, true);
    assert.equal(readResponse.structuredContent.actual.independentPunchRegion, false);
    assert.equal(readResponse.structuredContent.actual.values.loopEnabled, false);
    assert.equal(readResponse.structuredContent.audioVerified, false);
    assert.equal(readResponse.structuredContent.undoVerified, false);
    assert.equal(readResponse.structuredContent.persistenceVerified, false);
    assert.equal(readResponse.structuredContent.nativeBitwigVerified, false);
    assert.equal(syntheticMutationCount, 1);
    assert.deepEqual(calls.map(command => [command.op, command.action]), [
      ['punchRecordingRegion', 'set'],
      ['punchRecordingRegion', 'state'],
    ]);
  } finally {
    await session.close();
  }
});
