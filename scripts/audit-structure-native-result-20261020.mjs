import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {readRuntimeBinding,verifyRuntimeFiles} from '../drafts/track-structure-settle-20261020/native-harness/runtime-files.mjs';
import {readWindowsSnapshot,assertHostOs} from '../drafts/track-structure-settle-20261020/native-harness/runtime-readiness.mjs';
import {readNativeReceiptLog} from './native-receipt-sink.mjs';

// Files and cached HTTP metadata only: this audit sends no Bitwig commands.
const runtimeSha='19b54097ad19ee7db9310411152e62e350e16170d59d8b20914ad4b7181bab4c';
const dir=resolve('drafts/track-structure-settle-20261020/native-harness');
const json=async p=>JSON.parse(await readFile(p,'utf8'));
const hash=b=>createHash('sha256').update(b).digest('hex');
const context=await readRuntimeBinding(runtimeSha);
await verifyRuntimeFiles(context);
const model=await json(resolve(dir,'OPENCODE_CREATE_RESULT.json'));
const independent=await json(resolve(dir,'INDEPENDENT_CREATE_READBACK.json'));
const host=await json(resolve(dir,'HOST_STARTED.json'));
assert.equal(model.status,'OPENCODE_ONE_CREATE_AND_INDEPENDENT_READBACK_VERIFIED');
assert.equal(independent.independentCreateReadbackVerified,true);
assert.equal(model.ownTrackId,independent.track.id);
const journalFile=resolve('docs/TRACK_STRUCTURE_SETTLE_NATIVE_BRIDGE_20261020.ndjson');
const native=await readNativeReceiptLog(journalFile);
assert.equal(native.hostPid,host.pid);
assert.equal(native.receipts.length,25+model.nativeRequests);
const creates=native.receipts.filter(r=>r.request?.op==='invoke'&&r.request.method==='createInstrumentTrack');
const mutations=native.receipts.filter(r=>['invoke','set'].includes(r.request?.op));
const renames=mutations.filter(r=>r.request.op==='set'&&r.request.value==='OPENCODE MCP TEST');
assert.equal(creates.length,1);assert.equal(renames.length,1);assert.equal(mutations.length,2);
assert.ok(native.receipts.every(r=>r.ownScopeBefore===true&&r.ownScopeAfter===true&&r.resultReceived===true&&!r.result?.executionUnknown&&!r.result?.guardExecutionUnknown));
// The raw void API invocation proves execution only; its independent target
// proof belongs to the semantic Create response and the four fresh reads.
assert.ok(native.receipts.every(r=>r===creates[0]||r.result?.success===true));
assert.equal(creates[0].result.state,'COMMAND_EXECUTED');
assert.equal(creates[0].result.executed,true);
assert.equal(creates[0].result.nativeCallEvidence.entered,1);
assert.equal(creates[0].result.nativeCallEvidence.returned,1);
assert.equal(creates[0].result.nativeCallEvidence.untrackedMutationPossible,false);
const health=await(await fetch('http://127.0.0.1:8875/health',{signal:AbortSignal.timeout(5000),redirect:'error'})).json();
assert.equal(health.bitwigConnected,true);assert.equal(health.pendingCommands,0);
assert.equal(health.nativeSafety.quarantined,false);assert.equal(health.nativeSafety.blockedScopeCount,0);
assert.equal(health.state.projectName,host.target.expectedProjectName);
const os=await readWindowsSnapshot();assertHostOs({snapshot:os,host,target:host.target});
const preservation=await json(resolve(dir,'HELD_TEST_PRESERVED.json'));
assert.equal(hash(await readFile(preservation.file)),preservation.sha256);
assert.equal(hash(await readFile(host.target.file)),host.target.sha256);
assert.equal(hash(await readFile('logs/opencode-transition-20261020/New 1 preserved 20261020/New 1 preserved 20261020.bwproject')),'faea48e7407ad5734f77a96c6397217cf5f66cfedcf5b7eb058bd001b2cd9f67');
const artifacts=[];
for(const name of ['HOST_STARTED.json','G0_ACCEPTANCE.json','HELD_TEST_PRESERVED.json','OPEN_WITNESS.json','CREATE_ADMISSION_RECEIPT.json','OPENCODE_CREATE_RESULT.json','INDEPENDENT_CREATE_READBACK.json']){
 const file=resolve(dir,name),b=await readFile(file);artifacts.push({file,sha256:hash(b),bytes:b.length});
}
const result={timestamp:new Date().toISOString(),status:'ONE_CREATE_GROUP_VERIFIED_AND_ENDED',runtimeBindingSha256:runtimeSha,sourceBindingsChecked:context.binding.files.length,protectedFilesChecked:context.review.protectedFiles.length,
 nativeReceipts:native.receipts.length,g0Reads:25,modelStageNativeRequests:model.modelStageNativeRequests,auditNativeRequests:model.auditNativeRequests,createInstrumentTrackCalls:creates.length,nameSetCalls:renames.length,otherNativeWrites:0,
 modelDuplicateCreateBlockedBeforeUpstream:model.stages[0].admission.rejected.some(r=>r.reason==='ONE_SHOT_ALREADY_CONSUMED'),independentCreateReadbackVerified:true,track:independent.track,
 uiObservation:{source:'AGENT_COMPUTER_USE_WINDOW_OBSERVATION',windowTitle:'Bitwig Studio - MCP TEST Structure Settle 20261020',visibleTrackName:'OPENCODE MCP TEST',audioEngineInactive:true},
 countExplanation:{publicRegularTrackCount:{before:6,after:7},bankIncludingMaster:{before:7,after:8}},host:{pid:host.pid,bitwigPid:host.bitwigPid,stillRunning:true,pendingCommands:health.pendingCommands,quarantined:false},
 preservedHeldTest:{file:preservation.file,sha256:preservation.sha256},personalPreservationHashUnchanged:true,installedExtensionUnchanged:true,b7ffFallbackUnchanged:true,
 journal:{file:journalFile,sha256:hash(await readFile(journalFile))},artifacts,nativeCallsByThisAudit:0,installations:0,bitwigRestarts:0,cleanupPerformed:false,automaticRetry:false,
 rawCreateExecutionOnly:true,finalAuditInitialAssertionCorrected:'Raw void API success=false/COMMAND_EXECUTED is execution evidence; independent target proof checked separately',
 nextNativeGroupAuthorized:false,fullMusicWorkflowVerified:false,mcpSaveVerified:false,persistenceVerified:false,audiblyEvaluated:false};
await writeFile(resolve(dir,'NATIVE_RESULT_FINAL_READBACK.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify(result,null,2));
