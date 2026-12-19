import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const definitionsByName = new Map(definitions.map(definition => [definition.name, definition]));
const scope = {
  project: 'Offline Chord Progression Fixture',
  projectRootId: 'offline-chord-progression-root',
  extensionInstanceId: '00000000-0000-4000-8000-000000000192',
  buildId: 'f'.repeat(64),
};
const context = 'offline-chord-progression-grid-context';
const chords = [
  { step: 0, root: 60, intervals: [0, 4, 7], velocity: 100, durationBeats: 0.5 },
  { step: 4, root: 57, intervals: [0, 3, 7], inversion: 1, velocity: 100, durationBeats: 0.5 },
];
const expectedNotes = [
  { step: 0, pitch: 60 },
  { step: 0, pitch: 64 },
  { step: 0, pitch: 67 },
  { step: 4, pitch: 60 },
  { step: 4, pitch: 64 },
  { step: 4, pitch: 69 },
];
const pitches = [60, 64, 67, 69];
const cells = Array.from({ length: 5 }, (_, step) => pitches.map(pitch => ({ step, pitch }))).flat();
const keyOf = ({ channel = 0, step, pitch }) => `${channel}:${step}:${pitch}`;

function chordProgressionFixture() {
  const notes = new Map();
  const commands = [];
  const reads = [];
  const bridge = {
    // The handler consumes only synthetic binding metadata; there is no native bridge.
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
        const sampledCells = command.cells.map(cell => {
          const note = notes.get(keyOf({ channel: command.channel, ...cell }));
          return note
            ? structuredClone(note)
            : { ...cell, channel: command.channel, state: 'Empty' };
        });
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          nativeBitwigVerified: false,
          verificationScope: 'offline_in_memory_note_store_only',
          data: {
            context: command.context,
            cursor: command.cursor,
            notesReadbackVerified: true,
            contextUnchanged: true,
            matchingReadPasses: 2,
            grid: { scopeVerified: true, navigationExecutionUnknown: false },
            cells: sampledCells,
          },
        };
      }

      assert.equal(command.op, 'writeNotes');
      assert.equal(command.dryRun, false);
      assert.equal(command.requireGenerationGuards, true);
      assert.equal(command.context, context);
      assert.equal(command.confirm, true);
      assert.equal(command.expectedExtensionInstanceId, scope.extensionInstanceId);
      assert.deepEqual(
        command.notes.map(({ step, pitch, velocity, duration }) => ({ step, pitch, velocity, duration })),
        expectedNotes.map(note => ({ ...note, velocity: 100, duration: 0.5 })),
      );
      assert.equal(command.notes.length, expectedNotes.length);
      assert.ok(Array.isArray(command.preconditions) && command.preconditions.length >= 7,
        'the single write carries project and stopped-transport preconditions');
      assert.equal(notes.size, 0, 'all protected progression cells are empty before the synthetic write');
      for (const note of command.notes) {
        notes.set(keyOf(note), {
          ...structuredClone(note),
          state: 'NoteOn',
          velocity: note.velocity / 127,
          pressure: 0,
        });
      }
      return {
        success: true,
        verified: true,
        executed: true,
        executionUnknown: false,
        context: command.context,
        contextUnchanged: true,
        matchingReadTicks: 2,
        state: 'OFFLINE_SYNTHETIC_WRITE_ONLY',
        nativeBitwigVerified: false,
      };
    },
  };
  return { service, notes, commands, reads, bridge };
}

test('registered chord progression writes guarded synthetic voicings and a separate SDK getter reads every target and protected rest', async () => {
  const generate = definitionsByName.get('bitwig_generate_chord_progression');
  const getNotes = definitionsByName.get('bitwig_get_notes');
  assert.ok(generate, 'the registered Full192 chord-progression tool exists');
  assert.ok(getNotes, 'the registered Full192 note getter exists');

  const writeInput = z.object(generate.schema).strict().parse({
    expectedScope: scope,
    cursor: 'track',
    context,
    channel: 0,
    chords,
    acknowledgeRelativeGrid: true,
    confirm: true,
    dryRun: false,
  });
  const readInput = z.object(getNotes.schema).strict().parse({
    cursor: 'track',
    context,
    channel: 0,
    cells,
  });
  const fixture = chordProgressionFixture();
  const session = await connectOfflineMcpClient(fixture.service);

  try {
    const generated = await session.client.callTool({
      name: generate.name,
      arguments: writeInput,
    });
    assert.equal(generated.isError, false, JSON.stringify(generated.structuredContent));
    const receipt = generated.structuredContent;
    assert.equal(receipt.success, true);
    assert.equal(receipt.verified, true);
    assert.equal(receipt.executed, true);
    assert.equal(receipt.executionUnknown, false);
    assert.equal(receipt.state, 'TARGET_STATE_VERIFIED');
    assert.equal(receipt.persistenceVerified, false);
    assert.equal(receipt.audioVerified, false);
    assert.equal(receipt.absoluteCoordinatesVerified, false);
    assert.equal(receipt.stepSizeObserved, false);
    assert.deepEqual(
      receipt.plan.voicings.map(({ step, inversion, pitches: voicingPitches }) => ({ step, inversion, pitches: voicingPitches })),
      [
        { step: 0, inversion: 0, pitches: [60, 64, 67] },
        { step: 4, inversion: 1, pitches: [60, 64, 69] },
      ],
    );
    assert.deepEqual(receipt.plan.notes.map(({ step, pitch }) => ({ step, pitch })), expectedNotes);
    assert.equal(receipt.coverage.completeBefore, true);
    assert.equal(receipt.coverage.completeAfter, true);
    assert.equal(receipt.receipts[0].nativeBitwigVerified, false);

    const separateReadback = await session.client.callTool({
      name: getNotes.name,
      arguments: readInput,
    });
    assert.equal(separateReadback.isError, false, JSON.stringify(separateReadback.structuredContent));
    const returnedCells = separateReadback.structuredContent.data.cells;
    assert.equal(returnedCells.length, cells.length);
    assert.deepEqual(
      returnedCells.filter(cell => cell.state === 'NoteOn').map(({ step, pitch }) => ({ step, pitch })),
      expectedNotes,
    );
    assert.equal(
      returnedCells.filter(cell => cell.state === 'Empty').length,
      cells.length - expectedNotes.length,
      'all other cells across the protected progression span remain empty',
    );
    for (const cell of returnedCells.filter(cell => cell.state === 'NoteOn')) {
      assert.equal(cell.channel, 0);
      assert.ok(Math.abs(cell.velocity - 100 / 127) < 1e-6);
      assert.equal(cell.duration, 0.5);
    }
    assert.equal(fixture.commands.filter(command => command.op === 'writeNotes').length, 1);
    assert.equal(fixture.commands.filter(command => command.op === 'notes').length, 3,
      'two internal guarded samples plus the separate registered SDK getter ran');
    assert.equal(fixture.bridge.connected, true,
      'synthetic bridge metadata does not indicate a live Bitwig connection');
  } finally {
    await session.close();
  }
});
