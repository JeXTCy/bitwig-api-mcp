import assert from 'node:assert/strict';
import {readFile,writeFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const prep=await json(join(root,'docs/SEND_BANK_CANDIDATE_PREPARATION.json')),release=await json(join(root,'docs/CURRENT_RELEASE.json')),directory=prep.directory;
assert.equal(sha(await readFile(join(root,'docs/CURRENT_RELEASE.json'))),prep.baseManifestSha256);
assert.equal(release.buildId,prep.baseBuildId);assert.equal(sha(await readFile(release.archive)),prep.baseArchiveSha256);assert.equal(sha(await readFile(release.extensionDestination)),prep.baseArchiveSha256);
execFileSync(process.execPath,[join(directory,'scripts/verify-source.mjs')],{stdio:'pipe'});
const build=await json(join(directory,'build-info.json')),source=await json(join(directory,'docs/SOURCE_VERIFICATION.json'));
assert.equal(source.status,'SOURCE_HASH_PASS');assert.equal(source.filesPlusDependencyLock,118);assert.equal(source.buildId,build.buildId);assert.notEqual(build.buildId,release.buildId);
assert.equal(sha(await readFile(join(directory,'package-lock.json'))),release.dependencyLockSha256);
const base=await import(pathToFileURL(join(prep.baseDirectory,'src/server.mjs'))),candidate=await import(pathToFileURL(join(directory,'src/server.mjs')));
const bz=(await import(pathToFileURL(join(prep.baseDirectory,'node_modules/zod/index.js')))).z,cz=(await import(pathToFileURL(join(directory,'node_modules/zod/index.js')))).z;
const contract=(d,z)=>({name:d.name,description:d.description,readOnly:d.readOnly,destructive:d.destructive,schema:z.toJSONSchema(z.object(d.schema),{unrepresentable:'any'})});
assert.equal(base.definitions.length,71);assert.equal(candidate.definitions.length,72);
for(const d of base.definitions){const current=candidate.definitions.find(c=>c.name===d.name);assert.ok(current);assert.deepEqual(contract(current,cz),contract(d,bz),d.name);}
const examples=async p=>[...(await readFile(p,'utf8')).matchAll(/```json\n([\s\S]*?)\n```/g)].map(m=>JSON.parse(m[1]));
const old=await examples(join(prep.baseDirectory,'docs/EXAMPLES.md')),next=await examples(join(directory,'docs/EXAMPLES.md'));
assert.equal(old.length,86);assert.equal(next.length,88);assert.deepEqual(next.slice(0,86),old);
for(const e of next){const d=candidate.definitions.find(d=>d.name===e.params.name);assert.ok(d);assert.equal(cz.object(d.schema).safeParse(e.params.arguments).success,true);}
const changed=[],added=[],allow=new Set(['src/server.mjs','scripts/docs.mjs','extension/src/main/java/de/jextcy/bitwigmcp/Extension.java','test/error-contract-http.test.mjs','test/note-transform-integration.test.mjs']);
async function walk(basePath,candidatePath,prefix=''){
 for(const e of await readdir(basePath,{withFileTypes:true})){const p=prefix+e.name,b=join(basePath,e.name),c=join(candidatePath,e.name);if(e.isDirectory())await walk(b,c,p+'/');else if(sha(await readFile(b))!==sha(await readFile(c))){changed.push(p);assert.ok(allow.has(p),'Unexpected previous source edit: '+p);}}
 for(const e of await readdir(candidatePath,{withFileTypes:true})){const p=prefix+e.name;try{await readFile(join(basePath,e.name));}catch(error){if(error.code==='ENOENT'&&e.isFile())added.push(p);}}
}
for(const n of ['src','extension','test','scripts'])await walk(join(prep.baseDirectory,n),join(directory,n),n+'/');
const logPath=join(directory,'logs/send-bank-candidate-build.log'),log=await readFile(logPath,'utf8');
for(const s of ['tests 333','pass 333','fail 0','SendBankStateTest PASS checks=76 receipts=6 mutations=0','"tools":72,"examples":88','"status":"CANDIDATE_SYNTAX_PASS","modules":98','"status":"SOURCE_HASH_PASS"'])assert.ok(log.includes(s),s);
const priorBuild=await json(join(root,'docs/RESET_CANDIDATE_BUILD_VERIFICATION.json'));
const nativeSources=['SendBankStateTest',...priorBuild.javaTestClasses];
for(const name of nativeSources)assert.ok(log.includes(name+' PASS'),name);
assert.equal(nativeSources.length,26);
const archive=join(directory,'dist/Bitwig-API-MCP.bwextension'),fixturesPath=join(directory,'docs/send-bank-fixtures.json'),fixtures=await json(fixturesPath);assert.equal(fixtures.length,6);
for(const f of fixtures){assert.equal(f.result.executed,false);if(f.result.success){assert.equal(f.result.verified,true);assert.equal(f.result.data.routingMatrixComplete,false);}else assert.equal(f.result.verified,false);}
const report={timestamp:new Date().toISOString(),status:'SEND_BANK_CANDIDATE_LOCAL_BUILD_PARITY_PASS',directory,buildId:build.buildId,archive,archiveSha256:sha(await readFile(archive)),archiveBytes:(await readFile(archive)).length,sourceFilesPlusLock:118,syntaxModules:98,nodeTests:333,javaTestClasses:nativeSources,newJavaChecks:76,newNodeTests:4,nativeExecuteReceiptFixtures:6,sdkHttpReceiptRoundtrips:12,httpSchemaRejections:5,tools:72,examples:88,oldToolContractsPreserved:71,oldExampleBodiesPreserved:86,previousSourceEdits:changed,newSourceFiles:added,dependencyLockUnchanged:true,currentManifestUnchanged:true,installedReleaseStillBase:true,baseBuildId:prep.baseBuildId,baseArchiveSha256:prep.baseArchiveSha256,testLog:logPath,testLogSha256:sha(await readFile(logPath)),fixturePath:fixturesPath,fixtureSha256:sha(await readFile(fixturesPath)),candidateInstalled:false,liveCandidateVerified:false,fullGoalComplete:false,interfaceMocks:true,httpBridgeMocks:true,scope:'Compiled cumulative source and packaged archive, full local suite, actual native dispatcher fixtures through SDK HTTP bridge mocks; no native Bitwig connection, writes or complete routing target matrix.'};
await writeFile(join(root,'docs/SEND_BANK_CANDIDATE_VERIFICATION.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
