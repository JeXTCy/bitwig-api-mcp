import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const release=await json('docs/CURRENT_RELEASE.json'),audit=await json('docs/SNAPSHOT_CLIP_CONTENT_NATIVE_VALUE_REGISTRY_AUDIT.json');assert.equal(audit.buildId,release.buildId);
const entries=audit.passes[0].entries.filter(e=>e.state==='CLIP_CONTENT_NOT_PRESENT');assert.equal(entries.length,50);assert.equal(audit.ownSessionTerminated,true);
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{};
const client=new Client({name:'clip-content-independent-witness-readback',version:'1'}),transport=new StreamableHTTPClientTransport(new URL(release.endpoint),{requestInit:{headers}}),{ownedSession}=await import(pathToFileURL(release.releaseDirectory+'/scripts/owned-session.mjs')),guard=ownedSession(client,transport);
async function scope(){const r=await fetch('http://127.0.0.1:8875/health',{headers,signal:AbortSignal.timeout(5000)});assert.equal(r.status,200);const h=await r.json();assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,release.buildId);assert.equal(h.state.projectName,'New 1');assert.equal(h.state.extensionInstanceId,audit.extensionInstanceId);}
const call=async(name,args)=>{await scope();return (await guard.client.callTool({name,arguments:args})).structuredContent;};
const report={timestamp:new Date().toISOString(),status:'NATIVE_CLIP_CONTENT_WITNESS_READBACK_STARTED',buildId:release.buildId,extensionInstanceId:audit.extensionInstanceId,dawMutations:0,passes:[],directReadContract:[],fullGoalComplete:false};
const output='docs/SNAPSHOT_CLIP_CONTENT_NATIVE_EVIDENCE.json';await writeFile(output,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
try{
 await scope();await client.connect(transport);
 for(let pass=0;pass<2;pass++){
  const observed=[];
  for(const entry of entries){
   const proof=entry.absenceEvidence,exists=await call('bitwig_api_read',{path:proof.existsPath}),content=await call('bitwig_api_read',{path:proof.contentPath});
   assert.equal(exists.success,true);assert.equal(exists.verified,true);assert.equal(exists.value,true);assert.ok(exists.observedRevision>0);
   assert.equal(content.success,true);assert.equal(content.verified,true);assert.equal(content.value,false);assert.ok(content.observedRevision>0);
   const page=await call('bitwig_get_session_snapshot',{prefix:entry.target,limit:256});assert.equal(page.verified,true);assert.equal(page.coverage.failedValues,0);
   const actual=page.entries.find(e=>e.target===entry.target);assert.ok(actual);assert.equal(actual.state,'CLIP_CONTENT_NOT_PRESENT');assert.equal(actual.verified,false);assert.equal(actual.sample,undefined);
   assert.equal(actual.absenceEvidence.source,'observed_same_slot_identity_has_content_getter');assert.equal(actual.absenceEvidence.contentPath,proof.contentPath);assert.equal(actual.absenceEvidence.existsPath,proof.existsPath);assert.ok(actual.absenceEvidence.contentObservedRevision>0);assert.ok(actual.absenceEvidence.existsObservedRevision>0);
   observed.push({target:entry.target,exists,content,snapshot:page});
  }
  report.passes.push({number:pass+1,entries:observed});await writeFile(output,JSON.stringify(report,null,2)+'\n');
 }
 for(const path of ['tracks.0.clips.0.color','cursorTrack.clips.0.color']){const read=await call('bitwig_api_read',{path});assert.equal(read.success,false);assert.equal(read.verified,false);assert.equal(read.error?.code,'OBSERVATION_NOT_READY');assert.equal(read.executed,false);report.directReadContract.push({path,result:read});}
 await scope();report.status='NATIVE_50_EMPTY_CLIP_COLORS_AND_PUBLIC_WITNESSES_TWO_PASSES_PASS';report.emptyClipColorsVerified=50;report.directUnobservedColorReadStillRejected=true;
}catch(error){report.status='NATIVE_CLIP_CONTENT_WITNESS_READBACK_FAILED';report.failureCode=error.code??error.name;process.exitCode=1;}
finally{Object.assign(report,await guard.close());await writeFile(output,JSON.stringify(report,null,2)+'\n');}
assert.equal(report.ownSessionTerminated,true);assert.equal(report.unresolvedRequests,0);
console.log(JSON.stringify({status:report.status,emptyClipColorsVerified:report.emptyClipColorsVerified,ownSessionTerminated:report.ownSessionTerminated,unresolvedRequests:report.unresolvedRequests,dawMutations:0}));
