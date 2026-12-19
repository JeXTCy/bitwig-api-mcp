// New offline files only. Never launch a host, DAW, provider or installer.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {readRuntimeBinding,verifyRuntimeFiles,regularBytes,digest} from '../drafts/launcher-four-note-manual-install-20261021/execution/files.mjs';
const root=resolve(import.meta.dirname,'..'),old=resolve(root,'drafts/launcher-four-note-manual-install-20261021');
const own=resolve(root,'drafts/launcher-four-note-context-runtime-20261021');
const previous='659c7b8a8521da223d12d35609a99be75b4da7ec9314d9f76f7c99eb83a809cd';
const context=await readRuntimeBinding(previous);await verifyRuntimeFiles(context,{installed:true});
const phase=await readFile(resolve(old,'execution/NATIVE_PHASES.jsonl'),'utf8');
assert.equal(JSON.parse(phase.trim().split('\n').at(-1)).record.type,'held');
const relay=JSON.parse(await readFile(resolve(root,'drafts/four-note-context-relay-20261021/WORKFLOW_OFFLINE_VERIFIED.v2.json'),'utf8'));
assert.equal(relay.tests,75);assert.equal(relay.failed,0);assert.equal(relay.nativeRequests,0);
for(const f of relay.sourceFiles)assert.equal(digest(await regularBytes(resolve(root,'drafts/four-note-context-relay-20261021',f.file))),f.sha256);
await mkdir(own);const copied=[];
async function copyMjs(dir,relative=''){
 await mkdir(resolve(own,relative),{recursive:true});
 for(const entry of await readdir(dir,{withFileTypes:true})){
  if(entry.name==='offline-binding-550d2bef')continue;
  const name=relative?relative+'/'+entry.name:entry.name;
  if(entry.isDirectory())await copyMjs(resolve(dir,entry.name),name);
  else if(entry.name.endsWith('.mjs')&&!['manual-install-readback.mjs','model-one-stage.mjs','readiness.mjs','files.mjs'].includes(entry.name)){
   const original=await regularBytes(resolve(old,name));let text=original.toString('utf8');
   text=text.replaceAll('four-note-manual-transition-20261021','four-note-context-transition-20261021')
    .replaceAll('FOUR_NOTE_MANUAL_NATIVE_20261021','FOUR_NOTE_CONTEXT_NATIVE_20261021')
    .replaceAll('opencode-four-note-manual-20261021','opencode-four-note-context-20261021')
    .replaceAll('DIRECT_HUMAN_APPROVAL.v2.json','DIRECT_HUMAN_APPROVAL.json');
   await writeFile(resolve(own,name),text,{flag:'wx'});copied.push({file:name,originalSha256:digest(original),sha256:digest(Buffer.from(text))});
  }
 }
}
for(const file of ['candidate-node.mjs','native-call-contract.mjs','wait-created-track-count.mjs']){
 const bytes=await regularBytes(resolve(old,file));await writeFile(resolve(own,file),bytes,{flag:'wx'});copied.push({file,originalSha256:digest(bytes),sha256:digest(bytes)});
}
await copyMjs(resolve(old,'runtime'),'runtime');await copyMjs(resolve(old,'execution'),'execution');
const projectName='MCP TEST Four Notes Context 20261021',directory=resolve(root,'logs/four-note-context-transition-20261021',projectName);
await mkdir(directory,{recursive:true});const targetFile=resolve(directory,projectName+'.bwproject');
const baseline=await regularBytes(context.review.baseline.file);assert.equal(digest(baseline),context.review.baseline.sha256);
await writeFile(targetFile,baseline,{flag:'wx'});assert.equal(digest(await regularBytes(targetFile)),context.review.baseline.sha256);
const staging={timestamp:new Date().toISOString(),previousHeldBinding:previous,nativeActionsAllowed:false,approvalGranted:false,
 previousHostPid:105712,previousBitwigPid:62112,previousHostEnd:'UNKNOWN',previousBitwigEnd:'UNKNOWN',
 sourceBaseline:context.review.baseline.file,targetFile,projectName,baselineSha256:digest(baseline),copied,
 runtimeIncomplete:true,nativeRequests:0,providerInferenceRequests:0};
await writeFile(resolve(own,'STAGING.json'),JSON.stringify(staging,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({newRuntime:own,copiedMjs:copied.length,baselineSha256:staging.baselineSha256,runtimeIncomplete:true,nativeRequests:0}));
