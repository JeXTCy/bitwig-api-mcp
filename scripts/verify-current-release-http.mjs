import {readFile,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..');
const manifest=JSON.parse(await readFile(join(root,'docs/CURRENT_RELEASE.json'),'utf8'));
const require=createRequire(join(manifest.releaseDirectory,'package.json'));
const {Client}=await import(pathToFileURL(require.resolve('@modelcontextprotocol/sdk/client/index.js')));
const {StreamableHTTPClientTransport}=await import(pathToFileURL(require.resolve('@modelcontextprotocol/sdk/client/streamableHttp.js')));
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{};
const get=async path=>{const r=await fetch('http://127.0.0.1:8875'+path,{headers,signal:AbortSignal.timeout(5000)});assert.equal(r.status,200);return r.json();};
const version=await get('/version'),health=await get('/health');assert.equal(version.buildId,manifest.buildId);assert.equal(version.sdkVersion,manifest.sdkVersion);
const client=new Client({name:'current-release-runtime-readback',version:'1'}),transport=new StreamableHTTPClientTransport(new URL(manifest.endpoint),{requestInit:{headers}});
let toolCount,resourceCount,inventoryCount,disconnectedReads=0,sendBankReadOnlyToolVerified=false,sendBankOfflineRejected=false;
try{
 await client.connect(transport);assert.ok(transport.sessionId);
 const tools=await client.listTools(),resources=await client.listResources();toolCount=tools.tools.length;resourceCount=resources.resources.length;
 assert.equal(toolCount,manifest.tools);assert.equal(resourceCount,2);assert.equal(new Set(tools.tools.map(t=>t.name)).size,toolCount);
 for(const tool of tools.tools){assert.equal(tool.inputSchema.type,'object');assert.ok(tool.inputSchema.properties);}
 const resource=await client.readResource({uri:'bitwig://status'});assert.equal(resource.contents[0].uri,'bitwig://status');assert.equal(resource.contents[0].mimeType,'application/json');
 const status=JSON.parse(resource.contents[0].text);assert.equal(status.connected,health.bitwigConnected);
 for(const name of ['bitwig_parameter_reset','bitwig_cue_markers','bitwig_transaction','bitwig_api_invoke'])assert.ok(tools.tools.some(t=>t.name===name));
 if(manifest.tools>=72){
  const send=tools.tools.find(t=>t.name==='bitwig_get_send_bank');assert.ok(send);
  assert.equal(send.annotations.readOnlyHint,true);assert.equal(send.annotations.destructiveHint,false);sendBankReadOnlyToolVerified=true;
  if(!health.bitwigConnected){const reply=await client.callTool({name:send.name,arguments:{request:{path:'tracks.0',expectedChannelId:'offline-schema-test'}}});assert.equal(reply.isError,true);assert.equal(reply.structuredContent.error.code,'EXTENSION_NOT_CONNECTED');assert.equal(reply.structuredContent.verified,false);assert.equal(reply.structuredContent.executed,null);sendBankOfflineRejected=true;}
  const invalid=await client.callTool({name:send.name,arguments:{request:{path:'tracks.0',expectedChannelId:'offline-schema-test',value:0.5}}});assert.equal(invalid.isError,true);assert.equal(invalid.structuredContent.executed,false);
 }
 const inventory=await client.callTool({name:'bitwig_get_capabilities',arguments:{limit:1}});assert.equal(inventory.isError,false);assert.equal(inventory.structuredContent.verified,false);inventoryCount=inventory.structuredContent.methodCount;assert.ok(inventoryCount>0);
 if(!health.bitwigConnected){
  for(const call of [{name:'bitwig_api_read',arguments:{path:'application.projectName'}},{name:'bitwig_parameter_reset',arguments:{request:{action:'state',path:'tracks.0.volume'}}}]){
   const reply=await client.callTool(call);assert.equal(reply.isError,true);assert.equal(reply.structuredContent.verified,false);assert.equal(reply.structuredContent.error.code,'EXTENSION_NOT_CONNECTED');disconnectedReads++;
  }
 }
 const invalid=await client.callTool({name:'bitwig_parameter_reset',arguments:{request:{action:'reset',path:'tracks.0.volume',expectedName:'Volume',expectedCurrent:0.5,expectedRevision:1,context:'invalid-test-context',confirm:false}}});assert.equal(invalid.isError,true);assert.equal(invalid.structuredContent.executed,false);
}finally{await client.close();}
const end=await get('/health');assert.equal(end.pendingCommands,0);
const report={timestamp:new Date().toISOString(),status:'CURRENT_RELEASE_REAL_HTTP_MCP_VERIFIED',buildId:version.buildId,sdkVersion:version.sdkVersion,endpoint:manifest.endpoint,toolCount,toolSchemasRead:true,resourceCount,statusResourceRead:true,localApiMethodCount:inventoryCount,disconnectedReadsRejected:disconnectedReads,invalidWriteRejectedBeforeDispatch:true,bitwigConnected:end.bitwigConnected,buildMatches:end.buildMatches,pendingCommands:end.pendingCommands,writeCommandsIssuedToBitwig:0,liveBitwigWriteVerified:false,fullGoalComplete:false,scope:'Actual running Node release and real SDK Streamable HTTP session/tool discovery/resources/offline capability data/disconnected read rejection. No bridge mocks; no Bitwig connection or write readback.'};
report.sendBankReadOnlyToolVerified=sendBankReadOnlyToolVerified;report.sendBankOfflineRejected=sendBankOfflineRejected;
report.scope='Actual running Node release and real SDK Streamable HTTP session/tool discovery/resources/API inventory and confirmation rejection. Connected state is read from actual health; device values and DAW mutation readback require their separate native reports.';
await writeFile(join(root,'docs/CURRENT_RELEASE_REAL_HTTP_VERIFICATION.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
