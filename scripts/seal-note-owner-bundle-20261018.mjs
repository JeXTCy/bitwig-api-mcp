import assert from 'node:assert/strict';
import {readFile,readdir,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {constants} from 'node:fs';
import {resolve,join,relative,dirname} from 'node:path';
import {createHash} from 'node:crypto';
const sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const dev=resolve('release-candidates/note-preflight-evidence-20261010');
const status=await json('docs/NOTE_OWNER_BUNDLE_BUILD_STATUS_20261018.json');
assert.equal(status.status,'COMPLETE_PASS');assert.equal(status.exitCode,0);assert.ok(status.finishedAt);
const log=await readFile('docs/NOTE_OWNER_BUNDLE_FULL_BUILD_20261018.log','utf8');
const count=key=>Number(new RegExp('(?:ℹ|#) '+key+' (\\d+)').exec(log)?.[1]);
const tests=Object.fromEntries(['tests','pass','fail','cancelled','skipped','todo'].map(k=>[k,count(k)]));
assert.ok(tests.tests>=3603);assert.equal(tests.tests,tests.pass);for(const k of ['fail','cancelled','skipped','todo'])assert.equal(tests[k],0);
assert.match(log,/IndependentNoteOwnerTest PASS checks=154 cases=28/);
assert.match(log,/IndependentOwnerRenameAnchorTest PASS checks=66 cases=11/);
const info=await json(join(dev,'build-info.json')),sourceVerify=await json(join(dev,'docs/SOURCE_VERIFICATION.json')),archive=await json('docs/NOTE_OWNER_BUNDLE_ARCHIVE_VERIFIED_20261018.json');
assert.equal(sourceVerify.status,'SOURCE_HASH_PASS');assert.equal(archive.candidateBuildId,info.buildId);assert.equal(sourceVerify.sourceHash,info.buildId);
assert.equal(sha(await readFile(archive.archive)),archive.archiveSha256);
const tree=[],digest=createHash('sha256');
async function walk(dir){for(const e of(await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const path=join(dir,e.name);if(e.isDirectory())await walk(path);else if(/\.(java|mjs|json)$/.test(e.name)){const b=await readFile(path);digest.update(path.slice(dev.length));digest.update(b);tree.push({path,sha256:sha(b),bytes:b.length});}}}
await walk(join(dev,'src'));await walk(join(dev,'extension'));const lock=await readFile(join(dev,'package-lock.json'));digest.update(lock);assert.equal(digest.digest('hex'),info.buildId);assert.equal(tree.length+1,sourceVerify.filesPlusDependencyLock);
const prior=await json('docs/INDEPENDENT_NOTE_OWNER_SOURCE_DELTA_20261018.json'),previous=new Map(prior.sourceTree.map(f=>[resolve(f.path),f]));
const delta=tree.filter(f=>previous.get(f.path)?.sha256!==f.sha256).map(f=>({...f,previousSha256:previous.get(f.path)?.sha256??null}));
const {Client}=await import('../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js');
const {InMemoryTransport}=await import('../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/inMemory.js');
const {createMcp,createService}=await import('../release-candidates/note-preflight-evidence-20261010/src/server.mjs');
let nativeCalls=0;const bridge={connected:false,state:null,async call(){nativeCalls++;throw Error('OFFLINE_REGISTRY_NATIVE_CALL_FORBIDDEN');}};
const mcp=createMcp(createService(bridge)),client=new Client({name:'note-owner-bundle-offline-registry',version:'20261018'}),[a,b]=InMemoryTransport.createLinkedPair();
let tools;try{await Promise.all([mcp.connect(a),client.connect(b)]);tools=(await client.listTools()).tools;}finally{await client.close();await mcp.close();}
assert.equal(nativeCalls,0);assert.equal(tools.length,191);
const oldRegistry=await json('docs/BINDING_CLUSTER_PREBUILD_VERIFIED_20261018.json');
// InMemoryTransport retains optional undefined SDK fields. The previous
// registry is persisted JSON, so compare the actual JSON wire contract.
assert.deepEqual(JSON.parse(JSON.stringify(tools)),oldRegistry.tools);assert.equal(sha(JSON.stringify(tools)),oldRegistry.toolContractsSha256);
const oldFrozen=await json('docs/BINDING_CLUSTER_FROZEN_CANDIDATE_20261018.json'),oldManifestBytes=await readFile(join(oldFrozen.path,'MANIFEST.json'));
assert.equal(sha(oldManifestBytes),oldFrozen.manifestSha256);const oldManifest=JSON.parse(oldManifestBytes);for(const f of oldManifest.files)assert.equal(sha(await readFile(join(oldFrozen.path,f.path))),f.sha256,f.path);
const baselinePaths=['logs/native-priority-TEST-20261014/MCP TEST Duration Neighbor Regression 20261018/MCP TEST Duration Neighbor Regression 20261018.bwproject','logs/native-priority-TEST-20261014/post-context-musical-ranged-saved-20261016.bwproject'];
const baselines=[];for(const path of baselinePaths){const bytes=await readFile(path);assert.equal(sha(bytes),'b4c4d1e09aced0b8b6afd47ecb542394a1ce89e1f10d1a2d7bdf88abc72170c9');baselines.push({path,sha256:sha(bytes),bytes:bytes.length,unchanged:true});}
const buildScript=await readFile(join(dev,'build.ps1'),'utf8'),javaMainInvocations=[...buildScript.matchAll(/de\.jextcy\.bitwigmcp\.([A-Za-z0-9]+Test)\b/g)].map(m=>m[1]);
const proof={timestamp:new Date().toISOString(),status:'NOTE_OWNER_AND_RENAME_FULL_BUNDLE_OFFLINE_VERIFIED',candidateBuildId:info.buildId,archiveSha256:archive.archiveSha256,archiveBytes:archive.archiveBytes,sourceFilesPlusDependencyLock:tree.length+1,sourceTree:tree,packageLockSha256:sha(lock),deltaSince0afc:delta,previousSourceDigest:prior.developmentSourceDigest,fullBuild:{status:status.status,exitCode:0,startedAt:status.startedAt,finishedAt:status.finishedAt,log:status.log,logSha256:sha(log),nodeTests:tests,javaMainInvocations,javaMainInvocationCount:javaMainInvocations.length},targetedJava:{ownerCases:28,ownerChecks:154,renameCases:11,renameChecks:66},archiveAudit:'docs/NOTE_OWNER_BUNDLE_ARCHIVE_VERIFIED_20261018.json',toolCount:tools.length,toolContractsSha256:sha(JSON.stringify(tools)),tools,finiteVariantCount:1228,finiteVariantPolicy:'Schema selectors only; numeric and state-dependent domains are non-exhaustive; no native acceptance transferred',previousC2eeFrozenFilesRechecked:oldManifest.files.length,baselines,userDecision:'KEEP_OPEN_OFFLINE_ONLY',installed:false,nativeLoaded:false,nativeVerified:false,nativeCalls:0,fullGoalComplete:false,secondBrainSynced:false};
await writeFile('docs/NOTE_OWNER_BUNDLE_FINAL_OFFLINE_VERIFIED_20261018.json',JSON.stringify(proof,null,2)+'\n',{flag:'wx'});
const variants=await json('docs/BINDING_CLUSTER_TOOL_VARIANT_PLAN_20261018.json');assert.equal(variants.toolContractsSha256,proof.toolContractsSha256);
variants.timestamp=new Date().toISOString();variants.status='NEW_NOTE_OWNER_BUNDLE_SAME_SCHEMA_FINITE_PLAN_NO_NATIVE_ACCEPTANCE';variants.candidateBuildId=info.buildId;variants.sourceInventory='docs/NOTE_OWNER_BUNDLE_FINAL_OFFLINE_VERIFIED_20261018.json';variants.previousSchemaPlan='docs/BINDING_CLUSTER_TOOL_VARIANT_PLAN_20261018.json';
for(const e of variants.entries){assert.equal(e.status,'NOT_TESTED');assert.equal(e.nativeEvidence.length,0);for(const v of e.variants){assert.equal(v.lastNativeStatus,'NOT_TESTED');assert.equal(v.nativeEvidence.length,0);}}
await writeFile('docs/NOTE_OWNER_BUNDLE_TOOL_VARIANT_PLAN_20261018.json',JSON.stringify(variants,null,2)+'\n',{flag:'wx'});
const target=resolve('builds/note-owner-bundle-20261018-'+info.buildId.slice(0,12));await mkdir(target);const files=[];
async function copy(source,dest){const bytes=await readFile(source);await mkdir(dirname(dest),{recursive:true});await copyFile(source,dest,constants.COPYFILE_EXCL);assert.equal(sha(await readFile(dest)),sha(bytes));files.push({path:relative(target,dest),sha256:sha(bytes),bytes:bytes.length});}
for(const f of tree)await copy(f.path,join(target,'source',relative(dev,f.path)));
for(const name of ['package-lock.json','package.json','build.ps1','build-info.json'])await copy(join(dev,name),join(target,'source',name));
async function copyTree(dir){for(const e of await readdir(join(dev,dir),{withFileTypes:true})){const p=join(dir,e.name);if(e.isDirectory())await copyTree(p);else if(/\.(mjs|json|ps1)$/.test(e.name))await copy(join(dev,p),join(target,'source',p));}}
for(const dir of ['test','scripts'])await copyTree(dir);
await copy(archive.archive,join(target,'Bitwig-API-MCP.bwextension'));
for(const p of ['docs/NOTE_OWNER_BUNDLE_FINAL_OFFLINE_VERIFIED_20261018.json','docs/NOTE_OWNER_BUNDLE_TOOL_VARIANT_PLAN_20261018.json','docs/NOTE_OWNER_BUNDLE_ARCHIVE_VERIFIED_20261018.json','docs/NOTE_OWNER_BUNDLE_BUILD_STATUS_20261018.json','docs/NOTE_OWNER_BUNDLE_FULL_BUILD_20261018.log'])await copy(p,join(target,'evidence',p.split('/').at(-1)));
const manifest={timestamp:new Date().toISOString(),status:'HASH_VERIFIED_FROZEN_SOURCE_ARCHIVE_AND_FULL_OFFLINE_BUILD',candidateBuildId:info.buildId,archiveSha256:archive.archiveSha256,files,sourceSnapshotsNeedGeneratedFixturesAndDependenciesBeforeStandaloneUse:true,installed:false,nativeVerified:false,fullGoalComplete:false};
await writeFile(join(target,'MANIFEST.json'),JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});
await writeFile('docs/NOTE_OWNER_BUNDLE_FROZEN_CANDIDATE_20261018.json',JSON.stringify({timestamp:manifest.timestamp,path:target,manifestSha256:sha(await readFile(join(target,'MANIFEST.json'))),files:files.length,candidateBuildId:info.buildId,archiveSha256:archive.archiveSha256,installed:false,nativeVerified:false},null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:proof.status,buildId:info.buildId,nodeTests:tests,javaMainInvocations:javaMainInvocations.length,sourceFilesPlusDependencyLock:tree.length+1,frozenFiles:files.length,toolCount:191,nativeCalls}));
