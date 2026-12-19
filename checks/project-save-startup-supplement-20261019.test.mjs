// Actual candidate startServer/bootstrap/HTTP, explicitly disconnected stand-in.
// Only ephemeral own loopback listeners; never Bitwig or held ports8875/8876.
import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import {EventEmitter} from 'node:events';
import {readFile} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {startServer} from '../builds/project-save-integration-workspace-20261019/src/server.mjs';
import {Client} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import {StreamableHTTPClientTransport} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/streamableHttp.js';
const info=JSON.parse(await readFile(new URL('../builds/project-save-integration-workspace-20261019/build-info.json',import.meta.url),'utf8'));
const archiveSha256=createHash('sha256').update(await readFile(new URL('../builds/project-save-integration-workspace-20261019/dist/Bitwig-API-MCP.bwextension',import.meta.url))).digest('hex');
async function port(){const server=net.createServer();await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const p=server.address().port;await new Promise(resolve=>server.close(resolve));assert.notEqual(p,8875);assert.notEqual(p,8876);return p;}
for(const enabled of [false,true])test('actual candidate startServer '+(enabled?'optional TEST Save':'default191')+' is disconnected and has no public issuer',async()=>{
  let calls=0;const bridge=new EventEmitter();Object.assign(bridge,{connected:false,compatible:false,state:null,connectionGeneration:0,scopeGeneration:0,async call(){calls++;throw Error('NO_NATIVE_PROVIDER_PERMITTED');}});
  const p=await port(),runtime=await startServer({port:p,bridge,...(enabled?{assignedProjectSave:{candidate:{buildId:info.buildId,archiveSha256},record:async()=>{}}}:{})});
  const base='http://127.0.0.1:'+p,client=new Client({name:'offline-bootstrap-check',version:'1'}),transport=new StreamableHTTPClientTransport(new URL(base+'/mcp'));
  try{
    const health=await(await fetch(base+'/health')).json();assert.equal(health.bitwigConnected,false);
    const version=await(await fetch(base+'/version')).json();assert.equal(version.buildId,info.buildId);
    assert.equal((await fetch(base+'/save/admit')).status,404);
    await client.connect(transport);const listed=await client.listTools();assert.equal(listed.tools.length,enabled?192:191);
    assert.equal(listed.tools.some(t=>t.name==='bitwig_observe_assigned_project_save'),enabled);assert.equal(listed.tools.some(t=>/grant|admission|issue/.test(t.name)),false);
    if(enabled){assert.equal(typeof runtime.service.assignedProjectSave.issue,'function');const r=await client.callTool({name:'bitwig_observe_assigned_project_save',arguments:{admissionId:randomUUID(),expectedScope:{project:'MCP TEST Bootstrap Offline',projectRootId:'root-bootstrap',buildId:info.buildId,extensionInstanceId:randomUUID()},expectedAction:{id:'Save',name:'Sichern',menu:'Sichern'},confirm:true,acknowledgeNoAutomaticRetry:true}});assert.equal(r.isError,true);assert.equal(r.structuredContent.executed,false);}
    const diagnostics=await(await fetch(base+'/debug/state')).text();assert.equal(diagnostics.includes('admissionId'),false);assert.equal(calls,0);
  }finally{await client.close();await runtime.close();assert.equal(calls,0);}
});
