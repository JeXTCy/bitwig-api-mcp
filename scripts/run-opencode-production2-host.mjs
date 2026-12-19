// One-shot host for the explicitly authorized new TEST lifecycle, not Reopen V1.
import assert from 'node:assert/strict';
import { readFile, writeFile, lstat, realpath, access } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { createInterface } from 'node:readline';
import { validateProductionGroupEntry, createProductionGroupBoundary } from './opencode-production2-boundary.mjs';
import { auditBoundHostHarness } from './check-controlled-host-harness-20261019.mjs';
import { checkControlledHostEntry } from './check-controlled-host-entry-20261019.mjs';
import { verifyControlledG0Journal } from './controlled-g0-journal-readback-20261019.mjs';
const root = resolve(import.meta.dirname, '..'), hash = b => createHash('sha256').update(b).digest('hex');
const json = async path => JSON.parse(await readFile(resolve(root, path), 'utf8'));
assert.equal(process.argv.length, 4); assert.equal(process.argv[2], '--start');
const planBytes = await readFile(resolve(root, 'docs/OPENCODE_PRODUCTION2_E2E_PLAN_20261020.json'));
assert.equal(hash(planBytes), process.argv[3]); const plan = JSON.parse(planBytes);
const preflight = await json('docs/OPENCODE_PRODUCTION2_START_PREFLIGHT_20261020.json');
const target = validateProductionGroupEntry(plan, preflight);
async function regular(path, sha) {
  const full = resolve(root, path), stat = await lstat(full);
  assert.ok(stat.isFile() && !stat.isSymbolicLink() && stat.size <= 64 * 1024 * 1024);
  assert.equal((await realpath(full)).toLowerCase(), full.toLowerCase());
  assert.equal(hash(await readFile(full)), sha);
}
assert.ok(resolve(target.file).toLowerCase().startsWith(resolve(root, 'logs') .toLowerCase() + sep));
await regular('docs/OPENCODE_PRODUCTION_G0_ACCEPTANCE_20261020.json',plan.readOnlyHostHandoff.acceptanceSha256);
await regular('docs/OPENCODE_PRODUCTION_BRIDGE_20261020.ndjson',plan.readOnlyHostHandoff.journalSha256);
await regular(target.file, target.sha256);
await regular(plan.personalPreservation.file, plan.personalPreservation.sha256);
await regular('docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json', plan.priorHeldScope.checkpointSha256);
await regular('docs/CC53B7_REOPEN_READONLY_BRIDGE_20261019.ndjson', plan.priorHeldScope.journalSha256);
await regular('C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension', plan.candidateArchiveSha256);
for (const file of plan.sources) await regular(file.path, file.sha256);
for (const file of [plan.run.bridgeJournal, 'docs/OPENCODE_PRODUCTION2_HOST_START_20261020.json']) {
  await access(resolve(root, file)).then(() => { throw Error('PRIOR_NEW_TEST_ATTEMPT_EXISTS_NO_REPLAY'); }, e => { if (e.code !== 'ENOENT') throw e; });
}
await auditBoundHostHarness(root, plan);
await checkControlledHostEntry();
// Recheck age after offline source verification, before importing/connecting a provider.
validateProductionGroupEntry(plan, preflight);
const [{ startServer }, { Bridge }, { DomainError }, { bridgeGateRejection }, { createNativeReceiptSink }] = await Promise.all([
  import('../release-candidates/note-preflight-evidence-20261010/src/server.mjs'),
  import('../release-candidates/note-preflight-evidence-20261010/src/bridge.mjs'),
  import('../release-candidates/note-preflight-evidence-20261010/src/core.mjs'),
  import('../release-candidates/note-preflight-evidence-20261010/src/bridge-dispatch-scope.mjs'),
  import('./native-receipt-sink.mjs')
]);
const sink = await createNativeReceiptSink(resolve(root, plan.run.bridgeJournal), {
  buildId: plan.candidateBuildId, expectedOwnProject: target.expectedProjectName, planSha256: hash(planBytes),
  priorHeldScopePreserved: true, nativeG0Passed: false
});
const boundary = createProductionGroupBoundary({ bridge: new Bridge(), target, record: row => sink.record(row),
  makeError: (code, message) => new DomainError(code, message), makeGateError: bridgeGateRejection });
await writeFile(resolve(root, 'docs/OPENCODE_PRODUCTION2_HOST_START_20261020.json'), JSON.stringify({
  timestamp: new Date().toISOString(), pid: process.pid, planSha256: hash(planBytes), mode: 'G0_READ_ONLY',
  priorUnknownResolved: false, noAutomaticRestart: true
}, null, 2) + '\n', { flag: 'wx' });
const runtime = await startServer({ port: 8875, bridge: boundary.bridge });
console.log(JSON.stringify({ status: 'OPENCODE_OWN_TEST_HOST_G0_PENDING', pid: process.pid, mode: 'G0_READ_ONLY' }));
const lines = createInterface({ input: process.stdin }); let queue = Promise.resolve();
lines.on('line', line => {
  queue = queue.then(async () => {
    try {
      assert.ok(Buffer.byteLength(line) < 1024);
      const command = JSON.parse(line); assert.equal(command.command, 'enable-music');
      const bytes = await readFile(resolve(root, 'docs/OPENCODE_PRODUCTION2_G0_ACCEPTANCE_20261020.json'));
      assert.equal(hash(bytes), command.acceptanceSha256); const a = JSON.parse(bytes);
      assert.equal(a.nativeG0Passed, true); assert.equal(a.hostPid, process.pid); assert.equal(a.planSha256, hash(planBytes));
      assert.equal(a.priorHeldScopePreserved, true);
      const replay = await verifyControlledG0Journal(resolve(root, plan.run.directory), plan);
      assert.equal(replay.journalReadbackVerified, true); assert.equal(replay.lastRecordSha256, a.g0LastRecordSha256);
      assert.equal(boundary.bridge.state.extensionInstanceId, a.expectedScope.extensionInstanceId);
      assert.equal(boundary.bridge.connectionGeneration, a.connectionGeneration);
      assert.equal(boundary.bridge.scopeGeneration, a.scopeGeneration);
      await regular(target.file, target.sha256);
      boundary.admit(a.expectedScope);
      await sink.record({ type: 'fresh_g0_music_admission', acceptanceSha256: hash(bytes), scope: a.expectedScope });
      console.log(JSON.stringify({ status: 'OPENCODE_OWN_TEST_MUSIC_GROUP_ADMITTED', ...boundary.status() }));
    } catch {
      boundary.hold(); console.log(JSON.stringify({ status: 'OPENCODE_PRIVATE_CONTROL_HELD', automaticRetry: false }));
    }
  });
});
// Keep a held process for diagnosis. No signal-driven retry/cleanup/rollback.

// Private admission through an exclusive local file; no public MCP control tool.
let controlConsumed=false;
setInterval(async()=>{
 if(controlConsumed)return;
 try{
  const data=await readFile(resolve(root,'docs/OPENCODE_PRODUCTION2_ADMIT_20261020.json'),'utf8');
  controlConsumed=true;
  if(Buffer.byteLength(data)>1024){boundary.hold();return;}
  lines.emit('line',data);
 }catch(error){if(error.code!=='ENOENT'){controlConsumed=true;boundary.hold();}}
},500).unref();
