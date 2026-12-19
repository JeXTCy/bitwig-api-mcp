import test from 'node:test';
import assert from 'node:assert/strict';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

test('bitwig_humanize_notes applies its seeded velocity and duration to one synthetic note and bitwig_get_notes independently reads them back', async () => {
  const expectedScope = {
    project: 'Offline Humanize Notes',
    projectRootId: 'offline-root-track',
    extensionInstanceId: '00000000-0000-4000-8000-000000000000',
    buildId: '0'.repeat(64),
  };
  const initialNote = {
    channel: 0,
    step: 3,
    pitch: 64,
    state: 'NoteOn',
    velocity: 0.5,
    duration: 0.5,
    pressure: 0,
  };
  const key = note => `${note.channel}:${note.step}:${note.pitch}`;
  const notes = new Map([[key(initialNote), structuredClone(initialNote)]]);
  const calls = [];
  const reads = [];
  const syntheticReceipt = data => ({
    success: true,
    verified: true,
    executed: false,
    executionUnknown: false,
    state: 'OFFLINE_SYNTHETIC_ONLY',
    verificationScope: 'offline_in_memory_note_store_only',
    nativeBitwigVerified: false,
    data,
  });
  const session = await connectOfflineMcpClient({
    bridge: {
      connected: true,
      compatible: true,
      state: {
        extensionInstanceId: expectedScope.extensionInstanceId,
        buildId: expectedScope.buildId,
      },
    },
    async read(path) {
      reads.push(path);
      const values = {
        'project.getRootTrackGroup.channelId': expectedScope.projectRootId,
        'project.getRootTrackGroup.exists': true,
        'application.projectName': expectedScope.project,
        'transport.isPlaying': false,
        'transport.isArrangerRecordEnabled': false,
        'transport.isArrangerAutomationWriteEnabled': false,
        'transport.isClipLauncherAutomationWriteEnabled': false,
      };
      assert.ok(Object.hasOwn(values, path), `expected offline precondition read: ${path}`);
      return {
        success: true,
        verified: true,
        executed: false,
        executionUnknown: false,
        value: values[path],
        context: `offline-read:${path}`,
        observedRevision: 1,
      };
    },
    async call(command) {
      calls.push(structuredClone(command));
      if (command.op === 'notes') {
        const sampled = command.cells
          ? command.cells.map(cell => {
            const stored = notes.get(key({ channel: command.channel, ...cell }));
            return stored
              ? structuredClone(stored)
              : { ...cell, channel: command.channel, state: 'Empty' };
          })
          : [...notes.values()].map(note => structuredClone(note));
        const isNeighborSample = command.cells?.length === 128;
        return syntheticReceipt({
          context: command.context,
          cursor: command.cursor,
          notesReadbackVerified: true,
          contextUnchanged: true,
          matchingReadPasses: 2,
          grid: {
            scopeVerified: true,
            navigationExecutionUnknown: false,
            ...(isNeighborSample ? {
              coordinates: 'current_cursor_grid',
              windowSteps: 128,
              windowKeys: 128,
              revision: 1,
            } : {}),
          },
          notes: sampled.filter(note => note.state === 'NoteOn'),
          ...(command.cells ? {
            cells: sampled,
            ...(isNeighborSample ? {
              windowSteps: 128,
              readScope: 'requested_cells',
              cellsPerPass: command.cells.length,
            } : {}),
          } : {}),
        });
      }

      assert.equal(command.op, 'editNotes');
      assert.equal(command.cursor, 'selection');
      assert.equal(command.context, 'offline-humanize-context');
      assert.equal(command.dryRun, false);
      assert.equal(command.confirm, true);
      assert.equal(command.expectedExtensionInstanceId, expectedScope.extensionInstanceId);
      assert.equal(command.notes.length, 1, 'the edit plan contains one target in a single batch');
      const target = command.notes[0];
      assert.equal(target.channel, initialNote.channel);
      assert.equal(target.step, initialNote.step);
      assert.equal(target.pitch, initialNote.pitch);
      assert.deepEqual(target.expectedCurrent, initialNote, 'the SDK handler forwards the complete fresh NoteOn state as expectedCurrent');
      assert.deepEqual(target.changes, {
        velocity: 0.5405054473504424,
        duration: 0.49163072342053055,
      }, 'seed 1234 follows sha256(seed:channel:step:pitch:field) v1 for both fields');
      assert.deepEqual(command.preconditions, [
        { path: 'project.getRootTrackGroup.channelId', value: expectedScope.projectRootId, context: 'offline-read:project.getRootTrackGroup.channelId', observedRevision: 1 },
        { path: 'application.projectName', value: expectedScope.project, context: 'offline-read:application.projectName', observedRevision: 1 },
        { path: 'transport.isPlaying', value: false, context: 'offline-read:transport.isPlaying', observedRevision: 1 },
        { path: 'transport.isArrangerRecordEnabled', value: false, context: 'offline-read:transport.isArrangerRecordEnabled', observedRevision: 1 },
        { path: 'transport.isArrangerAutomationWriteEnabled', value: false, context: 'offline-read:transport.isArrangerAutomationWriteEnabled', observedRevision: 1 },
        { path: 'transport.isClipLauncherAutomationWriteEnabled', value: false, context: 'offline-read:transport.isClipLauncherAutomationWriteEnabled', observedRevision: 1 },
      ]);
      const stored = notes.get(key(target));
      assert.ok(stored, 'the synthetic target exists before the batch');
      for (const [field, expected] of Object.entries(target.expectedCurrent)) {
        assert.deepEqual(stored[field], expected, `expectedCurrent matches ${field}`);
      }
      notes.set(key(target), { ...stored, ...target.changes });
      return {
        success: true,
        verified: true,
        executed: true,
        executionUnknown: false,
        state: 'OFFLINE_SYNTHETIC_WRITE_ONLY',
        nativeBitwigVerified: false,
      };
    },
  });

  try {
    const write = await session.client.callTool({
      name: 'bitwig_humanize_notes',
      arguments: {
        expectedScope,
        cursor: 'selection',
        context: 'offline-humanize-context',
        channel: initialNote.channel,
        notes: [{
          step: initialNote.step,
          pitch: initialNote.pitch,
          expectedCurrent: {
            state: initialNote.state,
            velocity: initialNote.velocity,
            duration: initialNote.duration,
            pressure: initialNote.pressure,
          },
        }],
        confirm: true,
        dryRun: false,
        seed: 1234,
        velocitySpread: 0.08,
        durationSpreadBeats: 0.05,
      },
    });
    assert.notEqual(write.isError, true);
    assert.equal(write.structuredContent.success, true);
    assert.equal(write.structuredContent.verified, true);
    assert.equal(write.structuredContent.state, 'TARGET_STATE_VERIFIED');
    assert.equal(write.structuredContent.algorithm, 'sha256_coordinate_seed_v1');
    assert.equal(write.structuredContent.seed, 1234);
    assert.equal(write.structuredContent.timingHumanized, false);
    assert.equal(write.structuredContent.plan.length, 1);
    assert.deepEqual(write.structuredContent.plan[0].changes, {
      velocity: 0.5405054473504424,
      duration: 0.49163072342053055,
    });
    assert.equal(write.structuredContent.neighborReadbackVerified, true);

    const readback = await session.client.callTool({
      name: 'bitwig_get_notes',
      arguments: { cursor: 'selection', context: 'offline-humanize-context', channel: initialNote.channel },
    });
    assert.notEqual(readback.isError, true);
    assert.equal(readback.structuredContent.nativeBitwigVerified, false);
    assert.equal(readback.structuredContent.verificationScope, 'offline_in_memory_note_store_only');
    assert.deepEqual(
      readback.structuredContent.data.notes.map(({ channel, step, pitch, velocity, duration, pressure }) => ({ channel, step, pitch, velocity, duration, pressure })),
      [{
        channel: 0,
        step: 3,
        pitch: 64,
        velocity: 0.5405054473504424,
        duration: 0.49163072342053055,
        pressure: 0,
      }],
    );
    assert.deepEqual(calls.map(command => command.op), ['notes', 'notes', 'editNotes', 'notes', 'notes', 'notes']);
    assert.deepEqual(calls.filter(command => command.op === 'editNotes').map(command => command.notes.length), [1]);
    assert.ok(reads.includes('project.getRootTrackGroup.channelId'));
    assert.ok(reads.includes('application.projectName'));
    assert.ok(reads.includes('transport.isPlaying'));
  } finally {
    await session.close();
  }
});
