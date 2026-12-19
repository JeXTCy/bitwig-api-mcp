import test from 'node:test';
import assert from 'node:assert/strict';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

test('bitwig_apply_note_swing shifts an eligible synthetic offbeat and a separate SDK getter confirms the full note inventory', async () => {
  const expectedScope = {
    project: 'Offline Note Swing',
    projectRootId: 'offline-root-track',
    extensionInstanceId: '00000000-0000-4000-8000-000000000000',
    buildId: '0'.repeat(64),
  };
  const initialNotes = [
    { channel: 0, step: 2, pitch: 60, state: 'NoteOn', velocity: 0.6, duration: 0.5, pressure: 0 },
    { channel: 0, step: 5, pitch: 64, state: 'NoteOn', velocity: 0.4, duration: 0.75, pressure: 0 },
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
      assert.ok(Object.hasOwn(values, path), `expected synthetic guard read: ${path}`);
      return {
        success: true,
        verified: true,
        executed: false,
        executionUnknown: false,
        value: values[path],
        context: `offline-read:${path}`,
        observedRevision: 1,
        nativeBitwigVerified: false,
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

      assert.equal(command.op, 'moveNoteOnsets');
      assert.equal(command.action, 'moveStep');
      assert.equal(command.cursor, 'selection');
      assert.equal(command.context, 'offline-swing-pre-write-context');
      assert.equal(command.confirm, true);
      assert.equal(command.dryRun, false);
      assert.equal(command.requireGenerationGuards, true);
      assert.equal(command.expectedExtensionInstanceId, expectedScope.extensionInstanceId);
      assert.equal(command.notes.length, 1);
      const target = command.notes[0];
      assert.equal(target.step, 2);
      assert.equal(target.pitch, 60);
      assert.equal(target.dx, 1, 'the step-2 note is on the exact offbeat half of a four-step pair');
      assert.equal(target.expectedCurrent.duration, 0.5);
      const sourceKey = key(target);
      const prior = notes.get(sourceKey);
      assert.deepEqual(target.expectedCurrent, prior, 'the synthetic move carries the complete source guard');
      notes.delete(sourceKey);
      notes.set(key({ ...prior, step: prior.step + target.dx }), { ...prior, step: prior.step + target.dx });
      return {
        success: true,
        verified: true,
        executed: true,
        executionUnknown: false,
        state: 'OFFLINE_SYNTHETIC_WRITE_ONLY',
        context: 'offline-swing-post-write-context',
        bindingContextStable: true,
        matchingReadTicks: 2,
        nativeBitwigVerified: false,
      };
    },
  });

  try {
    const write = await session.client.callTool({
      name: 'bitwig_apply_note_swing',
      arguments: {
        expectedScope,
        cursor: 'selection',
        context: 'offline-swing-pre-write-context',
        channel: 0,
        notes: [{ step: 2, pitch: 60, expectedCurrent: initialNotes[0] }],
        acknowledgeRelativeGrid: true,
        pairSteps: 4,
        delaySteps: 1,
        originStep: 0,
        confirm: true,
        dryRun: false,
      },
    });
    assert.notEqual(write.isError, true);
    assert.equal(write.structuredContent.success, true);
    assert.equal(write.structuredContent.verified, true);
    assert.equal(write.structuredContent.state, 'TARGET_STATE_VERIFIED');
    assert.equal(write.structuredContent.audioVerified, false);
    assert.equal(write.structuredContent.receipts[0].nativeBitwigVerified, false);
    assert.deepEqual(write.structuredContent.plan.map(({ step, nextStep, dx }) => [step, nextStep, dx]), [[2, 3, 1]]);
    assert.equal(notes.has('0:2:60'), false, 'the old synthetic onset cell is empty after the move');
    assert.equal(notes.has('0:3:60'), true, 'the target synthetic onset cell contains the moved note');

    const readback = await session.client.callTool({
      name: 'bitwig_get_notes',
      arguments: { cursor: 'selection', context: 'offline-swing-post-write-context', channel: 0 },
    });
    assert.notEqual(readback.isError, true);
    assert.equal(readback.structuredContent.nativeBitwigVerified, false);
    assert.equal(readback.structuredContent.verificationScope, 'offline_in_memory_note_store_only');
    assert.deepEqual(
      readback.structuredContent.data.notes
        .map(({ step, pitch, velocity, duration, pressure }) => ({ step, pitch, velocity, duration, pressure }))
        .sort((a, b) => a.step - b.step || a.pitch - b.pitch),
      [
        { step: 3, pitch: 60, velocity: 0.6, duration: 0.5, pressure: 0 },
        { step: 5, pitch: 64, velocity: 0.4, duration: 0.75, pressure: 0 },
      ],
    );
    assert.deepEqual(calls.map(command => command.op), ['notes', 'moveNoteOnsets', 'notes', 'notes']);
  } finally {
    await session.close();
  }
});
