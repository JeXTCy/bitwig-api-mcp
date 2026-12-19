// File-only independent readback, never contacts Bitwig or changes authority.
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {checkA1PreparedFiles} from './a1-native-file-checks-20261019.mjs';
const root=resolve(import.meta.dirname,'..'),sha=async p=>createHash('sha256').update(await readFile(resolve(root,p))).digest('hex'),json=async p=>JSON.parse((await readFile(resolve(root,p),'utf8')).replace(/^\uFEFF/,''));
const proof=await json('docs/DURATION_BRANCH_COMPARISON_OFFLINE_VERIFIED_20261019.json');let sources=0,documents=0;
for(const f of proof.sources){assert.equal(await sha(f.path),f.sha256,f.path);sources++;}
assert.equal(proof.nodeTests,35);assert.equal(proof.nodePass,35);assert.equal(proof.priorA1EntryTestsCompleted,73);assert.equal(proof.nativeComparisonVerified,false);assert.equal(proof.internalCollisionCauseProven,false);
const plan=await json('docs/A1_NATIVE_G0_G7_PREPARED_PLAN_20261019.json');assert.equal(plan.executable,false);assert.equal(plan.holdResolution.authorized,false);const checked=await checkA1PreparedFiles(plan);
for(const path of ['docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json','docs/NATIVE_CONDITIONAL_RELEASE_PREFLIGHT_20261018.json']){
 const c=await json(path);assert.equal(c.currentScopeHeld,true);assert.equal(c.nativeActionsAllowed,false);assert.equal(c.fullGoalComplete,false);assert.equal(c.pendingA1TransitionDecision.defaultSelectionIsNotApproval,true);assert.equal(c.currentIndependentTestJob.running,false);
 for(const f of [...c.documents,...c.secondBrainPendingDocuments]){assert.equal(await sha(f.path),f.sha256,f.path);documents++;}
 assert.equal(await sha('docs/G2_G4_G5_GROUP_HANDOVER_20261018.md'),c.handoverSha256);
 for(const f of [c.latestDurationComparisonDevelopment,c.latestA1NativePreparation,c.latestFullSaveCandidate,c.latestOfflineSecondBrain])assert.equal(await sha(f.path),f.sha256);
 assert.equal(await sha(c.latestDurationComparisonDevelopment.findings),c.latestDurationComparisonDevelopment.findingsSha256);assert.equal(await sha(c.latestA1NativePreparation.plan),c.latestA1NativePreparation.planSha256);
 const brain=await json(c.latestOfflineSecondBrain.path);assert.equal(await sha(brain.note),brain.sha256);
}
const native=await json('docs/CC53B7_NATIVE_PRODUCTION_WAVE_20261019.json');for(const f of native.journals)assert.equal(await sha(f.path),f.sha256);assert.equal(await sha(native.ownTestFile),native.ownTestFileSha256);
assert.equal(await sha('C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension'),'2c075c66dc0b3d75942371c7a2aaf93a8a080426c2b99de397dc78cfa8ba896b');
const result={timestamp:new Date().toISOString(),status:'DURATION_COMPARISON_AND_A1_HANDOVER_FINAL_READBACK_VERIFIED',sourceProofHashes:sources,documentHashes:documents,a1SourceHashes:plan.sources.length,candidateManifestFiles:checked.manifestFiles,comparisonTests:35,comparisonPass:35,previousA1CompletedTests:73,testJobRunning:false,newNativeCalls:0,uiInputs:0,fullBuilds:0,extensionSwaps:0,installedCc53b7Unchanged:true,ownSavedProjectUnchanged:true,historicalNativeJournalsUnchanged:native.journals.length,secondBrainNoteVerified:true,currentNativeScopeHeld:true,pendingA1Decision:true,manualNativeComparisonExecuted:false,internalCollisionCauseProven:false,fullGoalComplete:false,progressClassification:'PROGRESS_A1_RECEIPT_TEST_COMPLETION_AND_DURATION_COMPARISON_ANALYZER_IMPLEMENTED_TARGETED_TESTED'};
await writeFile(resolve(root,'docs/DURATION_COMPARISON_FINAL_READBACK_20261019.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
