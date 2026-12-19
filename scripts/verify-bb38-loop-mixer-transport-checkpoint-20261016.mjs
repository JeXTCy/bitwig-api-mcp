import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const path='docs/BB38_LOOP_MIXER_TRANSPORT_CURRENT_CHECKPOINT_20261016.json';
const c=await json(path);
for(const f of [...c.documents,...c.receipts,{path:c.handover,sha256:c.handoverSha256},{path:c.matrix,sha256:c.matrixSha256}]){
  assert.equal(sha(await readFile(f.path)),f.sha256,f.path);
  if(f.backup)assert.equal(sha(await readFile(f.backup)),f.previousSha256,f.backup);
}
for(const f of [c.savedFile,c.previousSavedFile,c.originalSavedBackup])assert.equal(sha(await readFile(f.postCopy??f.path)),f.sha256);
assert.equal(sha(await readFile(c.savedFile.path)),c.savedFile.sha256);
assert.equal(c.fullGoalComplete,false);assert.equal(c.secondBrainSynced,false);
assert.equal(c.timeSignatureAndPositionSavedReopenVerified,true);
const m=await json(c.matrix);
assert.equal(m.entries.length,191);
assert.equal(m.entries.reduce((n,e)=>n+e.variants.length,0),1224);
assert.equal(m.entries.filter(e=>e.status==='PASS_PARTIAL').length,19);
assert.ok(m.entries.every(e=>e.fullyAccepted===false));
const health=await fetch('http://127.0.0.1:8875/health',{signal:AbortSignal.timeout(5000)}).then(r=>r.json());
assert.equal(health.bitwigConnected,true);assert.equal(health.state.buildId,c.buildId);
assert.equal(health.state.extensionInstanceId,c.extensionInstanceId);
assert.equal(health.state.projectName,c.expectedScope.project);
assert.equal(health.pendingCommands,0);assert.equal(health.nativeSafety.quarantined,false);
const result={timestamp:new Date().toISOString(),status:'EXTENDED_CHECKPOINT_DOCUMENTS_RECEIPTS_BACKUPS_AND_MATRIX_INDEPENDENT_READBACK_PASS',checkpoint:path,checkpointSha256:sha(await readFile(path)),documents:c.documents.length,receipts:c.receipts.length,tools:m.entries.length,variants:1224,partial:19,actions:c.toolActions,writes:c.confirmedSemanticWriteRequests,savedSha256:c.savedFile.sha256,passiveHealth:{connected:true,project:health.state.projectName,extensionInstanceId:health.state.extensionInstanceId,pendingCommands:0,quarantined:false},nextGroupOfflineValidation:{command:'node --test test/clip-play-range.test.mjs test/clip-play-range-http.test.mjs',workingDirectory:'release-candidates/note-preflight-evidence-20261010',terminalExitCode:0,tests:16,passed:16,failed:0,evidence:'Observed terminal output in this session, including real-Java-receipt HTTP fixtures; not native Bitwig execution.',fullBuildPerformed:false,liveClipPlayRangeVerified:false},productCodeChanged:false,fullGoalComplete:false,secondBrainSynced:false};
await writeFile('docs/BB38_LOOP_MIXER_TRANSPORT_FINAL_READBACK_20261016.json',JSON.stringify(result,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:result.status,documents:result.documents,receipts:result.receipts,actions:result.actions,writes:result.writes,offlineTests:16,bitwigConnected:true,hostQuarantined:false}));
