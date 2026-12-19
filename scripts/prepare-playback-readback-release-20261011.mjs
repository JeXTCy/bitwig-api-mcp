import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join,relative} from 'node:path';
import {createHash} from 'node:crypto';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,'')),sha=b=>createHash('sha256').update(b).digest('hex');
const base=await json('docs/PRODUCTION_BEFORE_PLAYBACK_CURRENT_RELEASE_20261011.json'),current=await json('docs/CURRENT_RELEASE.json'),cp=await json('docs/PLAYBACK_READBACK_CHECKPOINT_20261011.json'),source=await json(join(base.releaseDirectory,'docs/SOURCE_VERIFICATION.json'));
assert.equal(current.buildId,base.buildId);assert.equal(cp.nodeTests,633);assert.equal(cp.javaNames.length,47);assert.equal(cp.buildId,source.buildId);assert.equal(sha(await readFile(base.extensionDestination)),base.archiveSha256);
const examples=[...(await readFile(join(base.releaseDirectory,'docs/EXAMPLES.md'),'utf8')).matchAll(/```json\n([\s\S]*?)\n```/g)];assert.equal(examples.length,105);
const requiredDocuments=[];for(const e of base.requiredDocuments){const b=await readFile(e.path);requiredDocuments.push({path:e.path,sha256:sha(b),bytes:b.length});}
const saved=await json('docs/PRODUCTION_SENDS_NATIVE_FINAL_SAVE_READBACK_20261011.json');assert.equal(sha(await readFile(saved.projectFile)),saved.afterSha256);
const manifest={...base,preparedAt:new Date().toISOString(),updatedAt:new Date().toISOString(),previousBuildId:current.buildId,baseManifestSha256:sha(await readFile('docs/CURRENT_RELEASE.json')),buildId:cp.buildId,
 releasePurpose:'TRANSPORT_PROJECT_SCOPE_PLAYBACK_WINDOW_INVENTORY_UNKNOWN_LATCH_AND_NEW_TRACK_DISARM',archiveSha256:cp.archiveSha256,archiveBytes:cp.archiveBytes,immutableCheckpoint:cp.checkpointArchive,
 serverEntrypointSha256:sha(await readFile(base.serverEntrypoint)),dependencyLockSha256:sha(await readFile(join(base.releaseDirectory,'package-lock.json'))),sourceFilesPlusLock:source.filesPlusDependencyLock,
 nodeTests:633,examples:105,requiredDocuments,candidateEvidence:'docs/PLAYBACK_READBACK_CHECKPOINT_20261011.json',automatedBuildLog:cp.buildLog,automatedBuildLogSha256:cp.buildLogSha256,
 installationEvidence:null,installationScope:'NOT_INSTALLED',nativeVerified:false,loadedInBitwig:false,fullGoalComplete:false,nativeAcceptanceInherited:false,
 ownedNativeProjectFile:saved.projectFile,ownedNativeProjectSha256:saved.afterSha256,
 expectedInstalledBeforeSha256:current.archiveSha256,fallbackArchive:current.immutableCheckpoint,fallbackArchiveSha256:current.archiveSha256,
 cliLifecycleVerificationEvidence:null,predecessorCliLifecycleVerificationEvidence:current.cliLifecycleVerificationEvidence,
 transportReproductionEvidence:'logs/playback-transport-regression-red-20261011.log',nativePagingDiagnosisEvidence:'docs/PRODUCTION_PLAYBACK_PAGING_DIAGNOSIS_20261011.json',nativePagingRootCauseProven:false};
for(const key of ['offlineRuntimeRestorationEvidence','restoredFromReleaseDirectory','runtimeSelectionReason','currentNativeObservation','nativeAcceptanceEvidence','nativeAcceptanceSummary'])delete manifest[key];
manifest.capabilityMatrixInventorySha256=sha(await readFile(join(base.releaseDirectory,'docs/api-inventory.json')));for(const e of manifest.capabilityMatrixGeneratorHashes)e.sha256=sha(await readFile(join(base.releaseDirectory,e.path)));
await writeFile('docs/PLAYBACK_READBACK_RELEASE_20261011.json',JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
// Preserve the previous prepared manifest against the f9ba snapshot while the
// common tree develops. Current installed selection already points there.
const oldPath='docs/PRODUCTION_SENDS_RELEASE_20261011.json',old=await json(oldPath),pinned={...old,releaseDirectory:current.releaseDirectory,archive:current.archive,serverEntrypoint:current.serverEntrypoint,historicalPreparedRelease:true,supersededBy:cp.buildId,originalDevelopmentDirectory:old.releaseDirectory,requiredDocuments:[]};
assert.equal(old.buildId,current.buildId);await writeFile('docs/PRODUCTION_SENDS_BEFORE_PLAYBACK_MANIFEST_20261011.json',JSON.stringify(old,null,2)+'\n',{flag:'wx'});
for(const e of old.requiredDocuments){const p=join(current.releaseDirectory,relative(old.releaseDirectory,e.path));assert.equal(sha(await readFile(p)),e.sha256);pinned.requiredDocuments.push({...e,path:p});}
await writeFile(oldPath,JSON.stringify(pinned,null,2)+'\n');
console.log(JSON.stringify({status:'PLAYBACK_READBACK_CANDIDATE_PREPARED',buildId:cp.buildId,nodeTests:633,installed:false,nativeVerified:false}));
