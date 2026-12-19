import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createG0ProjectFrameGate,
  isExpectedG0ProjectName
} from '../src/opencode-g0-project-gate.mjs';

const TARGET = 'MCP TEST OpenCode A1 20261022';

test('G0 ignores non-state messages without changing its evidence counters', () => {
  const gate = createG0ProjectFrameGate(TARGET);
  assert.equal(gate.observe({ event: 'heartbeat', data: { projectName: TARGET } }), null);
  assert.deepEqual(gate.snapshot(), {
    framesObserved: 0,
    exactTargetFramesObserved: 0,
    exactTargetObserved: false,
    lastMismatchedProjectNameSha256: null
  });
});

test('G0 mismatch is recorded without persisting the unrelated project name', () => {
  const gate = createG0ProjectFrameGate(TARGET);
  const unrelated = 'MCP TEST Four Notes Post 20261021';
  assert.equal(gate.observe({ event: 'state', data: { projectName: unrelated } }), null);
  const evidence = gate.snapshot();
  assert.equal(evidence.framesObserved, 1);
  assert.equal(evidence.exactTargetFramesObserved, 0);
  assert.equal(evidence.exactTargetObserved, false);
  assert.equal(evidence.lastMismatchedProjectNameSha256.length, 64);
  assert.equal(JSON.stringify(evidence).includes(unrelated), false);
});

test('G0 accepts only the exact target title with Bitwig unsaved-title decoration', () => {
  for (const name of [TARGET, `${TARGET}*`, `${TARGET} *`]) {
    assert.equal(isExpectedG0ProjectName(name, TARGET), true);
    const gate = createG0ProjectFrameGate(TARGET);
    const state = { projectName: name, buildId: 'verified-build' };
    assert.equal(gate.observe({ event: 'state', data: state }), state);
    assert.deepEqual(gate.snapshot(), {
      framesObserved: 1,
      exactTargetFramesObserved: 1,
      exactTargetObserved: true,
      lastMismatchedProjectNameSha256: null
    });
  }
  assert.equal(isExpectedG0ProjectName(`${TARGET} other`, TARGET), false);
  assert.equal(isExpectedG0ProjectName(null, TARGET), false);
});
