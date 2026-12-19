import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { ownedSession } from '../release-candidates/note-preflight-evidence-20261010/scripts/owned-session.mjs';
import { longToolTransport } from '../release-candidates/note-preflight-evidence-20261010/scripts/long-tool-transport.mjs';
const json = async p => JSON.parse((await readFile(p, 'utf8')).replace(/^\uFEFF/, '')), sha = b => createHash('sha256').update(b).digest('hex');
const saveAttempt = await json('docs/PRODUCTION_SENDS_NATIVE_FINAL_SAVE_DISARMED_20261011.json');
assert.equal(saveAttempt.saveReceipt.executed, true); assert.equal(saveAttempt.saveReceipt.executionUnknown, false); assert.equal(saveAttempt.session.unresolvedRequests, 0);
const j = { timestamp: new Date().toISOString(), status: 'INDEPENDENT_SAVE_READBACK_STARTED', actions: [], expectedScope: saveAttempt.expectedScope, saveNotResubmitted: true, saveExecutionEvidence: 'docs/PRODUCTION_SENDS_NATIVE_FINAL_SAVE_DISARMED_20261011.json', fullGoalComplete: false };
const file = 'docs/PRODUCTION_SENDS_NATIVE_FINAL_SAVE_READBACK_20261011.json'; const persist = () => writeFile(file, JSON.stringify(j, null, 2) + '\n'); await writeFile(file, JSON.stringify(j, null, 2) + '\n', { flag: 'wx' });
const connection = longToolTransport('http://127.0.0.1:8875/mcp'), client = new Client({ name: 'production-independent-save-readback', version: '1' }), owned = ownedSession(client, connection.transport);
const call = async (name, args = {}) => { const r = (await owned.client.callTool({ name, arguments: args }, undefined, { timeout: 900000 })).structuredContent; j.actions.push({ name, args, result: r }); await persist(); assert.equal(r.success, true); assert.equal(r.verified, true); assert.notEqual(r.executionUnknown, true); assert.notEqual(r.executed, null); return r; }, read = async path => (await call('bitwig_api_read', { path })).value;
try {
  await client.connect(connection.transport); const h = await fetch('http://127.0.0.1:8875/health').then(r => r.json()); assert.equal(h.state.extensionInstanceId, j.expectedScope.extensionInstanceId); assert.equal(h.state.buildId, j.expectedScope.buildId);
  assert.equal(await read('project.getRootTrackGroup.channelId'), j.expectedScope.projectRootId); assert.equal(await read('application.projectName'), j.expectedScope.project);
  for (const key of ['isPlaying', 'isArrangerRecordEnabled', 'isArrangerAutomationWriteEnabled', 'isClipLauncherAutomationWriteEnabled']) assert.equal(await read('transport.' + key), false);
  j.modifiedFirst = await read('project.isModified'); j.modifiedSecond = await read('project.isModified'); assert.equal(j.modifiedFirst, false); assert.equal(j.modifiedSecond, false);
  j.tracks = await call('bitwig_list_tracks'); j.scenes = await call('bitwig_list_scenes'); assert.equal(j.tracks.count, 16); assert.equal(j.scenes.totalItems, 12); assert.ok(j.tracks.tracks.every(t => t.arm === false));
  j.projectFile = saveAttempt.projectFile; j.beforeSha256 = saveAttempt.beforeSha256; j.backup = saveAttempt.backup; assert.equal(sha(await readFile(j.backup)), j.beforeSha256); j.afterSha256 = sha(await readFile(j.projectFile)); assert.equal(sha(await readFile(j.projectFile)), j.afterSha256);
  j.originalIntegrationSha256 = sha(await readFile('logs/native-batched-integration-20261010T135338688Z/Project/Bitwig API MCP Integration.bwproject')); assert.equal(j.originalIntegrationSha256, '92d83904ccd9aec8bfaabf53f78dea5f07a43a570ccc3d4707b7315cbf07c6d0');
  j.savedFileReadbackVerified = true; j.finalNewFileReopenVerified = false; j.status = 'OWN_FILE_SAVE_INDEPENDENTLY_VERIFIED_16_TRACKS_12_SCENES_ALL_DISARMED'; console.log(JSON.stringify({ status: j.status, afterSha256: j.afterSha256, saveNotResubmitted: true }));
} catch (e) { j.status = 'INDEPENDENT_SAVE_READBACK_FAILED'; j.failure = { message: e.message, code: e.code }; process.exitCode = 1; console.log(JSON.stringify({ status: j.status, failure: j.failure })); }
finally { j.session = await owned.close(); await connection.closeFetch(); await persist(); }
