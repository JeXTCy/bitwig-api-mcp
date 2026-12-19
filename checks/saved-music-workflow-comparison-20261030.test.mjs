import test from 'node:test';
import assert from 'node:assert/strict';
import { compareSavedMusicWorkflowSnapshots as compare } from '../scripts/saved-music-workflow-comparison-20261030.mjs';

const build = 'c3e76a862c18b3f4356d60e3f878264a008e844102ef849968aa3d79a0d492ce';
const rootBefore = '11111111-1111-4111-8111-111111111111';
const rootAfter = '22222222-2222-4222-8222-222222222222';
const instanceBefore = '33333333-3333-4333-8333-333333333333';
const instanceAfter = '44444444-4444-4444-8444-444444444444';
const trackId = '55555555-5555-4555-8555-555555555555';

function scope(projectRootId = rootBefore, extensionInstanceId = instanceBefore) {
  return { project: 'MCP TEST Full191 Music Workflow', projectRootId, buildId: build, extensionInstanceId };
}

function sample(phase, sampleOrdinal, actualScope) {
  return {
    phase,
    sampleOrdinal,
    scope: structuredClone(actualScope),
    project: {
      modified: false,
      tempoBpm: 150,
      timeSignature: { numerator: 4, denominator: 4 },
      file: {
        path: 'C:\\Users\\JeXTCy-Razer\\Documents\\Bitwig Studio\\Projects\\MCP TEST Full191 Music Workflow c3e76 2026-10-30\\MCP TEST Full191 Music Workflow.bwproject',
        bytes: 50330,
        sha256: 'a'.repeat(64)
      }
    },
    transport: { playing: false, recording: false },
    trackInventory: {
      complete: true,
      offset: 0,
      totalItems: 2,
      returned: 2,
      items: [
        { id: '66666666-6666-4666-8666-666666666666', name: 'Master', type: 'master', groupPath: [], armed: false, muted: false, solo: false, activated: true },
        { id: trackId, name: 'TEST Forest Synth', type: 'instrument', groupPath: [], armed: false, muted: false, solo: false, activated: true }
      ]
    },
    deviceInventory: {
      complete: true,
      offset: 0,
      totalItems: 1,
      returned: 1,
      items: [{
        route: 'phase-local-device-route',
        name: 'Polysynth',
        type: 'instrument',
        enabled: true,
        chainPath: [0],
        parameters: {
          complete: true,
          offset: 0,
          totalItems: 2,
          returned: 2,
          items: [
            { id: 'filter-cutoff', name: 'Filter Cutoff', rawValue: 0.65, normalizedValue: 0.65, displayValue: '2.5 kHz', unit: 'Hz' },
            { id: 'filter-resonance', name: 'Filter Resonance', rawValue: 0.2, normalizedValue: 0.2, displayValue: '20%', unit: '%' }
          ]
        }
      }]
    },
    clip: { sceneIndex: 0, slotExists: true, name: 'F# Minor Test', hasContent: true, lengthBeats: 16, isPlaying: false, isPlaybackQueued: false, isRecording: false, isRecordingQueued: false, isStopQueued: false },
    noteInventory: {
      complete: true,
      offset: 0,
      totalItems: 4,
      returned: 4,
      items: [
        { channel: 0, step: 0, midiNote: 42, uiPitchLabel: 'F#2', velocity: 90, durationBeats: 0.5 },
        { channel: 0, step: 4, midiNote: 45, uiPitchLabel: 'A2', velocity: 82, durationBeats: 1 },
        { channel: 0, step: 8, midiNote: 49, uiPitchLabel: 'C#3', velocity: 96, durationBeats: 0.75 },
        { channel: 0, step: 12, midiNote: 52, uiPitchLabel: 'E3', velocity: 76, durationBeats: 1.5 }
      ]
    }
  };
}

function fixture() {
  const before = scope();
  const after = scope(rootAfter, instanceAfter);
  return {
    expectedBeforeScope: before,
    expectedAfterScope: after,
    beforeSave: [sample('before-save', 0, before), sample('before-save', 1, before)],
    afterReopen: [sample('after-reopen', 0, after), sample('after-reopen', 1, after)]
  };
}

function mutateAfter(input, change) {
  const clone = structuredClone(input);
  for (const item of clone.afterReopen) change(item);
  return clone;
}

test('equivalent supplied workflow pairs compare content without proving lifecycle or native reads', () => {
  const result = compare(fixture());
  assert.equal(result.status, 'SUPPLIED_MUSIC_SNAPSHOTS_EQUIVALENT');
  assert.equal(result.suppliedSnapshotComparisonPassed, true);
  assert.equal(result.workflowRequirementsSatisfied, true);
  assert.equal(result.trackCount, 2);
  assert.equal(result.deviceCount, 1);
  assert.equal(result.parameterCount, 2);
  assert.equal(result.noteCount, 4);
  for (const key of ['nativeActionsAllowed', 'nativeOriginVerified', 'independentReadbacksVerified', 'saveVerified', 'reopenVerified', 'persistenceVerified', 'absolutePitchVerified', 'audioVerified', 'completeProjectContentVerified']) {
    assert.equal(result[key], false, key);
  }
});

const differences = [
  ['project', sample => { sample.project.tempoBpm = 149; }],
  ['project', sample => { sample.project.file.sha256 = 'b'.repeat(64); }],
  ['tracks', sample => { sample.trackInventory.items[1].name = 'Other'; }],
  ['tracks', sample => { sample.trackInventory.items[1].armed = true; }],
  ['devices', sample => { sample.deviceInventory.items[0].name = 'Polymer'; }],
  ['devices', sample => { sample.deviceInventory.items[0].enabled = false; }],
  ['devices', sample => { sample.deviceInventory.items[0].parameters.items[0].rawValue = 0.7; }],
  ['devices', sample => { sample.deviceInventory.items[0].parameters.items[0].displayValue = '3.0 kHz'; }],
  ['clip', sample => { sample.clip.lengthBeats = 32; }],
  ['notes', sample => { sample.noteInventory.items[0].midiNote = 43; }],
  ['notes', sample => { sample.noteInventory.items[0].uiPitchLabel = 'G2'; }],
  ['notes', sample => { sample.noteInventory.items[0].velocity = 91; }],
  ['notes', sample => { sample.noteInventory.items[0].durationBeats = 0.75; }]
];

for (const [section, change] of differences) {
  test(`detect supplied ${section} content change`, () => {
    const result = compare(mutateAfter(fixture(), change));
    assert.equal(result.status, 'SUPPLIED_MUSIC_SNAPSHOTS_DIFFER');
    assert.ok(result.changedSections.includes(section));
  });
}

const invalid = [
  ['wrong project', sample => { sample.scope.project = 'New 1'; }],
  ['wrong build', sample => { sample.scope.buildId = 'b'.repeat(64); }],
  ['wrong root expectation', input => { input.afterReopen[0].scope.projectRootId = rootBefore; }],
  ['incomplete tracks', sample => { sample.trackInventory.complete = false; }],
  ['truncated devices', sample => { sample.deviceInventory.returned = 0; }],
  ['duplicate device', sample => { sample.deviceInventory.items.push(structuredClone(sample.deviceInventory.items[0])); sample.deviceInventory.totalItems = 2; sample.deviceInventory.returned = 2; }],
  ['incomplete parameters', sample => { sample.deviceInventory.items[0].parameters.complete = false; }],
  ['duplicate parameter id', sample => { sample.deviceInventory.items[0].parameters.items[1].id = 'filter-cutoff'; }],
  ['parameter NaN', sample => { sample.deviceInventory.items[0].parameters.items[0].rawValue = Number.NaN; }],
  ['invalid unit', sample => { sample.deviceInventory.items[0].parameters.items[0].unit = {}; }],
  ['uncertain nested read', sample => { sample.deviceInventory.executionUnknown = true; }],
  ['null execution status', sample => { sample.noteInventory.executed = null; }],
  ['file missing', sample => { delete sample.project.file.sha256; }]
];

for (const [name, change] of invalid) {
  test(`reject invalid supplied snapshot: ${name}`, () => {
    const input = fixture();
    if (name === 'wrong root expectation') change(input);
    else input.afterReopen.forEach(change);
    const result = compare(input);
    assert.equal(result.status, 'MUSIC_SNAPSHOT_EVIDENCE_REJECTED');
    assert.equal(result.suppliedSnapshotComparisonPassed, false);
    assert.equal(JSON.stringify(result).includes('New 1'), false);
  });
}

test('two disagreeing samples in one phase are rejected before cross-phase comparison', () => {
  const input = fixture();
  input.afterReopen[1].noteInventory.items[0].velocity = 91;
  assert.equal(compare(input).error.code, 'MUSIC_SNAPSHOT_DOUBLE_SAMPLES_DISAGREE');
});

test('same but incomplete musical content compares equal without satisfying the workflow', () => {
  const input = fixture();
  for (const sample of [...input.beforeSave, ...input.afterReopen]) {
    sample.noteInventory.items.pop();
    sample.noteInventory.totalItems = sample.noteInventory.items.length;
    sample.noteInventory.returned = sample.noteInventory.items.length;
  }
  const result = compare(input);
  assert.equal(result.suppliedSnapshotComparisonPassed, true);
  assert.equal(result.workflowRequirementsSatisfied, false);
  assert.equal(result.workflowRequirementsByPhase.beforeSave, false);
  assert.equal(result.workflowRequirementsByPhase.afterReopen, false);
});

test('live-state changes such as arming or playback are differences, not malformed evidence', () => {
  const armed = compare(mutateAfter(fixture(), sample => { sample.trackInventory.items[1].armed = true; }));
  assert.equal(armed.status, 'SUPPLIED_MUSIC_SNAPSHOTS_DIFFER');
  assert.ok(armed.changedSections.includes('tracks'));
  assert.equal(armed.workflowRequirementsSatisfied, false);
  const playing = compare(mutateAfter(fixture(), sample => { sample.clip.isPlaying = true; }));
  assert.equal(playing.status, 'SUPPLIED_MUSIC_SNAPSHOTS_DIFFER');
  assert.ok(playing.changedSections.includes('clip'));
  assert.equal(playing.workflowRequirementsSatisfied, false);
});

test('two samples and distinct sample ordinals are required per phase', () => {
  const input = fixture();
  input.afterReopen.pop();
  assert.equal(compare(input).error.code, 'MUSIC_SNAPSHOT_DOUBLE_SAMPLES_REQUIRED');
  const duplicateOrdinal = fixture();
  duplicateOrdinal.afterReopen[1].sampleOrdinal = 0;
  assert.equal(compare(duplicateOrdinal).error.code, 'MUSIC_SNAPSHOT_ORDINAL_INVALID');
});

test('fresh root and extension instance may differ after reopen when each phase is bound', () => {
  const result = compare(fixture());
  assert.equal(result.suppliedSnapshotComparisonPassed, true);
});

test('changed build across reopen is rejected', () => {
  const input = fixture();
  input.expectedAfterScope.buildId = 'b'.repeat(64);
  assert.equal(compare(input).error.code, 'MUSIC_SNAPSHOT_CROSS_PHASE_SCOPE_MISMATCH');
});

test('malformed caller input returns only a bounded error code', () => {
  for (const input of [null, {}, { expectedBeforeScope: { project: 'PRIVATE' } }]) {
    const result = compare(input);
    assert.equal(result.status, 'MUSIC_SNAPSHOT_EVIDENCE_REJECTED');
    assert.equal(JSON.stringify(result).includes('PRIVATE'), false);
  }
});
