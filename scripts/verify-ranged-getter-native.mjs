import assert from 'node:assert/strict';import {readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import {pathToFileURL} from 'node:url';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,'')),sha=b=>createHash('sha256').update(b).digest('hex');
const release=await json('docs/CURRENT_RELEASE.json'),old=await json('docs/RANGED_GETTER_PREDECESSOR_NATIVE_RECHECK.json'),preserve=await json('docs/RANGED_GETTER_NEW1_PRESERVATION.json');
assert.equal(release.buildId,'524e2b6d94014657d48ed5f583492fdc7560ea5fe223053593a0edf784a0cde9');assert.equal(preserve.saveVerified,true);assert.equal(preserve.bitwigClosed,true);assert.equal(sha(await readFile(release.extensionDestination)),release.archiveSha256);assert.equal(sha(await readFile(preserve.projectFile)),preserve.afterSha256);
const paths=old.reads.map(r=>r.path);assert.equal(new Set(paths).size,22);
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{},file='docs/RANGED_GETTER_NATIVE_READBACK.json',report={timestamp:new Date().toISOString(),status:'RANGED_GETTER_NATIVE_STARTED',buildId:release.buildId,projectRootId:old.rootAfter.value,paths,passes:[],sessions:[],dawMutations:0,fullGoalComplete:false,previousAttempt:'docs/RANGED_GETTER_NATIVE_EVIDENCE.json',healthSnapshotWaits:0};
const save=()=>writeFile(file,JSON.stringify(report,null,2)+'\n');await writeFile(file,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
const {ownedSession}=await import(pathToFileURL(release.releaseDirectory+'/scripts/owned-session.mjs'));
async function health(){for(let attempt=0;attempt<21;attempt++){const r=await fetch('http://127.0.0.1:8875/health',{headers,signal:AbortSignal.timeout(5000)});assert.equal(r.status,200);const h=await r.json();assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,release.buildId);assert.equal(h.state.projectName,'New 1');assert.equal(h.state.playing,false);if(report.extensionInstanceId)assert.equal(h.state.extensionInstanceId,report.extensionInstanceId);if(h.pendingCommands===0&&h.state.pendingCommands===0)return h;report.healthSnapshotWaits++;await new Promise(resolve=>setTimeout(resolve,100));}throw Error('PENDING_DID_NOT_CLEAR');}
const ok=r=>{assert.equal(r.success,true);assert.equal(r.verified,true);return r;},compact=t=>Object.fromEntries(['id','name','type','volume','pan','mute','solo','arm'].map(k=>[k,t[k]]));
async function session(pass){
 const client=new Client({name:'ranged-getter-native-independent-'+pass,version:'1'}),transport=new StreamableHTTPClientTransport(new URL(release.endpoint),{requestInit:{headers}}),guard=ownedSession(client,transport);
 const call=async(name,args={})=>{await health();const r=(await guard.client.callTool({name,arguments:args},undefined,{timeout:30000})).structuredContent;assert.ok(r);return r;};
 try{
  await client.connect(transport);const row={pass,reads:[]};report.passes.push(row);row.toolCount=(await client.listTools()).tools.length;assert.equal(row.toolCount,73);assert.equal((await client.listResources()).resources.length,2);
  row.rootBefore=ok(await call('bitwig_api_read',{path:'project.getRootTrackGroup.channelId'}));assert.equal(row.rootBefore.value,report.projectRootId);
  row.modifiedBefore=ok(await call('bitwig_api_read',{path:'project.isModified'}));assert.equal(row.modifiedBefore.value,false);
  for(const path of paths){
   const getter=await call('bitwig_get_ranged_value',{path});row.reads.push({path,getter});await save();ok(getter);
   assert.equal(getter.projectRootId,report.projectRootId);assert.equal(getter.sourceBindingVerified,true);assert.equal(getter.parameterIdentityVerified,false);assert.equal(getter.mutationStateVerified,false);assert.equal(getter.atomic,false);assert.equal(getter.observerRevisionCreated,false);assert.equal(getter.initialSampleCountsAsLaterPass,false);assert.equal(getter.getterPasses,2);assert.equal(getter.laterControllerTickReadback,true);assert.ok(getter.sampleTicks.length>=2);assert.ok(getter.sampleTicks.every((t,i,a)=>t>getter.dispatchTick&&(i===0||t>a[i-1])));
   assert.ok(getter.enteredApiCalls>=15);assert.equal(getter.enteredApiCalls%5,0);assert.equal(getter.returnedApiCalls,getter.enteredApiCalls);assert.equal(getter.data.sampleTick,getter.sampleTicks.at(-1));assert.ok(Number.isFinite(getter.data.normalized)&&getter.data.normalized>=0&&getter.data.normalized<=1);assert.ok(Number.isFinite(getter.data.raw));assert.equal(typeof getter.data.display,'string');assert.equal(getter.data.subscribed,true);assert.equal(getter.data.rawUnit,null);assert.equal(getter.data.rawRangeKnown,false);assert.equal(getter.data.valueObserverReady,getter.data.observedRevision>0);
   const legacy=await call('bitwig_api_read',{path});row.reads.at(-1).legacy=legacy;await save();
  }
  row.positiveControl=ok(await call('bitwig_get_ranged_value',{path:'tracks.0.volume'}));row.nonRanged=await call('bitwig_get_ranged_value',{path:'project.isModified'});assert.equal(row.nonRanged.success,false);assert.equal(row.nonRanged.error.code,'VALUE_NOT_RANGED');assert.equal(row.nonRanged.executed,false);assert.equal(row.nonRanged.enteredApiCalls,0);
  row.tracks=ok(await call('bitwig_list_tracks'));assert.deepEqual(row.tracks.tracks.map(compact),old.tracks.tracks.map(compact));assert.deepEqual(compact(row.tracks.master),compact(old.tracks.master));
  row.selection=ok(await call('bitwig_get_track_selection'));for(const key of ['primaryTrackId','editorTrackIds','mixerTrackIds'])assert.deepEqual(row.selection[key],old.selection[key]);
  row.positions={};for(const path of Object.keys(old.positions))row.positions[path]=ok(await call('bitwig_api_read',{path})).value;assert.deepEqual(row.positions,old.positions);
  row.modifiedAfter=ok(await call('bitwig_api_read',{path:'project.isModified'}));assert.equal(row.modifiedAfter.value,false);row.rootAfter=ok(await call('bitwig_api_read',{path:'project.getRootTrackGroup.channelId'}));assert.equal(row.rootAfter.value,row.rootBefore.value);assert.equal(row.rootAfter.observedRevision,row.rootBefore.observedRevision);row.baselinePreserved=true;
 }finally{report.sessions.push({pass,...await guard.close()});await save();}
}
try{
 const h=await health();report.extensionInstanceId=h.state.extensionInstanceId;assert.notEqual(report.extensionInstanceId,old.extensionInstanceId);await save();
 await session(1);await session(2);
 assert.ok(report.sessions.every(s=>s.ownSessionTerminated&&s.unresolvedRequests===0));
 const reads=report.passes.flatMap(p=>p.reads);report.summary={paths:22,independentSdkPasses:2,verifiedRangedReads:reads.filter(r=>r.getter.success&&r.getter.verified).length,actualGetterEntries:reads.reduce((n,r)=>n+r.getter.enteredApiCalls,0),numericObserverNotReady:reads.filter(r=>!r.getter.data.valueObserverReady).length,legacyErrors:Object.fromEntries([...new Set(reads.map(r=>r.legacy.error?.code).filter(Boolean))].map(code=>[code,reads.filter(r=>r.legacy.error?.code===code).length])),legacyVerified:reads.filter(r=>r.legacy.verified).length};
 assert.equal(report.summary.verifiedRangedReads,44);assert.equal(sha(await readFile(preserve.projectFile)),preserve.afterSha256);report.savedFileUnchanged=true;report.baselinePreserved=true;report.status='RANGED_GETTER_NATIVE_22_PATHS_TWO_INDEPENDENT_SDK_PASSES_AND_BASELINE_PASS';
}catch(error){report.status='RANGED_GETTER_NATIVE_STOPPED_NO_AUTOMATIC_RETRY';report.failureCode=error.code??error.name;report.failureHint=String(error.message).replace(/[^a-zA-Z0-9 _=.<>!-]/g,' ').slice(0,150);process.exitCode=1;}
finally{await save();}
console.log(JSON.stringify({status:report.status,summary:report.summary,baselinePreserved:report.baselinePreserved,sessions:report.sessions,fullGoalComplete:false}));
