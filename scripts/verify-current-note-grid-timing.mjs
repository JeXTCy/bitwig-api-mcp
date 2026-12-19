import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const root=new URL('../',import.meta.url);
const journal=JSON.parse(await readFile(new URL('logs/acceptance-current-a2d0.json',root),'utf8'));
const release=JSON.parse(await readFile(new URL('docs/CURRENT_RELEASE.json',root),'utf8'));
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{};
const client=new Client({name:'native-grid-playback-readback',version:'1'});
const report={timestamp:new Date().toISOString(),status:'INCOMPLETE',buildId:release.buildId,project:journal.project,extensionInstanceId:journal.extensionInstanceId,samples:[],baselineOriginalLauncherSlots:[],absoluteNoteTimesVerified:false,stepSizeGetterAvailable:false,exactStepSizeVerified:false,atomic:false,audiblyEvaluated:false};
const path=new URL('docs/CURRENT_NOTE_GRID_PLAYBACK_VERIFICATION.json',root);
const save=()=>writeFile(path,JSON.stringify(report,null,2)+'\n');
const call=async(name,args={})=>{const r=await client.callTool({name,arguments:args});const s=r.structuredContent;assert.ok(s?.success===true&&!r.isError,s?.error?.code||'MCP_FAILED');return s;};
const read=async p=>(await call('bitwig_api_read',{path:p})).value;
let owned,slot,priorPosition,attempted=false;
try{
 await client.connect(new StreamableHTTPClientTransport(new URL(release.endpoint),{requestInit:{headers}}));
 const h=await fetch(new URL('/health',release.endpoint),{headers}).then(r=>r.json());
 assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,journal.buildId);assert.equal(h.state.extensionInstanceId,journal.extensionInstanceId);
 assert.equal(await read('application.projectName'),'New 1');assert.equal(await read('project.getRootTrackGroup.channelId'),journal.baseline.master.id);
 assert.equal(await read('transport.isPlaying'),false);
 for(const p of ['transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled'])assert.equal(await read(p),false);
 for(const original of journal.baseline.tracks){
  const slots=await call('bitwig_list_clips',{track:{id:original.id}});assert.equal(slots.complete,true);assert.ok(slots.items.every(s=>!s.isPlaying&&!s.isRecording&&!s.isPlaybackQueued&&!s.isStopQueued&&!s.isRecordingQueued));report.baselineOriginalLauncherSlots.push({id:original.id,items:slots.items});
 }
 owned=journal.owned.find(t=>t.name==='Bass');assert.ok(owned);
 const track=(await call('bitwig_get_track',{track:{id:owned.id}})).track;assert.equal(track.name,'Bass');assert.equal(track.mute,true);assert.equal(track.arm,false);
 const slots=await call('bitwig_list_clips',{track:{id:owned.id}});slot=slots.items.find(s=>s.sceneIndex===0);assert.ok(slot?.hasContent);assert.equal(slot.isPlaying,false);
 await call('bitwig_bind_note_clip',{track:{id:owned.id},sceneIndex:0});
 const notes=await call('bitwig_get_notes');report.grid=notes.data.grid;assert.equal(notes.data.notes.length,64);
 priorPosition=await read('transport.playPosition');report.beforePosition=priorPosition;await save();
 attempted=true;report.launch=await call('bitwig_launch_clip',{track:{id:owned.id},sceneIndex:0});await save();
 const deadline=Date.now()+11000;
 while(Date.now()<deadline){
  const before=await read('transport.playPosition'),step=await read('clip.playingStep'),after=await read('transport.playPosition');
  if(Number.isInteger(step)&&step>=0){report.samples.push({beforeBeat:before,step,afterBeat:after});await save();}
  await new Promise(resolve=>setTimeout(resolve,180));
 }
 assert.ok(report.samples.length>=10);
 // Fit the public playing-step phase to bracketed transport reads. This is a
 // measured spacing check, not a nonexistent step-size or absolute-note getter.
 const unwrapped=[];let wrap=0,previous=-1;
 for(const s of report.samples){if(previous>=0&&s.step<previous)wrap+=64;previous=s.step;unwrapped.push({...s,unwrappedStep:s.step+wrap});}
 const fit=size=>{
  let lower=-Infinity,upper=Infinity;
  for(const s of unwrapped){lower=Math.max(lower,s.beforeBeat-(s.unwrappedStep+1)*size-0.05);upper=Math.min(upper,s.afterBeat-s.unwrappedStep*size+0.05);}
  return {sizeBeats:size,compatible:lower<=upper,phaseLower:lower,phaseUpper:upper};
 };
 report.candidateFits=[0.125,0.25,0.5].map(fit);
 report.observedStepSpan=unwrapped.at(-1).unwrappedStep-unwrapped[0].unwrappedStep;
 report.observedBeatSpan=unwrapped.at(-1).afterBeat-unwrapped[0].beforeBeat;
 report.playbackConsistentWithSixteenthSpacing=report.observedStepSpan>=24&&report.candidateFits[1].compatible&&!report.candidateFits[0].compatible&&!report.candidateFits[2].compatible;
 report.unwrappedSamples=unwrapped;assert.equal(report.playbackConsistentWithSixteenthSpacing,true);
 report.status='CURRENT_LOCAL_NOTE_GRID_AND_PLAYBACK_SPACING_VERIFIED_WITH_MEASUREMENT_LIMITS';
}catch(error){report.errorCode=error?.code||'GRID_PLAYBACK_CHECK_INCOMPLETE';report.errorName=error?.name||'Error';throw error;}
finally{
 try{
  if(attempted){
   const current=(await call('bitwig_list_clips',{track:{id:owned.id}})).items.find(s=>s.sceneIndex===0);assert.equal(current.name,slot.name);
   if(current.isPlaying)report.stop=await call('bitwig_control_clip',{track:{id:owned.id},sceneIndex:0,action:'stop',expectedName:slot.name,confirm:true});
   if(await read('transport.isPlaying'))report.transportStop=await call('bitwig_transport',{action:'stop'});
   report.positionRestore=await call('bitwig_transport',{action:'position',value:priorPosition});
   report.restoredPosition=await read('transport.playPosition');report.restoredPlaying=await read('transport.isPlaying');
   report.targetSlotPlaying=(await call('bitwig_list_clips',{track:{id:owned.id}})).items.find(s=>s.sceneIndex===0).isPlaying;
   assert.equal(report.restoredPosition,priorPosition);assert.equal(report.restoredPlaying,false);assert.equal(report.targetSlotPlaying,false);
   report.restorationVerified=true;
  }
 }catch(error){report.status='INCOMPLETE';report.restorationVerified=false;report.restoreErrorCode=error?.code||'RESTORE_NOT_VERIFIED';process.exitCode=1;}
 await save();await client.close();console.log(JSON.stringify({status:report.status,samples:report.samples.length,spacingMeasured:report.playbackConsistentWithSixteenthSpacing,exactStepSizeVerified:false,restorationVerified:report.restorationVerified}));
}
