import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {readFile,writeFile} from 'node:fs/promises';
import {equivalentContent as same} from '../src/tracks.mjs';
import {playbackStructureSame} from '../src/scene-playback.mjs';

const build='91e6f45f20c24423e651ee43737e636f8e7ce1adbd458b9e38d09827a1cb10df';
const root="110d6fe6-ebed-4a4e-955b-ad5584964a2b";
const originalIds=["76e68ac3-626e-4687-9faa-6fbd5b1ac807","1e3bafb5-3304-4c77-936f-5460f615942c","e6f02a07-7313-4a1e-b0fc-87ba826d69e0"];
const journalFile="logs/fresh-viewport-73f0c582-8a69-4ca2-8180-9a327ef79ece-journal.json",reportFile="docs/RUNTIME_FRESH_VIEWPORT_73f0c582-8a69-4ca2-8180-9a327ef79ece.json";
const run=process.argv.includes('--run'),preflight="docs/FRESH_VIEWPORT_PREFLIGHT_73f0c582-8a69-4ca2-8180-9a327ef79ece.json";
if(process.argv.slice(2).some(a=>a!=='--run'))throw Error('Nur --run ist erlaubt; ohne Option ausschliesslich lesende Vorpruefung.');
const client=new Client({name:'own-empty-scene-viewport-regression',version:'1'});
const metadata=items=>items.map(({sceneIndex,name,color,clipCount})=>({sceneIndex,name,color,clipCount}));
const inactive=state=>state.playback.isPlaying===false&&Object.values(state.clips).flat().every(s=>['isPlaying','isRecording','isPlaybackQueued','isRecordingQueued','isStopQueued'].every(k=>s[k]===false));
let journal;
const save=()=>writeFile(journalFile,JSON.stringify(journal,null,2)+'\n');
async function health(){
 const [h,v]=await Promise.all(['health','version'].map(p=>fetch('http://127.0.0.1:8875/'+p).then(r=>r.json())));
 if(!h.bitwigConnected||!h.buildMatches||h.state?.buildId!==build||v.buildId!==build||h.pendingCommands!==0||h.state.pendingCommands!==0)throw Error('BUILD_OR_PENDING_GUARD_FAILED');
 return {nativeBuildId:h.state.buildId,httpBuildId:v.buildId,connected:true,buildMatches:true,pending:0};
}
const call=async(name,args={})=>{
 const raw=await client.callTool({name,arguments:args},undefined,{timeout:180000});
 return raw.structuredContent||JSON.parse(raw.content[0].text);
};
const ok=r=>{if(r.success!==true||r.verified!==true)throw Error(r.error?.code||r.state||'READBACK_NOT_VERIFIED');return r;};
const read=async path=>ok(await call('bitwig_api_read',{path}));
async function scope(){
 const a=(await read('project.getRootTrackGroup.channelId')).value;
 const name=(await read('application.projectName')).value,stopped=(await read('transport.isPlaying')).value;
 const b=(await read('project.getRootTrackGroup.channelId')).value;
 if(a!==root||b!==root||name!=='New 1'||stopped!==false)throw Error('PROJECT_OR_TRANSPORT_SCOPE_CHANGED');
}
async function capture(){
 await scope();
 const state=ok(await call('bitwig_get_scene_playback'));
 const selection=ok(await call('bitwig_get_scene_selection')),trackSelection=ok(await call('bitwig_get_track_selection'));
 const ui={};for(const path of ['scenes.scrollPosition','application.panelLayout','project.getShownTopLevelTrackGroup.channelId','transport.getPosition','transport.playPosition','transport.playStartPosition','transport.isMetronomeEnabled'])ui[path]=(await read(path)).value;
 await scope();return {state,selection,trackSelection,ui};
}
async function action(name,args,{requireVerified=true}={}){
 await scope();await health();
 const item={name,args,status:'DISPATCH_NOT_YET_KNOWN',at:new Date().toISOString()};journal.actions.push(item);await save();
 // A disconnected response stays unknown. No action in this script is retried.
 item.result=await call(name,args);item.status='RESPONSE_RECEIVED';await save();return requireVerified?ok(item.result):item.result;
}
async function setViewport(value){
 const before=await read('scenes.scrollPosition');
 if(before.value===value)return {executed:false,verified:true,actual:value};
 const result=await action('bitwig_api_set_value',{path:'scenes.scrollPosition',value,mode:'raw',expectedCurrent:before.value},{requireVerified:false});
 if(!(result.success===true&&result.verified===true)&&!(result.executed===true&&result.error?.code==='READBACK_MISMATCH'&&result.target==='scenes.scrollPosition'&&result.requested===value&&result.context===before.context))throw Error(result.error?.code||'VIEWPORT_EXECUTION_NOT_KNOWN_NO_RETRY');
 const deadline=Date.now()+4000;let after;
 do{await scope();after=await read('scenes.scrollPosition');if(after.value===value&&Number.isFinite(after.observedRevision)&&after.observedRevision>before.observedRevision&&after.context===before.context)break;await new Promise(r=>setTimeout(r,80));}while(Date.now()<deadline);
 if(after.value!==value||!Number.isFinite(before.observedRevision)||!Number.isFinite(after.observedRevision)||after.observedRevision<=before.observedRevision||after.context!==before.context)throw Error('VIEWPORT_READBACK_MISMATCH_NO_RETRY');
 return {result,before,after};
}
try{
 const current=await health();
 await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp')));
 const before=await capture();
 if(before.state.identity.projectRootId!==root||before.state.sceneCount!==8||before.state.scenes.some(s=>s.clipCount!==0)||!inactive(before.state)||!same(before.state.tracks.tracks.map(t=>t.id),originalIds)||before.state.tracks.master.id!==root)throw Error('ORIGINAL_EMPTY_PROJECT_GUARD_FAILED');
 await writeFile(preflight,JSON.stringify({timestamp:new Date().toISOString(),status:'READ_ONLY_PREFLIGHT_PASS',...current,mutatingRequestsIssued:0,before},null,2)+'\n');
 if(!run){console.log(JSON.stringify({status:'READ_ONLY_PREFLIGHT_PASS',mutatingRequestsIssued:0}));}
 else{
  if(await readFile(journalFile,'utf8').catch(e=>{if(e.code==='ENOENT')return null;throw e;}))throw Error('EXISTING_JOURNAL_DO_NOT_REPLAY');
  journal={startedAt:new Date().toISOString(),testedBuildId:build,projectRootId:root,marker:'MCP own viewport scene '+Date.now(),before,actions:[],status:'STARTED',completed:false};
  await writeFile(journalFile,JSON.stringify(journal,null,2)+'\n',{flag:'wx'});
  journal.create=await action('bitwig_create_scene',{expectedCount:8,confirm:true});
  const added=ok(await call('bitwig_list_scenes'));
  if(!added.complete||added.totalItems!==9||!same(metadata(added.items.slice(0,8)),metadata(before.state.scenes))||added.items[8].clipCount!==0)throw Error('OWN_NEW_SCENE_NOT_PROVEN');
  journal.ownedIndex=8;journal.added=added;await save();
  journal.rename=await action('bitwig_control_scene',{sceneIndex:8,expectedCount:9,expectedName:added.items[8].name,action:'rename',newName:journal.marker,confirm:true});
  const owned=ok(await call('bitwig_list_scenes'));
  if(owned.totalItems!==9||owned.items[8].name!==journal.marker||owned.items[8].clipCount!==0||!same(metadata(owned.items.slice(0,8)),metadata(before.state.scenes)))throw Error('OWN_SCENE_CHANGED');
  journal.viewportLast=await setViewport(8);await save();
  // Fresh identity and exact metadata immediately precede deletion, with native guards again in the tool.
  const fresh=ok(await call('bitwig_list_scenes'));
  if(fresh.totalItems!==9||fresh.items[8].name!==journal.marker||fresh.items[8].clipCount!==0||(await read('scenes.scrollPosition')).value!==8)throw Error('DELETE_LAST_WINDOW_PRECONDITION_FAILED');
  journal.delete=await action('bitwig_control_scene',{sceneIndex:8,expectedCount:9,expectedName:journal.marker,action:'delete',confirm:true});
  journal.afterDeleteCount=await read('scenes.itemCount');journal.afterDeleteViewport=await read('scenes.scrollPosition');await save();
  if(journal.delete.executed!==true||journal.afterDeleteCount.value!==8||journal.afterDeleteViewport.value!==7)throw Error('CLAMPED_VIEWPORT_NOT_PROVEN_NO_DELETE_RETRY');
  journal.restoreViewport=await setViewport(before.ui['scenes.scrollPosition']);await save();
  journal.after=await capture();journal.finalHealth=await health();
  const after=journal.after;
  const checks={knownCreate:journal.create.executed===true,knownRename:journal.rename.executed===true,knownDelete:journal.delete.executed===true,clampedToNewLastScene:journal.afterDeleteCount.value===8&&journal.afterDeleteViewport.value===7,completeOriginalStructure:playbackStructureSame(before.state,after.state),allOriginalSceneMetadata:same(metadata(before.state.scenes),metadata(after.state.scenes)),ownSceneRemoved:!after.state.scenes.some(s=>s.name===journal.marker)&&after.state.sceneCount===8,tracksAndMixer:same(before.state.tracks.tracks,after.state.tracks.tracks)&&same(before.state.tracks.master,after.state.tracks.master),inactive:inactive(after.state),sceneSelection:same(before.selection.selectedSceneIndices,after.selection.selectedSceneIndices),primarySelection:before.trackSelection.primaryTrackId===after.trackSelection.primaryTrackId,editorSelection:same(before.trackSelection.editorTrackIds,after.trackSelection.editorTrackIds),mixerSelection:same(before.trackSelection.mixerTrackIds,after.trackSelection.mixerTrackIds),viewportRestored:after.ui['scenes.scrollPosition']===before.ui['scenes.scrollPosition'],uiAndPosition:same(before.ui,after.ui),matchingBuild:journal.finalHealth.buildMatches};
  const passed=Object.values(checks).every(Boolean);
  journal.completedAt=new Date().toISOString();journal.completed=true;journal.status=passed?'LIVE_SCENE_VIEWPORT_SCOPED_PASS':'INCOMPLETE';journal.checks=checks;await save();
  const report={timestamp:journal.completedAt,status:journal.status,testedBuildId:build,journal:journalFile,checks,cleanupComplete:checks.ownSceneRemoved&&checks.allOriginalSceneMetadata&&checks.inactive,baselineOfThisFixtureRestored:passed,previousSceneStopFullBaselineRestored:false,mutatingToolRequests:journal.actions.length,scope:'One new empty Scene; last-window delete and clamped viewport observed independently. Comparison to immediate pre-fixture state only. No replay of old fixtures or transport restoration; no notes/audio/recording/semantic event acceptance.'};
  await writeFile(reportFile,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));if(!passed)process.exitCode=1;
 }
}catch(e){
 if(journal){journal.status='INTERRUPTED_DO_NOT_REPLAY';journal.failure=String(e.message);journal.completed=false;await save();}
 const failure={timestamp:new Date().toISOString(),status:'NOT_EXECUTED_OR_INTERRUPTED',error:String(e.message),journalCreated:!!journal,automaticRetry:false};
 if(!journal)await writeFile(preflight,JSON.stringify(failure,null,2)+'\n');
 console.error(JSON.stringify(failure));process.exitCode=1;
}finally{await client.close();}
