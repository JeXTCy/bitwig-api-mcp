import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const root=resolve(import.meta.dirname,'..'),json=async p=>JSON.parse((await readFile(join(root,p),'utf8')).replace(/^\uFEFF/,'')),sha=b=>createHash('sha256').update(b).digest('hex');
const release=await json('docs/CURRENT_RELEASE.json');assert.equal(release.buildId,'a844dc57485778ee7fa43f9da007318ac974979016c8222393974001107cb89f');
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{};
const health=async()=>{const r=await fetch('http://127.0.0.1:8875/health',{headers,signal:AbortSignal.timeout(5000)});assert.equal(r.status,200);return r.json();};
const final=await json('docs/SNAPSHOT_RANGED_NATIVE.json'),preserve=await json('docs/SEND_VALUE_NATIVE_PRESERVATION.json');assert.equal(final.baselinePreserved,true);assert.equal(sha(await readFile(preserve.projectFile)),preserve.afterSha256);const before=await health(),instance=before.state?.extensionInstanceId;assert.equal(instance,final.extensionInstanceId);assert.equal(before.bitwigConnected,true);assert.equal(before.buildMatches,true);assert.equal(before.state.buildId,release.buildId);assert.equal(before.state.projectName,'New 1');
assert.equal(sha(await readFile(release.extensionDestination)),release.archiveSha256);
const scope=h=>{assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,release.buildId);assert.equal(h.state.extensionInstanceId,instance);assert.equal(h.state.projectName,'New 1');};
const report={timestamp:new Date().toISOString(),status:'NATIVE_VALUE_REGISTRY_AUDIT_STARTED',buildId:release.buildId,extensionInstanceId:instance,dawMutations:0,scope:'Every registered public Value in the current initialized binding registry; no banking/selection, no full project serialization or unbound API coverage',crossPageAtomic:false,fullGoalComplete:false,passes:[]};
const output=join(root,'docs/SNAPSHOT_RANGED_NATIVE_REGISTRY_AUDIT.json');await writeFile(output,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
const client=new Client({name:'native-value-registry-audit',version:'1'}),transport=new StreamableHTTPClientTransport(new URL(release.endpoint),{requestInit:{headers}});
const {ownedSession}=await import(pathToFileURL(join(release.releaseDirectory,'scripts/owned-session.mjs'))),owned=ownedSession(client,transport);
const call=async(name,args)=>{for(let n=0;n<21;n++){const h=await health();scope(h);if(h.pendingCommands===0&&h.state.pendingCommands===0)return(await owned.client.callTool({name,arguments:args},undefined,{timeout:30000})).structuredContent;await new Promise(r=>setTimeout(r,100));}throw Error('PENDING_DID_NOT_CLEAR');};
const identity=async()=>{const r=await call('bitwig_api_read',{path:'project.getRootTrackGroup.channelId'});assert.equal(r.verified,true);assert.equal(r.success,true);return r.value;};
try{
 try{
  await client.connect(transport);const rootId=await identity();report.projectRootId=rootId;assert.equal(rootId,final.projectRootId);assert.equal((await call('bitwig_api_read',{path:'project.isModified'})).value,false);
  for(let pass=0;pass<2;pass++){
   const p={number:pass+1,startedAt:new Date().toISOString(),pages:[],entries:[],failed:[],absent:0,clipContentUnavailable:0,getterFallbacks:0,verified:0,registryFullyEnumerated:false};report.passes.push(p);let offset=0,total;
   for(let page=0;page<128;page++){
    const started=performance.now(),r=await call('bitwig_get_session_snapshot',{offset,limit:256});
    assert.equal(r.executed,false);assert.equal(r.executionUnknown??false,false);assert.ok(r.coverage&&Array.isArray(r.entries));assert.equal(r.coverage.completeProjectState,false);assert.equal(r.coverage.crossPageAtomic,false);assert.equal(r.coverage.offset,offset);
    if(total===undefined)total=r.coverage.totalRegisteredValues;else assert.equal(r.coverage.totalRegisteredValues,total);
    assert.equal(r.coverage.returnedEntries,r.entries.length);assert.equal(r.selectionChanged,false);assert.equal(r.bankPagingChanged,false);
    p.pages.push({offset,returned:r.entries.length,state:r.state,verified:r.verified,failed:r.coverage.failedValues,absent:r.coverage.unavailableTargets,durationMs:Math.round((performance.now()-started)*1000)/1000});
    for(const e of r.entries){
     const compact={target:e.target,state:e.state,verified:e.verified,observedRevision:e.observedRevision};
     if(e.verified){assert.ok(['OBSERVED_VALUE_READ','PUBLIC_RANGED_GETTERS_READ'].includes(e.state));if(e.state==='PUBLIC_RANGED_GETTERS_READ'){p.getterFallbacks++;assert.equal(e.getterReadback.verified,true);assert.equal(e.getterReadback.getterPasses,2);assert.equal(e.getterReadback.initialSampleCountsAsLaterPass,false);assert.equal(e.getterReadback.observerRevisionCreated,false);assert.equal(e.getterReadback.returnedApiCalls,e.getterReadback.enteredApiCalls);assert.ok(e.getterReadback.enteredApiCalls>=15);assert.equal(e.sample.source,'actual_public_ranged_getters');compact.actualGetterCalls=e.getterReadback.enteredApiCalls;compact.valueObserverReady=e.sample.valueObserverReady;}assert.ok(e.sample&&Object.hasOwn(e.sample,'value'));compact.valueType=Array.isArray(e.sample.value)?'array':typeof e.sample.value;compact.contextSha256=sha(e.sample.context??'');p.verified++;}
     else if(e.state==='TARGET_NOT_PRESENT')p.absent++;else if(e.state==='CLIP_CONTENT_NOT_PRESENT'){assert.ok(e.absenceEvidence);p.clipContentUnavailable++;}else{compact.errorCode=e.error?.code;p.failed.push(compact);}
     p.entries.push(compact);
    }
    await writeFile(output,JSON.stringify(report,null,2)+'\n');if(page%8===0)console.log(JSON.stringify({pass:pass+1,page,offset,total}));assert.equal(await identity(),rootId);if(r.coverage.nextOffset===null){p.registryFullyEnumerated=true;break;}assert.ok(r.coverage.nextOffset>offset);offset=r.coverage.nextOffset;
   }
   assert.equal(p.registryFullyEnumerated,true);assert.equal(p.entries.length,total);const paths=p.entries.map(e=>e.target);assert.equal(new Set(paths).size,total);assert.deepEqual(paths,[...paths].sort());assert.equal(await identity(),rootId);p.completedAt=new Date().toISOString();
   console.log(JSON.stringify({pass:p.number,registeredValues:total,pages:p.pages.length,verified:p.verified,absent:p.absent,clipContentUnavailable:p.clipContentUnavailable,getterFallbacks:p.getterFallbacks,failed:p.failed.length}));
  }
  assert.deepEqual(report.passes[0].entries.map(e=>e.target),report.passes[1].entries.map(e=>e.target));
 }finally{Object.assign(report,await owned.close());}
 assert.equal(report.ownSessionTerminated,true);assert.equal(report.unresolvedRequests,0);scope(await health());assert.equal(sha(await readFile(release.extensionDestination)),release.archiveSha256);
 assert.equal(sha(await readFile(preserve.projectFile)),preserve.afterSha256);report.projectFileUnchanged=true;report.allRequestedTargetsHaveSamples=false;report.unavailableClipContentIsNotVerified=true;report.everyRegisteredPathReadTwice=true;report.observedPresentValuesAllVerified=report.passes.every(p=>p.failed.length===0);report.status=report.observedPresentValuesAllVerified?'NATIVE_REGISTERED_VALUE_PAGES_PRESENT_VALUES_VERIFIED_WITH_EXPLICIT_UNAVAILABLE_TARGETS':'NATIVE_REGISTERED_VALUE_PAGES_ENUMERATED_WITH_UNVERIFIED_VALUES';
}catch(error){report.status='NATIVE_VALUE_REGISTRY_AUDIT_INCOMPLETE';report.failureCode=error.code||error.name;throw error;}
finally{report.completedAt=new Date().toISOString();await writeFile(output,JSON.stringify(report,null,2)+'\n');}
console.log(JSON.stringify({status:report.status,registeredValues:report.passes[0]?.entries.length,ownSessionTerminated:report.ownSessionTerminated,fullGoalComplete:false}));
