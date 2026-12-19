import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {resolve,join,basename} from 'node:path';
import {execFileSync} from 'node:child_process';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const pin=async p=>({path:p,sha256:sha(await readFile(p))});
const currentPath=join(root,'docs/CURRENT_RELEASE.json'),stagePath=join(root,'docs/CAPABILITY_MATRIX_STAGED_RELEASE.json'),startPath=join(root,'docs/CURRENT_RELEASE_HTTP_START.json');
const current=await json(currentPath),stage=await json(stagePath),start=await json(startPath);
assert.equal(current.buildId,'4a126501d16a8ede88ce47acf97cedc48ebcc9c382f24acfdcf85d8249e57e7a');
assert.equal(stage.buildId,'bed8f2faf3eb83465ecfc5c27efe7b1dbf8cb62de36f31bd56f815d875b4126a');
assert.equal(stage.archiveSha256,'73bcc5fc04455ffb4dbd5b58e688674a20d2aa8cacb7079a8236040f136ed56c');
assert.equal(stage.previousBuildId,current.buildId);assert.equal(start.pid,55220);
assert.equal(start.processCreation,'2026-10-05T23:07:08.8947680Z');assert.equal(start.httpBuildId,current.buildId);
assert.equal(start.releaseDirectory,current.releaseDirectory);assert.equal(current.extensionDestination,stage.extensionDestination);
assert.equal(sha(await readFile(current.extensionDestination)),current.archiveSha256);
for(const p of [currentPath,stagePath])execFileSync(process.execPath,[join(root,'scripts/check-current-release.mjs'),p],{cwd:root,stdio:'pipe'});
const backupDir=join(root,'docs/cumulative-promotion-review-backups',randomUUID());await mkdir(backupDir,{recursive:true});
const preserved=[];
for(const p of [currentPath,startPath,join(root,'docs/CURRENT_RELEASE_INSTALLATION.json'),current.extensionDestination]){
 const b=await readFile(p),dest=join(backupDir,basename(p));await copyFile(p,dest);assert.equal(sha(await readFile(dest)),sha(b));preserved.push({...await pin(dest),original:p});
}
const controls=[];
for(const p of ['scripts/promote-cumulative-release.ps1','scripts/cumulative-transition-core.ps1','scripts/cumulative-promotion-guards.ps1','scripts/bitwig-process-guard.ps1','scripts/current-release-common.ps1','scripts/check-current-release.mjs','scripts/release-lineage.mjs','install-current-release.ps1','install.ps1','start-current-release.ps1'])controls.push({path:p,sha256:sha(await readFile(join(root,p)))});
const plan={schemaVersion:1,timestamp:new Date().toISOString(),status:'CUMULATIVE_SWITCH_PREPARED_REVIEWABLE_NOT_EXECUTED',pid:55220,processCreation:start.processCreation,candidateDirectory:stage.releaseDirectory,buildId:stage.buildId,archiveSha256:stage.archiveSha256,currentManifest:await pin(currentPath),stagedManifest:await pin(stagePath),startRecord:await pin(startPath),installedBackup:preserved.at(-1),preserved,controls,approvalRequired:true,approvalScope:'Save and close Bitwig yourself; install exactly this candidate, stop only own PID 55220 with verified creation time and restart corresponding own loopback HTTP server.',supersedesPendingBrowserBudget79Approval:true,extensionCopied:false,manifestSelected:false,productionProcessesStopped:0,productionProcessesStarted:0,nativeVerified:false,fullGoalComplete:false};
await writeFile(join(root,'docs/CUMULATIVE_PROMOTION_PLAN.json'),JSON.stringify(plan,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:plan.status,backups:preserved.length,controls:controls.length,buildId:plan.buildId,archiveSha256:plan.archiveSha256,sideEffects:'LOCAL_BACKUPS_AND_PLAN_ONLY'}));
