import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { ownedSession } from '../release-candidates/note-preflight-evidence-20261010/scripts/owned-session.mjs';
import { longToolTransport } from '../release-candidates/note-preflight-evidence-20261010/scripts/long-tool-transport.mjs';
const json = async p => JSON.parse((await readFile(p, 'utf8')).replace(/^\uFEFF/, ''));
const checked = await json('docs/PLAYBACK_READBACK_NATIVE_TAB_PREFLIGHT_20261011.json');
const baseline = await json('docs/PRODUCTION_SENDS_NATIVE_FINAL_SAVE_READBACK_20261011.json');
assert.equal(checked.completeCycleVerified, true); assert.equal(checked.allObservedTabsCleanAndStopped, true); assert.equal(checked.ownTabRestoredVerified, true); assert.equal(checked.session.unresolvedRequests, 0);
assert.equal(checked.tabs.length, 1); assert.equal(checked.tabs[0].root, baseline.expectedScope.projectRootId);
const j = { timestamp: new Date().toISOString(), status: 'OWN_SAVED_ONLY_TAB_QUIT_PREFLIGHT', actions: [], quitSubmitted: false, fullGoalComplete: false };
const file = 'docs/PLAYBACK_READBACK_NATIVE_QUIT_20261011.json'; const save = () => writeFile(file, JSON.stringify(j, null, 2) + '\n');
await writeFile(file, JSON.stringify(j, null, 2) + '\n', { flag: 'wx' });
const connection = longToolTransport('http://127.0.0.1:8875/mcp'); const client = new Client({ name: 'production-release-quit', version: '1' }); const owned = ownedSession(client, connection.transport);
try {
  await client.connect(connection.transport);
  const health = await fetch('http://127.0.0.1:8875/health').then(r => r.json()); assert.equal(health.state.extensionInstanceId, baseline.expectedScope.extensionInstanceId); assert.equal(health.state.buildId, baseline.expectedScope.buildId);
  const preconditions = [{ path: 'application.projectName', value: baseline.expectedScope.project }, { path: 'project.getRootTrackGroup.channelId', value: baseline.expectedScope.projectRootId }, ...['project.isModified', 'transport.isPlaying', 'transport.isArrangerRecordEnabled', 'transport.isArrangerAutomationWriteEnabled', 'transport.isClipLauncherAutomationWriteEnabled', 'popupBrowser.exists'].map(path => ({ path, value: false }))];
  for (const p of preconditions) { const r = (await owned.client.callTool({ name: 'bitwig_api_read', arguments: { path: p.path } })).structuredContent; j.actions.push({ path: p.path, result: r }); await save(); assert.equal(r.success, true); assert.equal(r.verified, true); assert.equal(r.value, p.value); }
  j.quitSubmitted = true; j.status = 'QUIT_SUBMISSION_STARTED'; await save();
  j.receipt = (await owned.client.callTool({ name: 'bitwig_invoke_action', arguments: { actionId: 'Quit', confirm: true, preconditions } }, undefined, { timeout: 120000 })).structuredContent;
  j.status = 'QUIT_RECEIPT_RETAINED_OS_CLOSURE_NOT_YET_VERIFIED'; console.log(JSON.stringify({ status: j.status, executed: j.receipt.executed, executionUnknown: j.receipt.executionUnknown }));
} catch (e) { j.status = 'QUIT_RESULT_NOT_CONFIRMED_NO_RETRY'; j.failure = { message: e.message, code: e.code }; process.exitCode = 1; console.log(JSON.stringify({ status: j.status, failure: j.failure })); }
finally { j.session = await owned.close(); await connection.closeFetch(); await save(); }
