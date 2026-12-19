import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const byName = new Map(definitions.map(definition => [definition.name, definition]));
const scope = {
  project: 'Offline Cue Marker Fixture',
  projectRootId: 'offline-cue-root',
  extensionInstanceId: '00000000-0000-4000-8000-000000000071',
  buildId: 'e'.repeat(64),
};
const initial = [{ name: 'Intro', positionBeats: 0 }];

function parsed(name, input) {
  const definition = byName.get(name);
  assert.ok(definition, `${name} is registered`);
  return z.object(definition.schema).strict().parse(input);
}

function snapshot(markers) {
  const capacity = 4;
  const items = Array.from({ length: capacity }, (_, index) => {
    const marker = markers[index];
    return marker
      ? { index, slot: index, handle: `markers.${index}`, exists: true, name: marker.name, position: marker.positionBeats }
      : { index, slot: index, handle: `markers.${index}`, exists: false };
  });
  return { complete: true, capacity, totalCount: markers.length, offset: 0, items };
}

test('cue marker create and delete use separate registered SDK window readbacks', async () => {
  const markers = structuredClone(initial);
  const calls = [];
  let syntheticMutationCount = 0;
  const service = {
    async call(command) {
      calls.push(structuredClone(command));
      if (command.op === 'cueStructure' && command.action === 'create') {
        assert.deepEqual(command.expectedScope, scope);
        assert.equal(command.expectedPositionBeats, 16);
        assert.equal(command.confirm, true);
        assert.equal(command.dryRun, false);
        assert.equal(markers.some(marker => marker.positionBeats === command.expectedPositionBeats), false);
        const before = snapshot(markers);
        const index = markers.length;
        const marker = { name: 'Cue 1', positionBeats: command.expectedPositionBeats };
        markers.push(marker);
        syntheticMutationCount += 1;
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_ONLY',
          action: 'create',
          index,
          before,
          actual: snapshot(markers),
          getterPasses: 2,
          commandContextConsumed: true,
          nativeBitwigVerified: false,
          persistenceVerified: false,
        };
      }
      if (command.op === 'cueMarkers' && command.action === 'window') {
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_READBACK',
          actual: snapshot(markers),
          nativeBitwigVerified: false,
          persistenceVerified: false,
        };
      }
      if (command.op === 'cueStructure' && command.action === 'delete') {
        assert.equal(command.expectedName, 'Cue 1');
        assert.equal(command.expectedMarkerPositionBeats, 16);
        assert.equal(command.expectedPositionBeats, 16);
        assert.equal(markers[command.index]?.name, command.expectedName);
        assert.equal(markers[command.index]?.positionBeats, command.expectedMarkerPositionBeats);
        markers.splice(command.index, 1);
        syntheticMutationCount += 1;
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_ONLY',
          nativeBitwigVerified: false,
          persistenceVerified: false,
        };
      }
      throw new Error(`Unexpected offline cue operation: ${command.op}/${command.action}`);
    },
  };
  const session = await connectOfflineMcpClient(service);

  try {
    const create = await session.client.callTool({
      name: 'bitwig_create_cue_marker',
      arguments: parsed('bitwig_create_cue_marker', {
        expectedScope: scope,
        markerContext: 'offline-marker-context',
        transportContext: 'offline-transport-context',
        expectedPositionBeats: 16,
        confirm: true,
        acknowledgeNoAutomaticRollback: true,
        acknowledgeUnverifiedMarkerIdentity: true,
        dryRun: false,
      }),
    });
    assert.equal(create.isError, false);
    assert.equal(create.structuredContent.success, true);
    assert.equal(create.structuredContent.executed, true);
    assert.equal(create.structuredContent.nativeBitwigVerified, false);

    const afterCreate = await session.client.callTool({
      name: 'bitwig_cue_markers',
      arguments: parsed('bitwig_cue_markers', { request: { action: 'window' } }),
    });
    assert.equal(afterCreate.isError, false, JSON.stringify(afterCreate));
    assert.equal(afterCreate.structuredContent.markerRowsVerified, true);
    assert.deepEqual(afterCreate.structuredContent.markerRows, [
      { name: 'Intro', positionBeats: 0 },
      { name: 'Cue 1', positionBeats: 16 },
    ]);
    assert.equal(afterCreate.structuredContent.nativeBitwigVerified, false);

    const deletion = await session.client.callTool({
      name: 'bitwig_delete_cue_marker',
      arguments: parsed('bitwig_delete_cue_marker', {
        expectedScope: scope,
        markerContext: 'offline-marker-context-after-create',
        transportContext: 'offline-transport-context',
        expectedPositionBeats: 16,
        confirm: true,
        acknowledgeNoAutomaticRollback: true,
        acknowledgeUnverifiedMarkerIdentity: true,
        index: 1,
        expectedName: 'Cue 1',
        expectedMarkerPositionBeats: 16,
        dryRun: false,
      }),
    });
    assert.equal(deletion.isError, false);
    assert.equal(deletion.structuredContent.success, true);
    assert.equal(deletion.structuredContent.executed, true);
    assert.equal(deletion.structuredContent.nativeBitwigVerified, false);

    const afterDelete = await session.client.callTool({
      name: 'bitwig_cue_markers',
      arguments: parsed('bitwig_cue_markers', { request: { action: 'window' } }),
    });
    assert.equal(afterDelete.isError, false);
    assert.deepEqual(afterDelete.structuredContent.markerRows, initial);
    assert.equal(afterDelete.structuredContent.nativeBitwigVerified, false);
    assert.equal(syntheticMutationCount, 2);
    assert.deepEqual(calls.map(command => [command.op, command.action]), [
      ['cueStructure', 'create'],
      ['cueMarkers', 'window'],
      ['cueStructure', 'delete'],
      ['cueMarkers', 'window'],
    ]);
  } finally {
    await session.close();
  }
});

test('cue marker rename uses fresh guards, two stable later samples, and a separate SDK window readback', async () => {
  const markers = [
    { name: 'Intro', positionBeats: 0 },
    { name: 'Drop', positionBeats: 64 },
  ];
  const calls = [];
  let nameObserverRevision = 41;
  let context = `offline-cue-marker-context-${nameObserverRevision}`;
  let renameDispatchCount = 0;
  let stableSamples = [];

  const markerWindow = (rows, currentContext) => ({
    projectName: scope.project,
    projectRootId: scope.projectRootId,
    ...snapshot(rows),
    scopeAnchor: `offline-cue-marker-scope-${currentContext}`,
    context: currentContext,
    bindingSessionId: scope.extensionInstanceId,
    markerIdentityVerified: false,
    atomic: false,
  });

  const service = {
    async call(command) {
      calls.push(structuredClone(command));
      if (command.op === 'cueMarkers' && command.action === 'window') {
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_READBACK',
          actual: markerWindow(markers, context),
          markerIdentityVerified: false,
          persistenceVerified: false,
          nativeBitwigVerified: false,
        };
      }

      if (command.op === 'cueMarkers' && command.action === 'rename') {
        renameDispatchCount += 1;
        assert.equal(renameDispatchCount, 1, 'the fixture dispatches exactly one rename');
        assert.equal(command.index, 1);
        assert.equal(command.context, context, 'rename uses the current window context');
        assert.equal(command.expectedName, markers[1]?.name, 'expectedName guards the indexed marker');
        assert.equal(command.expectedCurrent, markers[1]?.name, 'expectedCurrent guards the observed current name');
        assert.equal(command.expectedName, 'Drop');
        assert.equal(command.expectedCurrent, 'Drop');
        assert.equal(command.value, 'Chorus');
        assert.equal(command.confirm, true);
        assert.equal(command.dryRun, false);
        assert.equal(markers[0]?.name, 'Intro', 'the neighboring marker is preserved before dispatch');
        assert.equal(markers[0]?.positionBeats, 0);
        assert.equal(markers[1]?.positionBeats, 64);

        const previousContext = context;
        const previousNameRevision = nameObserverRevision;
        markers[1].name = command.value;
        nameObserverRevision += 1;
        context = `offline-cue-marker-context-${nameObserverRevision}`;

        stableSamples = [0, 1].map(() => ({
          nameObserverRevision,
          actual: markerWindow(markers, context),
        }));
        assert.ok(stableSamples.every(sample => sample.nameObserverRevision > previousNameRevision));
        assert.notEqual(stableSamples[0].actual.context, previousContext);
        assert.deepEqual(stableSamples[1], stableSamples[0], 'two later observer samples are stable');

        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          state: 'TARGET_STATE_VERIFIED',
          action: 'rename',
          target: 'markers.1.name',
          index: 1,
          previous: 'Drop',
          requested: 'Chorus',
          actual: structuredClone(stableSamples[1].actual),
          context: previousContext,
          getterPasses: stableSamples.length,
          markerIdentityVerified: false,
          persistenceVerified: false,
          nativeBitwigVerified: false,
          atomic: false,
          noAutomaticRetry: true,
        };
      }

      throw new Error(`Unexpected offline cue marker operation: ${command.op}/${command.action}`);
    },
  };
  const session = await connectOfflineMcpClient(service);

  try {
    const before = await session.client.callTool({
      name: 'bitwig_cue_markers',
      arguments: parsed('bitwig_cue_markers', { request: { action: 'window' } }),
    });
    assert.equal(before.isError, false, JSON.stringify(before));
    assert.equal(before.structuredContent.success, true);
    assert.equal(before.structuredContent.markerRowsVerified, true);
    assert.deepEqual(before.structuredContent.markerRows, [
      { name: 'Intro', positionBeats: 0 },
      { name: 'Drop', positionBeats: 64 },
    ]);
    assert.equal(before.structuredContent.actual.projectRootId, scope.projectRootId);
    assert.equal(before.structuredContent.actual.bindingSessionId, scope.extensionInstanceId);
    assert.equal(before.structuredContent.actual.markerIdentityVerified, false);

    const rename = await session.client.callTool({
      name: 'bitwig_cue_markers',
      arguments: parsed('bitwig_cue_markers', {
        request: {
          action: 'rename',
          index: 1,
          context: before.structuredContent.actual.context,
          expectedName: before.structuredContent.actual.items[1].name,
          expectedCurrent: before.structuredContent.actual.items[1].name,
          value: 'Chorus',
          confirm: true,
          dryRun: false,
        },
      }),
    });
    assert.equal(rename.isError, false, JSON.stringify(rename));
    assert.equal(rename.structuredContent.success, true);
    assert.equal(rename.structuredContent.verified, true);
    assert.equal(rename.structuredContent.executed, true);
    assert.equal(rename.structuredContent.executionUnknown, false);
    assert.equal(rename.structuredContent.state, 'TARGET_STATE_VERIFIED');
    assert.equal(rename.structuredContent.getterPasses, 2);
    assert.equal(rename.structuredContent.noAutomaticRetry, true);
    assert.equal(rename.structuredContent.atomic, false);
    assert.equal(rename.structuredContent.markerIdentityVerified, false);
    assert.equal(rename.structuredContent.persistenceVerified, false);
    assert.equal(rename.structuredContent.nativeBitwigVerified, false);
    assert.ok(stableSamples[0].nameObserverRevision > 41);
    assert.notEqual(stableSamples[0].actual.items[1].name, 'Drop');
    assert.equal(stableSamples[0].actual.items[1].name, 'Chorus');
    assert.equal(stableSamples[0].actual.items[0].name, 'Intro');
    assert.deepEqual(stableSamples[1], stableSamples[0]);

    const after = await session.client.callTool({
      name: 'bitwig_cue_markers',
      arguments: parsed('bitwig_cue_markers', { request: { action: 'window' } }),
    });
    assert.equal(after.isError, false, JSON.stringify(after));
    assert.equal(after.structuredContent.success, true);
    assert.equal(after.structuredContent.markerRowsVerified, true);
    assert.deepEqual(after.structuredContent.markerRows, [
      { name: 'Intro', positionBeats: 0 },
      { name: 'Chorus', positionBeats: 64 },
    ]);
    assert.equal(after.structuredContent.actual.items[0].name, 'Intro', 'the neighboring marker remains unchanged');
    assert.equal(after.structuredContent.actual.items[1].name, 'Chorus');
    assert.equal(after.structuredContent.markerIdentityVerified, false);
    assert.equal(after.structuredContent.persistenceVerified, false);
    assert.equal(after.structuredContent.nativeBitwigVerified, false);
    assert.equal(renameDispatchCount, 1);
    assert.deepEqual(calls.map(command => [command.op, command.action]), [
      ['cueMarkers', 'window'],
      ['cueMarkers', 'rename'],
      ['cueMarkers', 'window'],
    ]);
  } finally {
    await session.close();
  }
});
