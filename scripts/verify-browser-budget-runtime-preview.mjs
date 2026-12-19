import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {createServer} from 'node:net';
const root=resolve(import.meta.dirname,'..'),json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const proof=await json(join(root,'docs/BROWSER_BUDGET_CANDIDATE_VERIFICATION.json')),manifest=await json(join(root,'docs/CURRENT_RELEASE.json'));
const require=createRequire(join(proof.directory,'package.json'));
const {Client}=await import(pathToFileURL(require.resolve('@modelcontextprotocol/sdk/client/index.js'))),{StreamableHTTPClientTransport}=await import(pathToFileURL(require.resolve('@modelcontextprotocol/sdk/client/streamableHttp.js')));
const {startServer}=await import(pathToFileURL(join(proof.directory,'src/server.mjs'))),{Bridge}=await import(pathToFileURL(join(proof.directory,'src/bridge.mjs')));
const currentHealth=()=>fetch(new URL('/health',manifest.endpoint)).then(r=>r.json());const before=await currentHealth();assert.equal(before.state.buildId,manifest.buildId);assert.equal(before.bitwigConnected,true);
const port=await new Promise((resolve,reject)=>{const probe=createServer();probe.once('error',reject);probe.listen(0,'127.0.0.1',()=>{const p=probe.address().port;probe.close(e=>e?reject(e):resolve(p));});});
// Real Bridge configured to destination TCP port0, which cannot be a user listener.
// It must never connect to the active native 8876 bridge or displace its client.
const runtime=await startServer({port,bridge:new Bridge(0),token:undefined}),endpoint=new URL('http://127.0.0.1:'+port+'/mcp'),client=new Client({name:'browser-budget-isolated-real-http-preview',version:'1'});
let report,transport;
try{
 const version=await fetch(new URL('/version',endpoint)).then(r=>r.json());assert.equal(version.buildId,proof.buildId);
 assert.equal(runtime.server.address().address,'127.0.0.1');
 transport=new StreamableHTTPClientTransport(endpoint);await client.connect(transport);assert.ok(transport.sessionId);
 const tools=await client.listTools(),resources=await client.listResources();assert.equal(tools.tools.length,72);assert.equal(resources.resources.length,2);
 const tool=tools.tools.find(t=>t.name==='bitwig_get_session_snapshot');assert.equal(tool.annotations.readOnlyHint,true);assert.equal(tool.inputSchema.properties.limit.maximum,256);assert.equal(tool.inputSchema.properties.offset.minimum,0);
 const offline=await client.callTool({name:tool.name,arguments:{prefix:'application.',offset:0,limit:128}});assert.equal(offline.isError,true);assert.equal(offline.structuredContent.error.code,'EXTENSION_NOT_CONNECTED');assert.equal(offline.structuredContent.verified,false);assert.equal(offline.structuredContent.executed,null);
 const invalid=await client.callTool({name:tool.name,arguments:{limit:257}});assert.equal(invalid.isError,true);assert.equal(invalid.structuredContent.error.code,'INVALID_ARGUMENTS');assert.equal(invalid.structuredContent.executed,false);
 const browser=tools.tools.find(t=>t.name==='bitwig_browser_search');assert.equal(browser.inputSchema.properties.limit.maximum,1024);assert.match(browser.description,/nextOffset/);
 const searchOffline=await client.callTool({name:browser.name,arguments:{limit:1024}});assert.equal(searchOffline.isError,true);assert.equal(searchOffline.structuredContent.error.code,'EXTENSION_NOT_CONNECTED');
 const searchInvalid=await client.callTool({name:browser.name,arguments:{limit:1025}});assert.equal(searchInvalid.isError,true);assert.equal(searchInvalid.structuredContent.executed,false);
 report={timestamp:new Date().toISOString(),status:'BROWSER_BUDGET_REAL_HTTP_ISOLATED_PREVIEW_PASS',buildId:proof.buildId,endpoint:endpoint.href,actualTools:72,actualResources:2,realStreamableHttpSession:true,bridgeMocked:false,serviceMocked:false,bridgeDestinationPort:0,activeNativeBridgeNeverContacted:true,offlineReadRejected:true,browserOfflineRejected:true,browserInvalidRangeRejected:true,ownSessionTerminated:true,invalidRangeRejectedBeforeDispatch:true,bitwigWritesIssued:0,previewClosed:false,liveCandidateVerified:false,scope:'Actual candidate HTTP/SDK/Bridge with real offline rejection, explicitly isolated from active native8876. No candidate native reads or mutations.'};
 report.offlineExecutedField=offline.structuredContent.executed;
}finally{try{if(transport?.sessionId)await transport.terminateSession();}finally{await client.close();await runtime.close();}}
await new Promise((resolve,reject)=>{const check=createServer();check.once('error',reject);check.listen(port,'127.0.0.1',()=>check.close(e=>e?reject(e):resolve()));});
report.previewClosed=true;const after=await currentHealth();assert.equal(after.bitwigConnected,true);assert.equal(after.state.buildId,before.state.buildId);assert.equal(after.state.extensionInstanceId,before.state.extensionInstanceId);report.existingNativeConnectionPreserved=true;
await writeFile(join(root,'docs/BROWSER_BUDGET_REAL_HTTP_PREVIEW.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
