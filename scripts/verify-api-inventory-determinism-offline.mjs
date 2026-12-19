import {readFile,writeFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import net from 'node:net';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),json=async p=>JSON.parse(await readFile(join(root,p),'utf8'));
const release=await json('docs/API_INVENTORY_DETERMINISM_RELEASE_PREPARED_20261012.json'),prior=await json('docs/LAUNCHER_DEFAULTS_RELEASE_PREPARED_20261012.json'),load=p=>import(pathToFileURL(join(release.releaseDirectory,p)));
const {startServer,definitions}=await load('src/server.mjs'),{Bridge}=await load('src/bridge.mjs'),{launcherDefaultsExamples}=await load('src/launcher-defaults-schema.mjs'),{inventoryCounts}=await load('scripts/api-inventory-contract.mjs'),{z}=await load('node_modules/zod/index.js');
const {definitions:priorDefinitions}=await import(pathToFileURL(join(prior.releaseDirectory,'src/server.mjs')));
const contract=d=>({name:d.name,description:d.description,readOnly:d.readOnly,destructive:d.destructive,strictInput:d.strictInput,inputSchema:z.toJSONSchema(d.strictInput?z.object(d.schema).strict():z.object(d.schema))});
assert.equal(priorDefinitions.length,149);assert.equal(definitions.length,149);assert.deepEqual(definitions.map(contract),priorDefinitions.map(contract));
const {Client}=await load('node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js'),{StreamableHTTPClientTransport}=await load('node_modules/@modelcontextprotocol/sdk/dist/esm/client/streamableHttp.js'),{ownedSession}=await load('scripts/owned-session.mjs');
const file=join(root,'docs/API_INVENTORY_DETERMINISM_OFFLINE_20261012.json'),report={status:'STARTED',buildId:release.buildId,liveBitwigVerified:false,installed:false,computerUseResumed:false,receipts:[]};await writeFile(file,JSON.stringify(report,null,2)+'\n');
const token=randomUUID(),headers={Authorization:'Bearer '+token}; // Test-only and never persisted.
const reservation=net.createServer();await new Promise((ok,no)=>{reservation.once('error',no);reservation.listen(0,'127.0.0.1',ok);});const port=reservation.address().port;await new Promise(ok=>reservation.close(ok));assert.ok(![8875,8876].includes(port));
const bridge=new Bridge(0);bridge.closed=true;let runtime,client,owned;
try{
 runtime=await startServer({port,bridge,token});client=new Client({name:'api-inventory-determinism-offline',version:'1'});const transport=new StreamableHTTPClientTransport(new URL('http://127.0.0.1:'+port+'/mcp'),{requestInit:{headers}});owned=ownedSession(client,transport);await client.connect(transport);
 const tools=(await client.listTools()).tools;assert.equal(tools.length,149);assert.equal(new Set(tools.map(t=>t.name)).size,149);
 const priorOffline=await json('docs/LAUNCHER_DEFAULTS_OFFLINE_20261012.json');assert.deepEqual(tools,priorOffline.tools);report.tools=tools;report.toolNames=tools.map(t=>t.name);report.predecessor149SdkContractsPreservedExactly=true;
 const resources=(await client.listResources()).resources;assert.equal(resources.length,2);report.resourceUris=resources.map(r=>r.uri);for(const r of resources){const result=await client.readResource({uri:r.uri});assert.ok(result.contents.length);if(r.uri==='bitwig://capabilities'){const inventory=JSON.parse(result.contents[0].text);assert.deepEqual(inventory,JSON.parse(await readFile(join(release.releaseDirectory,'docs/api-inventory.json'),'utf8')));report.inventoryResourceCounts=inventoryCounts(inventory);report.actualSdkInventoryResourceCanonical=true;}}
 assert.equal(report.actualSdkInventoryResourceCanonical,true);
 const health=await fetch('http://127.0.0.1:'+port+'/health',{headers}).then(r=>r.json());assert.equal(health.bitwigConnected,false);assert.equal(bridge.socket,null);report.nativeNetworkConnectionPrevented=true;
 const version=await fetch('http://127.0.0.1:'+port+'/version',{headers}).then(r=>r.json());assert.equal(version.buildId,release.buildId);report.httpBuildIdentityVerified=true;
 for(const [name,args] of launcherDefaultsExamples){const r=(await owned.client.callTool({name,arguments:{...args,...('dryRun' in args?{dryRun:false}:{})}})).structuredContent;report.receipts.push({name,result:r});assert.equal(r.success,false);assert.equal(r.verified,false);assert.equal(r.executed,false);assert.equal(r.executionUnknown,false);assert.equal(r.error.code,'EXTENSION_NOT_CONNECTED');}
 assert.equal(bridge.pending.size,0);assert.equal(bridge.socket,null);report.status='API_INVENTORY_DETERMINISM_FROZEN_SDK_149_CONTRACTS_CANONICAL_RESOURCE_AND_OFFLINE_GATE_PASS';
}catch(e){report.status='OFFLINE_VERIFICATION_STOPPED';report.error={code:e.code??null,message:String(e.message).replaceAll(token,'[redacted]')};process.exitCode=1;}
finally{if(owned)report.session=await owned.close();else if(client)await client.close();if(runtime)await runtime.close();report.ownTemporaryHttpServerClosed=runtime?runtime.server.listening===false:true;await writeFile(file,JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,tools:report.tools?.length,resources:report.resourceUris?.length,installed:false,liveBitwigVerified:false,ownTemporaryHttpServerClosed:report.ownTemporaryHttpServerClosed,...(report.error?{error:report.error}:{})}));}
