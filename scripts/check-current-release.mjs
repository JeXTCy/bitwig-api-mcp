import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join,relative,sep} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const manifestPath=process.argv[2]?resolve(process.argv[2]):join(root,'docs/CURRENT_RELEASE.json');
const manifest=JSON.parse((await readFile(manifestPath,'utf8')).replace(/^\uFEFF/,''));
assert.equal(manifest.schemaVersion,1);assert.equal(manifest.status,'CURRENT_RELEASE_LOCALLY_VERIFIED');
const dir=resolve(manifest.releaseDirectory),base=join(root,'release-candidates')+sep;
assert.ok(dir.toLowerCase().startsWith(base.toLowerCase()),'Release außerhalb des neuen Projekts');
assert.equal(resolve(manifest.archive),join(dir,'dist/Bitwig-API-MCP.bwextension'));
assert.equal(resolve(manifest.serverEntrypoint),join(dir,'src/server.mjs'));
const build=JSON.parse(await readFile(join(dir,'build-info.json'),'utf8'));
assert.equal(build.buildId,manifest.buildId);assert.equal(build.sdkVersion,manifest.sdkVersion);
assert.equal(sha(await readFile(manifest.archive)),manifest.archiveSha256);
assert.equal((await readFile(manifest.archive)).length,manifest.archiveBytes);
assert.equal(sha(await readFile(manifest.serverEntrypoint)),manifest.serverEntrypointSha256);
assert.equal(sha(await readFile(join(dir,'package-lock.json'))),manifest.dependencyLockSha256);
const hash=createHash('sha256');let files=0;
async function walk(path){for(const e of(await readdir(path,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const p=join(path,e.name);if(e.isDirectory())await walk(p);else if(/\.(java|mjs|json)$/.test(e.name)){hash.update(p.slice(dir.length));hash.update(await readFile(p));files++;}}}
await walk(join(dir,'src'));await walk(join(dir,'extension'));hash.update(await readFile(join(dir,'package-lock.json')));
assert.equal(hash.digest('hex'),manifest.buildId);assert.equal(files+1,manifest.sourceFilesPlusLock);
const sdk=JSON.parse(await readFile(join(dir,'node_modules/@modelcontextprotocol/sdk/package.json'),'utf8'));assert.equal(sdk.version,manifest.sdkVersion);
if(manifest.capabilityMatrixGeneratorHashes){
 assert.equal(manifest.capabilityMatrixGeneratorHashes.length,4);
 const expected=new Set(['scripts/capability-matrix.mjs','scripts/api-inventory-contract.mjs','test/api-inventory-contract.test.mjs','test/capability-matrix-generator.test.mjs']);
 for(const e of manifest.capabilityMatrixGeneratorHashes){assert.ok(expected.delete(e.path),'Unbekannter oder doppelter Generatorpfad');assert.match(e.sha256,/^[0-9a-f]{64}$/);assert.equal(sha(await readFile(join(dir,e.path))),e.sha256,'Matrixgenerator-/Testdatei nicht mehr hashbestätigt');}
 assert.equal(expected.size,0);assert.match(manifest.capabilityMatrixInventorySha256,/^[0-9a-f]{64}$/);
 assert.equal(sha(await readFile(join(dir,'docs/api-inventory.json'))),manifest.capabilityMatrixInventorySha256,'Extern gelesene Inventur nicht mehr hashbestätigt');
}
for(const e of manifest.requiredDocuments){const p=resolve(e.path),r=relative(dir,p);assert.ok(r&&!r.startsWith('..')&&!resolve(p).toLowerCase().includes('\\..\\'));assert.equal(sha(await readFile(p)),e.sha256);}
if(manifest.cliLifecycleVerificationEvidence){
 const evidencePath=resolve(root,manifest.cliLifecycleVerificationEvidence);assert.ok(evidencePath.startsWith(join(root,'docs')+sep));
 const proof=JSON.parse((await readFile(evidencePath,'utf8')).replace(/^\uFEFF/,''));assert.equal(proof.buildId,manifest.buildId);
 if(manifest.offlineRuntimeRestorationEvidence){
  const restorationPath=resolve(root,manifest.offlineRuntimeRestorationEvidence);assert.ok(restorationPath.startsWith(join(root,'docs')+sep));
  const restoration=JSON.parse((await readFile(restorationPath,'utf8')).replace(/^\uFEFF/,''));
  assert.equal(restoration.status,'OFFLINE_RESTORED_SERVER_SDK_DISCOVERY_RESOURCES_WRITE_GATE_PASS');assert.equal(restoration.buildId,manifest.buildId);
  assert.equal(resolve(restoration.restoredDirectory),dir);assert.equal(resolve(manifest.restoredFromReleaseDirectory),resolve(proof.directory));
  assert.equal(restoration.offlineStartupVerified,true);assert.equal(restoration.sdkDiscoveryAndResourcesVerified,true);assert.equal(restoration.tools,manifest.tools);
  assert.ok(restoration.restoredFilesCompared>0);assert.equal(restoration.disconnectedWriteRejectedBeforeDispatch,true);
 }else assert.equal(resolve(proof.directory),dir);
 assert.equal(proof.nodeTests,manifest.nodeTests);
 assert.equal(proof.receivedUnknownExecutionPreserved,true);assert.equal(proof.laterSuccessDoesNotClearUnknown,true);
 for(const [name,digest] of [['scripts/owned-session.mjs',proof.ownedSessionSha256],['scripts/smoke.mjs',proof.smokeCliSha256],['test/protocol-audit-file.test.mjs',proof.lifecycleTestSha256]])assert.equal(sha(await readFile(join(dir,name))),digest,name+' nicht mehr separat hashbestätigt');
 const testLog=resolve(proof.finalNodeRegressionLog);assert.ok(testLog.startsWith(join(dir,'logs')+sep));assert.equal(sha(await readFile(testLog)),proof.finalNodeRegressionLogSha256);
}
console.log(JSON.stringify({status:'PINNED_RELEASE_SOURCE_ARCHIVE_DOCS_PASS',buildId:manifest.buildId,tools:manifest.tools,examples:manifest.examples,sourceFilesPlusLock:files+1,installedStateNotRead:true,readOnly:true}));
