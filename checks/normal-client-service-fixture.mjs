// Historical native shapes are explicitly rebased into a mutable offline API mock.
// Real existing service handlers and the new boundary execute; never a DAW.
import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {createHash} from 'node:crypto';
import {readNativeReceiptLog} from '../scripts/native-receipt-sink.mjs';import {createFourNoteBoundary} from '../drafts/opencode-normal-client-runtime-20261021/runtime/native-boundary.mjs';import {nativeBuildId,projectName,track} from '../drafts/opencode-normal-client-runtime-20261021/runtime/policy.mjs';
const root=new URL('../',import.meta.url),load=async p=>{const r=await readNativeReceiptLog(new URL(p,root));return{...r,receipts:r.receipts.filter(x=>x.request)};};const current=await load('docs/POLYSYNTH_WITNESS_NATIVE_20261021.ndjson'),old=await load('docs/OPENCODE_NATIVE_BRIDGE_20261020.ndjson');const probes=JSON.parse(await readFile(new URL('drafts/strict-pressure-note-evidence-20261021/REVIEW_CANDIDATE.json',root),'utf8')).probeFrames;
const sourceScope={project:'MCP TEST Polysynth Witness 20261021',build:'8fe31198ff600d8c3cfc04b0a99f33436d31a09af1bc0b43cef97ed43de98ce1',instance:current.receipts[0].extensionInstanceId};
const instance='10000000-0000-4000-8000-000000000001',sha=s=>createHash('sha256').update(s).digest('hex');
export const scope={project:projectName,buildId:nativeBuildId,extensionInstanceId:instance,projectRootId:'5124bd6a-eca0-4bf5-b7bf-54285d084759',rootRevision:2,nameRevision:7,connectionGeneration:1,scopeGeneration:0};
const replacements=[[sourceScope.project,projectName],[sourceScope.build,nativeBuildId],[sourceScope.instance,instance],['MCP TEST OpenCode E2E 20261020',projectName],['cc53b711f479ddc441e797059aab7adfa6c03869f18a71a1aafa6735be3f5824',nativeBuildId],['36108658-9ab3-4e08-a4f7-81ca2a22266e',instance],['MCP TEST Native Foundation 20261020',track.name]];
function rebase(v){if(typeof v==='string'){for(const[a,b]of replacements)v=v.replaceAll(a,b);return v;}if(v===null||typeof v!=='object')return v;if(Array.isArray(v))return v.map(rebase);const o=Object.fromEntries(Object.entries(v).map(([k,x])=>[rebase(k),rebase(x)]));for(const[a,b]of [['frameContext','context'],['scrollFrameContext','scrollContext']])if(typeof o[a]==='string')o[b]=sha(o[a]);return o;}
export function fixtureBankResult(){return rebase(current.receipts.find(r=>r.request.op==='trackBankWindow'&&r.request.profile==='track'&&r.request.includeItems===true).result);}
const oldNotes=old.receipts.find(r=>r.request.op==='notes'&&r.result?.data?.readScope==='complete_cursor_window'&&r.result.data.notes.length===4).result;
function launcherResult(command,created){
 const candidates=old.receipts.filter(r=>r.request.op===command.op&&r.request.kind==='clips'&&r.request.trackPath===(command.trackPath==='cursorTrack'?'cursorTrack':'tracks.4')&&r.result?.success===true&&(command.op!=='launcherItems'||r.request.offset===0&&r.request.limit===command.limit));
 const template=candidates.find(r=>command.op!=='launcherItems'||!!r.result.actual.items[0]?.hasContent===created);assert.ok(template,'MISSING_HISTORICAL_LAUNCHER_SHAPE_'+command.op+'_'+command.trackPath+'_'+command.limit+'_'+created);
 const remap=v=>{if(typeof v==='string')return v.replaceAll('tracks.4','tracks.5').replaceAll('4537151c-966c-44a0-8695-b2124f99dae1',track.id);if(v===null||typeof v!=='object')return v;if(Array.isArray(v))return v.map(remap);return Object.fromEntries(Object.entries(v).map(([k,x])=>[remap(k),remap(x)]));};
 const result=remap(rebase(template.result));
 function frame(s){
  const rowPrefix=command.trackPath+'.clips.';s.bank=command.trackPath+'.clipLauncherSlotBank';s.observed['project.getRootTrackGroup.channelId'].revision=scope.rootRevision;s.observed['application.projectName'].revision=scope.nameRevision;if(s.observed['tracks.itemCount'])s.observed['tracks.itemCount'].value=8;
  const bound=Object.fromEntries(Object.entries(s.observed).filter(([p])=>!p.startsWith('transport.')&&!(p.startsWith(rowPrefix)&&/^\d+\./.test(p.slice(rowPrefix.length)))));
  const binding=JSON.stringify([nativeBuildId,instance,s.bank,s.size,s.capacity,bound,s.itemsIncluded]);s.frameContext=JSON.stringify([binding,s.observed,s.items,s.valueFreshnessEvidence]);s.context=sha(s.frameContext);return s;
 }
 result.before=frame(result.before);result.actual=frame(result.actual);result.samples=result.samples.map(frame);result.data={...result.data,items:structuredClone(result.actual.items),totalItems:result.actual.totalItems};return result;
}
export async function fourNoteServiceFixture({fault=null,recordNative}={}){
 const{createService,createMcp}=await import('../drafts/opencode-normal-client-runtime-20261021/candidate-node.mjs');const{DomainError}=await import('../release-candidates/note-preflight-evidence-20261010/src/core.mjs');const{bridgeGateRejection}=await import('../release-candidates/note-preflight-evidence-20261010/src/bridge-dispatch-scope.mjs');
 const receipts=[],commands=[],failures=[];let created=false,notes=[],serial=0,failOnce=false,bound='OFFLINE_BOUND_SELECTION_CONTEXT';
 const bridge={connected:true,compatible:true,connectionGeneration:1,scopeGeneration:0,state:{projectName,buildId:nativeBuildId,extensionInstanceId:instance},get lifecycleStatus(){return{connected:this.connected,pending:0,generation:this.connectionGeneration,scopeGeneration:this.scopeGeneration};},async call(c){
  commands.push(structuredClone(c));let r;
  if(c.op==='capabilities'||c.op==='actions')r=rebase(current.receipts.find(x=>x.request.op===c.op&&x.result?.success).result);
  else if(c.op==='trackBankWindow')r=rebase(current.receipts.find(x=>x.request.op===c.op&&x.request.includeItems===c.includeItems&&x.request.profile===c.profile).result);
  else if(c.op==='tracks'||c.op==='master')r=rebase(current.receipts.find(x=>x.request.op===c.op&&x.result?.success).result);
  else if(c.op==='read'){
   const dynamic={'launcherSelection.exists':true,'launcherSelection.track.channelId':track.id,'launcherSelection.slot.sceneIndex':0,'launcherSelection.getLoopLength':4,'application.hasActiveEngine':false,'cursorTrack.clips.0.exists':true,'cursorTrack.clips.0.sceneIndex':0,'cursorTrack.clips.0.hasContent':created,'cursorTrack.clips.0.name':''};
   for(const prefix of ['tracks.5.clipLauncherSlotBank','cursorTrack.clipLauncherSlotBank'])for(const [p,value]of Object.entries({scrollPosition:0,itemCount:8,exists:true}))dynamic[prefix+'.'+p]=value;
   const saved=current.receipts.find(x=>x.request.op==='read'&&x.request.path===c.path&&x.result?.success)||old.receipts.find(x=>x.request.op==='read'&&x.request.path===c.path&&x.result?.success);
   if(Object.hasOwn(dynamic,c.path))r={success:true,verified:true,executed:true,executionUnknown:false,value:dynamic[c.path],observedRevision:1,context:bound,nativeCallEvidence:{available:true,entered:1,returned:1,effectsTruncated:false,untrackedMutationPossible:false,effects:[]}};
   else{assert.ok(saved,'MISSING_READ_SHAPE_'+c.path);r=rebase(saved.result);}
   if(c.path==='cursorTrack.channelId')r.value=track.id;if(c.path==='project.getRootTrackGroup.channelId'){r.value=scope.projectRootId;r.observedRevision=scope.rootRevision;}if(c.path==='application.projectName'){r.value=projectName;r.observedRevision=scope.nameRevision;}if(c.path.endsWith('.clips.0.hasContent'))r.value=created;
  }else if(c.op==='inspect')r={success:true,verified:true,data:{context:c.path==='launcherSelection'?bound:'OFFLINE_SLOT_CONTEXT'}};
  else if(c.op==='deviceBankWindow'||c.op==='devices')r=rebase(current.receipts.find(x=>x.request.op===c.op&&x.result?.success&&x.result.actual?.count===1).result);
  else if(c.op==='launcherWindow'||c.op==='launcherItems')r=launcherResult(c,created);
  else if(c.op==='invoke'&&c.method==='createEmptyClip'){assert.equal(created,false);created=true;r=rebase(old.receipts.find(x=>x.request.op==='invoke'&&x.request.method==='createEmptyClip').result);if(fault==='createScopeLoss')bridge.scopeGeneration++;}
  else if(c.op==='bindNoteCursor'){assert.equal(created,true);r=rebase(old.receipts.find(x=>x.request.op===c.op&&x.result?.success).result);r.context=bound;r.trackId=track.id;if(fault==='bindUnknown')r.guardExecutionUnknown=true;}
  else if(c.op==='writeNotes'){
   assert.equal(notes.length,0);r=structuredClone(probes[0].result);notes=structuredClone(r.notes);r.context=bound;if(fault==='writeUntracked')r.nativeCallEvidence.untrackedMutationPossible=true;if(fault==='nonzeroPressure')notes[0].pressure=0.7;
  }else if(c.op==='editNotes'){
   const kind=Object.hasOwn(c.notes[0].changes,'velocity')?'velocity':'duration';r=structuredClone(probes.find(p=>p.kind===kind).result);r.previous=[structuredClone(notes[0])];r.requested=structuredClone(c.notes);r.effectiveChanges=structuredClone(c.notes);Object.assign(notes[0],c.notes[0].changes);r.actual=[structuredClone(notes[0])];r.context=bound;if(fault==='neighborChange'&&kind==='duration')notes[1].pan=0.2;
  }else if(c.op==='notes'){
   r=rebase(oldNotes);r.data.notes=structuredClone(notes);r.data.context=bound;if(fault==='notesGetterUnknown'&&notes.length&& !failOnce){failOnce=true;r.guardExecutionUnknown=true;}
  }else throw Error('UNPLANNED_MOCK_NATIVE_COMMAND_'+JSON.stringify(c));
  delete r.requestId;serial++;return r;
 }};
 const boundary=createFourNoteBoundary({bridge,record:async r=>{await recordNative?.(r);receipts.push(structuredClone(r));},makeError:(c,m)=>new DomainError(c,m),makeGateError:bridgeGateRejection});const service=createService(boundary.bridge);
 const{Client}=await import('@modelcontextprotocol/sdk/client/index.js'),{InMemoryTransport}=await import('@modelcontextprotocol/sdk/inMemory.js');const mcp=createMcp(service),client=new Client({name:'offline-actual-four-note-handler',version:'1'}),[a,b]=InMemoryTransport.createLinkedPair();await mcp.connect(a);await client.connect(b);
 async function call(request){const r=(await client.callTool(request)).structuredContent;if(r.success===false)failures.push({tool:request.name,error:r.error,state:r.state});return r;}
 const health=()=>({ok:true,bitwigConnected:true,buildMatches:true,pendingCommands:0,state:bridge.state,bridgeLifecycle:{connected:true,pending:0,generation:bridge.connectionGeneration,scopeGeneration:bridge.scopeGeneration},nativeSafety:service.nativeSafety.status});
 const nativeLog=()=>({hostPid:88888,harnessManifestSha256:'a'.repeat(64),expectedOwnProject:projectName,buildId:nativeBuildId,receipts:structuredClone(receipts)});
 const fetchImpl=async(url,init={})=>{if(new URL(url).pathname==='/health')return Response.json(health());if((init.method??'GET')==='GET')return new Response(null,{status:405});const rpc=JSON.parse(init.body);if(rpc.method==='notifications/initialized')return new Response(null,{status:202});let result;if(rpc.method==='initialize')result={protocolVersion:rpc.params.protocolVersion,capabilities:{tools:{}},serverInfo:{name:'OFFLINE_REAL_FOUR_NOTE_SERVICE',version:'1'}};else if(rpc.method==='tools/list')result={tools:JSON.parse(await readFile(new URL('drafts/bounded-observation-queue-review-20261020/native-harness/contracts.json',root),'utf8'))};else if(rpc.method==='tools/call'){try{const r=await call(rpc.params);result={structuredContent:r,content:[{type:'text',text:'EXPLICIT_OFFLINE_SERVICE_FIXTURE'}],isError:r.success===false};}catch{result={isError:true,content:[{type:'text',text:'OFFLINE_SERVICE_REFUSED'}]};}}else throw Error('UNPLANNED_MOCK_RPC');return Response.json({jsonrpc:'2.0',id:rpc.id,result},{headers:{'mcp-session-id':'OFFLINE_FOUR_NOTE'}});};
 return{boundary,service,bridge,call,fetchImpl,nativeLog,receipts,commands,scope,failures,created:()=>created,notes:()=>notes,held:()=>boundary.status().held,close:async()=>{await client.close();await mcp.close();}};
}
