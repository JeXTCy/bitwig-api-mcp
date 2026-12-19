import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {createServer} from 'node:net';
const root=resolve(import.meta.dirname,'..'),json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const proof=await json(join(root,'docs/SEND_BANK_CANDIDATE_VERIFICATION.json')),manifest=await json(join(root,'docs/CURRENT_RELEASE.json'));
const require=createRequire(join(proof.directory,'package.json'));
const {Client}=await import(pathToFileURL(require.resolve('@modelcontextprotocol/sdk/client/index.js')));
const {StreamableHTTPClientTransport}=await import(pathToFileURL(require.resolve('@modelcontextprotocol/sdk/client/streamableHttp.js')));
const {startServer}=await import(pathToFileURL(join(proof.directory,'src/server.mjs')));
// OS-assigned unused loopback port. A race fails; no port/process is reclaimed.
const port=await new Promise((resolve,reject)=>{const probe=createServer();probe.once('error',reject);probe.listen(0,'127.0.0.1',()=>{const p=probe.address().port;probe.close(e=>e?reject(e):resolve(p));});});
const token=process.env.BITWIG_MCP_TOKEN,headers=token?{Authorization:'Bearer '+token}:{};
const runtime=await startServer({port,token}),endpoint=new URL('http://127.0.0.1:'+port+'/mcp'),client=new Client({name:'send-bank-real-http-preview',version:'1'});
const get=async path=>{const r=await fetch(new URL(path,endpoint),{headers,signal:AbortSignal.timeout(5000)});assert.equal(r.status,200);return r.json();};
let report;
try{
 const version=await get('/version'),health=await get('/health');assert.equal(version.buildId,proof.buildId);assert.equal(health.bitwigConnected,false);
 assert.equal(runtime.server.address().address,'127.0.0.1');
 const transport=new StreamableHTTPClientTransport(endpoint,{requestInit:{headers}});await client.connect(transport);assert.ok(transport.sessionId);
 const tools=await client.listTools();assert.equal(tools.tools.length,72);const tool=tools.tools.find(t=>t.name==='bitwig_get_send_bank');assert.ok(tool);assert.equal(tool.annotations.readOnlyHint,true);assert.equal(tool.annotations.destructiveHint,false);
 assert.equal(tool.inputSchema.properties.request.properties.expectedChannelId.type,'string');
 const resources=await client.listResources();assert.equal(resources.resources.length,2);
 const actual=await client.callTool({name:'bitwig_get_send_bank',arguments:{request:{path:'tracks.0',expectedChannelId:'UNVERIFIED_CHANNEL'}}});
 assert.equal(actual.isError,true);assert.equal(actual.structuredContent.error.code,'EXTENSION_NOT_CONNECTED');assert.equal(actual.structuredContent.verified,false);
 const invalid=await client.callTool({name:'bitwig_get_send_bank',arguments:{request:{path:'tracks.0',expectedChannelId:'UNVERIFIED_CHANNEL',value:1}}});
 assert.equal(invalid.isError,true);assert.equal(invalid.structuredContent.executed,false);
 assert.equal((await get('/health')).pendingCommands,0);
 report={timestamp:new Date().toISOString(),status:'SEND_BANK_REAL_HTTP_PREVIEW_PASS',buildId:proof.buildId,endpoint:endpoint.href,loopback:true,actualTools:72,actualResources:2,newToolSchemaVerified:true,disconnectedReadRejected:true,invalidMutationFieldsRejectedBeforeDispatch:true,bridgeMocked:false,serviceMocked:false,bitwigConnected:false,nativeReadOrWriteProof:false,bitwigWritesIssued:0,pendingAfter:0,previewClosed:false,currentReleasePromoted:false,installedCandidate:false,scope:'Actual candidate Node server, actual SDK Streamable HTTP session and real Bridge offline rejection on temporary OS-assigned loopback port. No bridge/service mocks in this preview. No Bitwig readback or native send verification.'};
}finally{await client.close();await runtime.close();}
await new Promise((resolve,reject)=>{const check=createServer();check.once('error',reject);check.listen(port,'127.0.0.1',()=>check.close(e=>e?reject(e):resolve()));});report.previewClosed=true;
const current=await fetch(new URL('/version',manifest.endpoint),{headers,signal:AbortSignal.timeout(5000)}).then(r=>{assert.equal(r.status,200);return r.json();});assert.equal(current.buildId,manifest.buildId);report.existingHttpStillOnBase=true;
await writeFile(join(root,'docs/SEND_BANK_REAL_HTTP_PREVIEW.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
