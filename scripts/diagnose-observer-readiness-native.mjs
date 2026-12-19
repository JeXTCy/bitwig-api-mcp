import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const release=await json('docs/CURRENT_RELEASE.json'),prior=await json('docs/SNAPSHOT_ALIAS_NATIVE_VALUE_REGISTRY_AUDIT.json'),baseline=await json('docs/NOTE_CELLS_NATIVE_FINAL_VERIFICATION.json');
assert.equal(release.buildId,prior.buildId);
const paths=prior.passes[0].entries.filter(e=>e.errorCode==='OBSERVATION_NOT_READY').map(e=>e.target);assert.equal(paths.length,72);
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{};
async function scope(){const r=await fetch('http://127.0.0.1:8875/health',{headers,signal:AbortSignal.timeout(5000)});assert.equal(r.status,200);const h=await r.json();assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,release.buildId);assert.equal(h.state.extensionInstanceId,prior.extensionInstanceId);assert.equal(h.state.projectName,'New 1');}
const client=new Client({name:'observer-readiness-native-diagnosis',version:'1'}),transport=new StreamableHTTPClientTransport(new URL(release.endpoint),{requestInit:{headers}}),{ownedSession}=await import(pathToFileURL(release.releaseDirectory+'/scripts/owned-session.mjs')),guard=ownedSession(client,transport);
const report={timestamp:new Date().toISOString(),buildId:release.buildId,extensionInstanceId:prior.extensionInstanceId,dawMutations:0,registryScope:'Only the previous72 OBSERVATION_NOT_READY paths; not a new whole registry audit',passes:[],inspections:[],snapshotPages:[],sendBanks:[],fullGoalComplete:false,status:'OBSERVER_READINESS_DIAGNOSIS_STARTED'};
const file='docs/OBSERVER_READINESS_NATIVE_DIAGNOSIS.json',save=()=>writeFile(file,JSON.stringify(report,null,2)+'\n');await writeFile(file,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
const call=async(name,args={})=>{await scope();return (await guard.client.callTool({name,arguments:args})).structuredContent;};
try{
 await client.connect(transport);
 for(let pass=0;pass<2;pass++){const entries=[];for(const path of paths){const r=await call('bitwig_api_read',{path});entries.push({path,success:r.success,verified:r.verified,executed:r.executed,value:r.value,observedRevision:r.observedRevision,errorCode:r.error?.code});}report.passes.push(entries);await save();}
 for(const path of ['groove.getEnabled','groove.getAccentRate','tracks.0.sends.0','tracks.0.clips.0.color']){
  const r=await call('bitwig_api_inspect',{path});assert.equal(r.success,true);report.inspections.push({path,context:r.data.context,methods:r.data.methods.filter(m=>['get','red','green','blue','alpha','value','markInterested','addValueObserver','isSubscribed'].includes(m.name)),children:r.data.children});
 }
 for(const prefix of ['groove','tracks.0.sends.0','tracks.0.clips.0.color'])report.snapshotPages.push({prefix,result:await call('bitwig_get_session_snapshot',{prefix,limit:256})});
 for(const t of baseline.tracks.tracks.filter(t=>t.type!=='Effect'))report.sendBanks.push({path:'tracks.'+t.index,result:await call('bitwig_get_send_bank',{request:{path:'tracks.'+t.index,expectedChannelId:t.id}})});
 report.clips=await call('bitwig_list_clips',{track:{id:baseline.tracks.tracks[0].id}});
 report.tracks=await call('bitwig_list_tracks');assert.equal(report.tracks.success,true);const compact=t=>Object.fromEntries(['id','name','type','volume','pan','mute','solo','arm'].map(k=>[k,t[k]]));assert.deepEqual(report.tracks.tracks.map(compact),baseline.tracks.tracks.map(compact));
 report.selection=await call('bitwig_get_track_selection');for(const key of ['primaryTrackId','editorTrackIds','mixerTrackIds'])assert.deepEqual(report.selection[key],baseline.selection[key]);
 report.position=(await call('bitwig_api_read',{path:'transport.getPosition'})).value;assert.equal(report.position,0);
 assert.equal((await call('bitwig_api_read',{path:'transport.isPlaying'})).value,false);await scope();
 report.summary=report.passes.map(pass=>({stillObservationNotReady:pass.filter(e=>e.errorCode==='OBSERVATION_NOT_READY').length,nowVerified:pass.filter(e=>e.verified===true).length,otherFailures:pass.filter(e=>!e.verified&&e.errorCode!=='OBSERVATION_NOT_READY').length}));
 report.status='NATIVE_OBSERVER_READINESS_DIAGNOSIS_COMPLETE';
}catch(error){report.status='NATIVE_OBSERVER_READINESS_DIAGNOSIS_FAILED';report.failureCode=error.code??error.name;process.exitCode=1;}
finally{Object.assign(report,await guard.close());await save();}
console.log(JSON.stringify({status:report.status,summary:report.summary,sendBankStates:report.sendBanks.map(s=>({path:s.path,success:s.result.success,code:s.result.error?.code,items:s.result.data?.items?.map(i=>({index:i.index,normalizedObserverReady:i.normalizedObserverReady}))})),ownSessionTerminated:report.ownSessionTerminated,unresolvedRequests:report.unresolvedRequests,dawMutations:0}));
