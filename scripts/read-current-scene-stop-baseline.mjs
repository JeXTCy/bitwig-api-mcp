import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {writeFile} from 'node:fs/promises';
const c=new Client({name:'current-scene-stop-baseline',version:'0.1.0'});
try {
 await c.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp')));
 const call=async(name,args={})=>{const raw=await c.callTool({name,arguments:args},undefined,{timeout:180000});return raw.structuredContent||JSON.parse(raw.content[0].text);};
 const ok=r=>{if(!r.success)throw Error(r.error?.code||r.state);return r;},read=async path=>ok(await call('bitwig_api_read',{path})).value;
 const health=await fetch('http://127.0.0.1:8875/health').then(r=>r.json());
 const playback=ok(await call('bitwig_get_scene_playback')),sceneSelection=ok(await call('bitwig_get_scene_selection')),trackSelection=ok(await call('bitwig_get_track_selection'));
 const ui={};for(const path of ['application.projectName','project.getRootTrackGroup.channelId','application.panelLayout','project.getShownTopLevelTrackGroup.channelId','transport.getPosition','transport.playPosition','transport.playStartPosition','transport.isPlaying','transport.isMetronomeEnabled'])ui[path]=await read(path);
 const trackPlayback={};for(const t of playback.tracks.tracks)trackPlayback[t.id]={isStopped:await read('tracks.'+t.index+'.isStopped'),isQueuedForStop:await read('tracks.'+t.index+'.isQueuedForStop')};
 const report={timestamp:new Date().toISOString(),currentBuildId:health.state.buildId,bitwigConnected:health.bitwigConnected,buildMatches:health.buildMatches,mutatingRequestsIssued:0,playback,sceneSelection,trackSelection,ui,trackPlayback,originalHistoricalRootId:'198e92c4-0729-43aa-bdd3-e39418ab12df',sameHistoricalRoot:playback.identity.projectRootId==='198e92c4-0729-43aa-bdd3-e39418ab12df'};
 await writeFile('docs/SCENE_STOP_START_BASELINE.json',JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({build:report.currentBuildId,identity:playback.identity,tracks:playback.tracks.tracks,master:playback.tracks.master,sceneCount:playback.sceneCount,clipCount:playback.scenes.reduce((n,s)=>n+s.clipCount,0),sceneSelection:sceneSelection.selectedSceneIndices,trackSelection:{primary:trackSelection.primaryTrackId,editor:trackSelection.editorTrackIds,mixer:trackSelection.mixerTrackIds},ui,trackPlayback,sameHistoricalRoot:report.sameHistoricalRoot}));
}finally{await c.close();}
