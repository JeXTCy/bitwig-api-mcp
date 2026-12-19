import test from 'node:test';
import assert from 'node:assert/strict';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

test('bitwig_accent_notes applies a deterministic periodic velocity pattern and an independent SDK getter preserves the survivor', async () => {
  const expectedScope = {
    project: 'Offline Accent Notes',
    projectRootId: 'offline-root-track',
    extensionInstanceId: '00000000-0000-4000-8000-000000000000',
    buildId: '0'.repeat(64),
  };
  const initialNotes = [
    { channel: 0, step: 2, pitch: 60, state: 'NoteOn', velocity: 0.6, duration: 0.5, pressure: 0 },
    { channel: 0, step: 3, pitch: 64, state: 'NoteOn', velocity: 0.4, duration: 0.75, pressure: 0 },
    { channel: 0, step: 5, pitch: 60, state: 'NoteOn', velocity: 0.3, duration: 0.25, pressure: 0 },
  ];
  const targets = initialNotes.slice(0, 2);
  const key = note => `${note.channel}:${note.step}:${note.pitch}`;
  const notes = new Map(initialNotes.map(note => [key(note), structuredClone(note)]));
  const calls = [];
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
      const values = {
        'project.getRootTrackGroup.channelId': expectedScope.projectRootId,
        'project.getRootTrackGroup.exists': true,
        'application.projectName': expectedScope.project,
        'transport.isPlaying': false,
        'transport.isArrangerRecordEnabled': false,
        'transport.isArrangerAutomationWriteEnabled': false,
        'transport.isClipLauncherAutomationWriteEnabled': false,
      };
      assert.ok(Object.hasOwn(values, path), `expected synthetic guard read: ${path}`);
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
            return stored ? structuredClone(stored) : { ...cell, channel: command.channel, state: 'Empty' };
          })
          : [...notes.values()].map(note => structuredClone(note));
        return syntheticReceipt({
          context: command.context,
          cursor: command.cursor,
          notesReadbackVerified: true,
          contextUnchanged: true,
          matchingReadPasses: 2,
          grid: { scopeVerified: true, navigationExecutionUnknown: false },
          notes: sampled.filter(note => note.state === 'NoteOn'),
          ...(command.cells ? { cells: sampled } : {}),
        });
      }

      assert.equal(command.op, 'editNotes');
      assert.equal(command.cursor, 'selection');
      assert.equal(command.context, 'offline-accent-context');
      assert.equal(command.confirm, true);
      assert.equal(command.dryRun, false);
      assert.equal(command.expectedExtensionInstanceId, expectedScope.extensionInstanceId);
      assert.equal(command.notes.length, targets.length);
      assert.deepEqual(command.notes.map(({ step, pitch, changes }) => [step, pitch, changes.velocity]), [
        [2, 60, 0.44999999999999996],
        [3, 64, 0.2],
      ], 'phaseSteps=1 and multiply apply the documented cyclic pattern');
      for (const target of command.notes) {
        const stored = notes.get(key(target));
        assert.ok(stored, 'each synthetic target exists before the write');
        assert.deepEqual(target.expectedCurrent, stored, 'the edit carries the full current-note guard');
        notes.set(key(target), { ...stored, ...target.changes });
      }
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
      name: 'bitwig_accent_notes',
      arguments: {
        expectedScope,
        cursor: 'selection',
        context: 'offline-accent-context',
        channel: 0,
        notes: targets.map(({ step, pitch, ...expectedCurrent }) => ({ step, pitch, expectedCurrent })),
        pattern: [0.5, 0.75],
        phaseSteps: 1,
        mode: 'multiply',
        confirm: true,
        dryRun: false,
      },
    });
    assert.notEqual(write.isError, true);
    assert.equal(write.structuredContent.success, true);
    assert.equal(write.structuredContent.verified, true);
    assert.equal(write.structuredContent.state, 'TARGET_STATE_VERIFIED');
    assert.equal(write.structuredContent.receipts[0].nativeBitwigVerified, false);
    assert.deepEqual(write.structuredContent.plan.map(({ step, pitch, changes }) => [step, pitch, changes.velocity]), [
      [2, 60, 0.44999999999999996],
      [3, 64, 0.2],
    ]);

    const readback = await session.client.callTool({
      name: 'bitwig_get_notes',
      arguments: { cursor: 'selection', context: 'offline-accent-context', channel: 0 },
    });
    assert.notEqual(readback.isError, true);
    assert.equal(readback.structuredContent.nativeBitwigVerified, false);
    assert.equal(readback.structuredContent.verificationScope, 'offline_in_memory_note_store_only');
    assert.deepEqual(
      readback.structuredContent.data.notes.map(({ step, pitch, velocity, duration, pressure }) => ({ step, pitch, velocity, duration, pressure })),
      [
        { step: 2, pitch: 60, velocity: 0.44999999999999996, duration: 0.5, pressure: 0 },
        { step: 3, pitch: 64, velocity: 0.2, duration: 0.75, pressure: 0 },
        { step: 5, pitch: 60, velocity: 0.3, duration: 0.25, pressure: 0 },
      ],
    );
    assert.deepEqual(calls.map(command => command.op), ['notes', 'editNotes', 'notes', 'notes']);
  } finally {
    await session.close();
  }
});
