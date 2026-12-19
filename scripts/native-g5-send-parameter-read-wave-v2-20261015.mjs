import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {Client} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import {StreamableHTTPClientTransport} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/streamableHttp.js';
import {ownedSession} from '../release-candidates/note-preflight-evidence-20261010/scripts/owned-session.mjs';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const sha=b=>createHash('sha256').update(b).digest('hex');
const checkpoint=await json('docs/G5_PERSISTED_MULTITRACK_CURRENT_CHECKPOINT_20261015.json');
const proof=await json('docs/G5_BUNDLED_BUILD_READBACK_20261015.json');
assert.equal(proof.completeValidationPassed,true);
assert.equal(proof.buildId,checkpoint.buildId);
assert.equal(sha(await readFile(checkpoint.project.path)),checkpoint.project.sha256);
assert.equal(sha(await readFile(checkpoint.project.postCopy)),checkpoint.project.sha256);
for(const d of checkpoint.documents)assert.equal(sha(await readFile(d.path)),d.sha256,d.path);
const file='docs/NATIVE_G5_SEND_PARAMETER_READ_WAVE_V2_20261015.json';
const r={timestamp:new Date().toISOString(),status:'G5_SEND_PARAMETER_PURE_READ_WAVE_STARTED',buildId:checkpoint.buildId,extensionInstanceId:checkpoint.extensionInstanceId,expectedScope:{project:'Bitwig MCP Native TEST 20261014',projectRootId:'5124bd6a-eca0-4bf5-b7bf-54285d084759',buildId:checkpoint.buildId,extensionInstanceId:checkpoint.extensionInstanceId},trackId:checkpoint.secondaryTrackId,sourceTrackId:checkpoint.sourceTrackId,expectedSavedFile:checkpoint.project,actions:[],cases:[],unknown:false,writesStarted:0,navigationRequests:0,fullGoalComplete:false,wholeToolAcceptance:false};
const save=()=>writeFile(file,JSON.stringify(r,null,2)+'\n');
await writeFile(file,JSON.stringify(r,null,2)+'\n',{flag:'wx'});
const client=new Client({name:'g5-send-parameter-pure-read-wave',version:'1'});
const transport=new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp'));
const owned=ownedSession(client,transport),start=Date.now();
async function health(){
 assert.equal(r.unknown,false);
 const h=await fetch('http://127.0.0.1:8875/health',{signal:AbortSignal.timeout(5000)}).then(x=>x.json());
 assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);
 assert.equal(h.state.buildId,r.buildId);assert.equal(h.state.extensionInstanceId,r.extensionInstanceId);
 assert.equal(h.state.projectName,r.expectedScope.project);assert.equal(h.pendingCommands,0);
 if(h.nativeSafety.quarantined){r.unknown=true;throw Error('NATIVE_SCOPE_QUARANTINED_STOP');}
 return h;
}
async function call(name,args={},allowKnownReadFailure=false){
 const typedRead=(name==='bitwig_configure_send'&&args.request?.action==='read')||(['bitwig_parameter_reset','bitwig_midi'].includes(name)&&args.request?.action==='state');
 assert.ok(proof.toolContracts.find(t=>t.name===name)?.annotations?.readOnlyHint===true||typedRead);
 await health();const a={name,args,write:false,at:new Date().toISOString()};r.actions.push(a);await save();
 try{
  a.result=(await owned.client.callTool({name,arguments:args},undefined,{timeout:120000})).structuredContent;
  const v=a.result;r.unknown=!v||v.executed===null||v.executionUnknown===true||v.guardExecutionUnknown===true||v.getterExecutionUnknown===true||v.executionUncertain===true||v.bindingContextReadEvidence?.executionUnknown===true;
  if(r.unknown)throw Error('UNKNOWN_STOP_NO_FOLLOWUP');
  // executed=true can confirm a public getter. Read safety comes from the exact typed action whitelist.
  if(v.success!==true||v.verified!==true){assert.equal(allowKnownReadFailure,true,v.error?.code);assert.equal(typeof v.error?.code,'string');assert.ok(!/STALE|CONCURRENT|IDENTITY|SCOPE/.test(v.error.code));}
  return v;
 }catch(e){if(!a.result){r.unknown=true;a.responseLost=true;}throw e;}finally{await save();}
}
const read=async p=>(await call('bitwig_api_read',{path:p})).value;
async function guard(){
 assert.equal(await read('application.projectName'),r.expectedScope.project);
 assert.equal(await read('project.getRootTrackGroup.channelId'),r.expectedScope.projectRootId);
 assert.equal(await read('cursorTrack.channelId'),r.trackId);
 assert.equal(await read('tracks.2.channelId'),r.sourceTrackId);
 assert.equal(await read('tracks.3.channelId'),r.trackId);
 assert.equal(await read('project.isModified'),false);assert.equal(await read('cursorTrack.mute'),true);
 for(const p of ['transport.isPlaying','transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled'])assert.equal(await read(p),false);
}
async function sample(name,args,claimScope){
 await guard();const result=await call(name,args,true);
 r.cases.push({group:'G5',name,args,actionIndex:r.actions.length-1,status:result.success===true&&result.verified===true?'PASS_PARTIAL':'FAIL_CONFIRMED',errorCode:result.error?.code,claimScope});await save();return result;
}
try{
 await client.connect(transport);assert.deepEqual(JSON.parse(JSON.stringify((await client.listTools()).tools)),proof.toolContracts);
 r.healthBefore=await health();await guard();r.armObservedBeforePureReads=await read('cursorTrack.arm');
 const handles=await call('bitwig_api_list_handles',{prefix:'tracks.2.volume'});assert.ok(handles.data.includes('tracks.2.volume.value'));
 await sample('bitwig_get_ranged_value',{path:'tracks.2.volume.value'},'Existing original TEST track volume value getter, normalized/raw/display only; no setter, unit or audio proof');
 await sample('bitwig_parameter_reset',{request:{action:'state',path:'tracks.2.volume'}},'Read branch only; no reset call and no parameter default proof');
 await sample('bitwig_get_track_crossfade',{},'Current secondary TEST track crossfade assignment read only; no mix law or audible effect');
 for(const [path,id] of [['tracks.2',r.sourceTrackId],['tracks.3',r.trackId]]){
  const bank=await sample('bitwig_get_send_bank',{request:{path,expectedChannelId:id}},'Exact init-bound owner send getter window; no paging, target routing identity or audible sends');
  if(bank.success===true&&bank.verified===true){
   assert.equal(bank.data.channelId,id);assert.equal(bank.data.projectRootId,r.expectedScope.projectRootId);
   assert.equal(bank.data.selectionChanged,false);assert.equal(bank.data.bankPagingChanged,false);
   const first=bank.data.items.find(x=>x.exists===true&&typeof x.name==='string'&&x.name.length>0);
   if(first)await sample('bitwig_configure_send',{expectedScope:r.expectedScope,request:{path,expectedChannelId:id,sendIndex:first.index,expectedSendName:first.name,action:'read'}},'First existing send mode and enabled read only; no send configuration mutation or destination identity');
   else r.cases.push({group:'G5',name:'bitwig_configure_send',args:{path},status:'BLOCKED_PREREQUISITE',reason:'No existing named send in independently verified bank window; no fixture creation in this read wave'});
  }
 }
 await sample('bitwig_midi',{request:{action:'state'}},'Own init-bound MIDI port/input metadata read only; no MIDI event sent or hardware connection proof');
 await guard();assert.equal(await read('cursorTrack.arm'),r.armObservedBeforePureReads);
 assert.equal(sha(await readFile(checkpoint.project.path)),checkpoint.project.sha256);
 r.fileHashStable=true;r.healthAfter=await health();r.status='G5_SEND_PARAMETER_PURE_READ_WAVE_RESULTS_CAPTURED';
}catch(e){r.status=r.unknown?'UNKNOWN_PARTIAL_EFFECT_STOPPED':'G5_SEND_PARAMETER_PURE_READ_KNOWN_STOP';r.error={message:e.message};process.exitCode=1;}
finally{
 if(r.unknown){await client.close();r.session={ownSessionTerminated:false,unknownStopPreserved:true};}else r.session=await owned.close();
 r.elapsedMs=Date.now()-start;r.finishedAt=new Date().toISOString();await save();
 console.log(JSON.stringify({status:r.status,actions:r.actions.length,writes:0,unknown:r.unknown,error:r.error,cases:r.cases,session:r.session}));
}
