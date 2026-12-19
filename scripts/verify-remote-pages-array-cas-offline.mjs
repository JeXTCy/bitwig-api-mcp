import {readFile,writeFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import net from 'node:net';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),release=JSON.parse(await readFile(join(root,'docs/REMOTE_PAGES_ARRAY_CAS_RELEASE_PREPARED_20261011.json'),'utf8'));
const load=p=>import(pathToFileURL(join(release.releaseDirectory,p)));
const {startServer}=await load('src/server.mjs'),{Bridge}=await load('src/bridge.mjs');
const {Client}=await load('node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js');
const {StreamableHTTPClientTransport}=await load('node_modules/@modelcontextprotocol/sdk/dist/esm/client/streamableHttp.js');
const {ownedSession}=await load('scripts/owned-session.mjs');
const file=join(root,'docs/REMOTE_PAGES_ARRAY_CAS_OFFLINE_20261011.json'),report={status:'STARTED',buildId:release.buildId,liveBitwigVerified:false,installed:false,computerUseResumed:false,receipts:[]};
await writeFile(file,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
const token=randomUUID(),headers={Authorization:'Bearer '+token}; // Ephemeral test-only secret, never persisted.
const reservation=net.createServer();await new Promise((ok,no)=>{reservation.once('error',no);reservation.listen(0,'127.0.0.1',ok);});
const port=reservation.address().port;await new Promise(ok=>reservation.close(ok));
const bridge=new Bridge(0);bridge.closed=true; // No native connection or retry is allowed in this isolated test.
let runtime,client,owned;
try{
 runtime=await startServer({port,bridge,token});
 const endpoint=new URL('http://127.0.0.1:'+port+'/mcp');
 client=new Client({name:'remote-pages-candidate-offline',version:'1'});
 const transport=new StreamableHTTPClientTransport(endpoint,{requestInit:{headers}});owned=ownedSession(client,transport);
 await client.connect(transport);report.toolNames=(await client.listTools()).tools.map(t=>t.name);assert.equal(report.toolNames.length,93);assert.ok(report.toolNames.includes('bitwig_get_remote_control_pages'));assert.ok(report.toolNames.includes('bitwig_select_remote_control_page'));
 const resources=(await client.listResources()).resources;assert.equal(resources.length,2);report.resourceUris=resources.map(r=>r.uri);for(const r of resources)assert.ok((await client.readResource({uri:r.uri})).contents.length);
 const health=await fetch('http://127.0.0.1:'+port+'/health',{headers}).then(r=>r.json());assert.equal(health.bitwigConnected,false);assert.equal(bridge.socket,null);report.nativeNetworkConnectionPrevented=true;
 const version=await fetch('http://127.0.0.1:'+port+'/version',{headers}).then(r=>r.json());assert.equal(version.buildId,release.buildId);report.httpBuildIdentityVerified=true;
 const expectedScope={project:'Offline Test',projectRootId:'offline-root',buildId:release.buildId,extensionInstanceId:'00000000-0000-4000-8000-000000000001'};
 const binding={deviceHandle:'devices.0',context:'offline-owner',trackId:'offline-track',deviceName:'Polysynth',devicePosition:0};
 const snapshot={expectedScope,binding,pageNames:['Main','Filter'],pageCount:2,selectedPageIndex:0,indexContext:'offline-index',revisions:Object.fromEntries(['channelId','exists','name','position','pageNames','pageCount','selectedPageIndex'].map(k=>[k,1]))};
 for(const [name,args] of [['bitwig_get_remote_control_pages',{expectedScope,binding}],['bitwig_select_remote_control_page',{snapshot,index:1,confirm:true}]]){
  const r=(await owned.client.callTool({name,arguments:args})).structuredContent;report.receipts.push({name,result:r});assert.equal(r.success,false);assert.equal(r.verified,false);assert.equal(r.executed,false);assert.equal(r.executionUnknown,false);assert.equal(r.error.code,'STALE_TARGET');
 }
 report.disconnectedRemoteReadsAndWritesRejectedBeforeNativeDispatch=true;assert.equal(bridge.pending.size,0);assert.equal(bridge.socket,null);
 report.status='FROZEN_CANDIDATE_SDK_DISCOVERY_RESOURCES_AND_OFFLINE_GATES_PASS';
 console.log(JSON.stringify({status:report.status,tools:report.toolNames.length,resources:resources.length,installed:false,nativeNetworkConnectionPrevented:true,liveBitwigVerified:false}));
}catch(e){report.status='OFFLINE_VERIFICATION_STOPPED';report.error={code:e.code??null,message:String(e.message).replaceAll(token,'[redacted]')};process.exitCode=1;console.log(JSON.stringify({status:report.status,error:report.error}));}
finally{if(owned)report.session=await owned.close();else if(client)await client.close();if(runtime)await runtime.close();report.ownTemporaryHttpServerClosed=runtime?runtime.server.listening===false:true;await writeFile(file,JSON.stringify(report,null,2)+'\n');}
