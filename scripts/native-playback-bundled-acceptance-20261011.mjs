import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {randomUUID,createHash} from 'node:crypto';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {ownedSession} from '../release-candidates/note-preflight-evidence-20261010/scripts/owned-session.mjs';
import {longToolTransport} from '../release-candidates/note-preflight-evidence-20261010/scripts/long-tool-transport.mjs';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const release=await json('docs/CURRENT_RELEASE.json'),baseline=await json('docs/PRODUCTION_SENDS_NATIVE_FINAL_SAVE_READBACK_20261011.json');
assert.equal(release.buildId,(await json('docs/PLAYBACK_READBACK_RELEASE_20261011.json')).buildId);
const health=await fetch('http://127.0.0.1:8875/health').then(r=>r.json());assert.equal(health.bitwigConnected,true,'Manual reopen is still pending');assert.equal(health.state.buildId,release.buildId);assert.notEqual(health.state.extensionInstanceId,baseline.expectedScope.extensionInstanceId);
const j={timestamp:new Date().toISOString(),status:'BUNDLED_PLAYBACK_ACCEPTANCE_STARTED',expectedScope:{...baseline.expectedScope,buildId:release.buildId,extensionInstanceId:health.state.extensionInstanceId},executionId:randomUUID(),actions:[],streams:{},unknownExecution:false,createdTracks:[],stopIssued:false,fullGoalComplete:false};
const file='docs/PLAYBACK_READBACK_NATIVE_BUNDLED_20261011.json',save=()=>writeFile(file,JSON.stringify(j,null,2)+'\n');await writeFile(file,JSON.stringify(j,null,2)+'\n',{flag:'wx'});
const connection=longToolTransport('http://127.0.0.1:8875/mcp'),client=new Client({name:'own-production-bundled-playback-acceptance',version:'1'}),owned=ownedSession(client,connection.transport);
const call=async(name,args={},allowKnownFailure=false)=>{assert.equal(j.unknownExecution,false);const action={name,args,at:new Date().toISOString()};j.actions.push(action);await save();let r;try{r=(await owned.client.callTool({name,arguments:args},undefined,{timeout:900000})).structuredContent;}catch(e){j.unknownExecution=true;throw e;}action.result=r;j.unknownExecution||=r.executionUnknown===true||r.executed===null;await save();assert.equal(j.unknownExecution,false);if(!allowKnownFailure){assert.equal(r.success,true,r.error?.code);assert.equal(r.verified,true);}return r;};
const read=async path=>(await call('bitwig_api_read',{path})).value;
async function guard(){const h=await fetch('http://127.0.0.1:8875/health').then(r=>r.json());assert.equal(h.bitwigConnected,true);assert.equal(h.state.buildId,j.expectedScope.buildId);assert.equal(h.state.extensionInstanceId,j.expectedScope.extensionInstanceId);assert.equal(await read('project.getRootTrackGroup.channelId'),j.expectedScope.projectRootId);assert.equal(await read('application.projectName'),j.expectedScope.project);for(const k of ['isArrangerRecordEnabled','isArrangerAutomationWriteEnabled','isClipLauncherAutomationWriteEnabled'])assert.equal(await read('transport.'+k),false);}
const subscriptions=[];
async function subscribe(key,path){
 const abort=new AbortController(),response=await fetch('http://127.0.0.1:8875'+path,{signal:abort.signal});assert.equal(response.status,200);const reader=response.body.getReader(),state=j.streams[key]={counts:{},samples:[],unexpectedClose:false};let buffer='';const decoder=new TextDecoder();
 const done=(async()=>{try{for(;;){const chunk=await reader.read();if(chunk.done){state.unexpectedClose=!abort.signal.aborted;break;}buffer+=decoder.decode(chunk.value,{stream:true});assert.ok(buffer.length<2097152);let end;while((end=buffer.indexOf('\n\n'))>=0){const frame=buffer.slice(0,end);buffer=buffer.slice(end+2);const event=frame.match(/^event: (.+)$/m)?.[1],raw=frame.match(/^data: (.+)$/m)?.[1];if(event&&raw){state.counts[event]=(state.counts[event]??0)+1;if(key==='semantic'&&state.samples.length<2048)state.samples.push({event,data:JSON.parse(raw),at:Date.now()});}}}}catch(e){if(!abort.signal.aborted){state.unexpectedClose=true;state.failure=e.message;}}})();
 subscriptions.push(async()=>{abort.abort();await reader.cancel().catch(()=>{});await done;state.closedByHarness=true;});
}
async function cleanup(){
 await guard();assert.equal(await read('transport.isPlaying'),false);
 for(const t of j.createdTracks){const devices=await call('bitwig_list_devices',{track:{id:t.id}});assert.equal(devices.devices.length,0);const clips=await call('bitwig_list_clips',{track:{id:t.id}});assert.equal(clips.complete,true);assert.ok(clips.items.every(c=>c.hasContent===false));await guard();await call('bitwig_delete_track',{trackId:t.id,expectedName:t.name,confirm:true});}
 const scenes=await call('bitwig_list_scenes'),scene=scenes.items.find(s=>s.name==='Playback Acceptance 20261011');if(scene){assert.equal(scene.sceneIndex,12);assert.equal(scene.clipCount,0);await call('bitwig_control_scene',{action:'delete',sceneIndex:scene.sceneIndex,expectedName:scene.name,expectedCount:13,confirm:true});}
 j.finalTracks=await call('bitwig_list_tracks');j.finalScenes=await call('bitwig_list_scenes');assert.equal(j.finalTracks.count,16);assert.equal(j.finalScenes.totalItems,12);
 assert.deepEqual(j.finalTracks.tracks.map(t=>t.id),j.beforeTracks.tracks.map(t=>t.id));for(const before of j.beforeTracks.tracks){const after=j.finalTracks.tracks.find(t=>t.id===before.id);for(const key of ['name','type','pan','mute','solo'])assert.equal(after[key],before[key]);if(before.name!=='Production Lead')assert.equal(after.volume,before.volume);}
 for(const before of j.beforeScenes.items){const after=j.finalScenes.items.find(s=>s.sceneIndex===before.sceneIndex);assert.equal(after.name,before.name);assert.equal(after.clipCount,before.clipCount);}
 j.temporaryTracksAndSceneRemovedVerified=true;
}
try{
 await client.connect(connection.transport);await guard();assert.equal(await read('transport.isPlaying'),false);assert.equal(await read('project.isModified'),false);assert.equal(await read('application.hasActiveEngine'),true);
 j.beforeTracks=await call('bitwig_list_tracks');j.beforeScenes=await call('bitwig_list_scenes');assert.equal(j.beforeTracks.count,16);assert.equal(j.beforeScenes.totalItems,12);assert.ok(j.beforeTracks.tracks.every(t=>t.arm===false));
 await subscribe('raw','/events');await subscribe('semantic','/events/semantic');
 j.production=await call('bitwig_build_production',{executionId:j.executionId,expectedScope:j.expectedScope,expectedSceneCount:12,sections:[{key:'acceptance',name:'Playback Acceptance 20261011',lengthBeats:8}],tracks:[{name:'Playback Send Source 20261011',type:'audio',mute:true,sends:[{index:2,expectedName:'Playback Send Return 20261011',value:.25}]},{name:'Playback Send Return 20261011',type:'effect',mute:true}],confirm:true});
 assert.equal(j.production.completedSteps,11);j.journal=await call('bitwig_batch_status',{executionId:j.executionId,expectedScope:j.expectedScope});
 const built=await call('bitwig_list_tracks');j.createdTracks=built.tracks.filter(t=>!j.beforeTracks.tracks.some(b=>b.id===t.id));assert.equal(j.createdTracks.length,2);assert.ok(built.tracks.every(t=>t.arm===false));j.newTrackDisarmVerified=true;
 j.send=await call('bitwig_get_send_bank',{request:{track:{id:j.createdTracks.find(t=>t.type==='Audio').id}}});const send=j.send.data.items.find(s=>s.index===2&&s.name==='Playback Send Return 20261011');assert.ok(send);assert.equal(send.normalized,.25);
 j.beforePlayback=await call('bitwig_get_scene_playback');assert.equal(j.beforePlayback.complete,true);await guard();
 j.launch=await call('bitwig_launch_scene',{sceneIndex:10,expectedName:'Production Drop',expectedCount:13,options:{quantization:'none',launchMode:'from_start'},waitMs:10000,confirm:true});
 assert.equal(await read('transport.isPlaying'),true);j.playing=await call('bitwig_get_scene_playback');assert.equal(j.playing.complete,true);
 j.meters=[];for(const name of ['Production Kick','Production Bass','Production Reverb Return']){const track=j.beforeTracks.tracks.find(t=>t.name===name);j.meters.push({name,result:await call('bitwig_get_track_meters',{track:{id:track.id}})});}
 j.stopIssued=true;await save();j.stop=await call('bitwig_transport',{action:'stop'});assert.equal(await read('transport.isPlaying'),false);j.stopped=await call('bitwig_get_scene_playback');assert.equal(j.stopped.complete,true);j.playbackMatrixAndStopVerified=true;
 await cleanup();await new Promise(r=>setTimeout(r,1500));j.eventCounts=j.streams.semantic.counts;j.requiredEvents=['transport.play_state_changed','clip.started','clip.stopped','track.added','track.removed'].map(event=>({event,count:j.eventCounts[event]??0}));
 const transportEvents=j.streams.semantic.samples.filter(s=>s.event==='transport.play_state_changed'&&s.data.project?.rootId===j.expectedScope.projectRootId);
 j.transportEventsVerified=transportEvents.some(s=>s.data.previous===false&&s.data.actual===true)&&transportEvents.some(s=>s.data.previous===true&&s.data.actual===false);
 j.allRequiredEventsObserved=j.requiredEvents.every(x=>x.count>0)&&j.transportEventsVerified&&!j.streams.semantic.unexpectedClose;j.nativeGapObserved=(j.eventCounts['stream.gap']??0)>0;j.completeEventStreamVerified=false;
 j.acousticAudioVerified=false;j.status='BUNDLED_PRODUCTION_DISARM_SEND_PLAYBACK_MATRIX_STOP_CLEANUP_VERIFIED';
}catch(e){j.status='BUNDLED_PLAYBACK_ACCEPTANCE_STOPPED_NO_RETRY';j.failure={message:e.message,code:e.code};process.exitCode=1;}
finally{
 if(!j.unknownExecution&&!j.stopIssued){try{await guard();if(await read('transport.isPlaying')===true){j.stopIssued=true;await save();j.safetyStop=await call('bitwig_transport',{action:'stop'},true);}j.finalStopped=await read('transport.isPlaying');}catch(e){j.safetyFailure={message:e.message,code:e.code};}}
 for(const close of subscriptions)await close();j.session=await owned.close();await connection.closeFetch();j.projectFileSha256=createHash('sha256').update(await readFile(baseline.projectFile)).digest('hex');assert.equal(j.projectFileSha256,baseline.afterSha256);await save();
 console.log(JSON.stringify({status:j.status,unknownExecution:j.unknownExecution,completedSteps:j.production?.completedSteps,newTrackDisarmVerified:j.newTrackDisarmVerified,playbackMatrixAndStopVerified:j.playbackMatrixAndStopVerified,temporaryTracksAndSceneRemovedVerified:j.temporaryTracksAndSceneRemovedVerified,eventCounts:j.eventCounts,session:j.session}));
}
