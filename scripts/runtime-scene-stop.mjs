import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {readFile,writeFile} from 'node:fs/promises';
import {equivalentContent as same} from '../src/tracks.mjs';
import {playbackStructureSame} from '../src/scene-playback.mjs';
import {sceneStopMatch} from '../src/scene-stop.mjs';

const journalFile=new URL('../logs/scene-stop-journal.json',import.meta.url);
const phase=process.argv[2],client=new Client({name:'own-scene-stop-acceptance',version:'0.1.0'});
const flags=['isPlaying','isRecording','isPlaybackQueued','isRecordingQueued','isStopQueued'];
const reference=JSON.parse(await readFile(phase==='init'?new URL('../docs/SCENE_STOP_START_BASELINE.json',import.meta.url):journalFile,'utf8'));
const rootId=phase==='init'?reference.playback.identity.projectRootId:reference.before.identity.projectRootId;
const requiredBuild='2d63fc6a5fd51968931e4dcf57848655aa049cd06cce96abe4bcee82695b7dbb';
const ok=r=>{if(!r?.success)throw Error(r?.error?.code||r?.state||'REQUEST_FAILED');return r;};
const inactive=r=>Object.values(r.clips).flat().every(s=>flags.every(k=>s[k]===false));
let j;
const save=()=>writeFile(journalFile,JSON.stringify(j,null,2)+'\n');
try {
  await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp')));
  const call=async(name,args={})=>{const r=await client.callTool({name,arguments:args},undefined,{timeout:300000});return r.structuredContent||JSON.parse(r.content[0].text);};
  const read=async path=>ok(await call('bitwig_api_read',{path})).value;
  const capture=async()=>ok(await call('bitwig_get_scene_playback'));
  const ui=async()=>({layout:await read('application.panelLayout'),shownRoot:await read('project.getShownTopLevelTrackGroup.channelId'),position:await read('transport.getPosition'),playPosition:await read('transport.playPosition'),playStart:await read('transport.playStartPosition'),metronome:await read('transport.isMetronomeEnabled')});
  const health=await fetch('http://127.0.0.1:8875/health').then(r=>r.json());
  const build=JSON.parse(await readFile(new URL('../build-info.json',import.meta.url),'utf8'));
  if(!health.bitwigConnected||!health.buildMatches||health.state.buildId!==requiredBuild||build.buildId!==requiredBuild)throw Error('Neue Source/HTTP/Bitwig-Build-ID nicht bestätigt.');
  const guard=async()=>{if(await read('application.projectName')!=='New 1'||await read('project.getRootTrackGroup.channelId')!==rootId)throw Error('PROJECT_SCOPE_CHANGED');};
  await guard();
  const trackModes=async tracks=>{const result={};for(const t of tracks) {const path='tracks.'+t.index;if(await read(path+'.channelId')!==t.id)throw Error('TRACK_SCOPE_CHANGED');result[t.id]={isStopped:await read(path+'.isStopped'),isQueuedForStop:await read(path+'.isQueuedForStop')};}return result;};
  if(phase==='init') {
    if(await readFile(journalFile,'utf8').catch(()=>null))throw Error('Vorhandenes Journal nicht überschreiben.');
    const before=await capture(),selectionBefore=ok(await call('bitwig_get_scene_selection')),trackSelectionBefore=ok(await call('bitwig_get_track_selection'));
    if(reference.currentBuildId!==requiredBuild||!reference.bitwigConnected||!reference.buildMatches||before.identity.project!=='New 1'||before.identity.projectRootId!==rootId||before.tracks.count!==3||before.sceneCount!==8||before.playback.isPlaying!==false||!inactive(before)||Object.values(before.clips).flat().some(s=>s.hasContent)||!playbackStructureSame(reference.playback,before)||!same(selectionBefore.selectedSceneIndices,reference.sceneSelection.selectedSceneIndices)||trackSelectionBefore.primaryTrackId!==reference.trackSelection.primaryTrackId||!same(trackSelectionBefore.editorTrackIds,reference.trackSelection.editorTrackIds)||!same(trackSelectionBefore.mixerTrackIds,reference.trackSelection.mixerTrackIds)||before.tracks.tracks.some(t=>['Kick','Bass'].includes(t.name))||['isArrangerRecordEnabled','isArrangerAutomationWriteEnabled','isClipLauncherAutomationWriteEnabled'].some(k=>before.playback[k]!==false))throw Error('Frisch beobachtete freigegebene New1-Originalstruktur nicht bestätigt.');
    const initialUi=await ui();if(initialUi.position!==0||initialUi.playPosition!==0||initialUi.playStart!==0)throw Error('Frische Position0-Baseline nicht bestätigt.');
    j={startedAt:new Date().toISOString(),testedBuildId:requiredBuild,before,selectionBefore,trackSelectionBefore,uiBefore:initialUi,trackModesBefore:await trackModes(before.tracks.tracks),originalPositionTarget:0,referenceBaseline:'docs/SCENE_STOP_START_BASELINE.json',historicalScopeChanged:!reference.sameHistoricalRoot,marker:'MCP own scene stop '+Date.now(),ownedTracks:[],ownedSceneIndices:[],actions:[],stages:{},completed:false};
    await save();console.log(JSON.stringify({initialized:true,build:requiredBuild,ui:j.uiBefore}));
  } else {
    j=JSON.parse(await readFile(journalFile,'utf8'));
    if(j.completed||j.testedBuildId!==requiredBuild||j.stages[phase])throw Error('Begonnene Phase nicht wiederholen oder Build wechseln.');
    j.stages[phase]={beganAt:new Date().toISOString(),testedBuildId:requiredBuild,completed:false};await save();
    const stage=j.stages[phase];
    const action=async(name,args)=>{await guard();const entry={phase,name,args,submittedAt:new Date().toISOString(),result:{executed:null,executionUnknown:true,state:'REQUEST_SUBMITTED'}};j.actions.push(entry);await save();entry.result=await call(name,args);await save();return entry.result;};
    if(phase==='fixture') {
      const current=await capture();if(!playbackStructureSame(j.before,current)||!inactive(current)||current.playback.isPlaying)throw Error('Originalbaseline vor Fixture verändert.');
      for(let index=8;index<=18;index++) {
        const scenes=ok(await call('bitwig_list_scenes'));
        if(scenes.totalItems!==index||!same(scenes.items.slice(0,8),j.before.scenes))throw Error('Originalscene-Präfix verändert.');
        const made=ok(await action('bitwig_create_scene',{expectedCount:index,confirm:true}));
        if(made.scene.sceneIndex!==index||made.scene.clipCount!==0)throw Error('Eigene Scene nicht bestätigt.');
        j.ownedSceneIndices.push(index);await save();
        ok(await action('bitwig_control_scene',{sceneIndex:index,expectedName:made.scene.name,expectedCount:index+1,action:'rename',newName:j.marker+' '+index,confirm:true}));
      }
      for(const name of ['Kick','Bass']) {
        const tracks=ok(await call('bitwig_list_tracks'));if(tracks.tracks.some(t=>t.name===name))throw Error('Name bereits belegt.');
        const made=ok(await action('bitwig_create_track',{type:'instrument',name,position:-1,confirm:true}));
        j.ownedTracks.push({id:made.track.id,name});await save();
        for(const[property,value]of[['mute',true],['arm',false]])ok(await action('bitwig_set_track_property',{track:{id:made.track.id},property,value,confirm:true}));
        ok(await action('bitwig_create_note_clip',{track:{id:made.track.id},sceneIndex:17,lengthBeats:4,confirm:true}));
        if(name==='Bass')ok(await action('bitwig_create_note_clip',{track:{id:made.track.id},sceneIndex:18,lengthBeats:4,confirm:true}));
      }
      stage.after=await capture();
      if(stage.after.sceneCount!==19||stage.after.tracks.count!==5||stage.after.scenes[17].clipCount!==2||stage.after.scenes[18].clipCount!==1||!same(stage.after.scenes.slice(0,8),j.before.scenes)||!inactive(stage.after))throw Error('Fixture nicht vollständig bestätigt.');
      stage.completed=true;
    } else if(phase==='playback') {
      if(!j.stages.fixture?.completed)throw Error('Fixture fehlt.');
      const kick=j.ownedTracks.find(t=>t.name==='Kick'),bass=j.ownedTracks.find(t=>t.name==='Bass');
      const stopArgs=(index,ids)=>({sceneIndex:index,expectedName:j.marker+' '+index,expectedCount:19,expectedTrackIds:ids,confirm:true,waitMs:12000});
      const check=(name,value)=>{stage.checks??={};stage.checks[name]=value; if(!value)throw Error(name);};
      ok(await action('bitwig_launch_clip',{track:{id:kick.id},sceneIndex:17}));
      ok(await action('bitwig_launch_clip',{track:{id:bass.id},sceneIndex:18}));
      stage.foreignBefore=await capture();await save();
      check('separateTracksPlayingDifferentScenes',stage.foreignBefore.clips[kick.id][17].isPlaying===true&&stage.foreignBefore.clips[bass.id][18].isPlaying===true);
      const dry=ok(await action('bitwig_stop_scene',{...stopArgs(17,[kick.id]),dryRun:true}));stage.afterDry=await capture();await save();
      check('dryRunHasNoStop',dry.executed===false&&dry.verified===false&&sceneStopMatch(stage.foreignBefore,stage.afterDry,[]));
      const stale=await action('bitwig_stop_scene',stopArgs(17,[kick.id,bass.id]));stage.afterStale=await capture();await save();
      check('staleAffectedTrackListRejected',stale.executed===false&&stale.error?.code==='STALE_TARGET'&&sceneStopMatch(stage.foreignBefore,stage.afterStale,[]));
      stage.singleReceipt=ok(await action('bitwig_stop_scene',stopArgs(17,[kick.id])));stage.afterSingle=await capture();await save();
      stage.afterSingleTrackModes=await trackModes(stage.afterSingle.tracks.tracks);await save();
      check('singleTrackStopReadback',stage.singleReceipt.executed===true&&stage.singleReceipt.verified===true&&same(stage.singleReceipt.completedTrackIds,[kick.id])&&sceneStopMatch(stage.foreignBefore,stage.afterSingle,[kick.id]));
      check('foreignBassScene18StillPlaying',stage.afterSingle.clips[bass.id][18].isPlaying===true);
      check('independentSingleTrackStoppedValue',stage.afterSingleTrackModes[kick.id].isStopped===true&&stage.afterSingleTrackModes[kick.id].isQueuedForStop===false&&stage.afterSingleTrackModes[bass.id].isStopped===false);
      const noop=ok(await action('bitwig_stop_scene',stopArgs(17,[])));stage.afterNoop=await capture();await save();
      check('inactiveSceneNoSetterWhileForeignPlaying',noop.executed===false&&noop.verified===true&&noop.alreadyStopped===true&&sceneStopMatch(stage.afterSingle,stage.afterNoop,[]));
      stage.bassReceipt=ok(await action('bitwig_stop_scene',stopArgs(18,[bass.id])));stage.afterBass=await capture();await save();
      check('bassOwnStopReadback',stage.bassReceipt.verified===true&&sceneStopMatch(stage.afterNoop,stage.afterBass,[bass.id]));
      ok(await action('bitwig_launch_scene',{sceneIndex:17,expectedName:j.marker+' 17',expectedCount:19,options:{quantization:'none',launchMode:'from_start'},confirm:true,waitMs:12000}));
      stage.multiBefore=await capture();await save();
      check('bothOwnScene17ClipsPlaying',j.ownedTracks.every(t=>stage.multiBefore.clips[t.id][17].isPlaying===true));
      stage.multiReceipt=ok(await action('bitwig_stop_scene',stopArgs(17,[kick.id,bass.id])));stage.afterMulti=await capture();await save();
      stage.afterMultiTrackModes=await trackModes(stage.afterMulti.tracks.tracks);await save();
      check('twoNativeTrackStopsConfirmed',stage.multiReceipt.verified===true&&stage.multiReceipt.receipts.length===2&&stage.multiReceipt.receipts.every(r=>r.result.executed===true)&&same([...stage.multiReceipt.completedTrackIds].sort(),[kick.id,bass.id].sort()));
      check('independentFullMatrixAfterTwoStops',sceneStopMatch(stage.multiBefore,stage.afterMulti,[kick.id,bass.id])&&inactive(stage.afterMulti));
      check('independentBothTrackStoppedValues',j.ownedTracks.every(t=>stage.afterMultiTrackModes[t.id].isStopped===true&&stage.afterMultiTrackModes[t.id].isQueuedForStop===false));
      check('originalMetadataPreserved',same(stage.afterMulti.scenes.slice(0,8),j.before.scenes)&&j.before.tracks.tracks.every(t=>same(Object.fromEntries(['id','name','type','volume','pan','mute','solo'].map(k=>[k,t[k]])),Object.fromEntries(['id','name','type','volume','pan','mute','solo'].map(k=>[k,stage.afterMulti.tracks.tracks.find(x=>x.id===t.id)?.[k]])))));
      check('transportStopNotIssuedByTool',stage.singleReceipt.transportStopIssued===false&&stage.bassReceipt.transportStopIssued===false&&stage.multiReceipt.transportStopIssued===false);
      stage.completed=true;
    } else if(phase==='cleanup'||phase==='cleanup_recovery') {
      let remainingSceneIndices=[...j.ownedSceneIndices].reverse();
      if(phase==='cleanup_recovery') {
        if(j.stages.cleanup?.completed||!j.stages.cleanup||!j.stages.playback?.completed)throw Error('Kein gescheiterter Cleanup-Scope.');
        const scenes=ok(await call('bitwig_list_scenes')),tracks=ok(await call('bitwig_list_tracks'));
        if(scenes.totalItems!==17||!scenes.complete||!same(scenes.items.slice(0,8),j.before.scenes)||scenes.items.slice(8).some((s,i)=>s.name!==j.marker+' '+(i+8)||s.clipCount!==0)||tracks.count!==3||!same(tracks.tracks.map(t=>t.id),j.before.tracks.tracks.map(t=>t.id))||j.ownedTracks.some(t=>tracks.tracks.some(x=>x.id===t.id))||await read('transport.isPlaying')!==false)throw Error('Frischer Cleanup-Recovery-Scope nicht bestätigt.');
        stage.independentStart={scenes,tracks,deletedScenesIndependentlyAbsent:[17,18]};await save();
        remainingSceneIndices=scenes.items.slice(8).map(s=>s.sceneIndex).reverse();
        const scroll=ok(await call('bitwig_api_read',{path:'scenes.scrollPosition'}));
        if(scroll.value!==0)ok(await action('bitwig_api_set_value',{path:'scenes.scrollPosition',value:0,expectedCurrent:scroll.value,context:scroll.context,confirm:true}));
        if(await read('scenes.scrollPosition')!==0)throw Error('Scene-Fenster0 nicht unabhängig bestätigt.');
      }
      const current=await capture();if(!inactive(current))throw Error('Aktive Launcher-Slots zuerst unabhängig prüfen; Cleanup nicht blind stoppen.');
      if(current.playback.isPlaying)ok(await action('bitwig_transport',{action:'stop'}));
      if(await read('transport.isPlaying')!==false)throw Error('Transport nicht gestoppt.');
      for(const t of phase==='cleanup_recovery'?[]:[...j.ownedTracks].reverse()) {
        const tracks=ok(await call('bitwig_list_tracks')),actual=tracks.tracks.find(x=>x.id===t.id);
        if(actual?.name!==t.name||j.before.tracks.tracks.some(x=>x.id===t.id))throw Error('Eigener Löschscope nicht bestätigt.');
        ok(await action('bitwig_delete_track',{trackId:t.id,expectedName:t.name,confirm:true}));
      }
      for(const index of remainingSceneIndices) {
        const scenes=ok(await call('bitwig_list_scenes')),scene=scenes.items[index];
        if(scenes.totalItems!==index+1||scene?.name!==j.marker+' '+index||scene.clipCount!==0||!same(scenes.items.slice(0,8),j.before.scenes))throw Error('Eigene Scene nicht eindeutig leer.');
        ok(await action('bitwig_control_scene',{sceneIndex:index,expectedName:scene.name,expectedCount:index+1,action:'delete',confirm:true}));
      }
      for(const t of j.before.tracks.tracks) {
        const actual=ok(await call('bitwig_get_track',{track:{id:t.id}}));
        const properties=actual.track||actual;
        if(properties.arm!==t.arm)ok(await action('bitwig_set_track_property',{track:{id:t.id},property:'arm',value:t.arm,confirm:true}));
      }
      for(const index of j.selectionBefore.selectedSceneIndices)ok(await action('bitwig_select_scene',{sceneIndex:index,expectedName:j.before.scenes[index].name,expectedCount:8,confirm:true}));
      const selected=j.before.tracks.tracks.find(t=>t.id===j.trackSelectionBefore.primaryTrackId);
      for(const mode of ['editor','mixer'])ok(await action('bitwig_select_track',{track:{id:selected.id},expectedName:selected.name,mode,confirm:true}));
      const cleanPlayback=await capture();if(!playbackStructureSame(j.before,cleanPlayback)||!inactive(cleanPlayback)||cleanPlayback.playback.isPlaying)throw Error('Originalstruktur vor letzter Baseline-Prüfung verändert.');
      const currentModes=await trackModes(cleanPlayback.tracks.tracks);
      if(!same(currentModes,j.trackModesBefore)) {
        if(Object.values(j.trackModesBefore).some(s=>s.isStopped!==false||s.isQueuedForStop!==false)||Object.values(currentModes).some(s=>s.isQueuedForStop!==false))throw Error('Arrangement-Rückstellung nicht zum ursprünglichen Track-Modus passend.');
        const context=ok(await call('bitwig_api_inspect',{path:'transport'})).data.context;
        const conditions=[{path:'application.projectName',value:'New 1'},{path:'project.getRootTrackGroup.channelId',value:rootId},{path:'transport.isPlaying',value:false},{path:'tracks.itemCount',value:4},...cleanPlayback.tracks.tracks.flatMap(t=>[{path:'tracks.'+t.index+'.channelId',value:t.id},{path:'tracks.'+t.index+'.isStopped',value:currentModes[t.id].isStopped}])];
        const receipt=await action('bitwig_api_invoke',{path:'transport',method:'returnToArrangement',args:[],context,confirm:true,preconditions:conditions});
        stage.arrangementReceipt=receipt;await save();if(receipt.executed!==true)throw Error('Arrangement-Rückstellung nicht eindeutig ausgeführt.');
        stage.arrangementModeReadback=await trackModes(cleanPlayback.tracks.tracks);await save();if(!same(stage.arrangementModeReadback,j.trackModesBefore))throw Error('Arrangement-Modi nicht unabhängig restauriert.');
      }
      const positionBeforeRestore=await read('transport.playPosition');
      if(positionBeforeRestore!==j.uiBefore.position) {
        const context=ok(await call('bitwig_api_inspect',{path:'transport'})).data.context;
        stage.positionReceipt=await action('bitwig_api_invoke',{path:'transport',method:'setPosition',args:[j.uiBefore.position],context,confirm:true,verifyPath:'transport.playPosition',expected:j.uiBefore.position,preconditions:[{path:'application.projectName',value:'New 1'},{path:'project.getRootTrackGroup.channelId',value:rootId},{path:'transport.isPlaying',value:false},{path:'tracks.itemCount',value:4},{path:'transport.playPosition',value:positionBeforeRestore}]});await save();
        // Once on this fresh project/fixture only. A mismatch stays incomplete; no retry.
      }
      stage.after=await capture();stage.selection=ok(await call('bitwig_get_scene_selection'));stage.trackSelection=ok(await call('bitwig_get_track_selection'));stage.ui=await ui();stage.trackModes=await trackModes(stage.after.tracks.tracks);await save();
      stage.checks={structure:playbackStructureSame(j.before,stage.after),inactive:inactive(stage.after),transportStopped:stage.after.playback.isPlaying===false,sceneSelection:same(stage.selection.selectedSceneIndices,j.selectionBefore.selectedSceneIndices),primaryTrack:stage.trackSelection.primaryTrackId===j.trackSelectionBefore.primaryTrackId,editorSelection:same(stage.trackSelection.editorTrackIds,j.trackSelectionBefore.editorTrackIds),mixerSelection:same(stage.trackSelection.mixerTrackIds,j.trackSelectionBefore.mixerTrackIds),ui:same(stage.ui,j.uiBefore),trackModes:same(stage.trackModes,j.trackModesBefore),originalPosition:stage.ui.position===j.originalPositionTarget&&stage.ui.playPosition===j.originalPositionTarget};
      stage.completed=Object.values(stage.checks).every(v=>v===true);j.completed=stage.completed;j.completedAt=new Date().toISOString();
      // Failed position writes from the prior fixture are never replayed here.
    } else throw Error('Phase init/fixture/playback/cleanup/cleanup_recovery erforderlich.');
    await save();console.log(JSON.stringify({phase,completed:stage.completed,checks:stage.checks,baselineRestored:j.completed}));
    if(!stage.completed)throw Error('Vollständige Phase noch nicht bestätigt; Receipts nicht erneut senden.');
  }
} catch(e) {
  if(j) {j.lastError={phase,message:e.message,at:new Date().toISOString()};await save();}
  console.error(e.message);process.exitCode=1;
} finally {await client.close();}
