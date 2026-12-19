import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const json=async p=>JSON.parse((await readFile(new URL(p,import.meta.url),'utf8')).replace(/^\uFEFF/,''));
const sha=b=>createHash('sha256').update(b).digest('hex');
const release=await json('../docs/CURRENT_RELEASE.json'),start=await json('../docs/CURRENT_RELEASE_HTTP_START.json'),terminal=await json('../docs/CURRENT_HTTP_TERMINAL_OBSERVATION.json');
assert.equal(start.pid,73440);assert.equal(start.processCreation,'2026-10-06T04:50:37.5979500Z');assert.equal(terminal.previousPidPresent,false);assert.equal(start.identityVerified,true);assert.equal(start.httpBuildId,release.buildId);assert.equal(sha(await readFile(release.extensionDestination)),release.archiveSha256);
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{};
const health=async()=>{const r=await fetch(new URL('/health',release.endpoint),{headers,signal:AbortSignal.timeout(5000)});assert.equal(r.status,200);return r.json();};
const before=await health();assert.equal(before.bitwigConnected,true);assert.equal(before.buildMatches,true);assert.equal(before.state.buildId,release.buildId);assert.equal(before.state.extensionInstanceId,'dd3d2cd5-4dd2-4bfd-8843-591ab0c28b46');
const client=new Client({name:'owned-http-recovery-readback',version:'1'}),transport=new StreamableHTTPClientTransport(new URL(release.endpoint),{requestInit:{headers}});let terminated=false;const values={};
try{
 await client.connect(transport);assert.ok(transport.sessionId);assert.equal((await client.listTools()).tools.length,72);
 for(const path of ['application.projectName','project.getRootTrackGroup.channelId','transport.isPlaying']){const r=await client.callTool({name:'bitwig_api_read',arguments:{path}},undefined,{timeout:10000});const v=r.structuredContent;assert.equal(v.success,true);assert.equal(v.verified,true);assert.notEqual(v.executed,true);values[path]=v.value;}
 assert.equal(values['application.projectName'],'New 1');assert.equal(values['project.getRootTrackGroup.channelId'],'6193cb3c-82b6-4202-9a30-535a9c7a4cbb');assert.equal(values['transport.isPlaying'],false);
 const r=await client.callTool({name:'bitwig_get_session_snapshot',arguments:{prefix:'transport.isPlaying'}},undefined,{timeout:10000});assert.equal(r.structuredContent.success,true);assert.equal(r.structuredContent.verified,true);assert.equal(r.structuredContent.executed,false);assert.equal(r.structuredContent.data['transport.isPlaying'].value,false);
}finally{try{if(transport.sessionId){await transport.terminateSession();terminated=transport.sessionId===undefined;}}finally{await client.close();}}
assert.equal(terminated,true);const after=await health();assert.equal(after.state.extensionInstanceId,before.state.extensionInstanceId);assert.equal(after.state.buildId,release.buildId);assert.equal(after.pendingCommands,0);assert.equal(after.state.pendingCommands,0);
const report={timestamp:new Date().toISOString(),status:'OWN_HTTP_73440_RECOVERY_NATIVE_READBACK_PASS',pid:start.pid,processCreation:start.processCreation,buildId:release.buildId,extensionInstanceId:after.state.extensionInstanceId,installedSha256:release.archiveSha256,previousPid:55220,previousPidConfirmedAbsent:true,previousExitCause:'UNKNOWN',values,actualMcpReads:4,tools:72,ownSessionTerminated:terminated,foreignSessionsClosed:0,pendingCommands:0,nativePendingCommands:0,productionProcessesStarted:1,productionProcessesStopped:0,bitwigStartedOrStopped:false,dawMutations:0,bed8Installed:false,oldCumulativePromotionPlan:'STALE_PID_AND_START_RECORD_DO_NOT_APPLY',fullGoalComplete:false};
await writeFile(new URL('../docs/CURRENT_HTTP_RECOVERY_NATIVE_READBACK.json',import.meta.url),JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(report));
