import assert from 'node:assert/strict';import {readFile,writeFile,mkdir,copyFile,access} from 'node:fs/promises';import {createHash} from 'node:crypto';import {basename} from 'node:path';
const j=async p=>JSON.parse(await readFile(p,'utf8')),sha=b=>createHash('sha256').update(b).digest('hex');
const proof=await j('docs/CONNECTION_STABILITY_ARTIFACTS_VERIFIED_FINAL_20261016.json'),changed=[];
for(const f of proof.sourceFiles){const actual=sha(await readFile(f.path));if(actual!==f.sha256)changed.push({path:f.path,previousSha256:f.sha256,sha256:actual});}
assert.deepEqual(changed.map(f=>basename(f.path)).sort(),['musical-note-edits.mjs','note-onset-edits.mjs']);
const added='release-candidates/note-preflight-evidence-20261010/src/duration-neighbor-readback.mjs';
const sourceBackup='logs/native-priority-TEST-20261014/post-context-musical-ranged-saved-20261016.bwproject',baseline='b4c4d1e09aced0b8b6afd47ecb542394a1ce89e1f10d1a2d7bdf88abc72170c9';assert.equal(sha(await readFile(sourceBackup)),baseline);
const installed='C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension';assert.equal(sha(await readFile(installed)),proof.archiveSha256);
const project='MCP TEST Duration Neighbor Regression 20261018',folder='logs/native-priority-TEST-20261014/'+project,file=folder+'/'+project+'.bwproject';
await mkdir(folder);await copyFile(sourceBackup,file);await writeFile(folder+'/.bitwig-project','');assert.equal(sha(await readFile(file)),baseline);
const patch={changed,added:{path:added,sha256:sha(await readFile(added))}};
const plan={clientDate:'2026-10-18',timestamp:new Date().toISOString(),project,file,sourceBackup,baselineSha256:baseline,
 extensionBuildId:proof.candidateBuildId,extensionArchiveSha256:proof.archiveSha256,nodePatch:patch,nodePatchSha256:sha(JSON.stringify(patch)),
 sourceTrackId:'4435a693-a1b4-4811-b5c8-62a69b7cadbf',targetTrackId:'6a911f30-5229-4dff-9793-3a26addc3a97',projectRootId:'5124bd6a-eca0-4bf5-b7bf-54285d084759',
 authority:'direct human broad autonomous continuation 20261018',
 mode:'Node-only source patch against unchanged verified Java extension; distinct patch hash, no new extension-build claim',
 nativePlan:['Read-only baseline, stopped transport, root/track/cursor identity, original nine-note fixture and full visible window',
 'Pin original once; copy own scene1 to independently empty scene2; selection-bind own copy; disarm own muted track after known selection effects',
 'Humanize duration only with a deterministic decreasing target at step0/pitch60; double full-window reads preserve all other measured notes',
 'Quantize that duration shorter; Legato on isolated last step12/pitch67 to shorter0.25; after each double original/copy and slot inventories',
 'Last: a different deliberate duration-growth probe on step0/pitch60 in this new isolated copy; shared guard must never hide any neighbor effect; stop immediately on error, quarantine/UNKNOWN, no dependent reads or retries'],
 maximumFunctionalWrites:6,maximumOwnDisarms:3,maximumNativeDispatches:6000,
 rawJournal:'docs/DURATION_NEIGHBOR_NATIVE_BRIDGE_20261018.ndjson',report:'docs/DURATION_NEIGHBOR_NATIVE_20261018.json',
 noSavePlaybackRecordMoveDeleteOrGlobalSettings:true,new1RemainOpenIfAnyUncertainty:true,historicalUnknownsPreserved:true,secondBrainSynced:false};
await writeFile('docs/DURATION_NEIGHBOR_NATIVE_PLAN_20261018.json',JSON.stringify(plan,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({project,file,nodePatchSha256:plan.nodePatchSha256,changedProductSources:2,addedProductSources:1,javaExtensionUnchanged:true}));
