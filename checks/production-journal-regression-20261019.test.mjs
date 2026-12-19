// Supplemental offline acceptance tests. Never connect to a Bitwig provider.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, realpath, rm } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { Client } from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import { InMemoryTransport } from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/inMemory.js';
import { createMcp, createService, definitions } from '../release-candidates/note-preflight-evidence-20261010/src/server.mjs';
import { installErrorContract } from '../release-candidates/note-preflight-evidence-20261010/src/error-contract-adapter.mjs';
import { createBatchJournalStore } from '../release-candidates/note-preflight-evidence-20261010/src/batch-journal.mjs';

const scope = {
  project: 'Offline production journal fixture', projectRootId: 'synthetic-owned-root',
  buildId: 'a'.repeat(64), extensionInstanceId: '10000000-0000-4000-8000-000000000001'
};
const executionId = '20000000-0000-4000-8000-000000000019';
const request = extra => ({
  executionId, expectedScope: scope, expectedSceneCount: 0,
  sections: [{ key: 'intro', name: 'Intro', lengthBeats: 8 }],
  tracks: [{ name: 'Owned synthetic MIDI', clips: [{ section: 'intro', notes: [
    { channel: 0, step: 0, pitch: 60, velocity: 90, duration: 0.25 }
  ] }] }], confirm: true, ...extra
});

async function journalDirectory(t) {
  const parent = await realpath(tmpdir());
  const directory = await mkdtemp(join(parent, 'bitwig-mcp-production-journal-'));
  t.after(async () => {
    // Delete only the temporary directory created by this fixture, never a
    // project, historical journal or path obtained from an MCP result.
    assert.equal(dirname(resolve(directory)), parent);
    assert.ok(basename(directory).startsWith('bitwig-mcp-production-journal-'));
    assert.equal(await realpath(directory), resolve(directory));
    await rm(directory, { recursive: true });
  });
  return directory;
}

async function withClient(store, run) {
  let bridgeCalls = 0;
  const service = createService({
    connected: false, compatible: false, state: null,
    async call() { bridgeCalls++; assert.fail('No Bitwig bridge access permitted.'); }
  });
  if (store) service.batchJournalStore = store;
  const mcp = createMcp(service);
  // Keep this acceptance fixture's audit in memory; no shared runtime log.
  installErrorContract(mcp, definitions, service, { audit: () => {} });
  const client = new Client({ name: 'offline-production-journal-regression', version: '20261019' });
  const [ct, st] = InMemoryTransport.createLinkedPair();
  try {
    await mcp.connect(st); await client.connect(ct);
    await run(client, service);
  } finally {
    await client.close(); await mcp.close();
    assert.equal(bridgeCalls, 0, 'Neither journal inspection nor a rejected replay may enter the bridge.');
  }
}

test('public production dry plan preserves caller ID without consuming it; later disconnected attempt is journaled once', async t => {
  const directory = await journalDirectory(t);
  await withClient(createBatchJournalStore(directory), async client => {
    const dry = (await client.callTool({ name: 'bitwig_build_production', arguments: request({ dryRun: true }) })).structuredContent;
    assert.equal(dry.success, true); assert.equal(dry.executionId, executionId);
    assert.equal(dry.journalAvailable, false); assert.equal(dry.executed, false);
    assert.equal(dry.verified, false); assert.equal(dry.arrangerTimelineVerified, false);
    assert.deepEqual(await readdir(directory), []);
    const actual = await client.callTool({ name: 'bitwig_build_production', arguments: request() });
    assert.equal(actual.isError, true); assert.equal(actual.structuredContent.executionId, executionId);
    assert.equal(actual.structuredContent.error.code, 'EXTENSION_NOT_CONNECTED');
    assert.equal(actual.structuredContent.executed, false); assert.equal(actual.structuredContent.journalAvailable, true);
    const independent = await createBatchJournalStore(directory).read(executionId, scope);
    assert.equal(independent.status, 'TERMINAL');
    assert.equal(independent.result.error.code, 'EXTENSION_NOT_CONNECTED');
    assert.equal(independent.result.executionUnknown, false);
  });
});

test('public production with explicit ID and unavailable journal fails before any native read or mutation', async () => {
  await withClient(null, async client => {
    const response = await client.callTool({ name: 'bitwig_build_production', arguments: request() });
    assert.equal(response.isError, true);
    assert.equal(response.structuredContent.error.code, 'BATCH_JOURNAL_UNAVAILABLE');
    assert.equal(response.structuredContent.executed, false);
    assert.equal(response.structuredContent.executionUnknown, false);
  });
});

for (const terminal of [false, true]) for (const changedScope of [false, true]) {
  test(`public production rejects existing ${terminal ? 'UNKNOWN terminal' : 'RUNNING'} ID with ${changedScope ? 'changed' : 'same'} scope after independent reader restart`, async t => {
    const directory = await journalDirectory(t), seed = createBatchJournalStore(directory);
    const journal = await seed.begin(executionId, scope);
    if (terminal) {
      // Seed historical uncertainty as data; do not simulate a successful
      // native write or lift any real runtime quarantine.
      journal.status = 'TERMINAL';
      journal.result = { success: false, verified: false, executed: null, executionUnknown: true, error: { code: 'EXECUTION_UNKNOWN' } };
      await seed.save(journal);
    }
    const path = join(directory, executionId + '.json'), before = await readFile(path);
    await withClient(createBatchJournalStore(directory), async client => {
      const args = request(changedScope ? { expectedScope: { ...scope, projectRootId: 'other-synthetic-root' } } : {});
      const response = await client.callTool({ name: 'bitwig_build_production', arguments: args });
      assert.equal(response.isError, true);
      assert.equal(response.structuredContent.error.code, 'BATCH_EXECUTION_ID_ALREADY_USED');
      assert.equal(response.structuredContent.executionId, executionId);
      assert.equal(response.structuredContent.executed, false);
      assert.deepEqual(await readFile(path), before, 'A rejected replay must not overwrite historical evidence.');
      const status = (await client.callTool({ name: 'bitwig_batch_status', arguments: { executionId, expectedScope: scope } })).structuredContent;
      assert.equal(status.success, true); assert.equal(status.targetStateReverified, false);
      assert.equal(status.verificationScope, 'stored_execution_journal_only');
      assert.equal(status.journal.status, terminal ? 'TERMINAL' : 'RUNNING');
      if (terminal) {
        assert.equal(status.journal.result.executionUnknown, true);
        assert.equal(status.journal.result.executed, null);
      }
      const foreignStatus = await client.callTool({ name: 'bitwig_batch_status', arguments: {
        executionId, expectedScope: { ...scope, projectRootId: 'other-synthetic-root' }
      } });
      assert.equal(foreignStatus.isError, true);
      assert.equal(foreignStatus.structuredContent.error.code, 'STALE_TARGET');
      assert.deepEqual(await readFile(path), before);
    });
  });
}
