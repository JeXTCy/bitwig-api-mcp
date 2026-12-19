import test from 'node:test';
import assert from 'node:assert/strict';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

test('bitwig_transform_notes moves one synthetic note and bitwig_get_notes independently reads it back', async () => {
  const initialNote = {
    channel: 0,
    step: 4,
    pitch: 60,
    state: 'NoteOn',
    velocity: 0.5,
    duration: 1,
    pressure: 0,
  };
  const key = note => `${note.channel}:${note.step}:${note.pitch}`;
  const notes = new Map([[key(initialNote), structuredClone(initialNote)]]);
  const calls = [];
  const syntheticReceipt = data => ({
    success: true,
    verified: false,
    executed: false,
    executionUnknown: false,
    state: 'OFFLINE_SYNTHETIC_ONLY',
    verificationScope: 'offline_in_memory_note_store_only',
    nativeBitwigVerified: false,
    data,
  });
  const session = await connectOfflineMcpClient({
    bridge: { connected: false, state: null },
    async call(command) {
      calls.push(structuredClone(command));
      if (command.op === 'notes') {
        assert.equal(command.context, 'offline-transform-post-write-context');
        assert.equal(command.cursor, 'selection');
        const sampled = [...notes.values()].map(note => structuredClone(note));
        return syntheticReceipt({
          context: command.context,
          cursor: command.cursor,
          notesReadbackVerified: false,
          contextUnchanged: true,
          matchingReadPasses: 1,
          notes: sampled.filter(note => note.state === 'NoteOn'),
        });
      }

      assert.equal(command.op, 'transformNotes');
      assert.equal(command.action, 'moveStep');
      assert.equal(command.cursor, 'selection');
      assert.equal(command.context, 'offline-transform-pre-write-context');
      assert.equal(command.confirm, true);
      assert.equal(command.dryRun, false);
      assert.deepEqual(command.notes, [{
        channel: 0,
        step: 4,
        pitch: 60,
        expectedCurrent: {
          state: 'NoteOn',
          velocity: 0.5,
          duration: 1,
          pressure: 0,
        },
        dx: 2,
        dy: 3,
      }]);

      const target = command.notes[0];
      const sourceKey = key(target);
      const source = notes.get(sourceKey);
      assert.ok(source, 'synthetic source note exists before the transform');
      assert.deepEqual(target.expectedCurrent, {
        state: source.state,
        velocity: source.velocity,
        duration: source.duration,
        pressure: source.pressure,
      }, 'the transform precondition matches every explicitly supplied field');
      notes.delete(sourceKey);
      const moved = { ...source, step: source.step + target.dx, pitch: source.pitch + target.dy };
      notes.set(key(moved), moved);
      return {
        success: true,
        verified: false,
        executed: false,
        executionUnknown: false,
        state: 'OFFLINE_SYNTHETIC_ONLY',
        verificationScope: 'offline_in_memory_note_store_only',
        nativeBitwigVerified: false,
      };
    },
  });

  try {
    const write = await session.client.callTool({
      name: 'bitwig_transform_notes',
      arguments: {
        cursor: 'selection',
        context: 'offline-transform-pre-write-context',
        confirm: true,
        dryRun: false,
        transform: {
          action: 'moveStep',
          notes: [{
            channel: 0,
            step: initialNote.step,
            pitch: initialNote.pitch,
            expectedCurrent: {
              state: initialNote.state,
              velocity: initialNote.velocity,
              duration: initialNote.duration,
              pressure: initialNote.pressure,
            },
            dx: 2,
            dy: 3,
          }],
        },
      },
    });
    assert.notEqual(write.isError, true, JSON.stringify(write.structuredContent ?? write));
    assert.equal(write.structuredContent.success, true);
    assert.equal(write.structuredContent.verified, false);
    assert.equal(write.structuredContent.nativeBitwigVerified, false);

    const readback = await session.client.callTool({
      name: 'bitwig_get_notes',
      arguments: {
        cursor: 'selection',
        context: 'offline-transform-post-write-context',
        channel: initialNote.channel,
      },
    });
    assert.notEqual(readback.isError, true);
    assert.equal(readback.structuredContent.nativeBitwigVerified, false);
    assert.equal(readback.structuredContent.verificationScope, 'offline_in_memory_note_store_only');
    assert.deepEqual(
      readback.structuredContent.data.notes.map(({ channel, step, pitch, velocity, duration, pressure }) => ({ channel, step, pitch, velocity, duration, pressure })),
      [{ channel: 0, step: 6, pitch: 63, velocity: 0.5, duration: 1, pressure: 0 }],
    );
    assert.deepEqual(calls.map(command => command.op), ['transformNotes', 'notes']);
  } finally {
    await session.close();
  }
});
