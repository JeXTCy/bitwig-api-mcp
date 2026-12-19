import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const definitionsByName = new Map(definitions.map(definition => [definition.name, definition]));
const scope = {
  project: 'Offline Arpeggio Notes Fixture',
  projectRootId: 'offline-arpeggio-root',
  extensionInstanceId: '00000000-0000-4000-8000-000000000192',
  buildId: 'e'.repeat(64),
};
const context = 'offline-arpeggio-note-grid-context';
const expectedNotes = [
  { step: 1, pitch: 60 },
  { step: 3, pitch: 64 },
  { step: 5, pitch: 67 },
  { step: 7, pitch: 64 },
  { step: 9, pitch: 60 },
  { step: 11, pitch: 64 },
];
const pitches = [60, 64, 67];
const cells = Array.from({ length: 12 }, (_, step) => pitches.map(pitch => ({ step, pitch }))).flat();
const keyOf = ({ channel = 0, step, pitch }) => `${channel}:${step}:${pitch}`;

function arpeggioFixture() {
  const state = new Map();
  const commands = [];
  const reads = [];
  const bridge = {
    // Handler scope metadata is synthetic and does not represent a live extension.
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
          const stored = state.get(keyOf({ channel: command.channel, ...cell }));
          return stored
            ? structuredClone(stored)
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
      assert.deepEqual(command.notes.map(({ step, pitch, velocity, duration }) => ({ step, pitch, velocity, duration })),
        expectedNotes.map(note => ({ ...note, velocity: 96, duration: 0.125 })));
      assert.equal(command.notes.length, expectedNotes.length);
      assert.ok(Array.isArray(command.preconditions) && command.preconditions.length >= 7,
        'the write carries project and stopped-transport preconditions');
      for (const cell of command.cells ?? []) {
        assert.equal(state.has(keyOf({ channel: command.channel, ...cell })), false,
          'all protected arpeggio-span cells are empty before the synthetic write');
      }
      for (const note of command.notes) {
        state.set(keyOf(note), {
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
        context,
        contextUnchanged: true,
        matchingReadTicks: 2,
        state: 'OFFLINE_SYNTHETIC_WRITE_ONLY',
        nativeBitwigVerified: false,
      };
    },
  };
  return { service, state, commands, reads, bridge };
}

test('registered arpeggio generation writes one synthetic pattern and a separate SDK getter reads its notes and rests', async () => {
  const generate = definitionsByName.get('bitwig_generate_arpeggio');
  const getNotes = definitionsByName.get('bitwig_get_notes');
  assert.ok(generate, 'the registered Full192 arpeggio tool exists');
  assert.ok(getNotes, 'the registered Full192 note getter exists');

  const writeInput = z.object(generate.schema).strict().parse({
    expectedScope: scope,
    cursor: 'track',
    context,
    channel: 0,
    pitches,
    order: 'upDown',
    onsets: expectedNotes.length,
    startStep: 1,
    strideSteps: 2,
    velocity: 96,
    durationBeats: 0.125,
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
  const fixture = arpeggioFixture();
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
      'every non-target cell in the protected pitch span remains empty',
    );
    for (const cell of returnedCells.filter(cell => cell.state === 'NoteOn')) {
      assert.equal(cell.channel, 0);
      assert.ok(Math.abs(cell.velocity - 96 / 127) < 1e-6);
      assert.equal(cell.duration, 0.125);
    }
    assert.equal(fixture.commands.filter(command => command.op === 'writeNotes').length, 1);
    assert.equal(fixture.commands.filter(command => command.op === 'notes').length, 3,
      'two internal guarded samples plus one separate registered SDK getter were executed');
    assert.equal(fixture.bridge.connected, true,
      'fixture bridge metadata is synthetic and does not indicate a live Bitwig connection');
  } finally {
    await session.close();
  }
});
