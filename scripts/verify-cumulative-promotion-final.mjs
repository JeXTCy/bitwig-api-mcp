import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {resolve,join} from 'node:path';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const plan=await json(join(root,'docs/CUMULATIVE_PROMOTION_PLAN.json')),v=await json(join(root,'docs/CUMULATIVE_PROMOTION_VERIFICATION.json')),docs=await json(join(root,'docs/CUMULATIVE_PROMOTION_DOCUMENTATION.json')),audit=await json(join(root,'docs/FULL_GOAL_AUDIT.json')),prep=await json(join(root,'docs/CAPABILITY_MATRIX_PREPARATION.json')),build=await json(join(root,'docs/CAPABILITY_MATRIX_VERIFICATION.json'));
for(const p of [plan.currentManifest,plan.stagedManifest,plan.startRecord,...plan.preserved,...docs.artifacts,docs.rootHandoverBackup])assert.equal(sha(await readFile(p.path)),p.sha256,p.path);
for(const p of plan.controls)assert.equal(sha(await readFile(join(root,p.path))),p.sha256,p.path);
assert.equal(plan.status,'CUMULATIVE_SWITCH_PREPARED_REVIEWABLE_NOT_EXECUTED');assert.equal(plan.pid,55220);assert.equal(plan.approvalRequired,true);
assert.equal(v.status,'CUMULATIVE_PROMOTION_PREFLIGHT_VERIFIED_NO_DEPLOYMENT');assert.equal(v.powerShellFilesParsed,11);assert.equal(v.pureGuardChecks,55);assert.equal(v.transitionChecks,66);assert.equal(v.failurePositions,12);assert.equal(v.protectedFilesUnchanged,true);assert.equal(v.exactOwnProcessVerified,true);assert.equal(v.productionProcessesStopped,0);assert.equal(v.productionProcessesStarted,0);assert.equal(v.nativeCandidateVerified,false);
for(const [p,h] of Object.entries(v.protectedHashes))assert.equal(sha(await readFile(p)),h,p);
const releaseChecks=[];for(const p of [...prep.protectedEvidence,{path:'docs/CAPABILITY_MATRIX_STAGED_RELEASE.json',sha256:plan.stagedManifest.sha256}]){
 assert.equal(sha(await readFile(join(root,p.path))),p.sha256);
 const result=JSON.parse(execFileSync(process.execPath,['scripts/check-current-release.mjs',p.path],{cwd:root,encoding:'utf8'}));assert.equal(result.status,'PINNED_RELEASE_SOURCE_ARCHIVE_DOCS_PASS');releaseChecks.push({manifest:p.path,status:result.status});
}
assert.equal(build.nodeTests,392);assert.equal(build.javaTestClasses.length,28);assert.equal(build.nativeVerified,false);assert.equal(sha(await readFile(build.archive)),plan.archiveSha256);assert.equal(sha(await readFile(build.buildLog)),build.buildLogSha256);
assert.equal(docs.artifacts.length,3);for(const p of docs.artifacts){const t=await readFile(p.path,'utf8');for(const heading of ['Project','Date','Goal','Starting State','Work Performed','Changed Files','Tools Used','Commands','Tests Performed','Verified Working','Not Verified','Problems','Failed Attempts','Technical Discoveries','Limitations','TODO','Recommended Next Steps'])assert.ok(t.includes('# '+heading));}
assert.equal(audit.totalSections,51);assert.equal(audit.totalExtractedItems,729);assert.equal(audit.status,'FULL_GOAL_COMPLETION_NOT_PROVEN');assert.equal(audit.capabilityMatrixCandidate.nativeVerified,false);
const evidence=new Map(audit.sections.flatMap(s=>s.evidence).map(e=>[e.path,e]));assert.equal(evidence.size,511);for(const e of evidence.values()){assert.equal(e.exists,true,e.path);assert.equal(sha(await readFile(join(root,e.path),'utf8')),e.contentHash,e.path);}
const entrypointBackups=await json(join(root,'docs/CUMULATIVE_PROMOTION_ENTRYPOINT_BACKUPS.json')),changed=[];
for(const p of entrypointBackups){assert.equal(sha(await readFile(p.path)),p.sha256);const now=sha(await readFile(p.original));if(now!==p.sha256)changed.push({path:p.original,beforeSha256:p.sha256,afterSha256:now,backup:p.path});}assert.equal(changed.length,3);
const report={timestamp:new Date().toISOString(),status:'CUMULATIVE_PROMOTION_REVIEWABLE_FINAL_PASS_NO_DEPLOYMENT',candidateDirectory:plan.candidateDirectory,buildId:plan.buildId,archiveSha256:plan.archiveSha256,releaseChecks,pureGuardChecks:55,transitionChecks:66,powerShellFilesParsed:11,protectedFilesUnchanged:true,ownPid:55220,bitwigClosedAtPreflight:v.bitwigClosedVerified,readyForSwitchAtPreflight:v.readyForSwitch,historicalMatrixFinalRerun:'EXPECTED_ROOT_INSTALLER_HASH_MISMATCH_AFTER_INTENTIONAL_ENTRYPOINT_CHANGE',intentionalRootChanges:changed,previousCandidateEvidenceRemainsDated:true,sections:51,items:729,evidenceFiles:evidence.size,missingEvidenceFiles:0,documentationCopies:3,extensionCopied:false,manifestSelected:false,productionProcessesStopped:0,productionProcessesStarted:0,approvalRequired:true,nativeVerified:false,fullGoalComplete:false};
await writeFile(join(root,'docs/CUMULATIVE_PROMOTION_FINAL_VERIFICATION.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,releaseChecks:releaseChecks.length,evidenceFiles:evidence.size,missingEvidenceFiles:0,guardAndFlowChecks:121,runtimeChanged:false}));
