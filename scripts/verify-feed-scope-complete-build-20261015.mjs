import {readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {resolve, join} from 'node:path';
import {Client} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import {InMemoryTransport} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/inMemory.js';
import {createMcp, createService} from '../release-candidates/note-preflight-evidence-20261010/src/server.mjs';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const sha=b=>createHash('sha256').update(b).digest('hex');
const terminal=await json('docs/FEED_SCOPE_REPAIRED_BUILD_TERMINAL_20261015.json');
assert.equal(terminal.sessionId,24212); assert.equal(terminal.exitCode,0);
const proof=await json('docs/FEED_SCOPE_FIX_REPAIRED_SOURCE_SDK_READBACK_20261015.json');
const archive=await json('docs/FEED_SCOPE_FIX_REPAIRED_ARCHIVE_ENTRIES_20261015.json');
const root=resolve('release-candidates/note-preflight-evidence-20261010');
const info=await json(join(root,'build-info.json'));
assert.equal(info.buildId,proof.candidateBuildId); assert.equal(info.buildId,archive.rebuilt.build.buildId);
for(const f of proof.sourceFiles) assert.equal(sha(await readFile(f.path)),f.sha256,f.path);
assert.equal(sha(await readFile(join(root,'package-lock.json'))),proof.packageLockSha256);
assert.equal(sha(await readFile(archive.rebuilt.path)),archive.rebuilt.sha256);
assert.equal(archive.javaClassesByteIdentical,true);
const logPath='logs/feed-scope-full-build-repaired-20261015.log', log=await readFile(logPath,'utf8');
const count=key=>Number(log.match(new RegExp('(?:ℹ|#) '+key+' (\\d+)'))?.[1]);
assert.equal(count('tests'),3455); assert.equal(count('pass'),3455);
assert.equal(count('fail'),0); assert.equal(count('cancelled'),0);
// Two existing runners use a colon or a checks summary instead of "Test PASS".
// The build checks the exit status of every runner before proceeding.
const javaNames=[...new Set([...log.matchAll(/^([A-Za-z0-9]+Test)(?: PASS\b|: PASS\b|: \d+ checks, \d+ dispatcher receipts, nativeVerified=false)/gm)].map(x=>x[1]))].sort();
assert.equal(javaNames.length,143);
const priorBuild=await json('docs/ENUM_LOOKUP_DIAGNOSTIC_DEVELOPMENT_SNAPSHOT_20261015.json');
assert.deepEqual(javaNames,[...priorBuild.javaTestClassNames].sort());
assert.ok(log.includes(info.buildId));
const bridge={connected:false,state:null,async call(){throw Error('OFFLINE_ONLY_NO_BITWIG');}};
const mcp=createMcp(createService(bridge));
const client=new Client({name:'complete-repaired-build-independent-contract-readback',version:'1'});
const [ct,st]=InMemoryTransport.createLinkedPair();
await mcp.connect(st); await client.connect(ct);
const tools=JSON.parse(JSON.stringify((await client.listTools()).tools));
const resources=(await client.listResources()).resources;
assert.deepEqual(tools,proof.toolContracts); assert.equal(tools.length,191); assert.equal(resources.length,2);
await client.close(); await mcp.close();
const pre=await json('docs/NATIVE_PRIORITY_PREFLIGHT_20261014.json');
const protectedFiles=pre.files.filter(f=>f.name!=='Bitwig-API-MCP.bwextension').map(f=>({path:f.path,sha256:f.sha256}));
protectedFiles.push({path:'docs/CURRENT_RELEASE.json',sha256:'7a9ccfce522ae0ffaeeec8eb71fe21ebe0e3df8b1b9b4b4f15cc26fe2e57a322'},
 {path:'release-candidates/track-bank-context-20261012-cecab52189f6/dist/Bitwig-API-MCP.bwextension',sha256:'708dbdd7a241bf238f58229a71c28d2a03a66673e3cfa4b5c79eacb37e484fa8'},
 {path:pre.backup.path??pre.backup,sha256:'4366004ec03f17938fdfdebcacc74fa87826505e85bdb52db682f064b3b9428a'},
 {path:archive.original.path,sha256:archive.original.sha256});
for(const f of protectedFiles) assert.equal(sha(await readFile(f.path)),f.sha256,f.path);
const wave=await json('docs/TEST_BATCH_WAVE1_EVIDENCE_20261015.json');
for(const f of [wave.project,wave.startup]) assert.equal(sha(await readFile(f.path)),f.sha256,f.path);
const installed='C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension';
assert.equal(sha(await readFile(installed)),proof.installedArchiveSha256);
const report={timestamp:new Date().toISOString(),status:'REPAIRED_FULL_BUILD_SOURCE_ARCHIVE_SDK_OFFLINE_READBACK_PASS',
 buildId:info.buildId,archive:archive.rebuilt.path,archiveSha256:archive.rebuilt.sha256,
 fullBuildPassed:true,terminal,log:{path:logPath,sha256:sha(Buffer.from(log))},nodeTests:3455,javaTestClasses:143,javaTestClassNames:javaNames,
 sourceFilesVerified:proof.sourceFiles.length,tools:tools.length,resources:resources.length,toolContracts:tools,
 all191PublicToolContractsUnchanged:true,javaClassesByteIdentical:true,protectedFiles,
 installed:{path:installed,buildId:proof.installedBuildId,sha256:proof.installedArchiveSha256},
 project:wave.project,startup:wave.startup,previousExtensionInstanceId:wave.extensionInstanceId,
 nativeBitwigCalls:0,nativeFixVerified:false,fullGoalComplete:false,secondBrainSynced:false};
await writeFile('docs/FEED_SCOPE_REPAIRED_BUILD_READBACK_20261015.json',JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:report.status,buildId:report.buildId,archiveSha256:report.archiveSha256,nodeTests:3455,javaTestClasses:143,tools:191,resources:2,protectedFiles:protectedFiles.length,nativeFixVerified:false}));
