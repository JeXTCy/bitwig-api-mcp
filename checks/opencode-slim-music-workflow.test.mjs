import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createOpenCodeSlimBackendReadTool,
  createOpenCodeSlimMusicWorkflowVerifier
} from '../src/opencode-slim-music-workflow.mjs';
import { assertVerifiedSceneInventory } from '../scripts/deterministic-music-workflow-safety.mjs';

test('preverified MIDI clip may occupy its already verified scene without permitting another clip write', () => {
  const occupiedScene = {
    complete: true,
    totalItems: 1,
    items: [{ sceneIndex: 0, clipCount: 1 }]
  };
  assert.equal(assertVerifiedSceneInventory(occupiedScene, { clipAlreadyVerified: true }), 1);
  assert.throws(() => assertVerifiedSceneInventory(occupiedScene), /VERIFIED_SCENE_NOT_EMPTY/);
});

const scope = {
  project: 'OFFLINE_SCOPE',
  buildId: 'a'.repeat(64),
  extensionInstanceId: '00000000-0000-4000-8000-000000000001',
  projectRootId: 'root-id',
  rootRevision: 4,
  nameRevision: 7,
  connectionGeneration: 2,
  scopeGeneration: 0
};
const ok = (value = {}) => ({ success: true, verified: true, executed: false, ...value });
const result = value => ({ isError: false, structuredContent: { success: true, verified: true, executed: true, noAutomaticRetry: true, ...value } });

function harness(overrides = {}) {
  const calls = [];
  const readTool = async (name, args) => {
    calls.push({ name, args: structuredClone(args) });
    if (overrides[name]) return overrides[name](args);
    if (name === 'bitwig_list_tracks') return ok({
      count: 1,
      tracks: [{ id: 'track-1', name: 'Luna', type: 'Instrument' }],
      projectScope: { projectRootId: scope.projectRootId }
    });
    if (name === 'bitwig_list_devices') return ok({
      count: 1,
      trackId: 'track-1',
      devices: [{ id: 'device-1', name: 'Polysynth' }],
      projectScope: { projectRootId: scope.projectRootId }
    });
    if (name === 'bitwig_list_clips') return ok({
      items: [{ sceneIndex: 3, hasContent: true }],
      projectScope: { projectRootId: scope.projectRootId }
    });
    if (name === 'bitwig_list_scenes') return ok({
      complete: true,
      totalItems: 1,
      items: [{ sceneIndex: 0, name: 'Scene 1', clipCount: 0 }],
      projectScope: { projectRootId: scope.projectRootId }
    });
    if (name === 'bitwig_api_read') return ok({ value: 4 });
    if (name === 'bitwig_get_notes') {
      const { cells = [] } = args;
      const noteWindow = overrides.noteWindow ?? [];
      return ok({ data: {
        context: args.context,
        cursor: args.cursor,
        bindingRoot: args.cursor === 'selection' ? 'launcherSelection' : 'clip',
        contextUnchanged: true,
        notesReadbackVerified: true,
        matchingReadPasses: 2,
        notes: cells.length ? cells.map(cell => ({
          channel: args.channel,
          step: cell.step,
          pitch: cell.pitch,
          state: 'NoteOn',
          velocity: 64 / 127,
          duration: 0.5,
          transpose: 2
        })) : noteWindow.filter(note => note.channel === args.channel)
      } });
    }
    if (name === 'bitwig_cue_markers') return ok({
      markerRowsVerified: true,
      markerRows: [{ name: 'Verse', positionBeats: 16 }],
      actual: {
        projectRootId: scope.projectRootId,
        totalCount: 1,
        items: [{ index: 0, exists: true, name: 'Verse', position: 16 }]
      }
    });
    throw new Error(`UNEXPECTED_READ_TOOL:${name}`);
  };
  const verifier = createOpenCodeSlimMusicWorkflowVerifier({
    readTool,
    scopeIsCurrent: overrides.scopeIsCurrent ?? (async () => true)
  });
  return { verifier, calls };
}

test('music workflow verifier permits read-only tools and only independently verifiable first-wave writes', async () => {
  const { verifier } = harness();
  for (const name of ['bitwig_list_tracks', 'bitwig_list_devices', 'bitwig_get_notes', 'bitwig_get_arranger_state']) {
    assert.equal(verifier.supports({ name, arguments: {} }), true);
  }
  assert.equal(verifier.supports({ name: 'bitwig_list_clips', arguments: { track: { id: 'track-1' }, offset: 3, limit: 1 } }), true);
  assert.equal(verifier.supports({ name: 'bitwig_list_clips', arguments: { track: { id: 'track-1' }, offset: 3, limit: 128 } }), false);
  assert.equal(verifier.supports({ name: 'bitwig_list_clips', arguments: { track: { name: 'Bass' }, offset: 3, limit: 1 } }), false);
  assert.equal(verifier.supports({ name: 'bitwig_create_scene', arguments: { expectedCount: 0, confirm: true } }), true);
  assert.equal(verifier.supports({ name: 'bitwig_build_production', arguments: {} }), false);
  assert.equal(verifier.supports({ name: 'bitwig_cue_markers', arguments: { request: { action: 'rename' } } }), false);
  assert.equal(verifier.supports({ name: 'bitwig_cue_markers', arguments: { request: { action: 'window' } } }), true);
  assert.equal(verifier.supports({ name: 'bitwig_transport', arguments: { action: 'get' } }), true);
  assert.equal(verifier.supports({ name: 'bitwig_transport', arguments: { action: 'stop' } }), false);
  assert.equal(verifier.supports({ name: 'bitwig_transport', arguments: { action: 'get', value: 0 } }), false);
  assert.equal(verifier.supports({ name: 'bitwig_api_read', arguments: { path: 'launcherSelection.getLoopLength', mode: 'normalized' } }), true);
  assert.equal(verifier.supports({ name: 'bitwig_api_read', arguments: { path: 'launcherSelection.getLoopLength', mode: 'raw' } }), false);
  assert.equal(verifier.supports({ name: 'bitwig_api_read', arguments: { path: 'transport.isPlaying', mode: 'normalized' } }), false);
  assert.equal(verifier.supports({ name: 'bitwig_transform_notes', arguments: { transform: { action: 'moveStep' } } }), true);
  assert.equal(verifier.supports({ name: 'bitwig_transform_notes', arguments: { transform: { action: 'transposeClip' } } }), false);
  const windowRequest = { name: 'bitwig_cue_markers', arguments: { request: { action: 'window' } } };
  const windowResult = result({ executed: false, markerRowsVerified: true, markerRows: [{ name: 'Verse', positionBeats: 16 }] });
  assert.equal(await verifier.verifyResult(windowRequest, windowResult, scope), true);
});

test('new empty launcher scene is allowed only after a complete baseline and independent full readback', async () => {
  const { verifier, calls } = harness({
    bitwig_list_scenes: () => ok({
      complete: true,
      totalItems: 1,
      items: [{ sceneIndex: 0, name: 'Scene 1', clipCount: 0 }],
      projectScope: { projectRootId: scope.projectRootId }
    })
  });
  const baseline = {
    name: 'bitwig_list_scenes',
    arguments: { offset: 0, limit: 1024 }
  };
  assert.equal(await verifier.verifyResult(baseline, result({
    complete: true,
    totalItems: 0,
    items: [],
    projectScope: { projectRootId: scope.projectRootId }
  }), scope), true);

  const create = { name: 'bitwig_create_scene', arguments: { expectedCount: 0, confirm: true } };
  assert.equal(await verifier.verifyResult(create, result({
    executed: true,
    previousCount: 0,
    actualCount: 1,
    scene: { sceneIndex: 0, name: 'Scene 1' }
  }), scope), true, JSON.stringify(verifier.status()));
  assert.deepEqual(calls.map(call => call.name), ['bitwig_list_scenes']);
  assert.deepEqual(calls[0].args, { offset: 0, limit: 1024 },
    'independent scene read must use the complete-inventory policy');
  assert.equal(verifier.supports(create), false, 'scene creation must remain one-shot within the verifier');
});

test('scene create consumes its one-shot allowance even when the full baseline is missing', async () => {
  const { verifier } = harness();
  const create = { name: 'bitwig_create_scene', arguments: { expectedCount: 0, confirm: true } };
  assert.equal(await verifier.verifyResult(create, result({
    executed: true,
    previousCount: 0,
    actualCount: 1,
    scene: { sceneIndex: 0, name: 'Scene 1' }
  }), scope), false);
  assert.equal(verifier.status().lastFailure, 'MUSIC_SCENE_BASELINE_NOT_READ');
  assert.equal(verifier.supports(create), false);
});

test('created instrument track is checked against a fresh live track inventory', async () => {
  const { verifier, calls } = harness();
  const request = { name: 'bitwig_create_track', arguments: { type: 'instrument', position: -1, name: 'Luna', confirm: true } };
  const response = result({ track: { id: 'track-1', name: 'Luna', type: 'Instrument' }, beforeCount: 0, actualCount: 1 });
  assert.equal(await verifier.verifyResult(request, response, scope), true, JSON.stringify(verifier.status()));
  assert.deepEqual(calls.map(call => call.name), ['bitwig_list_tracks']);
  assert.equal(await verifier.verifyResult(request, result({ track: { id: 'missing', name: 'Luna', type: 'Instrument' }, beforeCount: 0, actualCount: 1 }), scope), false);
  assert.equal(verifier.status().lastFailure, 'MUSIC_CREATED_TRACK_NOT_IN_LIVE_INVENTORY');
});

test('verifier resets its safe diagnostic code and reports scope/result uncertainty', async () => {
  const { verifier } = harness({ scopeIsCurrent: async () => false });
  const request = { name: 'bitwig_transport', arguments: { action: 'get' } };
  assert.equal(verifier.supports(request), true);
  assert.equal(await verifier.verifyResult(request, result({ executed: false }), scope), false);
  assert.equal(verifier.status().lastFailure, 'MUSIC_WORKFLOW_SCOPE_NOT_CURRENT');
  assert.equal(await verifier.verifyResult(request, { structuredContent: { success: true, verified: false, executed: false } }, scope), false);
  assert.equal(verifier.status().lastFailure, 'MUSIC_WORKFLOW_RESULT_VERIFIED_NOT_TRUE');
});

test('uncertain backend receipts report a safe reason without retaining their contents', async () => {
  const { verifier } = harness();
  const request = { name: 'bitwig_transport', arguments: { action: 'get' } };
  const cases = [
    [null, 'MUSIC_WORKFLOW_RESULT_STRUCTURED_CONTENT_MISSING'],
    [{ success: false, verified: false, executed: null, executionUnknown: true }, 'MUSIC_WORKFLOW_RESULT_EXECUTION_UNCERTAIN'],
    [{ success: false, verified: false, executed: true, guardExecutionUnknown: true }, 'MUSIC_WORKFLOW_RESULT_GUARD_EXECUTION_UNKNOWN'],
    [{ success: false, verified: false, executed: true, scopeUncertain: true }, 'MUSIC_WORKFLOW_RESULT_SCOPE_UNCERTAIN'],
    [{ success: false, verified: false, executed: true, nativeCallEvidence: { effectsTruncated: true } }, 'MUSIC_WORKFLOW_RESULT_NATIVE_EFFECTS_TRUNCATED'],
    [{ success: false, verified: false, executed: true, nativeCallEvidence: { untrackedMutationPossible: true } }, 'MUSIC_WORKFLOW_RESULT_UNTRACKED_MUTATION_POSSIBLE'],
    [{ success: false, verified: true, executed: true }, 'MUSIC_WORKFLOW_RESULT_SUCCESS_NOT_TRUE'],
    [{ success: true, verified: false, executed: true }, 'MUSIC_WORKFLOW_RESULT_VERIFIED_NOT_TRUE'],
    [{ success: true, verified: true, executed: true, noAutomaticRetry: false }, 'MUSIC_WORKFLOW_RESULT_RETRY_POLICY_NOT_CONFIRMED']
  ];
  for (const [value, expectedFailure] of cases) {
    const response = value ? { structuredContent: value } : {};
    assert.equal(await verifier.verifyResult(request, response, scope), false);
    assert.equal(verifier.status().lastFailure, expectedFailure);
  }
});

test('inserted instrument device is checked against a fresh complete device chain', async () => {
  const { verifier, calls } = harness();
  const request = { name: 'bitwig_insert_device', arguments: { track: { id: 'track-1' }, source: { kind: 'bitwig', id: 'known-id' }, expectedDeviceName: 'Polysynth', confirm: true } };
  const response = result({ trackId: 'track-1', device: { id: 'device-1', name: 'Polysynth' }, beforeCount: 0, actualCount: 1 });
  assert.equal(await verifier.verifyResult(request, response, scope), true, JSON.stringify(verifier.status()));
  assert.equal(calls[0].name, 'bitwig_list_devices');
  assert.equal(await verifier.verifyResult(request, result({ ...response.structuredContent, device: { name: 'Other' } }), scope), false);
});

test('new launcher MIDI clip is checked by slot, loop-length and empty note-grid reads', async () => {
  const { verifier, calls } = harness();
  const request = { name: 'bitwig_create_note_clip', arguments: { track: { id: 'track-1' }, sceneIndex: 3, lengthBeats: 4, confirm: true } };
  assert.equal(await verifier.verifyResult(request, result({ sceneIndex: 3, lengthBeats: 4, clipContext: 'clip-context' }), scope), true);
  assert.deepEqual(calls.map(call => call.name), ['bitwig_list_clips', 'bitwig_api_read', 'bitwig_get_notes']);
  assert.deepEqual(calls[0].args, {
    track: { id: 'track-1', nameMatch: 'exact' }, offset: 3, limit: 1
  }, 'clip verification must use a read-policy-approved single slot selector');
  assert.equal(await verifier.verifyResult(request, result({ sceneIndex: 2, lengthBeats: 4, clipContext: 'clip-context' }), scope), false);
});

test('independent backend reads admit only the exact conditional transport and loop-length reads', async () => {
  const { verifier } = harness();
  let admitted = 0;
  const reads = createOpenCodeSlimBackendReadTool({ service: {
    bridge: {},
    serial: { run: async () => { admitted++; return { success: true, verified: true, executed: false }; } },
    read: async () => ({ success: true }),
    call: async () => ({ success: true, verified: true, executed: false })
  } });
  await assert.rejects(reads('bitwig_transport', { action: 'stop' }), /MUSIC_INDEPENDENT_READ_NOT_READ_ONLY/);
  await assert.rejects(reads('bitwig_api_read', { path: 'transport.isPlaying', mode: 'normalized' }), /MUSIC_INDEPENDENT_READ_NOT_READ_ONLY/);
  await reads('bitwig_nudge_transport', { request: { action: 'state' } });
  await assert.rejects(reads('bitwig_nudge_transport', { request: { action: 'nudge', deltaBeats: 1, expectedCurrent: 0, context: 'ctx', confirm: true } }), /MUSIC_INDEPENDENT_READ_NOT_READ_ONLY/);
  await reads('bitwig_transport', { action: 'get' });
  await reads('bitwig_api_read', { path: 'launcherSelection.getLoopLength', mode: 'normalized' });
  await assert.rejects(reads('bitwig_list_scenes', { offset: 0, limit: 1 }), /MUSIC_INDEPENDENT_READ_NOT_READ_ONLY/);
  await reads('bitwig_list_scenes', { offset: 0, limit: 1024 });
  assert.equal(admitted, 4);
  assert.equal(verifier.supports({ name: 'bitwig_transport', arguments: { action: 'get' } }), true);
});

test('new MIDI notes are checked by channel, pitch, step, velocity and duration', async () => {
  const { verifier, calls } = harness();
  const request = { name: 'bitwig_set_notes', arguments: { cursor: 'selection', context: 'clip-context', confirm: true, notes: [
    { channel: 0, step: 4, pitch: 60, velocity: 64, duration: 0.5 }
  ] } };
  const response = result({ notes: [{ step: 4, pitch: 60 }] });
  assert.equal(await verifier.verifyResult(request, response, scope), true, JSON.stringify(verifier.status()));
  assert.equal(calls[0].name, 'bitwig_get_notes');
  assert.equal(calls[0].args.cells[0].pitch, 60);
  const { verifier: mismatch } = harness({ bitwig_get_notes: async args => ok({ data: {
    context: args.context, cursor: args.cursor, bindingRoot: 'launcherSelection', contextUnchanged: true, notesReadbackVerified: true, matchingReadPasses: 2,
    notes: [{ channel: 0, step: 4, pitch: 60, state: 'NoteOn', velocity: 0.5, duration: 0.25 }]
  } }) });
  assert.equal(await mismatch.verifyResult(request, response, scope), false);
});

test('an uncertain set-notes receipt reconciles only after an empty preflight and a changed exact readback', async () => {
  let readNumber = 0;
  const h = harness({ bitwig_get_notes: async args => {
    readNumber++;
    return ok({ data: {
      context: args.context, cursor: args.cursor,
      bindingRoot: args.cursor === 'selection' ? 'launcherSelection' : 'clip',
      contextUnchanged: true, notesReadbackVerified: true, matchingReadPasses: 2,
      notes: readNumber === 1 ? [] : [{
        channel: 0, step: 6, pitch: 61, state: 'NoteOn', velocity: 64 / 127, duration: 0.5, transpose: 0
      }]
    } });
  } });
  const request = { name: 'bitwig_set_notes', arguments: { cursor: 'selection', context: 'clip-context', confirm: true, notes: [
    { channel: 0, step: 6, pitch: 61, velocity: 64, duration: 0.5 }
  ] } };
  assert.equal(await h.verifier.prepareRequest(request, scope), true, JSON.stringify(h.verifier.status()));
  const receipt = { isError: false, structuredContent: {
    success: false, verified: false, executed: null, executionUnknown: true
  } };
  const proof = await h.verifier.verifyResult(request, receipt, scope);
  assert.deepEqual(proof, {
    proofType: 'NOTE_TARGET_STATE_VERIFIED_AFTER_UNCERTAIN_RECEIPT',
    targetStateVerified: true,
    executionUnknown: true,
    noAutomaticRetry: true,
    verificationCode: 'NOTE_TARGET_STATE_TRANSITION_MATCHED'
  });
  assert.equal(readNumber, 2, 'one preflight and one post-dispatch read; no write retry');
  assert.equal(h.calls.every(call => call.name === 'bitwig_get_notes'), true);
});

test('an explicit backend automatic-retry warning still blocks note receipt reconciliation', async () => {
  let readNumber = 0;
  const h = harness({ bitwig_get_notes: async args => {
    readNumber++;
    return ok({ data: {
      context: args.context, cursor: args.cursor,
      bindingRoot: args.cursor === 'selection' ? 'launcherSelection' : 'clip',
      contextUnchanged: true, notesReadbackVerified: true, matchingReadPasses: 2,
      notes: readNumber === 1 ? [] : [{
        channel: 0, step: 6, pitch: 61, state: 'NoteOn', velocity: 64 / 127, duration: 0.5, transpose: 0
      }]
    } });
  } });
  const request = { name: 'bitwig_set_notes', arguments: { cursor: 'selection', context: 'clip-context', confirm: true, notes: [
    { channel: 0, step: 6, pitch: 61, velocity: 64, duration: 0.5 }
  ] } };
  assert.equal(await h.verifier.prepareRequest(request, scope), true);
  const proof = await h.verifier.verifyResult(request, { isError: false, structuredContent: {
    success: false, verified: false, executed: null, executionUnknown: true, noAutomaticRetry: false
  } }, scope);
  assert.equal(proof, false);
  assert.equal(h.verifier.status().lastFailure, 'MUSIC_WORKFLOW_RESULT_EXECUTION_UNCERTAIN');
  assert.equal(readNumber, 1, 'explicit backend retry warning prevents post-dispatch reconciliation');
  assert.equal(h.calls.every(call => call.name === 'bitwig_get_notes'), true);
});

test('native effect uncertainty reconciles only when a full note-window read proves no collateral changes', async () => {
  const original = { channel: 0, step: 4, pitch: 64, state: 'NoteOn', velocity: 0.5, duration: 0.5, transpose: 0 };
  const created = { channel: 0, step: 14, pitch: 48, state: 'NoteOn', velocity: 64 / 127, duration: 0.5, transpose: 0 };
  let readNumber = 0;
  const h = harness({ bitwig_get_notes: async args => {
    readNumber++;
    return ok({ data: {
      context: args.context, cursor: args.cursor, bindingRoot: 'launcherSelection',
      contextUnchanged: true, notesReadbackVerified: true, matchingReadPasses: 2,
      notes: readNumber === 1 ? [original] : [original, created]
    } });
  } });
  const request = { name: 'bitwig_set_notes', arguments: { cursor: 'selection', context: 'clip-context', confirm: true, notes: [
    { channel: 0, step: 14, pitch: 48, velocity: 64, duration: 0.5 }
  ] } };
  assert.equal(await h.verifier.prepareRequest(request, scope), true, JSON.stringify(h.verifier.status()));
  const proof = await h.verifier.verifyResult(request, { isError: false, structuredContent: {
    success: false, verified: false, executed: true, noAutomaticRetry: true,
    nativeCallEvidence: { effectsTruncated: false, untrackedMutationPossible: true }
  } }, scope);
  assert.equal(proof?.targetStateVerified, true);
  assert.equal(proof?.executionUnknown, false, 'backend execution was known; only effect coverage needed reconciliation');
  assert.equal(readNumber, 2, 'full-window preflight and one full-window post-read; no retry');
  assert.equal(h.calls.every(call => !Object.hasOwn(call.args, 'cells')), true,
    'uncertain reconciliation must use the complete public note window');
});

test('note target readback does not hide a missing backend execution receipt', async () => {
  const created = { channel: 0, step: 14, pitch: 48, state: 'NoteOn', velocity: 64 / 127, duration: 0.5, transpose: 0 };
  let readNumber = 0;
  const h = harness({ bitwig_get_notes: async args => {
    readNumber++;
    return ok({ data: {
      context: args.context, cursor: args.cursor, bindingRoot: 'launcherSelection',
      contextUnchanged: true, notesReadbackVerified: true, matchingReadPasses: 2,
      notes: readNumber === 1 ? [] : [created]
    } });
  } });
  const request = { name: 'bitwig_set_notes', arguments: { cursor: 'selection', context: 'clip-context', confirm: true, notes: [
    { channel: 0, step: 14, pitch: 48, velocity: 64, duration: 0.5 }
  ] } };
  assert.equal(await h.verifier.prepareRequest(request, scope), true);
  const proof = await h.verifier.verifyResult(request, { isError: false, structuredContent: {
    success: true, verified: true, noAutomaticRetry: true,
    nativeCallEvidence: { effectsTruncated: true }
  } }, scope);
  assert.equal(proof?.targetStateVerified, true, 'the visible target transition is independently confirmed');
  assert.equal(proof?.executionUnknown, true, 'missing executed=true remains distinct from target-state proof');
  assert.equal(readNumber, 2, 'exactly one preflight and one post-dispatch read; no retry');
});

test('native effect uncertainty remains unconfirmed when another note in the window changes', async () => {
  const original = { channel: 0, step: 4, pitch: 64, state: 'NoteOn', velocity: 0.5, duration: 0.5, transpose: 0 };
  let readNumber = 0;
  const h = harness({ bitwig_get_notes: async args => {
    readNumber++;
    const after = readNumber > 1;
    return ok({ data: {
      context: args.context, cursor: args.cursor, bindingRoot: 'launcherSelection',
      contextUnchanged: true, notesReadbackVerified: true, matchingReadPasses: 2,
      notes: after ? [
        { ...original, duration: 0.25 },
        { channel: 0, step: 14, pitch: 48, state: 'NoteOn', velocity: 64 / 127, duration: 0.5, transpose: 0 }
      ] : [original]
    } });
  } });
  const request = { name: 'bitwig_set_notes', arguments: { cursor: 'selection', context: 'clip-context', confirm: true, notes: [
    { channel: 0, step: 14, pitch: 48, velocity: 64, duration: 0.5 }
  ] } };
  assert.equal(await h.verifier.prepareRequest(request, scope), true);
  assert.equal(await h.verifier.verifyResult(request, { isError: false, structuredContent: {
    success: false, verified: false, executed: true, noAutomaticRetry: true,
    nativeCallEvidence: { effectsTruncated: false, untrackedMutationPossible: true }
  } }, scope), false);
  assert.equal(h.verifier.status().lastFailure, 'MUSIC_NOTE_UNREQUESTED_WINDOW_CHANGE');
  assert.equal(readNumber, 2);
});

test('an existing set-notes target is rejected by preflight and cannot be upgraded from a matching read', async () => {
  const h = harness({ noteWindow: [{ channel: 0, step: 4, pitch: 60, state: 'NoteOn', velocity: 0.5, duration: 0.5, transpose: 0 }] });
  const request = { name: 'bitwig_set_notes', arguments: { cursor: 'selection', context: 'clip-context', confirm: true, notes: [
    { channel: 0, step: 4, pitch: 60, velocity: 64, duration: 0.5 }
  ] } };
  assert.equal(await h.verifier.prepareRequest(request, scope), false);
  assert.equal(h.verifier.status().lastFailure, 'MUSIC_NOTE_SET_TARGET_NOT_EMPTY');
  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0].name, 'bitwig_get_notes');
});

test('an uncertain edit-notes receipt requires expected-current values and a verified state transition', async () => {
  let readNumber = 0;
  const h = harness({ bitwig_get_notes: async args => {
    readNumber++;
    const before = readNumber === 1;
    return ok({ data: {
      context: args.context, cursor: args.cursor, bindingRoot: 'launcherSelection',
      contextUnchanged: true, notesReadbackVerified: true, matchingReadPasses: 2,
      notes: [{
        channel: 0, step: 6, pitch: 61, state: 'NoteOn',
        velocity: before ? 0.5 : 0.7, duration: before ? 0.5 : 0.75, transpose: before ? 0 : 2
      }]
    } });
  } });
  const request = { name: 'bitwig_edit_notes', arguments: { cursor: 'selection', context: 'clip-context', confirm: true, notes: [
    { channel: 0, step: 6, pitch: 61, expectedCurrent: { velocity: 0.5 }, changes: { velocity: 0.7, duration: 0.75, transpose: 2 } }
  ] } };
  assert.equal(await h.verifier.prepareRequest(request, scope), true, JSON.stringify(h.verifier.status()));
  const proof = await h.verifier.verifyResult(request, { isError: false, structuredContent: {
    success: false, verified: false, executed: null, executionUnknown: true, noAutomaticRetry: true
  } }, scope);
  assert.equal(proof?.targetStateVerified, true);
  assert.equal(proof?.executionUnknown, true);
  assert.equal(readNumber, 2);
  assert.equal(h.calls.every(call => call.name === 'bitwig_get_notes'), true);
});

test('a mismatching post-read or scope uncertainty never upgrades an uncertain note receipt', async () => {
  const request = { name: 'bitwig_set_notes', arguments: { cursor: 'selection', context: 'clip-context', confirm: true, notes: [
    { channel: 0, step: 6, pitch: 61, velocity: 64, duration: 0.5 }
  ] } };
  let readNumber = 0;
  const mismatch = harness({ bitwig_get_notes: async args => {
    readNumber++;
    return ok({ data: {
      context: args.context, cursor: args.cursor, bindingRoot: 'launcherSelection', contextUnchanged: true,
      notesReadbackVerified: true, matchingReadPasses: 2,
      notes: readNumber === 1 ? [] : [{ channel: 0, step: 6, pitch: 61, state: 'NoteOn', velocity: 0.2, duration: 0.25 }]
    } });
  } });
  assert.equal(await mismatch.verifier.prepareRequest(request, scope), true);
  const receipt = { isError: false, structuredContent: {
    success: false, verified: false, executed: null, executionUnknown: true, noAutomaticRetry: true
  } };
  assert.equal(await mismatch.verifier.verifyResult(request, receipt, scope), false);
  assert.equal(mismatch.verifier.status().lastFailure, 'MUSIC_NOTE_VELOCITY_MISMATCH');

  let scopeChecks = 0;
  const scopeUncertain = harness({
    scopeIsCurrent: async () => ++scopeChecks <= 2,
    bitwig_get_notes: async args => ok({ data: {
      context: args.context, cursor: args.cursor, bindingRoot: 'launcherSelection', contextUnchanged: true,
      notesReadbackVerified: true, matchingReadPasses: 2, notes: []
    } })
  });
  assert.equal(await scopeUncertain.verifier.prepareRequest(request, scope), true);
  assert.equal(await scopeUncertain.verifier.verifyResult(request, receipt, scope), false);
  assert.equal(scopeUncertain.verifier.status().lastFailure, 'MUSIC_WORKFLOW_SCOPE_NOT_CURRENT');
});

test('MIDI pitch-coordinate edits move the selected note and independently check source and destination cells', async () => {
  const { verifier, calls } = harness({ bitwig_get_notes: async args => ok({ data: {
    context: args.context,
    cursor: args.cursor,
    bindingRoot: 'launcherSelection',
    contextUnchanged: true,
    notesReadbackVerified: true,
    matchingReadPasses: 2,
    notes: [{ channel: 0, step: 4, pitch: 62, state: 'NoteOn', velocity: 64 / 127, duration: 0.5, transpose: 0 }]
  } }) });
  const request = { name: 'bitwig_transform_notes', arguments: {
    cursor: 'selection', context: 'clip-context', confirm: true,
    transform: { action: 'moveStep', notes: [{
      channel: 0, step: 4, pitch: 60, dx: 0, dy: 2,
      expectedCurrent: { velocity: 64 / 127, duration: 0.5, transpose: 0 }
    }] }
  } };
  assert.equal(await verifier.verifyResult(request, result({ moved: true }), scope), true, JSON.stringify(verifier.status()));
  assert.equal(calls[0].name, 'bitwig_get_notes');
  assert.deepEqual(calls[0].args.cells, [{ step: 4, pitch: 60 }, { step: 4, pitch: 62 }]);
});

test('edited MIDI expressions and cue-marker position are checked against subsequent public reads', async () => {
  const { verifier, calls } = harness();
  const edit = { name: 'bitwig_edit_notes', arguments: { cursor: 'selection', context: 'clip-context', confirm: true, notes: [
    { channel: 0, step: 4, pitch: 60, expectedCurrent: { velocity: 64 / 127 }, changes: { velocity: 64 / 127, duration: 0.5, transpose: 2 } }
  ] } };
  assert.equal(await verifier.verifyResult(edit, result({ actual: [{ channel: 0, step: 4, pitch: 60 }] }), scope), true, JSON.stringify(verifier.status()));
  const marker = { name: 'bitwig_create_cue_marker', arguments: {
    expectedPositionBeats: 16, name: 'Verse', confirm: true,
    acknowledgeNoAutomaticRollback: true,
    acknowledgeUnverifiedMarkerIdentity: true,
    expectedScope: scope, markerContext: 'marker-context', transportContext: 'transport-context'
  } };
  assert.equal(await verifier.verifyResult(marker, result({ index: 0, marker: { index: 0, name: 'Verse', positionBeats: 16 }, before: { totalCount: 0 } }), scope), true, JSON.stringify(verifier.status()));
  assert.deepEqual(calls.slice(-1)[0], { name: 'bitwig_cue_markers', args: { request: { action: 'window' } } });
});

test('an uncertain result or a scope change cannot pass the music verifier', async () => {
  const h = harness();
  const request = { name: 'bitwig_create_track', arguments: { type: 'instrument', confirm: true } };
  assert.equal(await h.verifier.verifyResult(request, { structuredContent: { success: true, verified: false, executed: null, executionUnknown: true } }, scope), false);
  const stale = createOpenCodeSlimMusicWorkflowVerifier({ readTool: async () => ok(), scopeIsCurrent: async () => false });
  assert.equal(await stale.verifyResult(request, result({ track: { id: 'track-1', name: 'Luna', type: 'Instrument' }, beforeCount: 0, actualCount: 1 }), scope), false);
});
