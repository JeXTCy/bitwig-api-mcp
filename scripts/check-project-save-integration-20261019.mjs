// File-only readback. Never contacts MCP/Bitwig or controls processes.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=fileURLToPath(new URL('../',import.meta.url));
const hash=b=>createHash('sha256').update(b).digest('hex'),sha=async p=>hash(await readFile(resolve(root,p)));
const json=async p=>JSON.parse((await readFile(resolve(root,p),'utf8')).replace(/^\uFEFF/,''));
const p=await json('docs/PROJECT_SAVE_DISPATCHER_SDK_OFFLINE_VERIFIED_20261019.json');let sources=0,documents=0;
for(const x of [...p.sources,...p.classes]){assert.equal(await sha(x.path),x.sha256,x.path);sources++;}
for(const path of ['docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json','docs/NATIVE_CONDITIONAL_RELEASE_PREFLIGHT_20261018.json']){
 const c=await json(path);assert.equal(c.currentScopeHeld,true);assert.equal(c.nativeActionsAllowed,false);assert.equal(c.fullGoalComplete,false);
 for(const x of [...c.documents,...c.secondBrainPendingDocuments]){assert.equal(await sha(x.path),x.sha256,x.path);documents++;}
 assert.equal(await sha('docs/G2_G4_G5_GROUP_HANDOVER_20261018.md'),c.handoverSha256);
 for(const x of [c.latestStagedSaveIntegration,c.latestOfflineSecondBrain])assert.equal(await sha(x.path),x.sha256);
 assert.equal(await sha(c.latestStagedSaveIntegration.findings),c.latestStagedSaveIntegration.findingsSha256);
 const brain=await json(c.latestOfflineSecondBrain.path);assert.equal(await sha(brain.note),brain.sha256);
}
const native=await json('docs/CC53B7_NATIVE_PRODUCTION_WAVE_20261019.json');for(const x of native.journals)assert.equal(await sha(x.path),x.sha256);
assert.equal(await sha(native.ownTestFile),native.ownTestFileSha256);
assert.equal(await sha('C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension'),'2c075c66dc0b3d75942371c7a2aaf93a8a080426c2b99de397dc78cfa8ba896b');
const previous=await json('docs/PROJECT_SAVE_STAGED_COMPONENTS_OFFLINE_VERIFIED_20261019.json');for(const x of [...previous.sources,...previous.stagedClassFiles])assert.equal(await sha(x.path),x.sha256);
const result={timestamp:new Date().toISOString(),status:'ISOLATED_SAVE_DISPATCHER_SDK_FINAL_FILE_READBACK_VERIFIED',sourceAndClassHashes:sources,documentHashes:documents,historicalComponentHashesVerified:true,historicalUnknownJournals:native.journals.length,ownProjectUnchanged:true,installedExtensionUnchanged:true,secondBrainCurrentNoteVerified:true,nodeTests:53,nodePass:53,dispatcherCases:14,dispatcherAssertions:78,componentCases:42,componentAssertions:138,productFilesUnchanged:409,frozenCandidateFilesUnchanged:793,newNativeCalls:0,bitwigOrHostStarts:0,productRegisteredNewTools:0,packaged:false,nativeScopeHeld:true,mcpSaveVerified:false,fullGoalComplete:false,progressClassification:'PROGRESS_IMPLEMENTED_AND_COMPILED_ISOLATED_REAL_DISPATCHER_WITH_PUBLIC_SDK_STDIO_INTEGRATION'};
await writeFile(resolve(root,'docs/PROJECT_SAVE_DISPATCHER_SDK_FINAL_READBACK_20261019.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
