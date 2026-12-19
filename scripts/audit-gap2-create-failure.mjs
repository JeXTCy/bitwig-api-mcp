// File-only diagnosis after the new native scope was quarantined.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';import{resolve}from'node:path';import{createHash}from'node:crypto';
import{readNativeReceiptLog}from'./native-receipt-sink.mjs';
const root=resolve(import.meta.dirname,'..'),hash=b=>createHash('sha256').update(b).digest('hex');
const report=JSON.parse(await readFile(resolve(root,'docs/GAP_CANDIDATE_OPENCODE_PRODUCTION_RESULT_20261020.json'),'utf8'));
assert.equal(report.status,'OPENCODE_SEMANTIC_STEP_HELD');assert.equal(report.nativeRequests,30);assert.equal(report.stages.length,1);assert.equal(report.stages[0].admission.admitted.length,1);
const path=resolve(root,'docs/GAP_CANDIDATE_NATIVE2_BRIDGE_20261020.ndjson'),bytes=await readFile(path),log=await readNativeReceiptLog(path),last=log.receipts.slice(-30);
const entered=last.filter(r=>r.request.op==='invoke');assert.equal(entered.length,1);assert.equal(entered[0].request.path,'application');assert.equal(entered[0].request.method,'createInstrumentTrack');
assert.equal(entered[0].result.executed,true);assert.equal(entered[0].result.state,'COMMAND_EXECUTED');assert.notEqual(entered[0].result.executionUnknown,true);
const ev=entered[0].result.nativeCallEvidence;assert.equal(ev.entered,1);assert.equal(ev.returned,1);assert.equal(ev.effects[0].returned,true);
assert.equal(last.at(-1).result.state,'OBSERVATION_GAP');assert.equal(last.at(-1).result.executed,false);
const result={timestamp:new Date().toISOString(),status:'NEW_CANDIDATE_CREATE_ENTERED_ONCE_POSTREAD_OBSERVATION_GAP',scope:report.scope,hostPid:81104,held:true,noFurtherNativeRequests:true,noRetry:true,noUndo:true,noCleanup:true,actualCreateInvocationReturned:true,targetTrackVerified:false,productionNativeRequests:30,totalBridgeReceipts:log.receipts.length,journal:path,journalSha256BeforeHostStop:hash(bytes),instrumentInsertCalls:0,launcherClipWrites:0,noteWrites:0,expectedFinalHostStartUtc:'2026-10-20T17:39:01.9437670Z',next:'Keep scope quarantined; inspect pending checks and queue recovery offline. No permission to repeat this mutation.'};
await writeFile(resolve(root,'docs/GAP_CANDIDATE_CREATE_POSTWRITE_HOLD_20261020.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(result));
