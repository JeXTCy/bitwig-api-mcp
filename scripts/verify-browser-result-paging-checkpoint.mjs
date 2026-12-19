import {readFile,readdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const manifests=['BROWSER_RESULT_PAGING_RELEASE_PREPARED_20261011.json','BROWSER_FILTERS_RELEASE_PREPARED_20261011.json','BROWSER_RESULTS_RELEASE_PREPARED_20261011.json','CURSOR_DEVICE_CONTROLS_RELEASE_PREPARED_20261011.json','DRUM_PAD_CONTROL_RELEASE_PREPARED_20261011.json','DRUM_PAD_MIX_RELEASE_PREPARED_20261011.json'];
const verified=[];
for(const name of manifests){
 const m=JSON.parse(await readFile(join(root,'docs',name),'utf8')),hash=createHash('sha256');let files=0;
 async function walk(path){for(const e of(await readdir(path,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const p=join(path,e.name);if(e.isDirectory())await walk(p);else if(/\.(java|mjs|json)$/.test(e.name)){hash.update(p.slice(m.releaseDirectory.length));hash.update(await readFile(p));files++;}}}
 await walk(join(m.releaseDirectory,'src'));await walk(join(m.releaseDirectory,'extension'));hash.update(await readFile(join(m.releaseDirectory,'package-lock.json')));assert.equal(hash.digest('hex'),m.buildId);assert.equal(files+1,m.sourceFilesPlusLock);
 const archive=await readFile(m.archive);assert.equal(sha(archive),m.archiveSha256);assert.equal(archive.length,m.archiveBytes);assert.equal(sha(await readFile(m.serverEntrypoint)),m.serverEntrypointSha256);assert.equal(sha(await readFile(join(m.releaseDirectory,'package-lock.json'))),m.dependencyLockSha256);
 for(const doc of m.requiredDocuments){const b=await readFile(doc.path);assert.equal(sha(b),doc.sha256);assert.equal(b.length,doc.bytes);}
 verified.push({buildId:m.buildId,tools:m.tools,sourceFilesPlusLock:files+1,archiveSha256:m.archiveSha256,requiredDocumentsVerified:m.requiredDocuments.length});
}
const selected=JSON.parse(await readFile(join(root,'docs/CURRENT_RELEASE.json'),'utf8'));assert.equal(selected.tools,93);assert.equal(sha(await readFile(selected.extensionDestination)),selected.archiveSha256);assert.equal(sha(await readFile(selected.archive)),selected.archiveSha256);
const checkpoint=JSON.parse(await readFile(join(root,'docs/BROWSER_RESULT_PAGING_CHECKPOINT_20261011.json'),'utf8'));assert.equal(checkpoint.buildId,verified[0].buildId);assert.equal(checkpoint.tools,126);assert.equal(checkpoint.examples,164);assert.equal(checkpoint.fullGoalComplete,false);assert.equal(checkpoint.installed,false);assert.equal(checkpoint.nativeVerified,false);assert.equal(checkpoint.sourceSemanticReviews,190);assert.equal(checkpoint.remainingReferenceContracts,0);
const comparison=JSON.parse(await readFile(join(root,'docs/REFERENCE_TOOL_COMPARISON.json'),'utf8'));assert.equal(comparison.sourceReviews,190);assert.equal(comparison.rows.filter(r=>r.sourceReview).length,190);assert.ok(comparison.rows.every(r=>r.semanticParityVerified===false));
const referenceLog=await readFile(join(root,'docs/BEAT_TWIN_BROWSER_DEVICE_REFERENCE_TESTS_20261011.log'),'utf8');assert.match(referenceLog,/ℹ tests 71/);assert.match(referenceLog,/ℹ pass 71/);assert.match(referenceLog,/ℹ fail 0/);
const uniqueReferenceTests=new Set();
for(const [path,count] of [['BEAT_TWIN_REFERENCE_TESTS.log',141],['BEAT_TWIN_APPLICATION_SCENE_EXTERNAL_REFERENCE_TESTS_20261011.log',54],['BEAT_TWIN_CLIP_TRACK_BASIC_REFERENCE_TESTS_20261011.log',90]]){
 const log=await readFile(join(root,'docs',path),'utf8');assert.ok(log.includes('ℹ tests '+count));assert.ok(log.includes('ℹ pass '+count));assert.ok(log.includes('ℹ fail 0'));
 const names=[...log.matchAll(/^✔ (.+) \([\d.]+ms\)$/gm)].map(m=>m[1]);assert.equal(names.length,count);assert.equal(new Set(names).size,count);names.forEach(n=>uniqueReferenceTests.add(n));
}
assert.equal(uniqueReferenceTests.size,167);assert.equal(comparison.referenceTestsUnique,167);assert.equal(comparison.executedReferenceTestFiles.length,11);
assert.equal(comparison.allRegisteredToolContractsReviewed,true);assert.equal(comparison.fullSemanticReviewComplete,true);assert.equal(comparison.nativeSemanticParityVerified,false);assert.equal(comparison.referenceRepositoryEveryFileReviewed,false);
assert.equal(new Set(comparison.rows.map(r=>r.name)).size,190);
for(const row of comparison.rows){assert.ok(row.sourceReview?.contract.length>0);assert.ok(row.sourceReview?.ownGap.length>0);assert.equal(row.sourceReview.referenceLiveVerified,false);assert.equal(row.sourceReview.localSemanticParityVerified,false);}
const applicationSceneExternalReviews=comparison.rows.filter(r=>r.sourceReview?.reviewScope.includes('lib/ear-client.ts1..141'));assert.equal(applicationSceneExternalReviews.length,48);
for(const row of applicationSceneExternalReviews){assert.equal(row.sourceReview.referenceLiveVerified,false);assert.equal(row.sourceReview.localSemanticParityVerified,false);}
const clipTrackBasicReviews=comparison.rows.filter(r=>r.sourceReview?.reviewScope.includes('Final47')||r.sourceReview?.reviewScope.includes('basicTransport1762..1807'));assert.equal(clipTrackBasicReviews.length,47);
const scope=JSON.parse(await readFile(join(root,'docs/INFRASTRUCTURE_GOAL_REQUIREMENTS_20261011.json'),'utf8'));
assert.equal(scope.activeAttachment,'C:/Users/JeXTCy-Razer/.codex/attachments/dbe7fed8-b4e0-4fae-a387-eb1c32702e68/pasted-text-1.txt');
const attachment=await readFile(scope.activeAttachment),attachmentText=attachment.toString('utf8'),sectionHeads=[...attachmentText.matchAll(/^={10,}\r?\n(\d+)\. ([^\r\n]+)\r?\n={10,}$/gm)];
assert.equal(sha(attachment),scope.activeAttachmentSha256);assert.equal(sectionHeads.length,20);assert.equal(scope.sections.length,20);
assert.equal(scope.originalPreamble,attachmentText.slice(0,sectionHeads[0].index).trim());
for(let i=0;i<20;i++){assert.equal(scope.sections[i].section,i+1);assert.equal(scope.sections[i].title,sectionHeads[i][2]);assert.equal(scope.sections[i].sectionComplete,false);assert.equal(scope.sections[i].originalRequirementText,attachmentText.slice(sectionHeads[i].index+sectionHeads[i][0].length,sectionHeads[i+1]?.index??attachmentText.length).trim());}
assert.equal(scope.tools,126);assert.equal(scope.minimumMeaningfulTools,188);assert.equal(scope.atLeastAdditionalTools,62);assert.equal(scope.buildId,checkpoint.buildId);assert.equal(scope.fullGoalComplete,false);assert.equal(scope.olderAuditIsCurrentScope,false);assert.equal(scope.computerUseResumed,false);
const offline=JSON.parse(await readFile(join(root,'docs/BROWSER_RESULT_PAGING_OFFLINE_20261011.json'),'utf8'));assert.equal(new Set(offline.toolNames).size,126);assert.equal(new Set(offline.resourceUris).size,2);assert.equal(offline.receipts.length,1);assert.equal(offline.nativeNetworkConnectionPrevented,true);assert.equal(offline.ownTemporaryHttpServerClosed,true);assert.equal(offline.session.unresolvedRequests,0);
for(const {result:r} of offline.receipts){assert.equal(r.executed,false);assert.equal(r.executionUnknown,false);assert.equal(r.error.code,'EXTENSION_NOT_CONNECTED');}
for(const doc of ['README.md','HANDOVER.md','ROADMAP.md','CAPABILITY_MATRIX.md','MCP_TOOL_INVENTORY.md','TEST_RESULTS.md','BITWIG_API_LIMITATIONS.md','PROGRESS.md']){const text=await readFile(join(root,doc),'utf8');assert.ok(text.indexOf('browser-result-paging-current-20261011:start')<100);assert.ok(text.includes('126 eindeutige Tools, 164 Beispiele, 2 Ressourcen, 864/864 Node-Tests und 65 benannte Java-PASS-Klassen.'));assert.ok(text.includes(checkpoint.buildId));}
const vault='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub';
for(const p of ['06_Musik/Bitwig API MCP - Browser Result Paging 2026-10-11.md','99_System/Agent_Memory/Bitwig API MCP - Browser Result Paging.md','99_System/Changelog/2026-10-11 Bitwig Browser Result Paging.md','99_System/Agent_Status/AGENT_STATUS.md']){const text=await readFile(join(vault,p),'utf8');assert.ok(text.startsWith('---\n')||text.startsWith('---\r\n'));assert.ok(text.includes(p.includes('Agent_Memory')?'Callbackrevisionen':checkpoint.buildId));}
const result={date:'2026-10-11',status:'FROZEN_SOURCES_ARCHIVES_DOCUMENTS_OFFLINE_AND_VAULT_READBACK_PASS',verified,selectedTools:93,installedArchiveMatchesSelected:true,nativeLoadedBuildRechecked:false,newCandidateInstalled:false,newCandidateNativeVerified:false,fullGoalComplete:false,sourceSemanticReviews:190,remainingReferenceContracts:0,referenceBrowserDeviceSubsetTests:71,referenceTestsUniqueTotal:167,referenceApplicationSceneExternalSubsetTests:54,referenceClipTrackBasicSubsetTests:90};
await writeFile(join(root,'docs/BROWSER_RESULT_PAGING_FINAL_READBACK_20261011.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
