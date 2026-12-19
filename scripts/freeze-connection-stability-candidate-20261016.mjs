import {readFile,writeFile,mkdir,copyFile,readdir} from 'node:fs/promises';
import {constants} from 'node:fs';
import {resolve,relative,join,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const json=async p=>JSON.parse(await readFile(p,'utf8')),sha=b=>createHash('sha256').update(b).digest('hex');
const proof=await json('docs/CONNECTION_STABILITY_ARTIFACTS_VERIFIED_FINAL_20261016.json'),test=await json('docs/CONNECTION_STABILITY_FINAL_VALIDATION_20261016.json');
assert.equal(test.nodeFail,0);assert.equal(test.nodePass,test.nodeTests);assert.equal(test.candidateBuildId,proof.candidateBuildId);
const root=resolve('release-candidates/note-preflight-evidence-20261010'),target=resolve('builds/connection-stability-candidate-20261016-'+proof.candidateBuildId.slice(0,12));
await mkdir(target);const files=[];
async function copy(source,destination){const bytes=await readFile(source);await mkdir(dirname(destination),{recursive:true});await copyFile(source,destination,constants.COPYFILE_EXCL);assert.equal(sha(await readFile(destination)),sha(bytes));files.push({path:relative(target,destination),sha256:sha(bytes),bytes:bytes.length});}
for(const source of proof.sourceFiles){assert.equal(sha(await readFile(source.path)),source.sha256);await copy(source.path,join(target,'source',relative(root,source.path)));}
for(const name of ['package-lock.json','package.json','build.ps1','build-info.json'])await copy(join(root,name),join(target,'source',name));
for(const folder of ['test','scripts'])for(const entry of await readdir(join(root,folder),{withFileTypes:true}))if(entry.isFile()&&/\.(mjs|json|ps1)$/.test(entry.name))await copy(join(root,folder,entry.name),join(target,'source',folder,entry.name));
await copy(join(root,'dist/Bitwig-API-MCP.bwextension'),join(target,'Bitwig-API-MCP.bwextension'));
for(const p of ['docs/CONNECTION_STABILITY_FINAL_VALIDATION_20261016.json','docs/CONNECTION_STABILITY_ARCHIVE_CONTENTS_FINAL_20261016.json','docs/CONNECTION_STABILITY_PHASE_A_20261016.json','docs/CONNECTION_STABILITY_CAUSAL_DIAGNOSIS_20261016.md','docs/CONNECTION_STABILITY_CLEAN_NODE_SUITE_20261016.log','docs/CONNECTION_STABILITY_FINAL_JAVA_BATCH_20261016.log'])await copy(p,join(target,'evidence',p.split('/').at(-1)));
for(const p of ['checks/controller-init-exit-sequence-20261016.test.mjs','checks/remaining-recorded-move-disconnect-20261016.test.mjs','checks/status-wire-recorded-disconnect-20261016.test.mjs'])await copy(p,join(target,'supplemental',p));
const manifest={timestamp:new Date().toISOString(),status:'HASH_VERIFIED_IMMUTABLE_SOURCE_ARCHIVE_TEST_EVIDENCE_SNAPSHOT',candidateBuildId:proof.candidateBuildId,archiveSha256:proof.archiveSha256,archiveBytes:proof.archiveBytes,sourceHashVerified:true,sourceFilesPlusLock:proof.sourceFilesPlusLock,files,sourceSnapshotsNeedGeneratedFixturesAndDependenciesBeforeStandaloneUse:true,installed:false,nativeVerified:false,fullGoalComplete:false};
await writeFile(join(target,'MANIFEST.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
await writeFile('docs/CONNECTION_STABILITY_FROZEN_CANDIDATE_20261016.json',JSON.stringify({timestamp:manifest.timestamp,path:target,manifestSha256:sha(await readFile(join(target,'MANIFEST.json'))),files:files.length,candidateBuildId:manifest.candidateBuildId,archiveSha256:manifest.archiveSha256,installed:false,nativeVerified:false},null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({path:target,files:files.length,candidateBuildId:proof.candidateBuildId,installed:false}));
