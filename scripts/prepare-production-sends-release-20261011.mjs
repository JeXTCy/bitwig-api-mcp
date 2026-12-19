import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve,relative} from 'node:path';
import {createHash} from 'node:crypto';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,'')),sha=b=>createHash('sha256').update(b).digest('hex');
const base=await json('docs/PRODUCTION_BEFORE_EVENT_GAP_CURRENT_RELEASE_20261011.json'),cp=await json('docs/PRODUCTION_SENDS_CHECKPOINT_20261011.json'),source=await json(join(base.releaseDirectory,'docs/SOURCE_VERIFICATION.json'));
assert.equal(cp.nodeTests,626);assert.equal(cp.javaNames.length,47);assert.equal(cp.buildId,source.buildId);assert.equal(sha(await readFile(base.extensionDestination)),base.archiveSha256);
const examples=[...(await readFile(join(base.releaseDirectory,'docs/EXAMPLES.md'),'utf8')).matchAll(/```json\n([\s\S]*?)\n```/g)];assert.equal(examples.length,105);
const log=await readFile(cp.buildLog,'utf8');for(const text of ['production includes guarded send reads/writes','send name/viewport mismatch','unknown ranged getter','native send CAS rejection','explicit track-ID resolution reaches send bank over SDK HTTP stateful','explicit track-ID resolution reaches send bank over SDK HTTP stateless','all105 current documented calls'])assert.ok(log.includes('✔ '+text),text);
const requiredDocuments=[];for(const path of new Set([...base.requiredDocuments.map(e=>e.path),join(base.releaseDirectory,'docs/PRODUCTION_WORKFLOWS.md')])){const b=await readFile(path);requiredDocuments.push({path,sha256:sha(b),bytes:b.length});}
const manifest={...base,preparedAt:new Date().toISOString(),updatedAt:new Date().toISOString(),previousBuildId:base.buildId,buildId:cp.buildId,
 releasePurpose:'PRODUCTION_SENDS_WITH_FRESH_TRACK_RESOLUTION_RANGED_CONTEXT_CAS_AND_EVENT_GAP_RECOVERY',archiveSha256:cp.archiveSha256,archiveBytes:cp.archiveBytes,immutableCheckpoint:cp.checkpointArchive,
 serverEntrypointSha256:sha(await readFile(base.serverEntrypoint)),dependencyLockSha256:sha(await readFile(join(base.releaseDirectory,'package-lock.json'))),sourceFilesPlusLock:source.filesPlusDependencyLock,
 nodeTests:626,examples:105,requiredDocuments,candidateEvidence:'docs/PRODUCTION_SENDS_CHECKPOINT_20261011.json',automatedBuildLog:cp.buildLog,automatedBuildLogSha256:cp.buildLogSha256,
 installationEvidence:null,installationScope:'NOT_INSTALLED',nativeVerified:false,loadedInBitwig:false,fullGoalComplete:false,nativeAcceptanceInherited:false,
 expectedInstalledBeforeSha256:base.archiveSha256,fallbackArchive:base.immutableCheckpoint,fallbackArchiveSha256:base.archiveSha256,
 cliLifecycleVerificationEvidence:null,predecessorCliLifecycleVerificationEvidence:base.cliLifecycleVerificationEvidence,sourceGapCorrectionEvidence:'docs/EVENT_GAP_RECOVERY_REPRODUCTION_20261011.json',
 nativePredecessorSendEvidence:'docs/PRODUCTION_NATIVE_SEND_PLAYBACK_EVENTS_ARM_GUARDED_20261011.json',nativePredecessorSendEvidenceMeaning:'Existing individual SendValue path only; new declarative production/batch path is not natively verified.'};
manifest.capabilityMatrixInventorySha256=sha(await readFile(join(base.releaseDirectory,'docs/api-inventory.json')));for(const e of manifest.capabilityMatrixGeneratorHashes)e.sha256=sha(await readFile(join(base.releaseDirectory,e.path)));
await writeFile('docs/PRODUCTION_SENDS_RELEASE_20261011.json',JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
// Keep the previous uninstalled candidate independently reviewable after the
// common development tree advances. Its actual restored source was verified.
const path='docs/EVENT_GAP_RECOVERY_RELEASE_20261011.json',previous=await json(path),offline=await json('docs/EVENT_GAP_RECOVERY_OFFLINE_RUNTIME_20261011.json');
assert.equal(previous.buildId,offline.buildId);assert.equal(offline.offlineStartupVerified,true);assert.equal(sha(await readFile(join(offline.restoredDirectory,'dist/Bitwig-API-MCP.bwextension'))),previous.archiveSha256);
await writeFile('docs/PRODUCTION_SENDS_PREDECESSOR_MANIFEST_20261011.json',JSON.stringify(previous,null,2)+'\n',{flag:'wx'});
const pinned={...previous,releaseDirectory:offline.restoredDirectory,archive:join(offline.restoredDirectory,'dist/Bitwig-API-MCP.bwextension'),serverEntrypoint:join(offline.restoredDirectory,'src/server.mjs'),historicalPreparedRelease:true,supersededBy:cp.buildId,originalDevelopmentDirectory:previous.releaseDirectory,requiredDocuments:[]};
for(const e of previous.requiredDocuments){const p=join(offline.restoredDirectory,relative(previous.releaseDirectory,e.path));assert.equal(sha(await readFile(p)),e.sha256);pinned.requiredDocuments.push({...e,path:p});}
await writeFile(path,JSON.stringify(pinned,null,2)+'\n');
console.log(JSON.stringify({status:'PRODUCTION_SENDS_CANDIDATE_PREPARED_OLD_CANDIDATE_PINNED',buildId:cp.buildId,examples:105,nodeTests:626,installed:false,nativeVerified:false}));
