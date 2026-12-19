import test from 'node:test';import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';import {createHash} from 'node:crypto';
import {createPublicReadSession,rootRead} from '../drafts/polysynth-insert-review-20261020/runtime/public-read-session.mjs';
import {normalizeTrackWindow,assertCertainEvidence,matchPublicReadReceipts} from '../drafts/polysynth-insert-review-20261020/runtime/observations.mjs';
import {nativeBuildId,projectName} from '../drafts/polysynth-insert-review-20261020/runtime/policy.mjs';
import {readNativeReceiptLog} from '../scripts/native-receipt-sink.mjs';
import {withOfflineHostImportGuards} from '../scripts/check-controlled-host-entry-20261019.mjs';
const catalog=JSON.parse(await readFile(new URL('../drafts/bounded-observation-queue-review-20261020/native-harness/contracts.json',import.meta.url)));
function fixture(options={}){
 const scope={project:projectName,projectRootId:'synthetic-root',rootRevision:2,nameRevision:4,buildId:nativeBuildId,extensionInstanceId:'10000000-0000-4000-8000-000000000001',connectionGeneration:1,scopeGeneration:0};
 const native={hostPid:123,harnessManifestSha256:'a'.repeat(64),expectedOwnProject:projectName,buildId:nativeBuildId,receipts:[]},records=[],http=[];let toolCalls=0,healthCalls=0,logCalls=0;
 const requests=[structuredClone(rootRead),{name:'bitwig_api_read',arguments:{path:'project.isModified',mode:'normalized'}}];
 const health=()=>({ok:true,bitwigConnected:true,buildMatches:true,pendingCommands:0,state:{projectName,buildId:nativeBuildId,extensionInstanceId:scope.extensionInstanceId},bridgeLifecycle:{connected:true,pending:0,generation:1,scopeGeneration:0},nativeSafety:{quarantined:false,unidentifiedFailure:false,capacityExceeded:false,blockedScopeCount:0}});
 const fetchImpl=async(url,init={})=>{
  const u=new URL(url);http.push({path:u.pathname,method:init.method??'GET'});
  if(u.pathname==='/health'){healthCalls++;const h=health();if(options.changedHealth&&toolCalls)h.bridgeLifecycle.scopeGeneration++;return Response.json(h);}
  if((init.method??'GET')==='GET')return new Response(null,{status:405});
  const rpc=JSON.parse(init.body);if(rpc.method==='notifications/initialized')return new Response(null,{status:202});let result;
  if(rpc.method==='initialize')result={protocolVersion:rpc.params.protocolVersion,capabilities:{tools:{}},serverInfo:{name:'OFFLINE-POLYSYNTH-FIXTURE',version:'1'}};
  else if(rpc.method==='tools/list'){const tools=structuredClone(catalog);if(options.wrongCatalog)tools.find(t=>t.name==='bitwig_api_read').inputSchema={};result={tools};}
  else if(rpc.method==='tools/call'){
   assert.deepEqual(rpc.params,requests[toolCalls]);toolCalls++;
   const value=rpc.params.arguments.path==='project.isModified'?false:scope.projectRootId;
   const raw={success:true,verified:true,executed:false,executionUnknown:false,target:rpc.params.arguments.path,value,observedRevision:2,requestId:options.reusedResponse?'same-id':'response-'+toolCalls};
   if(options.unknown)raw.executionUnknown=true;
   native.receipts.push({request:{op:'read',path:rpc.params.arguments.path},result:structuredClone(raw),ownScopeBefore:true,ownScopeAfter:true,sampledRootBound:true,resultReceived:true,extensionInstanceId:scope.extensionInstanceId,connectionGeneration:1,scopeGeneration:0});
   result={content:[{type:'text',text:'OFFLINE FIXTURE'}],structuredContent:raw};
   if(options.rawMismatch)native.receipts.at(-1).result.value='different-native-value';
   if(options.hiddenWrite)native.receipts.at(-1).request={op:'set',path:'tracks.0.arm',value:false};
  }else throw Error('UNPLANNED_FIXTURE_RPC');
  return Response.json({jsonrpc:'2.0',id:rpc.id,result},{headers:{'mcp-session-id':'OFFLINE-FIXTURE'}});
 };
 return{scope,native,records,http,requests,get toolCalls(){return toolCalls;},options:{scope,hostPid:123,harnessManifestSha256:'a'.repeat(64),requests,expectedTools:catalog,fetchImpl,readNativeLog:async()=>{logCalls++;const n=structuredClone(native);if(options.wrongHost)n.hostPid++;if(options.prefixDrift&&logCalls>=4)n.receipts[0].result.value='mutated-prefix';return n;},record:async r=>records.push(structuredClone(r))}};
}
test('real MCP SDK consumes only planned simulated public reads and returns no native success claim',async()=>{
 const f=fixture();const guard=await withOfflineHostImportGuards(async()=>{const s=await createPublicReadSession(f.options);try{assert.equal((await s.next()).value,'synthetic-root');assert.equal((await s.next()).value,false);const done=s.completed();assert.equal(done.samples.length,2);assert.equal(done.nativeProvenanceVerified,false);assert.equal(s.status().toolRequests,2);}finally{await s.closeLocal();}});
 assert.deepEqual(guard.attempts,[]);assert.equal(f.toolCalls,2);assert.equal(f.records.filter(r=>r.type==='public_read_accepted').length,2);assert.equal(f.http.some(r=>r.method==='DELETE'),false);
});
for(const flag of ['wrongCatalog','unknown','changedHealth','rawMismatch','hiddenWrite','wrongHost'])test('real SDK adapter holds without another tool call on '+flag,async()=>{
 const f=fixture({[flag]:true});const guard=await withOfflineHostImportGuards(async()=>{const s=await createPublicReadSession(f.options);try{await assert.rejects(s.next());const calls=f.toolCalls;await assert.rejects(s.next());assert.equal(f.toolCalls,calls);assert.equal(s.status().held,true);}finally{await s.closeLocal();}});assert.deepEqual(guard.attempts,[]);assert.equal(f.records.some(r=>r.type==='public_read_accepted'),false);assert.ok(f.toolCalls<=1);
});
for(const flag of ['reusedResponse','prefixDrift'])test('second simulated read rejects '+flag+' before accepting its payload',async()=>{
 const f=fixture({[flag]:true});const s=await createPublicReadSession(f.options);try{await s.next();await assert.rejects(s.next());assert.equal(f.records.filter(r=>r.type==='public_read_accepted').length,1);assert.equal(s.status().held,true);}finally{await s.closeLocal();}
});
test('unplanned insert or sparse request list fails before every callback',async()=>{
 for(const requests of [[{name:'bitwig_insert_device',arguments:{}}],Array(1)]){const f=fixture();await assert.rejects(createPublicReadSession({...f.options,requests}));assert.equal(f.http.length,0);assert.equal(f.records.length,0);}
});
test('nested getter uncertainty and malformed flags are rejected, including sparse data',()=>{
 for(const value of [{runtime:{getterExecutionUnknown:true}},{bindingContextReadEvidence:{executionUnknown:null}},{executed:null},{nativeCallEvidence:{untrackedMutationPossible:true}},{data:Array(1)}])assert.throws(()=>assertCertainEvidence(value));
});
test('actual saved Create window is validated as historical replay, with all native frame hashes intact',async()=>{
 const file=new URL('../docs/TRACK_STRUCTURE_SETTLE_NATIVE_BRIDGE_20261020.ndjson',import.meta.url),bytes=await readFile(file);assert.equal(createHash('sha256').update(bytes).digest('hex'),'4d79c597f99527cb8f33be7adf9dc3f1548e0d3a530ab341de6295c6ad5cf449');
 const native=await readNativeReceiptLog(file),r=native.receipts.findLast(r=>r.request.op==='trackBankWindow'&&r.request.profile==='track'&&r.result.actual?.itemsIncluded),a=r.result.actual;
 const scope={project:a.project,projectRootId:a.projectRootId,rootRevision:a.observed['project.getRootTrackGroup.channelId'].revision,nameRevision:a.observed['application.projectName'].revision,buildId:a.buildId,extensionInstanceId:a.extensionInstanceId,connectionGeneration:r.connectionGeneration,scopeGeneration:r.scopeGeneration};
 const bank=normalizeTrackWindow(r.result,scope);assert.equal(bank.count,8);assert.equal(bank.tracks.find(t=>t.name==='OPENCODE MCP TEST').bankIndex,5);
 const proof=matchPublicReadReceipts({request:{name:'bitwig_get_track_bank_window',arguments:{scope:'tracks',includeItems:true,profile:'track',rowFreshness:'stableGetters'}},result:r.result,receipts:[r],scope});assert.equal(proof.nativeProvenanceVerified,false);
 for(const change of[w=>w.actual.items[0].arm=true,w=>delete w.actual.items[1],w=>w.samples[1].sampleTick++,w=>w.actual.frameContext='forged',w=>w.actual.observed['project.getRootTrackGroup.channelId'].revision++]){const w=structuredClone(r.result);change(w);assert.throws(()=>normalizeTrackWindow(w,scope));}
});
