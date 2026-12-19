import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { ownedSession } from '../release-candidates/note-preflight-evidence-20261010/scripts/owned-session.mjs';
import { longToolTransport } from '../release-candidates/note-preflight-evidence-20261010/scripts/long-tool-transport.mjs';
const json = async p => JSON.parse((await readFile(p, 'utf8')).replace(/^\uFEFF/, ''));
const baseline = await json('docs/PRODUCTION_SENDS_NATIVE_FINAL_SAVE_READBACK_20261011.json');
const scoped = await json('docs/PRODUCTION_FINAL_CLIP_SEND_PERSISTENCE_20261011.json');
assert.equal(scoped.clipSendAutomationPresencePersistenceVerified, true);
assert.equal(scoped.modifiedAfterReadback, false); assert.equal(scoped.session.unresolvedRequests, 0);
const j = { timestamp: new Date().toISOString(), status: 'TAB_PREFLIGHT_STARTED', actions: [], tabs: [], unknownExecution: false, quitSubmitted: false, foreignProjectContentMutationSubmitted: false, fullGoalComplete: false };
const file = 'docs/PLAYBACK_READBACK_NATIVE_TAB_PREFLIGHT_20261011.json';
const save = () => writeFile(file, JSON.stringify(j, null, 2) + '\n');
await writeFile(file, JSON.stringify(j, null, 2) + '\n', { flag: 'wx' });
const connection = longToolTransport('http://127.0.0.1:8875/mcp');
const client = new Client({ name: 'production-release-tab-preflight', version: '1' });
const owned = ownedSession(client, connection.transport);
const call = async (name, args = {}, allowExecuted = false) => {
  assert.equal(j.unknownExecution, false);
  const a = { name, args }; j.actions.push(a); await save();
  const r = (await owned.client.callTool({ name, arguments: args }, undefined, { timeout: 900000 })).structuredContent;
  a.result = r; j.unknownExecution ||= r.executionUnknown === true || r.executed === null; await save();
  assert.equal(j.unknownExecution, false); if (allowExecuted) assert.equal(r.executed, true); else { assert.equal(r.success, true); assert.equal(r.verified, true); }
  return r;
};
const read = async path => (await call('bitwig_api_read', { path })).value;
const current = async () => ({ name: await read('application.projectName'), root: await read('project.getRootTrackGroup.channelId'), modified: await read('project.isModified'), playing: await read('transport.isPlaying') });
const navigate = async (method, tab) => {
  const inspected = await call('bitwig_api_inspect', { path: 'application' });
  assert.ok(inspected.data.methods.some(m => m.name === method && m.callable));
  await call('bitwig_api_invoke', { path: 'application', method, args: [], context: inspected.data.context, confirm: true, preconditions: [{ path: 'application.projectName', value: tab.name }, { path: 'project.getRootTrackGroup.channelId', value: tab.root }] }, true);
};
try {
  await client.connect(connection.transport);
  const health = await fetch('http://127.0.0.1:8875/health').then(r => r.json());
  assert.equal(health.state.extensionInstanceId, baseline.expectedScope.extensionInstanceId); assert.equal(health.state.buildId, baseline.expectedScope.buildId);
  const own = await current(); assert.equal(own.root, baseline.expectedScope.projectRootId); assert.equal(own.name, baseline.expectedScope.project); assert.equal(own.modified, false); assert.equal(own.playing, false);
  j.tabs.push(own); let tab = own;
  for (let i = 0; i < 16; i++) {
    await navigate('nextProject', tab); tab = await current();
    if (tab.root === own.root) { j.completeCycleVerified = true; break; }
    assert.ok(!j.tabs.some(t => t.root === tab.root), 'Navigation repeated another root before own tab');
    j.tabs.push(tab); await save();
    if (tab.modified !== false || tab.playing !== false) {
      j.unsafeOtherTab = { ...tab }; await navigate('previousProject', tab);
      const restored = await current(); assert.equal(restored.root, j.tabs.at(-2).root);
      // Return only by fresh, known navigation; no project content writes.
      for (let back = j.tabs.length - 3; back >= 0; back--) { await navigate('previousProject', await current()); assert.equal((await current()).root, j.tabs[back].root); }
      j.ownTabRestoredVerified = (await current()).root === own.root;
      j.status = 'FOREIGN_UNSAVED_OR_PLAYING_TAB_PRESENT_QUIT_NOT_SUBMITTED'; break;
    }
  }
  if (j.completeCycleVerified) {
    const final = await current(); assert.equal(final.root, own.root); assert.equal(final.modified, false); assert.equal(final.playing, false);
    j.allObservedTabsCleanAndStopped = j.tabs.every(t => t.modified === false && t.playing === false);
    j.ownTabRestoredVerified = true; j.status = 'ALL_OPEN_TABS_CLEAN_STOPPED_CYCLE_VERIFIED_QUIT_NOT_SUBMITTED';
  }
  assert.ok(j.ownTabRestoredVerified, 'Own tab restoration not established');
  console.log(JSON.stringify({ status: j.status, tabs: j.tabs, completeCycleVerified: j.completeCycleVerified, quitSubmitted: false }));
} catch (e) { j.status = 'TAB_PREFLIGHT_STOPPED_NO_RETRY'; j.failure = { message: e.message, code: e.code }; process.exitCode = 1; console.log(JSON.stringify({ status: j.status, failure: j.failure })); }
finally { j.session = await owned.close(); await connection.closeFetch(); await save(); }
