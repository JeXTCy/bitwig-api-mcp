import assert from 'node:assert/strict';import {readFile,writeFile} from 'node:fs/promises';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {ownedSession} from '../release-candidates/note-preflight-evidence-20261010/scripts/owned-session.mjs';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,'')),baseline=await json('docs/PRODUCTION_NATIVE_BASELINE_20261011.json'),release=await json('docs/CURRENT_RELEASE.json');assert.equal(baseline.status,'NATIVE_PROJECT_BUILD_DISCOVERY_AND_BASELINE_VERIFIED');assert.equal(baseline.session.unresolvedRequests,0);assert.equal(baseline.buildId,release.buildId);
const file='docs/PRODUCTION_NATIVE_BUILD_WITH_EXISTING_METER_20261011.json',j={timestamp:new Date().toISOString(),status:'PREFLIGHT',actions:[],executionUnknown:false,fullGoalComplete:false},save=()=>writeFile(file,JSON.stringify(j,null,2)+'\n');await writeFile(file,JSON.stringify(j,null,2)+'\n',{flag:'wx'});
const client=new Client({name:'owned-musical-production',version:'1'}),transport=new StreamableHTTPClientTransport(new URL(release.endpoint)),owned=ownedSession(client,transport);
const call=async(name,arguments_={})=>{j.inFlight={name,startedAt:new Date().toISOString()};await save();try{const r=(await owned.client.callTool({name,arguments:arguments_},undefined,{timeout:900000})).structuredContent;j.executionUnknown ||=r.executed===null||r.executionUnknown===true;j.actions.push({name,success:r.success,verified:r.verified,executed:r.executed,error:r.error});j.inFlight=null;await save();return r;}catch(e){j.executionUnknown=true;throw e;}};
const ok=r=>{assert.equal(r.success,true,JSON.stringify(r.error));assert.equal(r.verified,true);return r;},read=async path=>ok(await call('bitwig_api_read',{path})).value;
const sections=[{key:'intro',name:'Production Intro',lengthBeats:8},{key:'build',name:'Production Build',lengthBeats:8},{key:'drop',name:'Production Drop',lengthBeats:8}],n=(step,pitch,velocity=100,duration=0.2)=>({channel:0,step,pitch,velocity,duration});
const patterns=[
 ['Kick',Array.from({length:8},(_,i)=>n(i*4,36,112,0.25)),0.65,0.5],
 ['Snare',Array.from({length:4},(_,i)=>n(i*8+4,38,98,0.25)),0.57,0.5],
 ['Hats',Array.from({length:16},(_,i)=>n(i*2,42,i%2?78:62,0.125)),0.46,0.62],
 ['Bass',Array.from({length:8},(_,i)=>n(i*4,[36,36,43,39][i%4],94,0.65)),0.60,0.5],
 ['Lead',Array.from({length:8},(_,i)=>n(i*4,[60,63,67,70,67,63,62,67][i],86,0.45)),0.48,0.44],
 ['Chords',[...Array.from({length:2},(_,i)=>[60,63,67].map(p=>n(i*16,p,75,3.5))).flat()],0.43,0.56],
 ['Pad',[48,55,60,63].map(p=>n(0,p,65,7.5)),0.40,0.5],
 ['Arp',Array.from({length:32},(_,i)=>n(i,[60,63,67,72][i%4],i%4?64:82,0.125)),0.40,0.68]
];
j.request={expectedScope:{project:baseline.projectName,projectRootId:baseline.rootId,buildId:release.buildId,extensionInstanceId:baseline.extensionInstanceId},expectedSceneCount:baseline.scenes.totalItems,tempoBpm:126,sections,tracks:patterns.map(([name,notes,volume,pan],i)=>({name:'Production '+name,type:'instrument',mute:true,volume,pan,color:[0.15+i*0.08,0.35,0.7-i*0.05,1],clips:sections.map((s,k)=>({section:s.key,notes:notes.map(note=>({...note,velocity:Math.max(1,note.velocity-(k===0?12:0))}))}))})),confirm:true,dryRun:false};
try{
 await client.connect(transport);assert.equal(await read('application.projectName'),baseline.projectName);assert.equal(await read('project.getRootTrackGroup.channelId'),baseline.rootId);assert.equal(await read('project.isModified'),false);
 const health=await(await fetch('http://127.0.0.1:8875/health')).json();assert.equal(health.state.extensionInstanceId,baseline.extensionInstanceId);assert.equal(health.state.buildId,release.buildId);assert.equal(health.buildMatches,true);
 j.status='PRODUCTION_REQUEST_IN_FLIGHT';await save();j.result=await call('bitwig_build_production',j.request);await save();ok(j.result);
 j.independentTracks=ok(await call('bitwig_list_tracks'));j.independentScenes=ok(await call('bitwig_list_scenes'));assert.equal(j.independentTracks.count,baseline.tracks.count+8);assert.equal(j.independentScenes.totalItems,baseline.scenes.totalItems+3);
 j.independentClips=[];for(const t of j.request.tracks){const actual=j.independentTracks.tracks.filter(a=>a.name===t.name);assert.equal(actual.length,1);assert.equal(actual[0].mute,true);const clips=ok(await call('bitwig_list_clips',{track:{id:actual[0].id}}));j.independentClips.push({trackId:actual[0].id,name:t.name,result:clips});await save();}
 j.status='NATIVE_PRODUCTION_BATCH_AND_INDEPENDENT_STRUCTURE_PASS';console.log(JSON.stringify({status:j.status,tracks:j.independentTracks.count,newTracks:8,newSections:3,noteCount:j.result.noteCount,coverage:j.result.coverage,executed:j.result.executed,verified:j.result.verified,arrangerTimelineVerified:false,notesIndependentlyRead:false,fullGoalComplete:false}));
}catch(e){j.status='NATIVE_PRODUCTION_STOPPED';j.failure={message:e.message,code:e.code};process.exitCode=1;console.log(JSON.stringify({status:j.status,unknown:j.executionUnknown,failure:j.failure,receipts:j.result?.receipts?.length,failedStep:j.result?.failedStep}));}finally{j.session=await owned.close();await save();}

