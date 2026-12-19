import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const release=await json(join(root,'docs/CURRENT_RELEASE.json'));
assert.equal(release.buildId,'bed8f2faf3eb83465ecfc5c27efe7b1dbf8cb62de36f31bd56f815d875b4126a','Prüflauf ausschließlich für den aktiven Snapshot-Build');
assert.equal(sha(await readFile(release.extensionDestination)),release.archiveSha256);
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{};
const health=async()=>{const r=await fetch(new URL('/health',release.endpoint),{headers,signal:AbortSignal.timeout(5000)});assert.equal(r.status,200);return r.json();};
const scope=h=>({connected:h.bitwigConnected,matches:h.buildMatches,buildId:h.state?.buildId,extensionInstanceId:h.state?.extensionInstanceId,project:h.state?.projectName,selectedTrackId:h.state?.selectedTrackId});
let before;for(let attempt=0;attempt<30;attempt++){before=await health();if(before.pendingCommands===0&&before.state?.pendingCommands===0)break;await new Promise(r=>setTimeout(r,250));}const binding=scope(before);assert.equal(binding.connected,true);assert.equal(binding.matches,true);assert.equal(binding.buildId,release.buildId);assert.equal(binding.project,'New 1');assert.match(binding.extensionInstanceId,/^[a-f0-9-]{36}$/i);assert.equal(before.pendingCommands,0);assert.equal(before.state.pendingCommands,0);
const client=new Client({name:'current-instance-snapshot-readonly',version:'1'}),transport=new StreamableHTTPClientTransport(new URL(release.endpoint),{requestInit:{headers}}),checks=[],receipts=[];
let ownSessionCreated=false,ownSessionTerminated=false,ownPending=false,failure=null,identity,pages=[],sendErrors=[],baselineHashes;
const allowed=new Set(['bitwig_get_session_snapshot','bitwig_api_read','bitwig_list_tracks']);
const call=async(name,args={})=>{
 assert.ok(allowed.has(name),'Nur lesende Tools');assert.deepEqual(scope(await health()),binding,'Instanz-/Projekt-/Auswahlbindung vor jedem Read');
 ownPending=true;let r;try{r=await client.callTool({name,arguments:args},undefined,{timeout:10000});}finally{ownPending=false;}
 assert.ok(r.structuredContent);const v=r.structuredContent;assert.notEqual(v.executed,true,'Kein Write-Beleg aus lesendem Ablauf');
 receipts.push({name,args,success:v.success,verified:v.verified,executed:v.executed,errorCode:v.error?.code??null,requestId:v.requestId??null,resultSha256:sha(JSON.stringify(v))});return v;
};
const read=async path=>{const r=await call('bitwig_api_read',{path});assert.equal(r.success,true,path);assert.equal(r.verified,true,path);return r;};
const validate=(r,prefix,offset,limit)=>{
 assert.equal(r.executed,false);assert.equal(r.atomic,false);assert.equal(r.selectionChanged,false);assert.equal(r.bankPagingChanged,false);assert.deepEqual(r.projectIdentity,identity);
 assert.equal(r.coverage.prefix,prefix);assert.equal(r.coverage.offset,offset);assert.equal(r.coverage.limit,limit);assert.equal(r.coverage.completeProjectState,false);assert.equal(r.coverage.crossPageAtomic,false);
 const paths=r.entries.map(e=>e.target);assert.deepEqual(paths,[...paths].sort());assert.equal(new Set(paths).size,paths.length);
 assert.equal(r.coverage.returnedEntries,r.entries.length);assert.equal(r.coverage.valuesRead,Object.keys(r.data).length);assert.equal(r.entries.length,r.coverage.valuesRead+r.coverage.failedValues+r.coverage.unavailableTargets);
 for(const e of r.entries){if(e.verified){assert.equal(e.state,'OBSERVED_VALUE_READ');assert.deepEqual(e.sample,r.data[e.target]);assert.ok(e.observedRevision>0);}else{assert.equal(r.data[e.target],undefined);assert.ok(e.error?.code);assert.ok(['VALUE_NOT_VERIFIED','TARGET_NOT_PRESENT'].includes(e.state));}}
 assert.equal(r.success,r.coverage.failedValues===0);assert.equal(r.verified,r.coverage.failedValues===0);if(r.coverage.failedValues)assert.equal(r.error.code,'SNAPSHOT_INCOMPLETE');
};
try{
 await client.connect(transport);ownSessionCreated=!!transport.sessionId;assert.equal(ownSessionCreated,true);
 const tools=(await client.listTools()).tools;assert.equal(tools.length,72);const schema=tools.find(t=>t.name==='bitwig_get_session_snapshot').inputSchema;assert.equal(schema.properties.limit.maximum,256);assert.equal(schema.properties.offset.minimum,0);checks.push('actual_http_snapshot_schema');
 const project=await read('application.projectName'),rootId=await read('project.getRootTrackGroup.channelId');identity={project:project.value,projectRootId:rootId.value};assert.equal(project.value,'New 1');
 const playing=await read('transport.isPlaying'),position=await read('transport.playPosition');assert.equal(playing.value,false,'Gestoppter Transport für stabilen Vergleich erforderlich');
 const tracksBefore=await call('bitwig_list_tracks');assert.equal(tracksBefore.verified,true);
 const app=await call('bitwig_get_session_snapshot',{prefix:'application.',offset:0,limit:256});validate(app,'application.',0,256);assert.equal(app.data['application.projectName'].value,project.value);checks.push('independent_application_project_read');
 let offset=0,total;
 for(let i=0;i<40;i++){
  const p=await call('bitwig_get_session_snapshot',{prefix:'transport.',offset,limit:7});validate(p,'transport.',offset,7);if(total===undefined)total=p.coverage.totalRegisteredValues;assert.equal(p.coverage.totalRegisteredValues,total);pages.push(p);
  if(p.coverage.nextOffset===null)break;assert.equal(p.coverage.nextOffset,offset+p.entries.length);offset=p.coverage.nextOffset;
 }
 assert.ok(pages.length>1);assert.equal(pages.at(-1).coverage.nextOffset,null);const targets=pages.flatMap(p=>p.entries.map(e=>e.target));assert.equal(targets.length,total);assert.equal(new Set(targets).size,total);assert.deepEqual(targets,[...targets].sort());checks.push('all_registered_transport_paths_paged_without_gaps_or_duplicates');
 const data=Object.assign({},...pages.map(p=>p.data));assert.deepEqual(data['transport.isPlaying'].value,playing.value);assert.deepEqual(data['transport.playPosition'].value,position.value);
 for(const path of ['application.projectName','transport.isPlaying','transport.playPosition']){const r=await read(path);assert.deepEqual(r.value,path.startsWith('application.')?app.data[path].value:data[path].value);}checks.push('three_separate_getter_readbacks');
 const defaults=await call('bitwig_get_session_snapshot',{prefix:'transport.'});validate(defaults,'transport.',0,128);assert.equal(defaults.coverage.completeRegistryPrefixCoverage,total<=128);assert.deepEqual(defaults.entries.map(e=>e.target),targets.slice(0,128));checks.push('legacy_prefix_only_bounded_defaults');
 const end=await call('bitwig_get_session_snapshot',{prefix:'transport.',offset:total,limit:7});validate(end,'transport.',total,7);assert.equal(end.entries.length,0);assert.equal(end.coverage.nextOffset,null);
 for(const [args,code] of [[{prefix:'transport.',offset:total+1,limit:7},'SNAPSHOT_OFFSET_OUT_OF_RANGE'],[{prefix:'__nonexistent_snapshot_prefix__',limit:7},'HANDLE_NOT_FOUND']]){const r=await call('bitwig_get_session_snapshot',args);assert.equal(r.success,false);assert.equal(r.verified,false);assert.equal(r.executed,false);assert.equal(r.error.code,code);}checks.push('empty_end_page_and_explicit_prefix_offset_errors');
 const send=await call('bitwig_get_session_snapshot',{prefix:'tracks.0.sends.0',limit:256});validate(send,'tracks.0.sends.0',0,256);const wrapper=send.entries.find(e=>e.target==='tracks.0.sends.0');assert.ok(wrapper);
 const generic=await call('bitwig_api_read',{path:'tracks.0.sends.0'});if(generic.verified){assert.deepEqual(wrapper.sample.value,generic.value);}else{assert.equal(wrapper.verified,false);assert.equal(wrapper.error.code,generic.error.code);assert.equal(send.success,false);assert.equal(send.error.code,'SNAPSHOT_INCOMPLETE');}
 sendErrors=send.entries.filter(e=>e.error).map(e=>({target:e.target,state:e.state,code:e.error.code}));checks.push('send_wrapper_failure_is_not_reported_as_success');
 const tracksAfter=await call('bitwig_list_tracks');assert.equal(tracksAfter.verified,true);assert.deepEqual(tracksAfter.tracks,tracksBefore.tracks);assert.equal((await read('project.getRootTrackGroup.channelId')).value,rootId.value);assert.equal((await read('transport.isPlaying')).value,playing.value);assert.equal((await read('transport.playPosition')).value,position.value);
 baselineHashes={tracksBefore:sha(JSON.stringify(tracksBefore.tracks)),tracksAfter:sha(JSON.stringify(tracksAfter.tracks)),transportPosition:sha(JSON.stringify(position.value)),projectRootId:rootId.value};checks.push('independent_track_root_transport_baselines_preserved');
}catch(e){failure={type:e.constructor.name,code:e.code??null,detail:e.message.slice(0,1200)};}
finally{
 try{if(transport.sessionId&&!ownPending){await transport.terminateSession();ownSessionTerminated=transport.sessionId===undefined;}}catch(e){failure??={type:e.constructor.name,phase:'own_session_delete'};}
 await client.close();
}
let after;try{after=await health();assert.deepEqual(scope(after),binding);assert.ok(after.pendingCommands>=0,'Background inventory may concurrently be pending');assert.equal(after.state.pendingCommands,0);assert.equal(sha(await readFile(release.extensionDestination)),release.archiveSha256);assert.equal(ownSessionTerminated,true);}catch(e){failure??={type:e.constructor.name,phase:'final_readback'};}
const report={timestamp:new Date().toISOString(),status:failure?'CURRENT_INSTANCE_SNAPSHOT_NATIVE_READONLY_INCOMPLETE':'CURRENT_INSTANCE_SNAPSHOT_NATIVE_READONLY_SCOPE_PASS',buildId:release.buildId,archiveSha256:release.archiveSha256,extensionInstanceId:binding.extensionInstanceId,projectIdentity:identity,checks,failure,actualMcpReads:receipts.length,transportPages:pages.length,transportRegisteredValues:pages[0]?.coverage.totalRegisteredValues??null,sendErrors,baselineHashes,ownSessionCreated,ownSessionTerminated,foreignSessionsClosed:0,dawMutations:0,atomic:false,crossPageAtomic:false,completeProjectState:false,candidateBed8SnapshotScopeVerified:!failure,fullGoalComplete:false,before:binding,after:after?scope(after):null,receipts,scope:'Bounded public Value registry pages and errors in current installed bed8 instance, no full project serialization or entire API proof.'};
await writeFile(join(root,'docs/BED8_CURRENT_SNAPSHOT_NATIVE_READBACK.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:report.status,extensionInstanceId:binding.extensionInstanceId,checks:checks.length,actualMcpReads:receipts.length,transportPages:pages.length,sendErrors,ownSessionTerminated,dawMutations:0}));if(failure)process.exitCode=1;
