import {readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
import {z} from '../release-candidates/note-preflight-evidence-20261010/node_modules/zod/index.js';
import {clipPlaybackSettingsSetSchema} from '../release-candidates/note-preflight-evidence-20261010/src/clip-playback-settings-schema.mjs';
import {performanceMixSetSchema} from '../release-candidates/note-preflight-evidence-20261010/src/performance-mix.mjs';
import {metronomeSettingsSchema} from '../release-candidates/note-preflight-evidence-20261010/src/transport-preferences.mjs';
import {Client} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import {StreamableHTTPClientTransport} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/streamableHttp.js';
import {ownedSession} from '../release-candidates/note-preflight-evidence-20261010/scripts/owned-session.mjs';
import {classifyNativeReceipt,verifySingleImmediateRangedSetter} from './ranged-native-receipt-guard-20261016.mjs';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,'')),sha=b=>createHash('sha256').update(b).digest('hex');
const prep=await json('docs/CONTEXT_REGRESSION_READY_SCOPE_20261016.json');const persisted=await json('docs/NATIVE_CONTEXT_PERSISTENCE_AFTER_SAVE_20261016.json'),g3=await json('docs/NATIVE_CONTEXT_G3_VELOCITY_DURATION_GROUP_20261016.json');assert.equal(g3.unknown,false);assert.equal(g3.pendingIndependentWriteCheck,null);assert.equal(g3.allNineOriginalPublicFieldsReturned,true);assert.equal(g3.session.ownSessionTerminated,true);prep.file=persisted.file;prep.sourceBackup={path:persisted.file.postCopy,sha256:persisted.file.sha256};
const startup=await json('docs/CONTEXT_REGRESSION_NATIVE_STARTUP_20261016.json');
const expectedScope={project:prep.expectedProject,projectRootId:prep.expectedRootId,buildId:prep.buildId,extensionInstanceId:startup.extensionInstanceId};
const names={accent:{read:'bitwig_get_clip_playback_settings',write:'bitwig_set_clip_playback_setting'},performance:{read:'bitwig_get_performance_mix',write:'bitwig_configure_performance_mix'},metronome:{read:'bitwig_get_metronome_settings',write:'bitwig_configure_metronome'}};
const schemas={accent:z.object(clipPlaybackSettingsSetSchema).strict(),performance:z.object(performanceMixSetSchema).strict(),metronome:z.object(metronomeSettingsSchema).strict()};
function setterArgs(kind,state,current,wanted){
  if(kind==='accent')return {cursor:'selection',context:state.context,setting:{property:'accentNormalized',value:wanted,expectedCurrent:current},confirm:true,allowUnverifiedAudibleImpact:true};
  return {expectedScope,context:state.context,expectedCurrent:{...state.values},changes:{[kind==='performance'?'crossfadeNormalized':'volumeNormalized']:wanted},confirm:true,[kind==='performance'?'acknowledgePerformanceMixChange':'acknowledgeTransportPreferencesChange']:true};
}
if(process.argv.includes('--plan-only')){
  const schemaCases=[];
  for(const kind of Object.keys(names))for(const[leg,current,wanted]of [['positive',.5,.625],['fresh_planned_return',.625,.5]]){
    const state={context:sha('SCHEMA_ONLY_FRESH_NATIVE_CONTEXT_REQUIRED'),values:kind==='performance'?{crossfadeNormalized:current,fillActive:false}:{metronomeEnabled:false,tickPlayback:false,audibleDuringPreRoll:false,volumeNormalized:current}};
    const args=setterArgs(kind,state,current,wanted);
    for(const dryRun of [true,false]){schemas[kind].parse({...args,dryRun});schemaCases.push({kind,leg,dryRun,name:names[kind].write,schemaValid:true});}
  }
  const result={timestamp:new Date().toISOString(),status:'THREE_REPAIRED_RANGED_PATH_NATIVE_PLAN_SCHEMA_VALIDATED_OFFLINE',buildId:prep.buildId,extensionInstanceId:startup.extensionInstanceId,expectedScope,schemaCases,nativeCalls:0,nativeWrites:0,baselineRequired:'docs/NATIVE_CONTEXT_SAVED_REOPENED_20261016.json',requiredBaselineProofs:['fresh build/instance/project/root/track IDs','four clip contents and all nine imported note fields','both track mutes and explicit secondary disarm if needed','both position getters and loop/time signature/mixer values','matching saved own TEST and immutable backup SHA256'],singleSetterApiRequired:'SettableRangedValue.setImmediately(double)',nativeFunctionalityVerified:false,audioVerified:false,fullBuildPerformed:false,fullGoalComplete:false};
  await writeFile('docs/RANGED_REPAIRED_GROUP_OFFLINE_PLAN_20261016.json',JSON.stringify(result,null,2)+'\n',{flag:'wx'});
  console.log(JSON.stringify({status:result.status,schemaCases:schemaCases.length,nativeCalls:0}));
  process.exit(0);
}

const baseline=await json('docs/NATIVE_CONTEXT_SAVED_REOPENED_20261016.json');
assert.equal(baseline.unknown,false);assert.equal(baseline.session.ownSessionTerminated,true);assert.equal(baseline.session.unresolvedRequests,0);
assert.equal(baseline.allNineImportedPublicFieldsVerified,true);assert.equal(baseline.loopMixerSignaturePositionVerified,true);
assert.equal(baseline.extensionInstanceId,startup.extensionInstanceId);assert.deepEqual(baseline.expectedScope,expectedScope);
for(const p of [prep.file.path,prep.sourceBackup.path])assert.equal(sha(await readFile(p)),prep.file.sha256);
const file='docs/NATIVE_CONTEXT_RANGED_THREE_PATH_REGRESSION_20261016.json';
const r={timestamp:new Date().toISOString(),status:'THREE_REPAIRED_RANGED_PATH_NATIVE_GROUP_STARTED',buildId:prep.buildId,extensionInstanceId:startup.extensionInstanceId,expectedScope,expectedFile:prep.file,sourceBackup:prep.sourceBackup,sourceTrackId:prep.sourceTrackId,secondaryTrackId:prep.secondaryTrackId,context:g3.context,actions:[],cases:[],unknown:false,pendingIndependentWriteCheck:null,writesStarted:0,confirmedSemanticWriteRequests:0,dryRuns:0,navigationRequests:0,noAutomaticRetry:true,automaticRollback:false,audioVerified:false,persistenceVerified:false,fullGoalComplete:false};
const save=()=>writeFile(file,JSON.stringify(r,null,2)+'\n');await writeFile(file,JSON.stringify(r,null,2)+'\n',{flag:'wx'});
const client=new Client({name:'repaired-ranged-three-path-native-regression',version:'1'}),transport=new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp')),owned=ownedSession(client,transport),started=Date.now();
async function health(){
  assert.equal(r.unknown,false);const h=await fetch('http://127.0.0.1:8875/health',{signal:AbortSignal.timeout(5000)}).then(x=>x.json());
  if(!h.bitwigConnected||h.state?.projectName!==expectedScope.project||h.state?.buildId!==r.buildId||h.state?.extensionInstanceId!==r.extensionInstanceId||h.pendingCommands!==0||h.nativeSafety?.quarantined!==false){r.unknown=true;throw Error('HEALTH_IDENTITY_OR_PENDING_STOP');}
}
async function call(name,args={},kind='read'){
  await health();const a={name,args,write:kind==='write',dryRun:kind==='dry',at:new Date().toISOString()};r.actions.push(a);
  if(a.write){assert.equal(r.pendingIndependentWriteCheck,null);r.pendingIndependentWriteCheck=name;r.writesStarted++;}if(a.dryRun)r.dryRuns++;await save();
  try{
    a.result=(await owned.client.callTool({name,arguments:args},undefined,{timeout:120000})).structuredContent;
    const decision=classifyNativeReceipt(a.result,{write:a.write,dryRun:a.dryRun});
    if(decision.unknown)r.unknown=true;
    if(decision.zeroEffect&&a.write)r.pendingIndependentWriteCheck=null;
    if(decision.stop)throw Error(decision.reason);
    return a.result;
  }catch(e){if(!a.result){r.unknown=true;a.responseLost=true;}throw e;}finally{await save();}
}
const raw=path=>call('bitwig_api_read',{path}),read=async path=>(await raw(path)).value;
const guards={'application.projectName':expectedScope.project,'project.getRootTrackGroup.channelId':expectedScope.projectRootId,'tracks.2.channelId':r.sourceTrackId,'tracks.3.channelId':r.secondaryTrackId,'application.hasActiveEngine':false,'tracks.2.mute':true,'tracks.2.arm':false,'tracks.3.mute':true,'cursorTrack.channelId':r.secondaryTrackId,'launcherSelection.track.channelId':r.secondaryTrackId,'launcherSelection.slot.sceneIndex':1,'launcherSelection.slot.name':'MCP-G5-nine-cell-20261015','transport.isPlaying':false,'transport.isArrangerRecordEnabled':false,'transport.isArrangerAutomationWriteEnabled':false,'transport.isClipLauncherAutomationWriteEnabled':false};
async function guard(disarmed=true){for(const[path,wanted]of Object.entries(guards)){const actual=await read(path);if(actual!==wanted){r.unknown=true;throw Error('GUARD_IDENTITY_OR_STATE_MISMATCH '+path);}}if(disarmed)assert.equal(await read('tracks.3.arm'),false);for(const p of [r.expectedFile.path,r.sourceBackup.path])assert.equal(sha(await readFile(p)),r.expectedFile.sha256);}
const props=({selected,requestedCell,...p})=>p;
const originalNotes=baseline.importedPattern.notes.data.cells.map(props),coords=originalNotes.map(n=>({step:n.step,pitch:n.pitch}));
async function notes(){const v=await call('bitwig_get_notes',{cursor:'selection',context:r.context,channel:0,cells:[...coords,{step:15,pitch:61}]});assert.equal(v.data.context,r.context);assert.equal(v.data.cells.length,10);assert.equal(v.data.cells.at(-1).state,'Empty');for(const wanted of originalNotes){const actual=v.data.cells.find(n=>n.step===wanted.step&&n.pitch===wanted.pitch);assert.ok(actual);for(const[k,value]of Object.entries(wanted)){if(typeof value==='number')assert.ok(Math.abs(actual[k]-value)<=1e-5,`${wanted.step}:${wanted.pitch}:${k}`);else assert.deepEqual(actual[k],value);}}}
async function slots(){const out={};for(const id of [r.sourceTrackId,r.secondaryTrackId]){const v=await call('bitwig_list_clips',{track:{id},offset:0,limit:16});assert.equal(v.complete,true);out[id]=v.items.map(({isSelected,...s})=>s);}return out;}
async function state(kind){const v=await call(names[kind].read,kind==='accent'?{cursor:'selection'}:{});assert.ok(v.actual?.context);return v.actual;}
function values(kind,s){return kind==='accent'?s.settings:s.values;}
const loopProps=a=>({startBeats:a.startBeats,durationBeats:a.durationBeats,enabled:a.enabled});
async function neighbors(){
  await guard();await notes();await notes();assert.deepEqual(await slots(),r.slotsBefore);
  for(const kind of Object.keys(names)){const current=await state(kind);assert.deepEqual(values(kind,current),r.expectedValues[kind]);if(kind==='metronome')assert.deepEqual(current.companionValues,r.recordingCompanionBefore);}
  for(const[path,wanted]of Object.entries(baseline.persistedMixerValues)){const v=await call('bitwig_get_ranged_value',{path});assert.ok(Math.abs(v.data.normalized-wanted.normalized)<=1e-6);assert.ok(Math.abs(v.data.raw-wanted.raw)<=1e-6);assert.equal(v.data.display,wanted.display);}
  assert.deepEqual(loopProps((await call('bitwig_get_arranger_loop')).actual),r.loopBefore);
  const signature=(await call('bitwig_get_time_signature')).actual;for(const k of ['text','numerator','denominator','ticks'])assert.deepEqual(signature[k],r.signatureBefore[k]);
  assert.equal(await read('transport.getPosition'),baseline.positionBaseline.position);assert.equal(await read('transport.playPosition'),baseline.positionBaseline.playPosition);
}
async function setterCase(kind,field,current,wanted,id){
  await neighbors();let before=await state(kind);assert.equal(values(kind,before)[field],current);
  let args=setterArgs(kind,before,current,wanted);schemas[kind].parse({...args,dryRun:true});
  await call(names[kind].write,{...args,dryRun:true},'dry');r.cases.push({group:kind==='accent'?'G2':'G5',id:id+'_dry',name:names[kind].write,actionIndex:r.actions.length-1,status:'PASS_PARTIAL',setterExecuted:false});
  assert.deepEqual(values(kind,await state(kind)),r.expectedValues[kind]);await neighbors();
  before=await state(kind);assert.equal(values(kind,before)[field],current);args=setterArgs(kind,before,current,wanted);schemas[kind].parse(args);
  const out=await call(names[kind].write,args,'write'),actionIndex=r.actions.length-1;
  assert.equal(verifySingleImmediateRangedSetter(out),true,'Single immediate setter and later native getter frames required');
  const desired={...r.expectedValues[kind],[field]:wanted};
  for(let i=0;i<2;i++)assert.deepEqual(values(kind,await state(kind)),desired);
  r.expectedValues[kind]=desired;await neighbors();r.pendingIndependentWriteCheck=null;r.confirmedSemanticWriteRequests++;
  r.cases.push({group:kind==='accent'?'G2':'G5',id,name:names[kind].write,field,requested:wanted,actionIndex,status:'PASS_PARTIAL',singleImmediateSetterNativeEvidence:true,twoIndependentStateReads:true,twoNineNoteSamplesAndNeighborsVerified:true,audioVerified:false});await save();
}
try{
  await client.connect(transport);await guard(false);r.projectModifiedBefore=await read('project.isModified');assert.equal(r.projectModifiedBefore,g3.isModifiedAfter);
  await notes();r.slotsBefore=await slots();r.initialValues={};r.expectedValues={};
  for(const kind of Object.keys(names)){const s=await state(kind);r.initialValues[kind]={...values(kind,s)};r.expectedValues[kind]={...values(kind,s)};if(kind==='metronome')r.recordingCompanionBefore=s.companionValues;}
  r.loopBefore=loopProps((await call('bitwig_get_arranger_loop')).actual);r.signatureBefore=(await call('bitwig_get_time_signature')).actual;
  r.armBefore=await read('tracks.3.arm');if(r.armBefore===true){
    const preconditions=[];for(const[path,value]of Object.entries({...guards,'tracks.3.arm':true})){const x=await raw(path);assert.deepEqual(x.value,value);preconditions.push({path,value,context:x.context,observedRevision:x.observedRevision});}
    await call('bitwig_api_set_value',{path:'tracks.3.arm',value:false,expectedCurrent:true,expectedExtensionInstanceId:r.extensionInstanceId,preconditions},'write');const actionIndex=r.actions.length-1;
    assert.equal(await read('tracks.3.arm'),false);assert.equal(await read('tracks.3.arm'),false);await guard();r.pendingIndependentWriteCheck=null;r.confirmedSemanticWriteRequests++;
    r.cases.push({group:'G1',id:'explicit_own_secondary_disarm',name:'bitwig_api_set_value',actionIndex,status:'PASS_PARTIAL',twoIndependentReads:true});
  }
  await neighbors();
  for(const[kind,field]of [['accent','accentNormalized'],['performance','crossfadeNormalized'],['metronome','volumeNormalized']]){
    if(kind==='metronome'&&r.initialValues.metronome.metronomeEnabled!==false){r.cases.push({group:'G5',id:'metronome_volume_write_deferred_enabled_prerequisite',name:names[kind].write,status:'BLOCKED_PREREQUISITE',reason:'No metronome enable/disable change is part of this group.'});continue;}
    const current=r.initialValues[kind][field];assert.equal(typeof current,'number');assert.ok(current>=0&&current<=1);
    const wanted=current<=.875?current+.125:current-.125;
    await setterCase(kind,field,current,wanted,kind+'_positive');await setterCase(kind,field,wanted,current,kind+'_fresh_planned_return');
  }
  await neighbors();assert.deepEqual(r.expectedValues,r.initialValues);r.allRangedValuesReturned=true;r.allNineOriginalPublicFieldsReturned=true;r.projectModifiedAfter=await read('project.isModified');r.status='REPAIRED_RANGED_SETTERS_AND_FRESH_PLANNED_RETURNS_NATIVE_VERIFIED';
}catch(e){if(r.pendingIndependentWriteCheck)r.unknown=true;r.status=r.unknown?'UNKNOWN_PARTIAL_EFFECT_STOPPED':'RANGED_GROUP_KNOWN_STOP';r.error={message:e.message};process.exitCode=1;}
finally{if(r.unknown){await client.close();r.session={ownSessionTerminated:false,unknownStopPreserved:true};}else r.session=await owned.close();r.finishedAt=new Date().toISOString();r.elapsedMs=Date.now()-started;await save();console.log(JSON.stringify({status:r.status,actions:r.actions.length,writes:r.writesStarted,confirmedWrites:r.confirmedSemanticWriteRequests,dryRuns:r.dryRuns,unknown:r.unknown,pending:r.pendingIndependentWriteCheck,error:r.error,session:r.session}));}
