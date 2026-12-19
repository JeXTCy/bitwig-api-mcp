import { createHash } from 'node:crypto';

// Synthetic caller/protocol frames for selection tests only. They do not
// represent Extension dispatcher receipts or Bitwig runtime acceptance.
const hash = value => createHash('sha256').update(value).digest('hex');
const stamp = value => ({ value, epoch: 1, revision: 1 });

export function selectionScope() {
  return {
    project: 'Selection Test Project',
    projectRootId: '10000000-0000-4000-8000-000000000001',
    rootRevision: 1,
    nameRevision: 1,
    extension: {
      instance: '20000000-0000-4000-8000-000000000001',
      build: 'a'.repeat(64)
    }
  };
}

export function selectionTrackRows({ count = 19, offset = 0, selectedEditor = 'id0', selectedMixer = 'id0' } = {}) {
  return Array.from({ length: Math.min(16, count - offset) }, (_, windowIndex) => {
    const bankIndex = offset + windowIndex;
    const id = bankIndex === count - 1 ? 'master' : `id${bankIndex}`;
    return {
      id,
      bankIndex,
      index: bankIndex,
      windowIndex,
      exists: true,
      name: id === 'master' ? 'Master' : `Track ${bankIndex}`,
      position: bankIndex,
      trackType: id === 'master' ? 'Master' : 'Audio',
      isGroup: false,
      editorSelected: id === selectedEditor,
      mixerSelected: id === selectedMixer,
      editorRevision: 1,
      mixerRevision: 1
    };
  });
}

function trackBankState({ count, offset, project, projectRootId, buildId, extensionInstanceId, selectionRows }) {
  const observed = {
    'project.getRootTrackGroup.channelId': stamp(projectRootId),
    'application.projectName': stamp(project),
    'tracks.itemCount': stamp(count),
    'tracks.scrollPosition': stamp(offset),
    'tracks.exists': stamp(true)
  };
  const rowFields = ['exists', 'channelId', 'name', 'position', 'trackType', 'isGroup'];
  const fields = {};
  const bankItems = selectionRows.map(row => ({
    id: row.id,
    bankIndex: row.bankIndex,
    windowIndex: row.windowIndex,
    exists: true,
    name: row.name,
    position: row.position,
    trackType: row.trackType,
    isGroup: row.isGroup
  }));
  for (const row of bankItems) {
    const values = {
      exists: row.exists,
      channelId: row.id,
      name: row.name,
      position: row.position,
      trackType: row.trackType,
      isGroup: row.isGroup
    };
    for (const field of rowFields) {
      const path = `tracks.${row.windowIndex}.${field}`;
      observed[path] = stamp(values[field]);
      fields[path] = {
        source: 'PUBLIC_GETTER_MATCHES_EXISTING_CALLBACK',
        callbackEpoch: 1,
        callbackRevision: 1,
        minimumCallbackEpoch: 1,
        callbackAfterFence: false
      };
    }
  }

  const scrollFrameContext = JSON.stringify({ scope: 'tracks', count, offset, project, projectRootId });
  const scrollContext = hash(scrollFrameContext);
  const rowFreshnessEvidence = { mode: 'stableGetters', fields };
  const frameContext = JSON.stringify([
    scrollFrameContext,
    true,
    observed,
    bankItems,
    'identity',
    rowFreshnessEvidence
  ]);
  return {
    scope: 'tracks',
    profile: 'identity',
    detailFields: [],
    exists: true,
    count,
    offset,
    size: 16,
    capacity: 16,
    ownerTrackId: null,
    project,
    projectRootId,
    buildId,
    extensionInstanceId,
    itemsIncluded: true,
    items: bankItems,
    observed,
    scrollFrameContext,
    scrollContext,
    frameContext,
    context: hash(frameContext),
    rowFreshnessEvidence
  };
}

function observation(id, exists = true) {
  return {
    channelId: stamp(exists ? id : null),
    exists: stamp(exists)
  };
}

function primaryProof(observed) {
  const fields = {};
  for (const field of ['channelId', 'exists']) {
    const stampValue = observed[field];
    fields[`selectedTrack.${field}`] = {
      source: 'PUBLIC_GETTER_MATCHES_EXISTING_CALLBACK',
      callbackEpoch: stampValue.epoch,
      callbackRevision: stampValue.revision,
      minimumCallbackEpoch: 0,
      callbackAfterFence: stampValue.epoch > 0
    };
  }
  return { mode: 'stableGetters', fields };
}

export function selectionWindowReceipt({
  count = 19,
  offset = 0,
  project = 'Selection Test Project',
  projectRootId = '10000000-0000-4000-8000-000000000001',
  buildId = 'a'.repeat(64),
  extensionInstanceId = '20000000-0000-4000-8000-000000000001',
  selectedEditor = 'id0',
  selectedMixer = 'id0',
  primaryTrackId = 'id0',
  wrongOwner = false,
  incomplete = false,
  sampleBase = 0
} = {}) {
  const rows = selectionTrackRows({ count, offset, selectedEditor, selectedMixer });
  const actual = trackBankState({ count, offset, project, projectRootId, buildId, extensionInstanceId, selectionRows: rows });
  const masterRow = rows.find(row => row.id === 'master') ?? {
    id: 'master', editorSelected: selectedEditor === 'master', mixerSelected: selectedMixer === 'master',
    editorRevision: 1, mixerRevision: 1
  };
  const primaryObserved = observation(primaryTrackId, primaryTrackId !== null);
  const page = {
    count,
    offset,
    primaryTrackId,
    items: rows.map(row => ({
      ...row,
      ...(wrongOwner ? { id: `wrong-${row.id}` } : {}),
      ...(incomplete ? { editorRevision: 0 } : {})
    })),
    master: {
      id: 'master',
      editorSelected: masterRow.editorSelected,
      mixerSelected: masterRow.mixerSelected,
      editorRevision: masterRow.editorRevision,
      mixerRevision: masterRow.mixerRevision
    },
    masterObserved: observation('master'),
    primaryObserved,
    primaryFreshnessEvidence: primaryProof(primaryObserved),
    callbackRefreshEvidence: {},
    readAt: sampleBase + 1
  };
  const samples = [1, 2].map((increment, index) => ({
    sampleTick: sampleBase + increment,
    frameContext: actual.frameContext,
    selection: structuredClone(page)
  }));
  for (const sample of samples) {
    const selection = structuredClone(sample.selection);
    delete selection.readAt;
    sample.selection = selection;
    sample.frameContext = JSON.stringify([sample.frameContext, selection]);
    sample.context = hash(sample.frameContext);
  }

  return {
    success: true,
    verified: true,
    executed: false,
    executionUnknown: false,
    guardExecutionUnknown: false,
    state: 'OBSERVED_STATE_READ',
    action: 'state',
    scope: 'tracks',
    before: { ...actual, sampleTick: sampleBase },
    actual: { ...actual, sampleTick: sampleBase + 2 },
    samples: [
      { ...actual, sampleTick: sampleBase + 1 },
      { ...actual, sampleTick: sampleBase + 2 }
    ],
    getterPasses: 2,
    primaryFreshnessMode: 'stableGetters',
    primaryGetterFreshnessVerified: true,
    callbackRefreshMode: 'ifMissing',
    callbackRefreshRegistrationLimit: 32,
    callbackRefreshRegistrationsPerInstance: 0,
    callbackRefreshEvidence: {},
    selectionValuesVerified: true,
    selectionSamples: samples,
    data: page,
    nativeCallEvidence: {
      available: true,
      entered: 0,
      returned: 0,
      effects: [],
      untrackedMutationPossible: false
    },
    guardCallEvidence: {
      available: true,
      entered: 0,
      returned: 0,
      untrackedMutationPossible: false
    }
  };
}
