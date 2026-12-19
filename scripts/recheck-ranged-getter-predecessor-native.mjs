import assert from 'node:assert/strict';import {readFile,writeFile} from 'node:fs/promises';import {pathToFileURL} from 'node:url';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const release=await json('docs/CURRENT_RELEASE.json'),old=await json('docs/PARAMETER_SUBSCRIPTION_NATIVE_PREFLIGHT.json'),music=await json('docs/MUSIC_85_NATIVE_ACCEPTANCE.json');
assert.equal(release.buildId,music.buildId);assert.equal(music.finalIndependentBaselineVerified,true);
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{};
async function scope(){const r=await fetch('http://127.0.0.1:8875/health',{headers,signal:AbortSignal.timeout(5000)});assert.equal(r.status,200);const h=await r.json();assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,release.buildId);assert.equal(h.state.extensionInstanceId,music.extensionInstanceId);assert.equal(h.state.projectName,'New 1');assert.equal(h.state.playing,false);}
const file='docs/RANGED_GETTER_PREDECESSOR_NATIVE_RECHECK.json',report={timestamp:new Date().toISOString(),status:'RANGED_GETTER_PREDECESSOR_RECHECK_STARTED',buildId:release.buildId,extensionInstanceId:music.extensionInstanceId,dawMutations:0,reads:[],fullGoalComplete:false};
await writeFile(file,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
const client=new Client({name:'ranged-getter-predecessor-readonly-recheck',version:'1'}),transport=new StreamableHTTPClientTransport(new URL(release.endpoint),{requestInit:{headers}}),{ownedSession}=await import(pathToFileURL(release.releaseDirectory+'/scripts/owned-session.mjs')),owned=ownedSession(client,transport);
const save=()=>writeFile(file,JSON.stringify(report,null,2)+'\n'),call=async(name,args={})=>{await scope();return (await owned.client.callTool({name,arguments:args},undefined,{timeout:30000})).structuredContent;};
const ok=r=>{assert.equal(r.success,true);assert.equal(r.verified,true);return r;},compact=t=>Object.fromEntries(['id','name','type','volume','pan','mute','solo','arm'].map(k=>[k,t[k]]));
try{
 await scope();await client.connect(transport);report.rootBefore=ok(await call('bitwig_api_read',{path:'project.getRootTrackGroup.channelId'}));assert.equal(report.rootBefore.value,music.before.root);
 const paths=[...new Set(old.reads.map(r=>r.path))];assert.equal(paths.length,22);
 for(const path of paths){const numeric=await call('bitwig_api_read',{path}),subscription=await call('bitwig_api_query',{path,method:'isSubscribed',args:[]});report.reads.push({path,numeric,subscription});await save();}
 report.tracks=ok(await call('bitwig_list_tracks'));assert.deepEqual(report.tracks.tracks.map(compact),music.before.tracks.tracks.map(compact));assert.deepEqual(compact(report.tracks.master),compact(music.before.tracks.master));
 report.selection=ok(await call('bitwig_get_track_selection'));for(const k of ['primaryTrackId','editorTrackIds','mixerTrackIds'])assert.deepEqual(report.selection[k],music.before.selection[k]);
 report.positions={};for(const path of Object.keys(music.before.positions))report.positions[path]=ok(await call('bitwig_api_read',{path})).value;assert.deepEqual(report.positions,music.before.positions);
 report.rootAfter=ok(await call('bitwig_api_read',{path:'project.getRootTrackGroup.channelId'}));assert.equal(report.rootAfter.value,report.rootBefore.value);assert.equal(report.rootAfter.observedRevision,report.rootBefore.observedRevision);
 report.summary={paths:paths.length,numericVerified:report.reads.filter(r=>r.numeric.success&&r.numeric.verified).length,numericErrors:Object.fromEntries([...new Set(report.reads.map(r=>r.numeric.error?.code).filter(Boolean))].map(code=>[code,report.reads.filter(r=>r.numeric.error?.code===code).length])),subscribedTrue:report.reads.filter(r=>r.subscription.success&&r.subscription.data===true).length,subscriptionErrors:report.reads.filter(r=>!r.subscription.success).length};
 report.baselinePreserved=true;report.status='RANGED_GETTER_PREDECESSOR_CURRENT_READINESS_AND_BASELINE_RECHECK_PASS';
}catch(error){report.status='RANGED_GETTER_PREDECESSOR_RECHECK_FAILED';report.failureCode=error.code??error.name;process.exitCode=1;}
finally{Object.assign(report,await owned.close());await save();}
console.log(JSON.stringify({status:report.status,summary:report.summary,baselinePreserved:report.baselinePreserved,ownSessionTerminated:report.ownSessionTerminated,unresolvedRequests:report.unresolvedRequests,fullGoalComplete:false}));
