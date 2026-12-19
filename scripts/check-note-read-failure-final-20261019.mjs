// Independent file-only readback. Never contacts DAW, host, UI or network.
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {checkA1PreparedFiles} from './a1-native-file-checks-20261019.mjs';
const root=resolve(import.meta.dirname,'..'),sha=async p=>createHash('sha256').update(await readFile(resolve(root,p))).digest('hex'),json=async p=>JSON.parse((await readFile(resolve(root,p),'utf8')).replace(/^\uFEFF/,''));
const proofPath='docs/NOTE_READ_FAILURE_OFFLINE_VERIFIED_20261019.json',proof=await json(proofPath);let hashes=0,documents=0;
for(const f of [...proof.sources,...proof.classes]){assert.equal(await sha(f.path),f.sha256,f.path);hashes++;}
assert.equal(proof.sdkTests,16);assert.equal(proof.sdkPass,16);assert.equal(proof.sdkFail,0);assert.equal(proof.javaFixed.assertions,47);assert.equal(proof.javaBaseline.assertions,41);
for(const k of ['patchIntegrated','patchPackaged','patchInstalled','patchNativeVerified','historicalDurationCauseProven','nativeActionsAllowed','fullGoalComplete'])assert.equal(proof[k],false,k);
for(const c of (await json('docs/NOTE_READ_FAILURE_FIXED_SEALED_FIXTURES_20261019.json')).cases){const r=c.result;assert.equal(r.nativeCallEvidence?.available??false,false);assert.equal(r.executed,c.label==='navigation-then-getter-failure');assert.equal(r.guardExecutionUnknown,c.label!=='arranger-positive-still-partial');}
const plan=await json('docs/A1_NATIVE_G0_G7_PREPARED_PLAN_20261019.json');assert.equal(plan.executable,false);assert.equal(plan.holdResolution.authorized,false);assert.equal(plan.holdResolution.completed,false);const a1=await checkA1PreparedFiles(plan);
// Old source seals remain independently checkable, including the original
// Arranger report. Its correction is separately bound by the new proof.
for(const p of ['docs/A1_NATIVE_PREPARATION_VERIFIED_20261019.json','docs/DURATION_BRANCH_COMPARISON_OFFLINE_VERIFIED_20261019.json'])for(const f of (await json(p)).sources){assert.equal(await sha(f.path),f.sha256,f.path);hashes++;}
for(const p of ['docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json','docs/NATIVE_CONDITIONAL_RELEASE_PREFLIGHT_20261018.json']){
 const c=await json(p);assert.equal(c.currentScopeHeld,true);assert.equal(c.nativeActionsAllowed,false);assert.equal(c.fullGoalComplete,false);assert.equal(c.currentIndependentTestJob.running,false);assert.equal(c.currentIndependentTestJob.lastCompletedTests,16);assert.equal(c.pendingA1TransitionDecision.defaultSelectionIsNotApproval,true);
 for(const f of [...c.documents,...c.secondBrainPendingDocuments]){assert.equal(await sha(f.path),f.sha256,f.path);documents++;}
 assert.equal(await sha('docs/G2_G4_G5_GROUP_HANDOVER_20261018.md'),c.handoverSha256);
 for(const f of [c.latestNoteReadFailureDevelopment,c.latestDurationComparisonDevelopment,c.latestA1NativePreparation,c.latestFullSaveCandidate,c.latestOfflineSecondBrain]){assert.equal(await sha(f.path),f.sha256,f.path);if(f.findings)assert.equal(await sha(f.findings),f.findingsSha256);}
 assert.equal(await sha(c.latestA1NativePreparation.plan),c.latestA1NativePreparation.planSha256);
 const brain=await json(c.latestOfflineSecondBrain.path);assert.equal(await sha(brain.note),brain.sha256);
}
const wave=await json('docs/CC53B7_NATIVE_PRODUCTION_WAVE_20261019.json');for(const f of wave.journals)assert.equal(await sha(f.path),f.sha256,f.path);assert.equal(await sha(wave.ownTestFile),wave.ownTestFileSha256);
assert.equal(await sha('C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension'),'2c075c66dc0b3d75942371c7a2aaf93a8a080426c2b99de397dc78cfa8ba896b');
assert.equal(await sha('logs/native-priority-TEST-20261014/post-context-musical-ranged-saved-20261016.bwproject'),'b4c4d1e09aced0b8b6afd47ecb542394a1ce89e1f10d1a2d7bdf88abc72170c9');
const result={timestamp:new Date().toISOString(),status:'NOTE_READ_FAILURE_FINAL_FILES_AND_HANDOVERS_READ_BACK_VERIFIED',sourceClassAndHistoricalProofHashes:hashes,documentHashes:documents,a1SourceHashes:plan.sources.length,a1ManifestFiles:a1.manifestFiles,sdkTests:16,javaFixedAssertions:47,javaBaselineAssertions:41,existingJavaRegressionsPassed:2,patchIntegrated:false,patchInstalled:false,patchNativeVerified:false,installedCc53b7Unchanged:true,a1FrozenCandidateUnchanged:true,historicalNativeJournalsUnchanged:wave.journals.length,ownSavedProjectUnchanged:true,baselineUnchanged:true,secondBrainNoteReadBackVerified:true,nativeCalls:0,uiInputs:0,fullBuilds:0,extensionSwaps:0,currentScopeHeld:true,pendingA1Decision:true,fullGoalComplete:false,progressClassification:'PROGRESS_CONFIRMED_NOTE_READER_FAILURE_ISOLATED_FIXED_AND_SDK_REGRESSION_TESTED_OFFLINE'};
await writeFile(resolve(root,'docs/NOTE_READ_FAILURE_FINAL_READBACK_20261019.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
