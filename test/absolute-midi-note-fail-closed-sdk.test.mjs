import assert from 'node:assert/strict';
import test from 'node:test';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const project = 'Offline Absolute MIDI Note Test';
const rootId = 'synthetic-absolute-midi-note-root';
const extensionInstanceId = '123e4567-e89b-42d3-a456-426614174000';
const beforeContext = 'synthetic-pinned-track-grid-before';
const afterContext = 'synthetic-pinned-track-grid-after-key-origin';
const channel = 0;
const step = 7;
const midiNote = 72;
const velocity = 96;
const duration = 0.75;
const targetCell = { step, pitch: 0 };
const survivorCell = { step, pitch: 5 };
const survivor = {
  state: 'NoteOn', channel, step: survivorCell.step, pitch: survivorCell.pitch,
  velocity: 80 / 127, duration: 0.5, pressure: 0,
};
const writtenLocalCell = {
  state: 'NoteOn', channel, step, pitch: 0,
  velocity: velocity / 127, duration, pressure: 0,
};

const cellKey = cell => `${channel}:${cell.step}:${cell.pitch}`;

function localCellSnapshot(noteStore, cell) {
  const note = noteStore.get(cellKey(cell));
  return {
    ...(note ? structuredClone(note) : { state: 'Empty', channel, step: cell.step, pitch: cell.pitch }),
    selected: false,
    requestedCell: { ...cell },
  };
}

function noteGridReadback(noteStore, context, keyOriginAtY0) {
  const cells = [targetCell, survivorCell].map(cell => localCellSnapshot(noteStore, cell));
  const notes = cells.filter(cell => cell.state === 'NoteOn');
  return {
    success: true,
    verified: true,
    executed: false,
    state: 'TARGET_STATE_READ',
    verificationScope: 'public_note_getters_in_current_cursor_grid',
    data: {
      notes,
      cells,
      context,
      cursor: 'track',
      bindingRoot: 'cursorTrack',
      pinSupported: true,
      grid: {
        revision: keyOriginAtY0 === null ? 4 : 6,
        windowSteps: 128,
        windowKeys: 128,
        coordinates: 'current_cursor_grid',
        actualKnown: false,
        absoluteStepOffset: null,
        absoluteKeyOffset: null,
        absoluteCoordinatesVerified: false,
        keyOriginAtY0,
        keyOriginAttestedByDocumentedScrollCall: keyOriginAtY0,
        keyOriginIndependentlyRead: false,
        keyOriginSource: keyOriginAtY0 === null ? null : 'Clip.scrollToKey_returned_normally',
        stepBeatsObserved: false,
        navigationExecutionUnknown: false,
        scopeVerified: true,
      },
      windowSteps: 128,
      coordinates: 'current_cursor_grid',
      noteIdAvailable: false,
      matchingReadPasses: 2,
      contextUnchanged: true,
      notesReadbackVerified: true,
      atomic: false,
      maxCellsPerControllerTick: 2,
      readStartedAt: 1,
      readAt: 2,
      readScope: 'requested_cells',
      completeCursorWindow: false,
      cellsPerPass: 2,
    },
  };
}

test('registered absolute MIDI note dispatch remains fail-closed after a separate local-cell readback', async () => {
  const setTool = definitions.find(item => item.name === 'bitwig_set_absolute_midi_note');
  const getTool = definitions.find(item => item.name === 'bitwig_get_notes');
  assert.ok(setTool, 'the absolute MIDI note tool is registered');
  assert.ok(getTool, 'the registered public note-grid getter is available');

  const setArgs = z.object(setTool.schema).strict().parse({
    context: beforeContext,
    expectedExtensionInstanceId: extensionInstanceId,
    step,
    midiNote,
    channel,
    velocity,
    duration,
    confirm: true,
    dryRun: false,
  });
  const beforeReadArgs = z.object(getTool.schema).strict().parse({
    cursor: 'track',
    context: beforeContext,
    channel,
    cells: [targetCell, survivorCell],
  });

  const noteStore = new Map([[cellKey(survivorCell), structuredClone(survivor)]]);
  const commands = [];
  let absoluteWrites = 0;
  let getterCalls = 0;
  const service = {
    bridge: { connected: false, compatible: false, state: null },
    async call(command) {
      commands.push(structuredClone(command));

      if (command.op === 'notes') {
        getterCalls += 1;
        assert.equal(command.cursor, 'track');
        assert.equal(command.channel, channel);
        assert.deepEqual(command.cells, [targetCell, survivorCell]);
        const expectedContext = getterCalls === 1 ? beforeContext : afterContext;
        assert.equal(command.context, expectedContext, 'the separate getter uses its current pinned-grid context');
        return noteGridReadback(noteStore, expectedContext, getterCalls === 1 ? null : midiNote);
      }

      assert.equal(command.op, 'writeAbsoluteMidiNote');
      assert.deepEqual(command, { op: 'writeAbsoluteMidiNote', ...setArgs });
      assert.equal(command.expectedExtensionInstanceId, extensionInstanceId);
      assert.equal(command.step, step);
      assert.equal(command.midiNote, midiNote);
      assert.equal(command.channel, channel);
      assert.equal(command.confirm, true);
      assert.equal(command.dryRun, false);
      assert.equal(absoluteWrites, 0, 'the synthetic adapter permits exactly one absolute-note dispatch');
      assert.equal(noteStore.has(cellKey(targetCell)), false, 'the local y=0 target starts empty');
      assert.deepEqual(noteStore.get(cellKey(survivorCell)), survivor, 'the adjacent local-grid note starts intact');

      absoluteWrites += 1;
      noteStore.set(cellKey(targetCell), structuredClone(writtenLocalCell));
      return {
        success: false,
        verified: false,
        executed: true,
        state: 'ABSOLUTE_PITCH_VERIFICATION_UNAVAILABLE',
        midiNote,
        gridCoordinate: { step, pitch: 0 },
        actual: {
          ...structuredClone(writtenLocalCell),
          midiNote,
          midiNoteSource: 'requested_key_under_documented_scroll_contract',
          absolutePitchIndependentlyRead: false,
        },
        absolutePitchContractMatched: true,
        absolutePitchIndependentlyRead: false,
        localCellReadbackVerified: true,
        error: {
          code: 'VERIFICATION_UNAVAILABLE',
          message: 'Lokale Notenzelle bestätigt; absolute Tonhöhe nicht unabhängig ausgelesen.',
          solution: 'Zielzustand unabhängig über Bitwig prüfen; kein automatischer Retry oder Rollback.',
        },
        keyOriginEvidence: {
          method: 'Clip.scrollToKey',
          midiNoteAtY0: midiNote,
          invocationReturned: true,
          reanchoredAfterWrite: true,
          originRevision: 6,
          independentlyRead: false,
        },
        matchingReadTicks: 2,
        context: afterContext,
        verificationSource: 'pinned_track_scope_plus_key_origin_plus_two_later_public_NoteStep_getters',
        independentCursorVerified: false,
        persistenceVerified: false,
        audioVerified: false,
        noAutomaticRetry: true,
      };
    },
  };

  const session = await connectOfflineMcpClient(service);
  let before;
  let dispatched;
  let readback;
  try {
    before = await session.client.callTool({ name: getTool.name, arguments: beforeReadArgs });
    assert.equal(before.isError, false, JSON.stringify(before.structuredContent));
    assert.equal(before.structuredContent.success, true);
    assert.equal(before.structuredContent.verified, true);
    assert.equal(before.structuredContent.executed, false);
    assert.equal(before.structuredContent.data.context, beforeContext);
    assert.equal(before.structuredContent.data.grid.absoluteCoordinatesVerified, false);
    assert.equal(before.structuredContent.data.cells[0].state, 'Empty');
    assert.deepEqual(before.structuredContent.data.cells[1], {
      ...survivor,
      selected: false,
      requestedCell: survivorCell,
    });

    dispatched = await session.client.callTool({ name: setTool.name, arguments: setArgs });
    assert.equal(dispatched.isError, true, 'MCP must preserve the operation’s success=false limitation receipt');

    const receipt = dispatched.structuredContent;
    assert.equal(receipt.success, false);
    assert.equal(receipt.verified, false);
    assert.equal(receipt.executed, true);
    assert.equal(receipt.state, 'ABSOLUTE_PITCH_VERIFICATION_UNAVAILABLE');
    assert.equal(receipt.absolutePitchContractMatched, true);
    assert.equal(receipt.absolutePitchIndependentlyRead, false);
    assert.equal(receipt.localCellReadbackVerified, true);
    assert.equal(receipt.actual.pitch, 0);
    assert.equal(receipt.actual.midiNote, midiNote);
    assert.equal(receipt.actual.midiNoteSource, 'requested_key_under_documented_scroll_contract');
    assert.equal(receipt.actual.absolutePitchIndependentlyRead, false);
    assert.equal(receipt.error.code, 'VERIFICATION_UNAVAILABLE');
    assert.equal(receipt.keyOriginEvidence.independentlyRead, false);
    assert.equal(receipt.independentCursorVerified, false);
    assert.equal(receipt.persistenceVerified, false);
    assert.equal(receipt.audioVerified, false);
    assert.equal(receipt.noAutomaticRetry, true);

    const afterReadArgs = z.object(getTool.schema).strict().parse({
      cursor: 'track',
      context: receipt.context,
      channel,
      cells: [targetCell, survivorCell],
    });
    readback = await session.client.callTool({ name: getTool.name, arguments: afterReadArgs });
    assert.equal(readback.isError, false, JSON.stringify(readback.structuredContent));
  } finally {
    await session.close();
  }

  const data = readback.structuredContent.data;
  assert.equal(readback.structuredContent.success, true);
  assert.equal(readback.structuredContent.verified, true);
  assert.equal(readback.structuredContent.executed, false);
  assert.equal(data.context, afterContext);
  assert.equal(data.readScope, 'requested_cells');
  assert.equal(data.completeCursorWindow, false);
  assert.equal(data.grid.coordinates, 'current_cursor_grid');
  assert.equal(data.grid.keyOriginAtY0, midiNote);
  assert.equal(data.grid.keyOriginAttestedByDocumentedScrollCall, midiNote);
  assert.equal(data.grid.keyOriginIndependentlyRead, false);
  assert.equal(data.grid.absoluteCoordinatesVerified, false);
  assert.equal(data.cells[0].state, 'NoteOn');
  assert.equal(data.cells[0].pitch, 0, 'the independent getter reports only the current local y=0 coordinate');
  assert.equal(Object.hasOwn(data.cells[0], 'midiNote'), false, 'the getter does not fabricate an absolute-pitch field');
  assert.equal(data.cells[0].velocity, velocity / 127);
  assert.equal(data.cells[0].duration, duration);
  assert.deepEqual(data.cells[1], {
    ...survivor,
    selected: false,
    requestedCell: survivorCell,
  }, 'the independent getter reads the neighboring local-grid note unchanged');
  assert.equal(commands.filter(command => command.op === 'writeAbsoluteMidiNote').length, 1);
  assert.deepEqual(commands.map(command => command.op), ['notes', 'writeAbsoluteMidiNote', 'notes']);
  assert.equal(absoluteWrites, 1);
  assert.equal(getterCalls, 2);
  assert.equal(service.bridge.connected, false);
});
