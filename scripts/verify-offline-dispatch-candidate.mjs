import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import net from 'node:net';
import {once} from 'node:events';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const sha=b=>createHash('sha256').update(b).digest('hex');
const prep=await json('docs/OFFLINE_DISPATCH_PREPARATION.json'),dir=prep.directory;
const current=await json('docs/CURRENT_RELEASE.json');
assert.equal(current.buildId,prep.parentBuildId);
const inventoryBytes=await readFile(dir+'/docs/api-inventory.json');
const canonicalInventory=value=>({...value,generatedAt:null,methods:value.methods.map(row=>({...row,...(row.reflectedMethods?{reflectedMethods:[...row.reflectedMethods].sort((a,b)=>a.signature.localeCompare(b.signature))}:{})}))});
assert.deepEqual(canonicalInventory(JSON.parse(inventoryBytes)),canonicalInventory(await json(current.releaseDirectory+'/docs/api-inventory.json')));
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{};
const health=()=>fetch('http://127.0.0.1:8875/health',{headers,signal:AbortSignal.timeout(5000)}).then(r=>{assert.equal(r.status,200);return r.json();});
const before=await health();assert.equal(before.bitwigConnected,true);assert.equal(before.buildMatches,true);
const installedBefore=sha(await readFile(current.extensionDestination));assert.equal(installedBefore,current.archiveSha256);
const {Bridge}=await import(pathToFileURL(dir+'/src/bridge.mjs'));
const {startServer}=await import(pathToFileURL(dir+'/src/server.mjs'));
const {ownedSession}=await import(pathToFileURL(dir+'/scripts/owned-session.mjs'));
const bridge=new Bridge();bridge.close(); // No native connection or production port is attempted.
const probe=net.createServer();probe.listen(0,'127.0.0.1');await once(probe,'listening');
const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
assert.ok(port!==8875&&port!==8876);
// startServer accepts only actual configured ports; refuse a bind race without retry.
const runtime=await startServer({port,bridge}),base='http://127.0.0.1:'+runtime.server.address().port;
const client=new Client({name:'offline-dispatch-candidate-http',version:'1'}),transport=new StreamableHTTPClientTransport(new URL(base+'/mcp'),{requestInit:{headers}}),guard=ownedSession(client,transport);
const report={timestamp:new Date().toISOString(),status:'OFFLINE_DISPATCH_ISOLATED_HTTP_CHECK_STARTED',directory:dir,buildId:(await json(dir+'/build-info.json')).buildId,nativePortAttempted:false,dawMutations:0,fullGoalComplete:false};
try{
 try{
  await client.connect(transport);
  const version=await fetch(base+'/version',{headers}).then(r=>r.json());assert.equal(version.buildId,report.buildId);
  report.toolCount=(await client.listTools()).tools.length;assert.equal(report.toolCount,72);
  report.resourceCount=(await client.listResources()).resources.length;assert.equal(report.resourceCount,2);
  report.inventorySha256=sha((await client.readResource({uri:'bitwig://capabilities'})).contents[0].text);assert.equal(report.inventorySha256,sha(inventoryBytes));
  report.inventoryDeclarationsUnchanged=true;
  const response=await guard.client.callTool({name:'bitwig_get_session_snapshot',arguments:{prefix:'transport.isPlaying'}});
  assert.equal(response.isError,true);report.snapshot=response.structuredContent;
  assert.equal(report.snapshot.success,false);assert.equal(report.snapshot.verified,false);assert.equal(report.snapshot.error.code,'EXTENSION_NOT_CONNECTED');
  assert.equal(report.snapshot.executed,false);assert.equal(report.snapshot.executionUnknown,false);assert.equal(report.snapshot.noAutomaticRetry,false);
 }finally{Object.assign(report,await guard.close());}
 assert.equal(report.ownSessionTerminated,true);assert.equal(report.unresolvedRequests,0);
 assert.equal(bridge.pending.size,0);assert.equal(bridge.socket,null);
 report.status='OFFLINE_DISPATCH_ISOLATED_ACTUAL_SERVER_SDK_AND_OWN_SESSION_PASS';
}finally{await runtime.close();}
const after=await health();assert.equal(after.bitwigConnected,true);assert.equal(after.buildMatches,true);assert.equal(after.state.buildId,before.state.buildId);assert.equal(after.state.extensionInstanceId,before.state.extensionInstanceId);
assert.equal(sha(await readFile(current.extensionDestination)),installedBefore);
report.productionBuildUnchanged=true;report.productionInstanceUnchanged=true;report.installedArchiveUnchanged=true;
await writeFile('docs/OFFLINE_DISPATCH_ISOLATED_HTTP_VERIFICATION.json',JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:report.status,buildId:report.buildId,toolCount:report.toolCount,ownSessionTerminated:report.ownSessionTerminated,productionBuildUnchanged:true}));
