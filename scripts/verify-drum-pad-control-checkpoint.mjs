import {readFile,readdir,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const manifests=['DRUM_PAD_CONTROL_RELEASE_PREPARED_20261011.json','DRUM_PAD_MIX_RELEASE_PREPARED_20261011.json','GROOVE_PROFILE_RELEASE_PREPARED_20261011.json'];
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
const checkpoint=JSON.parse(await readFile(join(root,'docs/DRUM_PAD_CONTROL_CHECKPOINT_20261011.json'),'utf8'));assert.equal(checkpoint.buildId,verified[0].buildId);assert.equal(checkpoint.tools,114);assert.equal(checkpoint.examples,150);assert.equal(checkpoint.fullGoalComplete,false);assert.equal(checkpoint.installed,false);assert.equal(checkpoint.nativeVerified,false);assert.equal(checkpoint.sourceSemanticReviews,95);assert.equal(checkpoint.remainingReferenceContracts,95);
const comparison=JSON.parse(await readFile(join(root,'docs/REFERENCE_TOOL_COMPARISON.json'),'utf8'));assert.equal(comparison.sourceReviews,95);assert.equal(comparison.rows.filter(r=>r.sourceReview).length,95);assert.ok(comparison.rows.every(r=>r.semanticParityVerified===false));
const referenceLog=await readFile(join(root,'docs/BEAT_TWIN_BROWSER_DEVICE_REFERENCE_TESTS_20261011.log'),'utf8');assert.match(referenceLog,/ℹ tests 71/);assert.match(referenceLog,/ℹ pass 71/);assert.match(referenceLog,/ℹ fail 0/);
const offline=JSON.parse(await readFile(join(root,'docs/DRUM_PAD_CONTROL_OFFLINE_20261011.json'),'utf8'));assert.equal(new Set(offline.toolNames).size,114);assert.equal(new Set(offline.resourceUris).size,2);assert.equal(offline.receipts.length,4);assert.equal(offline.nativeNetworkConnectionPrevented,true);assert.equal(offline.ownTemporaryHttpServerClosed,true);assert.equal(offline.session.unresolvedRequests,0);
for(const {result:r} of offline.receipts){assert.equal(r.executed,false);assert.equal(r.executionUnknown,false);assert.equal(r.error.code,'EXTENSION_NOT_CONNECTED');}
for(const doc of ['README.md','HANDOVER.md','ROADMAP.md','CAPABILITY_MATRIX.md','MCP_TOOL_INVENTORY.md','TEST_RESULTS.md','BITWIG_API_LIMITATIONS.md','PROGRESS.md']){const text=await readFile(join(root,doc),'utf8');assert.ok(text.indexOf('drum-pad-control-current-20261011:start')<100);assert.ok(text.includes('114 unterschiedliche registrierte Tools,150 Beispiele,2 Ressourcen.'));assert.ok(text.includes(checkpoint.buildId));}
const vault='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub';
for(const p of ['06_Musik/Bitwig API MCP - Drum Pad Control 2026-10-11.md','99_System/Agent_Memory/Bitwig API MCP - Drum Pad Control.md','99_System/Changelog/2026-10-11 Bitwig Drum Pad Control.md','99_System/Agent_Status/AGENT_STATUS.md']){const text=await readFile(join(vault,p),'utf8');assert.ok(text.startsWith('---\n')||text.startsWith('---\r\n'));assert.ok(text.includes(p.includes('Agent_Memory')?'actualSnapshotPhase':checkpoint.buildId));}
const result={date:'2026-10-11',status:'FROZEN_SOURCES_ARCHIVES_DOCUMENTS_OFFLINE_AND_VAULT_READBACK_PASS',verified,selectedTools:93,installedArchiveMatchesSelected:true,nativeLoadedBuildRechecked:false,newCandidateInstalled:false,newCandidateNativeVerified:false,fullGoalComplete:false,sourceSemanticReviews:95,remainingReferenceContracts:95,referenceBrowserDeviceSubsetTests:71,referenceTestsUniqueTotalUnchanged:141};
await writeFile(join(root,'docs/DRUM_PAD_CONTROL_FINAL_READBACK_20261011.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
