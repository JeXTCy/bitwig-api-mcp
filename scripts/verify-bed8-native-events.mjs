import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const release=await json(join(root,'docs/CURRENT_RELEASE.json'));
const snapshot=await json(join(root,'docs/BED8_CURRENT_SNAPSHOT_NATIVE_READBACK.json'));
assert.equal(release.buildId,snapshot.buildId);assert.equal(snapshot.failure,null);
assert.equal(sha(await readFile(release.extensionDestination)),release.archiveSha256);
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{};
const get=async path=>{const r=await fetch(new URL(path,release.endpoint),{headers,signal:AbortSignal.timeout(5000)});assert.equal(r.status,200);return r.json();};
const binding=h=>({buildId:h.state?.buildId,instance:h.state?.extensionInstanceId,project:h.state?.projectName});
const before=await get('/health'),scope=binding(before);assert.equal(before.bitwigConnected,true);assert.equal(before.buildMatches,true);assert.equal(scope.buildId,release.buildId);assert.equal(scope.instance,snapshot.extensionInstanceId);assert.equal(scope.project,'New 1');
const debugBefore=await get('/debug/state');
const client=new Client({name:'bed8-native-event-readback',version:'1'}),transport=new StreamableHTTPClientTransport(new URL(release.endpoint),{requestInit:{headers}});
const stateFrames=[],receipts=[];let terminated=false,failure=null,toolsCount,resourcesCount,inventoryHash;
const read=async path=>{assert.deepEqual(binding(await get('/health')),scope);const r=(await client.callTool({name:'bitwig_api_read',arguments:{path}},undefined,{timeout:10000})).structuredContent;assert.equal(r.success,true,path);assert.equal(r.verified,true,path);assert.notEqual(r.executed,true);receipts.push({path,requestId:r.requestId,resultSha256:sha(JSON.stringify(r))});return r.value;};
try{
 await client.connect(transport);toolsCount=(await client.listTools()).tools.length;assert.equal(toolsCount,72);
 resourcesCount=(await client.listResources()).resources.length;assert.equal(resourcesCount,2);
 const caps=await client.readResource({uri:'bitwig://capabilities'});inventoryHash=sha(caps.contents[0].text);assert.equal(inventoryHash,release.capabilityMatrixInventorySha256);
 assert.equal(await read('application.projectName'),scope.project);assert.equal(await read('project.getRootTrackGroup.channelId'),snapshot.projectIdentity.projectRootId);const playing=await read('transport.isPlaying'),position=await read('transport.playPosition');assert.equal(playing,false);
 // Reuse the public HTTP stream. The native TCP server supports one client;
 // a second TCP client would not provide a safe independent tap.
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),5000);let reader;
 try{
  const r=await fetch(new URL('/events',release.endpoint),{headers,signal:controller.signal});assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/text\/event-stream/);reader=r.body.getReader();let buffer='';const decoder=new TextDecoder();
  while(stateFrames.length<3){const {value,done}=await reader.read();if(done)break;buffer+=decoder.decode(value,{stream:true});assert.ok(buffer.length<2*1024*1024);let boundary;
   while((boundary=buffer.indexOf('\n\n'))>=0){const frame=buffer.slice(0,boundary);buffer=buffer.slice(boundary+2);const lines=frame.split('\n'),event=lines.find(x=>x.startsWith('event: '))?.slice(7),text=lines.filter(x=>x.startsWith('data: ')).map(x=>x.slice(6)).join('\n');if(event!=='state'||!text)continue;
    const data=JSON.parse(text);assert.equal(data.buildId,scope.buildId);assert.equal(data.extensionInstanceId,scope.instance);assert.equal(data.projectName,scope.project);assert.equal(data.playing,playing);assert.ok(Number.isSafeInteger(data.observedAt));assert.ok(Math.abs(Date.now()-data.observedAt)<5000);stateFrames.push({observedAt:data.observedAt,receivedAt:Date.now(),buildId:data.buildId,extensionInstanceId:data.extensionInstanceId,playing:data.playing});
   }
  }
 }finally{clearTimeout(timer);await reader?.cancel().catch(()=>{});controller.abort();}
 assert.ok(stateFrames.length>=3);assert.ok(stateFrames.at(-1).observedAt>stateFrames[0].observedAt);
 assert.equal(await read('project.getRootTrackGroup.channelId'),snapshot.projectIdentity.projectRootId);assert.equal(await read('transport.isPlaying'),playing);assert.equal(await read('transport.playPosition'),position);
}catch(e){failure={type:e.constructor.name,detail:e.message.slice(0,1000)};}
finally{try{if(transport.sessionId){await transport.terminateSession();terminated=transport.sessionId===undefined;}}finally{await client.close();}}
const after=await get('/health'),debugAfter=await get('/debug/state');
try{
 assert.deepEqual(binding(after),scope);assert.equal(after.bitwigConnected,true);assert.equal(after.buildMatches,true);assert.equal(terminated,true);assert.equal(sha(await readFile(release.extensionDestination)),release.archiveSha256);
 assert.equal(debugAfter.stateCache.bridgeScope.extensionInstanceId,scope.instance);assert.equal(debugAfter.stateCache.bridgeScope.buildId,scope.buildId);assert.equal(debugAfter.stateCache.bridgeScopeMatchesNativeState,true);assert.equal(debugAfter.stateCache.lastSuccessfulInventoryScopeMatches,true);assert.equal(debugAfter.stateCache.eventEnvelopeRequired,true);assert.ok(debugAfter.stateCache.bridgeAcceptedScopedEvents>debugBefore.stateCache.bridgeAcceptedScopedEvents);
 // These flags intentionally avoid upgrading partial observations into full
 // cache freshness, independent authentication, or whole-project proof.
 assert.equal(debugAfter.stateCache.nativeEventPayloadIdentityVerified,false);assert.equal(debugAfter.stateCache.freshnessVerified,false);assert.equal(debugAfter.stateCache.completeProjectState,false);
}catch(e){failure??={type:e.constructor.name,phase:'final_readback',detail:e.message.slice(0,1000)};}
const report={timestamp:new Date().toISOString(),status:failure?'BED8_NATIVE_EVENT_READBACK_INCOMPLETE':'BED8_NATIVE_STATE_HTTP_STREAM_SCOPED_READBACK_PASS',buildId:release.buildId,archiveSha256:release.archiveSha256,extensionInstanceId:scope.instance,projectIdentity:snapshot.projectIdentity,toolCount:toolsCount,resourceCount:resourcesCount,inventorySha256:inventoryHash,stateFrames,actualMcpReads:receipts.length,receipts,ownSessionTerminated:terminated,foreignSessionsClosed:0,dawMutations:0,failure,cacheScopeMatchesNativeState:debugAfter.stateCache.bridgeScopeMatchesNativeState,eventEnvelopeRequired:debugAfter.stateCache.eventEnvelopeRequired,acceptedNativeFramesIncreased:debugAfter.stateCache.bridgeAcceptedScopedEvents>debugBefore.stateCache.bridgeAcceptedScopedEvents,outerNativeEnvelopeIndependentlyTapped:false,nativeStatePayloadTagsObserved:stateFrames.length>=3,fullCacheFreshnessVerified:false,completeProjectState:false,nativeFullApiVerified:false,fullGoalComplete:false,scope:'Actual installed native state payloads through existing HTTP SSE, changing timestamps, separate project/root/transport getter readbacks, matching cache instance. Outer raw TCP envelope is not independently tapped; self-reported tags do not authenticate the producer.'};
await writeFile(join(root,'docs/BED8_NATIVE_EVENT_READBACK.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:report.status,stateFrames:stateFrames.length,actualMcpReads:receipts.length,ownSessionTerminated:terminated,failure,fullGoalComplete:false}));if(failure)process.exitCode=1;
