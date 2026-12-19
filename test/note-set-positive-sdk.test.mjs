import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const tools = new Map(definitions.map(definition => [definition.name, definition]));
const cursor = 'track';
const context = 'synthetic-note-set-context';
const channel = 0;
const targetCell = { step: 3, pitch: 64 };
const neighborCell = { step: 7, pitch: 64 };
const neighborNote = {
  state: 'NoteOn', channel, step: neighborCell.step, pitch: neighborCell.pitch,
  velocity: 72 / 127, duration: 0.25, pressure: 0,
};
const requestedNote = {
  channel, step: targetCell.step, pitch: targetCell.pitch, velocity: 96, duration: 0.5,
};
const actualRequestedNote = {
  state: 'NoteOn', channel, step: targetCell.step, pitch: targetCell.pitch,
  velocity: requestedNote.velocity / 127, duration: requestedNote.duration, pressure: 0,
};

const keyOf = ({ channel: noteChannel, step, pitch }) => `${noteChannel}:${step}:${pitch}`;

function publicNoteFields(cell) {
  const { selected, requestedCell, ...note } = cell;
  return note;
}

function cellSnapshot(noteStore, { step, pitch }, requestedChannel) {
  const note = noteStore.get(keyOf({ channel: requestedChannel, step, pitch }));
  return {
    ...(note ? structuredClone(note) : { state: 'Empty', channel: requestedChannel, step, pitch }),
    selected: false,
    requestedCell: { step, pitch },
  };
}

test('registered bitwig_set_notes writes one synthetic note and bitwig_get_notes independently reads it with neighbors and fields preserved', async () => {
  const setNotes = tools.get('bitwig_set_notes');
  const getNotes = tools.get('bitwig_get_notes');
  assert.ok(setNotes, 'the Full192 registry contains bitwig_set_notes');
  assert.ok(getNotes, 'the Full192 registry contains bitwig_get_notes');

  const writeInput = z.object(setNotes.schema).parse({
    cursor,
    context,
    confirm: true,
    dryRun: false,
    notes: [requestedNote],
  });
  const readInput = z.object(getNotes.schema).parse({
    cursor,
    context,
    channel,
    cells: [targetCell, neighborCell],
  });

  const calls = [];
  const noteStore = new Map([[keyOf(neighborNote), structuredClone(neighborNote)]]);
  let writeCalls = 0;
  const bridge = { connected: false, compatible: false, state: null };
  const service = {
    bridge,
    async call(command) {
      calls.push(structuredClone(command));

      if (command.op === 'notes') {
        assert.equal(command.cursor, cursor);
        assert.equal(command.context, context);
        assert.equal(command.channel, channel);
        assert.deepEqual(command.cells, [targetCell, neighborCell]);
        const cells = command.cells.map(cell => cellSnapshot(noteStore, cell, command.channel));
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_READBACK',
          nativeBitwigVerified: false,
          data: {
            cursor,
            context,
            notesReadbackVerified: true,
            contextUnchanged: true,
            matchingReadPasses: 2,
            grid: { scopeVerified: true, navigationExecutionUnknown: false },
            readScope: 'requested_cells',
            cellsPerPass: cells.length,
            cells,
            notes: cells.filter(cell => cell.state === 'NoteOn').map(cell => structuredClone(cell)),
            clipIdentityVerified: false,
            fullClipVerified: false,
          },
        };
      }

      if (command.op === 'writeNotes') {
        assert.equal(command.cursor, cursor);
        assert.equal(command.context, context);
        assert.equal(command.confirm, true);
        assert.equal(command.dryRun, false);
        assert.equal(command.notes.length, 1, 'the synthetic mutation must add exactly one note');
        assert.deepEqual(command.notes, [requestedNote]);
        assert.equal(writeCalls, 0, 'the synthetic store accepts one write command only');
        assert.equal(noteStore.has(keyOf({ channel, ...targetCell })), false,
          'the requested cell must be empty before the write');
        assert.deepEqual(noteStore.get(keyOf(neighborNote)), neighborNote,
          'the neighboring note must match its pre-write state');

        writeCalls += 1;
        noteStore.set(keyOf(requestedNote), structuredClone(actualRequestedNote));
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_ONLY',
          context,
          syntheticNoteCount: noteStore.size,
          nativeBitwigVerified: false,
          audioVerified: false,
          persistenceVerified: false,
          noAutomaticRetry: true,
        };
      }

      assert.fail(`unexpected synthetic note operation: ${command.op}`);
    },
  };
  const session = await connectOfflineMcpClient(service);

  try {
    const beforeResponse = await session.client.callTool({ name: getNotes.name, arguments: readInput });
    assert.equal(beforeResponse.isError, false, JSON.stringify(beforeResponse.structuredContent));
    assert.equal(beforeResponse.structuredContent.nativeBitwigVerified, false);
    assert.equal(beforeResponse.structuredContent.data.notesReadbackVerified, true);
    const beforeCells = beforeResponse.structuredContent.data.cells;
    assert.equal(beforeCells.length, 2);
    assert.equal(beforeCells[0].state, 'Empty', 'the target cell must be empty before the write');
    assert.equal(beforeCells[1].state, 'NoteOn', 'the neighbor must exist before the write');
    assert.deepEqual(publicNoteFields(beforeCells[1]), neighborNote);

    const writeResponse = await session.client.callTool({ name: setNotes.name, arguments: writeInput });
    assert.equal(writeResponse.isError, false, JSON.stringify(writeResponse.structuredContent));
    const receipt = writeResponse.structuredContent;
    assert.equal(receipt.state, 'OFFLINE_SYNTHETIC_ONLY');
    assert.equal(receipt.success, true);
    assert.equal(receipt.verified, true);
    assert.equal(receipt.executed, true);
    assert.equal(receipt.executionUnknown, false);
    assert.equal(receipt.context, context);
    assert.equal(receipt.syntheticNoteCount, 2);
    assert.equal(receipt.nativeBitwigVerified, false);
    assert.equal(receipt.audioVerified, false);
    assert.equal(receipt.persistenceVerified, false);
    assert.equal(receipt.noAutomaticRetry, true);

    const afterResponse = await session.client.callTool({ name: getNotes.name, arguments: readInput });
    assert.equal(afterResponse.isError, false, JSON.stringify(afterResponse.structuredContent));
    assert.equal(afterResponse.structuredContent.nativeBitwigVerified, false);
    const afterData = afterResponse.structuredContent.data;
    assert.equal(afterData.notesReadbackVerified, true);
    assert.equal(afterData.contextUnchanged, true);
    assert.equal(afterData.context, context, 'the separate getter must remain in the bound synthetic context');
    assert.equal(afterData.cells.length, 2);
    assert.deepEqual(publicNoteFields(afterData.cells[0]), actualRequestedNote,
      'the separate getter must read back the requested note fields');
    assert.deepEqual(publicNoteFields(afterData.cells[1]), neighborNote,
      'the separate getter must confirm the neighboring note was unchanged');
    assert.deepEqual(
      afterData.notes.map(publicNoteFields),
      [actualRequestedNote, neighborNote],
      'the NoteOn listing must contain the one new note and the unchanged neighbor',
    );

    assert.deepEqual(calls.map(command => command.op), ['notes', 'writeNotes', 'notes']);
    assert.equal(calls.filter(command => command.op === 'writeNotes').length, 1,
      'exactly one registered note-write command is dispatched');
    assert.deepEqual(calls[1], { op: 'writeNotes', ...writeInput });
    assert.equal(writeCalls, 1);
    assert.equal(noteStore.size, 2, 'the synthetic store contains exactly the new note and the original neighbor');
    assert.equal(bridge.connected, false, 'the MCP SDK fixture is disconnected from Bitwig');
  } finally {
    await session.close();
  }
});
