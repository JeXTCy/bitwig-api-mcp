import test from 'node:test';
import assert from 'node:assert/strict';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

test('bitwig_delete_notes removes one synthetic note and bitwig_get_notes independently reads the survivors', async () => {
  const noteKey = note => `${note.channel}:${note.step}:${note.pitch}`;
  const target = { channel: 0, step: 3, pitch: 64, velocity: 0.5, duration: 0.5 };
  const survivor = { channel: 0, step: 7, pitch: 67, velocity: 0.75, duration: 1 };
  const noteStore = new Map([target, survivor].map(note => [noteKey(note), structuredClone(note)]));
  const calls = [];
  const session = await connectOfflineMcpClient({
    async call(command) {
      calls.push(structuredClone(command));
      if (command.op === 'notes') {
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_READBACK',
          nativeBitwigVerified: false,
          data: { notes: [...noteStore.values()].map(note => structuredClone(note)) },
        };
      }
      if (command.op === 'deleteNotes') {
        for (const request of command.notes) {
          const key = `${request.channel ?? 0}:${request.step}:${request.pitch}`;
          const existing = noteStore.get(key);
          assert.ok(existing, 'the synthetic delete target exists');
          for (const [field, expected] of Object.entries(request.expectedCurrent)) {
            assert.deepEqual(existing[field], expected, `expectedCurrent matches ${field}`);
          }
          noteStore.delete(key);
        }
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_ONLY',
          nativeBitwigVerified: false,
          fixtureStateChanged: true,
          fixtureNoteCount: noteStore.size,
        };
      }
      throw new Error(`Unexpected offline note operation: ${command.op}`);
    },
  });

  try {
    const readInput = { cursor: 'selection', context: 'selection-context', channel: 0 };
    const before = await session.client.callTool({ name: 'bitwig_get_notes', arguments: readInput });
    assert.equal(before.isError, false);
    assert.deepEqual(before.structuredContent.data.notes, [target, survivor]);
    assert.equal(before.structuredContent.nativeBitwigVerified, false);

    const deletion = await session.client.callTool({
      name: 'bitwig_delete_notes',
      arguments: {
        cursor: 'selection',
        context: 'selection-context',
        confirm: true,
        dryRun: false,
        notes: [{ step: target.step, pitch: target.pitch, expectedCurrent: { velocity: target.velocity } }],
      },
    });
    assert.equal(deletion.isError, false);
    assert.equal(deletion.structuredContent.success, true);
    assert.equal(deletion.structuredContent.executed, true);
    assert.equal(deletion.structuredContent.executionUnknown, false);
    assert.equal(deletion.structuredContent.fixtureStateChanged, true);
    assert.equal(deletion.structuredContent.fixtureNoteCount, 1);
    assert.equal(deletion.structuredContent.nativeBitwigVerified, false);

    const after = await session.client.callTool({ name: 'bitwig_get_notes', arguments: readInput });
    assert.equal(after.isError, false);
    assert.deepEqual(after.structuredContent.data.notes, [survivor]);
    assert.equal(after.structuredContent.nativeBitwigVerified, false);
    assert.deepEqual(calls.map(command => command.op), ['notes', 'deleteNotes', 'notes']);
    assert.equal(noteStore.has(noteKey(target)), false);
    assert.deepEqual(noteStore.get(noteKey(survivor)), survivor);
  } finally {
    await session.close();
  }
});
