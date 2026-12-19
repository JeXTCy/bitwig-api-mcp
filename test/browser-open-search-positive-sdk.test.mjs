import assert from 'node:assert/strict';
import test from 'node:test';
import {connectOfflineMcpClient} from './fixtures/offline-mcp-client.mjs';

test('registered browser open changes synthetic popup state and a separate SDK search reads results', async () => {
  let browserOpen = false;
  let revision = 11;
  let pageOffset = 0;
  const names = ['Bass Device', 'Lead Synth'];
  const reads = [];
  const invokes = [];
  const pages = [];
  const focusedTracks = [];
  const service = {
    browserBinding: null,
    async read(path) {
      reads.push(path);
      if (path === 'popupBrowser.exists') return { value: browserOpen, observedRevision: revision };
      if (path === 'browserResults.itemCount') return { value: names.length, observedRevision: revision };
      if (path === 'browserResults.scrollPosition') return { value: pageOffset, observedRevision: revision };
      const nameMatch = /^browserResults\.(\d+)\.name$/.exec(path);
      if (nameMatch) return { value: names[pageOffset + Number(nameMatch[1])], observedRevision: revision };
      throw new Error(`unexpected browser read: ${path}`);
    },
    async focusTrack(target) {
      focusedTracks.push(structuredClone(target));
      return { id: 'track-1', name: 'Lead' };
    },
    async invoke(...command) {
      invokes.push(structuredClone(command));
      assert.equal(browserOpen, false, 'browser starts closed');
      browserOpen = true;
      revision = 12;
      return { success: true, verified: true, executed: true };
    },
    async page(path, offset) {
      assert.equal(path, 'browserResults.scrollPosition');
      pageOffset = offset;
      pages.push(offset);
    },
  };
  const session = await connectOfflineMcpClient(service);

  try {
    const opened = await session.client.callTool({
      name: 'bitwig_browser_open',
      arguments: { track: { id: 'track-1' } },
    });
    assert.equal(opened.isError, false);
    assert.equal(opened.structuredContent.verified, true);
    assert.equal(opened.structuredContent.executed, true);
    assert.deepEqual(focusedTracks, [{ id: 'track-1', nameMatch: 'exact' }]);
    assert.deepEqual(invokes, [[
      'cursorTrack.endOfDeviceChainInsertionPoint',
      'browse',
      [],
      'popupBrowser.exists',
      true,
      { track: { id: 'track-1', nameMatch: 'exact' }, dryRun: false },
    ]]);
    assert.deepEqual(service.browserBinding, { trackId: 'track-1', revision: 12 });

    const searched = await session.client.callTool({
      name: 'bitwig_browser_search',
      arguments: { query: 'synth', offset: 0, limit: 2 },
    });
    assert.equal(searched.isError, false);
    assert.equal(searched.structuredContent.success, true);
    assert.equal(searched.structuredContent.requestedRangeComplete, true);
    assert.deepEqual(searched.structuredContent.results, [{ index: 1, name: 'Lead Synth' }]);
    assert.deepEqual(pages, [0]);
    assert.equal(reads.filter(path => path === 'popupBrowser.exists').length, 4);
    assert.ok(reads.includes('browserResults.0.name'));
    assert.ok(reads.includes('browserResults.1.name'));
    assert.equal(service.bridge.connected, false);
  } finally {
    await session.close();
  }
});
