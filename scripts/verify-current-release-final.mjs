import {readFile,writeFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const selected=await json(join(root,'docs/CURRENT_RELEASE.json'));
if(selected.localBuildEvidence==='docs/BROWSER_BUDGET_FINAL_CANDIDATE_VERIFICATION.json'){
 await import('./verify-browser-budget-deployment-final.mjs');process.exit(0);
}
if(selected.localBuildEvidence==='docs/SESSION_SNAPSHOT_CANDIDATE_VERIFICATION.json'){
 await import('./verify-session-snapshot-deployment-final.mjs');process.exit(0);
}
if(selected.localBuildEvidence==='docs/SEND_GETTER_CANDIDATE_VERIFICATION.json'){
 await import('./verify-send-getter-deployment-final.mjs');process.exit(0);
}
execFileSync(process.execPath,[join(root,'scripts/check-current-release.mjs')],{stdio:'pipe'});
const release=await json(join(root,'docs/CURRENT_RELEASE.json')),docs=await json(join(root,'docs/CURRENT_RELEASE_DOCUMENTATION_VERIFICATION.json')),vault=await json(join(root,'docs/CURRENT_RELEASE_VAULT_READBACK.json')),deployment=await json(join(root,'docs/CURRENT_RELEASE_DEPLOYMENT_FINAL.json')),http=await json(join(root,'docs/CURRENT_RELEASE_REAL_HTTP_VERIFICATION.json')),rebuild=await json(join(root,'docs/CURRENT_RELEASE_REBUILD.json')),parity=await json(join(root,'docs/CURRENT_RELEASE_ARCHIVE_CODE_PARITY.json')),audit=await json(join(root,'docs/FULL_GOAL_AUDIT.json')),guards=await json(join(root,'docs/CURRENT_RELEASE_ROOT_GUARDS.json'));
assert.equal(sha(await readFile(release.extensionDestination)),release.archiveSha256);
assert.equal(sha(await readFile(rebuild.archive)),rebuild.archiveSha256);
assert.equal(parity.status,'CURRENT_RELEASE_REBUILD_CLASS_BYTES_IDENTICAL');assert.ok(parity.compiledClassesCompared>0);assert.equal(parity.buildId,release.buildId);assert.equal(parity.originalArchiveSha256,release.archiveSha256);assert.equal(parity.rebuiltArchiveSha256,rebuild.archiveSha256);
assert.equal(deployment.installedHashVerified,true);assert.equal(deployment.httpBuildVerified,true);assert.equal(deployment.buildId,release.buildId);
assert.equal(http.toolCount,release.tools);assert.equal(http.buildId,release.buildId);assert.equal(http.resourceCount,2);assert.equal(http.statusResourceRead,true);
const backup=await json(join(root,'docs/CURRENT_RELEASE_ENTRYPOINT_BACKUP.json'));
for(const e of backup.entries)assert.equal(sha(await readFile(join(backup.directory,e.path))),e.sha256);
for(const e of docs.rootEntrypoints)assert.equal(sha(await readFile(join(root,e.path))),e.sha256);
for(const e of docs.artifacts)assert.equal(sha(await readFile(e.path)),e.sha256);
assert.equal(docs.vaultWritten,true);assert.equal(sha(await readFile(vault.target)),vault.sha256);assert.equal(vault.sha256,docs.artifacts[0].sha256);
const logs={};for(const name of ['current-release-root-tests','current-release-root-build']){const b=await readFile(join(root,'logs/'+name+'.log'));const text=b.toString();assert.ok(text.includes('tests '+release.nodeTests)&&text.includes('pass '+release.nodeTests)&&text.includes('fail 0'));logs[name]=sha(b);}
const buildProof=release.javaTestClassNames?{javaTestClasses:release.javaTestClassNames}:await json(join(root,'docs/RESET_CANDIDATE_BUILD_VERIFICATION.json')),buildLog=await readFile(join(root,'logs/current-release-root-build.log'),'utf8');
for(const name of buildProof.javaTestClasses)assert.ok(buildLog.includes(name+' PASS'),name+' not passed through actual root build');
const smoke=await readFile(join(root,'logs/current-release-real-smoke.log'),'utf8');const smokeFile=JSON.parse(smoke).reportPath;const smokeReport=await json(smokeFile);
assert.equal(smokeReport.status,'INCOMPLETE');assert.equal(smokeReport.stages[0].status,'PASS');assert.equal(smokeReport.writeRequests,0);assert.equal(smokeReport.restoreRequests,0);
assert.equal(guards.occupiedPortRefusedBeforeStart,true);assert.equal(guards.missingProjectRefusedBeforeWrite,true);
assert.equal(audit.totalSections,51);assert.equal(audit.totalExtractedItems,729);assert.equal(audit.status,'FULL_GOAL_COMPLETION_NOT_PROVEN');assert.equal(audit.activeSourceBuildId,release.buildId);assert.equal(audit.sections[0].completion,'PROVEN_WITHIN_SECTION_SCOPE');
const security=await json(join(root,'docs/CURRENT_RELEASE_SECURITY_VERIFICATION.json')),securityListener=await json(join(root,'docs/CURRENT_RELEASE_SECURITY_LISTENER_READBACK.json'));
assert.equal(security.status,'CURRENT_RELEASE_HTTP_SECURITY_SCOPE_VERIFIED');assert.equal(security.buildId,release.buildId);assert.equal(security.actualHttpChecks,14);assert.equal(security.optionalAuthFixtureChecks,6);
assert.equal(securityListener.securityReportSha256,sha(await readFile(join(root,'docs/CURRENT_RELEASE_SECURITY_VERIFICATION.json'))));assert.equal(securityListener.processIdentityVerified,true);assert.equal(securityListener.listenerAddress,'127.0.0.1');
for(const e of security.sourceEvidence)assert.equal(sha(await readFile(e.path)),e.sha256);
assert.equal(audit.sections.find(s=>s.number===46).completion,'PROVEN_WITHIN_DEFAULT_HTTP_SECURITY_SCOPE');assert.equal(audit.section46DefaultHttpSecurityVerifiedWithinScope,true);
const evidence=new Map(audit.sections.flatMap(s=>s.evidence).map(e=>[e.path,e]));
for(const e of evidence.values()){assert.equal(e.exists,true,e.path);assert.equal(sha(await readFile(join(root,e.path),'utf8')),e.contentHash,e.path);}
const scripts=(await readdir(join(root,'scripts'))).filter(name=>/current-release.*\.mjs$/.test(name)||name==='update-root-release-entrypoints.mjs');
for(const name of scripts)execFileSync(process.execPath,['--check',join(root,'scripts',name)],{stdio:'pipe'});
const report={timestamp:new Date().toISOString(),status:'CURRENT_RELEASE_FINAL_READBACK_PASS',buildId:release.buildId,installedHashVerified:true,httpBuildVerified:true,mcpTools:release.tools,mcpResources:2,nodeTestsThroughRoot:release.nodeTests,javaTestClassesThroughRoot:buildProof.javaTestClasses.length,compiledClassByteParity:parity.compiledClassesCompared,rootEntrypointsBackedUpAndVerified:true,vaultWrittenAndHashVerified:true,auditEvidenceFiles:evidence.size,transportSectionVerifiedWithinScope:true,fullGoalSections:51,fullGoalItems:729,bitwigConnectedAtDeploymentProof:deployment.bitwigConnected,liveBitwigWritesVerified:false,fullGoalComplete:false,smokeStatus:'INCOMPLETE',smokeReportPath:smokeFile,logs,scope:'Installed actual extension file/backup, actual running Node SDK HTTP, root command routing/build/tests and independent byte/hash/document readback. No loaded Bitwig candidate or DAW write/readback proof.'};
report.defaultHttpSecurityVerifiedWithinScope=true;report.actualHttpSecurityChecks=security.actualHttpChecks;report.optionalAuthProductionMiddlewareFixtureChecks=security.optionalAuthFixtureChecks;report.securityListenerReadbackTimestamp=securityListener.timestamp;
const currentNative=await json(join(root,'docs/CURRENT_RELEASE_LIVE_ACCEPTANCE.json'));
assert.equal(currentNative.buildId,release.buildId);assert.equal(currentNative.status,'CURRENT_RELEASE_LIVE_ACCEPTANCE_PARTIAL_WITH_VERIFIED_SMOKE');
assert.equal(currentNative.checks.lowCut30Hz,true);assert.equal(currentNative.checks.thresholdMinus12Db,true);assert.equal(currentNative.checks.ratioFourToOne,true);
const currentSmoke=await json(currentNative.smokeReportPath);assert.equal(currentSmoke.status,'WRITE_READBACK_RESTORE_PASS');assert.equal(currentSmoke.stages.length,11);assert.ok(currentSmoke.stages.every(s=>s.status==='PASS'));
report.historicalOfflineSmokeStatus=report.smokeStatus;report.historicalOfflineSmokeReportPath=report.smokeReportPath;
report.smokeStatus=currentSmoke.status;report.smokeReportPath=currentNative.smokeReportPath;report.loadedCandidateVerified=deployment.loadedCandidateVerified;
report.liveAcceptanceStatus=currentNative.status;report.liveBitwigWritesVerified=true;report.nativeVerificationScope='Named EQ/Compressor/volume, local notes and eleven-stage metronome smoke. Exact absolute note times and final position restore not verified.';
report.finalPositionRestored=currentNative.checks.finalPositionRestored;report.fullGoalComplete=false;
report.scope='Installed extension/backup, actual Node SDK HTTP, root build/test evidence and independent document/hash readback, plus current native partial acceptance. Historical offline smoke retained separately; full goal and position restoration remain unverified.';
await writeFile(join(root,'docs/CURRENT_RELEASE_FINAL_VERIFICATION.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
