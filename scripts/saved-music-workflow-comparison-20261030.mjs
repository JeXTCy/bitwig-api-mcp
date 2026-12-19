// Compare caller-supplied, already captured snapshots for the Full191 music
// workflow. This module performs no native reads and grants no lifecycle or
// persistence claims; a separate collector must establish provenance.
import { isDeepStrictEqual } from 'node:util';

const localErrors = new WeakSet();
const projectName = 'MCP TEST Full191 Music Workflow';
const buildId = 'c3e76a862c18b3f4356d60e3f878264a008e844102ef849968aa3d79a0d492ce';
const requiredPitchLabels = new Set(['F#2', 'A2', 'C#3', 'E3']);
const safeObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const safeText = (value, max = 256) => typeof value === 'string' && value.length > 0 && value.length <= max && !/[\u0000-\u001f\u007f]/.test(value);
const finite = value => typeof value === 'number' && Number.isFinite(value);
const int = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
const uuid = value => typeof value === 'string' && /^[a-f0-9-]{36}$/i.test(value);
const sha256 = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

function need(condition, code) {
  if (condition) return;
  const error = new Error(code);
  localErrors.add(error);
  throw error;
}

function hasUnknown(value, depth = 0) {
  if (depth > 24) return true;
  if (Array.isArray(value)) return value.some(item => hasUnknown(item, depth + 1));
  if (!safeObject(value)) return false;
  for (const [key, child] of Object.entries(value)) {
    const normalized = key.toLowerCase();
    if (['unknown', 'executionunknown', 'guardreadunknown', 'uncertain', 'truncated', 'stale', 'overflow'].includes(normalized)
      && child !== false && child !== null && child !== undefined && child !== 0 && child !== '') return true;
    if (normalized === 'executed' && child === null) return true;
    if (hasUnknown(child, depth + 1)) return true;
  }
  return false;
}

function checkExpectedScope(scope, expected) {
  need(safeObject(scope) && safeObject(expected), 'MUSIC_SNAPSHOT_SCOPE_INVALID');
  need(scope.project === projectName && expected.project === projectName, 'MUSIC_SNAPSHOT_PROJECT_MISMATCH');
  need(scope.buildId === buildId && expected.buildId === buildId, 'MUSIC_SNAPSHOT_BUILD_MISMATCH');
  need(uuid(scope.projectRootId) && scope.projectRootId === expected.projectRootId, 'MUSIC_SNAPSHOT_ROOT_MISMATCH');
  need(uuid(scope.extensionInstanceId) && scope.extensionInstanceId === expected.extensionInstanceId, 'MUSIC_SNAPSHOT_INSTANCE_MISMATCH');
  return { project: projectName, buildId };
}

function normalizeProjectFile(file) {
  need(safeObject(file), 'MUSIC_SNAPSHOT_FILE_INVALID');
  const absoluteWindowsPath = /^[a-z]:[\\/].+/i.test(file.path) || /^\\\\[^\\]+\\[^\\]+/.test(file.path);
  need(absoluteWindowsPath && safeText(file.path, 2048), 'MUSIC_SNAPSHOT_FILE_INVALID');
  need(int(file.bytes, 1, Number.MAX_SAFE_INTEGER) && sha256(file.sha256), 'MUSIC_SNAPSHOT_FILE_INVALID');
  return { path: file.path.replaceAll('/', '\\').toLowerCase(), bytes: file.bytes, sha256: file.sha256 };
}

function normalizeTracks(inventory) {
  need(safeObject(inventory) && inventory.complete === true && inventory.offset === 0, 'MUSIC_SNAPSHOT_TRACK_INVENTORY_INCOMPLETE');
  need(Array.isArray(inventory.items) && int(inventory.totalItems, 1, 512)
    && inventory.totalItems === inventory.items.length && inventory.returned === inventory.items.length,
  'MUSIC_SNAPSHOT_TRACK_INVENTORY_INCOMPLETE');
  const ids = new Set();
  const tracks = inventory.items.map(track => {
    need(safeObject(track) && uuid(track.id) && safeText(track.name) && safeText(track.type), 'MUSIC_SNAPSHOT_TRACK_INVALID');
    need(!ids.has(track.id), 'MUSIC_SNAPSHOT_DUPLICATE_TRACK');
    ids.add(track.id);
    need(typeof track.armed === 'boolean' && typeof track.muted === 'boolean'
      && typeof track.solo === 'boolean' && typeof track.activated === 'boolean', 'MUSIC_SNAPSHOT_TRACK_STATE_INVALID');
    need(Array.isArray(track.groupPath) && track.groupPath.length <= 32
      && track.groupPath.every(part => safeText(part)), 'MUSIC_SNAPSHOT_TRACK_PATH_INVALID');
    return {
      id: track.id,
      name: track.name,
      type: track.type,
      groupPath: [...track.groupPath],
      armed: track.armed,
      muted: track.muted,
      solo: track.solo,
      activated: track.activated
    };
  }).sort((a, b) => a.id.localeCompare(b.id));
  return tracks;
}

function normalizeParameters(parameters) {
  need(safeObject(parameters) && parameters.complete === true && parameters.offset === 0, 'MUSIC_SNAPSHOT_PARAMETER_INVENTORY_INCOMPLETE');
  need(Array.isArray(parameters.items) && int(parameters.totalItems, 0, 4096)
    && parameters.totalItems === parameters.items.length && parameters.returned === parameters.items.length,
  'MUSIC_SNAPSHOT_PARAMETER_INVENTORY_INCOMPLETE');
  const ids = new Set();
  return parameters.items.map(parameter => {
    need(safeObject(parameter) && safeText(parameter.id) && safeText(parameter.name), 'MUSIC_SNAPSHOT_PARAMETER_INVALID');
    need(!ids.has(parameter.id), 'MUSIC_SNAPSHOT_DUPLICATE_PARAMETER');
    ids.add(parameter.id);
    const hasRaw = parameter.rawValue !== undefined;
    const hasNormalized = parameter.normalizedValue !== undefined;
    const hasDisplay = parameter.displayValue !== undefined;
    need(hasRaw || hasNormalized || hasDisplay, 'MUSIC_SNAPSHOT_PARAMETER_VALUE_MISSING');
    if (hasRaw) need(finite(parameter.rawValue), 'MUSIC_SNAPSHOT_PARAMETER_VALUE_INVALID');
    if (hasNormalized) need(finite(parameter.normalizedValue) && parameter.normalizedValue >= 0 && parameter.normalizedValue <= 1,
      'MUSIC_SNAPSHOT_PARAMETER_VALUE_INVALID');
    if (hasDisplay) need(safeText(parameter.displayValue, 128), 'MUSIC_SNAPSHOT_PARAMETER_VALUE_INVALID');
    need(parameter.unit === null || parameter.unit === undefined || safeText(parameter.unit, 64), 'MUSIC_SNAPSHOT_PARAMETER_UNIT_INVALID');
    return {
      id: parameter.id,
      name: parameter.name,
      ...(hasRaw ? { rawValue: parameter.rawValue } : {}),
      ...(hasNormalized ? { normalizedValue: parameter.normalizedValue } : {}),
      ...(hasDisplay ? { displayValue: parameter.displayValue } : {}),
      unit: parameter.unit ?? null
    };
  }).sort((a, b) => a.id.localeCompare(b.id));
}

function normalizeDevices(inventory) {
  need(safeObject(inventory) && inventory.complete === true && inventory.offset === 0, 'MUSIC_SNAPSHOT_DEVICE_INVENTORY_INCOMPLETE');
  need(Array.isArray(inventory.items) && int(inventory.totalItems, 0, 256)
    && inventory.totalItems === inventory.items.length && inventory.returned === inventory.items.length,
  'MUSIC_SNAPSHOT_DEVICE_INVENTORY_INCOMPLETE');
  const paths = new Set();
  const devices = inventory.items.map(device => {
    need(safeObject(device) && safeText(device.route, 512) && safeText(device.name) && safeText(device.type), 'MUSIC_SNAPSHOT_DEVICE_INVALID');
    need(typeof device.enabled === 'boolean' && Array.isArray(device.chainPath)
      && device.chainPath.length <= 32 && device.chainPath.every(index => int(index, 0, 4095)), 'MUSIC_SNAPSHOT_DEVICE_PATH_INVALID');
    const path = JSON.stringify(device.chainPath);
    need(!paths.has(path), 'MUSIC_SNAPSHOT_DUPLICATE_DEVICE');
    paths.add(path);
    return {
      chainPath: [...device.chainPath],
      name: device.name,
      type: device.type,
      enabled: device.enabled,
      parameters: normalizeParameters(device.parameters)
    };
  }).sort((a, b) => JSON.stringify(a.chainPath).localeCompare(JSON.stringify(b.chainPath)));
  return devices;
}

function normalizeClip(clip) {
  need(safeObject(clip) && int(clip.sceneIndex, 0, 4095) && typeof clip.slotExists === 'boolean'
    && (clip.name === null || safeText(clip.name)) && typeof clip.hasContent === 'boolean'
    && (clip.lengthBeats === null || (finite(clip.lengthBeats) && clip.lengthBeats >= 0)), 'MUSIC_SNAPSHOT_CLIP_INVALID');
  for (const key of ['isPlaying', 'isPlaybackQueued', 'isRecording', 'isRecordingQueued', 'isStopQueued']) {
    need(typeof clip[key] === 'boolean', 'MUSIC_SNAPSHOT_CLIP_ACTIVE_OR_UNKNOWN');
  }
  return {
    sceneIndex: clip.sceneIndex,
    slotExists: clip.slotExists,
    name: clip.name,
    hasContent: clip.hasContent,
    lengthBeats: clip.lengthBeats,
    isPlaying: clip.isPlaying,
    isPlaybackQueued: clip.isPlaybackQueued,
    isRecording: clip.isRecording,
    isRecordingQueued: clip.isRecordingQueued,
    isStopQueued: clip.isStopQueued
  };
}

function normalizeNotes(inventory) {
  need(safeObject(inventory) && inventory.complete === true && inventory.offset === 0, 'MUSIC_SNAPSHOT_NOTE_INVENTORY_INCOMPLETE');
  need(Array.isArray(inventory.items) && int(inventory.totalItems, 0, 16384)
    && inventory.totalItems === inventory.items.length && inventory.returned === inventory.items.length,
  'MUSIC_SNAPSHOT_NOTE_INVENTORY_INCOMPLETE');
  const identities = new Set();
  const notes = inventory.items.map(note => {
    need(safeObject(note) && int(note.channel, 0, 15) && int(note.step, 0, 127)
      && int(note.midiNote, 0, 127) && int(note.velocity, 1, 127)
      && finite(note.durationBeats) && note.durationBeats > 0 && safeText(note.uiPitchLabel, 32), 'MUSIC_SNAPSHOT_NOTE_INVALID');
    const identity = `${note.channel}:${note.step}:${note.midiNote}`;
    need(!identities.has(identity), 'MUSIC_SNAPSHOT_DUPLICATE_NOTE');
    identities.add(identity);
    return {
      channel: note.channel,
      step: note.step,
      midiNote: note.midiNote,
      uiPitchLabel: note.uiPitchLabel,
      velocity: note.velocity,
      durationBeats: note.durationBeats
    };
  }).sort((a, b) => a.channel - b.channel || a.step - b.step || a.midiNote - b.midiNote);
  return notes;
}

function normalizeSample(sample, expected, phase) {
  need(safeObject(sample) && !hasUnknown(sample), 'MUSIC_SNAPSHOT_UNCERTAIN_SAMPLE');
  need(sample.phase === phase, 'MUSIC_SNAPSHOT_PHASE_INVALID');
  need(int(sample.sampleOrdinal, 0, 1), 'MUSIC_SNAPSHOT_ORDINAL_INVALID');
  const checkedScope = checkExpectedScope(sample.scope, expected);
  need(safeObject(sample.project) && typeof sample.project.modified === 'boolean'
    && finite(sample.project.tempoBpm) && sample.project.tempoBpm > 0
    && int(sample.project.timeSignature?.numerator, 1, 64) && int(sample.project.timeSignature?.denominator, 1, 64),
  'MUSIC_SNAPSHOT_PROJECT_STATE_INVALID');
  need(safeObject(sample.transport) && typeof sample.transport.playing === 'boolean' && typeof sample.transport.recording === 'boolean',
    'MUSIC_SNAPSHOT_TRANSPORT_STATE_INVALID');
  return {
    scope: checkedScope,
    project: {
      tempoBpm: sample.project.tempoBpm,
      timeSignature: { numerator: sample.project.timeSignature.numerator, denominator: sample.project.timeSignature.denominator },
      modified: sample.project.modified,
      file: normalizeProjectFile(sample.project.file)
    },
    transport: { playing: sample.transport.playing, recording: sample.transport.recording },
    tracks: normalizeTracks(sample.trackInventory),
    devices: normalizeDevices(sample.deviceInventory),
    clip: normalizeClip(sample.clip),
    notes: normalizeNotes(sample.noteInventory)
  };
}

function meetsWorkflow(snapshot) {
  const targetTracks = snapshot.tracks.filter(track => track.name === 'TEST Forest Synth' && track.type.toLowerCase() === 'instrument');
  const nativeInstruments = snapshot.devices.filter(device => ['polymer', 'polysynth'].includes(device.name.toLowerCase()));
  const labels = new Set(snapshot.notes.map(note => note.uiPitchLabel));
  return snapshot.project.modified === false
    && snapshot.project.tempoBpm === 150
    && snapshot.project.timeSignature.numerator === 4
    && snapshot.project.timeSignature.denominator === 4
    && snapshot.transport.playing === false
    && snapshot.transport.recording === false
    && targetTracks.length === 1
    && targetTracks[0].armed === false
    && nativeInstruments.length === 1
    && snapshot.clip.slotExists === true
    && snapshot.clip.hasContent === true
    && snapshot.clip.lengthBeats === 16
    && snapshot.clip.isPlaying === false
    && snapshot.clip.isPlaybackQueued === false
    && snapshot.clip.isRecording === false
    && snapshot.clip.isRecordingQueued === false
    && snapshot.clip.isStopQueued === false
    && [...requiredPitchLabels].every(label => labels.has(label));
}

function validatePhase(samples, expected, phase) {
  need(Array.isArray(samples) && samples.length === 2, 'MUSIC_SNAPSHOT_DOUBLE_SAMPLES_REQUIRED');
  const normalized = samples.map(sample => normalizeSample(sample, expected, phase));
  need(new Set(samples.map(sample => sample.sampleOrdinal)).size === 2, 'MUSIC_SNAPSHOT_ORDINAL_INVALID');
  need(isDeepStrictEqual(normalized[0], normalized[1]), 'MUSIC_SNAPSHOT_DOUBLE_SAMPLES_DISAGREE');
  return normalized[0];
}

export function compareSavedMusicWorkflowSnapshots(input) {
  const base = {
    nativeActionsAllowed: false,
    nativeOriginVerified: false,
    independentReadbacksVerified: false,
    saveVerified: false,
    reopenVerified: false,
    persistenceVerified: false,
    absolutePitchVerified: false,
    audioVerified: false,
    completeProjectContentVerified: false
  };
  try {
    need(safeObject(input), 'MUSIC_SNAPSHOT_INPUT_INVALID');
    const beforeScope = input.expectedBeforeScope;
    const afterScope = input.expectedAfterScope;
    need(safeObject(beforeScope) && safeObject(afterScope)
      && beforeScope.project === projectName && afterScope.project === projectName
      && beforeScope.buildId === buildId && afterScope.buildId === buildId,
    'MUSIC_SNAPSHOT_CROSS_PHASE_SCOPE_MISMATCH');
    const before = validatePhase(input.beforeSave, beforeScope, 'before-save');
    const after = validatePhase(input.afterReopen, afterScope, 'after-reopen');
    need(before.scope.project === after.scope.project && before.scope.buildId === after.scope.buildId,
      'MUSIC_SNAPSHOT_CROSS_PHASE_SCOPE_MISMATCH');
    const changedSections = ['project', 'transport', 'tracks', 'devices', 'clip', 'notes']
      .filter(key => !isDeepStrictEqual(before[key], after[key]));
    return {
      ...base,
      status: changedSections.length ? 'SUPPLIED_MUSIC_SNAPSHOTS_DIFFER' : 'SUPPLIED_MUSIC_SNAPSHOTS_EQUIVALENT',
      suppliedSnapshotComparisonPassed: changedSections.length === 0,
      workflowRequirementsSatisfied: meetsWorkflow(before) && meetsWorkflow(after),
      workflowRequirementsByPhase: { beforeSave: meetsWorkflow(before), afterReopen: meetsWorkflow(after) },
      changedSections,
      trackCount: before.tracks.length,
      deviceCount: before.devices.length,
      parameterCount: before.devices.reduce((sum, device) => sum + device.parameters.length, 0),
      noteCount: before.notes.length,
      scopeBindingSource: 'CALLER_SUPPLIED_EXPECTATIONS_ONLY',
      limitation: 'This pure comparator checks supplied project, track, device, parameter, clip and note fields only. It does not collect native reads or prove Save, Reopen, persistence, absolute pitch, audio or complete project coverage.'
    };
  } catch (error) {
    return {
      ...base,
      status: 'MUSIC_SNAPSHOT_EVIDENCE_REJECTED',
      suppliedSnapshotComparisonPassed: false,
      error: { code: localErrors.has(error) ? error.message : 'MUSIC_SNAPSHOT_EVIDENCE_INVALID' }
    };
  }
}
