// Integrate one confirmed bug group into a separate candidate. Files only.
import {readFile,writeFile,readdir,mkdir,copyFile,symlink,lstat,realpath} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {checkA1PreparedFiles} from './a1-native-file-checks-20261019.mjs';
const root=resolve(import.meta.dirname,'..'),base=resolve(root,'builds/project-save-integration-workspace-20261019'),target=resolve(root,'builds/note-reader-integration-workspace-20261019');
const hash=b=>createHash('sha256').update(b).digest('hex'),read=p=>readFile(resolve(root,p),'utf8');
const plan=JSON.parse(await read('docs/A1_NATIVE_G0_G7_PREPARED_PLAN_20261019.json'));assert.equal(plan.executable,false);assert.equal(plan.holdResolution.authorized,false);await checkA1PreparedFiles(plan);
const patch=JSON.parse(await read('docs/NOTE_READ_TERMINAL_BUNDLE_OFFLINE_VERIFIED_20261019.json'));for(const f of patch.sources)assert.equal(hash(await readFile(resolve(root,f.path))),f.sha256,f.path);
await mkdir(target); // Never overwrite an existing workspace.
const copied=[];
async function copy(path){const bytes=await readFile(resolve(base,path));await mkdir(dirname(resolve(target,path)),{recursive:true});await copyFile(resolve(base,path),resolve(target,path));assert.equal(hash(await readFile(resolve(target,path))),hash(bytes));copied.push({path,sha256:hash(bytes)});}
async function walk(dir){for(const f of await readdir(resolve(base,dir),{withFileTypes:true})){const path=join(dir,f.name);if(f.isDirectory())await walk(path);else if(f.isFile())await copy(path);else throw Error('UNEXPECTED_SOURCE_LINK');}}
for(const dir of ['src','extension','test','scripts','docs'])await walk(dir);
for(const path of ['package.json','package-lock.json','build-info.json','build.ps1','build-offline-save.ps1'])await copy(path);
const dependencies=resolve(root,'release-candidates/note-preflight-evidence-20261010/node_modules');assert.equal((await lstat(dependencies)).isDirectory(),true);assert.equal((await realpath(dependencies)).toLowerCase(),dependencies.toLowerCase());await symlink(dependencies,resolve(target,'node_modules'),'junction');
await mkdir(resolve(target,'build'));const gson=resolve(base,'build/gson-2.13.2.jar');await copyFile(gson,resolve(target,'build/gson-2.13.2.jar'));assert.equal(hash(await readFile(gson)),hash(await readFile(resolve(target,'build/gson-2.13.2.jar'))));
const put=(p,t)=>writeFile(resolve(target,p),t);
await put('extension/src/main/java/de/jextcy/bitwigmcp/NoteGridScopes.java',await read('drafts/note-read-terminal-bundle-20261019/NoteGridScopes.java'));
for(const [folder,name]of [['note-read-failure-20261019','NoteReadFailureTest.java'],['note-read-terminal-bundle-20261019','NoteReadTerminalScopeTest.java']])await put('extension/src/test/java/de/jextcy/bitwigmcp/'+name,await read('drafts/'+folder+'/'+name));
await put('docs/note-reader-prior-stale-fixtures.json',await read('docs/NOTE_READ_TERMINAL_BASELINE_FIXTURES_20261019.json'));
// Reuse exactly the existing pure guard implementation, without old release CLI.
const guard=await read('scripts/check-controlled-host-entry-20261019.mjs'),from=guard.indexOf('export async function withOfflineHostImportGuards('),to=guard.indexOf('\nexport async function checkControlledHostEntry(',from);assert.ok(from>=0&&to>from);
await mkdir(resolve(target,'test/helpers'),{recursive:true});await put('test/helpers/offline-host-guards.mjs',`import assert from 'node:assert/strict';\nimport {syncBuiltinESMExports} from 'node:module';\nimport net from 'node:net';\nimport http from 'node:http';\nimport https from 'node:https';\nimport dgram from 'node:dgram';\nimport childProcess from 'node:child_process';\n`+guard.slice(from,to)+'\n');
let sdk=await read('checks/note-read-terminal-sdk-20261019.test.mjs');
sdk=sdk.replaceAll("'../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js'","'@modelcontextprotocol/sdk/client/index.js'").replaceAll("'../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/inMemory.js'","'@modelcontextprotocol/sdk/inMemory.js'").replaceAll("'../scripts/check-controlled-host-entry-20261019.mjs'","'./helpers/offline-host-guards.mjs'").replaceAll("'../builds/project-save-integration-workspace-20261019/src/server.mjs'","'../src/server.mjs'");
const old="const before=await load('NOTE_READ_TERMINAL_BASELINE_FIXTURES_20261019.json'),after=await load('NOTE_READ_TERMINAL_FIXED_SEALED_FIXTURES_20261019.json');\nconst getters=await load('NOTE_READ_TERMINAL_GETTER_SEALED_FIXTURES_20261019.json');";
assert.equal(sdk.split(old).length,2);sdk=sdk.replace(old,`const runtime=await load('note-reader-test-runtime.json');
const before=await load('note-reader-prior-stale-fixtures.json');
const after=JSON.parse(await readFile(runtime.fixtureDirectory+'/terminal.json','utf8'));
const getters=JSON.parse(await readFile(runtime.fixtureDirectory+'/getter.json','utf8'));`);
await put('test/note-reader-terminal-safety.test.mjs',sdk);
let build=await readFile(resolve(base,'build-offline-save.ps1'),'utf8');const anchor="  $gson=Join-Path $taskBuild 'gson-2.13.2.jar'";assert.equal(build.split(anchor).length,2);
build=build.replace(anchor,`  $noteRun=Join-Path $PSScriptRoot ('docs/note-reader-fixtures-'+[guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $noteRun | Out-Null
  & (Join-Path $JdkHome 'bin\\java.exe') -classpath ($testClasses+';'+$classes+';'+$cp) de.jextcy.bitwigmcp.NoteReadFailureTest fixed (Join-Path $noteRun 'getter.json')
  if($LASTEXITCODE){throw 'NoteReadFailureTest failed'}
  & (Join-Path $JdkHome 'bin\\java.exe') -classpath ($testClasses+';'+$classes+';'+$cp) de.jextcy.bitwigmcp.NoteReadTerminalScopeTest fixed (Join-Path $noteRun 'terminal.json')
  if($LASTEXITCODE){throw 'NoteReadTerminalScopeTest failed'}
  [IO.File]::WriteAllText((Join-Path $PSScriptRoot 'docs/note-reader-test-runtime.json'),([ordered]@{java=(Join-Path $JdkHome 'bin\\java.exe');classpath=($testClasses+';'+$classes+';'+$cp);fixtureDirectory=$noteRun} | ConvertTo-Json),[Text.UTF8Encoding]::new($false))
${anchor}`);
await put('build-offline-note-read.ps1',build);
const proof={timestamp:new Date().toISOString(),status:'CONFIRMED_NOTE_READER_BUNDLE_INTEGRATED_FULL_BUILD_PENDING',path:target,baseline:base,baselineBuildId:plan.candidateBuildId,filesCopied:copied.length,copiedFiles:copied,patchSourceProof:'docs/NOTE_READ_TERMINAL_BUNDLE_OFFLINE_VERIFIED_20261019.json',newJavaTestMains:2,newSdkTests:19,defaultToolCount:191,optionalSaveToolCount:1,dependencyMode:'Verified existing local dependency junction; never npm ci or recursive remove through this junction',nativeActions:0,installed:false,fullGoalComplete:false};
await writeFile(resolve(root,'docs/NOTE_READER_RELEASE_WORKSPACE_PREPARED_20261019.json'),JSON.stringify(proof,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:proof.status,path:target,filesCopied:copied.length}));
