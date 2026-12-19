import test from 'node:test';
import assert from 'node:assert/strict';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

test('bitwig_apply_note_velocity_curve updates synthetic notes and bitwig_get_notes independently reads the result through the MCP SDK', async () => {
  const expectedScope = {
    project: 'Offline Velocity Curve',
    projectRootId: 'offline-root-track',
    extensionInstanceId: '00000000-0000-4000-8000-000000000000',
    buildId: '0'.repeat(64),
  };
  const initialNotes = [
    { channel: 0, step: 0, pitch: 60, state: 'NoteOn', velocity: 0.5, duration: 0.5, pressure: 0 },
    { channel: 0, step: 4, pitch: 67, state: 'NoteOn', velocity: 0.5, duration: 0.75, pressure: 0 },
  ];
  const key = note => `${note.channel}:${note.step}:${note.pitch}`;
  const notes = new Map(initialNotes.map(note => [key(note), structuredClone(note)]));
  const calls = [];
  const syntheticReceipt = data => ({
    success: true,
    verified: true,
    executed: false,
    executionUnknown: false,
    state: 'OFFLINE_SYNTHETIC_ONLY',
    verificationScope: 'offline_in_memory_note_store_only',
    nativeBitwigVerified: false,
    data,
  });
  const session = await connectOfflineMcpClient({
    bridge: {
      connected: true,
      compatible: true,
      state: {
        extensionInstanceId: expectedScope.extensionInstanceId,
        buildId: expectedScope.buildId,
      },
    },
    async read(path) {
      const values = {
        'project.getRootTrackGroup.channelId': expectedScope.projectRootId,
        'project.getRootTrackGroup.exists': true,
        'application.projectName': expectedScope.project,
        'transport.isPlaying': false,
        'transport.isArrangerRecordEnabled': false,
        'transport.isArrangerAutomationWriteEnabled': false,
        'transport.isClipLauncherAutomationWriteEnabled': false,
      };
      assert.ok(Object.hasOwn(values, path), `expected offline precondition read: ${path}`);
      return {
        success: true,
        verified: true,
        executed: false,
        executionUnknown: false,
        value: values[path],
        context: `offline-read:${path}`,
        observedRevision: 1,
      };
    },
    async call(command) {
      calls.push(structuredClone(command));
      if (command.op === 'notes') {
        const sampled = command.cells
          ? command.cells.map(cell => {
            const stored = notes.get(key({ channel: command.channel, ...cell }));
            return stored
              ? { ...structuredClone(stored) }
              : { ...cell, channel: command.channel, state: 'Empty' };
          })
          : [...notes.values()].map(note => structuredClone(note));
        const data = {
          context: command.context,
          cursor: command.cursor,
          notesReadbackVerified: true,
          contextUnchanged: true,
          matchingReadPasses: 2,
          grid: { scopeVerified: true, navigationExecutionUnknown: false },
          notes: sampled.filter(note => note.state === 'NoteOn'),
          ...(command.cells ? { cells: sampled } : {}),
        };
        return syntheticReceipt(data);
      }
      if (command.op === 'moveNoteOnsets') {
        assert.equal(command.action, 'velocityTargets');
        assert.equal(command.dryRun, false);
        assert.equal(command.requireGenerationGuards, true);
        assert.equal(command.expectedExtensionInstanceId, expectedScope.extensionInstanceId);
        assert.equal(command.notes.length, 2);
        for (const target of command.notes) {
          const storedKey = key({ channel: target.channel, step: target.step, pitch: target.pitch });
          const prior = notes.get(storedKey);
          assert.ok(prior, 'synthetic velocity target exists');
          assert.equal(target.expectedCurrent.velocity, prior.velocity);
          assert.equal(target.expectedCurrent.duration, prior.duration);
          assert.equal(target.targetVelocity, target.step === 0 ? 0.2 : 0.8);
          notes.set(storedKey, { ...prior, velocity: target.targetVelocity });
        }
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_WRITE_ONLY',
          context: 'offline-velocity-post-write-context',
          bindingContextStable: true,
          matchingReadTicks: 2,
          nativeBitwigVerified: false,
        };
      }
      throw new Error(`Unexpected offline note operation: ${command.op}`);
    },
  });

  try {
    const write = await session.client.callTool({
      name: 'bitwig_apply_note_velocity_curve',
      arguments: {
        expectedScope,
        cursor: 'selection',
        context: 'offline-velocity-pre-write-context',
        channel: 0,
        notes: initialNotes.map(({ channel: _channel, step, pitch, ...expectedCurrent }) => ({ step, pitch, expectedCurrent })),
        acknowledgeRelativeGrid: true,
        confirm: true,
        dryRun: false,
        startVelocity: 0.2,
        endVelocity: 0.8,
        curve: 'linear',
      },
    });
    assert.notEqual(write.isError, true);
    assert.equal(write.structuredContent.success, true);
    assert.equal(write.structuredContent.verified, true);
    assert.equal(write.structuredContent.state, 'TARGET_STATE_VERIFIED');
    assert.equal(write.structuredContent.audioVerified, false);
    assert.equal(notes.get('0:0:60').velocity, 0.2);
    assert.equal(notes.get('0:4:67').velocity, 0.8);

    const readback = await session.client.callTool({
      name: 'bitwig_get_notes',
      arguments: { cursor: 'selection', context: 'offline-velocity-post-write-context', channel: 0 },
    });
    assert.notEqual(readback.isError, true);
    assert.equal(readback.structuredContent.nativeBitwigVerified, false);
    assert.equal(readback.structuredContent.verificationScope, 'offline_in_memory_note_store_only');
    assert.deepEqual(
      readback.structuredContent.data.notes.map(({ step, pitch, velocity, duration, pressure }) => ({ step, pitch, velocity, duration, pressure })),
      [
        { step: 0, pitch: 60, velocity: 0.2, duration: 0.5, pressure: 0 },
        { step: 4, pitch: 67, velocity: 0.8, duration: 0.75, pressure: 0 },
      ],
    );
    assert.deepEqual(calls.map(command => command.op), ['notes', 'moveNoteOnsets', 'notes', 'notes']);
  } finally {
    await session.close();
  }
});
