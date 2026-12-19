// Explicit controlled entry. Pending/held plans reject before importing Bridge.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {createInterface} from 'node:readline';
import {assertA1NativeReady,a1BuildId,a1ArchiveSha256} from './a1-native-readiness-20261019.mjs';
import {checkA1PreparedFiles,readA1BoundFile} from './a1-native-file-checks-20261019.mjs';
import {createA1NativeBoundary} from './a1-native-boundary-20261019.mjs';
import {createA1TrustedControl} from './a1-native-host-control-20261019.mjs';
import {verifyControlledG0Journal} from './a1-g0-journal-readback-20261019.mjs';
const root=resolve(import.meta.dirname,'..');assert.equal(process.argv.length,4);assert.equal(process.argv[2],'--start');
const bytes=await readFile(resolve(root,'docs/A1_NATIVE_G0_G7_PREPARED_PLAN_20261019.json'));assert.equal(createHash('sha256').update(bytes).digest('hex'),process.argv[3]);
const plan=JSON.parse(bytes),checkpoint=JSON.parse(await readFile(resolve(root,'docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json'),'utf8'));
assertA1NativeReady(plan,checkpoint);await checkA1PreparedFiles(plan);
const [{startServer},{Bridge},{DomainError},{bridgeGateRejection},{createNativeReceiptSink}]=await Promise.all([
 import('../builds/project-save-integration-workspace-20261019/src/server.mjs'),import('../builds/project-save-integration-workspace-20261019/src/bridge.mjs'),
 import('../builds/project-save-integration-workspace-20261019/src/core.mjs'),import('../builds/project-save-integration-workspace-20261019/src/bridge-dispatch-scope.mjs'),import('./native-receipt-sink.mjs')]);
const sink=await createNativeReceiptSink(resolve(root,plan.run.bridgeJournal),{buildId:a1BuildId,project:plan.target.expectedProjectName,mode:'G0_READ_ONLY_THEN_EXPLICIT_PRIVATE_G7',sourcePlanSha256:process.argv[3]});
const boundary=createA1NativeBoundary({bridge:new Bridge(),target:plan.target,markerName:plan.markerName,record:row=>sink.record(row),makeError:(c,m)=>new DomainError(c,m),makeGateError:bridgeGateRejection});
const runtime=await startServer({port:8875,bridge:boundary.bridge,assignedProjectSave:{candidate:{buildId:a1BuildId,archiveSha256:a1ArchiveSha256},record:row=>sink.record(row)}});
const control=createA1TrustedControl({plan,checkpoint,runtime,boundary,
 loadAdmission:async sha=>JSON.parse(await readA1BoundFile(plan.run.admissionFile,sha)),
 verifyEvidence:async a=>{assert.equal(a.g0Evidence.path,plan.run.g0Journal);const journal=await readA1BoundFile(a.g0Evidence.path,a.g0Evidence.sha256);const replay=await verifyControlledG0Journal(resolve(root,plan.run.directory),plan);assert.equal(replay.journalReadbackVerified,true);assert.equal(replay.samples,25);
  const samples=journal.toString('utf8').trimEnd().split('\n').map(x=>JSON.parse(x).record).filter(x=>x.type==='sample_accepted');
  const roots=samples.filter(x=>x.request.name==='bitwig_api_read'&&x.request.arguments.path==='project.getRootTrackGroup.channelId');assert.equal(roots.length,2);for(const r of roots)assert.equal(r.response.structuredContent.value,a.expectedScope.projectRootId);
  const actions=samples.find(x=>x.request.name==='bitwig_list_actions').response.structuredContent.data.filter(x=>x.id==='Save');assert.equal(actions.length,1);assert.deepEqual(a.expectedAction,actions[0]);
  for(const r of samples){assert.equal(r.healthBefore.state.extensionInstanceId,a.expectedScope.extensionInstanceId);assert.equal(r.healthBefore.bridgeLifecycle.generation,a.g0.connectionGeneration);assert.equal(r.healthBefore.bridgeLifecycle.scopeGeneration,a.g0.scopeGeneration);}
  await readA1BoundFile(plan.target.file,plan.target.sha256);return true;}});
console.log(JSON.stringify({status:'A1_OWN_HOST_G0_PENDING',pid:process.pid,candidateBuildId:a1BuildId,project:plan.target.expectedProjectName,mode:'G0_READ_ONLY'}));
const lines=createInterface({input:process.stdin});let queue=Promise.resolve();
lines.on('line',line=>{queue=queue.then(async()=>{try{assert.ok(Buffer.byteLength(line)<=8192);const result=await control(JSON.parse(line));console.log(JSON.stringify(result));}catch{boundary.hold();console.log(JSON.stringify({status:'A1_PRIVATE_CONTROL_HELD',noAutomaticRetry:true}));}});});
// No auto session DELETE, project close, restart or rollback. Explicit process
// termination is supervised separately; a held process is never self-recovered.
