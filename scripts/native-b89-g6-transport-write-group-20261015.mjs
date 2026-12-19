import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {Client} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import {StreamableHTTPClientTransport} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/streamableHttp.js';
import {ownedSession} from '../release-candidates/note-preflight-evidence-20261010/scripts/owned-session.mjs';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const sha=b=>createHash('sha256').update(b).digest('hex');
const prior=await json('docs/G5_SEND_GUARD_PERSISTED_WRITE_CURRENT_CHECKPOINT_20261015.json');
const proof=await json('docs/G5_SEND_GUARD_FULL_BUILD_READBACK_20261015.json');
const reopen=await json('docs/NATIVE_G5_SEND_GUARD_SAVED_REOPENED_CONTENTS_20261015.json');
assert.equal(reopen.unknown,false);assert.equal(reopen.session.unresolvedRequests,0);
for(const p of [prior.project.path,prior.project.postCopy])assert.equal(sha(await readFile(p)),prior.project.sha256);
assert.equal(sha(await readFile(proof.installed.path)),proof.archiveSha256);
for(const p of proof.protectedFiles)assert.equal(sha(await readFile(p.path)),p.sha256);
const file='docs/NATIVE_B89_G6_TRANSPORT_WRITE_GROUP_20261015.json';
const r={timestamp:new Date().toISOString(),status:'G6_SCOPED_TRANSPORT_GROUP_STARTED',buildId:prior.buildId,extensionInstanceId:prior.extensionInstanceId,expectedScope:reopen.expectedScope,expectedFile:prior.project,actions:[],cases:[],unknown:false,writesStarted:0,confirmedSemanticWriteRequests:0,dryRuns:0,navigationRequests:0,pendingIndependentWriteCheck:null,noAutomaticRetry:true,automaticRollback:false,fullGoalComplete:false,audioVerified:false,persistenceVerified:false,plan:{timeSignature:'4/4 -> 3/4 -> 4/4; ticks unchanged',metronome:'volumeNormalized +0.025 -> original; all booleans and recording preferences unchanged',arrangerLoop:'durationBeats +4 -> original; start/enabled and punch flags unchanged',risk:'SAFE_TEST_WRITE in unique own TEST project; no playback/recording/automation or GUI; planned return only after two independent reads and neighbor audit'}};
const save=()=>writeFile(file,JSON.stringify(r,null,2)+'\n');
await writeFile(file,JSON.stringify(r,null,2)+'\n',{flag:'wx'});
const client=new Client({name:'b89-g6-transport-group',version:'1'});
const transport=new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp'));
const owned=ownedSession(client,transport),started=Date.now();
async function health(){assert.equal(r.unknown,false);const h=await fetch('http://127.0.0.1:8875/health',{signal:AbortSignal.timeout(5000)}).then(x=>x.json());assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,r.buildId);assert.equal(h.state.extensionInstanceId,r.extensionInstanceId);assert.equal(h.state.projectName,r.expectedScope.project);assert.equal(h.pendingCommands,0);if(h.nativeSafety.quarantined){r.unknown=true;throw Error('QUARANTINED_STOP');}return h;}
async function call(name,args={},kind='read'){
 await health();const a={name,args,write:kind==='write',dryRun:kind==='dry',at:new Date().toISOString()};r.actions.push(a);
 if(a.write){assert.equal(r.pendingIndependentWriteCheck,null);r.pendingIndependentWriteCheck=name;r.writesStarted++;}
 if(a.dryRun)r.dryRuns++;await save();
 try{a.result=(await owned.client.callTool({name,arguments:args},undefined,{timeout:120000})).structuredContent;const v=a.result;
 r.unknown=!v||v.executed===null||v.executionUnknown===true||v.guardExecutionUnknown===true||v.getterExecutionUnknown===true||v.executionUncertain===true||v.bindingContextReadEvidence?.executionUnknown===true||v.writesUncertainUntilReload===true||(a.write&&v.executed===true&&v.verified!==true);
 if(r.unknown)throw Error('UNKNOWN_STOP_NO_FOLLOWUP');assert.equal(v.success,true,v.error?.code);
 if(a.dryRun){assert.equal(v.state,'DRY_RUN');assert.equal(v.executed,false);assert.equal(v.nativeCallEvidence.entered,0);}
 else assert.equal(v.verified,true,v.error?.code);
 if(a.write){assert.equal(v.executed,true,'A NOOP is not a positive write test');r.confirmedSemanticWriteRequests++;}
 return v;
 }catch(e){if(!a.result){r.unknown=true;a.responseLost=true;}throw e;}finally{await save();}
}
const read=async path=>(await call('bitwig_api_read',{path})).value;
const wanted={ 'application.projectName':r.expectedScope.project,'project.getRootTrackGroup.channelId':r.expectedScope.projectRootId,'tracks.2.channelId':prior.sourceTrackId,'tracks.3.channelId':prior.secondaryTrackId,'tracks.2.mute':true,'tracks.3.mute':true,'cursorTrack.channelId':prior.secondaryTrackId,'launcherSelection.track.channelId':prior.secondaryTrackId,'launcherSelection.slot.sceneIndex':0,'transport.isPlaying':false,'transport.isArrangerRecordEnabled':false,'transport.isArrangerAutomationWriteEnabled':false,'transport.isClipLauncherAutomationWriteEnabled':false};
async function guard(){for(const [p,v]of Object.entries(wanted))assert.deepEqual(await read(p),v,p);for(const p of [prior.project.path,prior.project.postCopy])assert.equal(sha(await readFile(p)),prior.project.sha256);if(r.initialArms){assert.equal(await read('tracks.2.arm'),r.initialArms.source);assert.equal(await read('tracks.3.arm'),r.initialArms.secondary);}}
const names={meter:'bitwig_get_time_signature',metronome:'bitwig_get_metronome_settings',recording:'bitwig_get_recording_settings',loop:'bitwig_get_arranger_loop'};
const reduced=(key,s)=>key==='meter'?{text:s.text,numerator:s.numerator,denominator:s.denominator,ticks:s.ticks}:key==='loop'?{startBeats:s.startBeats,durationBeats:s.durationBeats,enabled:s.enabled}:s.values;
async function state(key){const v=await call(names[key]);assert.deepEqual(v.actual.expectedScope,r.expectedScope);return v.actual;}
async function notes(){const v=await call('bitwig_get_notes',{cursor:'selection',context:reopen.secondaryTrackPattern.binding.context,channel:0,cells:reopen.secondaryTrackPattern.notes.data.cells.map(c=>c.requestedCell??{step:c.step,pitch:c.pitch})});for(const [i,c]of v.data.cells.entries()){const e=reopen.secondaryTrackPattern.notes.data.cells[i];assert.equal(c.state,e.state);assert.ok(Math.abs(c.velocity-e.velocity)<1e-5);assert.equal(c.duration,e.duration);}return v;}
async function neighbors(changing,expected){await guard();for(const key of Object.keys(names)){const s=await state(key);assert.deepEqual(reduced(key,s),key===changing?expected:r.baselines[key],key+' neighbor');}await notes();for(const [path,id]of [['tracks.2',prior.sourceTrackId],['tracks.3',prior.secondaryTrackId]]){const v=await call('bitwig_get_send_bank',{request:{path,expectedChannelId:id}});const first=v.data.items.find(x=>x.index===0);assert.equal(first.normalized,0);assert.equal(first.enabled,false);assert.equal(first.sendMode,'AUTO');}}
try{
 await client.connect(transport);assert.deepEqual(JSON.parse(JSON.stringify((await client.listTools()).tools)),proof.toolContracts);r.healthBefore=await health();await guard();assert.equal(await read('project.isModified'),false);r.initialArms={source:await read('tracks.2.arm'),secondary:await read('tracks.3.arm')};r.baselines={};for(const key of Object.keys(names))r.baselines[key]=reduced(key,await state(key));await notes();
 assert.deepEqual(r.baselines.meter,{text:'4/4',numerator:4,denominator:4,ticks:16});assert.equal(r.baselines.metronome.metronomeEnabled,false);assert.equal(r.baselines.loop.enabled,false);assert.equal(r.baselines.recording.punchIn,false);assert.equal(r.baselines.recording.punchOut,false);
 const target={meter:{...r.baselines.meter,text:'3/4',numerator:3},metronome:{...r.baselines.metronome,volumeNormalized:r.baselines.metronome.volumeNormalized+0.025},loop:{...r.baselines.loop,durationBeats:r.baselines.loop.durationBeats+4}};
 assert.ok(target.metronome.volumeNormalized<=1);assert.ok(target.loop.startBeats+target.loop.durationBeats<=1000000);
 for(const key of ['meter','metronome','loop']){
  for(const leg of ['change','plannedReturn']){
   await guard();const before=await state(key),current=reduced(key,before),expected=leg==='change'?r.baselines[key]:target[key],desired=leg==='change'?target[key]:r.baselines[key];assert.deepEqual(current,expected);
   const common={expectedScope:r.expectedScope,context:before.context,confirm:true};
   const name=key==='meter'?'bitwig_set_time_signature':key==='metronome'?'bitwig_configure_metronome':'bitwig_set_arranger_loop';
   const args=key==='meter'?{...common,expectedCurrent:current.text,numerator:desired.numerator,denominator:desired.denominator,acknowledgeTimeSignatureChange:true}:key==='metronome'?{...common,expectedCurrent:current,changes:{volumeNormalized:desired.volumeNormalized},acknowledgeTransportPreferencesChange:true}:{...common,expectedCurrent:current,startBeats:desired.startBeats,endBeats:desired.startBeats+desired.durationBeats,enabled:desired.enabled,acknowledgeArrangerLoopChange:true};
   if(leg==='change'){const dry=await call(name,{...args,dryRun:true},'dry');r.cases.push({group:'G6',id:key+'_dry_run',name,actionIndex:r.actions.length-1,status:'PASS_PARTIAL',setterExecuted:false,claimScope:'Native validated dry-run, not positive setter acceptance'});const unchanged=await state(key);assert.deepEqual(reduced(key,unchanged),current);args.context=unchanged.context;}
   await call(name,args,'write');const actionIndex=r.actions.length-1;
   for(let i=0;i<2;i++)assert.deepEqual(reduced(key,await state(key)),desired,'Independent read '+i);
   await neighbors(key,desired);r.pendingIndependentWriteCheck=null;r.cases.push({group:'G6',id:key+'_'+leg,name,actionIndex,status:'PASS_PARTIAL',before:current,requested:desired,independentTwoReadsVerified:true,neighborAuditPassed:true,audioVerified:false,persistenceVerified:false});await save();
  }
 }
 await neighbors(null,null);r.isModifiedAfter=await read('project.isModified');r.fileHashStable=sha(await readFile(prior.project.path))===prior.project.sha256;r.healthAfter=await health();r.status='G6_THREE_TRANSPORT_ROUNDTRIPS_AND_NEIGHBORS_VERIFIED';
}catch(e){if(r.pendingIndependentWriteCheck)r.unknown=true;r.status=r.unknown?'UNKNOWN_PARTIAL_EFFECT_STOPPED':'G6_KNOWN_STOP';r.error={message:e.message};process.exitCode=1;}
finally{if(r.unknown){await client.close();r.session={ownSessionTerminated:false,unknownStopPreserved:true};}else r.session=await owned.close();r.finishedAt=new Date().toISOString();r.elapsedMs=Date.now()-started;await save();console.log(JSON.stringify({status:r.status,actions:r.actions.length,writeRequests:r.writesStarted,confirmedWrites:r.confirmedSemanticWriteRequests,dryRuns:r.dryRuns,unknown:r.unknown,error:r.error,isModifiedAfter:r.isModifiedAfter,session:r.session}));}
