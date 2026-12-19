import assert from 'node:assert/strict';
import {readFile,writeFile,readdir,mkdir,copyFile,stat} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {resolve,join,relative} from 'node:path';
const root=resolve(import.meta.dirname,'..'),dev=join(root,'release-candidates/note-preflight-evidence-20261010');
const sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const baseline=await json(join(root,'docs/API_FAILURE_POLICY_CORRECTED_FINAL_OFFLINE_VERIFIED_20261018.json'));
const frozen=await json(join(root,'docs/API_FAILURE_POLICY_CORRECTED_FROZEN_CANDIDATE_20261018.json'));
const manifestBytes=await readFile(join(frozen.path,'MANIFEST.json'));assert.equal(sha(manifestBytes),frozen.manifestSha256);
const manifest=JSON.parse(manifestBytes);
for(const f of manifest.files)assert.equal(sha(await readFile(join(frozen.path,f.path))),f.sha256,f.path);
const archive=join(frozen.path,'Bitwig-API-MCP.bwextension');assert.equal(sha(await readFile(archive)),baseline.archiveSha256);
const allowedChanged=new Set(['src/bridge.mjs','src/bridge-dispatch-scope.mjs','src/server.mjs']),changed=[];
for(const f of baseline.sourceTree){const key=relative(dev,f.path).replaceAll('\\','/'),actual=sha(await readFile(f.path));if(actual!==f.sha256){assert.ok(allowedChanged.has(key),key);changed.push(key);}}
assert.deepEqual(changed.sort(),[...allowedChanged].sort());
async function walk(dir){const out=[];for(const e of (await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const p=join(dir,e.name);if(e.isDirectory())out.push(...await walk(p));else out.push(p);}return out;}
const files=[...await walk(join(dev,'src')),...await walk(join(dev,'extension'))].filter(p=>/\.(java|mjs|json)$/.test(p));files.push(join(dev,'package-lock.json'));
const baselineNames=new Set([...baseline.sourceTree.map(f=>f.path),join(dev,'package-lock.json')]),added=files.filter(p=>!baselineNames.has(p));
assert.deepEqual(added,[join(dev,'src/bridge-transport-errors.mjs')]);assert.equal(files.length,baseline.sourceFilesPlusDependencyLock+1);
assert.equal(sha(await readFile(join(dev,'package-lock.json'))),baseline.packageLockSha256);
execFileSync(process.execPath,['scripts/build-info.mjs'],{cwd:dev,stdio:'pipe'});
const info=await json(join(dev,'build-info.json'));assert.notEqual(info.buildId,baseline.candidateBuildId);
const stage=join(dev,'build','node-error-package-'+info.buildId.slice(0,12)+'-'+randomUUID().slice(0,8));await mkdir(stage);
const jar='C:/Users/JeXTCy-Razer/.jdks/dragonwell-ex-21.0.10/bin/jar.exe';
execFileSync(jar,['--extract','--file',archive],{cwd:stage,stdio:'pipe'});
for(const [entry,local] of [['api-inventory.json','docs/api-inventory.json'],['binding-plan.json','extension/binding-plan.json'],['GSON_LICENSE.txt','docs/GSON_LICENSE.txt']])assert.equal(sha(await readFile(join(stage,entry))),sha(await readFile(join(dev,local))),entry);
const runtimeFiles=[],oldClassPaths=new Set(),classProof=[],historicalRuntimeMetadataLeftUnchanged=[];
const historicalRuntimeFiles=new Set(['native-init-meter-runtime.json','scale-pitch-runtime.json','selection-primary-runtime.json','track-chain-browser-state-runtime.json']);
for(const file of await readdir(join(dev,'docs'))){if(!file.endsWith('-runtime.json'))continue;const path=join(dev,'docs',file),r=await json(path);if(typeof r.classpath!=='string')continue;const paths=r.classpath.split(';'),main=paths.filter(p=>/^classes-/.test(p.split(/[\\/]/).at(-1)));if(main.length===0&&historicalRuntimeFiles.has(file)){historicalRuntimeMetadataLeftUnchanged.push(path);continue;}assert.equal(main.length,1,file);oldClassPaths.add(main[0]);runtimeFiles.push({path,r,oldMain:main[0]});}
assert.equal(oldClassPaths.size,1);
for(const file of (await walk(stage)).filter(p=>p.endsWith('.class'))){const entry=relative(stage,file),hash=sha(await readFile(file));assert.equal(sha(await readFile(join([...oldClassPaths][0],entry))),hash,entry);classProof.push({entry,sha256:hash});}
await copyFile(join(dev,'build-info.json'),join(stage,'build-info.json'));
const out=join(dev,'dist/Bitwig-API-MCP.bwextension');
execFileSync(jar,['--create','--no-manifest','--file',out,'-C',stage,'.'],{cwd:dev,stdio:'pipe'});
for(const f of runtimeFiles){f.r.classpath=f.r.classpath.split(';').map(p=>p===f.oldMain?stage:p).join(';');await writeFile(f.path,JSON.stringify(f.r,null,2)+'\n');}
const sourceTree=[];for(const file of files){const b=await readFile(file);sourceTree.push({path:file,sha256:sha(b),bytes:b.length});}
const report={timestamp:new Date().toISOString(),status:'NODE_ONLY_SOURCE_PACKAGE_PREPARED_FULL_NODE_VALIDATION_PENDING',candidateBuildId:info.buildId,sourceTree,sourceFilesPlusDependencyLock:sourceTree.length,changed,added:added.map(p=>relative(dev,p)),baselineBuildId:baseline.candidateBuildId,baselineArchiveSha256:baseline.archiveSha256,baselineFrozenFilesVerified:manifest.files.length,javaSourceUnchanged:true,javaCompilationPerformed:false,fullJavaBuildRepeated:false,inheritedDirectJavaTestMainCommands:133,inheritedAdditionalApiInventoryHelperCommands:1,packageMethod:'Reuse exactly validated a7 class bytes; replace only build-info.json resource, verify every entry separately',reusedClasses:classProof,stage,previousMainClassPaths:[...oldClassPaths],runtimeMetadataRebound:runtimeFiles.map(f=>f.path),historicalRuntimeMetadataLeftUnchanged,archive:out,archiveSha256:sha(await readFile(out)),archiveBytes:(await stat(out)).size,fullNodeTestsPending:true,installed:false,nativeVerified:false,nativeCalls:0,secondBrainSynced:false};
await writeFile(join(root,'docs/NODE_ERROR_PROVENANCE_PACKAGE_PREPARED_20261018.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:report.status,build:info.buildId,sourceFiles:files.length,reusedClasses:classProof.length,runtimeMetadataRebound:runtimeFiles.length,archiveSha256:report.archiveSha256,javaCompilationPerformed:false}));
