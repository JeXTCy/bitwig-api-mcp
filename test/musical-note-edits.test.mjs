import test from 'node:test';
import assert from 'node:assert/strict';
import { planNoteEdits } from '../src/legacy/musical-note-edits.mjs';

const expectedScope = {
  project: 'MCP TEST Full191 Music Workflow',
  projectRootId: 'test-project-root',
  extensionInstanceId: '123e4567-e89b-42d3-a456-426614174000',
  buildId: 'a'.repeat(64)
};

const note = (step, pitch, velocity = 0.5, duration = 0.5) => ({
  channel: 0,
  step,
  pitch,
  state: 'NoteOn',
  velocity,
  duration,
  pressure: 0,
  selected: true
});

const input = (notes, extra = {}) => ({
  expectedScope,
  cursor: 'track',
  context: 'test-clip-context',
  channel: 0,
  notes: notes.map(({ step, pitch, ...expectedCurrent }) => ({ step, pitch, expectedCurrent })),
  confirm: true,
  dryRun: false,
  ...extra
});

test('humanize is deterministic by seed, sorts cells, and omits non-NoteStep selection data', () => {
  const source = [note(4, 64, 0.6), note(0, 60, 0.5)];
  const before = structuredClone(source);
  const args = input(source, { seed: 1234, velocitySpread: 0.08, durationSpreadBeats: 0.05 });

  const first = planNoteEdits('humanize', args, source);
  const repeat = planNoteEdits('humanize', args, source);
  const otherSeed = planNoteEdits('humanize', { ...args, seed: 1235 }, source);

  assert.deepEqual(first, repeat);
  assert.notDeepEqual(first, otherSeed);
  assert.deepEqual(first.map(n => n.step), [0, 4]);
  assert.ok(first.every(n => n.changes.velocity > 0 && n.changes.velocity <= 1));
  assert.ok(first.every(n => n.changes.duration > 0));
  assert.ok(first.every(n => !Object.hasOwn(n.expectedCurrent, 'selected')));
  assert.deepEqual(source, before);
});

test('humanize with zero spreads is a no-op, including a zero velocity', () => {
  const source = [note(0, 60, 0)];
  const result = planNoteEdits('humanize', input(source, {
    seed: 7,
    velocitySpread: 0,
    durationSpreadBeats: 0
  }), source);

  assert.deepEqual(result, []);
});

test('accent phase wraps over the pattern and replace mode uses exact pattern values', () => {
  const source = [note(0, 60, 0.4), note(1, 64, 0.2), note(2, 67, 0.8)];
  const result = planNoteEdits('accent', input(source, {
    pattern: [0.25, 0.5, 0.75],
    phaseSteps: 1,
    mode: 'replace'
  }), source);

  assert.deepEqual(result.map(n => [n.step, n.changes.velocity]), [
    [0, 0.75],
    [1, 0.25],
    [2, 0.5]
  ]);
});

test('accent multiply preserves the current velocity relationship', () => {
  const source = [note(0, 60, 0.4), note(1, 64, 0.8)];
  const result = planNoteEdits('accent', input(source, {
    pattern: [0.5, 0.25],
    phaseSteps: 0,
    mode: 'multiply'
  }), source);

  assert.deepEqual(result.map(n => n.changes.velocity), [0.2, 0.2]);
});

test('legato can connect same-pitch voices while leaving other pitches independent', () => {
  const source = [note(0, 60), note(4, 64), note(6, 60), note(7, 64)];
  const result = planNoteEdits('legato', input(source, {
    stepSizeBeats: 0.25,
    acknowledgeRelativeGrid: true,
    voice: 'pitch',
    gapBeats: 0.05,
    lastNoteLengthBeats: 0.4
  }), source);

  assert.deepEqual(result.map(n => [n.step, n.changes.duration]), [
    [0, 1.45],
    [4, 0.7],
    [6, 0.4],
    [7, 0.4]
  ]);
});

test('legato rejects a plan whose gap makes a note duration non-positive', () => {
  const source = [note(0, 60), note(1, 60)];

  assert.throws(() => planNoteEdits('legato', input(source, {
    stepSizeBeats: 0.1,
    acknowledgeRelativeGrid: true,
    voice: 'pitch',
    gapBeats: 0.2,
    lastNoteLengthBeats: 0.4
  }), source), error => error.code === 'INVALID_NOTE_DURATION');
});

test('planner rejects duplicate target cells and nonzero-pressure expected state', () => {
  const one = note(0, 60);
  const duplicate = input([one, one], {
    pattern: [0.7],
    phaseSteps: 0,
    mode: 'replace'
  });
  const pressure = input([note(0, 60)], {
    pattern: [0.7],
    phaseSteps: 0,
    mode: 'replace'
  });
  pressure.notes[0].expectedCurrent.pressure = 0.1;

  assert.throws(() => planNoteEdits('accent', duplicate, [one]));
  assert.throws(() => planNoteEdits('accent', pressure, [note(0, 60)]));
});
