import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const release=await json(join(root,'docs/CURRENT_RELEASE.json')),candidate=await json(join(root,'docs/SESSION_SNAPSHOT_CANDIDATE_VERIFICATION.json'));
assert.equal(release.buildId,candidate.buildId,'Kandidat noch nicht ausgewählt; kein nativer Test');
assert.equal(sha(await readFile(release.extensionDestination)),candidate.archiveSha256);
const health=async()=>{const r=await fetch(new URL('/health',release.endpoint),{signal:AbortSignal.timeout(5000)});assert.equal(r.status,200);return r.json();};
const before=await health();assert.equal(before.bitwigConnected,true);assert.equal(before.buildMatches,true);assert.equal(before.state.buildId,candidate.buildId);
const client=new Client({name:'snapshot-native-readonly-acceptance',version:'1'}),receipts=[],checks=[];
const call=async(name,args={})=>{const r=await client.callTool({name,arguments:args});assert.ok(r.structuredContent);receipts.push({name,args,result:r.structuredContent,isError:r.isError===true});return r.structuredContent;};
const read=async path=>{const r=await call('bitwig_api_read',{path});assert.equal(r.success,true,path);assert.equal(r.verified,true,path);return r;};
const validate=(r,prefix,offset,limit,identity)=>{
 assert.equal(r.executed,false);assert.equal(r.atomic,false);assert.equal(r.selectionChanged,false);assert.equal(r.bankPagingChanged,false);assert.deepEqual(r.projectIdentity,identity);
 assert.equal(r.coverage.prefix,prefix);assert.equal(r.coverage.offset,offset);assert.equal(r.coverage.limit,limit);assert.equal(r.coverage.completeProjectState,false);assert.equal(r.coverage.crossPageAtomic,false);
 const targets=r.entries.map(e=>e.target);assert.deepEqual(targets,[...targets].sort());assert.equal(new Set(targets).size,targets.length);
 assert.equal(r.coverage.returnedEntries,r.entries.length);assert.equal(r.coverage.valuesRead,Object.keys(r.data).length);
 assert.equal(r.coverage.returnedEntries,r.coverage.valuesRead+r.coverage.failedValues+r.coverage.unavailableTargets);
 for(const e of r.entries){if(e.verified){assert.equal(e.state,'OBSERVED_VALUE_READ');assert.deepEqual(e.sample,r.data[e.target]);assert.ok(e.observedRevision>0);}
 else{assert.equal(r.data[e.target],undefined);assert.ok(e.error?.code);assert.ok(['VALUE_NOT_VERIFIED','TARGET_NOT_PRESENT'].includes(e.state));}}
 assert.equal(r.success,r.coverage.failedValues===0);assert.equal(r.verified,r.coverage.failedValues===0);
 if(r.coverage.failedValues>0)assert.equal(r.error?.code,'SNAPSHOT_INCOMPLETE');
};
let identity,project,rootId,playing,position,trackBefore,trackAfter,application,send,defaultPage,endPage,unknown,beyond,pages=[];
try{await client.connect(new StreamableHTTPClientTransport(new URL(release.endpoint)));
 const tools=(await client.listTools()).tools;assert.equal(tools.length,72);const tool=tools.find(t=>t.name==='bitwig_get_session_snapshot');assert.equal(tool.inputSchema.properties.limit.maximum,256);assert.equal(tool.inputSchema.properties.offset.minimum,0);
 project=await read('application.projectName');assert.equal(project.value,'New 1');rootId=await read('project.getRootTrackGroup.channelId');identity={project:project.value,projectRootId:rootId.value};
 playing=await read('transport.isPlaying');assert.equal(playing.value,false,'Nur gestoppten Transport als stabilen Vergleich prüfen');position=await read('transport.playPosition');trackBefore=await call('bitwig_list_tracks');assert.equal(trackBefore.verified,true);
 application=await call('bitwig_get_session_snapshot',{prefix:'application.',offset:0,limit:256});validate(application,'application.',0,256,identity);
 assert.deepEqual(application.data['application.projectName']?.value,project.value);checks.push('application_project_name_independently_read');
 let offset=0,total;
 for(let page=0;page<40;page++){
  const r=await call('bitwig_get_session_snapshot',{prefix:'transport.',offset,limit:7});validate(r,'transport.',offset,7,identity);if(total===undefined)total=r.coverage.totalRegisteredValues;assert.equal(r.coverage.totalRegisteredValues,total);pages.push(r);
  if(r.coverage.nextOffset===null)break;assert.equal(r.coverage.nextOffset,offset+r.entries.length);offset=r.coverage.nextOffset;
 }
 assert.ok(pages.length>1);assert.equal(pages.at(-1).coverage.nextOffset,null);assert.equal(pages.reduce((n,p)=>n+p.entries.length,0),total);
 const targets=pages.flatMap(p=>p.entries.map(e=>e.target));assert.equal(new Set(targets).size,total);assert.deepEqual(targets,[...targets].sort());checks.push('native_sorted_paging_no_missing_or_duplicate_registered_paths');
 const transportData=Object.assign({},...pages.map(p=>p.data));assert.deepEqual(transportData['transport.isPlaying']?.value,playing.value);assert.deepEqual(transportData['transport.playPosition']?.value,position.value);
 for(const path of ['application.projectName','transport.isPlaying','transport.playPosition']){const r=await read(path),expected=path.startsWith('application.')?application.data[path].value:transportData[path].value;assert.deepEqual(r.value,expected);}checks.push('three_independent_getter_readbacks');
 defaultPage=await call('bitwig_get_session_snapshot',{prefix:'transport.'});validate(defaultPage,'transport.',0,128,identity);assert.equal(defaultPage.coverage.completeRegistryPrefixCoverage,total<=128);assert.deepEqual(defaultPage.entries.map(e=>e.target),targets.slice(0,128));checks.push('legacy_prefix_only_call_uses_bounded_defaults');
 endPage=await call('bitwig_get_session_snapshot',{prefix:'transport.',offset:total,limit:7});validate(endPage,'transport.',total,7,identity);assert.equal(endPage.entries.length,0);assert.equal(endPage.coverage.nextOffset,null);
 beyond=await call('bitwig_get_session_snapshot',{prefix:'transport.',offset:total+1,limit:7});assert.equal(beyond.success,false);assert.equal(beyond.verified,false);assert.equal(beyond.executed,false);assert.equal(beyond.error?.code,'SNAPSHOT_OFFSET_OUT_OF_RANGE');
 unknown=await call('bitwig_get_session_snapshot',{prefix:'__nonexistent_snapshot_prefix__',limit:7});assert.equal(unknown.success,false);assert.equal(unknown.verified,false);assert.equal(unknown.error?.code,'HANDLE_NOT_FOUND');checks.push('unknown_prefix_and_out_of_range_rejected');
 send=await call('bitwig_get_session_snapshot',{prefix:'tracks.0.sends.0',limit:256});validate(send,'tracks.0.sends.0',0,256,identity);
 assert.ok(send.entries.some(e=>e.target==='tracks.0.sends.0'),'Parameter-Wrapper ist explizit enthalten');
 const generic=await call('bitwig_api_read',{path:'tracks.0.sends.0'}),entry=send.entries.find(e=>e.target==='tracks.0.sends.0');
 if(generic.verified){assert.deepEqual(entry.sample.value,generic.value);}else{assert.equal(entry.verified,false);assert.equal(entry.error.code,generic.error.code);assert.equal(send.success,false);assert.equal(send.error.code,'SNAPSHOT_INCOMPLETE');}
 checks.push('send_parameter_wrapper_and_unready_value_explicitly_reported');
 trackAfter=await call('bitwig_list_tracks');assert.equal(trackAfter.verified,true);assert.deepEqual(trackAfter.tracks,trackBefore.tracks);
 assert.equal((await read('project.getRootTrackGroup.channelId')).value,rootId.value);assert.equal((await read('transport.isPlaying')).value,playing.value);assert.equal((await read('transport.playPosition')).value,position.value);checks.push('native_track_root_and_transport_baseline_preserved');
}finally{await client.close();}
const after=await health();assert.equal(after.state.extensionInstanceId,before.state.extensionInstanceId);assert.equal(after.state.buildId,candidate.buildId);assert.equal(after.state.selectedTrackId,before.state.selectedTrackId);assert.equal(sha(await readFile(release.extensionDestination)),candidate.archiveSha256);
const report={timestamp:new Date().toISOString(),status:'SESSION_SNAPSHOT_CURRENT_NATIVE_READONLY_SCOPE_PASS',buildId:candidate.buildId,extensionInstanceId:after.state.extensionInstanceId,projectIdentity:identity,checks,actualMcpReads:receipts.length,transportPages:pages.length,transportRegisteredValues:pages[0].coverage.totalRegisteredValues,sendFailedValues:send.coverage.failedValues,sendUnreadyValuesReported:send.entries.filter(e=>e.error?.code==='OBSERVATION_NOT_READY').map(e=>e.target),dawMutations:0,installedHashVerified:true,selectionAndTrackAndTransportBaselinePreserved:true,atomic:false,crossPageAtomic:false,completeProjectState:false,fullGoalComplete:false,before,after,receipts,scope:'Actual installed native bounded public-Value snapshot pages and explicit partial-value errors, independent stable getter readbacks in stopped New1. No complete project serialization, cross-page atomicity, audio evaluation or full API acceptance.'};
await writeFile(join(root,'docs/SESSION_SNAPSHOT_NATIVE_READBACK.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,buildId:report.buildId,checks:checks.length,transportPages:report.transportPages,sendFailedValues:report.sendFailedValues,dawMutations:0,fullGoalComplete:false}));
