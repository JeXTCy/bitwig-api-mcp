import {readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
import {Client} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import {ownedSession,ownedTransport} from '../release-candidates/note-preflight-evidence-20261010/scripts/owned-session.mjs';
import {classifyNativeReceipt} from './ranged-native-receipt-guard-20261016.mjs';
const json=async p=>JSON.parse(await readFile(p,'utf8')),sha=b=>createHash('sha256').update(b).digest('hex');
const settled=process.argv[2]==='settled';assert.ok(process.argv[2]===undefined||settled);
const opened=await json(settled?'docs/REMAINING_READ_SURVEY_SETTLED_SCOPE_20261016.json':'docs/REMAINING_READ_SURVEY_OPENED_SCOPE_20261016.json'),p=opened.prep,proof=await json('docs/STATUS_WIRE_CLUSTER_SOURCE_REGISTRY_READBACK_20261016.json');
const path=settled?'docs/NATIVE_REMAINING_READ_SURVEY_SETTLED_20261016.json':'docs/NATIVE_REMAINING_READ_SURVEY_20261016.json';
const r={timestamp:new Date().toISOString(),status:'REMAINING_READ_SURVEY_STARTED',buildId:p.buildId,extensionInstanceId:opened.extensionInstanceId,expectedScope:{project:p.expectedProject,projectRootId:p.expectedRootId,buildId:p.buildId,extensionInstanceId:opened.extensionInstanceId},file:p.file,sourceBackup:p.sourceBackup,actions:[],cases:[],unknown:false,semanticWriteRequests:0,navigationRequests:0,oldPassesTransferred:false,fullGoalComplete:false,secondBrainSynced:false};
const save=()=>writeFile(path,JSON.stringify(r,null,2)+'\n');await writeFile(path,JSON.stringify(r,null,2)+'\n',{flag:'wx'});
const client=new Client({name:'remaining-grouped-native-read-survey',version:'1'}),transport=ownedTransport(new URL('http://127.0.0.1:8875/mcp')),owned=ownedSession(client,transport);
async function call(name,args={}){
 assert.equal(r.unknown,false);const h=await fetch('http://127.0.0.1:8875/health',{signal:AbortSignal.timeout(5000)}).then(x=>x.json());
 if(!h.bitwigConnected||!h.buildMatches||h.state.projectName!==p.expectedProject||h.state.buildId!==r.buildId||h.state.extensionInstanceId!==r.extensionInstanceId||h.pendingCommands!==0||h.nativeSafety.quarantined){r.unknown=true;throw Error('PASSIVE_SCOPE_OR_QUARANTINE_STOP');}
 const a={name,args,at:new Date().toISOString(),write:false,navigation:false};r.actions.push(a);await save();
 try{const response=await owned.client.callTool({name,arguments:args},undefined,{timeout:120000});a.result=response.structuredContent;const decision=classifyNativeReceipt(a.result);a.classification=decision;if(decision.unknown){r.unknown=true;throw Error(decision.reason);}if(response.transportEvidence?.correlatedRpcError){r.unknown=true;throw Error('PROTOCOL_ERROR_SESSION_HELD_NO_FOLLOWUP');}return a.result;}
 catch(e){if(!a.result){a.responseLost=true;r.unknown=true;}throw e;}finally{await save();}
}
async function read(path){const v=await call('bitwig_api_read',{path});assert.equal(v.success,true,v.error?.code);assert.equal(v.verified,true);return v.value;}
async function guard(){const expected={'application.projectName':p.expectedProject,'project.getRootTrackGroup.channelId':p.expectedRootId,'project.isModified':false,'tracks.2.channelId':p.sourceTrackId,'tracks.3.channelId':p.secondaryTrackId,'tracks.2.mute':true,'tracks.3.mute':true,'tracks.2.arm':false,'tracks.3.arm':false,'transport.isPlaying':false,'transport.isArrangerRecordEnabled':false,'transport.isArrangerAutomationWriteEnabled':false,'transport.isClipLauncherAutomationWriteEnabled':false,'application.hasActiveEngine':false};
 for(const[key,wanted]of Object.entries(expected)){const actual=await read(key);if(actual!==wanted){r.unknown=true;r.guardMismatch={key,wanted,actual};throw Error('INDEPENDENT_BASELINE_CHANGED '+key);}}
 for(const f of [p.file,p.sourceBackup])assert.equal(sha(await readFile(f.path)),f.sha256);
}
const plan=[['G0','bitwig_list_actions',{}],['G1','bitwig_get_track_bank_window',{scope:'tracks',includeItems:true,profile:'identity',rowFreshness:'stableGetters'}],['G1','bitwig_get_track_crossfade',{}],['G5','bitwig_transport_automation',{request:{action:'state'}}],['G6','bitwig_continue_transport',{request:{action:'state'}}],['G6','bitwig_restart_transport',{request:{action:'state'}}],['G6','bitwig_get_punch_recording_region',{}],['G6','bitwig_get_master_recording_state',{}],['G6','bitwig_cue_markers',{request:{action:'window'}}],['G8','bitwig_get_workspace_state',{}]];
try{
 await client.connect(transport);r.runtimeTools=(await client.listTools()).tools;assert.deepEqual(r.runtimeTools,proof.toolContracts);r.runtimeResources=(await client.listResources()).resources;assert.equal(r.runtimeResources.length,2);await guard();r.plan=plan;await save();
 for(const[group,name,args]of plan){
  const v=await call(name,args),index=r.actions.length-1,decision=classifyNativeReceipt(v);
  const c={group,name,args,actionIndex:index,status:decision.stop?'FAIL_CONFIRMED':'PASS_PARTIAL',errorCode:v.error?.code??null,claimScope:'Only the exact public read variant and native getter/observer evidence in this isolated file and instance; no setter/playback/audio/persistence or full-contract acceptance.'};
  r.cases.push(c);await save();console.log(JSON.stringify({case:name,status:c.status,error:c.errorCode,actions:r.actions.length}));
  if(decision.stop){assert.equal(v.executed,false,'Known read failure must prove no setter executed');assert.notEqual(v.executionUnknown,true);await guard();continue;}
  assert.equal(v.verified,true);if(v.executed!==undefined)assert.equal(v.executed,false);
  if(name==='bitwig_get_workspace_state'){const engine=await read('application.hasActiveEngine');assert.equal(engine,false);c.engineIndependentReadVerified=true;}
  if(name==='bitwig_transport_automation'){for(const key of ['transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled'])assert.equal(await read(key),false);c.automationFlagsIndependentReadVerified=true;}
  if(name==='bitwig_continue_transport'||name==='bitwig_restart_transport'){for(const key of ['transport.isPlaying','transport.getPosition','transport.playPosition']){const actual=await read(key);assert.deepEqual(v.actual[key],actual);}c.transportValuesIndependentReadVerified=true;}
  await save();
 }
 await guard();r.fileAndBackupUnchanged=true;r.finalBaselineVerified=true;r.status=r.cases.some(c=>c.status==='FAIL_CONFIRMED')?'READ_SURVEY_COMPLETED_WITH_KNOWN_READ_FAILURES':'REMAINING_READ_GROUPS_VERIFIED';
}catch(e){if(e.code==='ERR_ASSERTION'){r.unknown=true;r.assertionFailure=true;}r.status=r.unknown?'UNKNOWN_REMAINING_READ_SURVEY_STOP_NO_FOLLOWUP':'READ_SURVEY_STOPPED';r.error={message:e.message};process.exitCode=1;
}finally{
 if(r.unknown){await client.close();r.session={ownSessionTerminated:false,unknownStopPreserved:true};}else r.session=await owned.close();r.finishedAt=new Date().toISOString();await save();console.log(JSON.stringify({status:r.status,actions:r.actions.length,cases:r.cases.length,unknown:r.unknown,error:r.error,session:r.session}));
}
