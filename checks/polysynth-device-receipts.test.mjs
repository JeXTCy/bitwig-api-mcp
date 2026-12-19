import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {createHash} from 'node:crypto';
import {readNativeReceiptLog} from '../scripts/native-receipt-sink.mjs';
import {matchPublicReadReceipts,normalizeDeviceInventory} from '../drafts/polysynth-insert-review-20261020/runtime/observations.mjs';
import {nativeBuildId,projectName,track} from '../drafts/polysynth-insert-review-20261020/runtime/policy.mjs';
const file=new URL('../docs/FOCUS_SAFE_NATIVE_BRIDGE_20261020.ndjson',import.meta.url),bytes=await readFile(file);
assert.equal(createHash('sha256').update(bytes).digest('hex'),'77d7b49d5e09f341e5cc879eceb91b0cdef08b6b43ef905a2dce72e4650784c3');
const historical=await readNativeReceiptLog(file);
function fixture(count){
 const row=historical.receipts.find(r=>r.request?.op==='devices'&&r.result?.success&&r.result.actual?.count===1),last=historical.receipts.indexOf(row);
 const meta=count?historical.receipts.slice(0,last).findLast(r=>r.request?.op==='deviceBankWindow'&&r.result?.success&&r.result.actual?.anchor===row.result.actual.anchor):historical.receipts.findLast(r=>r.request?.op==='deviceBankWindow'&&r.result?.success&&r.result.actual?.count===0);
 assert.ok(meta);if(count)assert.ok(row);
 const a=meta.result.actual;
 // Explicit synthetic rebase of stored frame shapes, never current DAW data.
 const replacements=[[a.buildId,nativeBuildId],[a.observed['application.projectName'].value,projectName],[a.extensionInstanceId,'10000000-0000-4000-8000-000000000001'],[a.trackId,track.id]];
 function rebase(v){
  if(typeof v==='string'){for(const[from,to]of replacements)v=v.replaceAll(from,to);return v;}
  if(!v||typeof v!=='object')return v;if(Array.isArray(v))return v.map(rebase);
  const out=Object.fromEntries(Object.entries(v).map(([k,x])=>[k,rebase(x)]));
  for(const[frame,hash]of [['frameContext','context'],['scrollFrameContext','scrollContext']])if(typeof out[frame]==='string')out[hash]=createHash('sha256').update(out[frame]).digest('hex');
  return out;
 }
 const receipts=[rebase(meta),...(count?[rebase(row)]:[])];
 for(const r of receipts){r.connectionGeneration=1;r.scopeGeneration=0;}
 const s=receipts[0].result.actual,scope={project:projectName,projectRootId:s.observed['project.getRootTrackGroup.channelId'].value,rootRevision:s.observed['project.getRootTrackGroup.channelId'].revision,nameRevision:s.observed['application.projectName'].revision,buildId:nativeBuildId,extensionInstanceId:s.extensionInstanceId,connectionGeneration:1,scopeGeneration:0};
 const devices=count?receipts[1].result.actual.items.map(({context,handle,slot,...d})=>d):[];
 const result={success:true,verified:true,count,trackId:track.id,devices,deviceAnchor:s.anchor,projectScope:{project:scope.project,projectRootId:scope.projectRootId,rootRevision:scope.rootRevision,nameRevision:scope.nameRevision,extension:{build:nativeBuildId,instance:scope.extensionInstanceId}}};
 return{request:{name:'bitwig_list_devices',arguments:{track:{id:track.id}}},result,receipts,scope};
}
for(const count of[0,1])test('synthetically rebased real frame shapes accept '+count+' devices without claiming native state',()=>{const f=fixture(count),r=matchPublicReadReceipts(f);assert.equal(r.suppliedReceiptComparisonPassed,true);assert.equal(r.nativeProvenanceVerified,false);assert.equal(normalizeDeviceInventory(f.result,f.scope,{cursorTrackId:track.id}).count,count);});
for(const[name,change]of Object.entries({metadataFrame:f=>f.receipts[0].result.actual.context='0'.repeat(64),metadataCount:f=>f.receipts[0].result.actual.count++,missingRows:f=>f.receipts.pop(),wrongLabel:f=>f.result.devices[0].name='Other',missingGetterProof:f=>delete f.receipts[1].result.rowGetterFreshnessVerified,rowOwner:f=>f.receipts[1].result.actual.trackId='wrong',scope:f=>f.receipts[1].scopeGeneration++,hiddenWrite:f=>f.receipts[0].request.action='scrollAbsolute'}))test('complete device receipt comparison rejects '+name,()=>{const f=fixture(1);change(f);assert.throws(()=>matchPublicReadReceipts(f));});
