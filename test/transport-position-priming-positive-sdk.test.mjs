import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const projectIdentity = {
  project: 'Offline Bar 65 Transport Priming Test',
  projectRootId: 'synthetic-transport-priming-root',
};
const extensionScope = {
  extensionInstanceId: '00000000-0000-4000-8000-000000000408',
  buildId: 'd'.repeat(64),
};
const initialPosition = 128;
const initialPlayStartPosition = 64;
const targetPosition = 256; // In 4/4, beat 256 is the start of bar 65.
const recordAndAutomationFlags = [
  'transport.isArrangerRecordEnabled',
  'transport.isArrangerAutomationWriteEnabled',
  'transport.isClipLauncherAutomationWriteEnabled',
];
const primingPreconditionPaths = [
  'project.getRootTrackGroup.channelId',
  'transport.isPlaying',
  ...recordAndAutomationFlags,
  'transport.playPosition',
  'transport.playStartPosition',
];
const independentPositionPaths = [
  'project.getRootTrackGroup.channelId',
  'transport.getPosition',
  'transport.playPosition',
  'transport.playStartPosition',
  'transport.isPlaying',
];

function transportPage(position, playStartPosition, revision) {
  const values = [
    ['transport.getPosition', position],
    ['transport.isArrangerAutomationWriteEnabled', false],
    ['transport.isArrangerRecordEnabled', false],
    ['transport.isClipLauncherAutomationWriteEnabled', false],
    ['transport.isPlaying', false],
    ['transport.playPosition', position],
    ['transport.playStartPosition', playStartPosition],
  ];
  const entries = values.map(([target, value]) => {
    const sample = {
      target,
      context: `synthetic-registered-getter:${target}:revision-${revision}`,
      value,
      observedRevision: revision,
    };
    return { target, verified: true, state: 'PUBLIC_GETTER_READ', sample };
  });

  return {
    success: true,
    verified: true,
    executed: false,
    executionUnknown: false,
    state: 'OFFLINE_SYNTHETIC_ONLY',
    projectIdentity,
    data: Object.fromEntries(entries.map(entry => [entry.target, entry.sample])),
    entries,
    coverage: {
      prefix: 'transport.',
      offset: 0,
      limit: 256,
      totalRegisteredValues: entries.length,
      returnedEntries: entries.length,
      nextOffset: null,
      valuesRead: entries.length,
      unavailableTargets: 0,
      failedValues: 0,
    },
  };
}

test('registered MCP SDK CAS play-start marker and transport position use guarded priming then two independent getter passes', async () => {
  const apiSetTool = definitions.find(definition => definition.name === 'bitwig_api_set_value');
  const transportTool = definitions.find(definition => definition.name === 'bitwig_transport');
  assert.ok(apiSetTool, 'the Full192 registry contains bitwig_api_set_value');
  assert.ok(transportTool, 'the Full192 registry contains bitwig_transport');

  let position = initialPosition;
  let playStartPosition = initialPlayStartPosition;
  let revision = 1;
  const operations = [];
  const reads = [];
  const setCalls = [];
  const invokeCalls = [];
  const callCommands = [];
  const bridge = {
    connected: true,
    compatible: true,
    syntheticOnly: true,
    state: extensionScope,
  };
  const service = {
    bridge,
    async read(path) {
      const values = {
        'project.getRootTrackGroup.channelId': projectIdentity.projectRootId,
        'transport.isPlaying': false,
        'transport.isArrangerRecordEnabled': false,
        'transport.isArrangerAutomationWriteEnabled': false,
        'transport.isClipLauncherAutomationWriteEnabled': false,
        'transport.getPosition': position,
        'transport.playPosition': position,
        'transport.playStartPosition': playStartPosition,
      };
      assert.ok(Object.hasOwn(values, path), `unexpected synthetic getter: ${path}`);
      const read = {
        path,
        value: values[path],
        verified: true,
        context: `synthetic-direct-getter:${path}:revision-${revision}`,
        observedRevision: revision,
        operationIndex: operations.length,
      };
      operations.push({ op: 'read', path, value: read.value });
      reads.push(read);
      return {
        success: true,
        verified: true,
        executed: false,
        executionUnknown: false,
        ...read,
      };
    },
    async set(path, value, options = {}) {
      const call = { path, value, options: structuredClone(options), operationIndex: operations.length };
      operations.push({ op: 'set', path, value, expectedCurrent: options.expectedCurrent });
      setCalls.push(call);
      assert.equal(path, 'transport.playStartPosition', 'only the declared marker setter may run');
      assert.equal(options.dryRun, false);

      if (value === targetPosition) {
        assert.equal(playStartPosition, initialPlayStartPosition, 'CAS compares against the original play-start value');
        assert.equal(options.expectedCurrent, initialPlayStartPosition, 'CAS includes the exact previously observed marker');
        assert.equal(options.expectedExtensionInstanceId, extensionScope.extensionInstanceId);
        playStartPosition = value;
        revision += 1;
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          state: 'OFFLINE_SYNTHETIC_ONLY',
          target: path,
          previous: initialPlayStartPosition,
          requested: value,
          actual: playStartPosition,
          observedRevision: revision,
          nativeBitwigVerified: false,
        };
      }

      assert.equal(value, initialPosition, 'the sole priming Set temporarily matches play-start to current position');
      assert.equal(playStartPosition, targetPosition, 'the CAS marker is present before temporary priming');
      assert.equal(options.expectedCurrent, targetPosition, 'priming is compare-and-set against the marker');
      assert.equal(options.expectedExtensionInstanceId, extensionScope.extensionInstanceId);
      assert.deepEqual(options.preconditions.map(item => item.path), primingPreconditionPaths);
      assert.deepEqual(options.preconditions.map(item => item.value), [
        projectIdentity.projectRootId,
        false,
        false,
        false,
        false,
        initialPosition,
        targetPosition,
      ]);
      assert.ok(options.preconditions.every(item => typeof item.context === 'string' && item.context.length > 0));

      const beforePrimingReads = reads.slice(-primingPreconditionPaths.length);
      assert.deepEqual(beforePrimingReads.map(item => item.path), primingPreconditionPaths,
        'the full stopped/record/automation and position preflight is freshly read before priming');
      assert.deepEqual(beforePrimingReads.filter(item => recordAndAutomationFlags.includes(item.path)).map(item => item.value),
        [false, false, false], 'record and automation flags are all false before priming');
      assert.ok(beforePrimingReads.every(item => item.operationIndex < call.operationIndex),
        'all priming precondition getters complete before the priming setter');

      const primingReadback = {
        success: true,
        verified: true,
        executed: true,
        executionUnknown: false,
        state: 'OFFLINE_SYNTHETIC_ONLY',
        target: path,
        previous: playStartPosition,
        requested: value,
      };
      playStartPosition = value;
      revision += 1;
      primingReadback.actual = playStartPosition;
      primingReadback.observedRevision = revision;
      primingReadback.nativeBitwigVerified = false;
      return primingReadback;
    },
    async invoke(path, method, args, verifyPath, expected, options = {}) {
      const invocation = {
        path,
        method,
        args: structuredClone(args),
        verifyPath,
        expected,
        options: structuredClone(options),
        operationIndex: operations.length,
      };
      operations.push({ op: 'invoke', path, method, args: structuredClone(args) });
      invokeCalls.push(invocation);
      assert.equal(path, 'transport');
      assert.equal(method, 'setPosition');
      assert.deepEqual(args, [targetPosition]);
      assert.equal(verifyPath, 'transport.playPosition');
      assert.equal(expected, targetPosition);
      assert.equal(options.action, 'position');
      assert.equal(options.value, targetPosition);
      assert.equal(options.dryRun, false);
      assert.equal(position, initialPosition, 'position starts away from the requested beat');
      assert.equal(playStartPosition, initialPosition, 'the one priming Set precedes setPosition');
      assert.deepEqual(options.preconditions.map(item => item.path), primingPreconditionPaths);
      assert.deepEqual(options.preconditions.map(item => item.value), [
        projectIdentity.projectRootId,
        false,
        false,
        false,
        false,
        initialPosition,
        initialPosition,
      ]);

      const previous = position;
      position = targetPosition;
      playStartPosition = targetPosition;
      revision += 1;
      return {
        success: true,
        verified: true,
        executed: true,
        executionUnknown: false,
        state: 'OFFLINE_SYNTHETIC_ONLY',
        target: 'transport.playPosition',
        previous,
        requested: targetPosition,
        actual: position,
        observedRevision: revision,
        nativeBitwigVerified: false,
      };
    },
    async call(command) {
      callCommands.push(structuredClone(command));
      operations.push({ op: 'call', command: structuredClone(command) });
      if (command.op === 'projectIdentity') {
        return {
          success: true,
          verified: true,
          executed: false,
          executionUnknown: false,
          data: projectIdentity,
        };
      }
      if (command.op === 'sessionSnapshot' && command.path === 'transport.') {
        assert.deepEqual(command, { op: 'sessionSnapshot', path: 'transport.', offset: 0, limit: 256 });
        return transportPage(position, playStartPosition, revision);
      }
      assert.fail(`unexpected synthetic bridge command: ${JSON.stringify(command)}`);
    },
  };
  const session = await connectOfflineMcpClient(service);
  const apiSetArgs = z.object(apiSetTool.schema).strict().parse({
    path: 'transport.playStartPosition',
    value: targetPosition,
    expectedCurrent: initialPlayStartPosition,
    expectedExtensionInstanceId: extensionScope.extensionInstanceId,
    dryRun: false,
  });
  const positionArgs = z.object(transportTool.schema).strict().parse({
    action: 'position',
    value: targetPosition,
    dryRun: false,
  });
  const getArgs = z.object(transportTool.schema).strict().parse({ action: 'get' });

  try {
    const markerSet = await session.client.callTool({ name: apiSetTool.name, arguments: apiSetArgs });
    assert.equal(markerSet.isError, false, JSON.stringify(markerSet.structuredContent));
    assert.equal(markerSet.structuredContent.success, true);
    assert.equal(markerSet.structuredContent.verified, true);
    assert.equal(markerSet.structuredContent.executed, true);
    assert.equal(markerSet.structuredContent.actual, targetPosition);
    assert.equal(markerSet.structuredContent.nativeBitwigVerified, false);
    assert.equal(playStartPosition, targetPosition);
    assert.equal(position, initialPosition, 'CAS changes only playStartPosition before the position workflow');

    const moved = await session.client.callTool({ name: transportTool.name, arguments: positionArgs });
    assert.equal(moved.isError, false, JSON.stringify(moved.structuredContent));
    assert.equal(moved.structuredContent.success, true);
    assert.equal(moved.structuredContent.verified, true);
    assert.equal(moved.structuredContent.executed, true);
    assert.equal(moved.structuredContent.executionUnknown, false);
    assert.equal(moved.structuredContent.state, 'OFFLINE_SYNTHETIC_ONLY');
    assert.equal(moved.structuredContent.actual, targetPosition);
    assert.equal(moved.structuredContent.nativeBitwigVerified, false);
    assert.deepEqual(moved.structuredContent.transportPositionPriming, {
      previousStart: targetPosition,
      temporaryStart: initialPosition,
      priming: {
        success: true,
        verified: true,
        executed: true,
        executionUnknown: false,
        state: 'OFFLINE_SYNTHETIC_ONLY',
        target: 'transport.playStartPosition',
        previous: targetPosition,
        requested: initialPosition,
        actual: initialPosition,
        observedRevision: 3,
        nativeBitwigVerified: false,
      },
    });
    assert.equal(moved.structuredContent.positionGetterPasses.length, 2);
    for (const [index, pass] of moved.structuredContent.positionGetterPasses.entries()) {
      assert.deepEqual(Object.keys(pass), independentPositionPaths);
      assert.equal(pass['project.getRootTrackGroup.channelId'], projectIdentity.projectRootId);
      assert.equal(pass['transport.getPosition'], targetPosition, `getter pass ${index + 1} getPosition`);
      assert.equal(pass['transport.playPosition'], targetPosition, `getter pass ${index + 1} playPosition`);
      assert.equal(pass['transport.playStartPosition'], targetPosition, `getter pass ${index + 1} playStartPosition`);
      assert.equal(pass['transport.isPlaying'], false, `getter pass ${index + 1} is stopped`);
    }

    const after = await session.client.callTool({ name: transportTool.name, arguments: getArgs });
    assert.equal(after.isError, false, JSON.stringify(after.structuredContent));
    assert.equal(after.structuredContent.success, true);
    assert.equal(after.structuredContent.verified, true);
    assert.equal(after.structuredContent.executed, false);
    assert.equal(after.structuredContent.state, 'REGISTERED_STATE_WINDOWS_READ');
    for (const path of ['transport.getPosition', 'transport.playPosition', 'transport.playStartPosition']) {
      assert.equal(after.structuredContent.data[path].value, targetPosition, `${path} independently reads beat 256`);
    }
    assert.equal(after.structuredContent.data['transport.isPlaying'].value, false);
    for (const path of recordAndAutomationFlags) {
      assert.equal(after.structuredContent.data[path].value, false, `${path} remains disabled`);
    }
    assert.equal(after.structuredContent.nativeBitwigVerified, undefined,
      'the separate registered getter does not claim native Bitwig verification');

    const casSets = setCalls.filter(call => call.value === targetPosition && call.options.expectedCurrent === initialPlayStartPosition);
    const primingSets = setCalls.filter(call => call.value === initialPosition && call.options.expectedCurrent === targetPosition);
    assert.equal(casSets.length, 1, 'exactly one API compare-and-set establishes the requested play-start marker');
    assert.equal(primingSets.length, 1, 'exactly one internal priming Set matches play-start to the current position');
    assert.equal(setCalls.length, 2, 'only the requested CAS and the single guarded priming Set were sent');
    assert.equal(invokeCalls.length, 1, 'exactly one setPosition invocation was dispatched');
    assert.equal(invokeCalls[0].method, 'setPosition');

    const postInvokeReads = reads.filter(read => read.operationIndex > invokeCalls[0].operationIndex);
    assert.deepEqual(postInvokeReads.map(read => read.path), independentPositionPaths.concat(independentPositionPaths),
      'exactly two ordered, independent getter passes follow setPosition');
    const primingIndex = primingSets[0].operationIndex;
    for (const path of recordAndAutomationFlags) {
      assert.ok(reads.some(read => read.path === path && read.value === false && read.operationIndex < primingIndex),
        `${path} is read false before priming`);
    }
    assert.deepEqual(callCommands.map(command => command.op), [
      'sessionSnapshot', 'projectIdentity',
    ], 'the separate transport state getter uses only its registered snapshot and closing identity check');
    assert.deepEqual(invokeCalls.map(call => [call.path, call.method]), [['transport', 'setPosition']],
      'the synthetic route does not dispatch record, launch, or arranger actions');
    assert.equal(bridge.syntheticOnly, true, 'all state and receipts are synthetic-only');
  } finally {
    await session.close();
  }
});
