import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,'')),sha=b=>createHash('sha256').update(b).digest('hex');
const release=await json('docs/CURRENT_RELEASE.json'),prepared=await json('docs/SNAPSHOT_CLIP_CONTENT_STAGED_RELEASE.json');assert.equal(release.buildId,prepared.buildId);
const old=await json('docs/OFFLINE_DISPATCH_PROJECT_BASELINE.json');
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{};
const health=async()=>{const response=await fetch('http://127.0.0.1:8875/health',{headers,signal:AbortSignal.timeout(5000)});assert.equal(response.status,200);return response.json();};
const before=await health(),instance=before.state?.extensionInstanceId;
const scope=value=>{assert.equal(value.bitwigConnected,true);assert.equal(value.buildMatches,true);assert.equal(value.state.buildId,release.buildId);assert.equal(value.state.extensionInstanceId,instance);assert.equal(value.state.projectName,'New 1');};scope(before);
assert.equal(sha(await readFile(release.extensionDestination)),release.archiveSha256);
const report={timestamp:new Date().toISOString(),status:'SNAPSHOT_CLIP_CONTENT_NATIVE_READBACK_STARTED',buildId:release.buildId,extensionInstanceId:instance,projectName:'New 1',archiveSha256:release.archiveSha256,dawMutations:0,fullGoalComplete:false,positionPasses:[],scope:'Actual native getters and narrow snapshot on newly loaded build; previous music tests remain historical. No audible evaluation or full API acceptance.'};
const output='docs/SNAPSHOT_CLIP_CONTENT_NATIVE_READBACK.json';await writeFile(output,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
const client=new Client({name:'offline-dispatch-new-native-independent-readback',version:'1'}),transport=new StreamableHTTPClientTransport(new URL(release.endpoint),{requestInit:{headers}});
const {ownedSession}=await import(pathToFileURL(release.releaseDirectory+'/scripts/owned-session.mjs')),guard=ownedSession(client,transport);
const call=async(name,args={})=>{scope(await health());const r=(await guard.client.callTool({name,arguments:args})).structuredContent;assert.equal(r.success,true);assert.equal(r.verified,true);return r;};
try{
 try{
  await client.connect(transport);report.toolCount=(await client.listTools()).tools.length;assert.equal(report.toolCount,72);report.resourceCount=(await client.listResources()).resources.length;assert.equal(report.resourceCount,2);
  report.inventorySha256=sha((await client.readResource({uri:'bitwig://capabilities'})).contents[0].text);assert.equal(report.inventorySha256,release.capabilityMatrixInventorySha256);
  report.tracks=await call('bitwig_list_tracks');report.selection=await call('bitwig_get_track_selection');
  const compact=track=>Object.fromEntries(['name','type','volume','pan','mute','solo','arm'].map(k=>[k,track[k]]));
  assert.deepEqual(report.tracks.tracks.map(compact),old.tools.bitwig_list_tracks.tracks.map(compact));assert.deepEqual(compact(report.tracks.master),compact(old.tools.bitwig_list_tracks.master));
  report.originalTrackMixerArmValuesMatchIgnoringSessionIds=true;
  const selectedNames=(tracks,selection,key)=>selection[key].map(id=>[...tracks.tracks,tracks.master].find(track=>track.id===id)?.name);
  for(const key of ['editorTrackIds','mixerTrackIds'])assert.deepEqual(selectedNames(report.tracks,report.selection,key),selectedNames(old.tools.bitwig_list_tracks,old.tools.bitwig_get_track_selection,key));
  report.selectionNamesMatch=true;
  for(let pass=0;pass<2;pass++){
   const values={};for(const path of ['project.getRootTrackGroup.channelId','transport.getPosition','transport.playPosition','transport.playStartPosition','transport.isPlaying'])values[path]=(await call('bitwig_api_read',{path})).value;
   assert.equal(values['transport.isPlaying'],false);for(const path of ['transport.getPosition','transport.playPosition','transport.playStartPosition'])assert.equal(values[path],0);
   if(report.projectRootId)assert.equal(values['project.getRootTrackGroup.channelId'],report.projectRootId);else report.projectRootId=values['project.getRootTrackGroup.channelId'];
   report.positionPasses.push(values);
  }
  report.transportPlayingSnapshot=await call('bitwig_get_session_snapshot',{prefix:'transport.isPlaying'});
 }finally{Object.assign(report,await guard.close());}
 assert.equal(report.ownSessionTerminated,true);assert.equal(report.unresolvedRequests,0);scope(await health());assert.equal(sha(await readFile(release.extensionDestination)),release.archiveSha256);
 report.status='SNAPSHOT_CLIP_CONTENT_LOADED_NATIVE_GETTERS_SNAPSHOT_AND_OWN_SESSION_PASS';report.nativeReadbackVerified=true;
}catch(error){report.status='SNAPSHOT_CLIP_CONTENT_NATIVE_READBACK_FAILED';report.failureCode=error.code||error.name;throw error;}
finally{await writeFile(output,JSON.stringify(report,null,2)+'\n');}
console.log(JSON.stringify({status:report.status,buildId:report.buildId,projectRootId:report.projectRootId,extensionInstanceId:instance,baselineMixerMatches:report.originalTrackMixerArmValuesMatchIgnoringSessionIds,ownSessionTerminated:report.ownSessionTerminated,fullGoalComplete:false}));
