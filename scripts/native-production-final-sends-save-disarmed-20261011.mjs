import assert from 'node:assert/strict';
import { readFile, writeFile, copyFile, mkdir } from 'node:fs/promises';
import { constants } from 'node:fs';
import { createHash } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { ownedSession } from '../release-candidates/note-preflight-evidence-20261010/scripts/owned-session.mjs';
import { longToolTransport } from '../release-candidates/note-preflight-evidence-20261010/scripts/long-tool-transport.mjs';
const json = async p => JSON.parse((await readFile(p, 'utf8')).replace(/^\uFEFF/, '')), sha = b => createHash('sha256').update(b).digest('hex');
const completed = await json('docs/PRODUCTION_SENDS_NATIVE_CLEANUP_20261011.json'), before = await json('docs/PRODUCTION_FINAL_SNAPSHOT_SAVE_QUIT_20261011.json');
assert.equal(completed.temporaryTracksAndSceneRemovedVerified, true); assert.equal(completed.unknownExecution, false); assert.equal(completed.session.unresolvedRequests, 0);
const j = { timestamp: new Date().toISOString(), status: 'POST_CLEANUP_SAVE_PREFLIGHT', actions: [], expectedScope: completed.expectedScope, fullGoalComplete: false };
const file = 'docs/PRODUCTION_SENDS_NATIVE_FINAL_SAVE_DISARMED_20261011.json'; const save = () => writeFile(file, JSON.stringify(j, null, 2) + '\n');
await writeFile(file, JSON.stringify(j, null, 2) + '\n', { flag: 'wx' });
const connection = longToolTransport('http://127.0.0.1:8875/mcp'), client = new Client({ name: 'production-final-save-after-send-cleanup', version: '1' }), owned = ownedSession(client, connection.transport);
const call = async (name, args = {}, executedOnly = false) => { const r = (await owned.client.callTool({ name, arguments: args }, undefined, { timeout: 900000 })).structuredContent; j.actions.push({ name, args, result: r }); await save(); assert.notEqual(r.executionUnknown, true); assert.notEqual(r.executed, null); if (executedOnly) assert.equal(r.executed, true); else { assert.equal(r.success, true); assert.equal(r.verified, true); } return r; };
const read = async path => (await call('bitwig_api_read', { path })).value;
try {
  await client.connect(connection.transport); const health = await fetch('http://127.0.0.1:8875/health').then(r => r.json()); assert.equal(health.state.buildId, j.expectedScope.buildId); assert.equal(health.state.extensionInstanceId, j.expectedScope.extensionInstanceId);
  const preconditions = [{ path: 'application.projectName', value: j.expectedScope.project }, { path: 'project.getRootTrackGroup.channelId', value: j.expectedScope.projectRootId }, ...['transport.isPlaying', 'transport.isArrangerRecordEnabled', 'transport.isArrangerAutomationWriteEnabled', 'transport.isClipLauncherAutomationWriteEnabled', 'popupBrowser.exists'].map(path => ({ path, value: false }))];
  for (const p of preconditions) assert.equal(await read(p.path), p.value);
  j.finalEffectSelection=await call('bitwig_select_track',{track:{id:'d9ea485b-58bd-4ec5-918d-562c6f80493c'},expectedName:'Production Reverb Return',mode:'editor',confirm:true});j.finalEffectDevices=await call('bitwig_list_devices',{track:{id:'d9ea485b-58bd-4ec5-918d-562c6f80493c'}});const arms=await call('bitwig_list_tracks');const armed=arms.tracks.filter(t=>t.arm);assert.ok(armed.every(t=>t.id==='2c7a1715-b524-4cae-ad1c-f372eb86bfd5'&&t.name==='Production Texture'));j.finalArmChanges=[];for(const t of armed)j.finalArmChanges.push(await call('bitwig_set_track_property',{track:{id:t.id},property:'arm',value:false}));
  j.tracks = await call('bitwig_list_tracks'); j.scenes = await call('bitwig_list_scenes'); assert.equal(j.tracks.count, 16); assert.equal(j.scenes.totalItems, 12); assert.ok(j.tracks.tracks.every(t => t.arm === false)); assert.ok(completed.createdTracks.every(t => !j.tracks.tracks.some(a => a.id === t.id)));
  j.projectFile = before.projectFile; j.beforeSha256 = sha(await readFile(j.projectFile)); assert.equal(j.beforeSha256, before.fileSha256);
  const backupDir = 'logs/native-sends-acceptance-save-20261011'; await mkdir(backupDir, { recursive: true }); j.backup = backupDir + '/Bitwig API MCP Production-before-final-save.bwproject'; await copyFile(j.projectFile, j.backup, constants.COPYFILE_EXCL); assert.equal(sha(await readFile(j.backup)), j.beforeSha256); await save();
  j.saveReceipt = await call('bitwig_invoke_action', { actionId: 'Save', confirm: true, preconditions }, true);
  j.modifiedFirst = await read('project.isModified'); j.modifiedSecond = await read('project.isModified'); assert.equal(j.modifiedFirst, false); assert.equal(j.modifiedSecond, false);
  j.afterSha256 = sha(await readFile(j.projectFile)); j.originalIntegrationSha256 = sha(await readFile('logs/native-batched-integration-20261010T135338688Z/Project/Bitwig API MCP Integration.bwproject')); assert.equal(j.originalIntegrationSha256, '92d83904ccd9aec8bfaabf53f78dea5f07a43a570ccc3d4707b7315cbf07c6d0');
  j.status = 'OWN_PRODUCTION_SAVED_AFTER_VERIFIED_TEMPORARY_STATE_CLEANUP'; j.savedFileReadbackVerified = true; j.finalNewFileReopenVerified = false;
  console.log(JSON.stringify({ status: j.status, beforeSha256: j.beforeSha256, afterSha256: j.afterSha256, tracks: 16, scenes: 12, finalNewFileReopenVerified: false }));
} catch (e) { j.status = 'POST_CLEANUP_SAVE_STOPPED_NO_RETRY'; j.failure = { message: e.message, code: e.code }; process.exitCode = 1; console.log(JSON.stringify({ status: j.status, failure: j.failure })); }
finally { j.session = await owned.close(); await connection.closeFetch(); await save(); }
