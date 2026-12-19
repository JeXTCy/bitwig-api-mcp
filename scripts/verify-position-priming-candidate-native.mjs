import assert from 'node:assert/strict';
import {readFile, writeFile} from 'node:fs/promises';
import {resolve, join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const root=resolve(import.meta.dirname,'..');
const file=join(root,'docs/POSITION_PRIMING_CANDIDATE_NATIVE_READBACK.json');
const json=async path=>JSON.parse((await readFile(path,'utf8')).replace(/^\uFEFF/,''));
const mode=process.argv[2];
assert.ok(['prepare','run','cleanup'].includes(mode),'prepare, run oder cleanup erforderlich.');
const explicitProjectRoot=process.argv[3];
assert.equal(process.argv[4],undefined,'Zu viele Argumente.');
if(explicitProjectRoot){assert.equal(mode,'prepare','Frisches Projekt-Root nur bei Baseline-Erfassung erlauben.');assert.match(explicitProjectRoot,/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,'Projekt-Root muss eine frisch nativ gelesene Channel-ID sein.');}
const release=await json(join(root,'docs/CURRENT_RELEASE.json'));
assert.equal(release.buildId,'029076e4c356f7e28f4080f38ea43e4a04f694f6d848dc673fb8ac5548d18d53','Nur der ausdrücklich geprüfte Kandidat 029076 darf getestet werden.');
execFileSync(process.execPath,[join(root,'scripts/check-current-release.mjs'),join(root,'docs/CURRENT_RELEASE.json')],{windowsHide:true});
const historical=await json(join(root,'docs/BED8_POSITION_PRIMING_NATIVE_READBACK.json'));
assert.equal(historical.baselineRestored,true);
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{};
const health=async()=>{
 const response=await fetch(new URL('/health',release.endpoint),{headers,signal:AbortSignal.timeout(8000)});
 assert.equal(response.status,200);
 return response.json();
};
const initial=await health();
assert.equal(initial.bitwigConnected,true,'Bitwig muss geöffnet und mit diesem Build verbunden sein.');
assert.equal(initial.buildMatches,true);
assert.equal(initial.state.buildId,release.buildId);
assert.equal(initial.state.projectName,'New 1');
assert.equal(initial.pendingCommands,0);
assert.ok(initial.state.extensionInstanceId);
let report;
if(mode==='prepare'){
 assert.equal(await readFile(file).then(()=>true,()=>false),false,'Vorhandenen nativen Beleg nicht überschreiben.');
 report={timestamp:new Date().toISOString(),status:'PREPARING',buildId:release.buildId,extensionInstanceId:initial.state.extensionInstanceId,projectRootId:explicitProjectRoot??historical.projectRootId,projectAuthorizationScope:explicitProjectRoot?'EXPLICIT_FRESH_NATIVE_ROOT_WITH_CURRENT_TEST_AUTHORIZATION':'HISTORICAL_BASELINE_ROOT',receipts:[],attempts:[],nativeVerified:false,fullGoalComplete:false};
 await writeFile(file,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
}else{
 report=await json(file);
 assert.equal(report.buildId,release.buildId);
 assert.equal(report.extensionInstanceId,initial.state.extensionInstanceId,'Neue Extension-Instanz: alten Test nicht fortsetzen.');
 assert.match(report.projectRootId,/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
 assert.equal(report.executionUnknown===true,false,'Unbekannter Ausgang: keine weitere Mutation oder automatische Bereinigung.');
 assert.ok(!report.attempts.some(a=>a.mode===mode),'Diese Phase wurde bereits versucht; tatsächlichen Zustand gezielt prüfen, keine Wiederholung.');
 if(mode==='run')assert.equal(report.status,'PREPARED');
 if(mode==='cleanup')assert.ok(report.own?.id,'Ohne festgehaltene eigene Track-ID keine automatische Löschung.');
}
report.attempts.push({mode,timestamp:new Date().toISOString()});
const save=()=>writeFile(file,JSON.stringify(report,null,2)+'\n');
await save();
const {ownedSession}=await import(pathToFileURL(join(release.releaseDirectory,'scripts/owned-session.mjs')));
const client=new Client({name:'position-priming-candidate-native-verification',version:'1'});
const transport=new StreamableHTTPClientTransport(new URL(release.endpoint),{requestInit:{headers}});
const sessionGuard=ownedSession(client,transport);
let unknown=false;
const markUnknown=()=>{unknown=true;report.executionUnknown=true;};
const call=async(name,args={})=>{
 assert.equal(unknown,false,'Unbekannter Ausgang: keine weitere Mutation oder automatische Bereinigung.');
 const h=await health();
 assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,release.buildId);
 assert.equal(h.state.extensionInstanceId,report.extensionInstanceId);assert.equal(h.state.projectName,'New 1');
 let result;
 try{
  const rootRead=(await sessionGuard.client.callTool({name:'bitwig_api_read',arguments:{path:'project.getRootTrackGroup.channelId'}})).structuredContent;
  assert.equal(rootRead.success,true);assert.equal(rootRead.verified,true);assert.equal(rootRead.value,report.projectRootId,'Anderes Projekt: Test gesperrt.');
  result=(await sessionGuard.client.callTool({name,arguments:args})).structuredContent;
 }catch(error){markUnknown();await save();throw error;}
 if(result?.executed===null||result?.executionUnknown||result?.executionUncertain||result?.state==='EXECUTION_UNKNOWN')markUnknown();
 report.receipts.push({timestamp:new Date().toISOString(),name,args,result});await save();
 assert.equal(unknown,false,'Unbekannter Requestausgang.');
 return result;
};
const ok=result=>{assert.equal(result.success,true,result.error?.code??result.state);assert.equal(result.verified,true);return result;};
const read=async path=>ok(await call('bitwig_api_read',{path}));
const positionPaths=['transport.getPosition','transport.playPosition','transport.playStartPosition'];
const positions=async()=>{const values={};for(const path of [...positionPaths,'transport.isPlaying'])values[path]=(await read(path)).value;return values;};
const zero=values=>{for(const path of positionPaths)assert.equal(values[path],0);assert.equal(values['transport.isPlaying'],false);};
const playbackFlags=['isPlaying','isPlaybackQueued','isRecording','isRecordingQueued','isStopQueued'];
const inactive=slot=>playbackFlags.every(key=>slot[key]===false);
const simplify=track=>Object.fromEntries(['id','name','type','volume','pan','mute','solo','arm'].map(key=>[key,track[key]]));
try{
 await client.connect(transport);
 if(mode==='prepare'){
  report.baseline=ok(await call('bitwig_list_tracks'));report.selection=ok(await call('bitwig_get_track_selection'));
  report.positions=await positions();zero(report.positions);
  for(const path of ['transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled'])assert.equal((await read(path)).value,false);
  report.launcherBefore=ok(await call('bitwig_get_scene_playback'));assert.ok(Object.values(report.launcherBefore.clips).flat().every(inactive));
  assert.ok(!report.baseline.tracks.some(track=>track.name==='Bass'),'Vorhandenen Bass nicht als eigenen Testtrack verwenden.');
  report.create=ok(await call('bitwig_create_track',{type:'instrument',name:'Bass',position:-1,confirm:true}));
  const after=ok(await call('bitwig_list_tracks'));
  const added=after.tracks.filter(track=>!report.baseline.tracks.some(original=>original.id===track.id));
  assert.equal(added.length,1);assert.equal(after.count,report.baseline.count+1);assert.equal(added[0].name,'Bass');assert.equal(added[0].type,'Instrument');
  report.own={id:added[0].id,name:'Bass',type:'Instrument'};await save();
  for(const [property,value]of [['mute',true],['arm',false]])ok(await call('bitwig_set_track_property',{track:{id:report.own.id},property,value}));
  report.clipCreate=ok(await call('bitwig_create_note_clip',{track:{id:report.own.id},sceneIndex:0,lengthBeats:4,confirm:true}));
  report.slots=ok(await call('bitwig_list_clips',{track:{id:report.own.id}}));assert.equal(report.slots.items[0].hasContent,true);
  report.status='PREPARED';await save();
 }else if(mode==='run'){
  const track={id:report.own.id};
  const own=ok(await call('bitwig_get_track',{track})).track;
  assert.equal(own.name,report.own.name);assert.equal(own.type,report.own.type);assert.equal(own.mute,true);assert.equal(own.arm,false);
  const before=ok(await call('bitwig_get_scene_playback'));assert.equal(before.playback.isPlaying,false);assert.ok(Object.values(before.clips).flat().every(inactive));
  report.launch=ok(await call('bitwig_launch_clip',{track,sceneIndex:0}));
  const playing=ok(await call('bitwig_get_scene_playback'));assert.equal(playing.clips[track.id][0].isPlaying,true);
  for(const original of report.baseline.tracks)assert.ok(playing.clips[original.id].every(inactive));
  report.clipStop=ok(await call('bitwig_control_clip',{track,sceneIndex:0,action:'stop',expectedName:report.slots.items[0].name,confirm:true}));
  report.transportStop=ok(await call('bitwig_transport',{action:'stop'}));
  report.afterControllerStop=await positions();
  assert.equal(report.afterControllerStop['transport.isPlaying'],false);
  assert.equal(report.afterControllerStop['transport.playStartPosition'],0);
  assert.ok(report.afterControllerStop['transport.playPosition']>0,'Probe benötigt tatsächliche Positionsdivergenz.');
  // Test exactly the public position tool. Do not prime separately in this verifier.
  report.positionSet=ok(await call('bitwig_transport',{action:'position',value:0}));
  assert.equal(report.positionSet.transportPositionPriming.previousStart,0);
  assert.equal(report.positionSet.transportPositionPriming.temporaryStart,report.afterControllerStop['transport.playPosition']);
  assert.equal(report.positionSet.transportPositionPriming.priming.success,true);
  assert.equal(report.positionSet.transportPositionPriming.priming.verified,true);
  assert.equal(report.positionSet.positionGetterPasses.length,2);
  for(const pass of report.positionSet.positionGetterPasses){zero(pass);assert.equal(pass['project.getRootTrackGroup.channelId'],report.projectRootId);}
  report.independentPositionPasses=[];
  for(let pass=0;pass<2;pass++){const actual=await positions();report.independentPositionPasses.push(actual);await save();zero(actual);}
  report.standalonePositionToolEffectIndependentlyVerified=true;report.status='POSITION_TOOL_NATIVE_EFFECT_PASS';await save();
 }else{
  assert.equal((await read('transport.isPlaying')).value,false);
  const playback=ok(await call('bitwig_get_scene_playback'));assert.ok(Object.values(playback.clips).flat().every(inactive));
  const tracks=ok(await call('bitwig_list_tracks'));
  if(tracks.tracks.some(track=>track.id===report.own.id)){
   const own=ok(await call('bitwig_get_track',{track:{id:report.own.id}})).track;
   assert.equal(own.name,report.own.name);assert.equal(own.type,report.own.type);assert.equal(own.mute,true);assert.equal(own.arm,false);
   const inspected=ok(await call('bitwig_api_inspect',{path:own.handle}));
   report.delete=await call('bitwig_api_invoke',{path:own.handle,method:'deleteObject',context:inspected.data.context,confirm:true,preconditions:[{path:own.handle+'.channelId',value:report.own.id},{path:own.handle+'.name',value:report.own.name},{path:own.handle+'.exists',value:true}]});
   assert.equal(report.delete.executed,true);
  }
  const after=ok(await call('bitwig_list_tracks'));assert.ok(!after.tracks.some(track=>track.id===report.own.id));report.ownTrackAbsent=true;
  for(const original of report.baseline.tracks){const actual=ok(await call('bitwig_get_track',{track:{id:original.id}})).track;if(actual.arm!==original.arm){assert.equal(actual.arm,false);assert.equal(original.arm,true);ok(await call('bitwig_set_track_property',{track:{id:original.id},property:'arm',value:true}));}}
  for(const [selectionMode,key]of [['editor','editorTrackIds'],['mixer','mixerTrackIds']]){
   const selected=ok(await call('bitwig_get_track_selection'));
   if(JSON.stringify(selected[key])!==JSON.stringify(report.selection[key])){
    assert.equal(report.selection[key].length,1);assert.ok(selected[key].length<=1);
    const original=[...report.baseline.tracks,report.baseline.master].find(track=>track.id===report.selection[key][0]);assert.ok(original);
    ok(await call('bitwig_select_track',{track:{id:original.id},expectedName:original.name,mode:selectionMode,confirm:true}));
   }
  }
  report.finalTracks=ok(await call('bitwig_list_tracks'));report.finalSelection=ok(await call('bitwig_get_track_selection'));
  assert.deepEqual(report.finalTracks.tracks.map(simplify),report.baseline.tracks.map(simplify));
  assert.deepEqual(simplify(report.finalTracks.master),simplify(report.baseline.master));
  for(const key of ['primaryTrackId','editorTrackIds','mixerTrackIds'])assert.deepEqual(report.finalSelection[key],report.selection[key]);
  report.finalPositionPasses=[];
  for(let pass=0;pass<2;pass++){const actual=await positions();report.finalPositionPasses.push(actual);await save();assert.deepEqual(actual,report.positions);}
  report.baselineRestored=true;
  report.nativeVerified=report.standalonePositionToolEffectIndependentlyVerified===true;
  report.status=report.nativeVerified?'POSITION_PRIMING_CANDIDATE_NATIVE_EFFECT_AND_CLEANUP_PASS':'CLEANUP_PASS_POSITION_TOOL_EFFECT_UNPROVEN';await save();
 }
}catch(error){
 report.failure={timestamp:new Date().toISOString(),mode,message:error.message,unknown};
 report.failures=[...(report.failures??[]),report.failure];await save();throw error;
}finally{
 const session=await sessionGuard.close();report.sessionClosures=[...(report.sessionClosures??[]),session];await save();
}
console.log(JSON.stringify({status:report.status,nativeVerified:report.nativeVerified,baselineRestored:report.baselineRestored??false,fullGoalComplete:false}));
