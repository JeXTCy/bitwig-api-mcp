import assert from 'node:assert/strict';
import {readFile,writeFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const prep=await json(join(root,'docs/BROWSER_BUDGET_CANDIDATE_PREPARATION.json')),release=await json(join(root,'docs/CURRENT_RELEASE.json')),directory=prep.directory;
assert.equal(sha(await readFile(join(root,'docs/CURRENT_RELEASE.json'))),prep.baseManifestSha256);assert.equal(release.buildId,prep.baseBuildId);
assert.equal(sha(await readFile(release.extensionDestination)),prep.baseArchiveSha256);assert.equal(sha(await readFile(release.archive)),prep.baseArchiveSha256);
execFileSync(process.execPath,[join(directory,'scripts/verify-source.mjs')],{stdio:'pipe'});
const source=await json(join(directory,'docs/SOURCE_VERIFICATION.json')),build=await json(join(directory,'build-info.json'));
assert.equal(source.status,'SOURCE_HASH_PASS');assert.equal(source.buildId,build.buildId);assert.equal(source.filesPlusDependencyLock,121);assert.notEqual(build.buildId,release.buildId);
assert.equal(sha(await readFile(join(directory,'package-lock.json'))),release.dependencyLockSha256);
const base=await import(pathToFileURL(join(prep.baseDirectory,'src/server.mjs'))),candidate=await import(pathToFileURL(join(directory,'src/server.mjs')));
const bz=(await import(pathToFileURL(join(prep.baseDirectory,'node_modules/zod/index.js')))).z,cz=(await import(pathToFileURL(join(directory,'node_modules/zod/index.js')))).z;
const contract=(d,z)=>({name:d.name,description:d.description,readOnly:d.readOnly,destructive:d.destructive,schema:z.toJSONSchema(z.object(d.schema),{unrepresentable:'any'})});
assert.equal(base.definitions.length,72);assert.equal(candidate.definitions.length,72);
for(const d of base.definitions){const n=candidate.definitions.find(c=>c.name===d.name);assert.ok(n);const a=contract(d,bz),b=contract(n,cz);if(d.name==='bitwig_browser_search'){assert.match(b.description,/nextOffset/);assert.notEqual(a.description,b.description);delete a.description;delete b.description;}assert.deepEqual(b,a,d.name);}
const examples=async p=>[...(await readFile(p,'utf8')).matchAll(/```json\n([\s\S]*?)\n```/g)].map(m=>JSON.parse(m[1]));
const previous=await examples(join(prep.baseDirectory,'docs/EXAMPLES.md')),next=await examples(join(directory,'docs/EXAMPLES.md'));assert.equal(previous.length,90);assert.deepEqual(next,previous);
for(const e of next){const d=candidate.definitions.find(d=>d.name===e.params.name);assert.equal(cz.object(d.schema).safeParse(e.params.arguments).success,true);}
const changed=[],added=[],allowed=new Set(['src/server.mjs','src/error-contract-logger.mjs','scripts/smoke.mjs']),newAllowed=new Set(['src/browser-search.mjs','scripts/owned-session.mjs','test/browser-search-budget.test.mjs','test/browser-budget-http.test.mjs','test/protocol-audit-file.test.mjs']);
async function walk(b,c,prefix){const be=await readdir(b,{withFileTypes:true}),ce=await readdir(c,{withFileTypes:true});for(const e of be){const p=prefix+e.name;if(e.isDirectory())await walk(join(b,e.name),join(c,e.name),p+'/');else if(sha(await readFile(join(b,e.name)))!==sha(await readFile(join(c,e.name)))){assert.ok(allowed.has(p),p);changed.push(p);}}
 for(const e of ce.filter(e=>!be.some(b=>b.name===e.name))){const p=prefix+e.name;assert.ok(e.isFile()&&newAllowed.has(p),p);added.push(p);}}
for(const n of ['src','extension','test','scripts'])await walk(join(prep.baseDirectory,n),join(directory,n),n+'/');assert.equal(changed.length,3);assert.equal(added.length,5);
assert.equal(sha(await readFile(join(directory,'build.ps1'))),sha(await readFile(join(prep.baseDirectory,'build.ps1'))));
assert.equal(sha(await readFile(join(directory,'src/error-contract-logger.mjs'))),sha(await readFile(join(root,'drafts/protocol-audit/logger.mjs'))));
const buildLog=join(directory,'logs/browser-budget-build.log'),log=await readFile(buildLog,'utf8');
for(const s of ['tests 355','pass 355','fail 0','SessionSnapshotTest PASS checks=107 receipts=6 mutations=0','SendBankStateTest PASS checks=106 receipts=8 mutations=0','"tools":72,"examples":90','"status":"SOURCE_HASH_PASS"','real SDK HTTP preserves partial search coverage','ten actual SDK own-session DELETEs','real production protocol/session middleware writes rejected initialization'])assert.ok(log.includes(s),s);
const javaTestClasses=release.javaTestClassNames;assert.equal(javaTestClasses.length,27);for(const n of javaTestClasses)assert.ok(log.includes(n+' PASS'),n);
const archive=join(directory,'dist/Bitwig-API-MCP.bwextension'),bytes=await readFile(archive);
const h=await fetch(new URL('/health',release.endpoint)).then(r=>r.json());assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,release.buildId);assert.equal(h.pendingCommands,0);
const report={timestamp:new Date().toISOString(),status:'BROWSER_BUDGET_CANDIDATE_LOCAL_BUILD_CONTRACT_PASS',directory,buildId:build.buildId,archive,archiveSha256:sha(bytes),archiveBytes:bytes.length,sourceFilesPlusLock:121,nodeTests:355,newNodeTests:18,javaTestClasses,snapshotJavaChecks:107,tools:72,examples:90,oldToolContractsPreserved:71,allInputSchemasPreserved:72,changedDescriptions:['bitwig_browser_search'],oldExampleBodiesPreserved:90,changedSources:changed,newSources:added,buildScriptUnchanged:true,javaSourcesUnchanged:true,dependencyLockUnchanged:true,currentManifestUnchanged:true,installedReleaseStillBase:true,activeNativeBuildId:h.state.buildId,activeExtensionInstanceId:h.state.extensionInstanceId,baseBuildId:prep.baseBuildId,buildLog,buildLogSha256:sha(await readFile(buildLog)),candidateInstalled:false,liveCandidateVerified:false,fullGoalComplete:false,browserTimeBudgetMs:15000,budgetIsSoft:true,browserTimingInjectedInTests:true,realBrowserFixtureHttpRoundtrips:18,realProtocolErrorCases:3,actualOwnSessionDeleteRoundtrips:10,scope:'Lokaler kumulativer Build. Browser-Fortsetzung mit Service-/Zeit-Fixture über echtes SDK-HTTP, drei echte Protokoll-/Dateiauditpfade und zehn eigene Sitzungslöschungen. Java unverändert. Kein nativer Kandidatenbeweis und kein harter HTTP- oder Echtzeit-Deadline-Beweis.'};
await writeFile(join(root,'docs/BROWSER_BUDGET_CANDIDATE_VERIFICATION.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:report.status,buildId:build.buildId,nodeTests:355,javaTestClasses:27,snapshotChecks:107,tools:72,examples:90,archiveBytes:bytes.length,liveCandidateVerified:false}));
