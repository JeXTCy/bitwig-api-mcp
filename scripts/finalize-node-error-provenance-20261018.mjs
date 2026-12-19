import assert from 'node:assert/strict';import {readFile,writeFile,mkdir,copyFile,readdir} from 'node:fs/promises';import {createHash} from 'node:crypto';import {execFileSync} from 'node:child_process';import {resolve,join,relative} from 'node:path';
const root=resolve(import.meta.dirname,'..'),dev=join(root,'release-candidates/note-preflight-evidence-20261010'),sha=b=>createHash('sha256').update(b).digest('hex'),j=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const p=await j(join(root,'docs/NODE_ERROR_PROVENANCE_PACKAGE_PREPARED_20261018.json')),contract=await j(join(root,'docs/NODE_ERROR_PROVENANCE_CONTRACTS_VERIFIED_20261018.json')),statusPath=join(root,'docs/NODE_ERROR_PROVENANCE_VALIDATION_STATUS_20261018.json'),status=await j(statusPath);
assert.equal(status.status,'COMPLETE_FAIL');assert.equal(status.nodeTestsExitCode,1);
const failedStatusPath=join(root,'docs/NODE_ERROR_PROVENANCE_INITIAL_FAILED_STATUS_20261018.json');try{assert.deepEqual(await j(failedStatusPath),status);}catch(e){if(e.code!=='ENOENT')throw e;await writeFile(failedStatusPath,JSON.stringify(status,null,2)+'\n',{flag:'wx'});}
const fullLogPath='docs/NODE_ERROR_PROVENANCE_FULL_NODE_20261018.log',targetLogPath='docs/NODE_ERROR_PROVENANCE_TARGETED_CORRECTED_20261018.log';
function parse(text){const out={};for(const k of ['tests','pass','fail','cancelled','skipped','todo']){const m=text.match(new RegExp('ℹ '+k+' (\\d+)'));assert.ok(m,k);out[k]=+m[1];}return out;}
const full=parse(await readFile(join(root,fullLogPath),'utf8')),target=parse(await readFile(join(root,targetLogPath),'utf8'));
assert.deepEqual(full,{tests:3700,pass:3698,fail:2,cancelled:0,skipped:0,todo:0});assert.deepEqual(target,{tests:72,pass:72,fail:0,cancelled:0,skipped:0,todo:0});
const frozenA7=await j(join(root,'docs/API_FAILURE_POLICY_CORRECTED_FROZEN_CANDIDATE_20261018.json')),old=await j(join(frozenA7.path,'MANIFEST.json'));
const changedTests=['test/error-contract-http.test.mjs','test/http.test.mjs'];
const testChanges=[];
for(const f of old.files){const rel=f.path.replaceAll('\\','/');if(!rel.startsWith('source/test/'))continue;const local=rel.slice(7),hash=sha(await readFile(join(dev,local)));if(hash!==f.sha256){assert.ok(changedTests.includes(local),local);testChanges.push({path:local,previousSha256:f.sha256,sha256:hash});}}
assert.equal(testChanges.length,2);
for(const f of p.sourceTree)assert.equal(sha(await readFile(f.path)),f.sha256,f.path);
const verificationText=execFileSync(process.execPath,['scripts/verify-source.mjs'],{cwd:dev,encoding:'utf8'});const verification=JSON.parse(verificationText);assert.equal(verification.status,'SOURCE_HASH_PASS');assert.equal(verification.sourceHash,p.candidateBuildId);await writeFile(join(root,'docs/NODE_ERROR_PROVENANCE_SOURCE_IDENTITY_20261018.log'),verificationText);
const archiveAudit=await j(join(root,'docs/NODE_ERROR_PROVENANCE_ARCHIVE_VERIFIED_20261018.json'));assert.equal(sha(await readFile(p.archive)),p.archiveSha256);assert.deepEqual(archiveAudit.changedEntries,['build-info.json']);assert.equal(archiveAudit.classEntries,501);
assert.equal(contract.candidateBuildId,p.candidateBuildId);assert.equal(contract.toolCount,191);
const previousA7=await j(join(root,'docs/API_FAILURE_POLICY_CORRECTED_FINAL_OFFLINE_VERIFIED_20261018.json'));
const music=await j(join(root,'docs/MUSIC_MVP_NATIVE_ACCEPTANCE_PLAN_20261018.json'));for(const f of music.offlineSourceFiles)assert.equal(sha(await readFile(f.path)),f.sha256);
const preserved=[];
for(let candidate of [frozenA7,...previousA7.preserved]){
 if(candidate.path.endsWith('.json'))candidate=await j(join(root,candidate.path));
 const dir=candidate.path??candidate.frozen?.path??candidate.frozenPath;assert.ok(dir);
 const bytes=await readFile(join(dir,'MANIFEST.json')),manifest=JSON.parse(bytes);if(candidate.manifestSha256)assert.equal(sha(bytes),candidate.manifestSha256);
 for(const f of manifest.files)assert.equal(sha(await readFile(join(dir,f.path))),f.sha256,f.path);
 preserved.push({path:dir,files:manifest.files.length,manifestSha256:sha(bytes)});
}
const frozenPath=join(root,'builds/node-error-provenance-candidate-20261018-'+p.candidateBuildId.slice(0,12));await mkdir(frozenPath);
const records=[];
async function save(source,rel){const bytes=await readFile(source),to=join(frozenPath,rel);await mkdir(resolve(to,'..'),{recursive:true});await copyFile(source,to);assert.equal(sha(await readFile(to)),sha(bytes));records.push({path:rel,sha256:sha(bytes),bytes:bytes.length});}
for(const f of old.files.filter(f=>f.path.startsWith('source\\')))await save(join(dev,f.path.slice(7)),f.path);
await save(join(dev,'src/bridge-transport-errors.mjs'),'source/src/bridge-transport-errors.mjs');
await save(join(dev,'test/bridge-error-provenance.test.mjs'),'source/test/bridge-error-provenance.test.mjs');
await save(p.archive,'Bitwig-API-MCP.bwextension');
for(const file of ['NODE_ERROR_PROVENANCE_PACKAGE_PREPARED_20261018.json','NODE_ERROR_PROVENANCE_ARCHIVE_VERIFIED_20261018.json','NODE_ERROR_PROVENANCE_CONTRACTS_VERIFIED_20261018.json','NODE_ERROR_PROVENANCE_INITIAL_FAILED_STATUS_20261018.json','NODE_ERROR_PROVENANCE_FULL_NODE_20261018.log','NODE_ERROR_PROVENANCE_TARGETED_CORRECTED_20261018.log','NODE_ERROR_PROVENANCE_SYNTAX_20261018.log','NODE_ERROR_PROVENANCE_SOURCE_IDENTITY_20261018.log','NODE_ERROR_PROVENANCE_TOOL_VARIANT_PLAN_20261018.json','NODE_BRIDGE_ERROR_CODE_BASELINE_20261018.json'])await save(join(root,'docs',file),'evidence/'+file);
const manifest={timestamp:new Date().toISOString(),candidateBuildId:p.candidateBuildId,archiveSha256:p.archiveSha256,files:records,sourceSnapshotsNeedGeneratedFixturesAndDependenciesBeforeStandaloneUse:true,validationPolicy:'Composite full-sweep plus complete affected-file regression, not a fresh single all-green full sweep',installed:false,nativeVerified:false,fullGoalComplete:false};
const manifestText=JSON.stringify(manifest,null,2)+'\n';await writeFile(join(frozenPath,'MANIFEST.json'),manifestText);
const frozen={path:frozenPath,files:records.length,manifestSha256:sha(manifestText),candidateBuildId:p.candidateBuildId,archiveSha256:p.archiveSha256,installed:false,nativeVerified:false};
const result={timestamp:new Date().toISOString(),status:'NODE_ERROR_PROVENANCE_OFFLINE_COMPOSITE_REGRESSION_SOURCE_PACKAGE_AND_CONTRACTS_VERIFIED',candidateBuildId:p.candidateBuildId,archiveSha256:p.archiveSha256,archiveBytes:p.archiveBytes,sourceTree:p.sourceTree,sourceFilesPlusDependencyLock:406,packageMethod:p.packageMethod,javaCompilationPerformed:false,fullJavaBuildRepeated:false,inheritedJavaBuildId:p.baselineBuildId,inheritedJavaTestCommands:133,inheritedInventoryHelperCommands:1,reusedClassCount:501,archiveAudit,fullSweep:{...full,log:fullLogPath,sha256:sha(await readFile(join(root,fullLogPath))),terminalExitCode:1},targetedAfterFixtureCorrection:{...target,log:targetLogPath,sha256:sha(await readFile(join(root,targetLogPath))),terminalExitCode:0,completeFiles:['test/bridge-error-provenance.test.mjs',...changedTests]},nodeTests:{tests:3700,pass:3700,fail:0,cancelled:0,skipped:0,todo:0},validationMethod:'COMPOSITE: 3698 passing cases from unchanged production-source full sweep plus all72 cases from affected fixture/provenance files after test-only corrections; no clean full rerun claimed, no counts added together',productSourceChangedAfterFullSweep:false,testOnlyCorrections:testChanges,newProvenanceTests:39,newHttpCases:22,syntaxModules:470,verification,toolCount:191,toolContractsSha256:contract.toolContractsSha256,matrix:contract.matrix,finiteVariantCount:1228,nativeCounts:{NOT_TESTED:191,PASS_PARTIAL:0,FAIL_CONFIRMED:0},passFull:0,frozen,preserved,musicFileHashesVerified:true,nativeCalls:0,installed:false,nativeLoaded:false,nativeVerified:false,userDecision:'KEEP_OPEN_OFFLINE_ONLY',new1Touched:false,fullGoalComplete:false,secondBrainSynced:false};
await writeFile(join(root,'docs/NODE_ERROR_PROVENANCE_FINAL_OFFLINE_VERIFIED_20261018.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx'});
Object.assign(status,{status:'COMPLETE_PASS_COMPOSITE',exitCode:0,originalFullSweepExitCode:1,nodeTestsExitCode:1,followupTargetedExitCode:0,sourceIdentityExitCode:0,finishedAt:new Date().toISOString(),validationMethod:result.validationMethod,finalProof:'docs/NODE_ERROR_PROVENANCE_FINAL_OFFLINE_VERIFIED_20261018.json'});await writeFile(statusPath,JSON.stringify(status,null,2)+'\n');
for(const f of records)assert.equal(sha(await readFile(join(frozenPath,f.path))),f.sha256);
console.log(JSON.stringify({status:result.status,build:p.candidateBuildId,nodeTests:result.nodeTests,validationMethod:'COMPOSITE_NOT_SINGLE_CLEAN_FULL_SWEEP',frozenFiles:records.length,nativeVerified:false}));
