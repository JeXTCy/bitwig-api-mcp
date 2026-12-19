// Freeze a fully validated Node-only wave; never compiles, installs or launches.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,copyFile,access} from 'node:fs/promises';
import {createHash} from 'node:crypto';import {resolve,join} from 'node:path';
const root=resolve(import.meta.dirname,'..'),dev=join(root,'release-candidates/note-preflight-evidence-20261010'),sha=b=>createHash('sha256').update(b).digest('hex');
const j=async p=>JSON.parse((await readFile(resolve(root,p),'utf8')).replace(/^\uFEFF/,''));
assert.equal(process.argv.length,3);const config=await j(process.argv[2]);assert.match(config.label,/^[a-z0-9-]{1,80}$/);
try{await access(resolve(root,config.finalProof));assert.fail('Existing final proof cannot be overwritten.');}catch(e){if(e.code!=='ENOENT')throw e;}
const p=await j(config.prepared),v=await j('docs/'+config.prefix+'_VALIDATION_STATUS.json');
assert.equal(v.status,'COMPLETE_PASS');for(const key of ['exitCode','syntaxExitCode','nodeTestsExitCode','sourceIdentityExitCode'])assert.equal(v[key],0,key);
const parse=text=>Object.fromEntries(['tests','pass','fail','cancelled','skipped','todo'].map(key=>{const m=text.match(new RegExp('ℹ '+key+' (\\d+)'));assert.ok(m,key);return[key,+m[1]];}));
const full=await readFile(join(root,'docs/'+config.prefix+'_FULL_NODE.log')),nodeTests=parse(full.toString());
const expected=n=>({tests:n,pass:n,fail:0,cancelled:0,skipped:0,todo:0});assert.deepEqual(nodeTests,expected(config.expectedNodeTests));
assert.deepEqual(parse(await readFile(resolve(root,config.targetedLog),'utf8')),expected(config.targetedTests));
const syntax=await j('docs/'+config.prefix+'_SYNTAX.log');assert.equal(syntax.status,'CANDIDATE_SYNTAX_PASS');assert.equal(syntax.modules,config.syntaxModules);
const source=await j('docs/'+config.prefix+'_SOURCE_IDENTITY.log');assert.equal(source.status,'SOURCE_HASH_PASS');assert.equal(source.sourceHash,p.candidateBuildId);assert.equal(source.filesPlusDependencyLock,p.sourceTree.length);
for(const f of p.sourceTree)assert.equal(sha(await readFile(f.path)),f.sha256,f.path);
const archiveAudit=await j(config.archiveAudit);assert.equal(sha(await readFile(p.archive)),p.archiveSha256);assert.deepEqual(archiveAudit.changedEntries,['build-info.json']);assert.equal(archiveAudit.classEntries,501);
const contracts=await j(config.contracts);assert.equal(contracts.candidateBuildId,p.candidateBuildId);assert.equal(contracts.toolCount,191);assert.equal(contracts.finiteVariants,1228);
assert.equal(sha(JSON.stringify(contracts.tools)),contracts.toolContractsSha256);assert.equal(sha(await readFile(resolve(root,contracts.matrix))),contracts.matrixSha256);
let supplementaryJavaProbe=null;if(config.supplementaryJavaProbe){supplementaryJavaProbe=await j(config.supplementaryJavaProbe);assert.equal(supplementaryJavaProbe.cases,config.expectedSupplementaryJavaCases);assert.equal(supplementaryJavaProbe.productionClassesRecompiled,false);assert.equal(supplementaryJavaProbe.nativeCalls,0);for(const f of supplementaryJavaProbe.files)assert.equal(sha(await readFile(resolve(root,f.path))),f.sha256,f.path);}
const oldBytes=await readFile(join(p.baselineFrozen.path,'MANIFEST.json'));assert.equal(sha(oldBytes),p.baselineFrozen.manifestSha256);const oldManifest=JSON.parse(oldBytes);
for(const f of oldManifest.files)assert.equal(sha(await readFile(join(p.baselineFrozen.path,f.path))),f.sha256,f.path);
const frozenPath=join(root,'builds',config.label+'-candidate-20261018-'+p.candidateBuildId.slice(0,12));await mkdir(frozenPath);
const files=[];async function save(from,path){const bytes=await readFile(from),to=join(frozenPath,path);await mkdir(resolve(to,'..'),{recursive:true});await copyFile(from,to);assert.equal(sha(await readFile(to)),sha(bytes));files.push({path,sha256:sha(bytes),bytes:bytes.length});}
for(const f of oldManifest.files){const path=f.path.replaceAll('\\','/');if(path.startsWith('source/'))await save(join(dev,path.slice(7)),path);}
for(const path of config.newSourceSnapshots)await save(join(dev,path),'source/'+path);
await save(p.archive,'Bitwig-API-MCP.bwextension');
const evidence=[config.prepared,config.archiveAudit,config.contracts,contracts.matrix,config.targetedLog,...config.evidence,...['VALIDATION_STATUS.json','FULL_NODE.log','SYNTAX.log','SOURCE_IDENTITY.log'].map(s=>'docs/'+config.prefix+'_'+s)];
for(const path of evidence)await save(resolve(root,path),'evidence/'+path.replaceAll('\\','/').replace(/^docs\//,''));
for(const path of config.verificationFiles)await save(resolve(root,path),'verification/'+path.replaceAll('\\','/'));
assert.equal(new Set(files.map(f=>f.path)).size,files.length);
const manifest={timestamp:new Date().toISOString(),candidateBuildId:p.candidateBuildId,archiveSha256:p.archiveSha256,files,
 sourceSnapshotsNeedGeneratedFixturesAndDependenciesBeforeStandaloneUse:true,validationMethod:'SINGLE_COMPLETE_NODE_SUITE_PASS_WITH_REUSED_VALIDATED_JAVA_CLASSES',installed:false,nativeVerified:false,fullGoalComplete:false};
const manifestText=JSON.stringify(manifest,null,2)+'\n';await writeFile(join(frozenPath,'MANIFEST.json'),manifestText);
const frozen={path:frozenPath,files:files.length,manifestSha256:sha(manifestText),candidateBuildId:p.candidateBuildId,archiveSha256:p.archiveSha256,installed:false,nativeVerified:false};
for(const f of files)assert.equal(sha(await readFile(join(frozenPath,f.path))),f.sha256,f.path);
const final={timestamp:new Date().toISOString(),status:config.status,candidateBuildId:p.candidateBuildId,archiveSha256:p.archiveSha256,archiveBytes:p.archiveBytes,sourceTree:p.sourceTree,sourceFilesPlusDependencyLock:p.sourceTree.length,
 syntaxModules:syntax.modules,nodeTests,fullNodeValidation:{...v,log:'docs/'+config.prefix+'_FULL_NODE.log',logSha256:sha(full)},
 validationMethod:manifest.validationMethod,javaCompilationPerformed:false,productionJavaCompilationPerformed:false,supplementaryJavaProbeCompilationPerformed:supplementaryJavaProbe?.supplementaryProbeCompiled??false,supplementaryJavaProbe,fullJavaBuildRepeated:false,inheritedJavaBuildId:p.inheritedJavaBuildId,inheritedJavaTestCommands:133,inheritedInventoryHelperCommands:1,reusedClassCount:501,
 archiveAudit,toolCount:191,toolContractsSha256:contracts.toolContractsSha256,matrix:contracts.matrix,finiteVariantCount:1228,
 counts:{NOT_TESTED:191,PASS_PARTIAL:0,FAIL_CONFIRMED:0},passFull:0,targetedTests:config.targetedTests,newProductTests:config.newProductTests,
 frozen,preservedBaseline:p.baselineFrozen,scope:config.scope,userDecision:'KEEP_OPEN_OFFLINE_ONLY',nativeCalls:0,installed:false,nativeLoaded:false,nativeVerified:false,new1Touched:false,fullGoalComplete:false,secondBrainSynced:false};
await writeFile(resolve(root,config.finalProof),JSON.stringify(final,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:final.status,build:p.candidateBuildId,nodeTests,frozenFiles:files.length,nativeVerified:false}));
