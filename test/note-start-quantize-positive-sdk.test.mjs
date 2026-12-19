import test from 'node:test';
import assert from 'node:assert/strict';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const expectedScope = {
  project: 'Offline Quantize Note Starts',
  projectRootId: 'offline-root-track',
  extensionInstanceId: '00000000-0000-4000-8000-000000000000',
  buildId: '0'.repeat(64),
};
const targetNote = {
  channel: 0,
  step: 3,
  pitch: 64,
  state: 'NoteOn',
  velocity: 0.6,
  duration: 0.75,
  pressure: 0,
};
const survivorNote = {
  channel: 0,
  step: 9,
  pitch: 64,
  state: 'NoteOn',
  velocity: 0.4,
  duration: 0.5,
  pressure: 0,
};
const key = note => `${note.channel}:${note.step}:${note.pitch}`;

function createFixture() {
  const notes = new Map([targetNote, survivorNote].map(note => [key(note), structuredClone(note)]));
  const calls = [];
  const reads = [];
  const values = {
    'project.getRootTrackGroup.channelId': expectedScope.projectRootId,
    'project.getRootTrackGroup.exists': true,
    'application.projectName': expectedScope.project,
    'transport.isPlaying': false,
    'transport.isArrangerRecordEnabled': false,
    'transport.isArrangerAutomationWriteEnabled': false,
    'transport.isClipLauncherAutomationWriteEnabled': false,
  };
  const bridge = {
    connected: true,
    compatible: true,
    state: {
      extensionInstanceId: expectedScope.extensionInstanceId,
      buildId: expectedScope.buildId,
    },
  };
  const service = {
    bridge,
    async read(path) {
      reads.push(path);
      assert.ok(Object.hasOwn(values, path), `unexpected synthetic guard read: ${path}`);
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
          ? command.cells.map(cell => notes.get(key({ channel: command.channel, ...cell }))
            ? structuredClone(notes.get(key({ channel: command.channel, ...cell })))
            : { ...cell, channel: command.channel, state: 'Empty' })
          : [...notes.values()].map(note => structuredClone(note));
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_READBACK',
          nativeBitwigVerified: false,
          verificationScope: 'offline_in_memory_note_store_only',
          data: {
            context: command.context,
            cursor: command.cursor,
            notesReadbackVerified: true,
            contextUnchanged: true,
            matchingReadPasses: 2,
            grid: {
              scopeVerified: true,
              navigationExecutionUnknown: false,
              coordinates: 'current_cursor_grid',
              windowSteps: 128,
              windowKeys: 128,
              revision: 1,
            },
            notes: sampled.filter(note => note.state === 'NoteOn')
              .sort((left, right) => left.step - right.step || left.pitch - right.pitch),
            ...(command.cells ? { cells: sampled } : {}),
          },
        };
      }

      assert.equal(command.op, 'moveNoteOnsets');
      assert.equal(command.action, 'moveStep');
      assert.equal(command.dryRun, false);
      assert.equal(command.confirm, true);
      assert.equal(command.requireGenerationGuards, true);
      assert.equal(command.expectedExtensionInstanceId, expectedScope.extensionInstanceId);
      assert.equal(command.notes.length, 1);
      for (const target of command.notes) {
        const sourceKey = `${target.channel}:${target.step}:${target.pitch}`;
        const source = notes.get(sourceKey);
        assert.ok(source, 'guarded synthetic source exists before the move');
        assert.deepEqual(target.expectedCurrent, source, 'the move is guarded by the full fresh source note');
        const moved = {
          ...source,
          step: source.step + target.dx,
          pitch: source.pitch + target.dy,
        };
        assert.equal(notes.has(key(moved)), false, 'the quantized destination is empty before the write');
        notes.delete(sourceKey);
        notes.set(key(moved), moved);
      }
      return {
        success: true,
        verified: true,
        executed: true,
        executionUnknown: false,
        state: 'OFFLINE_SYNTHETIC_WRITE_ONLY',
        context: 'offline-quantize-start-after-move',
        bindingContextStable: true,
        matchingReadTicks: 2,
        nativeBitwigVerified: false,
      };
    },
  };
  return { service, notes, calls, reads, bridge };
}

test('bitwig_quantize_note_starts moves one synthetic onset to its requested grid and bitwig_get_notes independently reads it back', async () => {
  const fixture = createFixture();
  const session = await connectOfflineMcpClient(fixture.service);

  try {
    const before = await session.client.callTool({
      name: 'bitwig_get_notes',
      arguments: { cursor: 'track', context: 'offline-quantize-start-before', channel: 0 },
    });
    assert.equal(before.isError, false);
    assert.equal(before.structuredContent.nativeBitwigVerified, false);
    assert.deepEqual(before.structuredContent.data.notes, [targetNote, survivorNote]);

    const write = await session.client.callTool({
      name: 'bitwig_quantize_note_starts',
      arguments: {
        expectedScope,
        cursor: 'track',
        context: 'offline-quantize-start-before',
        channel: 0,
        notes: [{
          step: targetNote.step,
          pitch: targetNote.pitch,
          expectedCurrent: {
            state: targetNote.state,
            velocity: targetNote.velocity,
            duration: targetNote.duration,
            pressure: targetNote.pressure,
          },
        }],
        acknowledgeRelativeGrid: true,
        confirm: true,
        dryRun: false,
        divisionSteps: 4,
        originStep: 0,
        rounding: 'nearest',
        ties: 'earlier',
      },
    });
    assert.equal(write.isError, false, JSON.stringify(write.structuredContent));
    assert.equal(write.structuredContent.success, true);
    assert.equal(write.structuredContent.verified, true);
    assert.equal(write.structuredContent.state, 'TARGET_STATE_VERIFIED');
    assert.equal(write.structuredContent.executed, true);
    assert.deepEqual(
      write.structuredContent.plan.map(({ step, nextStep, dx }) => [step, nextStep, dx]),
      [[3, 4, 1]],
    );
    assert.equal(write.structuredContent.receipts[0].nativeBitwigVerified, false);

    const readback = await session.client.callTool({
      name: 'bitwig_get_notes',
      arguments: { cursor: 'track', context: write.structuredContent.context, channel: 0 },
    });
    assert.equal(readback.isError, false);
    assert.equal(readback.structuredContent.nativeBitwigVerified, false);
    assert.equal(readback.structuredContent.verificationScope, 'offline_in_memory_note_store_only');
    assert.deepEqual(readback.structuredContent.data.notes, [
      { ...targetNote, step: 4 },
      survivorNote,
    ]);
    assert.deepEqual(fixture.notes.get(key(survivorNote)), survivorNote, 'the unselected same-pitch note stays unchanged');
    assert.equal(fixture.notes.has(key(targetNote)), false, 'the original source cell is empty after the move');
    assert.deepEqual(fixture.calls.filter(command => command.op === 'moveNoteOnsets').map(command => command.notes.length), [1]);
    assert.ok(fixture.reads.includes('project.getRootTrackGroup.channelId'));
    assert.ok(fixture.reads.includes('application.projectName'));
  } finally {
    await session.close();
  }
});
