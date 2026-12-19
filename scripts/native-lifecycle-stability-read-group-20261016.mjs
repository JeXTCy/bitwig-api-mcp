import {readFile,writeFile,rename} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {Client} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import {ownedSession,ownedTransport} from '../release-candidates/note-preflight-evidence-20261010/scripts/owned-session.mjs';
import {classifyNativeReceipt} from './ranged-native-receipt-guard-20261016.mjs';
const j=async p=>JSON.parse(await readFile(p,'utf8')),sha=b=>createHash('sha256').update(b).digest('hex'),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const p=await j('docs/CONNECTION_STABILITY_AUTHORIZED_PRESWITCH_20261016.json'),settled=await j('docs/LIFECYCLE_STABILITY_PROJECT_SETTLEMENT_20261016.json'),instance=settled.samples.at(-1).instance,proof=await j('docs/CONNECTION_STABILITY_ARTIFACTS_VERIFIED_FINAL_20261016.json');
const expected={'application.projectName':p.project,'project.getRootTrackGroup.channelId':p.expectedRootId,'project.isModified':false,'tracks.2.channelId':'4435a693-a1b4-4811-b5c8-62a69b7cadbf','tracks.3.channelId':'6a911f30-5229-4dff-9793-3a26addc3a97','tracks.2.mute':true,'tracks.3.mute':true,'tracks.2.arm':false,'tracks.3.arm':false,'transport.isPlaying':false,'transport.isArrangerRecordEnabled':false,'transport.isArrangerAutomationWriteEnabled':false,'transport.isClipLauncherAutomationWriteEnabled':false,'application.hasActiveEngine':false};
const paths=[...Object.keys(expected),'tracks.itemCount','tracks.scrollPosition','transport.getPosition','transport.playPosition','transport.tempo'];
const allowed=new Set(paths),reportPath='docs/NATIVE_LIFECYCLE_STABILITY_READ_GROUP_METADATA_CORRECTED_20261016.json';
const r={timestamp:new Date().toISOString(),status:'NATIVE_READ_ONLY_LIFECYCLE_STABILITY_STARTED',buildId:p.buildId,extensionInstanceId:instance,expectedScope:{project:p.project,projectRootId:p.expectedRootId,buildId:p.buildId,extensionInstanceId:instance},file:p.file,sourceBackup:p.sourceBackup,actions:[],health:[],reconnects:[],cycles:[],unknown:false,semanticWriteRequests:0,navigationRequests:0,bitwigRestarts:0,hostRestarts:0,oldUnknownReplayed:false,oldPassesTransferred:false,fullGoalComplete:false,secondBrainSynced:false};
const save=()=>writeFile(reportPath,JSON.stringify(r,null,2)+'\n');await writeFile(reportPath,JSON.stringify(r,null,2)+'\n',{flag:'wx'});
const client=new Client({name:'native-read-only-lifecycle-stability',version:'1'}),transport=ownedTransport(new URL('http://127.0.0.1:8875/mcp')),owned=ownedSession(client,transport);
async function health({allowPlannedDisconnect=false}={}){
 const h=await fetch('http://127.0.0.1:8875/health',{signal:AbortSignal.timeout(3000)}).then(x=>x.json());
 r.health.push({at:new Date().toISOString(),connected:h.bitwigConnected,build:h.state?.buildId??null,instance:h.state?.extensionInstanceId??null,project:h.state?.projectName??null,observedAt:h.state?.observedAt??null,pending:h.pendingCommands,quarantined:h.nativeSafety.quarantined,generation:h.bridgeLifecycle.generation,scopeGeneration:h.bridgeLifecycle.scopeGeneration});
 if(h.pendingCommands!==0||h.nativeSafety.quarantined)throw Error('PENDING_OR_QUARANTINE_CHANGED');
 if(!h.bitwigConnected){if(allowPlannedDisconnect)return h;throw Error('UNPLANNED_DISCONNECT');}
 if(!h.buildMatches||h.state.buildId!==p.buildId||h.state.extensionInstanceId!==instance||h.state.projectName!==p.project||Date.now()-h.state.observedAt>3000)throw Error('IDENTITY_OR_HEARTBEAT_CHANGED');
 return h;
}
async function read(path){
 assert.ok(allowed.has(path));assert.equal(r.unknown,false);await health();
 const action={index:r.actions.length,path,at:new Date().toISOString(),tool:'bitwig_api_read',write:false,navigation:false};r.actions.push(action);await save();
 try{
  const response=await owned.client.callTool({name:'bitwig_api_read',arguments:{path}},undefined,{timeout:20000}),v=response.structuredContent,classification=classifyNativeReceipt(v);
  action.receipt={success:v?.success,verified:v?.verified,executed:v?.executed,executionUnknown:v?.executionUnknown,state:v?.state,errorCode:v?.error?.code??null,value:v?.value,observedRevision:v?.observedRevision,contextHash:typeof v?.context==='string'?sha(v.context):null,requestId:v?.requestId,executionScope:v?.executionScope};
  if(classification.stop||response.transportEvidence?.correlatedRpcError)throw Error(classification.reason??'CORRELATED_PROTOCOL_FAILURE');
  if(Object.hasOwn(expected,path)&&v.value!==expected[path])throw Error('INDEPENDENT_GUARD_CHANGED '+path);
  action.resultReceived=true;return v.value;
 }catch(e){action.failure=e.code??e.message;r.unknown=true;throw e;}finally{await save();}
}
async function files(){for(const f of [p.file,p.sourceBackup])assert.equal(sha(await readFile(f.path)),f.sha256);assert.equal(sha(await readFile(p.installedPath)),p.archiveSha256);}
async function cycle(phase){
 const values={};for(const path of paths)values[path]=await read(path);
 assert.deepEqual(values,r.baseline);assert.equal(await read('project.getRootTrackGroup.channelId'),p.expectedRootId);assert.equal(await read('project.isModified'),false);
 r.cycles.push({phase,at:new Date().toISOString(),readCount:paths.length+2,rootAndProjectVerified:true,valuesMatchBaseline:true});await files();await save();
 console.log(JSON.stringify({phase,cycles:r.cycles.length,toolActions:r.actions.length,semanticWrites:0}));
}
async function reconnect(sequence){
 assert.equal(await read('project.isModified'),false);const before=await health();
 const control={sequence,action:'disconnect_transport',buildId:p.buildId,extensionInstanceId:instance,project:p.project};
 const stage='docs/LIFECYCLE_STABILITY_HOST_CONTROL_STAGE_'+sequence+'_20261016.json';await writeFile(stage,JSON.stringify(control)+'\n',{flag:'wx'});await rename(stage,'docs/LIFECYCLE_STABILITY_HOST_CONTROL_20261016.json');
 const started=performance.now(),deadline=started+12000;let after;
 while(performance.now()<deadline){await sleep(250);const h=await health({allowPlannedDisconnect:true});if(h.bitwigConnected&&h.bridgeLifecycle.generation===before.bridgeLifecycle.generation+1){after=h;break;}}
 if(!after)throw Error('PLANNED_RECONNECT_NOT_VERIFIED');
 const receipt=await j('docs/LIFECYCLE_STABILITY_CONTROL_'+sequence+'_20261016.json');assert.equal(receipt.nativeCommandsDispatched,0);
 r.reconnects.push({sequence,startedAt:new Date().toISOString(),durationMs:performance.now()-started,beforeGeneration:before.bridgeLifecycle.generation,afterGeneration:after.bridgeLifecycle.generation,extensionInstanceUnchanged:true,projectUnchanged:true,quarantineUnchangedFalse:true,requestsInFlightBefore:0,hostRestart:false,extensionReload:false,controllerReceipt:receipt,lifecycleAfter:after.bridgeLifecycle});await save();
}
try{
 assert.equal(settled.samples.length,4);assert.ok(settled.samples.every(h=>h.instance===instance&&h.project===p.project&&h.build===p.buildId&&h.connected&&h.pending===0&&!h.safety.quarantined));assert.equal(new Set(settled.samples.map(h=>h.observedAt)).size,4);
 const diagnosis=await j('docs/LIFECYCLE_STABILITY_METADATA_ZERO_DISPATCH_DIAGNOSIS_20261016.json');assert.equal(diagnosis.status,'METADATA_ASSERTION_FAILURE_PROVEN_ZERO_NATIVE_DISPATCH');assert.equal(diagnosis.nativeCalls,0);assert.equal(diagnosis.health.instance,instance);r.metadataOnlyPredecessor=diagnosis.failedJournal;
 await files();await health();await client.connect(transport);const tools=(await client.listTools()).tools;assert.equal(tools.length,proof.toolCount,'TOOL_COUNT_CHANGED');assert.equal(sha(JSON.stringify(tools)),proof.toolContractsSha256,'TOOL_CONTRACT_HASH_CHANGED');r.runtimeTools=tools.length;r.toolContractsSha256=sha(JSON.stringify(tools));r.runtimeResources=(await client.listResources()).resources.length;assert.equal(r.runtimeResources,proof.resourceCount,'RESOURCE_COUNT_CHANGED');
 r.baseline={};for(const path of paths)r.baseline[path]=await read(path);assert.equal(await read('project.getRootTrackGroup.channelId'),p.expectedRootId);assert.equal(await read('project.isModified'),false);r.baselineVerifiedAt=new Date().toISOString();await save();
 const start=performance.now();
 for(let phase=0;phase<3;phase++){
  const end=start+(phase+1)*60000;
  while(performance.now()<end){await cycle(phase);const next=Math.min(end,performance.now()+5000);while(performance.now()<next){await sleep(Math.min(1000,next-performance.now()));await health();await save();}}
  if(phase<2)await reconnect(phase+1);
 }
 r.observationDurationMs=performance.now()-start;await cycle('final');await files();await health();r.status='NATIVE_READ_ONLY_LIFECYCLE_AND_TWO_RECONNECTS_VERIFIED';r.fileAndBackupUnchanged=true;r.projectUnmodifiedVerified=true;r.installedHashVerified=true;r.nativeStabilityClaim='This 180-second sampled read-only window and two quiescent TCP reconnects only; no proof of general reinitialization root-cause repair, writes, musical output or indefinite stability.';
}catch(e){r.unknown=true;r.status='NATIVE_LIFECYCLE_READ_SCOPE_HELD_NO_FOLLOWUP';r.error={code:e.code??null,message:String(e.message).slice(0,800)};process.exitCode=1;}
finally{
 if(r.unknown){await client.close();r.session={ownSessionTerminated:false,unknownStopPreserved:true};}else r.session=await owned.close();r.finishedAt=new Date().toISOString();await save();console.log(JSON.stringify({status:r.status,actions:r.actions.length,cycles:r.cycles.length,reconnects:r.reconnects.length,unknown:r.unknown,error:r.error,session:r.session}));
}
