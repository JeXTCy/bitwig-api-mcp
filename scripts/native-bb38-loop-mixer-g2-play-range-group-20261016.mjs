import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {Client} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import {StreamableHTTPClientTransport} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/streamableHttp.js';
import {ownedSession} from '../release-candidates/note-preflight-evidence-20261010/scripts/owned-session.mjs';

const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const sha=b=>createHash('sha256').update(b).digest('hex');
const prior=await json('docs/BB38_LOOP_MIXER_TRANSPORT_CURRENT_CHECKPOINT_20261016.json');
const reopen=await json('docs/NATIVE_BB38_LOOP_MIXER_TRANSPORT_SAVED_REOPENED_20261016.json');
assert.equal(prior.unknown,false);assert.equal(reopen.unknown,false);
assert.equal(reopen.extensionInstanceId,prior.extensionInstanceId);
assert.equal(reopen.timeSignatureAndPositionSavedReopenVerified,true);
assert.equal(reopen.session.unresolvedRequests,0);
for(const p of [prior.savedFile.path,prior.savedFile.postCopy])assert.equal(sha(await readFile(p)),prior.savedFile.sha256);
const file='docs/NATIVE_BB38_LOOP_MIXER_G2_PLAY_RANGE_GROUP_20261016.json';
const r={timestamp:new Date().toISOString(),status:'G2_CLIP_PLAY_RANGE_GROUP_STARTED',buildId:prior.buildId,extensionInstanceId:prior.extensionInstanceId,expectedScope:prior.expectedScope,expectedFile:prior.savedFile,sourceTrackId:reopen.sourceTrackId,secondaryTrackId:reopen.secondaryTrackId,context:reopen.importedPattern.notes.data.context,actions:[],cases:[],unknown:false,writesStarted:0,confirmedSemanticWriteRequests:0,dryRuns:0,navigationRequests:0,pendingIndependentWriteCheck:null,noAutomaticRetry:true,automaticRollback:false,fullGoalComplete:false,audioVerified:false,persistenceVerified:false,plan:{risk:'SAFE_TEST_WRITE on own imported Scene1, both tracks muted/disarmed; no launch, audioengine or playback change',fields:['loopEnabled','playStart','playStop','loopStart','loopLength'],protocol:'Read all five public values; one-field dry run and positive write, two independent range samples, two nine-note samples plus empty cell and all neighbors, then freshly planned return. Stop on any uncertain/collateral effect.'}};
const save=()=>writeFile(file,JSON.stringify(r,null,2)+'\n');
await writeFile(file,JSON.stringify(r,null,2)+'\n',{flag:'wx'});
const client=new Client({name:'bb38-loop-mixer-g2-play-range',version:'1'});
const transport=new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp'));
const owned=ownedSession(client,transport),started=Date.now();
async function health(){
  assert.equal(r.unknown,false);
  const h=await fetch('http://127.0.0.1:8875/health',{signal:AbortSignal.timeout(5000)}).then(x=>x.json());
  if(!h.bitwigConnected||!h.buildMatches||h.state?.buildId!==r.buildId||h.state?.extensionInstanceId!==r.extensionInstanceId||h.state?.projectName!==r.expectedScope.project||h.pendingCommands!==0||h.nativeSafety?.quarantined!==false){r.unknown=true;throw Error('HEALTH_IDENTITY_OR_PENDING_STOP');}
}
async function call(name,args={},kind='read'){
  await health();const a={name,args,write:kind==='write',dryRun:kind==='dry',at:new Date().toISOString()};
  r.actions.push(a);
  if(a.write){assert.equal(r.pendingIndependentWriteCheck,null);r.pendingIndependentWriteCheck=name;r.writesStarted++;}
  if(a.dryRun)r.dryRuns++;await save();
  try{
    a.result=(await owned.client.callTool({name,arguments:args},undefined,{timeout:120000})).structuredContent;
    const v=a.result;
    r.unknown=!v||v.executed===null||v.executionUnknown===true||v.guardExecutionUnknown===true||v.getterExecutionUnknown===true||v.executionUncertain===true||v.bindingContextReadEvidence?.executionUnknown===true||(a.write&&v.executed===true&&v.verified!==true);
    if(v?.success!==true&&/UNKNOWN|STALE|SCOPE|IDENTITY/.test(v?.error?.code??''))r.unknown=true;
    if(a.write&&v?.success===false&&v?.executed===false&&v?.executionUnknown===false&&v?.guardExecutionUnknown===false&&v?.nativeCallEvidence?.entered===0&&v?.nativeCallEvidence?.untrackedMutationPossible===false)r.pendingIndependentWriteCheck=null;
    if(r.unknown)throw Error('UNKNOWN_STOP_NO_FOLLOWUP');
    assert.equal(v.success,true,v.error?.code);
    if(a.dryRun){assert.ok(['DRY_RUN','DRY_RUN_VALIDATED'].includes(v.state));assert.equal(v.executed,false);}
    else assert.equal(v.verified,true,v.error?.code);
    if(a.write){assert.equal(v.executed,true,'NOOP does not verify a positive setter');r.confirmedSemanticWriteRequests++;}
    return v;
  }catch(e){if(!a.result){r.unknown=true;a.responseLost=true;}throw e;}finally{await save();}
}
const raw=path=>call('bitwig_api_read',{path}),read=async path=>(await raw(path)).value;
const guards={'application.projectName':r.expectedScope.project,'project.getRootTrackGroup.channelId':r.expectedScope.projectRootId,'tracks.2.channelId':r.sourceTrackId,'tracks.3.channelId':r.secondaryTrackId,'tracks.2.mute':true,'tracks.2.arm':false,'tracks.3.mute':true,'cursorTrack.channelId':r.secondaryTrackId,'launcherSelection.track.channelId':r.secondaryTrackId,'launcherSelection.slot.sceneIndex':1,'launcherSelection.slot.name':'MCP-G5-nine-cell-20261015','transport.isPlaying':false,'transport.isArrangerRecordEnabled':false,'transport.isArrangerAutomationWriteEnabled':false,'transport.isClipLauncherAutomationWriteEnabled':false};
async function guard(disarmed=true){
  for(const[path,wanted]of Object.entries(guards)){const actual=await read(path);if(actual!==wanted){r.unknown=true;throw Error('GUARD_IDENTITY_OR_STATE_MISMATCH '+path);}}
  if(disarmed)assert.equal(await read('tracks.3.arm'),false);
  for(const p of [r.expectedFile.path,r.expectedFile.postCopy])assert.equal(sha(await readFile(p)),r.expectedFile.sha256);
}
const props=({selected,requestedCell,...n})=>n;
const coordinates=reopen.importedPattern.notes.data.cells.map(c=>c.requestedCell??{step:c.step,pitch:c.pitch});
function equalNotes(actual,expected){
  assert.equal(actual.length,expected.length);
  for(const e of expected){const a=actual.find(n=>n.step===e.step&&n.pitch===e.pitch);assert.ok(a);for(const[k,v]of Object.entries(e)){if(typeof v==='number')assert.ok(Math.abs(a[k]-v)<=1e-5,`${e.step}:${e.pitch}:${k}`);else assert.deepEqual(a[k],v);}}
}
async function notes(){
  const v=await call('bitwig_get_notes',{cursor:'selection',context:r.context,channel:0,cells:[...coordinates,{step:15,pitch:61}]});
  assert.equal(v.data.context,r.context,'No silent context replacement');
  assert.equal(v.data.cells.length,10);assert.equal(v.data.cells.at(-1).state,'Empty');
  return v.data.cells.slice(0,9).map(props);
}
async function slots(){
  const out={};for(const id of [r.sourceTrackId,r.secondaryTrackId]){const v=await call('bitwig_list_clips',{track:{id},offset:0,limit:16});assert.equal(v.complete,true);out[id]=v.items.map(({isSelected,...s})=>s);}return out;
}
const range=()=>call('bitwig_clip_play_range',{expectedScope:r.expectedScope,request:{action:'read',cursor:'selection',context:r.context}});
const loopProps=a=>({startBeats:a.startBeats,durationBeats:a.durationBeats,enabled:a.enabled});
async function neighbors(wantedRange){
  await guard();equalNotes(await notes(),r.notesBefore);equalNotes(await notes(),r.notesBefore);
  assert.deepEqual((await range()).values,wantedRange);
  assert.deepEqual(await slots(),r.slotsBefore);
  assert.deepEqual(loopProps((await call('bitwig_get_arranger_loop')).actual),r.loopBefore);
  const meter=(await call('bitwig_get_time_signature')).actual;
  for(const key of ['text','numerator','denominator','ticks'])assert.deepEqual(meter[key],r.signatureBefore[key]);
  for(const[path,wanted]of Object.entries(reopen.persistedMixerValues)){const v=await call('bitwig_get_ranged_value',{path});assert.ok(Math.abs(v.data.normalized-wanted.normalized)<=1e-6);assert.ok(Math.abs(v.data.raw-wanted.raw)<=1e-6);assert.equal(v.data.display,wanted.display);}
  assert.equal(await read('transport.getPosition'),r.positionBefore);
  assert.equal(await read('transport.playPosition'),r.positionBefore);
}
async function rangeCase(field,current,wanted,id){
  const expected={...r.rangeBefore,[field]:current},desired={...r.rangeBefore,[field]:wanted};
  await neighbors(expected);let fresh=await range();assert.deepEqual(fresh.values,expected);
  const args={expectedScope:r.expectedScope,request:{action:'update',cursor:'selection',context:r.context,expectedCurrent:fresh.values,changes:{[field]:wanted},confirm:true}};
  await call('bitwig_clip_play_range',{...args,request:{...args.request,dryRun:true}},'dry');
  r.cases.push({group:'G2',id:id+'_dry',name:'bitwig_clip_play_range',actionIndex:r.actions.length-1,status:'PASS_PARTIAL',setterExecuted:false});
  assert.deepEqual((await range()).values,expected);
  await neighbors(expected);fresh=await range();assert.deepEqual(fresh.values,expected);args.request.expectedCurrent=fresh.values;
  await call('bitwig_clip_play_range',args,'write');const index=r.actions.length-1;
  for(let pass=0;pass<2;pass++)assert.deepEqual((await range()).values,desired);
  await neighbors(desired);
  r.pendingIndependentWriteCheck=null;
  r.cases.push({group:'G2',id,name:'bitwig_clip_play_range',field,requested:wanted,actionIndex:index,status:'PASS_PARTIAL',independentTwoRangeReads:true,twoNineNoteSamplesAndEmptyNeighborVerified:true,otherRangeFieldsSlotsMixerLoopMeterPositionPreserved:true,audioVerified:false});
  await save();
}
try{
  await client.connect(transport);await guard(false);
  assert.equal(await read('project.isModified'),false);
  r.notesBefore=await notes();equalNotes(r.notesBefore,reopen.importedPattern.notes.data.cells.map(props));
  r.slotsBefore=await slots();r.rangeBefore=(await range()).values;
  r.loopBefore=loopProps((await call('bitwig_get_arranger_loop')).actual);
  r.signatureBefore=(await call('bitwig_get_time_signature')).actual;
  r.positionBefore=await read('transport.getPosition');assert.equal(await read('transport.playPosition'),r.positionBefore);
  r.armBefore=await read('tracks.3.arm');
  if(r.armBefore===true){
    const preconditions=[];for(const[path,value]of Object.entries({...guards,'tracks.3.arm':true})){const x=await raw(path);assert.deepEqual(x.value,value);preconditions.push({path,value,context:x.context,observedRevision:x.observedRevision});}
    await call('bitwig_api_set_value',{path:'tracks.3.arm',value:false,expectedCurrent:true,expectedExtensionInstanceId:r.extensionInstanceId,preconditions},'write');const index=r.actions.length-1;
    assert.equal(await read('tracks.3.arm'),false);assert.equal(await read('tracks.3.arm'),false);await guard();
    r.pendingIndependentWriteCheck=null;r.cases.push({group:'G1',id:'explicit_secondary_disarm_before_clip_range',name:'bitwig_api_set_value',actionIndex:index,status:'PASS_PARTIAL',independentTwoReadsVerified:true});
  }
  await neighbors(r.rangeBefore);
  for(const field of r.plan.fields){
    const baseline=r.rangeBefore[field];
    const target=field==='loopEnabled'?!baseline:baseline+(field==='playStop'||field==='loopLength'?1:.25);
    if(typeof baseline==='number'&&(baseline<0||field==='playStart'&&r.rangeBefore.playStop>=0&&target>=r.rangeBefore.playStop)){
      r.cases.push({group:'G2',id:field+'_not_written',name:'bitwig_clip_play_range',status:'BLOCKED_PREREQUISITE',reason:'No nonnegative ordered one-field target proven from public values; no setter sent.'});await save();continue;
    }
    await rangeCase(field,baseline,target,field+'_positive');
    await rangeCase(field,target,baseline,field+'_planned_return');
  }
  await neighbors(r.rangeBefore);r.allRangeValuesReturned=true;r.allNineOriginalPublicFieldsReturned=true;
  r.projectModifiedAfter=await read('project.isModified');r.fileHashStable=sha(await readFile(r.expectedFile.path))===r.expectedFile.sha256;
  r.status='G2_CLIP_PLAY_RANGE_POSITIVE_CASES_AND_PLANNED_RETURNS_NATIVE_VERIFIED';
}catch(e){
  if(r.pendingIndependentWriteCheck)r.unknown=true;
  r.status=r.unknown?'UNKNOWN_PARTIAL_EFFECT_STOPPED':'G2_PLAY_RANGE_KNOWN_STOP';r.error={message:e.message};process.exitCode=1;
}finally{
  if(r.unknown){await client.close();r.session={ownSessionTerminated:false,unknownStopPreserved:true};}else r.session=await owned.close();
  r.finishedAt=new Date().toISOString();r.elapsedMs=Date.now()-started;await save();
  console.log(JSON.stringify({status:r.status,actions:r.actions.length,writes:r.writesStarted,confirmedWrites:r.confirmedSemanticWriteRequests,dryRuns:r.dryRuns,unknown:r.unknown,error:r.error,pending:r.pendingIndependentWriteCheck,session:r.session}));
}
