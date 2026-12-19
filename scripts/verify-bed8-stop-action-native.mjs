import assert from 'node:assert/strict';
import {readFile, writeFile} from 'node:fs/promises';
import {resolve, join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';

assert.ok(process.argv[3]===undefined||process.argv[3]==='priming','Unbekannter Belegmodus.');
const priming=process.argv[3]==='priming';
const root=resolve(import.meta.dirname,'..'),file=join(root,priming?'docs/BED8_POSITION_PRIMING_NATIVE_READBACK.json':'docs/BED8_STOP_ACTION_NATIVE_READBACK.json');
const release=JSON.parse(await readFile(join(root,'docs/CURRENT_RELEASE.json'),'utf8'));
execFileSync(process.execPath,[join(root,'scripts/check-current-release.mjs'),join(root,'docs/CURRENT_RELEASE.json')],{windowsHide:true});
assert.equal(release.buildId,'bed8f2faf3eb83465ecfc5c27efe7b1dbf8cb62de36f31bd56f815d875b4126a');
const {ownedSession}=await import(pathToFileURL(join(release.releaseDirectory,'scripts/owned-session.mjs')));
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{};
const client=new Client({name:'bed8-stop-action-native-diagnosis',version:'1'});
const transport=new StreamableHTTPClientTransport(new URL(release.endpoint),{requestInit:{headers}});
const ownedSessionGuard=ownedSession(client,transport);
const prior=JSON.parse(await readFile(join(root,'docs/BED8_UI_POSITION_RESTORE_READBACK.json'),'utf8'));
let report,unknown=false;
const save=()=>writeFile(file,JSON.stringify(report,null,2)+'\n');
const call=async(name,args={})=>{
 assert.equal(unknown,false,'Unbekannter Ausgang: keine weitere Mutation oder automatische Bereinigung.');
 const h=await fetch(new URL('/health',release.endpoint),{headers,signal:AbortSignal.timeout(8000)}).then(r=>r.json());
 assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,release.buildId);
 assert.equal(h.state.extensionInstanceId,prior.extensionInstanceId);assert.equal(h.state.projectName,'New 1');
 let r;
 try{
  const rootRead=(await ownedSessionGuard.client.callTool({name:'bitwig_api_read',arguments:{path:'project.getRootTrackGroup.channelId'}})).structuredContent;
  assert.equal(rootRead.success,true);assert.equal(rootRead.value,prior.projectRootId);
  r=(await ownedSessionGuard.client.callTool({name,arguments:args})).structuredContent;
 }catch(e){unknown=true;throw e;}
 if(r?.executed===null||r?.executionUnknown||r?.executionUncertain||r?.state==='EXECUTION_UNKNOWN')unknown=true;
 report.receipts.push({timestamp:new Date().toISOString(),name,args,result:r});await save();
 assert.equal(unknown,false,'Unbekannter Requestausgang.');return r;
};
const ok=r=>{assert.equal(r.success,true,r.error?.code??r.state);assert.equal(r.verified,true);return r;};
const read=async path=>ok(await call('bitwig_api_read',{path}));
const flags=['isPlaying','isPlaybackQueued','isRecording','isRecordingQueued','isStopQueued'];
const inactive=s=>!flags.some(k=>s[k]);
const snapshotPositions=async()=>{const out={};for(const p of ['transport.getPosition','transport.playPosition','transport.playStartPosition','transport.isPlaying'])out[p]=(await read(p)).value;return out;};
const simplify=t=>Object.fromEntries(['id','name','type','volume','pan','mute','solo','arm'].map(k=>[k,t[k]]));
try{
 await client.connect(transport);
 const mode=process.argv[2];
 if(mode==='prepare'){
  assert.equal(await readFile(file).then(()=>true,()=>false),false,'Vorhandenen Beleg nicht überschreiben.');
  report={timestamp:new Date().toISOString(),status:'PREPARING',buildId:release.buildId,extensionInstanceId:prior.extensionInstanceId,projectRootId:prior.projectRootId,receipts:[],fullGoalComplete:false};await save();
  report.baseline=ok(await call('bitwig_list_tracks'));report.selection=ok(await call('bitwig_get_track_selection'));report.positions=await snapshotPositions();
  assert.equal(report.positions['transport.isPlaying'],false);for(const p of ['transport.getPosition','transport.playPosition','transport.playStartPosition'])assert.equal(report.positions[p],0);
  for(const p of ['transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled'])assert.equal((await read(p)).value,false);
  report.launcherBefore=ok(await call('bitwig_get_scene_playback'));assert.ok(Object.values(report.launcherBefore.clips).flat().every(inactive));
  report.actions=ok(await call('bitwig_list_actions')).data.filter(a=>a.id==='Stop Transport');assert.equal(report.actions.length,1);
  assert.ok(!report.baseline.tracks.some(t=>t.name==='Bass'));
  report.create=await call('bitwig_create_track',{type:'instrument',name:'Bass',position:-1,confirm:true});
  assert.equal(report.create.executed===null,false);assert.equal(report.create.success,true);
  const after=ok(await call('bitwig_list_tracks')),added=after.tracks.filter(t=>!report.baseline.tracks.some(b=>b.id===t.id));
  assert.equal(added.length,1);assert.equal(after.count,report.baseline.count+1);assert.equal(added[0].name,'Bass');assert.equal(added[0].type,'Instrument');
  report.own={id:added[0].id,name:'Bass',type:'Instrument'};await save();
  for(const [property,value]of [['mute',true],['arm',false]])ok(await call('bitwig_set_track_property',{track:{id:report.own.id},property,value}));
  report.clipCreate=ok(await call('bitwig_create_note_clip',{track:{id:report.own.id},sceneIndex:0,lengthBeats:4,confirm:true}));
  report.slots=ok(await call('bitwig_list_clips',{track:{id:report.own.id}}));assert.equal(report.slots.items[0].hasContent,true);
  report.status='PREPARED';await save();
 }else{
  report=JSON.parse(await readFile(file,'utf8'));assert.equal(report.extensionInstanceId,prior.extensionInstanceId);
  if(mode==='run'||mode==='prime'){
   assert.equal(mode==='prime',priming,'Priming benötigt separaten Beleg.');
   assert.equal(report.status,'PREPARED');const track={id:report.own.id};
   const ownTrack=ok(await call('bitwig_get_track',{track})).track;assert.equal(ownTrack.mute,true);assert.equal(ownTrack.arm,false);assert.equal(ownTrack.name,report.own.name);
   const before=ok(await call('bitwig_get_scene_playback'));assert.ok(Object.values(before.clips).flat().every(inactive));assert.equal(before.playback.isPlaying,false);
   report.launch=ok(await call('bitwig_launch_clip',{track,sceneIndex:0}));
   const playing=ok(await call('bitwig_get_scene_playback'));assert.equal(playing.clips[track.id][0].isPlaying,true);
   for(const original of report.baseline.tracks)assert.ok(playing.clips[original.id].every(inactive));
   report.clipStop=ok(await call('bitwig_control_clip',{track,sceneIndex:0,action:'stop',expectedName:report.slots.items[0].name,confirm:true}));
   report.transportStop=ok(await call('bitwig_transport',{action:'stop'}));
   report.afterControllerStop=await snapshotPositions();assert.equal(report.afterControllerStop['transport.isPlaying'],false);assert.ok(report.afterControllerStop['transport.playPosition']>0,'Probe benötigt tatsächliche Position nach 0.');
   const preconditions=[];for(const path of ['project.getRootTrackGroup.channelId','transport.isPlaying','transport.playStartPosition','transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled']){const r=await read(path);preconditions.push({path,value:r.value,context:r.context});}
   if(priming){
    assert.equal(report.afterControllerStop['transport.playStartPosition'],0);
    const current=await read('transport.playPosition'),start=await read('transport.playStartPosition');
    report.primingSet=ok(await call('bitwig_api_set_value',{path:'transport.playStartPosition',value:current.value,expectedCurrent:start.value,expectedExtensionInstanceId:prior.extensionInstanceId,preconditions}));
    report.afterPriming=await snapshotPositions();assert.equal(report.afterPriming['transport.playStartPosition'],current.value);assert.equal(report.afterPriming['transport.isPlaying'],false);
    report.positionSet=ok(await call('bitwig_transport',{action:'position',value:0}));
   }else{
    report.stopAction=await call('bitwig_invoke_action',{actionId:'Stop Transport',confirm:true,preconditions});
    assert.equal(report.stopAction.executed,true);assert.equal(report.stopAction.success,false);assert.equal(report.stopAction.verified,false);assert.equal(report.stopAction.state,'COMMAND_EXECUTED');
   }
   const passes=priming?'afterPositionSet':'afterAction';report[passes]=[];
   for(let pass=0;pass<2;pass++){const actual=await snapshotPositions();report[passes].push(actual);await save();for(const p of ['transport.getPosition','transport.playPosition','transport.playStartPosition'])assert.equal(actual[p],0);assert.equal(actual['transport.isPlaying'],false);}
   if(priming){report.positionPrimingEffectIndependentlyVerified=true;report.status='POSITION_PRIMING_EFFECT_PASS';}else{report.actionPositionEffectIndependentlyVerified=true;report.status='STOP_ACTION_POSITION_EFFECT_PASS';}await save();
  }else if(mode==='cleanup'){
   assert.equal((await read('transport.isPlaying')).value,false);
   const state=ok(await call('bitwig_get_scene_playback'));assert.ok(Object.values(state.clips).flat().every(inactive));
   const tracks=ok(await call('bitwig_list_tracks'));
   if(tracks.tracks.some(t=>t.id===report.own.id)){
    const t=ok(await call('bitwig_get_track',{track:{id:report.own.id}})).track;assert.equal(t.name,report.own.name);assert.equal(t.type,report.own.type);assert.equal(t.mute,true);assert.equal(t.arm,false);
    const inspected=ok(await call('bitwig_api_inspect',{path:t.handle}));
    report.delete=await call('bitwig_api_invoke',{path:t.handle,method:'deleteObject',context:inspected.data.context,confirm:true,preconditions:[{path:t.handle+'.channelId',value:report.own.id},{path:t.handle+'.name',value:report.own.name},{path:t.handle+'.exists',value:true}]});assert.equal(report.delete.executed,true);
   }
   const after=ok(await call('bitwig_list_tracks'));assert.ok(!after.tracks.some(t=>t.id===report.own.id));report.ownTrackAbsent=true;
   for(const original of report.baseline.tracks){const t=ok(await call('bitwig_get_track',{track:{id:original.id}})).track;if(t.arm!==original.arm){assert.equal(t.arm,false);assert.equal(original.arm,true);ok(await call('bitwig_set_track_property',{track:{id:original.id},property:'arm',value:true}));}}
   for(const [mode,key]of [['editor','editorTrackIds'],['mixer','mixerTrackIds']]){const selected=ok(await call('bitwig_get_track_selection'));if(JSON.stringify(selected[key])!==JSON.stringify(report.selection[key])){assert.equal(report.selection[key].length,1);assert.ok(selected[key].length<=1);const t=[...report.baseline.tracks,report.baseline.master].find(t=>t.id===report.selection[key][0]);assert.ok(t);ok(await call('bitwig_select_track',{track:{id:t.id},expectedName:t.name,mode,confirm:true}));}}
   const final=ok(await call('bitwig_list_tracks')),selected=ok(await call('bitwig_get_track_selection'));assert.deepEqual(final.tracks.map(simplify),report.baseline.tracks.map(simplify));assert.deepEqual(simplify(final.master),simplify(report.baseline.master));for(const k of ['primaryTrackId','editorTrackIds','mixerTrackIds'])assert.deepEqual(selected[k],report.selection[k]);
   report.finalPositionPasses=[];for(let pass=0;pass<2;pass++){report.finalPositions=await snapshotPositions();report.finalPositionPasses.push(report.finalPositions);assert.deepEqual(report.finalPositions,report.positions);}report.baselineRestored=true;report.status=report.positionPrimingEffectIndependentlyVerified?'BED8_POSITION_PRIMING_NATIVE_EFFECT_AND_CLEANUP_PASS':report.actionPositionEffectIndependentlyVerified?'BED8_STOP_ACTION_NATIVE_EFFECT_AND_CLEANUP_PASS':'CLEANUP_PASS_ACTION_EFFECT_UNPROVEN';await save();
  }else throw Error('prepare, run oder cleanup erforderlich.');
 }
}catch(e){if(report){report.failure={timestamp:new Date().toISOString(),message:e.message,unknown};report.failures=[...(report.failures??[]),report.failure];await save();}throw e;
}finally{const session=await ownedSessionGuard.close();if(report){report.sessionClosures=[...(report.sessionClosures??[]),session];await save();}}
console.log(JSON.stringify({status:report.status,actionPositionEffectIndependentlyVerified:report.actionPositionEffectIndependentlyVerified??false,baselineRestored:report.baselineRestored??false,fullGoalComplete:false}));
