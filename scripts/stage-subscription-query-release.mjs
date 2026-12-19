import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join,relative} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),read=p=>readFile(join(root,p)),sha=b=>createHash('sha256').update(b).digest('hex');
const oldBytes=await read('docs/CURRENT_RELEASE.json'),old=JSON.parse(oldBytes),proof=JSON.parse((await read('docs/SUBSCRIPTION_QUERY_CANDIDATE_VERIFICATION.json')).toString().replace(/^\uFEFF/,''));
assert.equal(old.buildId,proof.productionBuildId);assert.equal(proof.status,'SUBSCRIPTION_QUERY_CANDIDATE_BUILD_ARCHIVE_AND_UNCHANGED_PRODUCTION_PASS');assert.equal(sha(await readFile(proof.archive)),proof.archiveSha256);
const directory=join(root,'release-candidates/subscription-query-20261009');
const build=JSON.parse(await readFile(join(directory,'build-info.json')));assert.equal(build.buildId,proof.candidateBuildId);
const manifest=structuredClone(old);
for(const name of ['cliLifecycleVerificationEvidence','nativeVerificationEvidence','promotionBackup','requiredDocumentBackup','documentMetadataUpdatedAt'])delete manifest[name];
Object.assign(manifest,{preparedAt:new Date().toISOString(),buildId:build.buildId,releaseDirectory:directory,archive:proof.archive,archiveSha256:proof.archiveSha256,archiveBytes:proof.archiveBytes,serverEntrypoint:join(directory,'src/server.mjs'),serverEntrypointSha256:sha(await readFile(join(directory,'src/server.mjs'))),dependencyLockSha256:sha(await readFile(join(directory,'package-lock.json'))),sourceFilesPlusLock:132,nodeTests:421,javaTestClasses:33,javaTestClassNames:proof.javaClasses,syntaxModules:124,previousBuildId:old.buildId,baseBuildId:old.buildId,baseReleaseDirectory:old.releaseDirectory,baseManifestSha256:sha(oldBytes),expectedInstalledBeforeSha256:old.archiveSha256,localBuildEvidence:'docs/SUBSCRIPTION_QUERY_CANDIDATE_VERIFICATION.json',installationEvidence:'docs/SUBSCRIPTION_QUERY_INSTALLATION.json',httpEvidence:'docs/SUBSCRIPTION_QUERY_HTTP_START.json',candidateInstalled:false,nativeVerified:false,loadedInBitwigAtPreparation:false,fullGoalComplete:false,candidateScope:'CUMULATIVE_NOTECELLS_READ_RECEIPTS_SUBSCRIPTION_QUERY_STAGED_NOT_ACTIVE',lineageMeaning:'Cumulative successor of61abd550; exact public Subscribable.isSubscribed query before value callback, numeric readiness unchanged, native not yet verified.'});
manifest.requiredDocuments=[];
for(const e of old.requiredDocuments){const path=join(directory,relative(old.releaseDirectory,e.path)),bytes=await readFile(path);manifest.requiredDocuments.push({path,sha256:sha(bytes),bytes:bytes.length});}
for(const e of manifest.capabilityMatrixGeneratorHashes)e.sha256=sha(await readFile(join(directory,e.path)));
manifest.capabilityMatrixInventorySha256=sha(await readFile(join(directory,'docs/api-inventory.json')));
await writeFile(join(root,'docs/SUBSCRIPTION_QUERY_STAGED_RELEASE.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:'SUBSCRIPTION_QUERY_RELEASE_STAGED',buildId:build.buildId,productionManifestUnchanged:sha(await read('docs/CURRENT_RELEASE.json'))===sha(oldBytes),installed:false}));
