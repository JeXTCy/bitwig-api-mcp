import test from 'node:test';
import assert from 'node:assert/strict';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

test('bitwig_constrain_notes_to_rooted_scale changes one synthetic pitch and an independent SDK getter confirms the complete selection', async () => {
  const expectedScope = {
    project: 'Offline Rooted Scale',
    projectRootId: 'offline-root-track',
    extensionInstanceId: '00000000-0000-4000-8000-000000000000',
    buildId: '0'.repeat(64),
  };
  const initialNotes = [
    { channel: 0, step: 0, pitch: 60, state: 'NoteOn', velocity: 0.4, duration: 0.5, pressure: 0 },
    { channel: 0, step: 2, pitch: 61, state: 'NoteOn', velocity: 0.6, duration: 0.75, pressure: 0 },
  ];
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
              ? { ...structuredClone(stored) }
              : { ...cell, channel: command.channel, state: 'Empty' };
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
      assert.equal(command.op, 'moveNoteOnsets');
      assert.equal(command.action, 'moveStep');
      assert.equal(command.dryRun, false);
      assert.equal(command.requireGenerationGuards, true);
      assert.equal(command.expectedExtensionInstanceId, expectedScope.extensionInstanceId);
      assert.equal(command.notes.length, 1, 'the selected root stays fixed; only the out-of-scale note moves');
      assert.equal(command.notes[0].step, 2);
      assert.equal(command.notes[0].pitch, 61);
      assert.equal(command.notes[0].dx, 0);
      assert.equal(command.notes[0].dy, 1);
      assert.equal(command.notes[0].expectedCurrent.velocity, 0.6);
      assert.equal(command.notes[0].expectedCurrent.duration, 0.75);
      assert.equal(command.rootNoteGuard.channel, 0);
      assert.equal(command.rootNoteGuard.step, 0);
      assert.equal(command.rootNoteGuard.pitch, 60);
      assert.equal(command.rootNoteGuard.expectedCurrent.state, 'NoteOn');
      assert.equal(command.rootNoteGuard.expectedCurrent.velocity, 0.4);
      assert.equal(command.rootNoteGuard.expectedCurrent.duration, 0.5);

      const target = command.notes[0];
      const sourceKey = key({ channel: target.channel, step: target.step, pitch: target.pitch });
      const prior = notes.get(sourceKey);
      assert.ok(prior, 'synthetic source exists before move');
      assert.equal(target.expectedCurrent.pressure, prior.pressure);
      notes.delete(sourceKey);
      notes.set(key({ channel: target.channel, step: target.step + target.dx, pitch: target.pitch + target.dy }), {
        ...prior,
        step: target.step + target.dx,
        pitch: target.pitch + target.dy,
      });
      return {
        success: true,
        verified: true,
        executed: true,
        executionUnknown: false,
        state: 'OFFLINE_SYNTHETIC_WRITE_ONLY',
        context: 'offline-rooted-scale-post-write-context',
        bindingContextStable: true,
        matchingReadTicks: 2,
        nativeBitwigVerified: false,
      };
    },
  });

  try {
    const write = await session.client.callTool({
      name: 'bitwig_constrain_notes_to_rooted_scale',
      arguments: {
        expectedScope,
        cursor: 'selection',
        context: 'offline-rooted-scale-pre-write-context',
        channel: 0,
        notes: initialNotes.map(({ channel: _channel, step, pitch, ...expectedCurrent }) => ({ step, pitch, expectedCurrent })),
        acknowledgeRelativeGrid: true,
        confirm: true,
        dryRun: false,
        rootNote: { step: 0, pitch: 60 },
        scaleIntervals: [0, 2, 4, 5, 7, 9, 11],
        direction: 'up',
      },
    });
    assert.notEqual(write.isError, true);
    assert.equal(write.structuredContent.success, true);
    assert.equal(write.structuredContent.verified, true);
    assert.equal(write.structuredContent.state, 'TARGET_STATE_VERIFIED');
    assert.equal(write.structuredContent.audioVerified, false);
    assert.equal(write.structuredContent.rootedScale.absolutePitchOriginAssumed, false);
    assert.equal(notes.get('0:0:60').pitch, 60, 'the selected root remains unchanged');
    assert.equal(notes.get('0:2:62').pitch, 62, 'the non-scale pitch moved up to the nearest allowed relative key');

    const readback = await session.client.callTool({
      name: 'bitwig_get_notes',
      arguments: { cursor: 'selection', context: 'offline-rooted-scale-post-write-context', channel: 0 },
    });
    assert.notEqual(readback.isError, true);
    assert.equal(readback.structuredContent.nativeBitwigVerified, false);
    assert.equal(readback.structuredContent.verificationScope, 'offline_in_memory_note_store_only');
    assert.deepEqual(
      readback.structuredContent.data.notes.map(({ step, pitch, velocity, duration, pressure }) => ({ step, pitch, velocity, duration, pressure })),
      [
        { step: 0, pitch: 60, velocity: 0.4, duration: 0.5, pressure: 0 },
        { step: 2, pitch: 62, velocity: 0.6, duration: 0.75, pressure: 0 },
      ],
    );
    assert.deepEqual(calls.map(command => command.op), ['notes', 'moveNoteOnsets', 'notes', 'notes']);
  } finally {
    await session.close();
  }
});
