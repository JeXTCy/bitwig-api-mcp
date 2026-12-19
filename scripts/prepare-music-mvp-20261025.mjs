import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {z} from '../release-candidates/note-preflight-evidence-20261010/node_modules/zod/index.js';
import {productionSchema,compileProduction,buildProduction} from '../release-candidates/note-preflight-evidence-20261010/src/production.mjs';
import {definitions} from '../release-candidates/note-preflight-evidence-20261010/src/server.mjs';
import {validateBatch} from '../release-candidates/note-preflight-evidence-20261010/src/batch.mjs';

const sha=b=>createHash('sha256').update(b).digest('hex');
const keys=['intro','build','break','drop','outro'];
const names=['Intro','Build','Break','Drop','Outro'];
const note=(step,pitch,duration,velocity)=>({channel:0,step,pitch,duration,velocity});
function notes(role,key){
 const dense=['build','drop'].includes(key),v=key==='break'?65:key==='intro'?75:key==='outro'?78:95;
 if(role==='Drums'){
  const kick=(dense?Array.from({length:8},(_,i)=>i*4):key==='outro'?[0,8,16,24]:[0,16]).map(s=>note(s,36,.25,v));
  if(!dense)return kick;
  return [...kick,...[4,12,20,28].map(s=>note(s,38,.25,v-5)),...Array.from({length:16},(_,i)=>note(i*2+1,42,.125,v-25))];
 }
 if(role==='Bass')return (dense?[45,45,41,41,48,48,43,43]:key==='outro'?[45,41,48,43]:[45,41]).map((p,i,a)=>note(i*32/a.length,p,dense?.75:1.5,v));
 if(role==='Chords')return (dense?[[57,60,64],[53,57,60],[55,60,64],[55,59,62]]:[[57,60,64],[53,57,60]]).flatMap((chord,i,a)=>chord.map(p=>note(i*32/a.length,p,dense?1.75:3.5,v-15)));
 return (dense?[69,72,76,72,67,69,72,67]:key==='intro'?[69,72]:[76,72,69,67]).map((p,i,a)=>note(i*32/a.length,p,dense?.5:1,v-10));
}
// Deliberately unusable live scope. A future runner must obtain a new owned
// TEST identity; removing dryRun does not turn these placeholders into proof.
const request=z.object(productionSchema).strict().parse({
 expectedScope:{project:'OFFLINE_TEMPLATE_REPLACE_WITH_OWN_TEST',projectRootId:'OFFLINE_NO_LIVE_ROOT',buildId:'0'.repeat(64),extensionInstanceId:'00000000-0000-4000-8000-000000000000'},
 expectedSceneCount:0,tempoBpm:120,timeSignature:[4,4],
 sections:keys.map((key,i)=>({key,name:names[i],lengthBeats:8})),
 tracks:['Drums','Bass','Chords','Melody'].map(role=>({name:'MCP MVP '+role,type:'instrument',mute:true,clips:keys.map(section=>({section,notes:notes(role,section)}))})),
 confirm:true,dryRun:true
});
const requestText=JSON.stringify(request,null,2)+'\n';
await writeFile('docs/MUSIC_MVP_20261025_OFFLINE_TEMPLATE.json',requestText,{flag:'wx'});
const reread=z.object(productionSchema).strict().parse(JSON.parse(await readFile('docs/MUSIC_MVP_20261025_OFFLINE_TEMPLATE.json','utf8')));
// Check explicit MIDI cells independently of compileProduction's checks.
let noteCount=0;const clips=[];
for(const track of reread.tracks)for(const clip of track.clips){
 const events=clip.notes.map(n=>({channel:n.channel,pitch:n.pitch,start:n.step/4,end:n.step/4+n.duration,velocity:n.velocity})).sort((a,b)=>a.start-b.start||a.pitch-b.pitch);
 const laneEnds=new Map();
 for(const n of events){assert.ok(Number.isFinite(n.end)&&n.start>=0&&n.end<=8);assert.ok(n.velocity>=1&&n.velocity<=127);const lane=n.channel+':'+n.pitch;assert.ok((laneEnds.get(lane)??-1)<=n.start,'same-pitch collision in template');laneEnds.set(lane,n.end);}
 noteCount+=events.length;clips.push({track:track.name,section:clip.section,noteCount:events.length,events,sha256:sha(JSON.stringify(events))});
}
const compiled=compileProduction(reread),batch=validateBatch(compiled.steps,definitions);
assert.equal(compiled.noteCount,noteCount);assert.equal(batch.length,compiled.steps.length);
let serviceAccesses=0;
const denyService=new Proxy({}, {get(){serviceAccesses++;throw Error('Offline plan must not read a bridge, scope, service or native state');}});
const result=await buildProduction(denyService,reread,definitions,{});
assert.equal(result.state,'BATCH_PLAN_VALIDATED');assert.equal(result.executed,false);assert.equal(result.verified,false);assert.equal(result.scopeVerified,false);assert.equal(result.dependentSchemasVerified,false);assert.equal(serviceAccesses,0);
assert.equal(compiled.steps.some(s=>['bitwig_launch_clip','bitwig_invoke_action'].includes(s.tool)),false);
const bars=[4,4,4,16,4];let startBeat=0;
const timeline=keys.map((section,i)=>{const item={section,startBeat,endBeat:startBeat+bars[i]*4,bars:bars[i],launcherLoopBeats:8,plannedRepetitions:bars[i]/2};startBeat=item.endBeat;return item;});
assert.equal(startBeat,128);
const proof={timestamp:new Date().toISOString(),status:'OFFLINE_TEMPLATE_SCHEMA_AND_BATCH_PLAN_VALIDATED',targetDate:'2026-10-25',template:'docs/MUSIC_MVP_20261025_OFFLINE_TEMPLATE.json',templateSha256:sha(requestText),tracks:4,scenes:5,clips:20,noteCount,batchSteps:batch.length,serviceAccesses,bridgeCalls:0,nativeCalls:0,requestDryRun:true,mutedTracks:4,independentExplicitNoteCollisionCheck:true,clipsExpected:clips,plannedTimeline:timeline,totalBars:32,totalBeats:128,tempoBpm:120,estimatedTimelineSeconds:64,launcherPlanResult:result,missing:['fresh owned TEST scope and expected scene count','native owner/binding/readback acceptance of new bundle','verified instruments and drum mapping; these tracks have no devices yet','arranger placement or controlled launcher-performance capture and independent timeline inspection','save + project.isModified=false + file witness + reopen + independent content readback','audible musical evaluation'],scopeVerified:false,dependentSchemasVerified:false,arrangerTimelineVerified:false,audioVerified:false,persistenceVerified:false,fullGoalComplete:false,userDecision:'KEEP_OPEN_OFFLINE_ONLY'};
await writeFile('docs/MUSIC_MVP_20261025_OFFLINE_PROOF.json',JSON.stringify(proof,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:proof.status,tracks:4,scenes:5,clips:20,noteCount,batchSteps:batch.length,serviceAccesses,totalBars:32,nativeVerified:false}));
