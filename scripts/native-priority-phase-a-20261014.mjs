import {readFile,writeFile} from 'node:fs/promises';
import {Client} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import {StreamableHTTPClientTransport} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/streamableHttp.js';
import {ownedSession} from '../release-candidates/note-preflight-evidence-20261010/scripts/owned-session.mjs';
import assert from 'node:assert/strict';
const file='docs/NATIVE_PRIORITY_PHASE_A_20261014.json',expected=JSON.parse(await readFile('docs/TRACK_BROWSER_INDEX_DEVELOPMENT_SNAPSHOT_20261014.json','utf8'));
const r={timestamp:new Date().toISOString(),status:'PHASE_A_STARTED',buildId:expected.buildId,actions:[],nativeToolsTested:0,writes:0,fullGoalComplete:false};
await writeFile(file,JSON.stringify(r,null,2)+'\n',{flag:'wx'});
const save=()=>writeFile(file,JSON.stringify(r,null,2)+'\n');
const client=new Client({name:'native-priority-phase-a',version:'1'}),transport=new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp')),owned=ownedSession(client,transport);
try{
 await client.connect(transport);r.mcpInitializeCompleted=true;r.negotiatedProtocol=client.getServerVersion();r.toolContracts=(await client.listTools()).tools;
 assert.deepEqual(r.toolContracts,expected.toolContracts);r.full191ToolContractsMatch=true;
 r.healthBefore=await fetch('http://127.0.0.1:8875/health').then(x=>x.json());assert.equal(r.healthBefore.bitwigConnected,true);assert.equal(r.healthBefore.buildMatches,true);assert.equal(r.healthBefore.state.buildId,expected.buildId);
 r.extensionInstanceId=r.healthBefore.state.extensionInstanceId;r.resources=(await client.listResources()).resources;assert.equal(r.resources.length,2);
 const call=async(name,args={})=>{const request={name,arguments:args},result=(await owned.client.callTool(request)).structuredContent;r.actions.push({request,result});await save();assert.notEqual(result?.executed,null);assert.notEqual(result?.executionUnknown,true);assert.equal(result?.success,true);assert.equal(result?.verified,true);return result;};
 const name=await call('bitwig_api_read',{path:'application.projectName'});assert.equal(name.value,'Bitwig MCP Native TEST 20261014');
 const root=await call('bitwig_api_read',{path:'project.getRootTrackGroup.channelId'});assert.ok(root.value);
 r.expectedScope={project:name.value,projectRootId:root.value,buildId:r.buildId,extensionInstanceId:r.extensionInstanceId};
 assert.equal((await call('bitwig_api_read',{path:'project.isModified'})).value,false);
 for(const path of ['transport.isPlaying','transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled'])assert.equal((await call('bitwig_api_read',{path})).value,false);
 r.transport=await call('bitwig_transport',{action:'get'});r.timeSignature=await call('bitwig_get_time_signature');
 r.trackWindow=await call('bitwig_get_track_bank_window',{scope:'tracks'});
 const nameAfter=await call('bitwig_api_read',{path:'application.projectName'}),rootAfter=await call('bitwig_api_read',{path:'project.getRootTrackGroup.channelId'});assert.equal(nameAfter.value,name.value);assert.equal(rootAfter.value,root.value);
 r.healthAfter=await fetch('http://127.0.0.1:8875/health').then(x=>x.json());assert.equal(r.healthAfter.state.extensionInstanceId,r.extensionInstanceId);assert.equal(r.healthAfter.pendingCommands,0);
 r.nativeToolsTested=new Set(r.actions.map(x=>x.request.name)).size;r.status='PHASE_A_IDENTITY_HANDSHAKE_READBACK_PASS';r.nativeVerified=true;r.nativeVerifiedScope='Only listed read-only actions and MCP connection identity; no DAW write or audio/persistence acceptance';
}catch(e){r.status='PHASE_A_STOPPED_NO_WRITES';r.error={message:e.message,code:e.code};process.exitCode=1;}
finally{r.session=await owned.close();await save();console.log(JSON.stringify({status:r.status,buildId:r.buildId,extensionInstanceId:r.extensionInstanceId,nativeToolsTested:r.nativeToolsTested,actions:r.actions.length,session:r.session,error:r.error}));}
