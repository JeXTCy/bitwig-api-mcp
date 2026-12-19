import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { ownedSession } from '../release-candidates/note-preflight-evidence-20261010/scripts/owned-session.mjs';
import { longToolTransport } from '../release-candidates/note-preflight-evidence-20261010/scripts/long-tool-transport.mjs';
const json = async p => JSON.parse((await readFile(p, 'utf8')).replace(/^\uFEFF/, ''));
const previous = await json('docs/PRODUCTION_SENDS_NATIVE_RETURN_RESOLUTION_20261011.json');
assert.equal(previous.status, 'NEW_BUILD_RETURN_DEVICE_13_PARAMETERS_AND_TRACK_ID_SEND_BANKS_VERIFIED'); assert.equal(previous.session.unresolvedRequests, 0);
const j = { timestamp: new Date().toISOString(), status: 'BUNDLED_SEND_ACCEPTANCE_STARTED', expectedScope: previous.expectedScope, executionId: randomUUID(), actions: [], streams: {}, unknownExecution: false, fullGoalComplete: false };
const file = 'docs/PRODUCTION_SENDS_NATIVE_BUNDLED_CONTINUATION_20261011.json'; const save = () => writeFile(file, JSON.stringify(j, null, 2) + '\n');
await writeFile(file, JSON.stringify(j, null, 2) + '\n', { flag: 'wx' });
const connection = longToolTransport('http://127.0.0.1:8875/mcp'), client = new Client({ name: 'production-sends-bundled-native', version: '1' }), owned = ownedSession(client, connection.transport);
const call = async (name, args = {}, dry = false) => { assert.equal(j.unknownExecution, false); const a = { name, args }; j.actions.push(a); await save(); const r = (await owned.client.callTool({ name, arguments: args }, undefined, { timeout: 900000 })).structuredContent; a.result = r; j.unknownExecution ||= r.executionUnknown === true || r.executed === null; await save(); assert.equal(r.success, true, r.error?.code); if (!dry) assert.equal(r.verified, true); return r; };
const read = async path => (await call('bitwig_api_read', { path })).value;
const guard = async () => { const h = await fetch('http://127.0.0.1:8875/health').then(r => r.json()); assert.equal(h.bitwigConnected, true); assert.equal(h.state.buildId, j.expectedScope.buildId); assert.equal(h.state.extensionInstanceId, j.expectedScope.extensionInstanceId); assert.equal(await read('project.getRootTrackGroup.channelId'), j.expectedScope.projectRootId); assert.equal(await read('application.projectName'), j.expectedScope.project); for (const key of ['isArrangerRecordEnabled', 'isArrangerAutomationWriteEnabled', 'isClipLauncherAutomationWriteEnabled']) assert.equal(await read('transport.' + key), false); };
const subscriptions = [];
async function subscribe(key, path) {
  const abort = new AbortController(), response = await fetch('http://127.0.0.1:8875' + path, { signal: abort.signal }); assert.equal(response.status, 200);
  const reader = response.body.getReader(), state = j.streams[key] = { counts: {}, samples: [], unexpectedClose: false }; let buffer = ''; const decoder = new TextDecoder();
  const done = (async () => { try { for (;;) { const chunk = await reader.read(); if (chunk.done) { state.unexpectedClose = !abort.signal.aborted; break; } buffer += decoder.decode(chunk.value, { stream: true }); assert.ok(buffer.length < 2097152); let end; while ((end = buffer.indexOf('\n\n')) >= 0) { const frame = buffer.slice(0, end); buffer = buffer.slice(end + 2); const event = frame.match(/^event: (.+)$/m)?.[1], raw = frame.match(/^data: (.+)$/m)?.[1]; if (event && raw) { state.counts[event] = (state.counts[event] ?? 0) + 1; const data = JSON.parse(raw); if (state.samples.length < 2048 && (key === 'semantic' || /gap|transport|clip|inventory/.test(event) || /transport\.|isPlaying/.test(raw))) state.samples.push({ event, data, at: Date.now() }); } } } } catch (e) { if (!abort.signal.aborted) { state.unexpectedClose = true; state.failure = e.message; } } })();
  subscriptions.push(async () => { abort.abort(); await reader.cancel().catch(() => {}); await done; state.closedByHarness = true; });
}
try {
  await client.connect(connection.transport); await guard(); assert.equal(await read('transport.isPlaying'), false); assert.equal(await read('application.hasActiveEngine'), true);
  const built=await json('docs/PRODUCTION_SENDS_NATIVE_BUNDLED_DISARMED_20261011.json');assert.equal(built.production.success,true);assert.equal(built.production.verified,true);assert.equal(built.production.completedSteps,9);assert.equal(built.unknownExecution,false);assert.equal(built.session.unresolvedRequests,0);assert.deepEqual(built.expectedScope,j.expectedScope);assert.equal(built.createdTracks.length,2);
  j.productionEvidence='docs/PRODUCTION_SENDS_NATIVE_BUNDLED_DISARMED_20261011.json';j.productionNotResubmitted=true;j.production=built.production;j.beforeTracks=built.beforeTracks;j.beforeScenes=built.beforeScenes;j.createdTracks=built.createdTracks;j.originalExecutionId=built.executionId;
  const current=await call('bitwig_list_tracks');assert.equal(current.count,18);for(const t of j.createdTracks)assert.ok(current.tracks.some(a=>a.id===t.id&&a.name===t.name));const armed=current.tracks.filter(t=>t.arm);assert.ok(armed.every(t=>t.id===j.createdTracks[0].id));
  j.safeEffectSelection=await call('bitwig_select_track',{track:{id:j.createdTracks[1].id},expectedName:j.createdTracks[1].name,mode:'editor',confirm:true});j.armGuardChanges=[];for(const t of armed){await guard();j.armGuardChanges.push(await call('bitwig_set_track_property',{track:{id:t.id},property:'arm',value:false}));}
  await subscribe('raw','/events');await subscribe('semantic','/events/semantic');
  j.sendReadback=await call('bitwig_get_send_bank',{request:{track:{id:j.createdTracks[0].id}}});const send=j.sendReadback.data.items.find(s=>s.index===2&&s.name===j.createdTracks[1].name);assert.ok(send);assert.equal(send.normalized,.25);
  // Exercise playback/events once on the existing musical section, with all
  // tracks disarmed; the two temporary send tracks remain muted and empty.
  await guard(); const playbackTracks = await call('bitwig_list_tracks'); assert.ok(playbackTracks.tracks.every(t => t.arm === false));
  j.launch = await call('bitwig_launch_scene', { sceneIndex: 9, expectedName: 'Production Build', expectedCount: 13, options: { quantization: 'none', launchMode: 'from_start' }, waitMs: 10000, confirm: true });
  assert.equal(await read('transport.isPlaying'), true); j.playingMatrix = await call('bitwig_get_scene_playback');
  j.meters = []; for (const name of ['Production Kick', 'Production Bass', 'Production Reverb Return']) { const t = playbackTracks.tracks.find(t => t.name === name); j.meters.push({ name, result: await call('bitwig_get_track_meters', { track: { id: t.id } }) }); }
  j.stop = await call('bitwig_transport', { action: 'stop' }); assert.equal(await read('transport.isPlaying'), false); j.stoppedMatrix = await call('bitwig_get_scene_playback');
  // Delete only the two IDs created by this execution, after independent
  // proof that their device chains and complete Launcher inventories are empty.
  for (const t of j.createdTracks) { await guard(); const devices = await call('bitwig_list_devices', { track: { id: t.id } }); assert.equal(devices.devices.length, 0); const clips = await call('bitwig_list_clips', { track: { id: t.id } }); assert.equal(clips.complete, true); assert.ok(clips.items.every(c => c.hasContent === false)); await call('bitwig_delete_track', { trackId: t.id, expectedName: t.name, confirm: true }); }
  await guard(); const scenes = await call('bitwig_list_scenes'); const scene = scenes.items.find(s => s.name === 'Acceptance Sends 20261011'); assert.ok(scene); assert.equal(scene.clipCount, 0); await call('bitwig_control_scene', { action: 'delete', sceneIndex: scene.sceneIndex, expectedName: scene.name, expectedCount: 13, confirm: true });
  j.afterCleanupTracks = await call('bitwig_list_tracks'); j.afterCleanupScenes = await call('bitwig_list_scenes'); assert.equal(j.afterCleanupTracks.count, 16); assert.equal(j.afterCleanupScenes.totalItems, 12);
  for (const before of j.beforeTracks.tracks) { const after = j.afterCleanupTracks.tracks.find(t => t.id === before.id); assert.ok(after); for (const key of ['name', 'type', 'mute', 'solo', 'pan']) assert.equal(after[key], before[key]); if (before.name !== 'Production Lead') assert.equal(after.volume, before.volume); }
  for (const before of j.beforeScenes.items) { const after = j.afterCleanupScenes.items.find(s => s.sceneIndex === before.sceneIndex); assert.ok(after); assert.equal(after.name, before.name); assert.equal(after.clipCount, before.clipCount); }
  await guard(); assert.equal(await read('transport.isPlaying'), false); j.temporaryTracksAndSceneRemovedVerified = true; j.nativeProductionSendsVerified = true; j.acousticAudioVerified = false;
  j.eventCounts = j.streams.semantic.counts; j.transportEventsVerified = (j.eventCounts['transport.play_state_changed'] ?? 0) >= 2; j.clipEventsObserved = (j.eventCounts['clip.started'] ?? 0) > 0 && (j.eventCounts['clip.stopped'] ?? 0) > 0;
  j.status = 'NATIVE_PRODUCTION_SENDS_PLAYBACK_AND_TEMPORARY_STATE_CLEANUP_VERIFIED'; console.log(JSON.stringify({ status: j.status, completedSteps: j.production.completedSteps, eventCounts: j.eventCounts, transportEventsVerified: j.transportEventsVerified, clipEventsObserved: j.clipEventsObserved, fullGoalComplete: false }));
} catch (e) {
  j.status = 'BUNDLED_SEND_ACCEPTANCE_STOPPED_NO_RETRY'; j.failure = { message: e.message, code: e.code }; process.exitCode = 1;
  // A fresh independent stopped-state read and a single safety stop are
  // permitted after known playback execution; never after unknown dispatch.
  if (!j.unknownExecution) { try { await guard(); if (await read('transport.isPlaying') === true) j.safetyStop = await call('bitwig_transport', { action: 'stop' }); } catch (safetyError) { j.safetyFailure = safetyError.message; } }
  console.log(JSON.stringify({ status: j.status, unknownExecution: j.unknownExecution, failure: j.failure, lastTool: j.actions.at(-1)?.name }));
} finally { for (const close of subscriptions) await close(); j.session = await owned.close(); await connection.closeFetch(); await save(); }
