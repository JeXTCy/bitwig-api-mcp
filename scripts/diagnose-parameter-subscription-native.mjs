import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,'')),release=await json('docs/CURRENT_RELEASE.json'),baseline=await json('docs/SNAPSHOT_CLIP_CONTENT_NATIVE_FINAL_VERIFICATION.json'),audit=await json('docs/SNAPSHOT_CLIP_CONTENT_NATIVE_VALUE_REGISTRY_AUDIT.json');assert.equal(release.buildId,audit.buildId);
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{};
const client=new Client({name:'parameter-subscription-native-diagnosis',version:'1'}),transport=new StreamableHTTPClientTransport(new URL(release.endpoint),{requestInit:{headers}}),{ownedSession}=await import(pathToFileURL(release.releaseDirectory+'/scripts/owned-session.mjs')),guard=ownedSession(client,transport);
const report={timestamp:new Date().toISOString(),status:'PARAMETER_SUBSCRIPTION_DIAGNOSIS_STARTED',buildId:release.buildId,extensionInstanceId:audit.extensionInstanceId,dawMutations:0,reads:[],queries:[],inspections:[],fullGoalComplete:false};
const file='docs/PARAMETER_SUBSCRIPTION_NATIVE_PREFLIGHT.json';await writeFile(file,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
async function scope(){const r=await fetch('http://127.0.0.1:8875/health',{headers,signal:AbortSignal.timeout(5000)});assert.equal(r.status,200);const h=await r.json();assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,release.buildId);assert.equal(h.state.projectName,'New 1');assert.equal(h.state.extensionInstanceId,audit.extensionInstanceId);}
const call=async(name,args={})=>{await scope();return (await guard.client.callTool({name,arguments:args})).structuredContent;};
try{
 await scope();await client.connect(transport);
 for(const e of audit.passes[0].failed)report.reads.push({path:e.target,result:await call('bitwig_api_read',{path:e.target})});
 for(const path of ['groove.getEnabled','groove.getEnabled.value','groove.getAccentRate.modulatedValue','tracks.0.sends.0.value','tracks.0.sends.0.modulatedValue','groove.getEnabled.displayedValue','tracks.0.sends.0.displayedValue']){
  const inspect=await call('bitwig_api_inspect',{path});assert.equal(inspect.success,true);const methods=inspect.data.methods.filter(m=>['isSubscribed','get','getRaw'].includes(m.name));assert.ok(methods.some(m=>m.name==='isSubscribed'&&m.parameters.length===0));report.inspections.push({path,methods,context:inspect.data.context});
  report.queries.push({path,result:await call('bitwig_api_query',{path,method:'isSubscribed',args:[]})});
 }
 report.tracks=await call('bitwig_list_tracks');report.selection=await call('bitwig_get_track_selection');
 const compact=t=>Object.fromEntries(['id','name','type','volume','pan','mute','solo','arm'].map(k=>[k,t[k]]));assert.deepEqual(report.tracks.tracks.map(compact),baseline.tracks.tracks.map(compact));assert.deepEqual(compact(report.tracks.master),compact(baseline.tracks.master));
 for(const key of ['primaryTrackId','editorTrackIds','mixerTrackIds'])assert.deepEqual(report.selection[key],baseline.selection[key]);
 report.positions={};for(const p of Object.keys(baseline.positions))report.positions[p]=(await call('bitwig_api_read',{path:p})).value;assert.deepEqual(report.positions,baseline.positions);
 report.summary={unobservedValues:report.reads.filter(e=>e.result.error?.code==='OBSERVATION_NOT_READY').length,blockedSubscriptionQueries:report.queries.filter(e=>e.result.error?.code==='OBSERVATION_NOT_READY'&&e.result.executed===false).length,executedSubscriptionQueries:report.queries.filter(e=>e.result.success&&e.result.verified&&e.result.executed).length};
 report.status='NATIVE_PARAMETER_SUBSCRIPTION_READINESS_GATE_REPRODUCED';
}catch(error){report.status='NATIVE_PARAMETER_SUBSCRIPTION_DIAGNOSIS_FAILED';report.failureCode=error.code??error.name;process.exitCode=1;}
finally{Object.assign(report,await guard.close());await writeFile(file,JSON.stringify(report,null,2)+'\n');}
console.log(JSON.stringify({status:report.status,summary:report.summary,ownSessionTerminated:report.ownSessionTerminated,unresolvedRequests:report.unresolvedRequests,dawMutations:0}));
