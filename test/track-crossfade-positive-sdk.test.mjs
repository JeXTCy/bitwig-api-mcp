import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const scope = {
  project: 'Offline Track Crossfade Test',
  projectRootId: '00000000-0000-4000-8000-000000000050',
  extensionInstanceId: '00000000-0000-4000-8000-000000000051',
  buildId: 'e'.repeat(64),
};
const context = 'synthetic-track-crossfade-context';
const track = { id: 'track-crossfade-01', name: 'Synthetic Track', position: 2 };
const initialMode = 'AB';
const requestedMode = 'A';

test('bitwig_set_track_crossfade updates a synthetic track and the separate SDK getter reads it back', async () => {
  const setter = definitions.find(item => item.name === 'bitwig_set_track_crossfade');
  const getter = definitions.find(item => item.name === 'bitwig_get_track_crossfade');
  assert.ok(setter, 'the Full192 registry contains bitwig_set_track_crossfade');
  assert.ok(getter, 'the Full192 registry contains bitwig_get_track_crossfade');

  const setArgs = z.object(setter.schema).strict().parse({
    expectedScope: scope,
    context,
    expectedTrackId: track.id,
    expectedCurrent: { crossFadeMode: initialMode },
    changes: { crossFadeMode: requestedMode },
    confirm: true,
    acknowledgePerformanceMixChange: true,
    dryRun: false,
  });
  const getArgs = z.object(getter.schema).strict().parse({});
  let crossFadeMode = initialMode;
  let revision = 1;
  const calls = [];
  let syntheticMutationCount = 0;
  const service = {
    async call(command) {
      calls.push(structuredClone(command));
      if (command.op === 'performanceMix' && command.action === 'set' && command.profile === 'track') {
        assert.deepEqual(command.expectedScope, scope);
        assert.equal(command.expectedTrackId, track.id);
        assert.equal(command.context, context);
        assert.deepEqual(command.expectedCurrent, { crossFadeMode });
        assert.deepEqual(command.changes, { crossFadeMode: requestedMode });
        assert.equal(command.confirm, true);
        assert.equal(command.acknowledgePerformanceMixChange, true);
        assert.equal(command.dryRun, false);

        const before = { crossFadeMode };
        crossFadeMode = command.changes.crossFadeMode;
        revision += 1;
        syntheticMutationCount += 1;
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_ONLY',
          profile: 'track',
          trackId: track.id,
          revision,
          before,
          actual: { crossFadeMode },
          nativeBitwigVerified: false,
          persistenceVerified: false,
        };
      }
      if (command.op === 'performanceMix' && command.action === 'state' && command.profile === 'track') {
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_ONLY',
          profile: 'track',
          track: { ...track, exists: true, revision },
          actual: { crossFadeMode },
          nativeBitwigVerified: false,
          persistenceVerified: false,
        };
      }
      throw new Error(`unexpected synthetic service operation: ${command.op}/${command.action}/${command.profile}`);
    },
  };
  const session = await connectOfflineMcpClient(service);

  try {
    const setResponse = await session.client.callTool({
      name: 'bitwig_set_track_crossfade',
      arguments: setArgs,
    });
    assert.equal(setResponse.isError, false);
    assert.equal(setResponse.structuredContent.success, true);
    assert.equal(setResponse.structuredContent.executed, true);
    assert.equal(setResponse.structuredContent.executionUnknown, false);
    assert.equal(setResponse.structuredContent.state, 'OFFLINE_SYNTHETIC_ONLY');
    assert.equal(setResponse.structuredContent.trackId, track.id);
    assert.deepEqual(setResponse.structuredContent.actual, { crossFadeMode: requestedMode });
    assert.equal(setResponse.structuredContent.nativeBitwigVerified, false);

    const readResponse = await session.client.callTool({
      name: 'bitwig_get_track_crossfade',
      arguments: getArgs,
    });
    assert.equal(readResponse.isError, false);
    assert.equal(readResponse.structuredContent.success, true);
    assert.equal(readResponse.structuredContent.profile, 'track');
    assert.deepEqual(readResponse.structuredContent.track, {
      ...track,
      exists: true,
      revision: 2,
    });
    assert.deepEqual(readResponse.structuredContent.actual, { crossFadeMode: requestedMode });
    assert.equal(readResponse.structuredContent.nativeBitwigVerified, false);
    assert.equal(readResponse.structuredContent.persistenceVerified, false);
    assert.equal(syntheticMutationCount, 1);
    assert.deepEqual(calls.map(command => [command.op, command.action, command.profile]), [
      ['performanceMix', 'set', 'track'],
      ['performanceMix', 'state', 'track'],
    ]);
  } finally {
    await session.close();
  }
});
