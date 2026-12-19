import assert from 'node:assert/strict';
import {readFile,writeFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const prep=await json(join(root,'docs/SEND_GETTER_CANDIDATE_PREPARATION.json'));
const release=await json(join(root,'docs/CURRENT_RELEASE.json')),directory=prep.directory;
assert.equal(sha(await readFile(join(root,'docs/CURRENT_RELEASE.json'))),prep.baseManifestSha256);
assert.equal(release.buildId,prep.baseBuildId);assert.equal(sha(await readFile(release.archive)),prep.baseArchiveSha256);
assert.equal(sha(await readFile(release.extensionDestination)),prep.baseArchiveSha256);
execFileSync(process.execPath,[join(directory,'scripts/verify-source.mjs')],{stdio:'pipe'});
const build=await json(join(directory,'build-info.json')),source=await json(join(directory,'docs/SOURCE_VERIFICATION.json'));
assert.equal(source.status,'SOURCE_HASH_PASS');assert.equal(source.filesPlusDependencyLock,118);
assert.equal(source.buildId,build.buildId);assert.notEqual(build.buildId,release.buildId);
assert.equal(sha(await readFile(join(directory,'package-lock.json'))),release.dependencyLockSha256);
const base=await import(pathToFileURL(join(prep.baseDirectory,'src/server.mjs'))),candidate=await import(pathToFileURL(join(directory,'src/server.mjs')));
const bz=(await import(pathToFileURL(join(prep.baseDirectory,'node_modules/zod/index.js')))).z;
const cz=(await import(pathToFileURL(join(directory,'node_modules/zod/index.js')))).z;
const contract=(d,z)=>({name:d.name,readOnly:d.readOnly,destructive:d.destructive,schema:z.toJSONSchema(z.object(d.schema),{unrepresentable:'any'})});
assert.equal(base.definitions.length,72);assert.equal(candidate.definitions.length,72);
for(const d of base.definitions){const n=candidate.definitions.find(c=>c.name===d.name);assert.ok(n);assert.deepEqual(contract(n,cz),contract(d,bz),d.name);if(d.name!=='bitwig_get_send_bank')assert.equal(n.description,d.description);else{assert.notEqual(n.description,d.description);assert.match(n.description,/normalizedObserverReady/);}}
const examples=async p=>[...(await readFile(p,'utf8')).matchAll(/```json\n([\s\S]*?)\n```/g)].map(m=>JSON.parse(m[1]));
const previous=await examples(join(prep.baseDirectory,'docs/EXAMPLES.md')),next=await examples(join(directory,'docs/EXAMPLES.md'));
assert.equal(next.length,88);assert.deepEqual(next,previous);
for(const e of next){const d=candidate.definitions.find(d=>d.name===e.params.name);assert.ok(d);assert.equal(cz.object(d.schema).safeParse(e.params.arguments).success,true);}
const allowed=new Set(['src/server.mjs','extension/src/main/java/de/jextcy/bitwigmcp/SendBankState.java','extension/src/test/java/de/jextcy/bitwigmcp/SendBankStateTest.java','test/send-bank-http.test.mjs']),changed=[];
async function walk(b,c,prefix){const be=await readdir(b,{withFileTypes:true}),ce=await readdir(c,{withFileTypes:true});assert.deepEqual(be.map(e=>e.name).sort(),ce.map(e=>e.name).sort());for(const e of be){const p=prefix+e.name;if(e.isDirectory())await walk(join(b,e.name),join(c,e.name),p+'/');else if(sha(await readFile(join(b,e.name)))!==sha(await readFile(join(c,e.name)))){assert.ok(allowed.has(p),p);changed.push(p);}}}
for(const n of ['src','extension','test','scripts'])await walk(join(prep.baseDirectory,n),join(directory,n),n+'/');
assert.equal(changed.length,4);
const testLog=join(directory,'logs/send-getter-build.log'),log=await readFile(testLog,'utf8');
for(const s of ['tests 333','pass 333','fail 0','SendBankStateTest PASS checks=106 receipts=8 mutations=0','"tools":72,"examples":88','"status":"CANDIDATE_SYNTAX_PASS","modules":99','"status":"SOURCE_HASH_PASS"'])assert.ok(log.includes(s),s);
const javaTestClasses=['SendBankStateTest',...(await json(join(root,'docs/RESET_CANDIDATE_BUILD_VERIFICATION.json'))).javaTestClasses];
assert.equal(javaTestClasses.length,26);for(const name of javaTestClasses)assert.ok(log.includes(name+' PASS'),name);
const fixturePath=join(directory,'docs/send-bank-fixtures.json'),fixtures=await json(fixturePath);assert.equal(fixtures.length,8);
for(const f of fixtures){assert.equal(f.result.executed,false);if(f.result.success){assert.equal(f.result.verified,true);assert.equal(f.result.data.atomic,false);assert.equal(f.result.data.laterControllerTickReadback,false);}else assert.equal(f.result.verified,false);}
const zero=fixtures.find(f=>f.label==='getterWithoutInitialObserver').result.data.items[0];
assert.equal(zero.normalized,0);assert.equal(zero.observedRevision,0);assert.equal(zero.normalizedObserverReady,false);
assert.equal(fixtures.find(f=>f.label==='silentGetterChange').result.error.code,'STALE_TARGET');
const apiRoot='C:/Program Files/Bitwig Studio/resources/doc/control-surface/api/com/bitwig/extension/controller/api',primaryApiEvidence=[];
for(const name of ['Value','DoubleValue','RangedValue','Parameter']){const path=join(apiRoot,name+'.html'),bytes=await readFile(path);primaryApiEvidence.push({path,sha256:sha(bytes)});}
const valueDoc=await readFile(join(apiRoot,'Value.html'),'utf8');assert.match(valueDoc,/Adding an observer to a value will automatically mark this value as interested/);
const archive=join(directory,'dist/Bitwig-API-MCP.bwextension'),archiveBytes=await readFile(archive);
const h=await fetch(new URL('/health',release.endpoint),{signal:AbortSignal.timeout(5000)});assert.equal(h.status,200);const health=await h.json();
assert.equal(health.bitwigConnected,true);assert.equal(health.buildMatches,true);assert.equal(health.state.buildId,release.buildId);
const report={timestamp:new Date().toISOString(),status:'SEND_GETTER_CANDIDATE_LOCAL_BUILD_CONTRACT_PASS',directory,buildId:build.buildId,archive,archiveSha256:sha(archiveBytes),archiveBytes:archiveBytes.length,sourceFilesPlusLock:118,syntaxModules:99,nodeTests:333,javaTestClasses,sendJavaChecks:106,javaExecuteReceipts:8,sdkHttpFixtureRoundtrips:16,tools:72,examples:88,toolSchemasPreserved:72,exampleBodiesPreserved:88,descriptionChanges:['bitwig_get_send_bank'],changedSources:changed,dependencyLockUnchanged:true,currentManifestUnchanged:true,installedReleaseStillBase:true,activeNativeBuildId:health.state.buildId,activeExtensionInstanceId:health.state.extensionInstanceId,baseBuildId:prep.baseBuildId,baseArchiveSha256:prep.baseArchiveSha256,testLog,testLogSha256:sha(await readFile(testLog)),fixturePath,fixtureSha256:sha(await readFile(fixturePath)),primaryApiEvidence,candidateInstalled:false,liveCandidateVerified:false,fullGoalComplete:false,publicInterfaceMocks:true,httpBridgeMocks:true,scope:'Compiled candidate and local HTTP fixtures; actual active native host still runs the preserved base. Same-controller-thread public getter read consistency, not an atomic snapshot or later-tick callback proof.'};
await writeFile(join(root,'docs/SEND_GETTER_CANDIDATE_VERIFICATION.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({status:report.status,buildId:report.buildId,archiveBytes:report.archiveBytes,archiveSha256:report.archiveSha256,nodeTests:333,javaTestClasses:26,sendChecks:106,changedSources:changed,liveCandidateVerified:false}));
