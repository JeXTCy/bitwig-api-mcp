import assert from 'node:assert/strict';
import {readFile,writeFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const prep=await json(join(root,'docs/SESSION_SNAPSHOT_CANDIDATE_PREPARATION.json')),release=await json(join(root,'docs/CURRENT_RELEASE.json')),directory=prep.directory;
assert.equal(sha(await readFile(join(root,'docs/CURRENT_RELEASE.json'))),prep.baseManifestSha256);assert.equal(release.buildId,prep.baseBuildId);
assert.equal(sha(await readFile(release.extensionDestination)),prep.baseArchiveSha256);assert.equal(sha(await readFile(release.archive)),prep.baseArchiveSha256);
execFileSync(process.execPath,[join(directory,'scripts/verify-source.mjs')],{stdio:'pipe'});
const source=await json(join(directory,'docs/SOURCE_VERIFICATION.json')),build=await json(join(directory,'build-info.json'));
assert.equal(source.status,'SOURCE_HASH_PASS');assert.equal(source.buildId,build.buildId);assert.equal(source.filesPlusDependencyLock,120);assert.notEqual(build.buildId,release.buildId);
assert.equal(sha(await readFile(join(directory,'package-lock.json'))),release.dependencyLockSha256);
const base=await import(pathToFileURL(join(prep.baseDirectory,'src/server.mjs'))),candidate=await import(pathToFileURL(join(directory,'src/server.mjs')));
const bz=(await import(pathToFileURL(join(prep.baseDirectory,'node_modules/zod/index.js')))).z,cz=(await import(pathToFileURL(join(directory,'node_modules/zod/index.js')))).z;
const contract=(d,z)=>({name:d.name,description:d.description,readOnly:d.readOnly,destructive:d.destructive,schema:z.toJSONSchema(z.object(d.schema),{unrepresentable:'any'})});
assert.equal(base.definitions.length,72);assert.equal(candidate.definitions.length,72);
for(const d of base.definitions){const n=candidate.definitions.find(c=>c.name===d.name);assert.ok(n);if(d.name!=='bitwig_get_session_snapshot')assert.deepEqual(contract(n,cz),contract(d,bz),d.name);else{assert.equal(n.readOnly,true);assert.equal(n.destructive,false);assert.match(n.description,/SNAPSHOT_INCOMPLETE/);assert.deepEqual(cz.object(n.schema).parse({prefix:'transport.'}),{prefix:'transport.',offset:0,limit:128});}}
const examples=async p=>[...(await readFile(p,'utf8')).matchAll(/```json\n([\s\S]*?)\n```/g)].map(m=>JSON.parse(m[1]));
const previous=await examples(join(prep.baseDirectory,'docs/EXAMPLES.md')),next=await examples(join(directory,'docs/EXAMPLES.md'));assert.equal(previous.length,88);assert.equal(next.length,90);assert.deepEqual(next.slice(0,88),previous);
for(const e of next){const d=candidate.definitions.find(d=>d.name===e.params.name);assert.ok(d);assert.equal(cz.object(d.schema).safeParse(e.params.arguments).success,true);}
const changed=[],added=[],allowed=new Set(['src/server.mjs','extension/src/main/java/de/jextcy/bitwigmcp/Extension.java','scripts/docs.mjs','test/error-contract-http.test.mjs']),newAllowed=new Set(['extension/src/main/java/de/jextcy/bitwigmcp/SessionSnapshot.java','extension/src/test/java/de/jextcy/bitwigmcp/SessionSnapshotTest.java','test/session-snapshot-http.test.mjs']);
async function walk(b,c,prefix){const be=await readdir(b,{withFileTypes:true}),ce=await readdir(c,{withFileTypes:true});for(const e of be){const p=prefix+e.name;if(e.isDirectory())await walk(join(b,e.name),join(c,e.name),p+'/');else if(sha(await readFile(join(b,e.name)))!==sha(await readFile(join(c,e.name)))){assert.ok(allowed.has(p),p);changed.push(p);}}
 for(const e of ce.filter(e=>!be.some(b=>b.name===e.name))){const p=prefix+e.name;assert.ok(e.isFile()&&newAllowed.has(p),p);added.push(p);}}
for(const n of ['src','extension','test','scripts'])await walk(join(prep.baseDirectory,n),join(directory,n),n+'/');assert.equal(changed.length,4);assert.equal(added.length,3);
const buildLog=join(directory,'logs/session-snapshot-build-final.log'),log=await readFile(buildLog,'utf8');
for(const s of ['tests 337','pass 337','fail 0','SessionSnapshotTest PASS checks=107 receipts=6 mutations=0','SendBankStateTest PASS checks=106 receipts=8 mutations=0','"tools":72,"examples":90','"status":"SOURCE_HASH_PASS"'])assert.ok(log.includes(s),s);
const javaTestClasses=['SessionSnapshotTest',...(await json(join(root,'docs/SEND_GETTER_CANDIDATE_VERIFICATION.json'))).javaTestClasses];assert.equal(javaTestClasses.length,27);for(const n of javaTestClasses)assert.ok(log.includes(n+' PASS'),n);
const fixturePath=join(directory,'docs/session-snapshot-fixtures.json'),fixtures=await json(fixturePath);assert.equal(fixtures.length,6);
for(const f of fixtures){assert.equal(f.result.executed,false);if(f.result.coverage)assert.equal(f.result.coverage.completeProjectState,false);}
const missing=fixtures.find(f=>f.label==='unobserved').result;assert.equal(missing.success,false);assert.equal(missing.verified,false);assert.equal(missing.entries[0].error.code,'OBSERVATION_NOT_READY');assert.equal(missing.coverage.failedValues,1);
const archive=join(directory,'dist/Bitwig-API-MCP.bwextension'),bytes=await readFile(archive);
const h=await fetch(new URL('/health',release.endpoint)).then(r=>r.json());assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,release.buildId);
const report={timestamp:new Date().toISOString(),status:'SESSION_SNAPSHOT_CANDIDATE_LOCAL_BUILD_CONTRACT_PASS',directory,buildId:build.buildId,archive,archiveSha256:sha(bytes),archiveBytes:bytes.length,sourceFilesPlusLock:120,nodeTests:337,javaTestClasses,snapshotJavaChecks:107,javaExecuteReceipts:6,sdkHttpFixtureRoundtrips:10,schemaRejectedFixtureCases:2,tools:72,examples:90,oldToolContractsPreserved:71,changedContracts:['bitwig_get_session_snapshot'],oldExampleBodiesPreserved:88,changedSources:changed,newSources:added,buildScriptChanged:true,dependencyLockUnchanged:true,currentManifestUnchanged:true,installedReleaseStillBase:true,activeNativeBuildId:h.state.buildId,activeExtensionInstanceId:h.state.extensionInstanceId,baseBuildId:prep.baseBuildId,buildLog,buildLogSha256:sha(await readFile(buildLog)),fixturePath,fixtureSha256:sha(await readFile(fixturePath)),candidateInstalled:false,liveCandidateVerified:false,fullGoalComplete:false,publicInterfaceMocks:true,httpBridgeMocks:true,scope:'Cumulative local source/build/archive and actual Java dispatcher fixtures through SDK HTTP mock bridge. Explicit bounded registry/failed-value coverage; not complete bwproject serialization, cross-page atomicity or current native candidate proof.'};
await writeFile(join(root,'docs/SESSION_SNAPSHOT_CANDIDATE_VERIFICATION.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({status:report.status,buildId:build.buildId,nodeTests:337,javaTestClasses:27,snapshotChecks:107,tools:72,examples:90,archiveBytes:bytes.length,liveCandidateVerified:false}));
