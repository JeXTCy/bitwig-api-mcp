import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const tools = new Map(definitions.map(definition => [definition.name, definition]));
const cursor = 'track';
const channel = 0;
const step = 3;
const pitch = 64;
const context = 'synthetic-note-select-context';
const originalNote = {
  state: 'NoteOn',
  channel,
  step,
  pitch,
  velocity: 0.625,
  duration: 0.75,
  pressure: 0,
};

function cellSnapshot(note, selected) {
  return {
    ...structuredClone(note),
    selected,
    requestedCell: { step: note.step, pitch: note.pitch },
  };
}

function publicNoteFields(cell) {
  const { selected, requestedCell, ...note } = cell;
  return note;
}

test('registered bitwig_select_note selects one synthetic note and a separate bitwig_get_notes call reads it back', async () => {
  const selectNote = tools.get('bitwig_select_note');
  const getNotes = tools.get('bitwig_get_notes');
  assert.ok(selectNote, 'the Full192 registry contains bitwig_select_note');
  assert.ok(getNotes, 'the Full192 registry contains bitwig_get_notes');

  const selectionInput = z.object(selectNote.schema).parse({
    cursor,
    context,
    channel,
    step,
    pitch,
    expectedCurrent: false,
    clearCurrentSelection: false,
    confirm: true,
    allowUnverifiedSelectionOutsideTarget: true,
    dryRun: false,
  });
  const readInput = z.object(getNotes.schema).parse({
    cursor,
    context,
    channel,
    cells: [{ step, pitch }],
  });

  const calls = [];
  const noteStore = structuredClone(originalNote);
  let selected = false;
  const bridge = { connected: false, compatible: false, state: null };
  const service = {
    bridge,
    async call(command) {
      calls.push(structuredClone(command));
      if (command.op === 'notes') {
        assert.equal(command.cursor, cursor);
        assert.equal(command.context, context);
        assert.equal(command.channel, channel);
        assert.deepEqual(command.cells, [{ step, pitch }]);
        const cell = cellSnapshot(noteStore, selected);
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
            cellsPerPass: 1,
            cells: [cell],
            notes: cell.state === 'NoteOn' ? [structuredClone(cell)] : [],
            clipIdentityVerified: false,
            fullClipVerified: false,
          },
        };
      }

      if (command.op === 'noteSelection') {
        assert.equal(command.dryRun, false);
        assert.equal(command.cursor, cursor);
        assert.equal(command.context, context);
        assert.equal(command.channel, channel);
        assert.equal(command.step, step);
        assert.equal(command.pitch, pitch);
        assert.equal(command.expectedCurrent, false);
        assert.equal(command.clearCurrentSelection, false);
        assert.equal(command.confirm, true);
        assert.equal(command.allowUnverifiedSelectionOutsideTarget, true);
        assert.equal(selected, false, 'the explicit selected precondition must match the synthetic note state');

        const before = { selected, note: structuredClone(noteStore), context };
        selected = true;
        const actual = { selected, note: structuredClone(noteStore), context };
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_ONLY',
          cursor,
          channel,
          step,
          pitch,
          before,
          actual,
          nativeBitwigVerified: false,
          nativeUiSelectionVerified: false,
          selectionOutsideTargetVerified: false,
          fullEditorSelectionVerified: false,
          fullClipVerified: false,
          persistentClipIdentityVerified: false,
          audioVerified: false,
          noAutomaticRetry: true,
        };
      }

      assert.fail(`unexpected synthetic operation: ${command.op}`);
    },
  };
  const session = await connectOfflineMcpClient(service);

  try {
    const beforeResponse = await session.client.callTool({ name: getNotes.name, arguments: readInput });
    assert.equal(beforeResponse.isError, false, JSON.stringify(beforeResponse.structuredContent));
    assert.equal(beforeResponse.structuredContent.nativeBitwigVerified, false);
    assert.equal(beforeResponse.structuredContent.data.notesReadbackVerified, true);
    assert.equal(beforeResponse.structuredContent.data.cells.length, 1);
    const beforeCell = beforeResponse.structuredContent.data.cells[0];
    assert.equal(beforeCell.selected, false);
    assert.deepEqual(publicNoteFields(beforeCell), originalNote);

    const selectionResponse = await session.client.callTool({ name: selectNote.name, arguments: selectionInput });
    assert.equal(selectionResponse.isError, false, JSON.stringify(selectionResponse.structuredContent));
    const receipt = selectionResponse.structuredContent;
    assert.equal(receipt.success, true);
    assert.equal(receipt.verified, true);
    assert.equal(receipt.executed, true);
    assert.equal(receipt.executionUnknown, false);
    assert.equal(receipt.state, 'OFFLINE_SYNTHETIC_ONLY');
    assert.equal(receipt.before.selected, false);
    assert.equal(receipt.actual.selected, true);
    assert.deepEqual(receipt.actual.note, originalNote, 'selection leaves the synthetic note fields unchanged');
    assert.equal(receipt.nativeBitwigVerified, false);
    assert.equal(receipt.nativeUiSelectionVerified, false);
    assert.equal(receipt.selectionOutsideTargetVerified, false);
    assert.equal(receipt.fullEditorSelectionVerified, false);
    assert.equal(receipt.fullClipVerified, false);
    assert.equal(receipt.persistentClipIdentityVerified, false);
    assert.equal(receipt.audioVerified, false);
    assert.equal(receipt.noAutomaticRetry, true);

    const afterResponse = await session.client.callTool({ name: getNotes.name, arguments: readInput });
    assert.equal(afterResponse.isError, false, JSON.stringify(afterResponse.structuredContent));
    assert.equal(afterResponse.structuredContent.nativeBitwigVerified, false);
    assert.equal(afterResponse.structuredContent.data.notesReadbackVerified, true);
    assert.equal(afterResponse.structuredContent.data.context, context);
    const afterCell = afterResponse.structuredContent.data.cells[0];
    assert.equal(afterCell.selected, true, 'the separate registered getter reads the selected state');
    assert.deepEqual(publicNoteFields(afterCell), originalNote, 'the separate registered getter reads back unchanged note fields');
    assert.deepEqual(
      afterResponse.structuredContent.data.notes.map(publicNoteFields),
      [originalNote],
      'the NoteOn listing also preserves the same public note fields',
    );

    assert.deepEqual(calls.map(command => command.op), ['notes', 'noteSelection', 'notes']);
    assert.equal(calls.filter(command => command.op === 'noteSelection').length, 1,
      'exactly one registered selection command is dispatched');
    assert.deepEqual(calls[1], { op: 'noteSelection', ...selectionInput });
    assert.equal(bridge.connected, false, 'the MCP SDK path is synthetic and disconnected from Bitwig');
  } finally {
    await session.close();
  }
});
