import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
const root=resolve(import.meta.dirname,'..'),dev=join(root,'release-candidates/note-preflight-evidence-20261010');
const sha=b=>createHash('sha256').update(b).digest('hex'),j=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const p=await j(join(root,'docs/DEVICE_SOURCE_HANDOFF_PACKAGE_PREPARED_20261018.json'));
const prefix='DEVICE_SOURCE_HANDOFF_RECHECK_20261018',v=await j(join(root,'docs/'+prefix+'_VALIDATION_STATUS.json'));
assert.equal(v.status,'COMPLETE_PASS');assert.equal(v.exitCode,0);assert.equal(v.sourceIdentityExitCode,0);
const parse=text=>Object.fromEntries(['tests','pass','fail','cancelled','skipped','todo'].map(key=>{const m=text.match(new RegExp('ℹ '+key+' (\\d+)'));assert.ok(m,key);return[key,+m[1]];}));
const full=await readFile(join(root,'docs/'+prefix+'_FULL_NODE.log')),nodeTests=parse(full.toString());
assert.deepEqual(nodeTests,{tests:3759,pass:3759,fail:0,cancelled:0,skipped:0,todo:0});
const failedRun=await j(join(root,'docs/DEVICE_SOURCE_HANDOFF_20261018_VALIDATION_STATUS.json'));assert.equal(failedRun.status,'COMPLETE_FAIL');
assert.deepEqual(parse(await readFile(join(root,'docs/DEVICE_SOURCE_HANDOFF_20261018_FULL_NODE.log'),'utf8')),{tests:3759,pass:3758,fail:1,cancelled:0,skipped:0,todo:0});
assert.deepEqual(parse(await readFile(join(root,'docs/DEVICE_SOURCE_HANDOFF_HISTORICAL_CONTRACT_AFTER_FIX_20261018.log'),'utf8')),{tests:6,pass:6,fail:0,cancelled:0,skipped:0,todo:0});
assert.deepEqual(parse(await readFile(join(root,'docs/DEVICE_SOURCE_HANDOFF_TARGETED_20261018.log'),'utf8')),{tests:85,pass:85,fail:0,cancelled:0,skipped:0,todo:0});
const syntax=await j(join(root,'docs/'+prefix+'_SYNTAX.log'));assert.equal(syntax.status,'CANDIDATE_SYNTAX_PASS');assert.equal(syntax.modules,473);
const source=await j(join(root,'docs/'+prefix+'_SOURCE_IDENTITY.log'));assert.equal(source.status,'SOURCE_HASH_PASS');assert.equal(source.sourceHash,p.candidateBuildId);assert.equal(source.filesPlusDependencyLock,406);
for(const f of p.sourceTree)assert.equal(sha(await readFile(f.path)),f.sha256,f.path);
const archiveAudit=await j(join(root,'docs/DEVICE_SOURCE_HANDOFF_ARCHIVE_VERIFIED_20261018.json'));assert.equal(sha(await readFile(p.archive)),p.archiveSha256);assert.deepEqual(archiveAudit.changedEntries,['build-info.json']);assert.equal(archiveAudit.classEntries,501);
const contracts=await j(join(root,'docs/DEVICE_SOURCE_HANDOFF_CONTRACTS_VERIFIED_20261018.json'));assert.equal(contracts.candidateBuildId,p.candidateBuildId);assert.equal(contracts.toolCount,191);assert.equal(contracts.finiteVariants,1228);assert.equal(sha(JSON.stringify(contracts.tools)),contracts.toolContractsSha256);
assert.equal(sha(await readFile(join(root,contracts.matrix))),contracts.matrixSha256);
const oldManifestBytes=await readFile(join(p.baselineFrozen.path,'MANIFEST.json'));assert.equal(sha(oldManifestBytes),p.baselineFrozen.manifestSha256);const oldManifest=JSON.parse(oldManifestBytes);
for(const f of oldManifest.files)assert.equal(sha(await readFile(join(p.baselineFrozen.path,f.path))),f.sha256,f.path);
const frozenPath=join(root,'builds/device-source-handoff-candidate-20261018-'+p.candidateBuildId.slice(0,12));await mkdir(frozenPath);
const files=[];async function save(from,path){const bytes=await readFile(from),to=join(frozenPath,path);await mkdir(resolve(to,'..'),{recursive:true});await copyFile(from,to);assert.equal(sha(await readFile(to)),sha(bytes));files.push({path,sha256:sha(bytes),bytes:bytes.length});}
for(const f of oldManifest.files){const path=f.path.replaceAll('\\','/');if(path.startsWith('source/'))await save(join(dev,path.slice(7)),path);}
await save(join(dev,'test/device-discovery-source-binding.test.mjs'),'source/test/device-discovery-source-binding.test.mjs');
await save(p.archive,'Bitwig-API-MCP.bwextension');
for(const name of [
 'DEVICE_SOURCE_HANDOFF_PACKAGE_PREPARED_20261018.json','DEVICE_SOURCE_HANDOFF_ARCHIVE_VERIFIED_20261018.json',
 'DEVICE_SOURCE_HANDOFF_CONTRACTS_VERIFIED_20261018.json','DEVICE_SOURCE_HANDOFF_TARGETED_20261018.log',
 'DEVICE_SOURCE_HANDOFF_20261018_VALIDATION_STATUS.json','DEVICE_SOURCE_HANDOFF_20261018_FULL_NODE.log',
 'DEVICE_SOURCE_HANDOFF_HISTORICAL_CONTRACT_AFTER_FIX_20261018.log','DEVICE_SOURCE_HANDOFF_FINDINGS_20261018.md',
 'DEVICE_SOURCE_HANDOFF_TOOL_VARIANT_PLAN_20261018.json','DEVICE_DISCOVERY_SOURCE_BINDING_BASELINE_20261018.json',
 'MUSIC_MVP_FACTORY_DEVICE_SOURCES_VERIFIED_20261018.json','MUSIC_MVP_INSTRUMENT_GROUP_PREPARED_PLAN_20261018.json',
 'MUSIC_MVP_DIRECT_NATIVE_API_EVIDENCE_20261018.json','MUSIC_MVP_DIRECT_MCP_FOUNDATION_OFFLINE_20261018.json',
 ...['VALIDATION_STATUS.json','FULL_NODE.log','SYNTAX.log','SOURCE_IDENTITY.log'].map(s=>prefix+'_'+s)
])await save(join(root,'docs',name),'evidence/'+name);
for(const name of ['package-node-only-candidate.mjs','validate-node-only-candidate.ps1','collect-device-source-handoff-evidence-20261018.mjs','inspect-native-music-api-20261018.py','probe-direct-native-music-plan-20261018.mjs'])await save(join(root,'scripts',name),'verification/scripts/'+name);
for(const name of ['MCP_TOOLS.md','EXAMPLES.md'])await save(join(dev,'docs',name),'verification/generated/'+name);
assert.equal(new Set(files.map(f=>f.path)).size,files.length);
const manifest={timestamp:new Date().toISOString(),candidateBuildId:p.candidateBuildId,archiveSha256:p.archiveSha256,files,
 sourceSnapshotsNeedGeneratedFixturesAndDependenciesBeforeStandaloneUse:true,
 validationMethod:'SINGLE_COMPLETE_NODE_SUITE_PASS_AFTER_EXACT_HISTORICAL_DESCRIPTION_ADAPTER',installed:false,nativeVerified:false,fullGoalComplete:false};
const manifestText=JSON.stringify(manifest,null,2)+'\n';await writeFile(join(frozenPath,'MANIFEST.json'),manifestText);
const frozen={path:frozenPath,files:files.length,manifestSha256:sha(manifestText),candidateBuildId:p.candidateBuildId,archiveSha256:p.archiveSha256,installed:false,nativeVerified:false};
const result={timestamp:new Date().toISOString(),status:'DEVICE_SOURCE_HANDOFF_FULL_NODE_SOURCE_ARCHIVE_CONTRACTS_OFFLINE_VERIFIED',candidateBuildId:p.candidateBuildId,archiveSha256:p.archiveSha256,archiveBytes:p.archiveBytes,
 sourceTree:p.sourceTree,sourceFilesPlusDependencyLock:406,syntaxModules:473,nodeTests,
 fullNodeValidation:{...v,log:'docs/'+prefix+'_FULL_NODE.log',logSha256:sha(full)},
 initialFullRun:{status:'COMPLETE_FAIL',tests:3759,pass:3758,fail:1,reason:'Historical description compatibility adapter lacked the exact new find_device_files description delta.',evidence:'docs/DEVICE_SOURCE_HANDOFF_20261018_FULL_NODE.log'},
 validationMethod:manifest.validationMethod,javaCompilationPerformed:false,fullJavaBuildRepeated:false,inheritedJavaBuildId:p.inheritedJavaBuildId,inheritedJavaTestCommands:133,inheritedInventoryHelperCommands:1,reusedClassCount:501,
 archiveAudit,toolCount:191,toolContractsSha256:contracts.toolContractsSha256,matrix:contracts.matrix,finiteVariantCount:1228,
 counts:{NOT_TESTED:191,PASS_PARTIAL:0,FAIL_CONFIRMED:0},passFull:0,targetedTests:85,newProductTests:21,historicalContractRegressionTests:6,
 frozen,preservedBaseline:p.baselineFrozen,sourceHashHandoffFixedOffline:true,
 userDecision:'KEEP_OPEN_OFFLINE_ONLY',nativeCalls:0,installed:false,nativeLoaded:false,nativeVerified:false,new1Touched:false,fullGoalComplete:false,secondBrainSynced:false};
for(const f of files)assert.equal(sha(await readFile(join(frozenPath,f.path))),f.sha256,f.path);
await writeFile(join(root,'docs/DEVICE_SOURCE_HANDOFF_FINAL_OFFLINE_VERIFIED_20261018.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:result.status,build:p.candidateBuildId,nodeTests,frozenFiles:files.length,nativeVerified:false}));
