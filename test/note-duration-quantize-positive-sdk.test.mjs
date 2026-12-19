import test from 'node:test';
import assert from 'node:assert/strict';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

test('bitwig_quantize_note_durations changes a synthetic duration and bitwig_get_notes independently reads every public note field through the MCP SDK', async () => {
  const expectedScope = {
    project: 'Offline Note Duration Quantize',
    projectRootId: 'offline-root-track',
    extensionInstanceId: '00000000-0000-4000-8000-000000000000',
    buildId: '0'.repeat(64),
  };
  const targetNote = {
    channel: 0,
    step: 3,
    pitch: 60,
    state: 'NoteOn',
    velocity: 0.55,
    releaseVelocity: 0.25,
    velocitySpread: 0.1,
    duration: 0.625,
    pan: -0.2,
    timbre: 0.15,
    pressure: 0,
    gain: 0.6,
    transpose: 1,
    muted: false,
    chance: 0.8,
    chanceEnabled: true,
    occurrence: 'PREV',
    occurrenceEnabled: true,
    recurrence: [3, 1],
    recurrenceEnabled: true,
    repeatCount: 2,
    repeatCurve: 0.2,
    repeatVelocityEnd: -0.1,
    repeatVelocityCurve: 0.3,
    repeatEnabled: true,
  };
  const neighborNote = {
    channel: 0,
    step: 11,
    pitch: 60,
    state: 'NoteOn',
    velocity: 0.4,
    releaseVelocity: 0.1,
    velocitySpread: 0,
    duration: 0.25,
    pan: 0,
    timbre: 0,
    pressure: 0,
    gain: 0.5,
    transpose: 0,
    muted: false,
    chance: 1,
    chanceEnabled: false,
    occurrence: 'ALWAYS',
    occurrenceEnabled: false,
    recurrence: [1, 0],
    recurrenceEnabled: false,
    repeatCount: 0,
    repeatCurve: 0,
    repeatVelocityEnd: 0,
    repeatVelocityCurve: 0,
    repeatEnabled: false,
  };
  const otherPitchNote = {
    ...neighborNote,
    step: 6,
    pitch: 67,
    velocity: 0.7,
    duration: 1.25,
  };
  const key = note => `${note.channel}:${note.step}:${note.pitch}`;
  const noteProperties = ({ channel: _channel, step: _step, pitch: _pitch, ...properties }) => properties;
  const notes = new Map([targetNote, neighborNote, otherPitchNote].map(note => [key(note), structuredClone(note)]));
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
      assert.ok(Object.hasOwn(values, path), `expected offline scope or transport read: ${path}`);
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
          ? command.cells.map(cell => notes.get(key({ channel: command.channel, ...cell }))
            ? structuredClone(notes.get(key({ channel: command.channel, ...cell })))
            : { ...cell, channel: command.channel, state: 'Empty' })
          : [...notes.values()].map(note => structuredClone(note));
        return syntheticReceipt({
          context: command.context,
          cursor: command.cursor,
          notesReadbackVerified: true,
          contextUnchanged: true,
          matchingReadPasses: 2,
          windowSteps: 128,
          readScope: command.cells ? 'requested_cells' : 'cursor_window',
          cellsPerPass: command.cells?.length,
          grid: {
            scopeVerified: true,
            navigationExecutionUnknown: false,
            coordinates: 'current_cursor_grid',
            windowSteps: 128,
            windowKeys: 128,
            revision: 1,
          },
          notes: sampled.filter(note => note.state === 'NoteOn'),
          ...(command.cells ? { cells: sampled } : {}),
        });
      }

      assert.equal(command.op, 'moveNoteOnsets');
      assert.equal(command.action, 'durationTargets');
      assert.equal(command.confirm, true);
      assert.equal(command.dryRun, false);
      assert.equal(command.requireGenerationGuards, true);
      assert.equal(command.expectedExtensionInstanceId, expectedScope.extensionInstanceId);
      assert.equal(command.notes.length, 1);
      const target = command.notes[0];
      assert.equal(target.channel, 0);
      assert.equal(target.step, targetNote.step);
      assert.equal(target.pitch, targetNote.pitch);
      assert.deepEqual(target.expectedCurrent, targetNote);
      assert.equal(target.targetDuration, 0.75, 'nearest tie with ties=longer selects the longer quarter-beat target');
      assert.ok(Array.isArray(command.preconditions));
      assert.ok(command.preconditions.length >= 7, 'the write carries the guarded project and transport preconditions');

      const storedKey = key(targetNote);
      const prior = notes.get(storedKey);
      assert.ok(prior, 'the synthetic duration target exists before the write');
      assert.deepEqual(prior, target.expectedCurrent);
      notes.set(storedKey, { ...prior, duration: target.targetDuration });
      return {
        success: true,
        verified: true,
        executed: true,
        executionUnknown: false,
        state: 'OFFLINE_SYNTHETIC_WRITE_ONLY',
        context: 'offline-duration-post-write-context',
        bindingContextStable: true,
        matchingReadTicks: 2,
        nativeBitwigVerified: false,
      };
    },
  });

  try {
    const before = await session.client.callTool({
      name: 'bitwig_get_notes',
      arguments: { cursor: 'selection', context: 'offline-duration-before-context', channel: 0 },
    });
    assert.notEqual(before.isError, true);
    assert.equal(before.structuredContent.nativeBitwigVerified, false);
    assert.equal(before.structuredContent.verificationScope, 'offline_in_memory_note_store_only');
    assert.deepEqual(before.structuredContent.data.notes, [targetNote, neighborNote, otherPitchNote]);

    const write = await session.client.callTool({
      name: 'bitwig_quantize_note_durations',
      arguments: {
        expectedScope,
        cursor: 'selection',
        context: 'offline-duration-before-context',
        channel: 0,
        notes: [{ step: targetNote.step, pitch: targetNote.pitch, expectedCurrent: noteProperties(targetNote) }],
        acknowledgeRelativeGrid: true,
        confirm: true,
        dryRun: false,
        divisionBeats: 0.25,
        rounding: 'nearest',
        ties: 'longer',
      },
    });
    assert.notEqual(write.isError, true);
    assert.equal(write.structuredContent.success, true);
    assert.equal(write.structuredContent.verified, true);
    assert.equal(write.structuredContent.state, 'TARGET_STATE_VERIFIED');
    assert.equal(write.structuredContent.executed, true);
    assert.equal(write.structuredContent.neighborReadbackVerified, true);
    assert.equal(write.structuredContent.durationQuantization.rounding, 'nearest');
    assert.equal(write.structuredContent.durationQuantization.ties, 'longer');
    assert.equal(write.structuredContent.receipts[0].nativeBitwigVerified, false);
    assert.equal(notes.get(key(targetNote)).duration, 0.75);
    assert.deepEqual(notes.get(key(neighborNote)), neighborNote, 'the same-pitch neighboring note remains unchanged');
    assert.deepEqual(notes.get(key(otherPitchNote)), otherPitchNote, 'the other pitch remains unchanged');

    const readback = await session.client.callTool({
      name: 'bitwig_get_notes',
      arguments: { cursor: 'selection', context: 'offline-duration-post-write-context', channel: 0 },
    });
    assert.notEqual(readback.isError, true);
    assert.equal(readback.structuredContent.nativeBitwigVerified, false);
    assert.equal(readback.structuredContent.verificationScope, 'offline_in_memory_note_store_only');
    assert.deepEqual(readback.structuredContent.data.notes, [
      { ...targetNote, duration: 0.75 },
      neighborNote,
      otherPitchNote,
    ]);
    assert.deepEqual(calls.map(command => command.op), [
      'notes',
      'notes',
      'notes',
      'moveNoteOnsets',
      'notes',
      'notes',
      'notes',
    ]);
    assert.equal(calls.filter(command => command.op === 'notes' && command.cells?.length === 128).length, 2,
      'the duration-specific bounded neighbor inventory runs before and after the synthetic write');
  } finally {
    await session.close();
  }
});
