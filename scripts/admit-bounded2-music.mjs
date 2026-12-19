import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {readNativeReceiptLog} from './native-receipt-sink.mjs';
import {readControlledG0Journal} from '../drafts/bounded-observation-queue-review-20261020/native-harness/controlled-g0-attempt-journal-20261019.mjs';
import {verifyControlledG0Journal} from '../drafts/bounded-observation-queue-review-20261020/native-harness/controlled-g0-journal-readback-20261019.mjs';
const root=resolve(import.meta.dirname,'..'),dir=resolve(root,'drafts/bounded-observation-queue-review-20261020/native-harness'),hash=b=>createHash('sha256').update(b).digest('hex');
const p=JSON.parse(await readFile(resolve(dir,'NATIVE2_PLAN.json'),'utf8')),aBytes=await readFile(resolve(dir,'G02_ACCEPTANCE.json')),a=JSON.parse(aBytes);
const replay=await verifyControlledG0Journal(resolve(root,p.run.directory),p),j=await readControlledG0Journal(resolve(root,p.run.directory));
assert.equal(replay.lastRecordSha256,a.g0LastRecordSha256);assert.equal(replay.samples,25);
const native=await readNativeReceiptLog(resolve(root,p.run.bridgeJournal));
assert.equal(native.planSha256,a.planSha256);assert.equal(native.receipts.length,25);
const samples=j.records.filter(r=>r.type==='sample_accepted');assert.equal(samples.length,25);
for(let i=0;i<25;i++){
 const n=native.receipts[i],outer=samples[i].response.structuredContent,s=n.request.op==='capabilities'?outer.runtime:outer;
 assert.equal(n.ownScopeBefore,true);assert.equal(n.ownScopeAfter,true);assert.equal(n.resultReceived,true);
 assert.equal(n.extensionInstanceId,a.expectedScope.extensionInstanceId);assert.equal(n.connectionGeneration,a.connectionGeneration);assert.equal(n.scopeGeneration,a.scopeGeneration);
 if(['capabilities','actions'].includes(n.request.op))assert.equal(Object.hasOwn(n.result,'executionUnknown'),false);
 else assert.equal(n.result.executionUnknown,false);
 assert.equal(n.result.verified,true);
 for(const[k,v]of Object.entries(n.result))assert.deepEqual(s[k],v,'NATIVE_G0_RESULT_MISMATCH_'+i+'_'+k);
}
await writeFile(resolve(dir,'G02_NATIVE_PROVENANCE_AUDIT.json'),JSON.stringify({timestamp:new Date().toISOString(),actualNativeReceiptCount:25,samplesMatched:25,byteChainVerified:true,planSha256:a.planSha256,acceptanceSha256:hash(aBytes),nativeProvenanceVerified:true,scope:a.expectedScope},null,2)+'\n',{flag:'wx'});
await writeFile(resolve(dir,'ADMIT2_MUSIC.json'),JSON.stringify({command:'enable-music',acceptanceSha256:hash(aBytes)})+'\n',{flag:'wx'});
console.log('25_ACTUAL_NATIVE_RECEIPTS_MATCH_G0_ADMISSION_SUBMITTED');
