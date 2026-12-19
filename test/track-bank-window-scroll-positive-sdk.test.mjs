import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import test from 'node:test';
import {z} from 'zod';
import {definitions} from '../src/server.mjs';
import {connectOfflineMcpClient} from './fixtures/offline-mcp-client.mjs';

const projectScope = {
  project: 'Synthetic Track Bank Project',
  projectRootId: 'synthetic-track-bank-root',
  extensionInstanceId: '00000000-0000-4000-8000-000000000001',
  buildId: 'a'.repeat(64),
};
const initialOffset = 0;
const targetOffset = 2;
const expectedCount = 8;
const bankSize = 2;
const guardNames = [
  'transport.isPlaying',
  'transport.isArrangerRecordEnabled',
  'transport.isArrangerAutomationWriteEnabled',
  'transport.isClipLauncherAutomationWriteEnabled',
];
const rowFields = ['exists', 'channelId', 'name', 'position', 'trackType', 'isGroup'];

function tool(name) {
  const found = definitions.find(entry => entry.name === name);
  assert.ok(found, `missing Full192 MCP definition: ${name}`);
  return found;
}

function argumentsFor(name, input) {
  const definition = tool(name);
  return z.object(definition.schema).strict().parse(input);
}

function hash(value) {
  return createHash('sha256').update(value).digest('hex');
}

function createTrackBankService({activeGuard = null} = {}) {
  const commands = [];
  const guardChecks = [];
  const scopeIdentity = {...projectScope};
  const transport = Object.fromEntries(guardNames.map(name => [name, name === activeGuard]));
  let offset = initialOffset;
  let offsetRevision = 1;
  let sampleTick = 0;
  let setterCalls = 0;
  let lastRead;

  function stamp(value, revision = 1) {
    return {value, revision, epoch: revision};
  }

  function rowFor(bankIndex, windowIndex) {
    return {
      windowIndex,
      bankIndex,
      exists: true,
      channelId: `synthetic-track-id-${bankIndex}`,
      name: `Synthetic Track ${bankIndex}`,
      // Public Track.position is preserved as its own value, not inferred from bankIndex.
      position: 100 + bankIndex * 7,
      trackType: 'Audio',
      isGroup: false,
    };
  }

  function windowFrame({includeItems, tick}) {
    const items = includeItems
      ? Array.from({length: Math.min(bankSize, expectedCount - offset)}, (_, windowIndex) =>
        rowFor(offset + windowIndex, windowIndex))
      : [];
    const observed = {
      'project.getRootTrackGroup.channelId': stamp(projectScope.projectRootId),
      'application.projectName': stamp(projectScope.project),
      'project.exists': stamp(true),
      'project.getRootTrackGroup.exists': stamp(true),
      'transport.exists': stamp(true),
      ...Object.fromEntries(guardNames.map(name => [name, stamp(transport[name])])),
      'tracks.exists': stamp(true),
      'tracks.itemCount': stamp(expectedCount),
      'tracks.scrollPosition': stamp(offset, offsetRevision),
    };
    const rowEvidence = {};
    for (const row of items) {
      for (const field of rowFields) {
        const path = `tracks.${row.windowIndex}.${field}`;
        observed[path] = stamp(row[field]);
        rowEvidence[path] = {
          source: 'PUBLIC_GETTER_MATCHES_EXISTING_CALLBACK',
          callbackEpoch: 1,
          callbackRevision: 1,
          minimumCallbackEpoch: 0,
          callbackAfterFence: true,
        };
      }
    }
    const stableMetadata = {...observed};
    delete stableMetadata['tracks.scrollPosition'];
    const anchor = JSON.stringify([
      projectScope.buildId, projectScope.extensionInstanceId, 'tracks', bankSize, bankSize, stableMetadata,
    ]);
    const scrollFrameContext = JSON.stringify([anchor, observed]);
    const scrollContext = hash(scrollFrameContext);
    const rowFreshnessEvidence = includeItems
      ? {mode: 'stableGetters', fields: rowEvidence}
      : {};
    const frameContext = rowFreshnessEvidence.mode
      ? JSON.stringify([scrollFrameContext, true, observed, items, 'identity', rowFreshnessEvidence])
      : JSON.stringify([scrollFrameContext, includeItems, observed, items, 'identity']);
    const context = hash(frameContext);
    const actual = {
      scope: 'tracks',
      profile: 'identity',
      detailFields: [],
      colorAlphaCallbackVerified: false,
      exists: true,
      count: expectedCount,
      offset,
      size: bankSize,
      capacity: bankSize,
      sampleTick: tick,
      project: projectScope.project,
      projectRootId: projectScope.projectRootId,
      buildId: projectScope.buildId,
      extensionInstanceId: projectScope.extensionInstanceId,
      ownerTrackId: null,
      observed,
      context,
      frameContext,
      scrollContext,
      scrollFrameContext,
      itemsIncluded: includeItems,
      items,
      ...(rowFreshnessEvidence.mode ? {rowFreshnessEvidence} : {}),
      completeBankWindowCoverage: includeItems && offset === 0 && expectedCount <= bankSize,
    };
    return actual;
  }

  function newFrame(includeItems) {
    sampleTick += 1;
    return windowFrame({includeItems, tick: sampleTick});
  }

  function checkStopped(stage) {
    const snapshot = {...transport};
    guardChecks.push({stage, snapshot});
    if (Object.values(snapshot).some(Boolean)) {
      const error = new Error(`TRANSPORT_WRITE_ACTIVE at ${stage}`);
      error.code = 'TRANSPORT_WRITE_ACTIVE';
      throw error;
    }
  }

  function stateReceipt(includeItems) {
    const before = newFrame(includeItems);
    const first = newFrame(includeItems);
    const second = newFrame(includeItems);
    lastRead = second;
    return {
      success: true,
      verified: true,
      executed: false,
      executionUnknown: false,
      guardExecutionUnknown: false,
      action: 'state',
      scope: 'tracks',
      state: 'OBSERVED_STATE_READ',
      before,
      actual: second,
      samples: [first, second],
      getterPasses: 2,
      rowFreshnessMode: 'stableGetters',
      rowGetterFreshnessVerified: includeItems,
      postRetargetCallbackFreshnessRequired: false,
      writesUncertainUntilReload: false,
      verificationScope: includeItems
        ? 'synthetic_current_bank_metadata_and_fresh_row_identity_samples_only'
        : 'synthetic_current_bank_metadata_samples_only',
      newWindowItemsVerified: includeItems,
      nativeBitwigVerified: false,
      syntheticFixture: true,
    };
  }

  const service = {
    syntheticFixture: true,
    nativeBitwigVerified: false,
    // The MCP SDK transport is offline; these fields deliberately advertise no live bridge.
    bridge: {connected: false, compatible: false, state: null},
    commands,
    guardChecks,
    transport,
    get setterCalls() { return setterCalls; },
    async call(command) {
      commands.push(structuredClone(command));
      assert.equal(command.op, 'trackBankWindow', 'only the registered track-bank tools are expected');

      if (command.action === 'state') {
        return stateReceipt(command.includeItems);
      }

      assert.equal(command.action, 'scroll');
      assert.ok(lastRead, 'scroll must be based on a separately read fresh scrollContext');
      assert.equal(command.scope, 'tracks');
      assert.deepEqual(command.expectedScope, scopeIdentity);
      assert.equal(command.context, lastRead.scrollContext);
      assert.equal(command.expectedCurrentOffset, offset);
      assert.equal(command.expectedCount, expectedCount);
      assert.equal(command.targetOffset, targetOffset);
      assert.equal(command.confirm, true);
      assert.equal(command.acknowledgeBankRetarget, true);
      assert.equal(command.dryRun, false);

      const before = newFrame(false);
      assert.equal(before.offset, command.expectedCurrentOffset);
      assert.equal(before.scrollContext, command.context);
      checkStopped('pre-dispatch');
      const preDispatch = newFrame(false);
      assert.equal(preDispatch.scrollContext, command.context,
        'scope and offset metadata must stay bound through the pre-dispatch recheck');
      checkStopped('pre-dispatch-recheck');

      setterCalls += 1;
      offset = command.targetOffset;
      offsetRevision += 1; // Synthetic offset observer callback after the one setter call.

      checkStopped('later-getter-frame-1');
      const first = newFrame(false);
      checkStopped('later-getter-frame-2');
      const second = newFrame(false);
      assert.equal(first.offset, targetOffset);
      assert.equal(second.offset, targetOffset);
      assert.ok(second.observed['tracks.scrollPosition'].revision > before.observed['tracks.scrollPosition'].revision);
      lastRead = second;
      return {
        success: true,
        verified: true,
        executed: true,
        executionUnknown: false,
        guardExecutionUnknown: false,
        action: 'scroll',
        scope: 'tracks',
        state: 'TARGET_STATE_VERIFIED',
        before,
        actual: second,
        samples: [first, second],
        requestedOffset: targetOffset,
        noOp: false,
        getterPasses: 2,
        verificationScope: 'synthetic_absolute_offset_and_two_later_metadata_samples_only',
        nativeCallEvidence: {
          available: true,
          entered: 1,
          returned: 1,
          effects: [{target: 'tracks.scrollPosition', apiCall: 'SettableIntegerValue.set(int)', returned: true}],
          untrackedMutationPossible: false,
        },
        nativeBitwigVerified: false,
        syntheticFixture: true,
      };
    },
  };
  return service;
}

async function readWindow(client, input) {
  const response = await client.callTool({
    name: 'bitwig_get_track_bank_window',
    arguments: argumentsFor('bitwig_get_track_bank_window', input),
  });
  assert.equal(response.isError, false, JSON.stringify(response.structuredContent));
  return response.structuredContent;
}

async function scrollWindow(client, input) {
  return client.callTool({
    name: 'bitwig_scroll_track_bank_window',
    arguments: argumentsFor('bitwig_scroll_track_bank_window', input),
  });
}

test('MCP SDK scrolls one synthetic track-bank offset and a separate getter confirms scope and rows', async () => {
  const service = createTrackBankService();
  const session = await connectOfflineMcpClient(service);
  try {
    const before = await readWindow(session.client, {
      scope: 'tracks', includeItems: false, profile: 'identity', rowFreshness: 'stableGetters',
    });
    assert.equal(before.actual.offset, initialOffset);
    assert.equal(before.actual.scrollContext.length, 64);
    assert.equal(before.nativeBitwigVerified, false);

    const scrollResponse = await scrollWindow(session.client, {
      scope: 'tracks',
      expectedScope: {
        project: before.actual.project,
        projectRootId: before.actual.projectRootId,
        extensionInstanceId: before.actual.extensionInstanceId,
        buildId: before.actual.buildId,
      },
      context: before.actual.scrollContext,
      expectedCurrentOffset: before.actual.offset,
      expectedCount: before.actual.count,
      targetOffset,
      confirm: true,
      acknowledgeBankRetarget: true,
      dryRun: false,
    });
    assert.equal(scrollResponse.isError, false, JSON.stringify(scrollResponse.structuredContent));
    assert.equal(scrollResponse.structuredContent.success, true);
    assert.equal(scrollResponse.structuredContent.verified, true);
    assert.equal(scrollResponse.structuredContent.executed, true);
    assert.equal(scrollResponse.structuredContent.actual.offset, targetOffset);
    assert.equal(scrollResponse.structuredContent.getterPasses, 2);
    assert.equal(scrollResponse.structuredContent.nativeBitwigVerified, false);

    // This is a separate registered MCP getter call after the scroll receipt.
    const after = await readWindow(session.client, {
      scope: 'tracks', includeItems: true, profile: 'identity', rowFreshness: 'stableGetters',
    });
    assert.equal(after.success, true);
    assert.equal(after.verified, true);
    assert.equal(after.executed, false);
    assert.equal(after.executionUnknown, false);
    assert.equal(after.state, 'OBSERVED_STATE_READ');
    assert.equal(after.getterPasses, 2);
    assert.equal(after.newWindowItemsVerified, true);
    assert.equal(after.nativeBitwigVerified, false);
    assert.equal(after.actual.offset, targetOffset);
    assert.equal(after.actual.scope, before.actual.scope);
    assert.equal(after.actual.project, before.actual.project);
    assert.equal(after.actual.projectRootId, before.actual.projectRootId);
    assert.equal(after.actual.extensionInstanceId, before.actual.extensionInstanceId);
    assert.equal(after.actual.buildId, before.actual.buildId);
    assert.equal(after.actual.ownerTrackId, null);
    assert.equal(after.actual.itemsIncluded, true);
    assert.equal(after.actual.rowFreshnessEvidence.mode, 'stableGetters');
    assert.equal(after.rowGetterFreshnessVerified, true);
    assert.deepEqual(after.actual.items.map(item => item.channelId), [
      'synthetic-track-id-2', 'synthetic-track-id-3',
    ]);
    for (const [windowIndex, item] of after.actual.items.entries()) {
      const bankIndex = targetOffset + windowIndex;
      assert.equal(item.windowIndex, windowIndex);
      assert.equal(item.bankIndex, bankIndex);
      assert.equal(item.name, `Synthetic Track ${bankIndex}`);
      assert.equal(item.position, 100 + bankIndex * 7);
      assert.notEqual(item.position, item.bankIndex,
        'public Track.position is checked independently from the bank-relative identity');
    }

    assert.equal(service.commands.filter(command => command.action === 'scroll').length, 1,
      'the synthetic public offset setter is represented by exactly one scroll dispatch');
    assert.equal(service.commands.filter(command => command.action === 'state').length, 2,
      'the precondition read and independent post-scroll read are separate getter tool calls');
    assert.deepEqual(service.guardChecks.map(check => check.stage), [
      'pre-dispatch', 'pre-dispatch-recheck', 'later-getter-frame-1', 'later-getter-frame-2',
    ]);
    for (const check of service.guardChecks) {
      assert.deepEqual(check.snapshot, Object.fromEntries(guardNames.map(name => [name, false])));
    }
    assert.equal(service.setterCalls, 1);
    assert.equal(service.syntheticFixture, true);
    assert.equal(service.bridge.connected, false);
    assert.equal(service.nativeBitwigVerified, false);
  } finally {
    await session.close();
  }
});

test('MCP SDK track-bank scroll rejects each active transport or automation guard before dispatch', async t => {
  for (const activeGuard of guardNames) {
    await t.test(activeGuard, async () => {
      const service = createTrackBankService({activeGuard});
      const session = await connectOfflineMcpClient(service);
      try {
        const before = await readWindow(session.client, {
          scope: 'tracks', includeItems: false, profile: 'identity', rowFreshness: 'stableGetters',
        });
        const response = await scrollWindow(session.client, {
          scope: 'tracks',
          expectedScope: {
            project: before.actual.project,
            projectRootId: before.actual.projectRootId,
            extensionInstanceId: before.actual.extensionInstanceId,
            buildId: before.actual.buildId,
          },
          context: before.actual.scrollContext,
          expectedCurrentOffset: before.actual.offset,
          expectedCount: before.actual.count,
          targetOffset,
          confirm: true,
          acknowledgeBankRetarget: true,
          dryRun: false,
        });
        assert.equal(response.isError, true, JSON.stringify(response.structuredContent));
        assert.equal(response.structuredContent.success, false);
        assert.equal(response.structuredContent.error.code, 'TRANSPORT_WRITE_ACTIVE');
        assert.equal(service.setterCalls, 0, 'an active guard must block the setter before dispatch');
        assert.equal(service.commands.filter(command => command.action === 'scroll').length, 1,
          'the guard rejection is one attempted MCP command, with no repeated write');
        assert.equal(service.guardChecks.length, 1);
        assert.equal(service.guardChecks[0].snapshot[activeGuard], true);
      } finally {
        await session.close();
      }
    });
  }
});
