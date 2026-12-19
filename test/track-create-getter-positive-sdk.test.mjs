import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const project = 'Offline Create Track Readback';
const projectRootId = '10000000-0000-4000-8000-000000000222';
const extensionInstanceId = '20000000-0000-4000-8000-000000000222';
const buildId = 'e'.repeat(64);
const projectScope = {
  projectRootId,
  rootRevision: 1,
  project,
  nameRevision: 1,
  extension: { instance: extensionInstanceId, build: buildId },
};

function createFixture() {
  const original = { id: 'original', name: 'Original', type: 'Instrument', arm: false };
  const created = {
    id: 'created-track',
    name: 'Generated',
    type: 'Audio',
    arm: false,
    handle: 'tracks.1',
    context: 'offline-created-track-context',
    nativeBitwigVerified: false,
  };
  const master = { id: 'master', isMaster: true, name: 'Master', type: 'Master' };
  let exists = false;
  const commands = [];
  const bridge = {
    connected: true,
    compatible: true,
    connectionGeneration: 1,
    scopeGeneration: 0,
    state: { extensionInstanceId, buildId },
  };

  const service = {
    bridge,
    commands,
    async read(path) {
      const values = {
        'project.getRootTrackGroup.channelId': projectRootId,
        'project.getRootTrackGroup.exists': true,
        'application.projectName': project,
        'tracks.itemCount': exists ? 3 : 2,
      };
      assert.ok(Object.hasOwn(values, path), `unexpected synthetic read: ${path}`);
      return {
        success: true,
        verified: true,
        executed: false,
        executionUnknown: false,
        value: values[path],
        context: `offline-read:${path}`,
        observedRevision: path === 'tracks.itemCount' && exists ? 2 : 1,
        nativeBitwigVerified: false,
      };
    },
    async listTracks() {
      const tracks = exists ? [original, created] : [original];
      return {
        success: true,
        verified: true,
        count: tracks.length,
        bankItemCount: tracks.length + 1,
        tracks,
        master,
        projectScope,
        bankItems: [...tracks, master].map((track, bankIndex) => ({ ...track, bankIndex })),
        bankWindow: { size: 16, offset: 0 },
        nativeBitwigVerified: false,
      };
    },
    async track(target) {
      assert.equal(target.id, created.id);
      assert.equal(exists, true, 'the separate getter can resolve the track only after creation');
      return created;
    },
    async call(command) {
      commands.push(structuredClone(command));
      if (command.op === 'inspect') {
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          data: { context: 'offline-application-context' },
          nativeBitwigVerified: false,
        };
      }
      if (command.op === 'invoke') {
        assert.equal(command.path, 'application');
        assert.equal(command.method, 'createAudioTrack');
        assert.equal(command.dryRun, false);
        exists = true;
        return {
          success: true,
          verified: false,
          executed: true,
          executionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_WRITE_ONLY',
          nativeBitwigVerified: false,
        };
      }
      if (command.op === 'projectIdentity') {
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          data: { project, projectRootId },
          nativeBitwigVerified: false,
        };
      }
      if (command.op === 'read') {
        assert.equal(command.path, 'tracks.1.channelId');
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          value: created.id,
          context: created.context,
          nativeBitwigVerified: false,
        };
      }
      if (command.op === 'sessionSnapshot') {
        assert.deepEqual(command, { op: 'sessionSnapshot', path: 'tracks.1.', offset: 0, limit: 256 });
        const values = {
          'tracks.1.channelId': created.id,
          'tracks.1.name': created.name,
          'tracks.1.trackType': created.type,
        };
        const entries = Object.entries(values).map(([target, value]) => ({
          target,
          verified: true,
          state: 'PUBLIC_GETTER_READ',
          sample: { target, context: 'offline-track-snapshot', value },
        }));
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          projectIdentity: { project, projectRootId },
          entries,
          data: Object.fromEntries(entries.map(entry => [entry.target, entry.sample])),
          coverage: {
            prefix: 'tracks.1.',
            offset: 0,
            limit: 256,
            totalRegisteredValues: entries.length,
            returnedEntries: entries.length,
            nextOffset: null,
            valuesRead: entries.length,
            unavailableTargets: 0,
            failedValues: 0,
          },
          nativeBitwigVerified: false,
        };
      }
      throw new Error(`unexpected synthetic command: ${command.op}`);
    },
  };
  return { service, commands, created };
}

test('bitwig_create_track is followed by an independent registered bitwig_get_track SDK readback', async () => {
  const createTool = definitions.find(definition => definition.name === 'bitwig_create_track');
  const getTool = definitions.find(definition => definition.name === 'bitwig_get_track');
  assert.ok(createTool);
  assert.ok(getTool);
  const createArguments = z.object(createTool.schema).strict().parse({
    type: 'audio',
    position: -1,
    confirm: true,
  });
  const getArguments = z.object(getTool.schema).strict().parse({ track: { id: 'created-track' } });
  const fixture = createFixture();
  const session = await connectOfflineMcpClient(fixture.service);

  try {
    const create = await session.client.callTool({ name: createTool.name, arguments: createArguments });
    assert.equal(create.isError, false);
    assert.equal(create.structuredContent.success, true);
    assert.equal(create.structuredContent.verified, true);
    assert.equal(create.structuredContent.executed, true);
    assert.equal(create.structuredContent.state, 'TARGET_STATE_VERIFIED');
    assert.equal(create.structuredContent.track.id, fixture.created.id);
    assert.equal(create.structuredContent.track.nativeBitwigVerified, false);

    const getterStart = fixture.commands.length;
    const readback = await session.client.callTool({ name: getTool.name, arguments: getArguments });
    assert.equal(readback.isError, false);
    assert.equal(readback.structuredContent.success, true);
    assert.equal(readback.structuredContent.verified, true);
    assert.equal(readback.structuredContent.executed, false);
    assert.equal(readback.structuredContent.snapshotState, 'REGISTERED_STATE_WINDOWS_READ');
    assert.equal(readback.structuredContent.track.id, fixture.created.id);
    assert.equal(readback.structuredContent.track.nativeBitwigVerified, false);
    assert.equal(readback.structuredContent.state['tracks.1.channelId'].value, fixture.created.id);
    assert.equal(readback.structuredContent.state['tracks.1.name'].value, fixture.created.name);
    assert.equal(readback.structuredContent.state['tracks.1.trackType'].value, fixture.created.type);
    assert.deepEqual(
      fixture.commands.slice(getterStart).map(command => command.op),
      ['projectIdentity', 'read', 'sessionSnapshot', 'projectIdentity', 'read'],
      'the registered getter resolves identity and reads the public state window independently',
    );
    assert.equal(fixture.commands.filter(command => command.op === 'invoke').length, 1,
      'the separate getter performs no additional mutation');
  } finally {
    await session.close();
  }
});
