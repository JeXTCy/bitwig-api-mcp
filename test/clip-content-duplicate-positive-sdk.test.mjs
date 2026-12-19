import test from 'node:test';
import assert from 'node:assert/strict';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const cursor = 'selection';
const initialContext = 'synthetic-selection-note-context-before-duplicate';
const postContext = 'synthetic-selection-note-context-after-duplicate';
const expectedCurrent = {
  playStart: 0,
  playStop: 4,
  loopStart: 0,
  loopLength: 4,
  loopEnabled: true,
};
const expectedAfter = {
  playStart: 0,
  playStop: 8,
  loopStart: 0,
  loopLength: 8,
  loopEnabled: true,
};
const stepOffset = 16;
const sourceNotes = [
  { channel: 0, step: 1, pitch: 60, velocity: 0.8, duration: 0.5 },
  { channel: 0, step: 5, pitch: 64, velocity: 0.65, duration: 1 },
  { channel: 0, step: 14, pitch: 67, velocity: 0.7, duration: 0.25 },
];
const noteKey = note => `${note.channel}:${note.step}:${note.pitch}`;
const sortedNotes = notes => [...notes].sort((a, b) => a.step - b.step || a.pitch - b.pitch);

function syntheticReceipt(data) {
  return {
    success: true,
    verified: false,
    executed: false,
    executionUnknown: false,
    state: 'OFFLINE_SYNTHETIC_ONLY',
    verificationScope: 'offline_in_memory_note_store_only',
    nativeBitwigVerified: false,
    data,
  };
}

test('registered bitwig_duplicate_clip_content changes synthetic notes and bitwig_get_notes reads source and appended copies', async () => {
  const duplicate = definitions.find(item => item.name === 'bitwig_duplicate_clip_content');
  const getNotes = definitions.find(item => item.name === 'bitwig_get_notes');
  assert.ok(duplicate, 'the Full192 registry contains bitwig_duplicate_clip_content');
  assert.ok(getNotes, 'the Full192 registry contains bitwig_get_notes');

  const noteStore = new Map(sourceNotes.map(note => [noteKey(note), structuredClone(note)]));
  let range = structuredClone(expectedCurrent);
  const rangeRevisions = Object.fromEntries(Object.keys(expectedCurrent).map(field => [field, 1]));
  let noteContext = initialContext;
  let noteRevision = 1;
  const calls = [];
  let syntheticMutationCount = 0;
  const bindingScopeContext = 'synthetic-selection-binding-scope';
  const snapshot = () => ({
    range: structuredClone(range),
    observedRevisions: Object.fromEntries(Object.entries(rangeRevisions).map(([field, revision]) => [`selection.${field}`, revision])),
    noteContext,
    noteRevision,
    bindingScopeContext,
  });
  const service = {
    async call(command) {
      calls.push(structuredClone(command));
      if (command.op === 'notes') {
        assert.equal(command.cursor, cursor);
        assert.equal(command.context, noteContext);
        assert.equal(command.channel, 0);
        return syntheticReceipt({ notes: sortedNotes([...noteStore.values()].map(note => structuredClone(note))) });
      }
      if (command.op === 'clipContentDuplicate') {
        assert.equal(command.cursor, cursor);
        assert.equal(command.context, initialContext);
        assert.deepEqual(command.expectedCurrent, expectedCurrent);
        assert.deepEqual(command.expectedAfter, expectedAfter);
        assert.equal(command.confirm, true);
        assert.equal(command.acknowledgeWholeContent, true);
        assert.equal(command.acknowledgeContentUnverified, true);
        assert.equal(command.dryRun, false);
        assert.deepEqual(range, expectedCurrent);

        const before = snapshot();
        for (const note of sourceNotes) {
          const copy = { ...note, step: note.step + stepOffset };
          assert.equal(noteStore.has(noteKey(copy)), false, 'the synthetic destination note cell is empty');
          noteStore.set(noteKey(copy), copy);
        }
        range = structuredClone(expectedAfter);
        rangeRevisions.playStop += 1;
        rangeRevisions.loopLength += 1;
        noteContext = postContext;
        noteRevision += 1;
        syntheticMutationCount += 1;
        const actual = snapshot();
        return {
          success: false,
          verified: false,
          executed: true,
          executionUnknown: false,
          guardExecutionUnknown: false,
          state: 'CONTENT_DUPLICATION_UNVERIFIED',
          rangeReadbackVerified: true,
          getterPasses: 2,
          cursor,
          before,
          actual,
          expectedAfter: structuredClone(expectedAfter),
          coordinateContextInvalidated: true,
          postContext,
          commandContextConsumed: true,
          writesUncertainUntilReload: false,
          noAutomaticRetry: true,
          verificationScope: 'offline_synthetic_side_effect_with_native_content_unverified',
          fullClipVerified: false,
          contentDuplicationVerified: false,
          audioVerified: false,
          persistentClipIdentityVerified: false,
          arrangerTimelineVerified: false,
          rollbackPerformed: false,
          loopDoublingAssumed: false,
          nativeBitwigVerified: false,
          error: {
            code: 'CONTENT_DUPLICATION_UNVERIFIED',
            message: 'Synthetic route reports range evidence only; complete content verification is not available.',
          },
        };
      }
      throw new Error(`unexpected synthetic note operation: ${command.op}`);
    },
  };
  const session = await connectOfflineMcpClient(service);

  try {
    const beforeResponse = await session.client.callTool({
      name: 'bitwig_get_notes',
      arguments: { cursor, context: initialContext, channel: 0 },
    });
    assert.equal(beforeResponse.isError, false);
    assert.deepEqual(beforeResponse.structuredContent.data.notes, sourceNotes);
    assert.equal(beforeResponse.structuredContent.nativeBitwigVerified, false);

    const duplicateResponse = await session.client.callTool({
      name: 'bitwig_duplicate_clip_content',
      arguments: {
        cursor,
        context: initialContext,
        expectedCurrent,
        expectedAfter,
        confirm: true,
        acknowledgeWholeContent: true,
        acknowledgeContentUnverified: true,
        dryRun: false,
      },
    });
    assert.equal(duplicateResponse.isError, true, 'the route preserves its unverified-content error contract');
    assert.equal(duplicateResponse.structuredContent.success, false);
    assert.equal(duplicateResponse.structuredContent.verified, false);
    assert.equal(duplicateResponse.structuredContent.executed, true);
    assert.equal(duplicateResponse.structuredContent.executionUnknown, false);
    assert.equal(duplicateResponse.structuredContent.state, 'CONTENT_DUPLICATION_UNVERIFIED');
    assert.equal(duplicateResponse.structuredContent.rangeReadbackVerified, true);
    assert.equal(duplicateResponse.structuredContent.getterPasses, 2);
    assert.deepEqual(duplicateResponse.structuredContent.actual.range, expectedAfter);
    assert.equal(duplicateResponse.structuredContent.contentDuplicationVerified, false);
    assert.equal(duplicateResponse.structuredContent.nativeBitwigVerified, false);
    assert.equal(duplicateResponse.structuredContent.postContext, postContext);
    assert.equal(syntheticMutationCount, 1);

    const afterResponse = await session.client.callTool({
      name: 'bitwig_get_notes',
      arguments: { cursor, context: postContext, channel: 0 },
    });
    assert.equal(afterResponse.isError, false);
    assert.equal(afterResponse.structuredContent.state, 'OFFLINE_SYNTHETIC_ONLY');
    const duplicatedNotes = sourceNotes.map(note => ({ ...note, step: note.step + stepOffset }));
    const expectedNotes = sortedNotes([...sourceNotes, ...duplicatedNotes]);
    assert.deepEqual(afterResponse.structuredContent.data.notes, expectedNotes);
    assert.deepEqual(afterResponse.structuredContent.data.notes.slice(0, sourceNotes.length), sourceNotes,
      'all source notes survive unchanged');
    assert.deepEqual(afterResponse.structuredContent.data.notes.slice(sourceNotes.length), duplicatedNotes,
      'the synthetic destination contains matching note copies at the fixture offset');
    assert.equal(afterResponse.structuredContent.data.notes.length, sourceNotes.length * 2);
    assert.equal(afterResponse.structuredContent.nativeBitwigVerified, false);
    assert.deepEqual(calls.map(command => command.op), ['notes', 'clipContentDuplicate', 'notes']);
    assert.deepEqual([...noteStore.values()].map(noteKey).sort(), expectedNotes.map(noteKey).sort());
  } finally {
    await session.close();
  }
});
