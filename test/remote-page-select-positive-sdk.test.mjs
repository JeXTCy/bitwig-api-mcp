import test from 'node:test';
import assert from 'node:assert/strict';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const expectedScope = {
  project: 'Offline Remote Page Selection',
  projectRootId: 'offline-root-track',
  extensionInstanceId: '00000000-0000-4000-8000-000000000207',
  buildId: 'd'.repeat(64),
};
const binding = {
  deviceHandle: 'devices.0',
  context: 'offline-remote-owner-context',
  trackId: 'track-01',
  deviceName: 'Synthetic Filter',
  devicePosition: 2,
};

function createFixture() {
  const pageNames = ['Tone', 'Envelope', 'Modulation'];
  let selectedPageIndex = 0;
  let selectedPageRevision = 1;
  const calls = [];
  const reads = [];
  const bridge = {
    connected: true,
    compatible: true,
    state: {
      extensionInstanceId: expectedScope.extensionInstanceId,
      buildId: expectedScope.buildId,
    },
  };
  const fixedValues = {
    'project.getRootTrackGroup.channelId': expectedScope.projectRootId,
    'project.getRootTrackGroup.exists': true,
    'application.projectName': expectedScope.project,
    'cursorTrack.channelId': binding.trackId,
    'devices.0.exists': true,
    'devices.0.name': binding.deviceName,
    'devices.0.position': binding.devicePosition,
    'devices.0.remote.pageNames': pageNames,
    'devices.0.remote.pageCount': pageNames.length,
    'transport.isPlaying': false,
    'transport.isArrangerRecordEnabled': false,
    'transport.isArrangerAutomationWriteEnabled': false,
    'transport.isClipLauncherAutomationWriteEnabled': false,
  };

  const service = {
    bridge,
    async read(path) {
      reads.push(path);
      assert.ok(
        path === 'devices.0.remote.selectedPageIndex' || Object.hasOwn(fixedValues, path),
        `unexpected synthetic read path: ${path}`,
      );
      const value = path === 'devices.0.remote.selectedPageIndex'
        ? selectedPageIndex
        : fixedValues[path];
      const context = path === 'devices.0.name'
        ? binding.context
        : `offline-read:${path}`;
      return {
        success: true,
        verified: true,
        executed: false,
        executionUnknown: false,
        value,
        context,
        observedRevision: path === 'devices.0.remote.selectedPageIndex'
          ? selectedPageRevision
          : 1,
        nativeBitwigVerified: false,
      };
    },
    async call(command) {
      calls.push(structuredClone(command));
      assert.equal(command.op, 'set');
      assert.equal(command.path, 'devices.0.remote.selectedPageIndex');
      assert.equal(command.expectedCurrent, selectedPageIndex);
      assert.equal(command.value, 2);
      assert.equal(command.context, `offline-read:${command.path}`);
      assert.equal(command.expectedExtensionInstanceId, expectedScope.extensionInstanceId);
      assert.equal(command.confirm, true);
      assert.equal(command.dryRun, false);
      assert.equal(command.tolerance, 0);
      assert.ok(command.preconditions.some(item =>
        item.path === 'devices.0.remote.pageNames' &&
        item.value.join(',') === pageNames.join(','),
      ));
      assert.ok(command.preconditions.some(item =>
        item.path === 'transport.isPlaying' && item.value === false,
      ));

      selectedPageIndex = command.value;
      selectedPageRevision += 1;
      return {
        success: true,
        verified: true,
        executed: true,
        executionUnknown: false,
        state: 'OFFLINE_SYNTHETIC_WRITE_ONLY',
        nativeBitwigVerified: false,
      };
    },
  };
  return { service, calls, reads, bridge, pageNames };
}

test('registered remote page selection is independently confirmed by a separate registered getter', async () => {
  const fixture = createFixture();
  const session = await connectOfflineMcpClient(fixture.service);
  try {
    const before = await session.client.callTool({
      name: 'bitwig_get_remote_control_pages',
      arguments: { expectedScope, binding },
    });
    assert.notEqual(before.isError, true);
    assert.equal(before.structuredContent.nativeBitwigVerified, undefined);
    assert.equal(before.structuredContent.success, true);
    assert.equal(before.structuredContent.snapshot.selectedPageIndex, 0);
    assert.deepEqual(before.structuredContent.snapshot.pageNames, fixture.pageNames);
    assert.equal(before.structuredContent.snapshot.binding.trackId, binding.trackId);

    const select = await session.client.callTool({
      name: 'bitwig_select_remote_control_page',
      arguments: {
        snapshot: before.structuredContent.snapshot,
        index: 2,
        confirm: true,
        dryRun: false,
      },
    });
    assert.notEqual(select.isError, true);
    assert.equal(select.structuredContent.success, true);
    assert.equal(select.structuredContent.verified, true);
    assert.equal(select.structuredContent.executed, true);
    assert.equal(select.structuredContent.executionUnknown, false);
    assert.equal(select.structuredContent.state, 'TARGET_STATE_VERIFIED');
    assert.equal(select.structuredContent.actual.selectedPageIndex, 2);
    assert.equal(select.structuredContent.actual.revisions.selectedPageIndex, 2);
    assert.equal(select.structuredContent.freshParameterReadsRequired, true);
    assert.equal(select.structuredContent.receipts[0].nativeBitwigVerified, false);

    const after = await session.client.callTool({
      name: 'bitwig_get_remote_control_pages',
      arguments: { expectedScope, binding },
    });
    assert.notEqual(after.isError, true);
    assert.equal(after.structuredContent.success, true);
    assert.equal(after.structuredContent.verified, true);
    assert.equal(after.structuredContent.snapshot.selectedPageIndex, 2);
    assert.deepEqual(after.structuredContent.snapshot.pageNames, fixture.pageNames);
    assert.deepEqual(after.structuredContent.snapshot.binding, binding);
    assert.equal(after.structuredContent.matchingReadPasses, 2);
    assert.deepEqual(fixture.calls.map(({ op, path, value }) => ({ op, path, value })), [{
      op: 'set',
      path: 'devices.0.remote.selectedPageIndex',
      value: 2,
    }]);
    assert.ok(fixture.reads.filter(path => path === 'devices.0.remote.pageNames').length >= 6,
      'the mutation and the independent getter each make two matching page samples');
    assert.equal(fixture.bridge.connected, true,
      'fixture bridge metadata is synthetic and does not indicate a live Bitwig connection');
  } finally {
    await session.close();
  }
});
