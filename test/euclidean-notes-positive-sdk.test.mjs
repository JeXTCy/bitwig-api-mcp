import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const tools = new Map(definitions.map(definition => [definition.name, definition]));
const scope = {
  project: 'Offline Euclidean Notes Fixture',
  projectRootId: 'offline-euclidean-root',
  extensionInstanceId: '00000000-0000-4000-8000-000000000192',
  buildId: 'a'.repeat(64),
};
const context = 'offline-euclidean-note-grid-context';
const expectedHits = [1, 4, 7, 9, 12, 15];
const pitch = 36;
const cells = Array.from({ length: 16 }, (_, step) => ({ step, pitch }));
const keyOf = ({ step, pitch: notePitch }) => `${step}:${notePitch}`;

function euclideanFixture() {
  const state = new Map();
  const commands = [];
  const reads = [];
  let syntheticWrites = 0;
  const bridge = {
    // This is mocked protocol metadata consumed by the handler guard. No Bitwig bridge is attached.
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
          const written = state.get(keyOf(cell));
          return written
            ? { ...structuredClone(written), channel: command.channel }
            : { ...cell, channel: command.channel, state: 'Empty' };
        });
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          nativeBitwigVerified: false,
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
      if (command.op === 'writeNotes') {
        assert.equal(command.dryRun, false);
        assert.equal(command.requireGenerationGuards, true);
        assert.equal(command.context, context);
        assert.equal(command.confirm, true);
        for (const note of command.notes) {
          state.set(keyOf(note), {
            ...structuredClone(note),
            state: 'NoteOn',
            velocity: note.velocity / 127,
            pressure: 0,
          });
        }
        syntheticWrites += 1;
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
      }
      throw new Error(`unexpected synthetic operation: ${command.op}`);
    },
  };
  return { service, state, syntheticWrites: () => syntheticWrites };
}

test('registered Euclidean-note generation writes one synthetic pattern and a separate SDK getter reads all hits and rests', async () => {
  const generate = tools.get('bitwig_generate_euclidean_notes');
  const getNotes = tools.get('bitwig_get_notes');
  assert.ok(generate, 'the registered Full192 generation tool exists');
  assert.ok(getNotes, 'the registered Full192 note getter exists');

  const writeInput = z.object(generate.schema).strict().parse({
    expectedScope: scope,
    cursor: 'track',
    context,
    pitch,
    channel: 0,
    steps: 8,
    pulses: 3,
    rotation: 1,
    repetitions: 2,
    startStep: 0,
    strideSteps: 1,
    velocity: 96,
    durationBeats: 0.25,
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
  const { service, syntheticWrites } = euclideanFixture();
  const session = await connectOfflineMcpClient(service);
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
    assert.deepEqual(receipt.plan.notes.map(note => note.step), expectedHits);
    assert.equal(syntheticWrites(), 1, 'exactly one synthetic writeNotes batch occurred');

    const separateReadback = await session.client.callTool({
      name: getNotes.name,
      arguments: readInput,
    });
    assert.equal(separateReadback.isError, false, JSON.stringify(separateReadback.structuredContent));
    const returnedCells = separateReadback.structuredContent.data.cells;
    assert.equal(returnedCells.length, cells.length);
    assert.deepEqual(
      returnedCells.filter(cell => cell.state === 'NoteOn').map(cell => cell.step),
      expectedHits,
    );
    assert.deepEqual(
      returnedCells.filter(cell => cell.state === 'Empty').map(cell => cell.step),
      cells.map(cell => cell.step).filter(step => !expectedHits.includes(step)),
      'all generated rests remain empty in the independent getter readback',
    );
    for (const cell of returnedCells.filter(cell => cell.state === 'NoteOn')) {
      assert.equal(cell.pitch, pitch);
      assert.equal(cell.channel, 0);
      assert.ok(Math.abs(cell.velocity - 96 / 127) < 1e-6);
      assert.equal(cell.duration, 0.25);
    }
    assert.equal(service.commands.filter(command => command.op === 'writeNotes').length, 1);
    assert.equal(service.commands.filter(command => command.op === 'notes').length, 3,
      'two internal guarded samples plus one separate registered SDK getter were executed');
    assert.equal(service.bridge.connected, true,
      'the handler guard used only mocked fixture metadata; this does not represent a live Bitwig connection');
  } finally {
    await session.close();
  }
});
