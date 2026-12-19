import {readFile,writeFile} from 'node:fs/promises';import assert from 'node:assert/strict';
import {Client} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import {StreamableHTTPClientTransport} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/streamableHttp.js';
import {ownedSession} from '../release-candidates/note-preflight-evidence-20261010/scripts/owned-session.mjs';
const phaseA=JSON.parse(await readFile('docs/NATIVE_PRIORITY_PHASE_A_20261014.json','utf8')),scope=phaseA.expectedScope;
assert.equal(phaseA.full191ToolContractsMatch,true);assert.equal(phaseA.session.unresolvedRequests,0);assert.equal(phaseA.actions.at(-1).result.error.code,'TIME_SIGNATURE_INCONSISTENT_VALUE');assert.equal(phaseA.actions.at(-1).result.executed,false);
const file='docs/NATIVE_PRIORITY_BASIC_20261014.json',r={timestamp:new Date().toISOString(),status:'NATIVE_BASIC_STARTED',expectedScope:scope,actions:[],unknown:false,knownReadFailures:[],writesStarted:0,fullGoalComplete:false};
const save=()=>writeFile(file,JSON.stringify(r,null,2)+'\n');await writeFile(file,JSON.stringify(r,null,2)+'\n',{flag:'wx'});
const client=new Client({name:'native-priority-basic',version:'1'}),transport=new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp')),owned=ownedSession(client,transport);
const health=async()=>{const h=await fetch('http://127.0.0.1:8875/health',{signal:AbortSignal.timeout(5000)}).then(x=>x.json());assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,scope.buildId);assert.equal(h.state.extensionInstanceId,scope.extensionInstanceId);assert.equal(h.state.projectName,scope.project);return h;};
async function call(name,args={},write=false){assert.equal(r.unknown,false);await health();const a={name,args,write,at:new Date().toISOString()};r.actions.push(a);if(write)r.writesStarted++;await save();try{a.result=(await owned.client.callTool({name,arguments:args},undefined,{timeout:120000})).structuredContent;const v=a.result;r.unknown=v?.executed===null||v?.executionUnknown===true||v?.guardExecutionUnknown===true||v?.executionUncertain===true||(write&&v?.executed===true&&v?.verified!==true);await save();if(r.unknown)throw Error('UNKNOWN_PARTIAL_EFFECT_NO_FOLLOWUP');return v;}catch(e){if(!a.result){r.unknown=true;a.responseLost=true;await save();}throw e;}}
const ok=v=>{assert.equal(v.success,true,v.error?.code??v.state);assert.equal(v.verified,true,v.error?.code??v.state);return v;};
const read=async path=>ok(await call('bitwig_api_read',{path})).value;
async function guard(){assert.equal(await read('application.projectName'),scope.project);assert.equal(await read('project.getRootTrackGroup.channelId'),scope.projectRootId);for(const path of ['transport.isPlaying','transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled'])assert.equal(await read(path),false);}
try{
 await client.connect(transport);await guard();r.healthBefore=await health();
 for(const [name,args] of [['bitwig_get_track_bank_window',{scope:'tracks'}],['bitwig_get_session_snapshot',{prefix:'transport.timeSignature',limit:32}],['bitwig_get_metronome_settings',{}],['bitwig_get_recording_settings',{}],['bitwig_get_arranger_loop',{}],['bitwig_get_workspace_state',{}],['bitwig_get_performance_mix',{}],['bitwig_get_project_mix_state',{}],['bitwig_get_groove_profile',{}],['bitwig_list_scenes',{offset:0,limit:8}],['bitwig_list_tracks',{}]]){
  const v=await call(name,args);if(v.success!==true||v.verified!==true){r.knownReadFailures.push({name,code:v.error?.code??v.state});await save();}
 }
 r.beforeTracks=ok(await call('bitwig_list_tracks'));assert.ok(!r.beforeTracks.tracks.some(t=>t.name==='MCP TEST Native Track A'));
 await guard();r.beforeTempo=ok(await call('bitwig_api_read',{path:'transport.tempo',mode:'raw'}));
 r.tempo=ok(await call('bitwig_transport',{action:'tempo',value:'120 BPM'},true));
 r.tempoReadback=ok(await call('bitwig_api_read',{path:'transport.tempo',mode:'raw'}));assert.equal(r.tempoReadback.value,120);assert.match(r.tempoReadback.display,/120/);
 await guard();r.created=ok(await call('bitwig_create_track',{type:'instrument',name:'MCP TEST Native Track A',confirm:true},true));
 r.afterCreate=ok(await call('bitwig_list_tracks'));const added=r.afterCreate.tracks.filter(t=>!r.beforeTracks.tracks.some(b=>b.id===t.id));assert.equal(added.length,1);r.ownTrack=added[0];assert.equal(r.ownTrack.name,'MCP TEST Native Track A');assert.equal(r.afterCreate.tracks.length,r.beforeTracks.tracks.length+1);await save();
 await guard();r.renamed=ok(await call('bitwig_set_track_property',{track:{id:r.ownTrack.id},property:'name',value:'MCP TEST Native Track Verified',confirm:true},true));
 r.afterRename=ok(await call('bitwig_list_tracks'));assert.equal(r.afterRename.tracks.find(t=>t.id===r.ownTrack.id).name,'MCP TEST Native Track Verified');
 await guard();r.color=ok(await call('bitwig_set_track_property',{track:{id:r.ownTrack.id},property:'color',value:[0.2,0.6,0.9,1],confirm:true},true));
 r.colorReadback=ok(await call('bitwig_api_read',{path:'cursorTrack.color'}));assert.deepEqual(r.colorReadback.value,[0.2,0.6,0.9,1]);
 await guard();r.selected=ok(await call('bitwig_select_track',{track:{id:r.ownTrack.id},expectedName:'MCP TEST Native Track Verified',confirm:true},true));
 r.selection=ok(await call('bitwig_get_track_selection'));await guard();r.healthAfter=await health();assert.equal(r.healthAfter.pendingCommands,0);
 r.status='NATIVE_BASIC_READERS_TEMPO_TRACK_CREATE_RENAME_COLOR_SELECTION_PASS';r.nativeVerifiedScope='Only listed native readers and tempo/one owned track create/name/color/selection with independent readback. No clip/device/audio/persistence acceptance.';
}catch(e){r.status=r.unknown?'UNKNOWN_PARTIAL_EFFECT_STOPPED':'NATIVE_BASIC_STOPPED_KNOWN_RESULT';r.error={message:e.message,code:e.code};process.exitCode=1;}
finally{if(r.unknown){await client.close();r.session={ownSessionTerminated:false,unknownStopPreserved:true};}else r.session=await owned.close();r.nativeToolsAttempted=new Set(r.actions.map(a=>a.name)).size;await save();console.log(JSON.stringify({status:r.status,actions:r.actions.length,nativeToolsAttempted:r.nativeToolsAttempted,writesStarted:r.writesStarted,knownReadFailures:r.knownReadFailures,unknown:r.unknown,lastTool:r.actions.at(-1)?.name,lastCode:r.actions.at(-1)?.result?.error?.code,error:r.error,session:r.session}));}
