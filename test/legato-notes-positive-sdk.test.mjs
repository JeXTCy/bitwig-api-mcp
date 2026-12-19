import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const tools = new Map(definitions.map(definition => [definition.name, definition]));
const scope = {
  project: 'Offline Legato Notes Fixture',
  projectRootId: 'offline-legato-root',
  extensionInstanceId: '00000000-0000-4000-8000-000000000192',
  buildId: 'b'.repeat(64),
};
const context = 'offline-legato-note-grid-context';
const channel = 0;
const stepSizeBeats = 0.25;
const gapBeats = 0.125;
const pitches = [60, 64];
const readCells = pitches.flatMap(pitch =>
  Array.from({ length: 128 }, (_, step) => ({ step, pitch })),
);
const keyOf = ({ channel: noteChannel, step, pitch }) => `${noteChannel}:${step}:${pitch}`;
const pitchStepOrder = (a, b) => a.pitch - b.pitch || a.step - b.step;

const initialNotes = [
  { channel, step: 0, pitch: 60, state: 'NoteOn', velocity: 0.7, duration: 0.25, pressure: 0 },
  { channel, step: 2, pitch: 64, state: 'NoteOn', velocity: 0.6, duration: 0.25, pressure: 0 },
  { channel, step: 4, pitch: 60, state: 'NoteOn', velocity: 0.8, duration: 0.25, pressure: 0 },
  { channel, step: 8, pitch: 60, state: 'NoteOn', velocity: 0.5, duration: 0.25, pressure: 0 },
  { channel, step: 11, pitch: 60, state: 'NoteOn', velocity: 0.4, duration: 0.25, pressure: 0 },
];
const targetNotes = initialNotes.slice(0, 4);

function cellState(notes, { step, pitch }) {
  const samePitch = notes.filter(note => note.channel === channel && note.pitch === pitch);
  const onset = samePitch.find(note => note.step === step);
  if (onset) return structuredClone(onset);

  const sustained = samePitch.some(note =>
    note.step < step && (step - note.step) * stepSizeBeats < note.duration,
  );
  return { channel, step, pitch, state: sustained ? 'NoteSustain' : 'Empty' };
}

function createLegatoFixture() {
  const noteStore = new Map(initialNotes.map(note => [keyOf(note), structuredClone(note)]));
  const commands = [];
  const reads = [];
  const bridge = {
    // Synthetic protocol metadata consumed by handler guards; there is no Bitwig connection.
    connected: true,
    compatible: true,
    state: {
      extensionInstanceId: scope.extensionInstanceId,
      buildId: scope.buildId,
    },
  };
  const values = {
    'project.getRootTrackGroup.channelId': scope.projectRootId,
    'project.getRootTrackGroup.exists': true,
    'application.projectName': scope.project,
    'transport.isPlaying': false,
    'transport.isArrangerRecordEnabled': false,
    'transport.isArrangerAutomationWriteEnabled': false,
    'transport.isClipLauncherAutomationWriteEnabled': false,
  };
  const service = {
    bridge,
    commands,
    reads,
    async read(path) {
      assert.ok(Object.hasOwn(values, path), `unexpected synthetic guard read: ${path}`);
      reads.push(path);
      return {
        success: true,
        verified: true,
        executed: false,
        executionUnknown: false,
        value: values[path],
        context: `fixture-read:${path}`,
        observedRevision: 1,
        nativeBitwigVerified: false,
      };
    },
    async call(command) {
      commands.push(structuredClone(command));
      if (command.op === 'notes') {
        const sampledCells = command.cells.map(cell => cellState([...noteStore.values()], {
          ...cell,
          channel: command.channel,
        }));
        const data = {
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
          windowSteps: 128,
          readScope: 'requested_cells',
          cellsPerPass: command.cells.length,
          cells: sampledCells,
          notes: sampledCells.filter(cell => cell.state === 'NoteOn'),
        };
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_READBACK',
          nativeBitwigVerified: false,
          data,
        };
      }

      if (command.op === 'editNotes') {
        assert.equal(command.dryRun, false);
        assert.equal(command.confirm, true);
        assert.equal(command.context, context);
        assert.equal(command.expectedExtensionInstanceId, scope.extensionInstanceId);
        assert.equal(command.notes.length, targetNotes.length);
        for (const request of command.notes) {
          const key = `${request.channel}:${request.step}:${request.pitch}`;
          const existing = noteStore.get(key);
          assert.ok(existing, `guarded synthetic edit target exists: ${key}`);
          assert.deepEqual(request.expectedCurrent, existing, `expectedCurrent guards every field for ${key}`);
          noteStore.set(key, { ...existing, ...request.changes });
        }
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_ONLY',
          nativeBitwigVerified: false,
        };
      }

      throw new Error(`Unexpected synthetic legato operation: ${command.op}`);
    },
  };
  return { service, noteStore, commands, reads, bridge };
}

test('registered bitwig_legato_notes updates guarded synthetic durations and a separate bitwig_get_notes readback preserves all cells and survivors', async () => {
  const legato = tools.get('bitwig_legato_notes');
  const getNotes = tools.get('bitwig_get_notes');
  assert.ok(legato, 'the Full192 registry contains bitwig_legato_notes');
  assert.ok(getNotes, 'the Full192 registry contains bitwig_get_notes');

  const legatoInput = z.object(legato.schema).strict().parse({
    expectedScope: scope,
    cursor: 'track',
    context,
    channel,
    notes: targetNotes.map(({ step, pitch, ...expectedCurrent }) => ({ step, pitch, expectedCurrent })),
    stepSizeBeats,
    acknowledgeRelativeGrid: true,
    voice: 'channel',
    gapBeats,
    lastNoteLengthBeats: 0.625,
    confirm: true,
    dryRun: false,
  });
  const readInput = z.object(getNotes.schema).strict().parse({
    cursor: 'track',
    context,
    channel,
    cells: readCells,
  });
  const fixture = createLegatoFixture();
  const session = await connectOfflineMcpClient(fixture.service);

  try {
    const before = await session.client.callTool({ name: getNotes.name, arguments: readInput });
    assert.equal(before.isError, false, JSON.stringify(before.structuredContent));
    assert.equal(before.structuredContent.nativeBitwigVerified, false);
    assert.equal(before.structuredContent.data.cells.length, readCells.length);
    assert.deepEqual(
      before.structuredContent.data.notes,
      initialNotes.filter(note => pitches.includes(note.pitch)).sort(pitchStepOrder),
    );

    const result = await session.client.callTool({ name: legato.name, arguments: legatoInput });
    assert.equal(result.isError, false, JSON.stringify(result.structuredContent));
    const receipt = result.structuredContent;
    assert.equal(receipt.success, true);
    assert.equal(receipt.verified, true);
    assert.equal(receipt.executed, true);
    assert.equal(receipt.executionUnknown, false);
    assert.equal(receipt.state, 'TARGET_STATE_VERIFIED');
    assert.equal(receipt.persistenceVerified, false);
    assert.equal(receipt.absoluteCoordinatesVerified, false);
    assert.equal(receipt.stepSizeObserved, false);
    assert.equal(receipt.receipts[0].state, 'OFFLINE_SYNTHETIC_ONLY');
    assert.equal(receipt.receipts[0].nativeBitwigVerified, false);
    assert.deepEqual(
      receipt.plan.map(({ step, pitch, changes }) => [step, pitch, changes.duration]),
      [[0, 60, 0.375], [2, 64, 0.375], [4, 60, 0.875], [8, 60, 0.625]],
    );
    assert.deepEqual(receipt.previous, targetNotes);
    assert.deepEqual(receipt.actual, [
      { ...targetNotes[0], duration: 0.375 },
      { ...targetNotes[1], duration: 0.375 },
      { ...targetNotes[2], duration: 0.875 },
      { ...targetNotes[3], duration: 0.625 },
    ]);
    assert.equal(receipt.neighborReadbackVerified, true);
    assert.equal(receipt.durationNeighborCoverage.cellsPerPass, 256);
    assert.equal(receipt.durationNeighborCoverage.fullClipVerified, false);

    const edit = fixture.commands.find(command => command.op === 'editNotes');
    assert.ok(edit, 'the registered handler reached the synthetic guarded edit operation');
    assert.deepEqual(
      edit.notes.map(({ channel: noteChannel, step, pitch }) => ({ channel: noteChannel, step, pitch })),
      targetNotes.map(({ channel: noteChannel, step, pitch }) => ({ channel: noteChannel, step, pitch })),
    );
    assert.deepEqual(
      edit.notes.map(({ expectedCurrent }) => expectedCurrent),
      targetNotes,
      'each setter request carries the complete freshly read current note as its guard',
    );
    assert.deepEqual(
      fixture.commands.filter(command => command.op === 'editNotes').length,
      1,
      'the legato handler sends one synthetic edit batch',
    );

    const after = await session.client.callTool({ name: getNotes.name, arguments: readInput });
    assert.equal(after.isError, false, JSON.stringify(after.structuredContent));
    assert.equal(after.structuredContent.nativeBitwigVerified, false);
    const actualCells = after.structuredContent.data.cells;
    const expectedNotes = [
      { ...initialNotes[0], duration: 0.375 },
      { ...initialNotes[1], duration: 0.375 },
      { ...initialNotes[2], duration: 0.875 },
      { ...initialNotes[3], duration: 0.625 },
      initialNotes[4],
    ];
    const expectedCells = readCells.map(cell => cellState(expectedNotes, { ...cell, channel }));
    assert.equal(actualCells.length, readCells.length, 'the separate registered getter returns both complete 128-step pitch rows');
    assert.deepEqual(actualCells, expectedCells, 'the separate getter confirms targets, NoteSustain cells, empty cells, and unchanged survivor');
    assert.deepEqual(
      after.structuredContent.data.notes,
      [...expectedNotes].sort(pitchStepOrder),
      'the separate getter returns every NoteOn, including the unselected survivor',
    );
    assert.deepEqual(fixture.noteStore.get(keyOf(initialNotes[4])), initialNotes[4], 'the unselected same-pitch survivor stays unchanged');
    assert.deepEqual(
      fixture.commands.map(command => command.op),
      ['notes', 'notes', 'notes', 'editNotes', 'notes', 'notes', 'notes'],
      'a separate SDK getter follows the registered mutation and its internal guarded readbacks',
    );
    assert.equal(fixture.bridge.connected, true,
      'the handler consumed mocked fixture metadata only; this is not a live Bitwig connection');
  } finally {
    await session.close();
  }
});
