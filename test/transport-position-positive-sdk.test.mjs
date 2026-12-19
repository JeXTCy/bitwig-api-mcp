import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const projectIdentity = {
  project: 'Offline Direct Transport Position Test',
  projectRootId: 'synthetic-direct-position-root',
};
const extensionScope = {
  extensionInstanceId: '00000000-0000-4000-8000-000000000407',
  buildId: 'c'.repeat(64),
};
const initialPosition = 32;
const initialPlayStartPosition = 16;
const targetPosition = 64;

function transportPage(position, playStartPosition, revision) {
  const values = [
    ['transport.getPosition', position],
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

test('registered bitwig_transport position uses one direct synthetic setPosition call and separate registered getters read it back', async () => {
  const transportTool = definitions.find(definition => definition.name === 'bitwig_transport');
  assert.ok(transportTool, 'the Full192 registry contains bitwig_transport');

  let position = initialPosition;
  const playStartPosition = initialPlayStartPosition;
  let revision = 1;
  const reads = [];
  const setCalls = [];
  const invokeCalls = [];
  const operations = [];
  const bridge = {
    connected: true,
    compatible: true,
    syntheticOnly: true,
    state: extensionScope,
  };
  const service = {
    bridge,
    async read(path) {
      operations.push({ op: 'read', path });
      reads.push(path);
      const values = {
        'transport.isPlaying': false,
        'transport.playPosition': position,
        'transport.playStartPosition': playStartPosition,
      };
      assert.ok(Object.hasOwn(values, path), `unexpected synthetic direct getter: ${path}`);
      return {
        success: true,
        verified: true,
        executed: false,
        executionUnknown: false,
        path,
        value: values[path],
        context: `synthetic-direct-getter:${path}:revision-${revision}`,
        observedRevision: revision,
      };
    },
    async set(path, value, options) {
      setCalls.push({ path, value, options: structuredClone(options) });
      throw new Error(`unexpected play-start priming setter: ${path}`);
    },
    async invoke(path, method, args, verifyPath, expected, options = {}) {
      const invocation = { path, method, args, verifyPath, expected, options: structuredClone(options) };
      invokeCalls.push(invocation);
      operations.push({ op: 'invoke', ...invocation });

      assert.equal(path, 'transport');
      assert.equal(method, 'setPosition');
      assert.deepEqual(args, [targetPosition]);
      assert.equal(verifyPath, 'transport.playPosition');
      assert.equal(expected, targetPosition);
      assert.equal(options.action, 'position');
      assert.equal(options.value, targetPosition);
      assert.equal(options.dryRun, false);
      assert.equal(position, initialPosition, 'the synthetic playhead starts away from the requested beat');
      assert.notEqual(playStartPosition, targetPosition,
        'the requested beat differs from playStartPosition, so this must take the direct branch without priming');

      const previous = position;
      position = targetPosition;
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
        actual: targetPosition,
        observedRevision: revision,
        nativeBitwigVerified: false,
      };
    },
    async call(command) {
      operations.push(structuredClone(command));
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
      throw new Error(`unexpected synthetic transport operation: ${command.op}/${command.path ?? ''}`);
    },
  };
  const session = await connectOfflineMcpClient(service);
  const getArgs = z.object(transportTool.schema).strict().parse({ action: 'get' });
  const positionArgs = z.object(transportTool.schema).strict().parse({
    action: 'position',
    value: targetPosition,
    dryRun: false,
  });

  try {
    const before = await session.client.callTool({ name: transportTool.name, arguments: getArgs });
    assert.equal(before.isError, false, JSON.stringify(before.structuredContent));
    assert.equal(before.structuredContent.success, true);
    assert.equal(before.structuredContent.verified, true);
    assert.equal(before.structuredContent.executed, false);
    assert.equal(before.structuredContent.state, 'REGISTERED_STATE_WINDOWS_READ');
    const beforeData = before.structuredContent.data;
    assert.equal(beforeData['transport.getPosition'].value, initialPosition);
    assert.equal(beforeData['transport.playPosition'].value, initialPosition);
    assert.equal(beforeData['transport.playStartPosition'].value, initialPlayStartPosition);
    assert.equal(beforeData['transport.isPlaying'].value, false);
    const beforeRevision = beforeData['transport.playPosition'].observedRevision;

    const moved = await session.client.callTool({ name: transportTool.name, arguments: positionArgs });
    assert.equal(moved.isError, false, JSON.stringify(moved.structuredContent));
    assert.equal(moved.structuredContent.success, true);
    assert.equal(moved.structuredContent.verified, true);
    assert.equal(moved.structuredContent.executed, true);
    assert.equal(moved.structuredContent.executionUnknown, false);
    assert.equal(moved.structuredContent.state, 'OFFLINE_SYNTHETIC_ONLY');
    assert.equal(moved.structuredContent.target, 'transport.playPosition');
    assert.equal(moved.structuredContent.previous, initialPosition);
    assert.equal(moved.structuredContent.requested, targetPosition);
    assert.equal(moved.structuredContent.actual, targetPosition);
    assert.equal(moved.structuredContent.observedRevision, revision);
    assert.equal(moved.structuredContent.nativeBitwigVerified, false);
    assert.equal(moved.structuredContent.transportPositionPriming, undefined,
      'the direct branch did not run the play-start priming sequence');

    const after = await session.client.callTool({ name: transportTool.name, arguments: getArgs });
    assert.equal(after.isError, false, JSON.stringify(after.structuredContent));
    assert.equal(after.structuredContent.success, true);
    assert.equal(after.structuredContent.verified, true);
    assert.equal(after.structuredContent.executed, false);
    assert.equal(after.structuredContent.state, 'REGISTERED_STATE_WINDOWS_READ');
    const afterData = after.structuredContent.data;
    for (const path of ['transport.getPosition', 'transport.playPosition']) {
      assert.equal(afterData[path].value, targetPosition, `${path} independently reads the requested beat`);
      assert.ok(afterData[path].observedRevision > beforeRevision, `${path} has a newer getter revision`);
    }
    assert.equal(afterData['transport.playStartPosition'].value, initialPlayStartPosition,
      'the independently read play-start position remains unchanged');
    assert.equal(afterData['transport.isPlaying'].value, false);
    assert.equal(after.structuredContent.nativeBitwigVerified, undefined,
      'the registered getter does not claim a native Bitwig verification');

    assert.equal(setCalls.length, 0, 'the direct branch does not call the priming setter');
    assert.equal(invokeCalls.length, 1, 'exactly one public setPosition invocation was dispatched');
    assert.deepEqual(reads, ['transport.isPlaying', 'transport.playPosition', 'transport.playStartPosition']);
    assert.deepEqual(operations.map(operation => operation.op), [
      'sessionSnapshot', 'projectIdentity',
      'read', 'read', 'read', 'invoke',
      'sessionSnapshot', 'projectIdentity',
    ]);
    assert.equal(bridge.syntheticOnly, true, 'the fixture is explicitly synthetic-only');
  } finally {
    await session.close();
  }
});
