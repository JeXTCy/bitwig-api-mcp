import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const release=await json(join(root,'docs/CURRENT_RELEASE.json')),stage=await json(join(root,'docs/CAPABILITY_MATRIX_STAGED_RELEASE.json')),receipt=await json(join(root,'docs/OFFLINE_BED8_INSTALLATION.json'));
assert.equal(release.buildId,'bed8f2faf3eb83465ecfc5c27efe7b1dbf8cb62de36f31bd56f815d875b4126a');assert.equal(receipt.status,'OFFLINE_BED8_INSTALLATION_HTTP_PASS_NATIVE_NOT_LOADED');assert.equal(sha(await readFile(join(root,'docs/CURRENT_RELEASE.json'))),sha(await readFile(join(root,'docs/CAPABILITY_MATRIX_STAGED_RELEASE.json'))));assert.equal(sha(await readFile(release.extensionDestination)),stage.archiveSha256);
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{};
const fetchJson=async p=>{const r=await fetch(new URL(p,release.endpoint),{headers,signal:AbortSignal.timeout(5000)});assert.equal(r.status,200);return r.json();};
const before=await fetchJson('/health');assert.equal(before.bitwigConnected,false);assert.equal(before.pendingCommands,0);const version=await fetchJson('/version');assert.equal(version.buildId,release.buildId);
const client=new Client({name:'bed8-offline-current-mcp-verification',version:'1'}),transport=new StreamableHTTPClientTransport(new URL(release.endpoint),{requestInit:{headers}});let sessionTerminated=false;let tools,resources,offlineCode,inventoryHash,inventoryCount;
try{
 await client.connect(transport);assert.ok(transport.sessionId);tools=(await client.listTools()).tools;assert.equal(tools.length,72);resources=(await client.listResources()).resources;assert.equal(resources.length,2);
 assert.ok(resources.some(r=>r.uri==='bitwig://capabilities'));assert.ok(resources.some(r=>r.uri==='bitwig://status'));
 const caps=await client.readResource({uri:'bitwig://capabilities'});assert.equal(caps.contents.length,1);inventoryHash=sha(caps.contents[0].text);assert.equal(inventoryHash,release.capabilityMatrixInventorySha256);const inventory=JSON.parse(caps.contents[0].text);inventoryCount=inventory.methodCount;assert.equal(inventoryCount,1583);
 const status=JSON.parse((await client.readResource({uri:'bitwig://status'})).contents[0].text);assert.equal(status.connected,false);
 const result=await client.callTool({name:'bitwig_get_session_snapshot',arguments:{prefix:'transport.isPlaying'}},undefined,{timeout:10000});assert.equal(result.isError,true);assert.equal(result.structuredContent.success,false);assert.equal(result.structuredContent.verified,false);assert.equal(result.structuredContent.error.code,'EXTENSION_NOT_CONNECTED');offlineCode=result.structuredContent.error.code;
}finally{try{if(transport.sessionId){await transport.terminateSession();sessionTerminated=transport.sessionId===undefined;}}finally{await client.close();}}
assert.equal(sessionTerminated,true);const after=await fetchJson('/health');assert.equal(after.bitwigConnected,false);assert.equal(after.pendingCommands,0);assert.equal(sha(await readFile(release.extensionDestination)),release.archiveSha256);
const report={timestamp:new Date().toISOString(),status:'BED8_INSTALLED_ACTUAL_HTTP_MCP_OFFLINE_CONTRACT_PASS',pid:receipt.pid,processCreation:receipt.processCreation,buildId:release.buildId,archiveSha256:release.archiveSha256,toolCount:tools.length,resourceCount:resources.length,inventoryDeclarations:inventoryCount,inventorySha256:inventoryHash,actualSnapshotCallError:offlineCode,falseSuccessRejected:true,ownSessionTerminated:sessionTerminated,foreignSessionsClosed:0,installedHashVerified:true,pendingCommands:0,bitwigConnected:false,loadedInBitwig:false,nativeVerified:false,fullGoalComplete:false,dawMutations:0,processesStopped:0,scope:'Actual installed bed8 HTTP transport and capabilities resource with native Bitwig closed. No native execution or full API proof.'};
await writeFile(join(root,'docs/BED8_OFFLINE_MCP_VERIFICATION.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(report));
