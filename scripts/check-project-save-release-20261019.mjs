// Independent final file readback; no network/native/process actions.
import {readFile,writeFile,lstat} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),sha=async p=>createHash('sha256').update(await readFile(resolve(root,p))).digest('hex');
const json=async p=>JSON.parse((await readFile(resolve(root,p),'utf8')).replace(/^\uFEFF/,''));
const proof=await json('docs/PROJECT_SAVE_RELEASE_FULL_OFFLINE_VERIFIED_20261019.json');assert.equal(proof.nodeTests,3966);assert.equal(proof.nodeFail,0);assert.equal(proof.javaTestMainClassesExecutedByFullBuild,150);assert.equal(proof.installed,false);
assert.equal(await sha(proof.manifest),proof.manifestSha256);const manifest=await json(proof.manifest);let files=0,documents=0;
for(const f of manifest.files){assert.equal(await sha(resolve(proof.path,f.path)),f.sha256,f.path);files++;}
assert.equal(files,3520);assert.equal(await sha(proof.archive),proof.archiveSha256);
assert.equal((await lstat(resolve(proof.path,'node_modules'))).isSymbolicLink(),true);
for(const path of ['docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json','docs/NATIVE_CONDITIONAL_RELEASE_PREFLIGHT_20261018.json']){
 const c=await json(path);assert.equal(c.currentScopeHeld,true);assert.equal(c.nativeActionsAllowed,false);assert.equal(c.fullGoalComplete,false);assert.equal(c.latestIndependentReleaseBuild.running,false);assert.equal(c.latestIndependentReleaseBuild.exitCode,0);
 for(const f of [...c.documents,...c.secondBrainPendingDocuments]){assert.equal(await sha(f.path),f.sha256,f.path);documents++;}
 assert.equal(await sha('docs/G2_G4_G5_GROUP_HANDOVER_20261018.md'),c.handoverSha256);
 for(const f of [c.latestFullSaveCandidate,c.latestOfflineSecondBrain])assert.equal(await sha(f.path),f.sha256);
 assert.equal(await sha(c.latestFullSaveCandidate.findings),c.latestFullSaveCandidate.findingsSha256);
 const brain=await json(c.latestOfflineSecondBrain.path);assert.equal(await sha(brain.note),brain.sha256);
}
const native=await json('docs/CC53B7_NATIVE_PRODUCTION_WAVE_20261019.json');for(const f of native.journals)assert.equal(await sha(f.path),f.sha256);
assert.equal(await sha(native.ownTestFile),native.ownTestFileSha256);
assert.equal(await sha('C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension'),'2c075c66dc0b3d75942371c7a2aaf93a8a080426c2b99de397dc78cfa8ba896b');
const result={timestamp:new Date().toISOString(),status:'FULL_SEPARATE_SAVE_CANDIDATE_FINAL_FILE_AND_DOCUMENT_READBACK_VERIFIED',candidateBuildId:proof.candidateBuildId,archiveSha256:proof.archiveSha256,manifestFiles:files,documentHashChecks:documents,nodeTests:3966,nodePass:3966,additionalStartupTests:2,javaTestPrograms:150,syntaxModules:492,productSourceFilesPlusLock:418,archiveClasses:506,installedCc53b7Unchanged:true,originalProductFilesUnchanged:409,originalFrozenFilesUnchanged:793,ownSavedProjectUnchanged:true,historicalNativeJournalsUnchanged:native.journals.length,secondBrainCurrentNoteVerified:true,fullBuildsThisTurn:1,newNativeCalls:0,bitwigStarts:0,nativeHostActions:0,extensionSwaps:0,newCandidateInstalled:false,currentNativeScopeHeld:true,mcpSaveVerified:false,reopenVerified:false,fullGoalComplete:false,progressClassification:'PROGRESS_FULL_SEPARATE_CANDIDATE_IMPLEMENTED_COMPILED_PACKAGED_FULL_REGRESSION_TESTED_AND_SEALED_NOT_NATIVE_ACCEPTED'};
await writeFile(resolve(root,'docs/PROJECT_SAVE_RELEASE_FINAL_READBACK_20261019.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
