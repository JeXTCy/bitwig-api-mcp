import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {readFile,writeFile} from 'node:fs/promises';
import {playbackStructureSame} from '../src/scene-playback.mjs';
const file='logs/scene-stop-launcher-focus-observed-recovery.json',j=JSON.parse(await readFile('logs/scene-stop-journal.json','utf8'));
const prior=JSON.parse(await readFile('logs/scene-stop-launcher-focus-recovery.json','utf8'));
if(!prior.lateVisibilityReadback?.restoreVerified||prior.actions.length!==2||prior.actions.some(a=>a.name!=='bitwig_api_invoke'||a.args.path!=='arranger.isClipLauncherVisible'||a.result.executed!==true))throw Error('Vorheriger Versuch nicht eindeutig beendet/restauriert; Fokus/SelectNone dürfen nicht wiederholt werden.');
if(await readFile(file,'utf8').catch(()=>null))throw Error('Begonnene Fokus-Restoration nicht wiederholen.');
const c=new Client({name:'own-scene-selection-launcher-focus',version:'1'}),report={startedAt:new Date().toISOString(),testedBuildId:j.testedBuildId,actions:[],completed:false,sourceJournal:'logs/scene-stop-journal.json',priorSelectionAttempt:'logs/scene-stop-selection-recovery.json',reason:'Application.selectNone depends on selection focus; explicit measured hide then discovered launcher focus action establishes a different UI context. No position or structural replay.'};
const save=()=>writeFile(file,JSON.stringify(report,null,2)+'\n');await save();
try{
 await c.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp')));
 const call=async(name,args={})=>{const raw=await c.callTool({name,arguments:args},undefined,{timeout:180000});return raw.structuredContent||JSON.parse(raw.content[0].text);};
 const ok=r=>{if(!r.success)throw Error(r.error?.code||r.state);return r;};
 const read=async path=>ok(await call('bitwig_api_read',{path})).value;
 const conditions=()=>[{path:'application.projectName',value:'New 1'},{path:'project.getRootTrackGroup.channelId',value:j.before.identity.projectRootId},{path:'scenes.itemCount',value:8},{path:'tracks.itemCount',value:4},{path:'transport.isPlaying',value:false}];
 const guard=async()=>{for(const p of conditions())if(await read(p.path)!==p.value)throw Error('Frischer Fokus-Restaurationsscope verändert.');};
 const action=async(name,args)=>{await guard();const a={name,args,submittedAt:new Date().toISOString(),result:{executed:null,state:'REQUEST_SUBMITTED'}};report.actions.push(a);await save();a.result=await call(name,args);await save();return a.result;};
 const visiblePath='arranger.isClipLauncherVisible';
 const waitVisibility=async(value,previous)=>{
  const deadline=Date.now()+4000,reads=[];let actual;
  do{await guard();actual=ok(await call('bitwig_api_read',{path:visiblePath}));reads.push(actual);if(actual.value===value&&actual.observedRevision>previous.observedRevision)break;await new Promise(resolve=>setTimeout(resolve,150));}while(Date.now()<deadline);
  report.visibilityReads??=[];report.visibilityReads.push({previous,requested:value,actual,reads});await save();
  if(actual.value!==value||actual.observedRevision<=previous.observedRevision)throw Error('Sichtbarkeit nach begrenzter unabhängiger Beobachtung nicht bestätigt; kein erneuter Setter.');
  return actual;
 };
 const visibility=async value=>{
  const before=ok(await call('bitwig_api_read',{path:visiblePath}));if(before.value===value)return;
  const context=ok(await call('bitwig_api_inspect',{path:visiblePath})).data.context;
  const r=await action('bitwig_api_invoke',{path:visiblePath,method:'set',args:[value],context,confirm:true,preconditions:[...conditions(),{path:visiblePath,value:before.value}]});
  if(r.executed!==true)throw Error('Sichtbarkeitssetter nicht eindeutig ausgeführt.');
  await waitVisibility(value,before);
 };
 await guard();const health=await fetch('http://127.0.0.1:8875/health').then(r=>r.json());if(!health.bitwigConnected||!health.buildMatches||health.state.buildId!==j.testedBuildId)throw Error('Geladener Fixture-Build geändert.');
 report.before=ok(await call('bitwig_get_scene_playback'));report.selectionBefore=ok(await call('bitwig_get_scene_selection'));report.trackSelectionBefore=ok(await call('bitwig_get_track_selection'));report.launcherVisibleBefore=await read(visiblePath);report.timelineVisibleBefore=await read('arranger.isTimelineVisible');report.positionBefore=await read('transport.playPosition');await save();
 if(!playbackStructureSame(j.before,report.before)||report.before.scenes.some(s=>s.clipCount!==0)||JSON.stringify(report.selectionBefore.selectedSceneIndices)!=='[7]'||j.selectionBefore.selectedSceneIndices.length!==0||report.trackSelectionBefore.primaryTrackId!==j.trackSelectionBefore.primaryTrackId||report.launcherVisibleBefore!==true)throw Error('Genaue leere Originalstruktur/Fokus-Restoration nicht bestätigt.');
 const actions=ok(await call('bitwig_list_actions')).data;
 const focus=actions.find(a=>a.id==='focus_or_toggle_clip_launcher');if(!focus||!/Clip-Launcher.*fokussieren/i.test(focus.name))throw Error('Exakte tatsächliche Fokus-Action fehlt.');report.discoveredFocusAction=focus;await save();
 try{
  await visibility(false);
  const beforeFocus=ok(await call('bitwig_api_read',{path:visiblePath}));
  const focused=await action('bitwig_invoke_action',{actionId:focus.id,confirm:true,preconditions:[...conditions(),{path:visiblePath,value:false}],editorSelectionGuard:{projectName:'New 1',expectedCount:4,primaryTrackId:j.trackSelectionBefore.primaryTrackId,trackIds:j.trackSelectionBefore.editorTrackIds}});
  if(focused.executed!==true)throw Error('Fokus-Action nicht eindeutig ausgeführt.');
  report.visibleAfterFocus=(await waitVisibility(true,beforeFocus)).value;await save();
  const context=ok(await call('bitwig_api_inspect',{path:'application'})).data.context;
  const clear=await action('bitwig_api_invoke',{path:'application',method:'selectNone',args:[],context,confirm:true,preconditions:[...conditions(),{path:visiblePath,value:true}]});if(clear.executed!==true)throw Error('Deselect im neuen Launcher-Kontext nicht eindeutig ausgeführt.');
  const selectionDeadline=Date.now()+4000;report.selectionReads=[];
  do{await guard();report.afterClear=ok(await call('bitwig_get_scene_selection'));report.selectionReads.push(report.afterClear);await save();if(report.afterClear.selectedSceneIndices.length===0)break;await new Promise(resolve=>setTimeout(resolve,150));}while(Date.now()<selectionDeadline);
 }finally{
  await guard();if(await read(visiblePath)!==report.launcherVisibleBefore)await visibility(report.launcherVisibleBefore);
  for(const mode of ['editor','mixer'])ok(await action('bitwig_select_track',{track:{id:j.trackSelectionBefore.primaryTrackId},expectedName:j.before.tracks.tracks.find(t=>t.id===j.trackSelectionBefore.primaryTrackId).name,mode,confirm:true}));
 }
 report.after=ok(await call('bitwig_get_scene_playback'));report.selection=ok(await call('bitwig_get_scene_selection'));report.trackSelection=ok(await call('bitwig_get_track_selection'));report.visibilityAfter={launcher:await read(visiblePath),timeline:await read('arranger.isTimelineVisible')};report.positionAfter=await read('transport.playPosition');
 report.checks={structure:playbackStructureSame(j.before,report.after),selection:report.selection.selectedSceneIndices.length===0,primaryTrack:report.trackSelection.primaryTrackId===j.trackSelectionBefore.primaryTrackId,editorSelection:JSON.stringify(report.trackSelection.editorTrackIds)===JSON.stringify(j.trackSelectionBefore.editorTrackIds),mixerSelection:JSON.stringify(report.trackSelection.mixerTrackIds)===JSON.stringify(j.trackSelectionBefore.mixerTrackIds),launcherVisibility:report.visibilityAfter.launcher===report.launcherVisibleBefore,timelineVisibility:report.visibilityAfter.timeline===report.timelineVisibleBefore,stopped:report.after.playback.isPlaying===false,positionUnchanged:report.positionAfter===report.positionBefore};report.completed=Object.values(report.checks).every(Boolean);report.finishedAt=new Date().toISOString();await save();console.log(JSON.stringify({completed:report.completed,checks:report.checks,selection:report.selection.selectedSceneIndices}));if(!report.completed)process.exitCode=1;
}catch(e){report.error=e.message;await save();console.error(e.message);process.exitCode=1;}finally{await c.close();}
