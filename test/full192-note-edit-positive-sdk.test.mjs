import test from 'node:test';
import assert from 'node:assert/strict';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

test('bitwig_edit_notes updates one offline synthetic note and bitwig_get_notes independently reads the result through the MCP SDK', async () => {
  const initialNote = { channel: 0, step: 3, pitch: 64, velocity: 0.5, duration: 0.5 };
  const noteKey = note => `${note.channel}:${note.step}:${note.pitch}`;
  const noteStore = new Map([[noteKey(initialNote), structuredClone(initialNote)]]);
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
    async call(command) {
      calls.push(structuredClone(command));
      if (command.op === 'notes') {
        return syntheticReceipt({ notes: [...noteStore.values()].map(note => structuredClone(note)) });
      }
      if (command.op === 'editNotes') {
        for (const target of command.notes) {
          const key = `${target.channel ?? 0}:${target.step}:${target.pitch}`;
          const existing = noteStore.get(key);
          assert.ok(existing, 'the synthetic edit target exists');
          for (const [field, expected] of Object.entries(target.expectedCurrent)) {
            assert.deepEqual(existing[field], expected, `expectedCurrent matches ${field}`);
          }
          noteStore.set(key, { ...existing, ...target.changes });
        }
        return syntheticReceipt({ fixtureStateChanged: true, fixtureNoteCount: noteStore.size });
      }
      throw new Error(`Unexpected offline note operation: ${command.op}`);
    },
  });

  try {
    const readInput = { cursor: 'selection', context: 'selection-context', channel: 0 };
    const before = await session.client.callTool({ name: 'bitwig_get_notes', arguments: readInput });
    assert.notEqual(before.isError, true);
    assert.deepEqual(before.structuredContent.data.notes, [initialNote]);
    assert.equal(before.structuredContent.nativeBitwigVerified, false);

    const edit = await session.client.callTool({
      name: 'bitwig_edit_notes',
      arguments: {
        cursor: 'selection',
        context: 'selection-context',
        confirm: true,
        notes: [{
          step: 3,
          pitch: 64,
          expectedCurrent: { velocity: 0.5 },
          changes: { velocity: 0.75 },
        }],
      },
    });
    assert.notEqual(edit.isError, true);
    assert.equal(edit.structuredContent.state, 'OFFLINE_SYNTHETIC_ONLY');
    assert.equal(edit.structuredContent.verified, false);
    assert.equal(edit.structuredContent.executed, false);
    assert.equal(edit.structuredContent.data.fixtureStateChanged, true);
    assert.equal(edit.structuredContent.data.fixtureNoteCount, 1);

    const after = await session.client.callTool({ name: 'bitwig_get_notes', arguments: readInput });
    assert.notEqual(after.isError, true);
    assert.deepEqual(after.structuredContent.data.notes, [{ ...initialNote, velocity: 0.75 }]);
    assert.equal(after.structuredContent.nativeBitwigVerified, false);
    assert.deepEqual(calls.map(command => command.op), ['notes', 'editNotes', 'notes']);
    assert.deepEqual(noteStore.get(noteKey(initialNote)), { ...initialNote, velocity: 0.75 });
  } finally {
    await session.close();
  }
});
