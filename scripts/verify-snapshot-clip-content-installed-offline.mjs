import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const sha=b=>createHash('sha256').update(b).digest('hex');
const release=await json('docs/CURRENT_RELEASE.json'),stage=await json('docs/SNAPSHOT_CLIP_CONTENT_STAGED_RELEASE.json');
assert.equal(release.buildId,stage.buildId);assert.equal(sha(await readFile('docs/CURRENT_RELEASE.json')),sha(await readFile('docs/SNAPSHOT_CLIP_CONTENT_STAGED_RELEASE.json')));
execFileSync(process.execPath,['scripts/check-current-release.mjs'],{windowsHide:true});
const closed=()=>{
 const value=JSON.parse(execFileSync('powershell.exe',['-NoProfile','-NonInteractive','-Command',"$ErrorActionPreference='Stop'; . './scripts/bitwig-process-guard.ps1'; Get-BitwigProcessPresence | ConvertTo-Json -Depth 5 -Compress"],{encoding:'utf8',windowsHide:true}));
 assert.equal(value.inventoryComplete,true);assert.equal(value.closedVerified,true);return value;
};
const beforePresence=closed();assert.equal(sha(await readFile(release.extensionDestination)),release.archiveSha256);
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{};
const get=async path=>{const response=await fetch(new URL(path,release.endpoint),{headers,signal:AbortSignal.timeout(5000)});assert.equal(response.status,200);return response.json();};
const before=await get('/health');assert.equal(before.bitwigConnected,false);assert.equal(before.pendingCommands,0);assert.equal((await get('/version')).buildId,release.buildId);
const report={timestamp:new Date().toISOString(),status:'INSTALLED_SNAPSHOT_CLIP_CONTENT_CHECK_STARTED',buildId:release.buildId,archiveSha256:release.archiveSha256,beforePresence,dawMutations:0,foreignSessionsClosed:0,nativeVerified:false,fullGoalComplete:false};
const client=new Client({name:'installed-offline-dispatch-sdk-proof',version:'1'}),transport=new StreamableHTTPClientTransport(new URL(release.endpoint),{requestInit:{headers}});
const {ownedSession}=await import(pathToFileURL(release.releaseDirectory+'/scripts/owned-session.mjs')),guard=ownedSession(client,transport);
const output='docs/SNAPSHOT_CLIP_CONTENT_INSTALLED_OFFLINE_VERIFICATION.json';
await writeFile(output,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
try{
 try{
  await client.connect(transport);report.toolCount=(await client.listTools()).tools.length;assert.equal(report.toolCount,72);
  report.resourceCount=(await client.listResources()).resources.length;assert.equal(report.resourceCount,2);
  report.inventorySha256=sha((await client.readResource({uri:'bitwig://capabilities'})).contents[0].text);assert.equal(report.inventorySha256,release.capabilityMatrixInventorySha256);
  const response=await guard.client.callTool({name:'bitwig_get_session_snapshot',arguments:{prefix:'transport.isPlaying'}});
  assert.equal(response.isError,true);report.snapshot=response.structuredContent;
  assert.equal(report.snapshot.success,false);assert.equal(report.snapshot.verified,false);assert.equal(report.snapshot.error.code,'EXTENSION_NOT_CONNECTED');
  assert.equal(report.snapshot.executed,false);assert.equal(report.snapshot.executionUnknown,false);assert.equal(report.snapshot.noAutomaticRetry,false);
 }finally{Object.assign(report,await guard.close());}
 assert.equal(report.ownSessionTerminated,true);assert.equal(report.unresolvedRequests,0);
 report.afterPresence=closed();const after=await get('/health');assert.equal(after.bitwigConnected,false);assert.equal(after.pendingCommands,0);
 assert.equal((await get('/version')).buildId,release.buildId);assert.equal(sha(await readFile(release.extensionDestination)),release.archiveSha256);
 report.status='INSTALLED_ACTUAL_HTTP_MCP_SNAPSHOT_CLIP_CONTENT_AND_OWN_SESSION_PASS';
}catch(error){report.status='INSTALLED_SNAPSHOT_CLIP_CONTENT_CHECK_FAILED';report.failureCode=error.code||error.name;throw error;}
finally{await writeFile(output,JSON.stringify(report,null,2)+'\n');}
console.log(JSON.stringify({status:report.status,buildId:report.buildId,toolCount:report.toolCount,ownSessionTerminated:report.ownSessionTerminated,nativeVerified:false}));
