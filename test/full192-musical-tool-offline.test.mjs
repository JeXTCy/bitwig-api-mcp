import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { planNoteOnsets } from '../src/legacy/note-onset-edits.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const definitionsByName = new Map(definitions.map(definition => [definition.name, definition]));
const expectedScope = {
  project: 'offline-musical-tool-fixture',
  projectRootId: 'offline-root',
  extensionInstanceId: '00000000-0000-4000-8000-000000000000',
  buildId: '0'.repeat(64)
};
const context = 'offline-musical-tool-context';
const bridge = {
  connected: true,
  compatible: true,
  state: {
    extensionInstanceId: expectedScope.extensionInstanceId,
    buildId: expectedScope.buildId
  }
};

function definitionFor(tool) {
  const definition = definitionsByName.get(tool);
  assert.ok(definition, `${tool} is registered`);
  return definition;
}

function parseToolInput(tool, input) {
  return z.object(definitionFor(tool).schema).parse(input);
}

function projectReads(path) {
  const values = {
    'project.getRootTrackGroup.channelId': expectedScope.projectRootId,
    'project.getRootTrackGroup.exists': true,
    'application.projectName': expectedScope.project,
    'transport.isPlaying': false,
    'transport.isArrangerRecordEnabled': false,
    'transport.isArrangerAutomationWriteEnabled': false,
    'transport.isClipLauncherAutomationWriteEnabled': false
  };
  return {
    success: true,
    verified: true,
    executed: false,
    executionUnknown: false,
    value: values[path] ?? false,
    context: `offline-read:${path}`,
    observedRevision: 1
  };
}

function generationService() {
  const calls = [];
  const service = {
    bridge,
    async read(path) {
      return projectReads(path);
    },
    async call(command) {
      calls.push(structuredClone(command));
      if (command.op === 'notes') {
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          data: {
            context: command.context,
            cursor: command.cursor,
            notesReadbackVerified: true,
            contextUnchanged: true,
            matchingReadPasses: 2,
            grid: { scopeVerified: true, navigationExecutionUnknown: false },
            cells: command.cells.map(cell => ({
              ...cell,
              channel: command.channel,
              state: 'Empty'
            }))
          }
        };
      }
      if (command.op === 'writeNotes' && command.dryRun === true) {
        return { success: true, verified: false, executed: false, executionUnknown: false, state: 'DRY_RUN' };
      }
      throw new Error(`Unexpected synthetic generation command: ${command.op}`);
    }
  };
  return { service, calls };
}

function note(step, pitch, velocity = 0.5, duration = 0.5) {
  return { step, pitch, state: 'NoteOn', velocity, duration, pressure: 0 };
}

function editInput(notes, extra = {}) {
  return {
    expectedScope,
    cursor: 'track',
    context,
    channel: 0,
    notes: notes.map(({ step, pitch, ...expectedCurrent }) => ({ step, pitch, expectedCurrent })),
    confirm: true,
    dryRun: true,
    ...extra
  };
}

function editService(sourceNotes) {
  const calls = [];
  const service = {
    bridge,
    async read(path) {
      return projectReads(path);
    },
    async call(command) {
      calls.push(structuredClone(command));
      if (command.op === 'notes') {
        const sourceByCell = new Map(sourceNotes.map(source => [`${source.step}:${source.pitch}`, source]));
        const sampled = command.cells.map(cell => {
          const source = sourceByCell.get(`${cell.step}:${cell.pitch}`);
          return source
            ? { ...structuredClone(source), channel: command.channel }
            : { ...cell, channel: command.channel, state: 'Empty' };
        });
        const commonData = {
          context: command.context,
          cursor: command.cursor,
          notesReadbackVerified: true,
          contextUnchanged: true,
          matchingReadPasses: 2,
          grid: { scopeVerified: true, navigationExecutionUnknown: false }
        };
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          data: command.op === 'notes' && Object.hasOwn(command, 'cells')
            ? { ...commonData, notes: sampled.filter(cell => cell.state === 'NoteOn') }
            : commonData
        };
      }
      if ((command.op === 'editNotes' || command.op === 'moveNoteOnsets') && command.dryRun === true) {
        return { success: true, verified: false, executed: false, executionUnknown: false, state: 'DRY_RUN' };
      }
      throw new Error(`Unexpected synthetic edit command: ${command.op}`);
    }
  };
  return { service, calls };
}

function onsetService(sourceNotes) {
  const calls = [];
  const service = {
    bridge,
    async read(path) {
      return projectReads(path);
    },
    async call(command) {
      calls.push(structuredClone(command));
      if (command.op === 'notes') {
        const sourceByCell = new Map(sourceNotes.map(source => [`${source.step}:${source.pitch}`, source]));
        const cells = command.cells.map(cell => {
          const source = sourceByCell.get(`${cell.step}:${cell.pitch}`);
          return source
            ? { ...structuredClone(source), channel: command.channel }
            : { ...cell, channel: command.channel, state: 'Empty' };
        });
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          data: {
            context: command.context,
            cursor: command.cursor,
            notesReadbackVerified: true,
            contextUnchanged: true,
            matchingReadPasses: 2,
            grid: { scopeVerified: true, navigationExecutionUnknown: false },
            cells
          }
        };
      }
      if (command.op === 'moveNoteOnsets' && command.dryRun === true) {
        return { success: true, verified: false, executed: false, executionUnknown: false, state: 'DRY_RUN' };
      }
      throw new Error(`Unexpected synthetic onset command: ${command.op}`);
    }
  };
  return { service, calls };
}

const generationCases = [
  {
    tool: 'bitwig_generate_chord_progression',
    input: {
      expectedScope, context, acknowledgeRelativeGrid: true, confirm: true, dryRun: true,
      chords: [
        { step: 0, root: 60, intervals: [0, 4, 7], durationBeats: 0.5 },
        { step: 4, root: 57, intervals: [0, 3, 7], inversion: 1, durationBeats: 0.5 }
      ]
    },
    expectedNotes: [[0, 60], [0, 64], [0, 67], [4, 60], [4, 64], [4, 69]]
  },
  {
    tool: 'bitwig_generate_arpeggio',
    input: {
      expectedScope, context, acknowledgeRelativeGrid: true, confirm: true, dryRun: true,
      pitches: [60, 64, 67], order: 'upDown', onsets: 6, startStep: 1, strideSteps: 2,
      durationBeats: 0.25
    },
    expectedNotes: [[1, 60], [3, 64], [5, 67], [7, 64], [9, 60], [11, 64]]
  },
  {
    tool: 'bitwig_generate_euclidean_notes',
    input: {
      expectedScope, context, acknowledgeRelativeGrid: true, confirm: true, dryRun: true,
      pitch: 36, steps: 8, pulses: 3, rotation: 1, repetitions: 2, startStep: 0,
      strideSteps: 1, durationBeats: 0.25
    },
    expectedNotes: [[1, 36], [4, 36], [7, 36], [9, 36], [12, 36], [15, 36]]
  }
];

for (const { tool, input, expectedNotes } of generationCases) {
  test(`${tool} plans through its registered handler with a synthetic dry-run service`, async () => {
    const { service, calls } = generationService();
    const parsed = parseToolInput(tool, input);
    const result = await definitionFor(tool).handler(service, parsed);

    assert.equal(result.success, true);
    assert.equal(result.state, 'DRY_RUN');
    assert.equal(result.verified, false);
    assert.equal(result.executed, false);
    assert.deepEqual(result.plan.notes.map(({ step, pitch }) => [step, pitch]), expectedNotes);
    const writes = calls.filter(command => command.op === 'writeNotes');
    assert.equal(writes.length, 1);
    assert.equal(writes[0].dryRun, true);
    assert.equal(calls.filter(command => command.op === 'notes').length, 1);
  });
}

const musicalEditCases = [
  {
    tool: 'bitwig_humanize_notes',
    notes: [note(0, 60, 0.5, 0.5)],
    extra: { seed: 1234, velocitySpread: 0.08, durationSpreadBeats: 0.05 }
  },
  {
    tool: 'bitwig_legato_notes',
    notes: [note(0, 60, 0.5, 0.5)],
    extra: { stepSizeBeats: 0.25, acknowledgeRelativeGrid: true, lastNoteLengthBeats: 0.75 }
  },
  {
    tool: 'bitwig_accent_notes',
    notes: [note(0, 60, 0.5, 0.5)],
    extra: { pattern: [0.8], mode: 'replace' }
  }
];

for (const { tool, notes, extra } of musicalEditCases) {
  test(`${tool} reaches its registered handler using a synthetic dry-run note sample`, async () => {
    const { service, calls } = editService(notes);
    const parsed = parseToolInput(tool, editInput(notes, extra));
    const result = await definitionFor(tool).handler(service, parsed);

    assert.equal(result.success, true);
    assert.equal(result.state, 'DRY_RUN');
    assert.equal(result.verified, false);
    assert.equal(result.executed, false);
    assert.ok(Array.isArray(result.plan));
    assert.ok(result.plan.length > 0);
    const writes = calls.filter(command => command.op === 'editNotes');
    assert.equal(writes.length, 1);
    assert.equal(writes[0].dryRun, true);
    assert.equal(calls.filter(command => command.op === 'notes').length, 1);
  });
}

const onsetEditCases = [
  {
    tool: 'bitwig_quantize_note_durations',
    notes: [note(0, 60, 0.5, 0.55)],
    extra: { divisionBeats: 0.25 },
    expectedPlan: [[0, 60, 0, undefined, 0.5]]
  },
  {
    tool: 'bitwig_apply_note_velocity_curve',
    notes: [note(0, 60, 0.3), note(4, 64, 0.6)],
    extra: { startVelocity: 0.2, endVelocity: 0.8, curve: 'linear' },
    expectedPlan: [[0, 60, 0, undefined, 0.2], [4, 64, 4, undefined, 0.8]]
  },
  {
    tool: 'bitwig_constrain_notes_to_rooted_scale',
    notes: [note(0, 60), note(2, 61)],
    extra: {
      rootNote: { step: 0, pitch: 60 }, scaleIntervals: [0, 2, 4, 5, 7, 9, 11], direction: 'up'
    },
    expectedPlan: [[0, 60, 0, 60, undefined], [2, 61, 2, 62, undefined]]
  },
  {
    tool: 'bitwig_invert_note_pitches',
    notes: [note(0, 60), note(2, 64)],
    extra: { axis: 'firstNote' },
    expectedPlan: [[0, 60, 0, 60, undefined], [2, 64, 2, 56, undefined]]
  },
  {
    tool: 'bitwig_quantize_note_starts',
    notes: [note(3, 60)],
    extra: { divisionSteps: 4 },
    expectedPlan: [[3, 60, 4, undefined, undefined]]
  },
  {
    tool: 'bitwig_apply_note_swing',
    notes: [note(2, 60)],
    extra: { pairSteps: 4, delaySteps: 1 },
    expectedPlan: [[2, 60, 3, undefined, undefined]]
  }
];

const humanizeStartNote = note(10, 60);
let humanizeStartSeed = 0;
for (; humanizeStartSeed < 100; humanizeStartSeed++) {
  const candidate = parseToolInput('bitwig_humanize_note_starts', editInput([humanizeStartNote], {
    acknowledgeRelativeGrid: true,
    seed: humanizeStartSeed,
    maxShiftSteps: 2
  }));
  if (planNoteOnsets('humanize', candidate).plan[0].dx !== 0) break;
}
assert.ok(humanizeStartSeed < 100, 'fixture seed produces a bounded non-zero timing change');
onsetEditCases.push({
  tool: 'bitwig_humanize_note_starts',
  notes: [humanizeStartNote],
  extra: { seed: humanizeStartSeed, maxShiftSteps: 2 },
  expectedPlan: null
});

for (const { tool, notes, extra, expectedPlan } of onsetEditCases) {
  test(`${tool} plans and dry-runs through its registered handler using a synthetic note grid`, async () => {
    const { service, calls } = onsetService(notes);
    const parsed = parseToolInput(tool, editInput(notes, { acknowledgeRelativeGrid: true, ...extra }));
    const result = await definitionFor(tool).handler(service, parsed);

    assert.equal(result.success, true);
    assert.equal(result.state, 'DRY_RUN');
    assert.equal(result.verified, false);
    assert.equal(result.executed, false);
    assert.ok(Array.isArray(result.plan));
    assert.ok(result.plan.length > 0);
    if (expectedPlan) {
      const actual = result.plan.map(item => [
        item.step, item.pitch, item.nextStep, item.nextPitch, item.nextDuration ?? item.nextVelocity
      ]);
      assert.deepEqual(actual, expectedPlan);
    }
    if (tool === 'bitwig_humanize_note_starts') {
      assert.ok(Math.abs(result.plan[0].dx) <= 2);
      assert.notEqual(result.plan[0].dx, 0);
    }
    const writes = calls.filter(command => command.op === 'moveNoteOnsets');
    assert.equal(writes.length, 1);
    assert.equal(writes[0].dryRun, true);
    assert.equal(calls.filter(command => command.op === 'notes').length, 1);
  });
}

test('bitwig_get_time_signature reads via the registered handler with an offline service', async () => {
  const calls = [];
  const service = {
    async call(command) {
      calls.push(structuredClone(command));
      return { success: true, verified: false, executed: false, state: 'OFFLINE_FIXTURE' };
    }
  };
  const result = await definitionFor('bitwig_get_time_signature').handler(service, parseToolInput('bitwig_get_time_signature', {}));

  assert.deepEqual(calls, [{ op: 'timeSignatureState', action: 'state' }]);
  assert.equal(result.state, 'OFFLINE_FIXTURE');
});

test('bitwig_set_time_signature forwards the explicit dry-run request through its registered handler', async () => {
  const input = {
    expectedScope, context, expectedCurrent: '4/4', numerator: 7, denominator: 8,
    confirm: true, acknowledgeTimeSignatureChange: true, dryRun: true
  };
  const calls = [];
  const service = {
    async call(command) {
      calls.push(structuredClone(command));
      return { success: true, verified: false, executed: false, state: 'DRY_RUN' };
    }
  };
  const result = await definitionFor('bitwig_set_time_signature').handler(
    service,
    parseToolInput('bitwig_set_time_signature', input)
  );

  assert.deepEqual(calls, [{ op: 'timeSignatureState', action: 'set', ...input }]);
  assert.equal(result.state, 'DRY_RUN');
  assert.equal(result.executed, false);
});

async function callThroughOfflineMcp(tool, input, service) {
  const session = await connectOfflineMcpClient(service);
  try {
    const response = await session.client.callTool({ name: tool, arguments: input });
    assert.equal(response.isError, false, `${tool} MCP SDK call succeeds`);
    assert.ok(response.structuredContent, `${tool} returns structured content`);
    return response.structuredContent;
  } finally {
    await session.close();
  }
}

test('musical generation tools pass schema-valid dry runs through the registered MCP SDK client', async t => {
  for (const { tool, input, expectedNotes } of generationCases) {
    await t.test(tool, async () => {
      const { service, calls } = generationService();
      const parsed = parseToolInput(tool, input);
      const result = await callThroughOfflineMcp(tool, parsed, service);

      assert.equal(result.success, true);
      assert.equal(result.state, 'DRY_RUN');
      assert.equal(result.verified, false);
      assert.equal(result.executed, false);
      assert.deepEqual(result.plan.notes.map(({ step, pitch }) => [step, pitch]), expectedNotes);
      const writes = calls.filter(command => command.op === 'writeNotes');
      assert.equal(writes.length, 1);
      assert.equal(writes[0].dryRun, true);
      assert.equal(calls.filter(command => command.op === 'notes').length, 1);
    });
  }
});

test('musical edit tools pass schema-valid dry runs through the registered MCP SDK client', async t => {
  for (const { tool, notes, extra } of musicalEditCases) {
    await t.test(tool, async () => {
      const { service, calls } = editService(notes);
      const parsed = parseToolInput(tool, editInput(notes, extra));
      const result = await callThroughOfflineMcp(tool, parsed, service);

      assert.equal(result.success, true);
      assert.equal(result.state, 'DRY_RUN');
      assert.equal(result.verified, false);
      assert.equal(result.executed, false);
      assert.ok(Array.isArray(result.plan));
      assert.ok(result.plan.length > 0);
      const writes = calls.filter(command => command.op === 'editNotes');
      assert.equal(writes.length, 1);
      assert.equal(writes[0].dryRun, true);
      assert.equal(calls.filter(command => command.op === 'notes').length, 1);
    });
  }
});

test('note onset and value tools pass schema-valid dry runs through the registered MCP SDK client', async t => {
  for (const { tool, notes, extra, expectedPlan } of onsetEditCases) {
    await t.test(tool, async () => {
      const { service, calls } = onsetService(notes);
      const parsed = parseToolInput(tool, editInput(notes, { acknowledgeRelativeGrid: true, ...extra }));
      const result = await callThroughOfflineMcp(tool, parsed, service);

      assert.equal(result.success, true);
      assert.equal(result.state, 'DRY_RUN');
      assert.equal(result.verified, false);
      assert.equal(result.executed, false);
      assert.ok(Array.isArray(result.plan));
      assert.ok(result.plan.length > 0);
      if (expectedPlan) {
        const actual = result.plan.map(item => [
          item.step, item.pitch, item.nextStep, item.nextPitch, item.nextDuration ?? item.nextVelocity
        ]);
        assert.deepEqual(actual, expectedPlan);
      }
      if (tool === 'bitwig_humanize_note_starts') {
        assert.ok(Math.abs(result.plan[0].dx) <= 2);
        assert.notEqual(result.plan[0].dx, 0);
      }
      const writes = calls.filter(command => command.op === 'moveNoteOnsets');
      assert.equal(writes.length, 1);
      assert.equal(writes[0].dryRun, true);
      assert.equal(calls.filter(command => command.op === 'notes').length, 1);
    });
  }
});

test('time-signature tools pass through the registered MCP SDK client', async t => {
  await t.test('bitwig_get_time_signature', async () => {
    const calls = [];
    const service = {
      async call(command) {
        calls.push(structuredClone(command));
        return { success: true, verified: false, executed: false, state: 'OFFLINE_FIXTURE' };
      }
    };
    const input = parseToolInput('bitwig_get_time_signature', {});
    const result = await callThroughOfflineMcp('bitwig_get_time_signature', input, service);

    assert.deepEqual(calls, [{ op: 'timeSignatureState', action: 'state' }]);
    assert.equal(result.state, 'OFFLINE_FIXTURE');
    assert.equal(result.executed, false);
  });

  await t.test('bitwig_set_time_signature', async () => {
    const input = {
      expectedScope, context, expectedCurrent: '4/4', numerator: 7, denominator: 8,
      confirm: true, acknowledgeTimeSignatureChange: true, dryRun: true
    };
    const calls = [];
    const service = {
      async call(command) {
        calls.push(structuredClone(command));
        return { success: true, verified: false, executed: false, state: 'DRY_RUN' };
      }
    };
    const parsed = parseToolInput('bitwig_set_time_signature', input);
    const result = await callThroughOfflineMcp('bitwig_set_time_signature', parsed, service);

    assert.deepEqual(calls, [{ op: 'timeSignatureState', action: 'set', ...input }]);
    assert.equal(result.state, 'DRY_RUN');
    assert.equal(result.executed, false);
  });
});
