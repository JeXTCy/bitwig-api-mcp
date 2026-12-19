import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {writeFile,readFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import {equivalentContent as same} from '../src/tracks.mjs';
import {sceneStopMatch} from '../src/scene-stop.mjs';

// Bounded, read-only concurrency test. No API invoke/set, paging fixture or MIDI/audio mutation.
const endpoint='http://127.0.0.1:8875/mcp';
const rootId='198e92c4-0729-43aa-bdd3-e39418ab12df';
const paths=['application.projectName','project.getRootTrackGroup.channelId','transport.isPlaying','transport.getPosition','transport.playStartPosition','transport.isMetronomeEnabled','tracks.itemCount','transport.tempo'];
const clients=[],samples=[],requests=[],checks={};let sampling=false,samplePromise,report;
const ok=r=>{if(!r?.success)throw Error(r?.error?.code||r?.state||'READ_FAILED');return r;};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const health=async()=>{const start=performance.now(),r=await fetch(new URL('/health',endpoint),{signal:AbortSignal.timeout(3000)});if(!r.ok)throw Error('HEALTH_HTTP_ERROR');return {data:await r.json(),durationMs:performance.now()-start,at:new Date().toISOString()};};
const call=async(c,name,args={})=>{const r=await c.callTool({name,arguments:args},undefined,{timeout:20000});return r.structuredContent||JSON.parse(r.content[0].text);};
try {
  const sourceBuild=JSON.parse(await readFile(new URL('../build-info.json',import.meta.url),'utf8'));
  const initialHealth=await health();
  if(!initialHealth.data.bitwigConnected||!initialHealth.data.buildMatches||initialHealth.data.state.projectName!=='New 1'||initialHealth.data.state.playing!==false||initialHealth.data.pendingCommands!==0)throw Error('Freigegebener gestoppter Runtime-Scope nicht bestätigt.');
  for(let index=0;index<4;index++) {const client=new Client({name:'bounded-parallel-read-'+index,version:'0.1.0'});clients.push(client);await client.connect(new StreamableHTTPClientTransport(new URL(endpoint)));}
  const c=clients[0],expected={};
  for(const path of paths)expected[path]=ok(await call(c,'bitwig_api_read',{path})).value;
  if(expected['application.projectName']!=='New 1'||expected['project.getRootTrackGroup.channelId']!==rootId||expected['transport.isPlaying']!==false||expected['tracks.itemCount']!==4)throw Error('Originalprojekt/Root/Trackanzahl nicht bestätigt.');
  const before=ok(await call(c,'bitwig_get_scene_playback'));
  const selectionBefore=ok(await call(c,'bitwig_get_track_selection'));
  const sceneSelectionBefore=ok(await call(c,'bitwig_get_scene_selection'));
  if(before.sceneCount!==8||before.tracks.count!==3||Object.values(before.clips).flat().some(s=>s.hasContent||['isPlaying','isRecording','isPlaybackQueued','isRecordingQueued','isStopQueued'].some(k=>s[k]!==false)))throw Error('Originale leere Launcher-Matrix nicht bestätigt.');
  report={timestamp:new Date().toISOString(),status:'RUNNING',sourceBuildId:sourceBuild.buildId,testedBuildId:initialHealth.data.state.buildId,testedOnSourceBuild:initialHealth.data.state.buildId===sourceBuild.buildId,endpoint,scope:'New 1: four official SDK HTTP clients; 32 public scalar API reads in eight synchronized batches; no mutating tools, no audio stress or queue saturation',mutatingRequestsIssued:0,clients:4,totalReadRequests:32,expected,before,selectionBefore,sceneSelectionBefore,initialHealth,checks,requests,healthSamples:samples};
  sampling=true;samplePromise=(async()=>{while(sampling){try {samples.push(await health());}catch(e){samples.push({at:new Date().toISOString(),error:e.message});}if(sampling)await sleep(50);}})();
  const started=performance.now();
  for(let round=0;round<8;round++) {
    const results=await Promise.allSettled(clients.map(async(client,index)=>{
      const path=paths[(round+index)%paths.length],start=performance.now();
      try {const r=await call(client,'bitwig_api_read',{path});const entry={round,client:index,path,durationMs:performance.now()-start,success:r.success,verified:r.verified,value:r.value,matchesBaseline:r.success===true&&same(r.value,expected[path])};requests.push(entry);if(!entry.matchesBaseline)throw Error('READBACK_OR_CONCURRENT_MISMATCH');}
      catch(e){if(!requests.some(r=>r.round===round&&r.client===index))requests.push({round,client:index,path,durationMs:performance.now()-start,error:e.message,success:false,matchesBaseline:false});throw e;}
    }));
    if(results.some(r=>r.status==='rejected'))throw Error('Parallele Reads nicht vollständig bestätigt; keine weitere Batch.');
    await sleep(50);
  }
  report.parallelDurationMs=performance.now()-started;
  sampling=false;await samplePromise;
  report.after=ok(await call(c,'bitwig_get_scene_playback'));
  report.selectionAfter=ok(await call(c,'bitwig_get_track_selection'));
  report.sceneSelectionAfter=ok(await call(c,'bitwig_get_scene_selection'));
  report.finalValues={};for(const path of paths)report.finalValues[path]=ok(await call(c,'bitwig_api_read',{path})).value;
  report.finalHealth=await health();
  const observedHealthy=samples.filter(s=>s.data);
  checks.all32ReadsMatch=requests.length===32&&requests.every(r=>r.matchesBaseline);
  checks.noHealthTimeout=samples.length>0&&samples.every(s=>!!s.data);
  checks.sameBuildConnectedThroughout=observedHealthy.every(s=>s.data.bitwigConnected&&s.data.buildMatches&&s.data.state.buildId===report.testedBuildId);
  checks.sameRootAndProject=report.after.identity.project==='New 1'&&report.after.identity.projectRootId===rootId;
  checks.launcherMatrixUnchanged=sceneStopMatch(before,report.after,[]);
  checks.scalarValuesUnchanged=same(expected,report.finalValues);
  checks.editorMixerSelectionUnchanged=same(selectionBefore.editorTrackIds,report.selectionAfter.editorTrackIds)&&same(selectionBefore.mixerTrackIds,report.selectionAfter.mixerTrackIds)&&selectionBefore.primaryTrackId===report.selectionAfter.primaryTrackId;
  checks.sceneSelectionUnchanged=same(sceneSelectionBefore.selectedSceneIndices,report.sceneSelectionAfter.selectedSceneIndices);
  checks.stoppedAndDrained=report.finalHealth.data.state.playing===false&&report.finalHealth.data.pendingCommands===0&&report.finalHealth.data.state.pendingCommands===0;
  const sorted=requests.map(r=>r.durationMs).sort((a,b)=>a-b);
  report.metrics={minRequestMs:sorted[0],medianRequestMs:sorted[Math.floor(sorted.length/2)],p95RequestMs:sorted[Math.ceil(sorted.length*.95)-1],maxRequestMs:sorted.at(-1),healthSamples:samples.length,maxHealthRequestMs:Math.max(...observedHealthy.map(s=>s.durationMs)),maxObservedNodePending:Math.max(...observedHealthy.map(s=>s.data.pendingCommands)),maxObservedNativePending:Math.max(...observedHealthy.map(s=>s.data.state.pendingCommands)),distinctHeartbeatTimes:new Set(observedHealthy.map(s=>s.data.state.observedAt)).size};
  report.audioQualityVerified=false;report.backpressureSaturationVerified=false;report.concurrentWritesVerified=false;report.longRunningVerified=false;
  report.status=Object.values(checks).every(v=>v===true)?'LIVE_BOUNDED_PARALLEL_READ_PASS':'LIVE_BOUNDED_PARALLEL_READ_INCOMPLETE';
  if(report.status!=='LIVE_BOUNDED_PARALLEL_READ_PASS')throw Error('Abschlussprüfung unvollständig.');
} catch(e) {
  report??={timestamp:new Date().toISOString(),mutatingRequestsIssued:0};report.status='LIVE_BOUNDED_PARALLEL_READ_FAILED';report.error=e.message;process.exitCode=1;
} finally {
  sampling=false;await samplePromise;
  const closed=await Promise.allSettled(clients.map(c=>c.close()));
  report.clientsClosed=closed.every(r=>r.status==='fulfilled');
  await writeFile(new URL('../docs/RUNTIME_PARALLEL_READ.json',import.meta.url),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({status:report.status,testedBuildId:report.testedBuildId,testedOnSourceBuild:report.testedOnSourceBuild,metrics:report.metrics,checks:report.checks,error:report.error,mutatingRequestsIssued:0}));
}
