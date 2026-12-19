import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

// Stateful in-memory service double only; no native Bitwig defaults are read or written.
const scope = {
  project: 'Offline Launcher Defaults Test',
  projectRootId: '00000000-0000-4000-8000-000000000080',
  buildId: 'b'.repeat(64),
  extensionInstanceId: '00000000-0000-4000-8000-000000000081',
};
const initialValues = {
  defaultLaunchQuantization: 'none',
  clipLauncherPostRecordingAction: 'return_to_arrangement',
  getClipLauncherPostRecordingTimeOffset: 2.5,
};
const target = {
  property: 'defaultLaunchQuantization',
  value: '1/4',
  expectedCurrent: initialValues.defaultLaunchQuantization,
};
const propertyPaths = [
  'transport.defaultLaunchQuantization',
  'transport.clipLauncherPostRecordingAction',
  'transport.getClipLauncherPostRecordingTimeOffset',
];
const activity = {
  'transport.exists': true,
  'transport.isPlaying': false,
  'transport.isArrangerRecordEnabled': false,
  'transport.isArrangerAutomationWriteEnabled': false,
  'transport.isClipLauncherAutomationWriteEnabled': false,
  trackCount: 1,
  trackOffset: 0,
  sceneCount: 3,
  sceneOffset: 0,
  trackCapacity: 16,
  sceneCapacity: 16,
  hiddenTrackCount: 0,
  hiddenSceneCount: 0,
  allDeclaredTracksAndScenesInWindow: true,
  playingSlots: [],
  recordingSlots: [],
  queuedSlots: [],
  context: 'synthetic-launcher-activity-context',
};
const contextFor = (values, revisions) => JSON.stringify([scope, values, revisions, activity]);

function defaultsService() {
  let values = structuredClone(initialValues);
  const revisions = Object.fromEntries(propertyPaths.map(path => [path, 1]));
  const commands = [];

  function snapshot() {
    return {
      values: structuredClone(values),
      observedRevisions: { ...revisions },
      context: contextFor(values, revisions),
      project: scope.project,
      projectRootId: scope.projectRootId,
      buildId: scope.buildId,
      extensionInstanceId: scope.extensionInstanceId,
      launcherWindow: {
        trackCount: activity.trackCount,
        trackOffset: activity.trackOffset,
        sceneCount: activity.sceneCount,
        sceneOffset: activity.sceneOffset,
        trackCapacity: activity.trackCapacity,
        sceneCapacity: activity.sceneCapacity,
        hiddenTrackCount: activity.hiddenTrackCount,
        hiddenSceneCount: activity.hiddenSceneCount,
        allDeclaredTracksAndScenesInWindow: activity.allDeclaredTracksAndScenesInWindow,
        playingSlots: [...activity.playingSlots],
        recordingSlots: [...activity.recordingSlots],
        queuedSlots: [...activity.queuedSlots],
        context: activity.context,
        groupProjectionPresent: false,
      },
      transportState: Object.fromEntries([
        'transport.exists',
        'transport.isPlaying',
        'transport.isArrangerRecordEnabled',
        'transport.isArrangerAutomationWriteEnabled',
        'transport.isClipLauncherAutomationWriteEnabled',
      ].map(path => [path, activity[path]])),
      coverage: {
        properties: [
          'defaultLaunchQuantization',
          'clipLauncherPostRecordingAction',
          'getClipLauncherPostRecordingTimeOffset',
        ],
        completePreferenceCoverage: true,
        allProjectQueuesVerified: false,
      },
      units: {
        defaultLaunchQuantization: 'documented_native_enum_without_inferred_beat_bar_conversion',
        clipLauncherPostRecordingAction: 'documented_native_enum',
        getClipLauncherPostRecordingTimeOffset: 'beats',
      },
    };
  }

  function operationReceipt(action, before, actual, extra = {}) {
    return {
      success: true,
      verified: true,
      executed: action === 'set',
      executionUnknown: false,
      guardExecutionUnknown: false,
      action,
      state: 'OFFLINE_SYNTHETIC_ONLY',
      before,
      actual,
      target: action === 'set' ? `transport.${target.property}` : null,
      previous: action === 'set' ? target.expectedCurrent : null,
      requested: action === 'set' ? target.value : null,
      noOp: false,
      getterPasses: 2,
      offsetToleranceBeats: 0,
      offsetInputPolicy: {
        min: -1048576,
        max: 1048576,
        documentedNativeRange: false,
        clamping: false,
      },
      writesUncertainUntilReload: false,
      noAutomaticRetry: true,
      automaticRollback: false,
      atomic: false,
      verificationScope: 'three_public_launcher_preference_values_and_visible_window_guard_only',
      valueFreshnessMode: 'callbacks',
      callbackFreshnessRequired: true,
      guardCallEvidence: {
        available: true,
        coverage: 'instrumented_public_api_calls_only',
        entered: 1,
        returned: 1,
      },
      allProjectQueuesVerified: false,
      launcherBehaviourVerified: false,
      futureRecordingOutcomeVerified: false,
      launchExecuted: false,
      recordExecuted: false,
      audioVerified: false,
      undoVerified: false,
      persistenceVerified: false,
      ...extra,
    };
  }

  return {
    commands,
    get values() { return structuredClone(values); },
    async call(command) {
      commands.push(structuredClone(command));
      if (command.op === 'launcherDefaults' && command.action === 'set') {
        assert.deepEqual(command.expectedScope, scope);
        assert.equal(command.context, contextFor(values, revisions));
        assert.deepEqual(command.target, target);
        assert.equal(command.confirm, true);
        assert.equal(command.acknowledgeAffectsFutureLauncherOperations, true);
        assert.equal(command.acknowledgeUnverifiedProjectLauncherQueues, true);
        assert.equal(command.dryRun, false);
        const before = snapshot();
        values = { ...values, [command.target.property]: command.target.value };
        revisions[`transport.${command.target.property}`] += 1;
        const actual = snapshot();
        return operationReceipt('set', before, actual);
      }
      if (command.op === 'launcherDefaults' && command.action === 'state') {
        const actual = snapshot();
        return operationReceipt('state', structuredClone(actual), actual);
      }
      throw new Error(`unexpected synthetic launcher-default operation: ${command.op}/${command.action}`);
    },
  };
}

test('bitwig_set_launcher_default changes one synthetic default and the separate SDK getter preserves the others', async () => {
  const setter = definitions.find(item => item.name === 'bitwig_set_launcher_default');
  const getter = definitions.find(item => item.name === 'bitwig_get_launcher_defaults');
  assert.ok(setter, 'the Full192 registry contains bitwig_set_launcher_default');
  assert.ok(getter, 'the Full192 registry contains bitwig_get_launcher_defaults');

  const service = defaultsService();
  const context = contextFor(initialValues, Object.fromEntries(propertyPaths.map(path => [path, 1])));
  const setArgs = z.object(setter.schema).strict().parse({
    expectedScope: scope,
    context,
    target,
    confirm: true,
    acknowledgeAffectsFutureLauncherOperations: true,
    acknowledgeUnverifiedProjectLauncherQueues: true,
    dryRun: false,
  });
  const getArgs = z.object(getter.schema).strict().parse({});
  const session = await connectOfflineMcpClient(service);

  try {
    const setResponse = await session.client.callTool({
      name: 'bitwig_set_launcher_default',
      arguments: setArgs,
    });
    assert.equal(setResponse.isError, false);
    assert.equal(setResponse.structuredContent.success, true);
    assert.equal(setResponse.structuredContent.verified, true);
    assert.equal(setResponse.structuredContent.executed, true);
    assert.equal(setResponse.structuredContent.executionUnknown, false);
    assert.equal(setResponse.structuredContent.state, 'OFFLINE_SYNTHETIC_ONLY');
    assert.equal(setResponse.structuredContent.previous, 'none');
    assert.equal(setResponse.structuredContent.requested, '1/4');
    assert.deepEqual(setResponse.structuredContent.actual.values, {
      ...initialValues,
      defaultLaunchQuantization: '1/4',
    });
    assert.deepEqual(setResponse.structuredContent.actual.launcherWindow.playingSlots, []);
    assert.deepEqual(setResponse.structuredContent.actual.launcherWindow.recordingSlots, []);
    assert.deepEqual(setResponse.structuredContent.actual.launcherWindow.queuedSlots, []);
    assert.equal(setResponse.structuredContent.actual.transportState['transport.isPlaying'], false);
    assert.equal(setResponse.structuredContent.actual.transportState['transport.isArrangerRecordEnabled'], false);
    assert.equal(setResponse.structuredContent.actual.transportState['transport.isArrangerAutomationWriteEnabled'], false);
    assert.equal(setResponse.structuredContent.actual.transportState['transport.isClipLauncherAutomationWriteEnabled'], false);
    assert.equal(setResponse.structuredContent.allProjectQueuesVerified, false);
    assert.equal(setResponse.structuredContent.launcherBehaviourVerified, false);
    assert.equal(setResponse.structuredContent.persistenceVerified, false);

    const readResponse = await session.client.callTool({
      name: 'bitwig_get_launcher_defaults',
      arguments: getArgs,
    });
    assert.equal(readResponse.isError, false);
    assert.equal(readResponse.structuredContent.success, true);
    assert.equal(readResponse.structuredContent.action, 'state');
    assert.equal(readResponse.structuredContent.state, 'OFFLINE_SYNTHETIC_ONLY');
    assert.deepEqual(readResponse.structuredContent.actual.values, {
      ...initialValues,
      defaultLaunchQuantization: '1/4',
    });
    assert.equal(readResponse.structuredContent.actual.observedRevisions['transport.defaultLaunchQuantization'], 2);
    assert.equal(readResponse.structuredContent.actual.observedRevisions['transport.clipLauncherPostRecordingAction'], 1);
    assert.equal(readResponse.structuredContent.actual.observedRevisions['transport.getClipLauncherPostRecordingTimeOffset'], 1);
    assert.deepEqual(readResponse.structuredContent.actual.launcherWindow.queuedSlots, []);
    assert.equal(readResponse.structuredContent.allProjectQueuesVerified, false);
    assert.equal(readResponse.structuredContent.launcherBehaviourVerified, false);
    assert.equal(readResponse.structuredContent.persistenceVerified, false);
    assert.deepEqual(service.values, {
      ...initialValues,
      defaultLaunchQuantization: '1/4',
    });
    assert.deepEqual(service.commands.map(command => [command.op, command.action]), [
      ['launcherDefaults', 'set'],
      ['launcherDefaults', 'state'],
    ]);
  } finally {
    await session.close();
  }
});
