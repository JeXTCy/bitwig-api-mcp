import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { definitions } from '../src/server.mjs';
import { connectOfflineMcpClient } from './fixtures/offline-mcp-client.mjs';

const project = 'Offline Browser Load Readback';
const track = { id: 'offline-browser-load-track' };
const expectedDeviceName = 'Loaded Synthetic Instrument';
const beforeDevices = [
  { id: 'offline-existing-eq', name: 'Synthetic EQ', type: 'audio-effect' },
];
const loadedDevice = {
  id: 'offline-loaded-instrument',
  name: expectedDeviceName,
  type: 'instrument',
};

function createBrowserLoadFixture() {
  let devices = structuredClone(beforeDevices);
  const commands = [];
  const pages = [];
  const reads = [];
  const listReads = [];
  const selectedResults = [];
  const service = {
    bridge: {
      connected: false,
      compatible: false,
      state: {
        extensionInstanceId: '00000000-0000-4000-8000-000000000117',
        buildId: '7'.repeat(64),
      },
    },
    browserBinding: { trackId: track.id, revision: 7 },
    async read(path) {
      reads.push(path);
      if (path === 'popupBrowser.exists') return { value: true, observedRevision: 7 };
      if (path === 'application.projectName') return { value: project, observedRevision: 1 };
      if (path === 'browserResults.0.name') return { value: expectedDeviceName, observedRevision: 1 };
      throw new Error(`unexpected synthetic browser read: ${path}`);
    },
    async page(path, offset) {
      pages.push({ path, offset });
      return { success: true, verified: true, executed: false, value: offset, nativeBitwigVerified: false };
    },
    async set(path, value) {
      assert.equal(path, 'browserResults.0.isSelected');
      assert.equal(value, true);
      selectedResults.push({ path, value });
      return { success: true, verified: true, executed: true, executionUnknown: false, nativeBitwigVerified: false };
    },
    async listDevices(requestedTrack) {
      listReads.push(structuredClone(requestedTrack));
      assert.equal(requestedTrack.id, track.id);
      assert.ok(requestedTrack.nameMatch === undefined || requestedTrack.nameMatch === 'exact');
      return {
        success: true,
        verified: true,
        count: devices.length,
        devices: structuredClone(devices),
        state: 'OFFLINE_SYNTHETIC_ONLY',
        nativeBitwigVerified: false,
      };
    },
    async call(command) {
      commands.push(structuredClone(command));
      assert.deepEqual(command, {
        op: 'invoke',
        path: 'popupBrowser',
        method: 'commit',
        args: [],
        confirm: true,
      });
      devices = [...devices, structuredClone(loadedDevice)];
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
  return { service, commands, pages, reads, listReads, selectedResults, get devices() { return structuredClone(devices); } };
}

test('registered browser load is independently confirmed by a separate registered device-list getter', async () => {
  const loadTool = definitions.find(definition => definition.name === 'bitwig_browser_load');
  const listTool = definitions.find(definition => definition.name === 'bitwig_list_devices');
  assert.ok(loadTool, 'the Full192 registry contains bitwig_browser_load');
  assert.ok(listTool, 'the Full192 registry contains bitwig_list_devices');
  const loadArgs = z.object(loadTool.schema).strict().parse({
    index: 0,
    resultName: expectedDeviceName,
    expectedDeviceName,
    confirm: true,
    dryRun: false,
  });
  const listArgs = z.object(listTool.schema).strict().parse({ track });
  const fixture = createBrowserLoadFixture();
  const session = await connectOfflineMcpClient(fixture.service);

  try {
    const loaded = await session.client.callTool({ name: loadTool.name, arguments: loadArgs });
    assert.equal(loaded.isError, false, JSON.stringify(loaded.structuredContent));
    assert.equal(loaded.structuredContent.success, true);
    assert.equal(loaded.structuredContent.verified, true);
    assert.equal(loaded.structuredContent.executed, true);
    assert.notEqual(loaded.structuredContent.executionUnknown, true);
    assert.equal(loaded.structuredContent.state, 'TARGET_STATE_VERIFIED');
    assert.equal(loaded.structuredContent.beforeCount, 1);
    assert.equal(loaded.structuredContent.actualCount, 2);
    assert.equal(loaded.structuredContent.expectedDeviceName, expectedDeviceName);
    assert.equal(loaded.structuredContent.verification, 'independent_end_insertion_chain_readback');
    assert.deepEqual(loaded.structuredContent.devices, [...beforeDevices, loadedDevice]);

    const getterStart = fixture.listReads.length;
    const inventory = await session.client.callTool({ name: listTool.name, arguments: listArgs });
    assert.equal(inventory.isError, false, JSON.stringify(inventory.structuredContent));
    assert.equal(inventory.structuredContent.success, true);
    assert.equal(inventory.structuredContent.count, 2);
    assert.deepEqual(inventory.structuredContent.devices, [...beforeDevices, loadedDevice]);
    assert.deepEqual(fixture.listReads.slice(getterStart), [{ ...track, nameMatch: 'exact' }], 'the registered getter performs an independent chain inventory');

    assert.equal(fixture.commands.length, 1, 'the browser commit is attempted exactly once');
    assert.deepEqual(fixture.pages, [{ path: 'browserResults.scrollPosition', offset: 0 }]);
    assert.deepEqual(fixture.selectedResults, [{ path: 'browserResults.0.isSelected', value: true }]);
    assert.ok(fixture.reads.filter(path => path === 'popupBrowser.exists').length >= 2,
      'the synthetic browser session remains bound through commit');
    assert.equal(fixture.service.browserBinding, null, 'a consumed synthetic browser binding is cleared after commit');
    assert.equal(fixture.service.bridge.connected, false, 'the SDK fixture is disconnected from native Bitwig');
  } finally {
    await session.close();
  }
});
