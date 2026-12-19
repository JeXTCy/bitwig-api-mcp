import {readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const release=JSON.parse(await readFile(join(root,'docs/CURRENT_RELEASE.json'),'utf8'));
const health=await fetch(new URL('/health',release.endpoint),{signal:AbortSignal.timeout(5000)}).then(r=>r.json());
assert.equal(health.bitwigConnected,true);assert.equal(health.buildMatches,true);assert.equal(health.state.buildId,release.buildId);
const client=new Client({name:'native-send-getter-readback',version:'1'}),receipts=[];
const call=async(name,args={})=>{const r=await client.callTool({name,arguments:args});const s=r.structuredContent;receipts.push({name,args,result:s,isError:r.isError===true});return s;};
let project,rootIdentity,tracks,playing,position,before,after,generic;
try{await client.connect(new StreamableHTTPClientTransport(new URL(release.endpoint)));
 project=await call('bitwig_api_read',{path:'application.projectName'});assert.equal(project.value,'New 1');
 rootIdentity=await call('bitwig_api_read',{path:'project.getRootTrackGroup.channelId'});assert.equal(rootIdentity.success,true);
 for(let i=0;i<10;i++){tracks=await call('bitwig_list_tracks');if(tracks.success)break;assert.equal(tracks.error?.code,'SNAPSHOT_INCOMPLETE');await new Promise(r=>setTimeout(r,100));}
 assert.equal(tracks.success,true);assert.ok(tracks.tracks.length>0);
 playing=await call('bitwig_api_read',{path:'transport.isPlaying'});position=await call('bitwig_api_read',{path:'transport.playPosition'});
 const request={path:'tracks.0',expectedChannelId:tracks.tracks[0].id};
 before=await call('bitwig_get_send_bank',{request});after=await call('bitwig_get_send_bank',{request});
 generic=await call('bitwig_api_read',{path:'tracks.0.sends.0'});
}finally{await client.close();}
const verified=before?.success===true&&before.verified===true&&after?.success===true&&after.verified===true&&JSON.stringify(before.data)===JSON.stringify(after.data);
if(verified){for(const result of [before,after]){assert.equal(result.executed,false);assert.equal(result.data.projectRootId,rootIdentity.value);assert.equal(result.data.channelId,tracks.tracks[0].id);assert.equal(result.data.atomic,false);assert.equal(result.data.laterControllerTickReadback,false);assert.equal(result.data.getterPasses,2);assert.equal(result.data.selectionChanged,false);assert.equal(result.data.bankPagingChanged,false);for(const item of result.data.items.filter(i=>i.exists)){assert.equal(item.normalizedSource,'SettableRangedValue.get');assert.equal(item.normalizedObserverReady,item.observedRevision>0);assert.ok(Number.isFinite(item.normalized)&&item.normalized>=0&&item.normalized<=1);assert.equal(item.destinationIdentityVerified,false);if(item.observedRevision===0)assert.equal(generic.error?.code,'OBSERVATION_NOT_READY');}}}
assert.equal(sha(await readFile(release.archive)),release.archiveSha256);assert.equal(sha(await readFile(release.extensionDestination)),release.archiveSha256);
const report={timestamp:new Date().toISOString(),status:verified?'SEND_GETTER_CURRENT_NATIVE_READBACK_PASS':'SEND_GETTER_CURRENT_NATIVE_READBACK_NOT_VERIFIED',buildId:release.buildId,extensionInstanceId:health.state.extensionInstanceId,bitwigVersion:health.state.bitwigVersion,apiVersion:health.state.apiVersion,project:project.value,projectRootId:rootIdentity.value,channelId:tracks.tracks[0].id,channelName:tracks.tracks[0].name,installedHashVerified:true,success:verified,verified,executed:false,daWMutations:0,independentMcpReads:2,publicGetterPassesPerRead:2,normalizedObserverReady:after?.data?.items?.[0]?.normalizedObserverReady??null,normalizedObserverRevision:after?.data?.items?.[0]?.observedRevision??null,genericNormalizedReadGuardUnchanged:generic.error?.code==='OBSERVATION_NOT_READY',before,after,genericRead:generic,playing:playing.value,transportPosition:position.value,receipts,fullGoalComplete:false,completeRoutingMatrixVerified:false,scope:'Actual loaded native candidate, owner/root/metadata and two separate MCP getter reads. Same-controller-thread internal two-pass consistency, no atomic snapshot, no later-tick callback or full routing proof.'};
await writeFile(join(root,'docs/SEND_GETTER_NATIVE_READBACK.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({status:report.status,buildId:report.buildId,project:report.project,channel:report.channelName,observerReady:report.normalizedObserverReady,observerRevision:report.normalizedObserverRevision,items:after?.data?.items?.map(i=>({index:i.index,name:i.name,normalized:i.normalized,display:i.display})),error:after?.error?.code??null,daWMutations:0}));
