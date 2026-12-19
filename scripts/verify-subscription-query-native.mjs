import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const release=await json('docs/CURRENT_RELEASE.json'),old=await json('docs/PARAMETER_SUBSCRIPTION_NATIVE_PREFLIGHT.json'),baseline=await json('docs/SUBSCRIPTION_QUERY_NATIVE_BEFORE.json');
assert.equal(release.previousBuildId,old.buildId);
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{};
const health=async()=>{const r=await fetch('http://127.0.0.1:8875/health',{headers,signal:AbortSignal.timeout(5000)});assert.equal(r.status,200);return r.json();};
const first=await health(),instance=first.state?.extensionInstanceId;
const scope=h=>{assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,release.buildId);assert.equal(h.state.extensionInstanceId,instance);assert.equal(h.state.projectName,'New 1');assert.equal(h.state.playing,false);};scope(first);
assert.notEqual(instance,old.extensionInstanceId);
const report={timestamp:new Date().toISOString(),status:'SUBSCRIPTION_QUERY_NATIVE_STARTED',buildId:release.buildId,extensionInstanceId:instance,predecessorBuildId:old.buildId,dawMutations:0,passes:[],fullGoalComplete:false,scope:'Actual public getter return and observed source binding only; no value callback, parameter identity, music or audio acceptance inferred.'};
const output='docs/SUBSCRIPTION_QUERY_NATIVE_EVIDENCE.json';await writeFile(output,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
const client=new Client({name:'subscription-query-native-independent-readback',version:'1'}),transport=new StreamableHTTPClientTransport(new URL(release.endpoint),{requestInit:{headers}}),{ownedSession}=await import(pathToFileURL(release.releaseDirectory+'/scripts/owned-session.mjs')),guard=ownedSession(client,transport);
const call=async(name,args={})=>{scope(await health());return (await guard.client.callTool({name,arguments:args})).structuredContent;};
const paths=[...new Set([...old.reads.map(e=>e.path),...old.queries.map(e=>e.path)])];
const compact=t=>Object.fromEntries(['id','name','type','volume','pan','mute','solo','arm'].map(k=>[k,t[k]]));
try{
 await client.connect(transport);
 for(let pass=0;pass<2;pass++){
  const values=[];
  for(const path of paths){
   const result=await call('bitwig_api_query',{path,method:'isSubscribed',args:[]});
   assert.equal(result.success,true,path);assert.equal(result.verified,true);assert.equal(result.executed,true);assert.equal(typeof result.data,'boolean');assert.equal(result.sourceBindingVerified,true);assert.equal(result.mutationStateVerified,false);assert.equal(result.resultIdentityVerified,false);assert.equal(result.atomic,false);assert.equal(result.enteredApiCalls,1);assert.equal(result.returnedApiCalls,1);
   const item={path,subscription:result};
   if(old.reads.some(e=>e.path===path)){
    item.directRead=await call('bitwig_api_read',{path});
    item.numericQuery=await call('bitwig_api_query',{path,method:'get',args:[]});
    for(const r of [item.directRead,item.numericQuery]){assert.equal(r.success,false,path);assert.equal(r.verified,false);assert.equal(r.executed,false);assert.equal(r.error.code,'OBSERVATION_NOT_READY');assert.equal(r.enteredApiCalls,0);assert.equal(r.returnedApiCalls,0);}
   }
   values.push(item);
  }
  report.passes.push(values);await writeFile(output,JSON.stringify(report,null,2)+'\n');
 }
 assert.deepEqual(report.passes[0].map(x=>[x.path,x.subscription.data]),report.passes[1].map(x=>[x.path,x.subscription.data]));
 report.tracks=await call('bitwig_list_tracks');assert.equal(report.tracks.verified,true);assert.deepEqual(report.tracks.tracks.map(compact),baseline.tracks.tracks.map(compact));assert.deepEqual(compact(report.tracks.master),compact(baseline.tracks.master));
 report.selection=await call('bitwig_get_track_selection');assert.equal(report.selection.verified,true);for(const key of ['primaryTrackId','editorTrackIds','mixerTrackIds'])assert.deepEqual(report.selection[key],baseline.selection[key]);
 report.positions={};for(const path of Object.keys(baseline.positions)){const r=await call('bitwig_api_read',{path});assert.equal(r.verified,true);report.positions[path]=r.value;}assert.deepEqual(report.positions,baseline.positions);
 assert.equal(createHash('sha256').update(await readFile(release.extensionDestination)).digest('hex'),release.archiveSha256);
 report.summary={paths:paths.length,passes:2,executedSubscriptionQueries:report.passes.flat().length,subscribedTrue:report.passes[0].filter(e=>e.subscription.data===true).length,subscribedFalse:report.passes[0].filter(e=>e.subscription.data===false).length,numericRefusals:report.passes.flat().filter(e=>e.directRead).length*2};
 report.status='SUBSCRIPTION_QUERY_NATIVE_ACTUAL_GETTERS_AND_PRESERVED_NUMERIC_GUARDS_PASS';
}catch(error){report.status='SUBSCRIPTION_QUERY_NATIVE_FAILED';report.failureCode=error.code??error.name;process.exitCode=1;}
finally{Object.assign(report,await guard.close());await writeFile(output,JSON.stringify(report,null,2)+'\n');}
assert.equal(report.ownSessionTerminated,true);assert.equal(report.unresolvedRequests,0);
console.log(JSON.stringify({status:report.status,summary:report.summary,ownSessionTerminated:report.ownSessionTerminated,unresolvedRequests:report.unresolvedRequests,dawMutations:0}));
