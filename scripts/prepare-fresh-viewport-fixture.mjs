import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,'')),scope=await json('docs/POST_START_SCOPE_READ.json');
const root=scope.values?.['project.getRootTrackGroup.channelId'];
if(scope.status!=='POST_START_SCOPE_READ_PASS'||scope.stableRoot!==true||scope.values['application.projectName']!=='New 1'||scope.values['transport.isPlaying']!==false||scope.values['scenes.itemCount']!==8||typeof root!=='string'||!/^[0-9a-f-]{36}$/i.test(root))throw Error('Frischer Scope nicht belegt.');
const client=new Client({name:'fresh-own-scene-baseline',version:'1'});
async function call(name,args={}){const response=await client.callTool({name,arguments:args}),r=response.structuredContent;if(!r||r.success!==true||r.verified!==true)throw Error('BASELINE_READ_UNVERIFIED');return r;}
try{
 await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp')));
 const state=await call('bitwig_get_scene_playback');
 if(state.identity?.projectRootId!==root||state.sceneCount!==8||state.scenes.length!==8||state.scenes.some(s=>s.clipCount!==0)||state.playback.isPlaying!==false||Object.values(state.clips).flat().some(s=>['isPlaying','isRecording','isPlaybackQueued','isRecordingQueued','isStopQueued'].some(k=>s[k]!==false))||state.tracks.master.id!==root)throw Error('Frische vollständige leere/inaktive Baseline nicht belegt.');
 const ids=state.tracks.tracks.map(t=>t.id);if(state.tracks.bankItemCount!==scope.values['tracks.itemCount']||ids.length!==state.tracks.count||ids.includes(state.tracks.master.id)||ids.some(id=>typeof id!=='string'||!/^[0-9a-f-]{36}$/i.test(id))||new Set(ids).size!==ids.length)throw Error('Trackinventur unvollständig.');
 const id=randomUUID(),script='scripts/runtime-fresh-viewport-'+id+'.mjs',journal='logs/fresh-viewport-'+id+'-journal.json',report='docs/RUNTIME_FRESH_VIEWPORT_'+id+'.json',preflight='docs/FRESH_VIEWPORT_PREFLIGHT_'+id+'.json';
 let text=await readFile('scripts/runtime-scene-viewport-91e6.mjs','utf8');
 const once=(b,a)=>{if(text.split(b).length!==2)throw Error('Fixture-Anker nicht eindeutig.');text=text.replace(b,a);};
 once("const root='97cbe6b3-7f31-464f-baff-41aff5d07eca';",'const root='+JSON.stringify(root)+';');
 once("const originalIds=['3e929a7b-0eac-4962-8afe-6bb7dc20c76a','20e731ef-983b-4e36-ab60-e232ee7a8ac2','4bf7d68d-d6d8-4cf2-8399-72b703442b81'];",'const originalIds='+JSON.stringify(ids)+';');
 once("const journalFile='logs/scene-viewport-91e6-journal.json',reportFile='docs/RUNTIME_SCENE_VIEWPORT_91E6.json';",'const journalFile='+JSON.stringify(journal)+',reportFile='+JSON.stringify(report)+';');
 once("preflight='docs/SCENE_VIEWPORT_91E6_PREFLIGHT.json'",'preflight='+JSON.stringify(preflight));
 await writeFile(script,text,{flag:'wx'});
 const prepared={timestamp:new Date().toISOString(),status:'FRESH_VIEWPORT_FIXTURE_PREPARED',sourceBuild:'91e6f45f20c24423e651ee43737e636f8e7ce1adbd458b9e38d09827a1cb10df',projectRootId:root,originalTrackIds:ids,oldProjectRootApplicable:false,script,journal,report,preflight,scriptSha256:createHash('sha256').update(text).digest('hex'),mutatingRequestsIssued:0,baseline:state};
 await writeFile('docs/FRESH_VIEWPORT_FIXTURE_PREPARATION.json',JSON.stringify(prepared,null,2)+'\n');console.log(JSON.stringify({status:prepared.status,script,projectRootId:root,trackCount:ids.length,sceneCount:8,mutatingRequestsIssued:0,oldProjectRootApplicable:false}));
}finally{await client.close();}
