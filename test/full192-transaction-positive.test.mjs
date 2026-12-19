import assert from 'node:assert/strict';
import test from 'node:test';
import {createService, definitions} from '../src/server.mjs';
import {connectOfflineMcpClient} from './fixtures/offline-mcp-client.mjs';

const expectedScope = {
  rootId: '11111111-1111-4111-8111-111111111111',
  rootRevision: 1,
  extensionInstanceId: '22222222-2222-4222-8222-222222222222',
  buildId: 'a'.repeat(64),
  projectName: 'Synthetic Transaction Project',
};

function createSyntheticTransactionBridge() {
  const calls = [];
  let value = 0.25;
  let observedRevision = 1;
  const state = {
    buildId: expectedScope.buildId,
    extensionInstanceId: expectedScope.extensionInstanceId,
    projectName: expectedScope.projectName,
  };
  const bridge = {
    connected: true,
    compatible: true,
    connectionGeneration: 1,
    scopeGeneration: 1,
    state,
    calls,
    async call(command) {
      calls.push(structuredClone(command));
      if (command.op === 'read') {
        const current = command.path === 'project.getRootTrackGroup.channelId'
          ? expectedScope.rootId
          : command.path === 'application.projectName'
            ? expectedScope.projectName
            : command.path === 'tracks.0.volume'
              ? value
              : undefined;
        assert.notEqual(current, undefined, `unexpected synthetic read path: ${command.path}`);
        return {
          success: true,
          verified: true,
          executed: false,
          value: current,
          context: `synthetic-transaction:${command.path}`,
          observedRevision: command.path === 'tracks.0.volume' ? observedRevision : 1,
          nativeBitwigVerified: false,
        };
      }
      if (command.op === 'set') {
        assert.equal(command.path, 'tracks.0.volume');
        assert.equal(command.expectedExtensionInstanceId, expectedScope.extensionInstanceId);
        assert.ok(command.preconditions.some(item => item.path === 'project.getRootTrackGroup.channelId' && item.value === expectedScope.rootId));
        assert.ok(command.preconditions.some(item => item.path === 'application.projectName' && item.value === expectedScope.projectName));
        assert.equal(command.context, 'synthetic-transaction:tracks.0.volume');
        assert.equal(command.value, 0.75);
        const previous = value;
        value = command.value;
        observedRevision += 1;
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          target: command.path,
          context: command.context,
          previous,
          actual: value,
          observedRevision,
          nativeBitwigVerified: false,
        };
      }
      throw new Error(`unexpected synthetic bridge operation: ${command.op}`);
    },
  };
  return bridge;
}

test('registered bitwig_transaction uses the real process-memory journal and verifies a synthetic API write twice', async () => {
  const transactionTool = definitions.find(item => item.name === 'bitwig_transaction');
  const setTool = definitions.find(item => item.name === 'bitwig_api_set_value');
  assert.ok(transactionTool);
  assert.ok(setTool);

  const bridge = createSyntheticTransactionBridge();
  const service = createService(bridge);
  const session = await connectOfflineMcpClient(service);
  try {
    const beginResponse = await session.client.callTool({name: transactionTool.name, arguments: {action: 'begin'}});
    assert.equal(beginResponse.isError, false, JSON.stringify(beginResponse.structuredContent));
    const begun = beginResponse.structuredContent;
    assert.equal(begun.success, true);
    assert.equal(begun.verified, false);
    assert.equal(begun.state, 'OPEN');
    assert.equal(begun.persistence, 'PROCESS_MEMORY_ONLY');
    assert.deepEqual(begun.scope, expectedScope);
    const transactionId = begun.id;

    const setResponse = await session.client.callTool({
      name: setTool.name,
      arguments: {
        path: 'tracks.0.volume',
        value: 0.75,
        expectedCurrent: 0.25,
        transactionId,
      },
    });
    assert.equal(setResponse.isError, false, JSON.stringify(setResponse.structuredContent));
    const changed = setResponse.structuredContent;
    assert.equal(changed.success, true);
    assert.equal(changed.verified, true);
    assert.equal(changed.executed, true);
    assert.equal(changed.previous, 0.25);
    assert.equal(changed.actual, 0.75);
    assert.equal(changed.target, 'tracks.0.volume');
    assert.equal(changed.context, 'synthetic-transaction:tracks.0.volume');

    const openStatusResponse = await session.client.callTool({
      name: transactionTool.name,
      arguments: {action: 'status', id: transactionId},
    });
    assert.equal(openStatusResponse.isError, false, JSON.stringify(openStatusResponse.structuredContent));
    const openStatus = openStatusResponse.structuredContent;
    assert.equal(openStatus.success, true);
    assert.equal(openStatus.state, 'OPEN');
    assert.equal(openStatus.persistence, 'PROCESS_MEMORY_ONLY');
    assert.equal(openStatus.changes.length, 1);
    assert.equal(openStatus.changes[0].result.actual, 0.75);

    const commitResponse = await session.client.callTool({
      name: transactionTool.name,
      arguments: {action: 'commit', id: transactionId},
    });
    assert.equal(commitResponse.isError, false, JSON.stringify(commitResponse.structuredContent));
    const committed = commitResponse.structuredContent;
    assert.equal(committed.success, true, JSON.stringify(committed));
    assert.equal(committed.verified, true);
    assert.equal(committed.state, 'COMMITTED');
    assert.equal(committed.persistence, 'PROCESS_MEMORY_ONLY');
    assert.equal(committed.verifiedTargets, 1);
    assert.equal(committed.verificationScope, 'two_independent_reads_of_final_values_on_recorded_bound_targets');
    assert.equal(committed.changes.length, 1);
    assert.equal(committed.changes[0].commitReadbacks.length, 2);
    assert.ok(committed.changes[0].commitReadbacks.every(read => read.success === true && read.verified === true && read.value === 0.75));

    const finalStatusResponse = await session.client.callTool({
      name: transactionTool.name,
      arguments: {action: 'status', id: transactionId},
    });
    assert.equal(finalStatusResponse.isError, false, JSON.stringify(finalStatusResponse.structuredContent));
    assert.equal(finalStatusResponse.structuredContent.state, 'COMMITTED');
    assert.equal(finalStatusResponse.structuredContent.changes[0].commitReadbacks.length, 2);

    assert.equal(bridge.calls.filter(command => command.op === 'set').length, 1);
    assert.equal(bridge.calls.filter(command => command.op === 'read' && command.path === 'tracks.0.volume').length, 3);
    assert.equal(bridge.calls.some(command => command.op === 'set' && command.value !== 0.75), false);
    assert.equal(service.nativeSafety.status.quarantined, false);
    assert.equal(bridge.state.buildId, expectedScope.buildId);
    assert.equal(service.tx.get(transactionId).persistence, 'PROCESS_MEMORY_ONLY');
  } finally {
    await session.close();
  }
});
