import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve,join,relative} from 'node:path';
import {createHash} from 'node:crypto';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const sha=b=>createHash('sha256').update(b).digest('hex');
const path='docs/CURRENT_RELEASE.json',old=await json(path),restored=await json('docs/PRODUCTION_INTEGRATED_OFFLINE_RUNTIME_20261011.json');
assert.equal(old.buildId,restored.buildId);assert.equal(restored.offlineStartupVerified,true);
assert.equal(sha(await readFile(old.extensionDestination)),old.archiveSha256);
const dir=resolve(restored.restoredDirectory);assert.ok(dir.startsWith(resolve(old.releaseDirectory)+'\\logs\\checkpoints\\'));
const next={...old,releaseDirectory:dir,archive:join(dir,'dist/Bitwig-API-MCP.bwextension'),serverEntrypoint:join(dir,'src/server.mjs'),
 restoredFromReleaseDirectory:old.releaseDirectory,offlineRuntimeRestorationEvidence:'docs/PRODUCTION_INTEGRATED_OFFLINE_RUNTIME_20261011.json',
 runtimeSelectionReason:'PIN_INSTALLED_HASH_VERIFIED_SOURCE_WHILE_COMMON_SOURCE_DEVELOPS_EVENT_GAP_FIX',updatedAt:new Date().toISOString()};
assert.equal(sha(await readFile(next.archive)),old.archiveSha256);assert.equal(sha(await readFile(next.serverEntrypoint)),old.serverEntrypointSha256);
next.requiredDocuments=[];
for(const e of old.requiredDocuments){const p=join(dir,relative(old.releaseDirectory,e.path));assert.equal(sha(await readFile(p)),e.sha256);next.requiredDocuments.push({...e,path:p});}
await writeFile('docs/PRODUCTION_BEFORE_EVENT_GAP_CURRENT_RELEASE_20261011.json',JSON.stringify(old,null,2)+'\n',{flag:'wx'});
await writeFile(path,JSON.stringify(next,null,2)+'\n');
const development=await json('docs/DEVELOPMENT_RELEASE.json');
Object.assign(development,{workingSourceAheadOfSelected:true,sourceMatchesSelectedRelease:false,developmentSourceDirectory:old.releaseDirectory,selectedRuntimeDirectory:dir,
 integrationPhase:'EVENT_GAP_RECOVERY_DEVELOPMENT_INSTALLED_B3E_SNAPSHOT_PINNED',fullGoalComplete:false});
await writeFile('docs/DEVELOPMENT_RELEASE.json',JSON.stringify(development,null,2)+'\n');
console.log(JSON.stringify({status:'INSTALLED_RUNTIME_PINNED_TO_VERIFIED_OFFLINE_RESTORATION',buildId:old.buildId,installationChanged:false,runningProcessChanged:false,developmentSourceDirectory:old.releaseDirectory}));
