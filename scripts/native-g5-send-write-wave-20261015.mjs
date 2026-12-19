import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
import {Client} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import {StreamableHTTPClientTransport} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/streamableHttp.js';
import {ownedSession} from '../release-candidates/note-preflight-evidence-20261010/scripts/owned-session.mjs';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,'')),sha=b=>createHash('sha256').update(b).digest('hex');
const checkpoint=await json('docs/G5_PERSISTED_MULTITRACK_CURRENT_CHECKPOINT_20261015.json'),proof=await json('docs/G5_BUNDLED_BUILD_READBACK_20261015.json'),prior=await json('docs/NATIVE_G5_SEND_PARAMETER_READ_WAVE_V2_20261015.json');
assert.equal(prior.unknown,false);assert.equal(prior.fileHashStable,true);assert.equal(prior.session.unresolvedRequests,0);assert.equal(prior.extensionInstanceId,checkpoint.extensionInstanceId);assert.equal(prior.buildId,proof.buildId);
assert.equal(sha(await readFile(checkpoint.project.path)),checkpoint.project.sha256);assert.equal(sha(await readFile(checkpoint.project.postCopy)),checkpoint.project.sha256);
const file='docs/NATIVE_G5_SEND_WRITE_WAVE_20261015.json',r={timestamp:new Date().toISOString(),status:'G5_OWN_SECONDARY_SEND_WRITE_WAVE_STARTED',buildId:prior.buildId,extensionInstanceId:prior.extensionInstanceId,expectedScope:prior.expectedScope,trackId:checkpoint.secondaryTrackId,sourceTrackId:checkpoint.sourceTrackId,path:'tracks.3',actions:[],cases:[],writesStarted:0,navigationRequests:0,pendingIndependentWriteCheck:null,unknown:false,noAutomaticRetry:true,automaticRollback:false,fullGoalComplete:false,audioVerified:false,destinationIdentityVerified:false,plan:{level:[0,0.125,0],sendMode:['AUTO','PRE','AUTO'],enabled:[false,true,false]}},save=()=>writeFile(file,JSON.stringify(r,null,2)+'\n');
await writeFile(file,JSON.stringify(r,null,2)+'\n',{flag:'wx'});
const client=new Client({name:'g5-own-secondary-send-write-wave',version:'1'}),transport=new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp')),owned=ownedSession(client,transport),start=Date.now();
async function health(){assert.equal(r.unknown,false);const h=await fetch('http://127.0.0.1:8875/health',{signal:AbortSignal.timeout(5000)}).then(x=>x.json());assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,r.buildId);assert.equal(h.state.extensionInstanceId,r.extensionInstanceId);assert.equal(h.state.projectName,r.expectedScope.project);assert.equal(h.pendingCommands,0);if(h.nativeSafety.quarantined){r.unknown=true;throw Error('NATIVE_SCOPE_QUARANTINED_STOP');}return h;}
async function call(name,args={},write=false){
 assert.ok(proof.toolContracts.some(t=>t.name===name));await health();const a={name,args,write,at:new Date().toISOString()};r.actions.push(a);if(write){assert.equal(r.pendingIndependentWriteCheck,null);r.writesStarted++;r.pendingIndependentWriteCheck=name;}await save();
 try{a.result=(await owned.client.callTool({name,arguments:args},undefined,{timeout:120000})).structuredContent;const v=a.result;
  r.unknown=!v||v.executed===null||v.executionUnknown===true||v.guardExecutionUnknown===true||v.getterExecutionUnknown===true||v.executionUncertain===true||v.bindingContextReadEvidence?.executionUnknown===true||(write&&v.executed===true&&v.verified!==true);
  if(write&&v?.executed===false)r.pendingIndependentWriteCheck=null;if(r.unknown)throw Error('UNKNOWN_STOP_NO_FOLLOWUP');assert.equal(v.success,true,v.error?.code);assert.equal(v.verified,true,v.error?.code);return v;
 }catch(e){if(!a.result){r.unknown=true;a.responseLost=true;}throw e;}finally{await save();}
}
const read=async p=>(await call('bitwig_api_read',{path:p})).value;
async function guard(requireDisarm=true){
 assert.equal(sha(await readFile(checkpoint.project.path)),checkpoint.project.sha256);
 assert.equal(await read('application.projectName'),r.expectedScope.project);assert.equal(await read('project.getRootTrackGroup.channelId'),r.expectedScope.projectRootId);
 assert.equal(await read('cursorTrack.channelId'),r.trackId);assert.equal(await read('tracks.3.channelId'),r.trackId);assert.equal(await read('tracks.2.channelId'),r.sourceTrackId);
 assert.equal(await read('cursorTrack.mute'),true);if(requireDisarm)assert.equal(await read('cursorTrack.arm'),false);
 for(const p of ['transport.isPlaying','transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled'])assert.equal(await read(p),false);
}
async function bank(path=r.path,id=r.trackId){const b=await call('bitwig_get_send_bank',{request:{path,expectedChannelId:id}});assert.equal(b.data.channelId,id);assert.equal(b.data.projectRootId,r.expectedScope.projectRootId);const x=b.data.items.find(x=>x.index===0);assert.equal(x.exists,true);assert.equal(x.name,'FX 1');assert.equal(x.hasAutomation,false);return x;}
const controls=()=>call('bitwig_configure_send',{expectedScope:r.expectedScope,request:{path:r.path,expectedChannelId:r.trackId,sendIndex:0,expectedSendName:'FX 1',action:'read'}});
async function checkedTwice(expected){for(let i=0;i<2;i++){const b=await bank();for(const[k,v]of Object.entries(expected))typeof v==='number'?assert.ok(Math.abs(b[k]-v)<=1e-6,k):assert.equal(b[k],v,k);}r.pendingIndependentWriteCheck=null;await save();}
try{
 await client.connect(transport);assert.deepEqual(JSON.parse(JSON.stringify((await client.listTools()).tools)),proof.toolContracts);r.healthBefore=await health();await guard(false);assert.equal(await read('project.isModified'),false);
 r.sourceSendBefore=await bank('tracks.2',r.sourceTrackId);r.secondarySendBefore=await bank();assert.equal(r.secondarySendBefore.normalized,0);assert.equal(r.secondarySendBefore.sendMode,'AUTO');assert.equal(r.secondarySendBefore.enabled,false);
 r.armBefore=await read('cursorTrack.arm');if(r.armBefore===true){await guard(false);const v=await call('bitwig_set_track_property',{track:{id:r.trackId},property:'arm',value:false,confirm:true},true);assert.equal(await read('cursorTrack.arm'),false);assert.equal(await read('cursorTrack.arm'),false);r.pendingIndependentWriteCheck=null;r.cases.push({group:'G1',id:'explicit_secondary_test_disarm',status:v.executed===true?'PASS_PARTIAL':'NOOP_NOT_A_WRITE',independentTwoReadsVerified:true});await save();}else assert.equal(r.armBefore,false);
 const handles=await call('bitwig_api_list_handles',{prefix:'tracks.3.sends.0'});assert.ok(handles.data.includes('tracks.3.sends.0'));
 for(const [leg,value]of [['change',0.125],['plannedReturn',0]]){
  await guard();const before=await bank();assert.equal(before.sendMode,'AUTO');assert.equal(before.enabled,false);
  const getter=await call('bitwig_get_ranged_value',{path:before.handle});assert.equal(getter.target,before.handle);assert.equal(getter.data.normalized,before.normalized);
  const v=await call('bitwig_set_send_value',{request:{path:r.path,expectedChannelId:r.trackId,expectedProjectRootId:r.expectedScope.projectRootId,expectedExtensionInstanceId:r.extensionInstanceId,sendIndex:0,expectedSendName:'FX 1',context:getter.context,expectedCurrent:getter.data.normalized,value,confirm:true}},true);
  const index=r.actions.length-1;assert.equal(v.setterEnteredApiCalls,1);assert.equal(v.setterReturnedApiCalls,1);await checkedTwice({normalized:value,sendMode:'AUTO',enabled:false});r.cases.push({group:'G5',id:'secondary_send_level_'+leg,status:'PASS_PARTIAL',actionIndex:index,independentTwoReadsVerified:true});await save();
 }
 for(const [field,values]of [['sendMode',['PRE','AUTO']],['enabled',[true,false]]])for(const [i,value]of values.entries()){
  await guard();const before=await controls();assert.equal(before.level,0);
  const v=await call('bitwig_configure_send',{expectedScope:r.expectedScope,request:{path:r.path,expectedChannelId:r.trackId,sendIndex:0,expectedSendName:'FX 1',action:'update',expectedCurrent:before.values,changes:{[field]:value},confirm:true}},true);
  const index=r.actions.length-1;assert.equal(v.executed,true);await checkedTwice({normalized:0,...before.values,[field]:value});r.cases.push({group:'G5',id:'secondary_send_'+field+'_'+(i===0?'change':'plannedReturn'),status:'PASS_PARTIAL',actionIndex:index,independentTwoReadsVerified:true});await save();
 }
 await guard();r.sourceSendAfter=await bank('tracks.2',r.sourceTrackId);r.secondarySendAfter=await bank();for(const key of ['normalized','sendMode','enabled','hasAutomation','name'])assert.equal(r.sourceSendAfter[key],r.sourceSendBefore[key]);
 assert.equal(r.secondarySendAfter.normalized,0);assert.equal(r.secondarySendAfter.sendMode,'AUTO');assert.equal(r.secondarySendAfter.enabled,false);
 r.isModifiedAfter=await read('project.isModified');r.fileHashStable=sha(await readFile(checkpoint.project.path))===checkpoint.project.sha256;r.healthAfter=await health();r.status='G5_OWN_SECONDARY_SEND_WRITES_AND_PLANNED_RETURNS_VERIFIED';
}catch(e){if(r.pendingIndependentWriteCheck)r.unknown=true;r.status=r.unknown?'UNKNOWN_PARTIAL_EFFECT_STOPPED':'G5_SEND_WRITE_KNOWN_STOP';r.error={message:e.message};process.exitCode=1;}
finally{if(r.unknown){await client.close();r.session={ownSessionTerminated:false,unknownStopPreserved:true};}else r.session=await owned.close();r.elapsedMs=Date.now()-start;r.finishedAt=new Date().toISOString();await save();console.log(JSON.stringify({status:r.status,actions:r.actions.length,writes:r.writesStarted,unknown:r.unknown,error:r.error,cases:r.cases,isModifiedAfter:r.isModifiedAfter,session:r.session}));}
