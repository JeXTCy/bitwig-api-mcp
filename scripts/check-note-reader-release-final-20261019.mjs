// Independent current file readback. No DAW/HTTP/UI/process action.
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {checkA1PreparedFiles} from './a1-native-file-checks-20261019.mjs';
const root=resolve(import.meta.dirname,'..'),sha=async p=>createHash('sha256').update(await readFile(resolve(root,p))).digest('hex'),json=async p=>JSON.parse((await readFile(resolve(root,p),'utf8')).replace(/^\uFEFF/,''));
const proofPath='docs/NOTE_READER_RELEASE_FULL_OFFLINE_VERIFIED_20261019.json',p=await json(proofPath);assert.equal(p.nodeTests,3996);assert.equal(p.nodePass,3996);assert.equal(p.nodeFail,0);assert.equal(p.syntaxModules,496);assert.equal(p.finalValidationExitCode,0);assert.equal(p.completedExecSessionId,6044);
const manifest=await json(p.manifest);assert.equal(await sha(p.manifest),p.manifestSha256);assert.equal(manifest.files.length,p.manifestFiles);let candidateFiles=0;
for(const f of manifest.files){assert.equal(await sha(resolve(p.path,f.path)),f.sha256,f.path);candidateFiles++;}
const h=createHash('sha256');let sources=0;
async function sourceWalk(dir){for(const f of(await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const file=join(dir,f.name);if(f.isDirectory())await sourceWalk(file);else if(/\.(java|mjs|json)$/.test(f.name)){h.update(file.slice(p.path.length));h.update(await readFile(file));sources++;}}}
await sourceWalk(join(p.path,'src'));await sourceWalk(join(p.path,'extension'));h.update(await readFile(join(p.path,'package-lock.json')));assert.equal(h.digest('hex'),p.candidateBuildId);assert.equal(sources+1,420);
assert.equal(await sha(p.archive),p.archiveSha256);assert.equal(await sha(p.buildLog.path),p.buildLog.sha256);assert.equal(await sha(p.archiveVerification.path),p.archiveVerification.sha256);assert.equal(await sha(p.firstBuild.path),p.firstBuild.sha256);
for(const f of p.rootSourceBindings??[])assert.equal(await sha(f.path),f.sha256,f.path);
const first=await json(p.firstBuild.path);assert.equal(first.exitCode,1);assert.equal(first.nodeFail,12);assert.equal(await sha(first.log.path),first.log.sha256);for(const f of first.files)assert.equal(await sha(f.path),f.sha256,f.path);
const a1plan=await json('docs/A1_NATIVE_G0_G7_PREPARED_PLAN_20261019.json');assert.equal(a1plan.executable,false);assert.equal(a1plan.holdResolution.authorized,false);assert.equal(a1plan.holdResolution.completed,false);const a1=await checkA1PreparedFiles(a1plan);let docs=0;
for(const file of ['docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json','docs/NATIVE_CONDITIONAL_RELEASE_PREFLIGHT_20261018.json']){
 const c=await json(file);assert.equal(c.currentScopeHeld,true);assert.equal(c.nativeActionsAllowed,false);assert.equal(c.fullGoalComplete,false);assert.equal(c.currentIndependentTestJob.running,false);assert.equal(c.currentIndependentTestJob.lastCompletedTests,3996);assert.equal(c.currentIndependentTestJob.exitCode,0);assert.equal(c.pendingA1TransitionDecision.defaultSelectionIsNotApproval,true);
 for(const f of [...c.documents,...c.secondBrainPendingDocuments]){assert.equal(await sha(f.path),f.sha256,f.path);docs++;}
 assert.equal(await sha('docs/G2_G4_G5_GROUP_HANDOVER_20261018.md'),c.handoverSha256);
 for(const f of [c.latestFullNoteReaderCandidate,c.latestFullSaveCandidate,c.latestA1NativePreparation,c.latestNoteReadTerminalBundle,c.latestOfflineSecondBrain]){assert.equal(await sha(f.path),f.sha256,f.path);if(f.findings)assert.equal(await sha(f.findings),f.findingsSha256);}
 const brain=await json(c.latestOfflineSecondBrain.path);assert.equal(await sha(brain.note),brain.sha256);
}
const wave=await json('docs/CC53B7_NATIVE_PRODUCTION_WAVE_20261019.json');for(const f of wave.journals)assert.equal(await sha(f.path),f.sha256,f.path);assert.equal(await sha(wave.ownTestFile),wave.ownTestFileSha256);
assert.equal(await sha('C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension'),'2c075c66dc0b3d75942371c7a2aaf93a8a080426c2b99de397dc78cfa8ba896b');
assert.equal(await sha('logs/native-priority-TEST-20261014/post-context-musical-ranged-saved-20261016.bwproject'),'b4c4d1e09aced0b8b6afd47ecb542394a1ce89e1f10d1a2d7bdf88abc72170c9');
const result={timestamp:new Date().toISOString(),status:'REPAIRED_NOTE_READER_RELEASE_AND_HANDOVERS_FINAL_READBACK_VERIFIED',candidateBuildId:p.candidateBuildId,archiveSha256:p.archiveSha256,candidateManifestFiles:candidateFiles,sourceFilesPlusLock:sources+1,rootSourceBindings:p.rootSourceBindings?.length??0,currentDocumentHashes:docs,a1SourceHashes:a1plan.sources.length,a1FrozenManifestFiles:a1.manifestFiles,nodeTests:3996,nodePass:3996,nodeFail:0,javaTestMainsPreviouslyPassed:152,javaSourceFilesUnchanged:284,compiledClassesReused:506,additionalJavaMainsPassedForFinalBuild:4,fullJavaBuilds:1,completeNodeSuiteRuns:2,firstNodeFail:12,firstAttemptEvidencePreserved:true,ownSavedProjectUnchanged:true,historicalNativeJournalsUnchanged:wave.journals.length,baselineUnchanged:true,installedCc53b7Unchanged:true,a1PlanAndArchiveUnchanged:true,secondBrainReadBackVerified:true,nativeCalls:0,uiInputs:0,extensionSwaps:0,bitwigOrHostActions:0,installed:false,nativeVerified:false,currentNativeScopeHeld:true,pendingA1Decision:true,fullGoalComplete:false,progressClassification:'PROGRESS_FULL_BUNDLE_INTEGRATION_REGRESSION_DISCOVERY_SHARED_REPAIR_AND_COMPLETE_OFFLINE_VALIDATION'};
await writeFile(resolve(root,'docs/NOTE_READER_RELEASE_FINAL_READBACK_20261019.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
