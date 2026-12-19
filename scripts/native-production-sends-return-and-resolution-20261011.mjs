import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { ownedSession } from '../release-candidates/note-preflight-evidence-20261010/scripts/owned-session.mjs';
import { longToolTransport } from '../release-candidates/note-preflight-evidence-20261010/scripts/long-tool-transport.mjs';
const json = async p => JSON.parse((await readFile(p, 'utf8')).replace(/^\uFEFF/, ''));
const release = await json('docs/CURRENT_RELEASE.json'), before = await json('docs/PRODUCTION_FINAL_SNAPSHOT_SAVE_QUIT_20261011.json');
assert.equal(release.buildId, 'f9ba6e5a8ad5421e3f22550a8f0cb8667cbfe736686dea7f8b744283514af3c2');
assert.equal(createHash('sha256').update(await readFile(before.projectFile)).digest('hex'), before.fileSha256);
const j = { timestamp: new Date().toISOString(), status: 'NEW_BUILD_RETURN_RESOLUTION_STARTED', actions: [], unknownExecution: false, originalNavigationUnknownPreserved: 'docs/PRODUCTION_FINAL_PERSISTENCE_20261011.json', fullGoalComplete: false };
const file = 'docs/PRODUCTION_SENDS_NATIVE_RETURN_RESOLUTION_20261011.json'; const save = () => writeFile(file, JSON.stringify(j, null, 2) + '\n');
await writeFile(file, JSON.stringify(j, null, 2) + '\n', { flag: 'wx' });
const connection = longToolTransport(release.endpoint), client = new Client({ name: 'new-build-return-resolution', version: '1' }), owned = ownedSession(client, connection.transport);
const call = async (name, args = {}) => { assert.equal(j.unknownExecution, false); const a = { name, args }; j.actions.push(a); await save(); const r = (await owned.client.callTool({ name, arguments: args }, undefined, { timeout: 900000 })).structuredContent; a.result = r; j.unknownExecution ||= r.executionUnknown === true || r.executed === null; await save(); assert.equal(r.success, true, r.error?.code); assert.equal(r.verified, true); return r; };
const read = async path => (await call('bitwig_api_read', { path })).value;
try {
  await client.connect(connection.transport); const health = await fetch('http://127.0.0.1:8875/health').then(r => r.json()); assert.equal(health.bitwigConnected, true); assert.equal(health.state.buildId, release.buildId); assert.notEqual(health.state.extensionInstanceId, before.expectedScope.extensionInstanceId);
  j.expectedScope = { ...before.expectedScope, buildId: release.buildId, extensionInstanceId: health.state.extensionInstanceId };
  assert.equal(await read('application.projectName'), j.expectedScope.project); assert.equal(await read('project.getRootTrackGroup.channelId'), j.expectedScope.projectRootId);
  for (const key of ['isPlaying', 'isArrangerRecordEnabled', 'isArrangerAutomationWriteEnabled', 'isClipLauncherAutomationWriteEnabled']) assert.equal(await read('transport.' + key), false);
  j.engineActive = await read('application.hasActiveEngine');
  const expected = before.deviceInventories.find(t => t.trackId === 'd9ea485b-58bd-4ec5-918d-562c6f80493c');
  j.returnDevices = await call('bitwig_list_devices', { track: { id: expected.trackId } }); assert.equal(j.returnDevices.devices.length, expected.chain.devices.length); j.returnParametersVerified = 0;
  for (const e of expected.devices) { const d = j.returnDevices.devices.find(d => d.id === e.device.id && d.name === e.device.name); assert.ok(d); const r = await call('bitwig_list_device_parameters', { track: { id: expected.trackId }, device: { id: d.id } }); assert.equal(r.parameters.length, e.parameters.length); for (const p of e.parameters) { const a = r.parameters.find(a => a.id === p.id && a.name === p.name); assert.ok(a); assert.ok(Math.abs(a.normalized - p.normalized) < 1e-6); j.returnParametersVerified++; } }
  j.trackIdSendBanks = [];
  for (const send of before.sends) { const bank = await call('bitwig_get_send_bank', { request: { track: { id: send.trackId } } }); assert.equal(bank.data.channelId, send.trackId); for (const expected of send.bank.data.items) { const a = bank.data.items.find(a => a.index === expected.index && a.name === expected.name); assert.ok(a); assert.ok(Math.abs(a.normalized - expected.normalized) < 1e-6); assert.equal(a.enabled, expected.enabled); } j.trackIdSendBanks.push(bank); await save(); }
  j.modifiedAfter = await read('project.isModified'); assert.equal(j.modifiedAfter, false); assert.equal(await read('project.getRootTrackGroup.channelId'), j.expectedScope.projectRootId);
  j.status = 'NEW_BUILD_RETURN_DEVICE_13_PARAMETERS_AND_TRACK_ID_SEND_BANKS_VERIFIED'; console.log(JSON.stringify({ status: j.status, returnParametersVerified: j.returnParametersVerified, sendBanks: j.trackIdSendBanks.length, engineActive: j.engineActive }));
} catch (e) { j.status = 'NEW_BUILD_RETURN_RESOLUTION_STOPPED_NO_RETRY'; j.failure = { message: e.message, code: e.code }; process.exitCode = 1; console.log(JSON.stringify({ status: j.status, unknownExecution: j.unknownExecution, failure: j.failure, engineActive: j.engineActive })); }
finally { j.session = await owned.close(); await connection.closeFetch(); await save(); }
