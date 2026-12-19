import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const read=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const release=await read('docs/CURRENT_RELEASE.json');assert.equal(release.buildId,'222ff46bdabffa64456d55fde852bfad78f229037b7ba684b44c0d4b0660db89');
const old=await read('docs/NATIVE_VALUE_REGISTRY_AUDIT.json'),current=await read('docs/SNAPSHOT_ALIAS_NATIVE_VALUE_REGISTRY_AUDIT.json');
const previouslyFailed=old.passes[0].failed.filter(e=>e.errorCode==='TARGET_NOT_FOUND');assert.equal(previouslyFailed.length,58);
for(const pass of current.passes){const byPath=new Map(pass.entries.map(e=>[e.target,e]));for(const e of previouslyFailed)assert.equal(byPath.get(e.target)?.state,'TARGET_NOT_PRESENT',e.target);assert.equal(pass.failed.length,72);assert.ok(pass.failed.every(e=>e.errorCode==='OBSERVATION_NOT_READY'));}
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{};
const health=async()=>{const r=await fetch('http://127.0.0.1:8875/health',{headers,signal:AbortSignal.timeout(5000)});assert.equal(r.status,200);return r.json();};
const before=await health();assert.equal(before.state.buildId,release.buildId);assert.equal(before.bitwigConnected,true);assert.equal(before.buildMatches,true);
const client=new Client({name:'native-alias-absence-evidence',version:'1'}),transport=new StreamableHTTPClientTransport(new URL(release.endpoint),{requestInit:{headers}});
const {ownedSession}=await import(pathToFileURL(release.releaseDirectory+'/scripts/owned-session.mjs')),owned=ownedSession(client,transport);
const report={timestamp:new Date().toISOString(),status:'NATIVE_ALIAS_EVIDENCE_STARTED',buildId:release.buildId,extensionInstanceId:before.state.extensionInstanceId,previous58AliasFailuresNowObservedAbsentInBothRegistryPasses:true,remainingObserverFailures:72,dawMutations:0,passes:[],fullGoalComplete:false};
const output='docs/SNAPSHOT_ALIAS_NATIVE_EVIDENCE.json';await writeFile(output,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
try{
 try{
  await client.connect(transport);
  for(let pass=0;pass<2;pass++){
   const r=(await owned.client.callTool({name:'bitwig_get_session_snapshot',arguments:{prefix:'tracks.0.sendBank.1',limit:128}})).structuredContent;
   assert.equal(r.verified,true);assert.equal(r.executed,false);assert.equal(r.coverage.failedValues,0);assert.equal(r.coverage.unavailableTargets,2);assert.deepEqual(r.data,{});
   for(const e of r.entries){assert.equal(e.state,'TARGET_NOT_PRESENT');assert.equal(e.absenceEvidence.source,'observed_same_object_identity_exists_getter');assert.equal(e.absenceEvidence.existsPath,'tracks.0.sends.1.exists');assert.ok(e.absenceEvidence.observedRevision>0);}
   report.passes.push(r);
  }
 }finally{Object.assign(report,await owned.close());}
 const after=await health();assert.equal(after.state.extensionInstanceId,before.state.extensionInstanceId);assert.equal(after.state.buildId,release.buildId);assert.equal(report.ownSessionTerminated,true);assert.equal(report.unresolvedRequests,0);
 report.status='NATIVE_SAME_OBJECT_ALIAS_ABSENCE_AND_OWN_SESSION_PASS';
}catch(e){report.status='NATIVE_ALIAS_EVIDENCE_FAILED';report.failureCode=e.code||e.name;throw e;}
finally{await writeFile(output,JSON.stringify(report,null,2)+'\n');}
console.log(JSON.stringify({status:report.status,previousAliasFailuresResolved:58,remainingObserverFailures:72,ownSessionTerminated:report.ownSessionTerminated,fullGoalComplete:false}));
