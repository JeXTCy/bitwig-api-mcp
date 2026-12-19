import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const release=await json('docs/CURRENT_RELEASE.json'),acceptance=await json('docs/NOTE_CELLS_NATIVE_ACCEPTANCE.json');
assert.equal(acceptance.status,'NATIVE_NOTE_CELLS_AND_BASELINE_PASS');const native=await json('docs/SNAPSHOT_CLIP_CONTENT_NATIVE_READBACK.json');assert.equal(native.buildId,release.buildId);assert.equal(native.nativeReadbackVerified,true);assert.equal(acceptance.noteCellsNativeMutationVerified,true);assert.equal(acceptance.cleanup.baselineRestored,true);assert.equal(acceptance.cleanup.ownTrackAbsent,true);assert.equal(acceptance.ownSessionTerminated,true);assert.equal(acceptance.unresolvedRequests,0);
assert.equal(acceptance.reads.filter(r=>r.stage==='written').length,8);assert.ok(acceptance.actions.every(a=>a.result&&!a.responseLost));
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{};
const report={timestamp:new Date().toISOString(),status:'SNAPSHOT_CLIP_CONTENT_FINAL_STARTED',buildId:release.buildId,extensionInstanceId:native.extensionInstanceId,sourceEvidenceSha256:createHash('sha256').update(await readFile('docs/NOTE_CELLS_NATIVE_ACCEPTANCE.json')).digest('hex'),dawMutations:0,fullGoalComplete:false};
const client=new Client({name:'note-cells-independent-final-readback',version:'1'}),transport=new StreamableHTTPClientTransport(new URL(release.endpoint),{requestInit:{headers}}),{ownedSession}=await import(pathToFileURL(release.releaseDirectory+'/scripts/owned-session.mjs')),guard=ownedSession(client,transport);
async function health(){const r=await fetch('http://127.0.0.1:8875/health',{headers,signal:AbortSignal.timeout(5000)});assert.equal(r.status,200);const h=await r.json();assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,release.buildId);assert.equal(h.state.projectName,'New 1');assert.equal(h.state.extensionInstanceId,native.extensionInstanceId);}
const call=async(name,args={})=>{await health();const r=(await guard.client.callTool({name,arguments:args})).structuredContent;assert.equal(r.success,true,r.error?.code);assert.equal(r.verified,true);return r;};
const compact=t=>Object.fromEntries(['id','name','type','volume','pan','mute','solo','arm'].map(k=>[k,t[k]]));
try{
 await health();await client.connect(transport);report.tracks=await call('bitwig_list_tracks');
 assert.deepEqual(report.tracks.tracks.map(compact),acceptance.before.tracks.tracks.map(compact));assert.deepEqual(compact(report.tracks.master),compact(acceptance.before.tracks.master));assert.ok(!report.tracks.tracks.some(t=>t.id===acceptance.ownedTrackId));
 report.selection=await call('bitwig_get_track_selection');for(const key of ['primaryTrackId','editorTrackIds','mixerTrackIds'])assert.deepEqual(report.selection[key],acceptance.before.selection[key]);
 report.clips={};for(const t of report.tracks.tracks){report.clips[t.id]=await call('bitwig_list_clips',{track:{id:t.id}});assert.deepEqual(report.clips[t.id].items,acceptance.before.clips[t.id].items);}
 report.scenes=await call('bitwig_list_scenes');assert.deepEqual(report.scenes.items,acceptance.before.scenes.items);
 report.positions={};for(const p of Object.keys(acceptance.before.positions))report.positions[p]=(await call('bitwig_api_read',{path:p})).value;assert.deepEqual(report.positions,acceptance.before.positions);
 report.root=(await call('bitwig_api_read',{path:'project.getRootTrackGroup.channelId'})).value;assert.equal(report.root,acceptance.before.root);
 report.layout=(await call('bitwig_api_read',{path:'application.panelLayout'})).value;assert.equal(report.layout,acceptance.before.layout);
 await health();assert.equal(createHash('sha256').update(await readFile(release.extensionDestination)).digest('hex'),release.archiveSha256);
 report.status='SNAPSHOT_CLIP_CONTENT_INDEPENDENT_FINAL_BASELINE_PASS';report.baselineRestored=true;
}catch(error){report.status='SNAPSHOT_CLIP_CONTENT_INDEPENDENT_FINAL_FAILED';report.failureCode=error.code??error.name;process.exitCode=1;}
finally{Object.assign(report,await guard.close());await writeFile('docs/SNAPSHOT_CLIP_CONTENT_NATIVE_FINAL_VERIFICATION.json',JSON.stringify(report,null,2)+'\n',{flag:'wx'});}
assert.equal(report.ownSessionTerminated,true);assert.equal(report.unresolvedRequests,0);
console.log(JSON.stringify({status:report.status,baselineRestored:report.baselineRestored,ownSessionTerminated:report.ownSessionTerminated,unresolvedRequests:report.unresolvedRequests,dawMutations:0,fullGoalComplete:false}));
