import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {ownedSession} from '../release-candidates/note-preflight-evidence-20261010/scripts/owned-session.mjs';
import {longToolTransport} from '../release-candidates/note-preflight-evidence-20261010/scripts/long-tool-transport.mjs';
const prior=JSON.parse(await readFile('docs/PRODUCTION_SENDS_NATIVE_FINAL_SAVE_READBACK_20261011.json','utf8'));
const file='docs/PRODUCTION_PLAYBACK_PAGING_DIAGNOSIS_20261011.json';
const j={timestamp:new Date().toISOString(),status:'STARTED',expectedScope:prior.expectedScope,actions:[],unknown:false,playDispatched:false,stopDispatched:false,fullGoalComplete:false};
const save=()=>writeFile(file,JSON.stringify(j,null,2)+'\n');await writeFile(file,JSON.stringify(j,null,2)+'\n',{flag:'wx'});
const connection=longToolTransport('http://127.0.0.1:8875/mcp'),client=new Client({name:'own-production-paging-diagnosis',version:'1'}),owned=ownedSession(client,connection.transport);
const call=async(name,args={},allowKnownFailure=false)=>{assert.equal(j.unknown,false);const a={name,args,at:new Date().toISOString()};j.actions.push(a);await save();let r;try{r=(await owned.client.callTool({name,arguments:args},undefined,{timeout:120000})).structuredContent;}catch(e){j.unknown=true;throw e;}a.result=r;j.unknown||=r.executionUnknown===true||r.executed===null;await save();assert.equal(j.unknown,false);if(!allowKnownFailure){assert.equal(r.success,true,r.error?.code);assert.equal(r.verified,true);}return r;};
const read=async path=>call('bitwig_api_read',{path});
async function guard(){const h=await fetch('http://127.0.0.1:8875/health').then(r=>r.json());assert.equal(h.state.buildId,j.expectedScope.buildId);assert.equal(h.state.extensionInstanceId,j.expectedScope.extensionInstanceId);assert.equal((await read('project.getRootTrackGroup.channelId')).value,j.expectedScope.projectRootId);assert.equal((await read('application.projectName')).value,j.expectedScope.project);for(const k of ['isArrangerRecordEnabled','isArrangerAutomationWriteEnabled','isClipLauncherAutomationWriteEnabled'])assert.equal((await read('transport.'+k)).value,false);}
async function page(value){const b=await read('tracks.scrollPosition');if(b.value===value)return{alreadyObserved:true,...b};return call('bitwig_api_set_value',{path:'tracks.scrollPosition',value,context:b.context,expectedCurrent:b.value,expectedExtensionInstanceId:j.expectedScope.extensionInstanceId,preconditions:[{path:'project.getRootTrackGroup.channelId',value:j.expectedScope.projectRootId}]},true);}
try{
 await client.connect(connection.transport);await guard();assert.equal((await read('transport.isPlaying')).value,false);assert.equal((await read('project.isModified')).value,false);assert.equal((await read('application.hasActiveEngine')).value,true);
 j.before=await call('bitwig_list_tracks');assert.equal(j.before.count,16);assert.equal(j.before.bankItemCount,17);assert.ok(j.before.tracks.every(t=>t.arm===false));j.previousOffset=(await read('tracks.scrollPosition')).value;
 j.stoppedPage16=await page(16);assert.equal(j.stoppedPage16.success,true);assert.equal(j.stoppedPage16.verified,true);j.stoppedReturn=await page(0);assert.equal(j.stoppedReturn.success,true);
 await guard();j.playDispatched=true;await save();j.play=await call('bitwig_transport',{action:'play'},true);assert.equal(j.play.executed,true);assert.equal((await read('transport.isPlaying')).value,true);
 j.playingPage16=await page(16);j.playingObservations=[];for(let n=0;n<3;n++)j.playingObservations.push({offset:await read('tracks.scrollPosition'),playing:await read('transport.isPlaying'),cursor:await read('cursorTrack.channelId')});
 j.status='CONTROLLED_STOPPED_AND_PLAYING_BANK_PAGE_OBSERVED';
}catch(e){j.status='DIAGNOSIS_STOPPED_NO_RETRY';j.failure={message:e.message,code:e.code};process.exitCode=1;}
finally{
 if(j.playDispatched&&!j.unknown){try{await guard();if((await read('transport.isPlaying')).value===true){j.stopDispatched=true;await save();j.stop=await call('bitwig_transport',{action:'stop'},true);assert.equal(j.stop.executed,true);}j.stoppedFirst=(await read('transport.isPlaying')).value;j.stoppedSecond=(await read('transport.isPlaying')).value;assert.equal(j.stoppedFirst,false);assert.equal(j.stoppedSecond,false);j.finalViewport=await page(j.previousOffset);assert.equal(j.finalViewport.success,true);j.modified=(await read('project.isModified')).value;}catch(e){j.finalFailure={message:e.message,code:e.code};process.exitCode=1;}}
 j.projectFileSha256=createHash('sha256').update(await readFile(prior.projectFile)).digest('hex');assert.equal(j.projectFileSha256,prior.afterSha256);j.session=await owned.close();await connection.closeFetch();await save();
 console.log(JSON.stringify({status:j.status,stoppedPage:j.stoppedPage16?.actual,playingPage:j.playingPage16?.actual,playingPageState:j.playingPage16?.state,stopState:j.stop?.state,stoppedVerified:j.stoppedFirst===false&&j.stoppedSecond===false,unknown:j.unknown,session:j.session}));
}
