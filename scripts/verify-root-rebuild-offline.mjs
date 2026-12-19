import {readFile,writeFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import net from 'node:net';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),release=JSON.parse(await readFile(join(root,'docs/CURRENT_RELEASE_REBUILD.json'),'utf8').then(s=>s.replace(/^\uFEFF/,'')));release.releaseDirectory=release.directory;
const load=p=>import(pathToFileURL(join(release.releaseDirectory,p)));
const {startServer,definitions}=await load('src/server.mjs'),{Bridge}=await load('src/bridge.mjs');
const {z}=await load('node_modules/zod/index.js');
const previous=JSON.parse(await readFile(join(root,'docs/CURRENT_RELEASE.json'),'utf8'));
const launcherDefaultsExamples=[['bitwig_transport',{action:'get'}],['bitwig_transport',{action:'metronome',value:true,dryRun:false}]];
const {definitions:priorDefinitions}=await import(pathToFileURL(join(previous.releaseDirectory,'src/server.mjs')));
const contract=d=>({name:d.name,description:d.description,readOnly:d.readOnly,destructive:d.destructive,strictInput:d.strictInput,inputSchema:z.toJSONSchema(d.strictInput?z.object(d.schema).strict():z.object(d.schema))});
assert.equal(priorDefinitions.length,93);for(const old of priorDefinitions)assert.deepEqual(contract(definitions.find(d=>d.name===old.name)),contract(old));
const {Client}=await load('node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js'),{StreamableHTTPClientTransport}=await load('node_modules/@modelcontextprotocol/sdk/dist/esm/client/streamableHttp.js'),{ownedSession}=await load('scripts/owned-session.mjs');
const file=join(root,'docs/ROOT_REBUILD_OFFLINE_20261012.json'),report={status:'STARTED',buildId:release.buildId,liveBitwigVerified:false,installed:false,computerUseResumed:false,receipts:[]};
await writeFile(file,JSON.stringify(report,null,2)+'\n');
const token=randomUUID(),headers={Authorization:'Bearer '+token}; // Test-only, never persisted.
const reservation=net.createServer();await new Promise((ok,no)=>{reservation.once('error',no);reservation.listen(0,'127.0.0.1',ok);});const port=reservation.address().port;await new Promise(ok=>reservation.close(ok));
assert.ok(![8875,8876].includes(port));const bridge=new Bridge(0);bridge.closed=true;let runtime,client,owned;
try{
 runtime=await startServer({port,bridge,token});client=new Client({name:'root-rebuild-offline',version:'1'});const transport=new StreamableHTTPClientTransport(new URL('http://127.0.0.1:'+port+'/mcp'),{requestInit:{headers}});owned=ownedSession(client,transport);await client.connect(transport);
 const tools=(await client.listTools()).tools;assert.equal(tools.length,93);assert.equal(new Set(tools.map(t=>t.name)).size,93);report.toolNames=tools.map(t=>t.name);report.tools=tools;report.selected93ContractsPreservedExactly=true;
 report.inputContracts=[];for(const [name,args] of launcherDefaultsExamples){const tool=tools.find(t=>t.name===name);assert.ok(tool);for(const key of Object.keys(args))assert.ok(Object.hasOwn(tool.inputSchema.properties,key));for(const key of tool.inputSchema.required??[])assert.ok(Object.hasOwn(args,key));assert.equal(tool.annotations.readOnlyHint,false);report.inputContracts.push({name,inputSchema:tool.inputSchema,annotations:tool.annotations});}
 const resources=(await client.listResources()).resources;assert.equal(resources.length,2);report.resourceUris=resources.map(r=>r.uri);for(const r of resources)assert.ok((await client.readResource({uri:r.uri})).contents.length);
 const health=await fetch('http://127.0.0.1:'+port+'/health',{headers}).then(r=>r.json());assert.equal(health.bitwigConnected,false);assert.equal(bridge.socket,null);report.nativeNetworkConnectionPrevented=true;
 const version=await fetch('http://127.0.0.1:'+port+'/version',{headers}).then(r=>r.json());assert.equal(version.buildId,release.buildId);report.httpBuildIdentityVerified=true;
 for(const [name,args] of launcherDefaultsExamples){const r=(await owned.client.callTool({name,arguments:{...args,...('dryRun' in args?{dryRun:false}:{})}})).structuredContent;report.receipts.push({name,result:r});assert.equal(r.success,false);assert.equal(r.verified,false);assert.equal(r.executed,false);assert.equal(r.executionUnknown,false);assert.ok(['EXTENSION_NOT_CONNECTED','EXTENSION_SCOPE_UNKNOWN'].includes(r.error.code),'Unknown offline gate code: '+r.error.code);}assert.equal(bridge.pending.size,0);assert.equal(bridge.socket,null);
 report.status='ROOT_REBUILT_SELECTED93_SDK_DISCOVERY_RESOURCES_AND_OFFLINE_GATE_PASS';
}catch(e){report.status='OFFLINE_VERIFICATION_STOPPED';report.error={code:e.code??null,message:String(e.message).replaceAll(token,'[redacted]')};process.exitCode=1;}
finally{if(owned)report.session=await owned.close();else if(client)await client.close();if(runtime)await runtime.close();report.ownTemporaryHttpServerClosed=runtime?runtime.server.listening===false:true;await writeFile(file,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,tools:report.toolNames?.length,resources:report.resourceUris?.length,installed:false,liveBitwigVerified:false,ownTemporaryHttpServerClosed:report.ownTemporaryHttpServerClosed,...(report.error?{error:report.error}:{})}));}
