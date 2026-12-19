import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const byName = new Map(definitions.map(definition => [definition.name, definition]));
const project = 'Offline Groove Profile SDK Test';
const projectRootId = 'offline-groove-profile-root';
const beforeContext = 'synthetic-groove-profile-context-before';
const afterContext = 'synthetic-groove-profile-context-after';
const fields = ['enabled', 'shuffleAmount', 'shuffleRate', 'accentAmount', 'accentRate', 'accentPhase'];
const initialProfile = {
  enabled: 0,
  shuffleAmount: 0.2,
  shuffleRate: 0.125,
  accentAmount: 0.3,
  accentRate: 0.25,
  accentPhase: 0.4,
};
const requestedShuffleAmount = 0.35;
const guardValues = {
  'application.projectName': project,
  'project.getRootTrackGroup.channelId': projectRootId,
  'project.getRootTrackGroup.exists': true,
  'transport.exists': true,
  'transport.isPlaying': false,
  'transport.isArrangerRecordEnabled': false,
  'transport.isArrangerAutomationWriteEnabled': false,
  'transport.isClipLauncherAutomationWriteEnabled': false,
};
const profilePath = key => `groove.get${key[0].toUpperCase()}${key.slice(1)}`;

function captureData(profile, context, revisions) {
  const observedRevisions = Object.fromEntries(Object.keys(guardValues).map(path => [path, 1]));
  for (const key of fields) {
    const path = profilePath(key);
    for (const suffix of ['', '.value', '.exists', '.displayedValue']) {
      observedRevisions[path + suffix] = revisions[path + suffix];
    }
  }
  return {
    context,
    profile: structuredClone(profile),
    display: Object.fromEntries(fields.map(key => [key, profile[key].toFixed(3)])),
    guards: structuredClone(guardValues),
    observedRevisions,
    units: 'normalized_0_to_1',
    rawRangeKnown: false,
    rateMusicalMappingKnown: false,
    numericGetterProofRequired: [],
    observerRevisionCreated: false,
  };
}

function syntheticProfileReceipt(action, data, { executed = false, before = data } = {}) {
  return {
    success: true,
    verified: true,
    executed,
    executionUnknown: false,
    guardExecutionUnknown: false,
    action,
    state: action === 'state' ? 'OBSERVED_STATE_READ' : 'TARGET_STATE_VERIFIED',
    getterPasses: 2,
    before: structuredClone(before),
    actual: structuredClone(data),
    audioVerified: false,
    clipGrooveAssignmentVerified: false,
    undoVerified: false,
    nativeBitwigVerified: false,
    syntheticFixture: 'offline_groove_profile_sdk_only',
  };
}

test('registered groove profile SDK applies one disabled-profile field and a separate getter confirms all six values', async () => {
  const getTool = byName.get('bitwig_get_groove_profile');
  const applyTool = byName.get('bitwig_apply_groove_profile');
  assert.ok(getTool, 'the Full192 registry contains bitwig_get_groove_profile');
  assert.ok(applyTool, 'the Full192 registry contains bitwig_apply_groove_profile');

  const getArgs = z.object(getTool.schema).strict().parse({});
  const initialRevisions = {};
  for (const key of fields) {
    const path = profilePath(key);
    for (const suffix of ['', '.value', '.exists', '.displayedValue']) initialRevisions[path + suffix] = 7;
  }
  const values = structuredClone(initialProfile);
  const revisions = structuredClone(initialRevisions);
  const commands = [];
  let mutationCount = 0;

  const service = {
    bridge: { connected: false, compatible: false, state: null },
    async call(command) {
      commands.push(structuredClone(command));
      assert.equal(command.op, 'grooveProfile');

      if (command.action === 'state') {
        const context = mutationCount === 0 ? beforeContext : afterContext;
        return syntheticProfileReceipt('state', captureData(values, context, revisions));
      }

      assert.equal(command.action, 'apply');
      assert.equal(command.context, beforeContext);
      assert.deepEqual(command.expectedCurrent, initialProfile,
        'the write uses the complete profile observed by the initial registered getter');
      assert.deepEqual(command.changes, { shuffleAmount: requestedShuffleAmount });
      assert.equal(command.confirm, true);
      assert.equal(command.acknowledgeProjectWideChange, true);
      assert.equal(command.dryRun, false);
      assert.equal(values.enabled, 0, 'the synthetic profile remains disabled during the value change');
      assert.equal(values.shuffleAmount, initialProfile.shuffleAmount);

      const before = captureData(values, beforeContext, revisions);
      values.shuffleAmount = requestedShuffleAmount;
      const path = profilePath('shuffleAmount');
      revisions[path]++;
      revisions[path + '.value']++;
      revisions[path + '.displayedValue']++;
      mutationCount++;
      const actual = captureData(values, afterContext, revisions);
      return {
        ...syntheticProfileReceipt('apply', actual, { executed: true, before }),
        requested: { shuffleAmount: requestedShuffleAmount },
        plannedOrder: ['shuffleAmount'],
        completedFields: ['shuffleAmount'],
        currentField: 'shuffleAmount',
        noOp: false,
        atomic: false,
        partialChangesPossible: false,
        noAutomaticRetry: true,
        automaticRollback: false,
        operationScope: 'entire_project_groove',
        verificationScope: 'each_changed_normalized_value_two_later_ticks_with_observer_echo',
        executionScope: 'requested_groove_setters_only',
      };
    },
  };
  const session = await connectOfflineMcpClient(service);

  try {
    const beforeResponse = await session.client.callTool({ name: getTool.name, arguments: getArgs });
    assert.equal(beforeResponse.isError, false, JSON.stringify(beforeResponse.structuredContent));
    const beforeReceipt = beforeResponse.structuredContent;
    assert.equal(beforeReceipt.success, true);
    assert.equal(beforeReceipt.verified, true);
    assert.equal(beforeReceipt.executed, false);
    assert.equal(beforeReceipt.state, 'OBSERVED_STATE_READ');
    const before = beforeReceipt.actual;
    assert.deepEqual(before.profile, initialProfile);
    assert.equal(before.context, beforeContext);
    assert.equal(before.guards['project.getRootTrackGroup.channelId'], projectRootId);
    assert.equal(before.guards['transport.isPlaying'], false);
    assert.equal(before.guards['transport.isArrangerRecordEnabled'], false);
    assert.equal(before.guards['transport.isArrangerAutomationWriteEnabled'], false);
    assert.equal(before.guards['transport.isClipLauncherAutomationWriteEnabled'], false);
    assert.equal(before.profile.enabled, 0);
    assert.equal(before.rateMusicalMappingKnown, false);

    const applyArgs = z.object(applyTool.schema).strict().parse({
      context: before.context,
      expectedCurrent: before.profile,
      changes: { shuffleAmount: requestedShuffleAmount },
      confirm: true,
      acknowledgeProjectWideChange: true,
      dryRun: false,
    });
    const applyResponse = await session.client.callTool({ name: applyTool.name, arguments: applyArgs });
    assert.equal(applyResponse.isError, false, JSON.stringify(applyResponse.structuredContent));
    const applied = applyResponse.structuredContent;
    assert.equal(applied.success, true);
    assert.equal(applied.verified, true);
    assert.equal(applied.executed, true);
    assert.equal(applied.executionUnknown, false);
    assert.equal(applied.guardExecutionUnknown, false);
    assert.equal(applied.state, 'TARGET_STATE_VERIFIED');
    assert.equal(applied.getterPasses, 2);
    assert.deepEqual(applied.completedFields, ['shuffleAmount']);
    assert.deepEqual(applied.actual.profile, { ...initialProfile, shuffleAmount: requestedShuffleAmount });
    assert.deepEqual(applied.actual.guards, before.guards);
    assert.equal(applied.actual.context, afterContext);
    assert.equal(applied.actual.observedRevisions[profilePath('shuffleAmount')],
      before.observedRevisions[profilePath('shuffleAmount')] + 1);
    assert.equal(applied.actual.observedRevisions[profilePath('shuffleAmount') + '.value'],
      before.observedRevisions[profilePath('shuffleAmount') + '.value'] + 1);
    assert.equal(applied.actual.observedRevisions[profilePath('shuffleAmount') + '.displayedValue'],
      before.observedRevisions[profilePath('shuffleAmount') + '.displayedValue'] + 1);
    for (const key of fields.filter(key => key !== 'shuffleAmount')) {
      assert.equal(applied.actual.profile[key], before.profile[key], `${key} remains unchanged`);
      const path = profilePath(key);
      for (const suffix of ['', '.value', '.exists', '.displayedValue']) {
        assert.equal(applied.actual.observedRevisions[path + suffix], before.observedRevisions[path + suffix],
          `${path + suffix} revision remains unchanged`);
      }
    }
    assert.equal(applied.audioVerified, false);
    assert.equal(applied.clipGrooveAssignmentVerified, false);
    assert.equal(applied.undoVerified, false);
    assert.equal(applied.nativeBitwigVerified, false);

    const afterResponse = await session.client.callTool({ name: getTool.name, arguments: getArgs });
    assert.equal(afterResponse.isError, false, JSON.stringify(afterResponse.structuredContent));
    const after = afterResponse.structuredContent;
    assert.equal(after.success, true);
    assert.equal(after.verified, true);
    assert.equal(after.executed, false);
    assert.equal(after.state, 'OBSERVED_STATE_READ');
    assert.deepEqual(after.actual.profile, applied.actual.profile,
      'the separate registered getter confirms all six public normalized values');
    assert.deepEqual(after.actual.display, applied.actual.display);
    assert.deepEqual(after.actual.guards, before.guards);
    assert.deepEqual(after.actual.observedRevisions, applied.actual.observedRevisions);
    assert.equal(after.actual.context, applied.actual.context);
    assert.equal(after.audioVerified, false);
    assert.equal(after.clipGrooveAssignmentVerified, false);
    assert.equal(after.nativeBitwigVerified, false);

    assert.deepEqual(commands.map(command => command.action), ['state', 'apply', 'state']);
    assert.deepEqual(commands[1], { op: 'grooveProfile', action: 'apply', ...applyArgs });
    assert.equal(commands.filter(command => command.action === 'apply').length, 1,
      'one synthetic project-profile setter request is dispatched');
    assert.equal(mutationCount, 1);
    assert.equal(service.bridge.connected, false, 'the offline MCP SDK fixture is disconnected from Bitwig');
  } finally {
    await session.close();
  }
});
