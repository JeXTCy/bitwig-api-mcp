// Offline fork only. Existing hosts, projects, archives and journals are read-only.
import assert from 'node:assert/strict';
import {mkdir,readdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {readRuntimeBinding,verifyRuntimeFiles,regularBytes,digest} from '../drafts/launcher-four-note-session-runtime-20261021/execution/files.mjs';
const root=resolve(import.meta.dirname,'..'),old=resolve(root,'drafts/launcher-four-note-session-runtime-20261021'),own=resolve(root,'drafts/launcher-four-note-post-runtime-20261021');
const parentHash='170d3cb5b85660302d1bf5f079154cd83f8b1cbfbdf24335da453e1dde0f3444',parent=await readRuntimeBinding(parentHash);await verifyRuntimeFiles(parent,{installed:true});
const fix=resolve(root,'drafts/shared-reader-post-only-20261021'),proof=JSON.parse(await readFile(resolve(fix,'OFFLINE_BINDING.json'),'utf8'));
assert.equal(proof.testsPassed,11);assert.equal(proof.failed,0);for(const f of [...proof.sourceFiles,...proof.newHeldFiles])assert.equal(digest(await regularBytes(f.path)),f.sha256);
await mkdir(own);const copied=[];
const replace=text=>text.replaceAll('launcher-four-note-session-runtime-20261021','launcher-four-note-post-runtime-20261021').replaceAll('four-note-session-transition-20261021','four-note-post-transition-20261021').replaceAll('FOUR_NOTE_SESSION_NATIVE_20261021','FOUR_NOTE_POST_NATIVE_20261021').replaceAll('opencode-four-note-session-20261021','opencode-four-note-post-20261021').replaceAll('MCP TEST Four Notes Sessions 20261021','MCP TEST Four Notes Post 20261021').replaceAll('DIRECT_USER_APPROVED_SESSION_REUSE_FOUR_NOTE_TEST_20261021','DIRECT_USER_APPROVED_POST_ONLY_FOUR_NOTE_TEST_20261021').replaceAll('FRESH_SESSION_FOUR_NOTE_DECISION_REQUIRED','FRESH_POST_FOUR_NOTE_DECISION_REQUIRED').replaceAll('session-four-note-','post-four-note-');
async function write(name,bytes){await writeFile(resolve(own,name),bytes,{flag:'wx'});copied.push(name);}
async function copyMjs(relative){await mkdir(resolve(own,relative));for(const e of await readdir(resolve(old,relative),{withFileTypes:true})){const name=relative+'/'+e.name;if(e.isDirectory()){if(!e.name.startsWith('offline-binding'))await copyMjs(name);}else if(e.name.endsWith('.mjs'))await write(name,replace((await regularBytes(resolve(old,name))).toString('utf8')));}}
for(const name of ['candidate-node.mjs','native-call-contract.mjs','wait-created-track-count.mjs'])await write(name,await regularBytes(resolve(old,name)));
await copyMjs('runtime');await copyMjs('execution');
await writeFile(resolve(own,'runtime/shared-read-channel.mjs'),await regularBytes(resolve(fix,'shared-read-channel.mjs')));
for(const name of ['readiness.mjs','host-transition.mjs']){
 const file=resolve(own,'execution',name);let text=await readFile(file,'utf8');
 const anchor=name==='readiness.mjs'?" assert.ok(witness.visibleProjectTabs.includes(context.review.transition.heldProjectName),'HELD_TEST_TAB_MUST_REMAIN_OPEN');":" const daws=os.processes.filter(p=>p.name==='BitwigStudioApp.exe');";
 assert.equal(text.split(anchor).length,2);
 const checks=" const requiredHeld=context.review.transition.heldProjectNames;assert.ok(Array.isArray(requiredHeld)&&requiredHeld.length===3&&new Set(requiredHeld).size===3,'THREE_REVIEWED_HELD_TABS_REQUIRED');for(let i=0;i<requiredHeld.length;i++)assert.ok(Object.hasOwn(requiredHeld,i)&&/^MCP TEST [^\\r\\n]{1,200}$/.test(requiredHeld[i])&&witness.visibleProjectTabs.includes(requiredHeld[i]),'ALL_HELD_TEST_TABS_MUST_REMAIN_OPEN');\n";
 text=text.replace(anchor,checks+anchor);if(name==='readiness.mjs')text=text.replace('[105712,62112,context.review.transition.host.pid]','[105712,62112,16428,context.review.transition.host.pid]');
 await writeFile(file,text);
}
const projectName='MCP TEST Four Notes Post 20261021',directory=resolve(root,'logs/four-note-post-transition-20261021',projectName);
await mkdir(directory,{recursive:true});const targetFile=resolve(directory,projectName+'.bwproject'),baseline=await regularBytes(parent.review.baseline.sourcePreservedFile);assert.equal(digest(baseline),parent.review.baseline.sha256);await writeFile(targetFile,baseline,{flag:'wx'});
await write('STAGING.json',JSON.stringify({timestamp:new Date().toISOString(),previousHeldBinding:parentHash,sourceBaseline:parent.review.baseline.sourcePreservedFile,targetFile,projectName,baselineSha256:digest(baseline),copied,runtimeIncomplete:true,nativeActionsAllowed:false,approvalGranted:false,nativeRequests:0,providerRequests:0,agentHostStops:0,bitwigActions:0,extensionInstallations:0},null,2)+'\n');
console.log(JSON.stringify({copied:copied.length,newRuntime:own,baselineSha256:digest(baseline),nativeRequests:0,hostStops:0,runtimeIncomplete:true}));
