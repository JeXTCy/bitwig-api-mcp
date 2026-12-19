import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { ownedSession } from '../release-candidates/note-preflight-evidence-20261010/scripts/owned-session.mjs';
import { longToolTransport } from '../release-candidates/note-preflight-evidence-20261010/scripts/long-tool-transport.mjs';
const json = async p => JSON.parse((await readFile(p, 'utf8')).replace(/^\uFEFF/, ''));
const before = await json('docs/PRODUCTION_FINAL_SNAPSHOT_SAVE_QUIT_20261011.json');
const closed = await json('docs/PRODUCTION_OWN_SAVED_TAB_CLOSED_20261011.json');
const release = await json('docs/CURRENT_RELEASE.json');
const file = 'docs/PRODUCTION_FINAL_REOPEN_LAUNCH_20261011.json';
const j = { timestamp: new Date().toISOString(), status: 'OBSERVED_REOPEN_CHECK_STARTED', actions: [], launchDispatched: false, manualReopenAcknowledged: false, fullGoalComplete: false };
const save = () => writeFile(file, JSON.stringify(j, null, 2) + '\n');
await writeFile(file, JSON.stringify(j, null, 2) + '\n', { flag: 'wx' });
const connection = longToolTransport(release.endpoint);
const client = new Client({ name: 'production-observed-reopen', version: '1' });
const owned = ownedSession(client, connection.transport);
try {
  assert.equal(closed.closedOwnTabVerified, true);
  assert.equal(closed.session.unresolvedRequests, 0);
  j.closedOwnTabVerified = true;
  j.fileSha256 = createHash('sha256').update(await readFile(before.projectFile)).digest('hex');
  assert.equal(j.fileSha256, before.fileSha256);
  j.healthBefore = await fetch('http://127.0.0.1:8875/health').then(r => r.json());
  assert.equal(j.healthBefore.bitwigConnected, true);
  assert.equal(j.healthBefore.state.buildId, release.buildId);
  assert.notEqual(j.healthBefore.state.extensionInstanceId, closed.expectedScope.extensionInstanceId);
  await client.connect(connection.transport);
  for (const path of ['application.projectName', 'project.getRootTrackGroup.channelId', 'transport.isPlaying', 'transport.isArrangerRecordEnabled', 'transport.isArrangerAutomationWriteEnabled', 'transport.isClipLauncherAutomationWriteEnabled', 'project.isModified']) {
    const r = (await owned.client.callTool({ name: 'bitwig_api_read', arguments: { path } }, undefined, { timeout: 900000 })).structuredContent;
    j.actions.push({ path, result: r }); await save();
    assert.equal(r.success, true); assert.equal(r.verified, true); assert.equal(r.executionUnknown, false);
    const expected = path === 'application.projectName' ? before.expectedScope.project : path === 'project.getRootTrackGroup.channelId' ? before.expectedScope.projectRootId : false;
    assert.equal(r.value, expected);
  }
  j.healthAfter = await fetch('http://127.0.0.1:8875/health').then(r => r.json());
  assert.equal(j.healthAfter.bitwigConnected, true);
  assert.equal(j.healthAfter.state.extensionInstanceId, j.healthBefore.state.extensionInstanceId);
  assert.equal(createHash('sha256').update(await readFile(before.projectFile)).digest('hex'), j.fileSha256);
  j.expectedScope = { ...before.expectedScope, extensionInstanceId: j.healthAfter.state.extensionInstanceId };
  j.reopenObservedIndependently = true;
  j.nativeInstanceChanged = true;
  j.status = 'OWN_SAVED_FILE_REOPEN_OBSERVED_NEW_NATIVE_INSTANCE';
  console.log(JSON.stringify({ status: j.status, expectedScope: j.expectedScope, fileSha256: j.fileSha256 }));
} catch (e) {
  j.status = 'OBSERVED_REOPEN_CHECK_STOPPED'; j.failure = { message: e.message, code: e.code }; process.exitCode = 1;
  console.log(JSON.stringify({ status: j.status, failure: j.failure }));
} finally {
  j.session = await owned.close(); await connection.closeFetch(); await save();
}
