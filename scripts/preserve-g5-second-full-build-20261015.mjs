import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import {join,resolve,relative} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,'')),sha=b=>createHash('sha256').update(b).digest('hex');
const pre=await json('docs/G5_BUNDLED_PREBUILD_CHECKPOINT_20261015.json'),terminal=await json('docs/G5_SECOND_BUILD_TERMINAL_20261015.json');
assert.equal(terminal.sessionId,85376);assert.equal(terminal.exitCode,1);
const root=resolve('release-candidates/note-preflight-evidence-20261010'),destination=resolve('builds/g5-second-full-build-midi-fixture-failure-20261015');
const logPath='logs/g5-bundled-full-build-contract-corrected-20261015.log',log=await readFile(logPath,'utf8');
const count=k=>Number(log.match(new RegExp('ℹ '+k+' (\\d+)'))?.[1]);
assert.equal(count('tests'),3459);assert.ok(count('fail')>0);assert.equal(count('cancelled'),0);
assert.match(log,/SDK MIDI file stateless selection dry/);
for(const f of pre.sourceFiles)assert.equal(sha(await readFile(f.path)),f.sha256);
await mkdir(destination);const files=[],inputs=new Map();
function add(path,target){inputs.set(resolve(path),target);}
for(const f of pre.sourceFiles)add(f.path,relative(root,f.path));
for(const path of ['package-lock.json','build-info.json','build.ps1','dist/Bitwig-API-MCP.bwextension'])add(join(root,path),path);
async function tree(dir){for(const e of await readdir(dir,{withFileTypes:true})){const p=join(dir,e.name);if(e.isDirectory())await tree(p);else add(p,relative(root,p));}}
await tree(join(root,'test'));
for(const e of await readdir(join(root,'docs')))if(e.startsWith('midi-file-')&&e.endsWith('.json'))add(join(root,'docs',e),join('docs',e));
const runtime=await json(join(root,'docs/midi-file-runtime.json'));
for(const dir of runtime.classpath.split(';').filter(p=>p.startsWith(join(root,'build'))))await tree(dir);
for(const path of [logPath,'docs/G5_BUNDLED_PREBUILD_CHECKPOINT_20261015.json','docs/G5_SECOND_BUILD_TERMINAL_20261015.json','docs/G5_CONTRACT_CORRECTION_CHECKPOINT_20261015.json','docs/G5_SECOND_BUILD_OBSERVED_FAILURE_CHECKPOINT_20261015.json'])add(path,join('evidence',path));
for(const [path,target]of inputs){const bytes=await readFile(path),backup=join(destination,target);assert.ok(backup.startsWith(destination+'\\'));await mkdir(join(backup,'..'),{recursive:true});await writeFile(backup,bytes,{flag:'wx'});assert.equal(sha(await readFile(backup)),sha(bytes));files.push({path,backup,sha256:sha(bytes)});}
const report={timestamp:new Date().toISOString(),status:'SECOND_G5_FAILED_FULL_BUILD_ALL_SOURCE_TEST_BINARY_MIDI_EVIDENCE_HASH_PRESERVED',buildId:pre.candidateSourceHash,terminal,destination,files,sourceFiles:pre.sourceFiles.length,nodeTests:count('tests'),pass:count('pass'),fail:count('fail'),cancelled:count('cancelled'),failedCases:[...log.matchAll(/^✖ (.+)$/gm)].map(m=>m[1]),nativeInstallAttempted:false,fullGoalComplete:false,secondBrainSynced:false};
await writeFile('docs/G5_SECOND_BUILD_FAILURE_SNAPSHOT_20261015.json',JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:report.status,files:files.length,nodeTests:report.nodeTests,pass:report.pass,fail:report.fail,failedCases:report.failedCases}));
