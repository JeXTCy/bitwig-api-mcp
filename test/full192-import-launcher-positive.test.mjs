import assert from 'node:assert/strict';
import test from 'node:test';
import {createHash} from 'node:crypto';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {join, resolve} from 'node:path';
import {z} from 'zod';
import {definitions} from '../src/server.mjs';
import {connectOfflineMcpClient} from './fixtures/offline-mcp-client.mjs';
import {syntheticLauncherReceipt} from './fixtures/launcher-inventory-protocol.mjs';

const expectedScope = {
  project: 'Synthetic Import Project',
  projectRootId: 'synthetic-import-root',
  buildId: 'e'.repeat(64),
  extensionInstanceId: '00000000-0000-4000-8000-000000000001',
};

function midiFixture() {
  const header = Buffer.alloc(14);
  header.write('MThd', 0, 'ascii');
  header.writeUInt32BE(6, 4);
  header.writeUInt16BE(0, 8);
  header.writeUInt16BE(1, 10);
  header.writeUInt16BE(480, 12);
  const events = Buffer.from([0, 0x90, 60, 100, 0x83, 0x60, 0x80, 60, 64, 0, 0xff, 0x2f, 0]);
  const track = Buffer.alloc(8);
  track.write('MTrk', 0, 'ascii');
  track.writeUInt32BE(events.length, 4);
  return Buffer.concat([header, track, events]);
}

function createSyntheticImportService(expectedClipName) {
  const calls = [];
  const pages = [];
  const reads = [];
  let pinned = false;
  let cursorBankOffset = 0;
  let targetBankOffset = 0;
  let imported = false;
  const bridge = {
    connected: true,
    compatible: true,
    state: {
      buildId: expectedScope.buildId,
      extensionInstanceId: expectedScope.extensionInstanceId,
      launcherFileImportVersion: 1,
    },
  };
  const emptySlot = {
    sceneIndex: 0,
    name: 'Empty Slot',
    hasContent: false,
    isSelected: false,
    isPlaying: false,
    isPlaybackQueued: false,
    isRecording: false,
    isRecordingQueued: false,
    isStopQueued: false,
  };
  const importedSlot = {
    ...emptySlot,
    name: expectedClipName,
    hasContent: true,
    color: [0.2, 0.4, 0.6, 1],
  };
  const currentSlot = () => structuredClone(imported ? importedSlot : emptySlot);
  const service = {
    syntheticOnly: true,
    nativeBitwigVerified: false,
    bridge,
    calls,
    pages,
    reads,
    async track(target) {
      assert.deepEqual(target, {id: 'synthetic-track'});
      return {id: 'synthetic-track', name: 'Synthetic Track', handle: 'cursorTrack', isMaster: false};
    },
    async read(path) {
      reads.push(path);
      const values = {
        'project.getRootTrackGroup.channelId': expectedScope.projectRootId,
        'project.getRootTrackGroup.exists': true,
        'application.projectName': expectedScope.project,
        'transport.isPlaying': false,
        'transport.isArrangerRecordEnabled': false,
        'transport.isArrangerAutomationWriteEnabled': false,
        'transport.isClipLauncherAutomationWriteEnabled': false,
        'cursorTrack.channelId': 'synthetic-track',
        'launcherTarget.track.exists': true,
        'launcherTarget.track.channelId': 'synthetic-track',
        'launcherTarget.track.name': 'Synthetic Track',
        'launcherTarget.track.isPinned': pinned,
        'launcherTarget.track.arm': false,
        'launcherTarget.bank.itemCount': 1,
        'launcherTarget.bank.scrollPosition': targetBankOffset,
        'launcherTarget.slot.exists': true,
        'launcherTarget.slot.sceneIndex': 0,
      };
      assert.ok(Object.hasOwn(values, path), `unexpected synthetic read ${path}`);
      return {
        success: true,
        verified: true,
        executed: false,
        executionUnknown: false,
        value: values[path],
        observedRevision: 1,
        context: `synthetic-import:${path}`,
        nativeBitwigVerified: false,
      };
    },
    async set(path, value) {
      assert.equal(path, 'launcherTarget.track.isPinned');
      assert.equal(value, true);
      pinned = true;
      return {
        success: true,
        verified: true,
        executed: true,
        executionUnknown: false,
        actual: true,
        observedRevision: 2,
        context: 'synthetic-import:pinned-track',
        nativeBitwigVerified: false,
      };
    },
    async page(path, value) {
      pages.push({path, value});
      if (path === 'cursorTrack.clipLauncherSlotBank.scrollPosition') cursorBankOffset = value;
      else if (path === 'launcherTarget.bank.scrollPosition') targetBankOffset = value;
      else assert.fail(`unexpected synthetic page path ${path}`);
      return {success: true, verified: true, executed: false, executionUnknown: false, value, nativeBitwigVerified: false};
    },
    async call(command) {
      calls.push(structuredClone(command));
      if (command.op === 'launcherWindow') {
        return syntheticLauncherReceipt(expectedScope, {
          kind: 'clips', trackPath: 'cursorTrack', trackId: 'synthetic-track',
          size: 16, count: 1, offset: cursorBankOffset, itemsIncluded: false, valueFreshness: 'stableGetters',
        });
      }
      if (command.op === 'launcherItems') {
        return syntheticLauncherReceipt(expectedScope, {
          kind: 'clips', trackPath: 'cursorTrack', trackId: 'synthetic-track',
          size: 16, count: 1, offset: command.offset, itemsIncluded: true, valueFreshness: 'stableGetters',
          items: [currentSlot()],
        });
      }
      if (command.op === 'launcherSlotState') {
        return {
          success: true,
          verified: true,
          executed: false,
          data: {
            trackId: 'synthetic-track',
            trackPinned: true,
            sceneIndex: 0,
            offset: targetBankOffset,
            slotCount: 1,
            project: expectedScope.project,
            exists: true,
            hasContent: false,
            isPlaying: false,
            isPlaybackQueued: false,
            isRecording: false,
            isRecordingQueued: false,
            isStopQueued: false,
            name: 'Empty Slot',
          },
          nativeBitwigVerified: false,
        };
      }
      if (command.op === 'importLauncherFile') {
        assert.equal(imported, false, 'the synthetic insertion is dispatched at most once');
        assert.equal(command.expectedClipName, expectedClipName);
        assert.equal(command.confirm, true);
        assert.equal(command.fileBytes, midiFixture().length);
        assert.equal(command.project, expectedScope.project);
        assert.equal(command.projectRootId, expectedScope.projectRootId);
        assert.equal(command.expectedExtensionInstanceId, expectedScope.extensionInstanceId);
        assert.equal(command.beforeTarget.hasContent, false);
        assert.equal(command.preconditions.find(item => item.path === 'launcherTarget.slot.exists')?.value, true);
        imported = true;
        return {
          success: true,
          verified: true,
          executed: true,
          executionUnknown: false,
          getterPasses: 2,
          actual: {hasContent: true, name: expectedClipName},
          nativeBitwigVerified: false,
          state: 'SYNTHETIC_ONLY',
        };
      }
      throw new Error(`unexpected synthetic command: ${command.op}`);
    },
  };
  Object.defineProperty(service, 'syntheticState', {
    get() { return {pinned, cursorBankOffset, targetBankOffset, imported, slot: currentSlot()}; },
  });
  return service;
}

test('registered bitwig_import_launcher_file dispatches one hash-bound synthetic import and confirms separate slot inventories', async t => {
  const directory = await mkdtemp(join(process.cwd(), '.full192-launcher-positive-'));
  t.after(() => rm(directory, {recursive: true, force: true}));
  const sourcePath = resolve(directory, 'one-note.mid');
  const bytes = midiFixture();
  await writeFile(sourcePath, bytes, {flag: 'wx'});
  const sourceSha256 = createHash('sha256').update(bytes).digest('hex');
  const expectedClipName = 'Synthetic MIDI Clip';
  const definition = definitions.find(item => item.name === 'bitwig_import_launcher_file');
  assert.ok(definition);
  const input = z.object(definition.schema).strict().parse({
    expectedScope,
    trackId: 'synthetic-track',
    expectedTrackName: 'Synthetic Track',
    sceneIndex: 0,
    source: {path: sourcePath, sha256: sourceSha256},
    expectedClipName,
    confirm: true,
    dryRun: false,
  });
  const service = createSyntheticImportService(expectedClipName);
  const session = await connectOfflineMcpClient(service);
  try {
    const response = await session.client.callTool({name: definition.name, arguments: input});
    assert.equal(response.isError, false, JSON.stringify(response.structuredContent));
    const result = response.structuredContent;
    assert.equal(result.success, true, JSON.stringify(result));
    assert.equal(result.verified, true);
    assert.equal(result.executed, true);
    assert.equal(result.executionUnknown, false);
    assert.equal(result.state, 'TARGET_STATE_VERIFIED');
    assert.equal(result.source.path, sourcePath);
    assert.equal(result.source.sha256, sourceSha256);
    assert.equal(result.source.bytes, bytes.length);
    assert.equal(result.source.bitwigFormatAcceptanceVerified, false);
    assert.equal(result.nativeResult.getterPasses, 2);
    assert.equal(result.actualTarget.name, expectedClipName);
    assert.equal(result.actualTarget.hasContent, true);
    assert.equal(result.inventoryPasses, 2);
    assert.equal(result.otherSlotsPreserved, true);
    assert.equal(result.contentVerified, false);
    assert.equal(result.sourceBytesConsumedByBitwigVerified, false);
    assert.equal(result.persistenceVerified, false);
    assert.equal(result.audioVerified, false);
    assert.equal(result.trackDisarmVerified, false);
    assert.deepEqual(service.calls.filter(command => command.op === 'importLauncherFile').map(command => command.expectedClipName), [expectedClipName]);
    assert.ok(service.calls.some(command => command.op === 'launcherSlotState'));
    assert.ok(service.reads.includes('transport.isPlaying'));
    assert.equal(service.syntheticState.imported, true);
    assert.equal(service.syntheticState.slot.name, expectedClipName);
    assert.equal(service.nativeBitwigVerified, false);
  } finally {
    await session.close();
  }
});
