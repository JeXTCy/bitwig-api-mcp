import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const json=async path=>JSON.parse((await readFile(path,'utf8')).replace(/^\uFEFF/,''));
const release=await json('docs/CURRENT_RELEASE.json'),proof=await json('docs/POSITION_PRIMING_CANDIDATE_NATIVE_READBACK.json');
assert.equal(proof.nativeVerified,true);assert.equal(proof.baselineRestored,true);assert.equal(proof.buildId,release.buildId);
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{};
const health=async()=>{const response=await fetch(new URL('/health',release.endpoint),{headers,signal:AbortSignal.timeout(8000)});assert.equal(response.status,200);return response.json();};
const scope=state=>{assert.equal(state.bitwigConnected,true);assert.equal(state.buildMatches,true);assert.equal(state.state.buildId,proof.buildId);assert.equal(state.state.extensionInstanceId,proof.extensionInstanceId);};
const before=await health();scope(before);
const {ownedSession}=await import(pathToFileURL(release.releaseDirectory+'/scripts/owned-session.mjs'));
const client=new Client({name:'current-runtime-independent-final-readback',version:'1'}),transport=new StreamableHTTPClientTransport(new URL(release.endpoint),{requestInit:{headers}}),guard=ownedSession(client,transport);
const report={timestamp:new Date().toISOString(),status:'CURRENT_POSITION_RUNTIME_CHECK_STARTED',buildId:release.buildId,extensionInstanceId:proof.extensionInstanceId,projectName:before.state.projectName,projectRootId:proof.projectRootId,positionPasses:[],nativeProof:'docs/POSITION_PRIMING_CANDIDATE_NATIVE_READBACK.json',nativeProofSha256:sha(await readFile('docs/POSITION_PRIMING_CANDIDATE_NATIVE_READBACK.json')),pendingCommandsBefore:before.pendingCommands,fullGoalComplete:false,foreignSessionsClosed:0,scope:'Frische SDK-/Getter-/Baseline-Abnahme des geladenen Builds. Kein vollständiger Public-API-/Musik-/Audio-Nachweis. Globale momentane Warteschlangenzähler sind kein Sitzungsausführungsnachweis.'};
const call=async(name,args={})=>{const result=(await guard.client.callTool({name,arguments:args})).structuredContent;assert.equal(result.success,true);assert.equal(result.verified,true);return result;};
try{
 try{
  await client.connect(transport);
  report.toolCount=(await client.listTools()).tools.length;report.resourceCount=(await client.listResources()).resources.length;assert.equal(report.toolCount,72);assert.equal(report.resourceCount,2);
  report.inventorySha256=sha((await client.readResource({uri:'bitwig://capabilities'})).contents[0].text);assert.equal(report.inventorySha256,release.capabilityMatrixInventorySha256);
  const tracks=await call('bitwig_list_tracks'),selection=await call('bitwig_get_track_selection');
  for(let pass=0;pass<2;pass++){
   scope(await health());const values={};
   for(const path of ['project.getRootTrackGroup.channelId','transport.getPosition','transport.playPosition','transport.playStartPosition','transport.isPlaying'])values[path]=(await call('bitwig_api_read',{path})).value;
   assert.equal(values['project.getRootTrackGroup.channelId'],proof.projectRootId);assert.equal(values['transport.isPlaying'],false);
   for(const path of ['transport.getPosition','transport.playPosition','transport.playStartPosition'])assert.equal(values[path],0);
   report.positionPasses.push(values);
  }
  const compact=track=>Object.fromEntries(['id','name','type','volume','pan','mute','solo','arm'].map(key=>[key,track[key]]));
  assert.deepEqual(tracks.tracks.map(compact),proof.baseline.tracks.map(compact));assert.deepEqual(compact(tracks.master),compact(proof.baseline.master));
  assert.ok(!tracks.tracks.some(track=>track.id===proof.own.id));
  for(const key of ['primaryTrackId','editorTrackIds','mixerTrackIds'])assert.deepEqual(selection[key],proof.selection[key]);
  report.originalTracksAndSelectionRestored=true;report.ownTrackAbsent=true;
 }finally{Object.assign(report,await guard.close());}
 assert.equal(report.ownSessionTerminated,true);assert.equal(report.unresolvedRequests,0);
 const after=await health();scope(after);report.pendingCommandsAfter=after.pendingCommands;
 report.installedArchiveSha256=sha(await readFile(release.extensionDestination));assert.equal(report.installedArchiveSha256,release.archiveSha256);
 report.bitwigConnected=true;report.buildMatches=true;report.status='CURRENT_HTTP_AND_NATIVE_POSITION_BASELINE_READBACK_PASS';
}catch(error){report.status='CURRENT_POSITION_RUNTIME_CHECK_FAILED';report.failure={code:error.code??null,message:error.message};throw error;}
finally{await writeFile('docs/OCT9_CURRENT_RUNTIME_READBACK.json',JSON.stringify(report,null,2)+'\n',{flag:'wx'});}
console.log(JSON.stringify({status:report.status,toolCount:report.toolCount,resourceCount:report.resourceCount,pendingCommandsBefore:report.pendingCommandsBefore,pendingCommandsAfter:report.pendingCommandsAfter,ownSessionTerminated:report.ownSessionTerminated,fullGoalComplete:false}));
