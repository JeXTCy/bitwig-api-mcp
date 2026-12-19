// Actual SDK protocol, explicit tool/scope/authority/native-proof mocks. No DAW.
import {readFile} from 'node:fs/promises';import {randomUUID} from 'node:crypto';
import {Server} from '@modelcontextprotocol/sdk/server/index.js';import {Client} from '@modelcontextprotocol/sdk/client/index.js';import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js';
import {ListToolsRequestSchema,CallToolRequestSchema} from '@modelcontextprotocol/sdk/types.js';
import {createOpenCodeContextAdapter} from '../src/opencode-context-adapter.mjs';
export const catalog=JSON.parse(await readFile(new URL('../drafts/bounded-observation-queue-review-20261020/native-harness/contracts.json',import.meta.url),'utf8'));
export const scope={project:'MCP TEST Adapter Offline',buildId:'a'.repeat(64),extensionInstanceId:'10000000-0000-4000-8000-000000000001',projectRootId:'offline-root',rootRevision:1,nameRevision:1,connectionGeneration:1,scopeGeneration:0};
export const nativeContext='["EXPLICIT_OFFLINE_NATIVE_CONTEXT",307,"literal\\\\bytes"]';
export const clip={name:'bitwig_create_note_clip',arguments:{track:{index:0},sceneIndex:0,lengthBeats:4,confirm:true,dryRun:false}};
export const writeNotes=context=>({name:'bitwig_set_notes',arguments:{cursor:'selection',context,confirm:true,dryRun:false,notes:[{channel:0,step:0,pitch:60,velocity:96,duration:0.25}]}});
export function fixture(options={}){
 const requests=[],events=[],proofs=[],authority=[],backends=[];let created=0;
 const backendFactory=()=>{created++;const m=new Server({name:'EXPLICIT_OFFLINE_BACKEND',version:'1'},{capabilities:{tools:{}}});backends.push(m);
  m.setRequestHandler(ListToolsRequestSchema,async()=>({tools:options.optionalDiscoveryFields?(options.catalog??catalog).map(t=>({...t,title:undefined,_meta:undefined})):(options.catalog??catalog)}));
  m.setRequestHandler(CallToolRequestSchema,async req=>{
   requests.push(structuredClone(req.params));if(options.beforeReturn)await options.beforeReturn(req.params);
   const data={success:true,verified:true,executed:true,requestId:options.fixedResultId??randomUUID(),...(req.params.name==='bitwig_create_note_clip'?{clipContext:nativeContext}:req.params.name==='bitwig_get_notes'?{data:{context:nativeContext,notes:[]}}:req.params.name==='bitwig_set_notes'||req.params.name==='bitwig_edit_notes'?{context:nativeContext,notes:req.params.arguments.notes}:{data:{unchanged:true}}),...options.domain};
   const result={content:[{type:'text',text:JSON.stringify(options.mirror??data)}],structuredContent:data,isError:options.isError??false};return result;
  });return m;
 };
 const adapter=createOpenCodeContextAdapter({catalog,scope,backendFactory,
  observeScope:options.observeScope??(async()=>({scopeVerified:true,executionUnknown:false,observedAt:Date.now(),scope:structuredClone(scope)})),
  admit:async(r,s)=>{authority.push(r);return options.admit?options.admit(r,s):true;},
  verifyResult:async(r,value,s)=>{proofs.push({r,value,s});return options.verifyResult?options.verifyResult(r,value,s):true;},
  record:async e=>{events.push(e);return options.record?options.record(e):true;},...options.adapter});
 const frontend=adapter.createMcp(),client=new Client({name:'ordinary-model-compatible-sdk-client',version:'1'});
 return{adapter,frontend,client,requests,events,proofs,authority,created:()=>created,async connect(){const[a,b]=InMemoryTransport.createLinkedPair();await frontend.connect(b);await client.connect(a);},async close(){await client.close();await adapter.close();for(const m of backends)await m.close();}};
}
