import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';

// One owned, muted temporary track; never repeat a write of uncertain outcome.
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const sha=async p=>createHash('sha256').update(await readFile(p)).digest('hex');
const release=await json('docs/CURRENT_RELEASE.json'),native=await json('docs/RANGED_GETTER_NATIVE_READBACK.json'),preserve=await json('docs/SEND_VALUE_NEW1_PRESERVATION.json');
const phase=process.argv[2]??'preflight',file='docs/SEND_VALUE_NATIVE.json';
assert.ok(['preflight','run','cleanup-known-refusal','final-readback'].includes(phase));
assert.equal(release.buildId,'f40927a561689c66d7684f66e8eac0007e72c258a2632e1ebf783d715b6dc369');
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{};
const {ownedSession}=await import(pathToFileURL(release.releaseDirectory+'/scripts/owned-session.mjs'));
let report=phase==='preflight'?{timestamp:new Date().toISOString(),status:'DYNAMIC_PREFLIGHT_STARTED',buildId:release.buildId,extensionInstanceId:(await (await fetch('http://127.0.0.1:8875/health',{headers})).json()).state.extensionInstanceId,projectRootId:native.projectRootId,actions:[],owned:[],sessions:[],reads:[],fullGoalComplete:false,audiblyEvaluated:false,atomicNumericCompareAndSet:false}:await json(file),unknown=false;
const save=()=>writeFile(file,JSON.stringify(report,null,2)+'\n');
if(phase==='preflight')await writeFile(file,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
else assert.equal(report.failure?.unknownExecution??false,false);
const ok=r=>{assert.equal(r?.success,true,r?.error?.code??r?.state);assert.equal(r.verified,true);return r;};
const compact=t=>Object.fromEntries(['id','name','type','volume','pan','mute','solo','arm'].map(k=>[k,t[k]]));
const selection=r=>Object.fromEntries(['primaryTrackId','editorTrackIds','mixerTrackIds'].map(k=>[k,r[k]]));
const transportPaths=['transport.getPosition','transport.playPosition','transport.playStartPosition','transport.isPlaying','transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled','transport.isArrangerLoopEnabled','transport.timeSignature.numerator','transport.timeSignature.denominator','transport.tempo','transport.arrangerLoopStart','transport.arrangerLoopDuration'];
async function health(){for(let n=0;n<21;n++){const response=await fetch('http://127.0.0.1:8875/health',{headers,signal:AbortSignal.timeout(5000)});assert.equal(response.status,200);const h=await response.json();assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,release.buildId);assert.equal(h.state.extensionInstanceId,report.extensionInstanceId);assert.equal(h.state.projectName,'New 1');assert.equal(h.state.playing,false);if(h.pendingCommands===0&&h.state.pendingCommands===0)return h;await new Promise(r=>setTimeout(r,100));}throw Error('PENDING_DID_NOT_CLEAR');}
function session(name){const client=new Client({name:'ranged-getter-dynamic-'+name,version:'1'}),transport=new StreamableHTTPClientTransport(new URL(release.endpoint),{requestInit:{headers}});return {client,transport,guard:ownedSession(client,transport),name};}
const primary=session(phase);
async function call(name,args={},mutation=false,s=primary){
 await health();let action;
 if(mutation){assert.equal(unknown,false);assert.equal(await read('project.getRootTrackGroup.channelId',s),report.projectRootId);action={name,args,submittedAt:new Date().toISOString()};report.actions.push(action);await save();}
 let result;try{result=(await s.guard.client.callTool({name,arguments:args},undefined,{timeout:120000})).structuredContent;}catch(error){unknown=true;if(action)action.responseLost=true;await save();throw error;}
 assert.ok(result);if(result.executed===null||result.executionUnknown||result.executionUncertain||result.state==='EXECUTION_UNKNOWN')unknown=true;
 if(action){action.result=result;await save();}return result;
}
const read=async(path,s=primary)=>ok(await call('bitwig_api_read',{path},false,s)).value;
const tracks=async(s=primary)=>ok(await call('bitwig_list_tracks',{},false,s));
async function baseline(s=primary){
 const list=await tracks(s),clips={};for(const t of list.tracks)clips[t.id]=ok(await call('bitwig_list_clips',{track:{id:t.id}},false,s)).items;
 const transport={};for(const path of transportPaths)transport[path]=await read(path,s);
 return {root:await read('project.getRootTrackGroup.channelId',s),tracks:list,selection:selection(ok(await call('bitwig_get_track_selection',{},false,s))),transport,clips,scenes:ok(await call('bitwig_list_scenes',{},false,s)).items,launcher:ok(await call('bitwig_get_scene_playback',{},false,s)),layout:await read('application.panelLayout',s),browser:await read('popupBrowser.exists',s),modified:await read('project.isModified',s)};
}
function match(a,b){assert.equal(a.root,b.root);assert.deepEqual(a.tracks.tracks.map(compact),b.tracks.tracks.map(compact));assert.deepEqual(compact(a.tracks.master),compact(b.tracks.master));for(const k of ['selection','transport','clips','scenes','layout','browser'])assert.deepEqual(a[k],b[k]);for(const k of ['clips','scenes','playback'])assert.deepEqual(a.launcher[k],b.launcher[k]);}
async function own(){const list=await tracks(),saved=report.owned[0],t=list.tracks.find(t=>t.id===saved.id);assert.ok(t);assert.equal(t.name,saved.name);assert.equal(t.type,saved.type);assert.ok(!report.before.tracks.tracks.some(t=>t.id===saved.id));return t;}
async function frame(label,s=primary){
 const t=await own();assert.equal(t.mute,true);assert.equal(t.arm,false);const path='tracks.'+t.index;
 assert.equal(await read(path+'.channelId',s),t.id);const bank=ok(await call('bitwig_get_send_bank',{request:{path,expectedChannelId:t.id}},false,s));
 assert.equal(bank.data.totalCount,1);const item=bank.data.items[0];assert.equal(item.exists,true);assert.equal(item.name,'FX 1');assert.equal(item.hasAutomation,false);
 const getter=ok(await call('bitwig_get_ranged_value',{path:item.handle},false,s));assert.equal(getter.projectRootId,report.projectRootId);assert.equal(getter.sourceBindingVerified,true);assert.equal(getter.laterControllerTickReadback,true);assert.equal(getter.getterPasses,2);assert.equal(getter.observerRevisionCreated,false);assert.equal(getter.mutationStateVerified,false);assert.equal(getter.atomic,false);
 for(const k of ['normalized','raw','display'])assert.equal(getter.data[k],item[k]);
 const row={label,trackId:t.id,path,item,bank,getter};report.reads.push(row);await save();return row;
}
async function setSend(value,label){
 const before=await frame(label+'-before');const owner=before.path,preconditions=[];
 for(const [path,expected] of [['project.getRootTrackGroup.channelId',report.projectRootId],[owner+'.channelId',before.trackId],[owner+'.name','Kick'],[owner+'.mute',true],[owner+'.arm',false],['transport.isPlaying',false],['transport.isArrangerAutomationWriteEnabled',false],['transport.isClipLauncherAutomationWriteEnabled',false],[before.item.handle+'.exists',true],[before.item.handle+'.name','FX 1'],[before.item.handle+'.hasAutomation',false]]){assert.equal(await read(path),expected);preconditions.push({path,value:expected});}
 const args={request:{path:owner,expectedChannelId:before.trackId,expectedProjectRootId:report.projectRootId,expectedExtensionInstanceId:report.extensionInstanceId,sendIndex:before.item.index,expectedSendName:before.item.name,context:before.getter.context,expectedCurrent:before.getter.data.normalized,value,confirm:true}};
 const receipt=await call('bitwig_set_send_value',args,true);ok(receipt);assert.equal(receipt.executed,true);assert.equal(receipt.state,'SEND_VALUE_VERIFIED');assert.equal(receipt.setterEnteredApiCalls,1);assert.equal(receipt.setterReturnedApiCalls,1);
 const after=await frame(label+'-primary');assert.ok(Math.abs(after.getter.data.normalized-value)<=1e-6);assert.notEqual(after.getter.data.display,before.getter.data.display);
 const independent=session(label+'-independent');try{await independent.client.connect(independent.transport);const check=await frame(label+'-independent',independent);assert.ok(Math.abs(check.getter.data.normalized-value)<=1e-6);assert.equal(check.getter.data.raw,after.getter.data.raw);assert.equal(check.getter.data.display,after.getter.data.display);report.verifiedChanges??=[];report.verifiedChanges.push({label,value,before:before.getter.data,after:check.getter.data,writeRequestId:receipt.requestId,independentReadRequestId:check.getter.requestId,verified:true,verificationScope:'independent_sdk_actual_send_bank_and_two_later_tick_getter_readback'});await save();}finally{report.sessions.push({name:independent.name,...await independent.guard.close()});await save();}
}
async function cleanup(){
 assert.equal(unknown,false);const t=await own();assert.equal(t.mute,true);assert.equal(t.arm,false);ok(await call('bitwig_delete_track',{trackId:t.id,expectedName:t.name,confirm:true},true));
 const now=await tracks();assert.deepEqual(now.tracks.map(t=>t.id),report.before.tracks.tracks.map(t=>t.id));
 for(const previous of report.before.tracks.tracks){const actual=now.tracks.find(t=>t.id===previous.id);assert.deepEqual({...compact(actual),arm:previous.arm},compact(previous));if(actual.arm!==previous.arm){assert.equal(actual.arm,false);assert.equal(previous.arm,true);ok(await call('bitwig_set_track_property',{track:{id:previous.id},property:'arm',value:previous.arm,confirm:true},true));}}
 for(const mode of ['editor','mixer']){const selected=selection(ok(await call('bitwig_get_track_selection'))),key=mode==='editor'?'editorTrackIds':'mixerTrackIds';if(JSON.stringify(selected[key])!==JSON.stringify(report.before.selection[key])||mode==='editor'&&selected.primaryTrackId!==report.before.selection.primaryTrackId){assert.equal(report.before.selection[key].length,1);assert.ok(selected[key].length<=1);const id=report.before.selection[key][0],t=[...now.tracks,now.master].find(t=>t.id===id);assert.ok(t);ok(await call('bitwig_select_track',{track:{id},expectedName:t.name,mode,confirm:true},true));}}
 report.after=await baseline();match(report.after,report.before);report.cleanup={ownedTrackAbsent:true,narrowBaselineRestored:true,projectModified:report.after.modified};await save();
}
try{
 report.healthBefore=await health();assert.equal(await sha(release.extensionDestination),release.archiveSha256);assert.equal(await sha(preserve.projectFile),preserve.afterSha256);await primary.client.connect(primary.transport);
 if(phase==='preflight'){
  report.before=await baseline();assert.equal(report.before.root,report.projectRootId);assert.equal(report.before.modified,false);assert.equal(report.before.browser,false);assert.equal(report.before.tracks.tracks.length,3);assert.ok(!report.before.tracks.tracks.some(t=>t.name==='Kick'));assert.deepEqual(report.before.tracks.tracks.map(compact),native.passes.at(-1).tracks.tracks.map(compact));
  for(const path of transportPaths.filter(p=>/Enabled|isPlaying/.test(p)))assert.equal(report.before.transport[path],false);for(const k of ['editorTrackIds','mixerTrackIds'])assert.equal(report.before.selection[k].length,1);
  const tools=(await primary.client.listTools()).tools;assert.equal(tools.length,74);report.schemas=tools.filter(t=>['bitwig_set_send_value','bitwig_api_invoke','bitwig_create_track','bitwig_delete_track','bitwig_get_ranged_value','bitwig_get_send_bank','bitwig_select_track'].includes(t.name));
  report.sendInspect=ok(await call('bitwig_api_inspect',{path:'tracks.0.sends.0'}));report.status='DYNAMIC_PREFLIGHT_PASS';
 }else if(phase==='run'){
  assert.equal(report.status,'DYNAMIC_PREFLIGHT_PASS');assert.equal(report.actions.length,0);assert.ok(report.sessions.every(s=>s.ownSessionTerminated&&s.unresolvedRequests===0));assert.ok(report.sendInspect.data.methods.some(m=>m.name==='setImmediately'&&m.callable&&!m.deprecated&&JSON.stringify(m.parameters)==='["double"]'));const current=await baseline();match(current,report.before);assert.equal(current.modified,false);report.status='DYNAMIC_STARTED';await save();
  const result=await call('bitwig_create_track',{type:'audio',name:'Kick',position:-1,confirm:true},true),now=await tracks(),added=now.tracks.filter(t=>!report.before.tracks.tracks.some(b=>b.id===t.id));assert.equal(added.length,1);assert.equal(added[0].name,'Kick');report.owned.push({id:added[0].id,name:'Kick',type:added[0].type});await save();ok(result);
  for(const [property,value] of [['mute',true],['arm',false]])ok(await call('bitwig_set_track_property',{track:{id:added[0].id},property,value,confirm:true},true));
  const first=await frame('initial');report.initialNormalized=first.getter.data.normalized;assert.equal(report.initialNormalized,0);await setSend(.1,'change-0.1');await setSend(.2,'change-0.2');await setSend(report.initialNormalized,'restore-0');await cleanup();report.status='DYNAMIC_SEND_TWO_CHANGES_RESTORE_AND_BASELINE_PASS';
 }else if(phase==='cleanup-known-refusal'){
  assert.equal(report.status,'DYNAMIC_STOPPED_NO_AUTOMATIC_RETRY');assert.equal(report.actions.length,4);const refused=report.actions.at(-1).result;assert.equal(refused.executed,false);assert.equal(refused.enteredApiCalls,0);assert.equal(refused.error.code,'OBSERVATION_NOT_READY');assert.ok(report.sessions.every(s=>s.ownSessionTerminated&&s.unresolvedRequests===0));report.originalFailure=report.failure;delete report.failure;const unchanged=await frame('known-refusal-cleanup');assert.equal(unchanged.getter.data.normalized,report.initialNormalized);await cleanup();report.status='DYNAMIC_KNOWN_REFUSAL_CLEANUP_PASS';
 }else{
  assert.ok(['DYNAMIC_SEND_TWO_CHANGES_RESTORE_AND_BASELINE_PASS','DYNAMIC_KNOWN_REFUSAL_CLEANUP_PASS'].includes(report.status));const changesVerified=!!report.verifiedChanges?.length;report.finalIndependent=await baseline();match(report.finalIndependent,report.before);assert.equal(await sha(preserve.projectFile),preserve.afterSha256);report.savedFileUnchanged=true;report.finalHealth=await health();report.status=changesVerified?'DYNAMIC_SEND_CHANGES_RESTORE_CLEANUP_AND_INDEPENDENT_BASELINE_PASS':'DYNAMIC_SEND_REFUSED_ZERO_API_CALLS_CLEANUP_AND_INDEPENDENT_BASELINE_PASS';
 }
}catch(error){report.status='DYNAMIC_STOPPED_NO_AUTOMATIC_RETRY';report.failure={code:error.code??error.name,hint:String(error.message).replace(/[^a-zA-Z0-9 _=.<>!-]/g,' ').slice(0,180),unknownExecution:unknown};process.exitCode=1;}
finally{report.sessions.push({name:primary.name,...await primary.guard.close()});await save();}
console.log(JSON.stringify({status:report.status,phase,owned:report.owned,verifiedChanges:report.verifiedChanges?.map(x=>({label:x.label,normalized:x.after.normalized,raw:x.after.raw,display:x.after.display,revision:x.after.observedRevision})),failure:report.failure,cleanup:report.cleanup,sessions:report.sessions.map(s=>({name:s.name,terminated:s.ownSessionTerminated,unresolved:s.unresolvedRequests})),fullGoalComplete:false}));
