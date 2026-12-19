// File-only documentation/readback. No provider or process-management imports.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {checkA1PreparedFiles} from './a1-native-file-checks-20261019.mjs';
const root=resolve(import.meta.dirname,'..');
const read=p=>readFile(resolve(root,p),'utf8');
const json=async p=>JSON.parse((await read(p)).replace(/^\uFEFF/,''));
const sha=async p=>createHash('sha256').update(await readFile(resolve(root,p))).digest('hex');
const dump=(p,v)=>writeFile(resolve(root,p),JSON.stringify(v,null,2)+'\n');
const bound=async f=>assert.equal(await sha(f.path),f.sha256,f.path);
const cpPath='docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json';
const cp=await json(cpPath),planPath='docs/A1_NATIVE_G0_G7_PREPARED_PLAN_20261019.json',plan=await json(planPath);
assert.equal(cp.currentScopeHeld,true);assert.equal(cp.nativeActionsAllowed,false);assert.equal(cp.currentIndependentTestJob.running,false);
assert.equal(plan.executable,false);assert.equal(plan.holdResolution.authorized,false);assert.equal(plan.holdResolution.completed,false);
assert.equal(await sha(planPath),cp.latestA1NativePreparation.planSha256);
const a1=await checkA1PreparedFiles(plan);
const current=await json('docs/NOTE_READER_RELEASE_FULL_OFFLINE_VERIFIED_20261019.json');
assert.equal(current.nodePass,3996);assert.equal(current.nodeFail,0);assert.equal(current.installed,false);
assert.equal(await sha(current.manifest),current.manifestSha256);
const manifest=await json(current.manifest);
for(const f of manifest.files)await bound({path:resolve(current.path,f.path),sha256:f.sha256});
for(const f of current.rootSourceBindings)await bound(f);
assert.equal(await sha(current.archive),current.archiveSha256);
const wave=await json('docs/CC53B7_NATIVE_PRODUCTION_WAVE_20261019.json');
for(const f of wave.journals)await bound(f);
assert.equal(await sha(wave.ownTestFile),wave.ownTestFileSha256);
assert.equal(await sha('C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension'),'2c075c66dc0b3d75942371c7a2aaf93a8a080426c2b99de397dc78cfa8ba896b');
const initialLog='docs/A1_REOPEN_CONTENT_COMPARISON_TESTS_20261019.log',finalLog='docs/A1_REOPEN_CONTENT_COMPARISON_FINAL_TESTS_20261019.log';
for(const [p,n]of [[initialLog,116],[finalLog,53]]){
 const log=await read(p);for(const text of [`tests ${n}`,`pass ${n}`,'fail 0','cancelled 0','skipped 0'])assert.ok(log.includes(text),p+': '+text);
}
const requirements=await json('docs/A1_SAVE_REOPEN_CONTENT_REQUIREMENTS_20261019.json');
assert.equal(requirements.executable,false);assert.equal(requirements.nativeCollectorImplemented,false);
const proofPath='docs/A1_CONTINUATION_OFFLINE_VERIFIED_20261019.json',reportPath='docs/A1_CONTINUATION_OFFLINE_HANDOVER_20261019.md';
const paths=['scripts/saved-content-comparison-20261019.mjs','checks/saved-content-comparison-20261019.test.mjs','scripts/document-a1-continuation-offline-20261019.mjs','scripts/a1-native-tool-receipt-20261019.mjs',planPath,'docs/A1_SAVE_REOPEN_CONTENT_REQUIREMENTS_20261019.json',reportPath,initialLog,finalLog];
const proof={timestamp:new Date().toISOString(),status:'A1_PREPARATION_RECHECKED_SAVED_CONTENT_COMPARATOR_OFFLINE_VERIFIED_NATIVE_TRANSITION_PENDING',sources:await Promise.all(paths.map(async path=>({path,sha256:await sha(path)}))),a1RegressionTests:73,comparisonTestsFinal:46,finalTargetedRunTests:53,finalTargetedReceiptTestsRepeated:7,firstCombinedRunTests:116,uniqueTests:119,pass:119,fail:0,skipped:0,cancelled:0,actualTestExecsTerminated:true,a1ManifestFiles:a1.manifestFiles,a1SourceBindings:plan.sources.length,a1PlanUnchanged:true,cbaaManifestFiles:manifest.files.length,cbaaRootSourceBindings:current.rootSourceBindings.length,cbaaArchiveSha256:current.archiveSha256,cbaaUnchanged:true,cbaaPriorProductFullTests:3996,installedCc53b7Unchanged:true,historicalNativeJournalsUnchanged:wave.journals.length,ownSavedTestUnchanged:true,oldUnknownPreserved:true,historicalReplayIsNewNativeEvidence:false,comparatorNativeCollectorImplemented:false,nativeCalls:0,uiInputs:0,processActions:0,fullBuilds:0,extensionSwaps:0,newMcpTools:0,transitionDecisionPending:true,scopeHeld:true,nativeActionsAllowed:false,mcpSaveVerified:false,reopenVerified:false,persistenceVerified:false,fullGoalComplete:false};
await dump(proofPath,proof);
const start='<!-- project-save-staged-current:start -->',end='<!-- project-save-staged-current:end -->';
const link=p=>resolve(root,p).replaceAll('\\','/');
const block=`${start}
## Aktuell: A1 geprüft, Inhaltsvergleich für späteren Reopen vorbereitet

19.10.:73bestehende A1-Regressionsfälle und46neue Vergleichsfälle bestanden. Finaler gezielter Lauf53/53PASS enthält7Receipt-Wiederholungen; kein neuer Produktvollbuild. Rein offline vergleichen zwei Beobachtungen je Phase eigene Clips, sämtliche gelieferte Notenfelder, Marker und Dateiwerte. Unsichere/teilweise/widersprüchliche Daten werden abgewiesen; Herkunft, vollständige Notenabdeckung, MCP-Save und Reopen bleiben ausdrücklich unbestätigt. Alter cc53b7-Beleg nur als Replay geprüft. A13520Dateien/115Quellbindungen, neuerer cbaa0e3537Dateien/13Rootbindungen, installierte Extension und9historische Journale unverändert nachgelesen. Keine Kandidatenbindung geändert.

Konkrete A1-Übergangsentscheidung weiterhin ausstehend; der aktuelle menschliche Folgeauftrag bestätigt diese Grenze. Alter Reopen-Scope gehalten, Goalstatus weiterhin blocked, zugleich neuer unabhängiger Offlinefortschritt dokumentiert.0nativeRPC/UI-/Prozessaktionen. New1/persönliche Projekte geschützt.19PARTIAL/172NOT_TESTED/0FULL und191Tool-Ziel bleiben unverändert; kein Gesamtabschluss. Post-Reopen-Collector noch nicht implementiert, Anforderungen allein erlauben keine Ausführung.

[Aktuelle Übergabe](${link(reportPath)}); [Prüfbeleg](${link(proofPath)}); [Reopen-Anforderungen](${link('docs/A1_SAVE_REOPEN_CONTENT_REQUIREMENTS_20261019.json')}).
${end}`;
function update(text){const a=text.indexOf(start),b=text.indexOf(end);assert.ok(a>=0&&b>=a);return text.slice(0,a)+block+text.slice(b+end.length);}
for(const p of ['HANDOVER.md','PROGRESS.md','TEST_RESULTS.md','BUG_CLUSTER_BACKLOG.md','BITWIG_API_LIMITATIONS.md','docs/G2_G4_G5_GROUP_HANDOVER_20261018.md',...cp.secondBrainPendingDocuments.map(f=>f.path)])await writeFile(resolve(root,p),update(await read(p)));
const brain='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP - Native Produktion cc53b7 2026-10-19.md';
const brainText=update(await read(brain));await writeFile(brain,brainText);assert.equal(await read(brain),brainText);
const brainProof='docs/A1_CONTINUATION_SECOND_BRAIN_SYNC_20261019.json';
await dump(brainProof,{timestamp:new Date().toISOString(),note:brain,sha256:await sha(brain),currentA1OfflineContinuationSynced:true,allHistoricalPendingExportsSynced:false,personalProjectAccess:0});
let docCount=0;
for(const file of [cpPath,'docs/NATIVE_CONDITIONAL_RELEASE_PREFLIGHT_20261018.json']){
 const c=await json(file);assert.equal(c.currentScopeHeld,true);assert.equal(c.nativeActionsAllowed,false);assert.equal(c.pendingA1TransitionDecision.defaultSelectionIsNotApproval,true);
 c.timestamp=new Date().toISOString();c.latestA1OfflineContinuation={path:proofPath,sha256:await sha(proofPath),findings:reportPath,findingsSha256:await sha(reportPath),a1RegressionTests:73,comparisonTests:46,transitionDecisionPending:true,nativeCollectorImplemented:false};
 c.currentIndependentTestJob={running:false,lastCompletedSuite:finalLog,lastCompletedTests:53,exitCode:0,remainingHandle:null,productFullTestsRepeated:false};
 c.latestOfflineSecondBrain={path:brainProof,sha256:await sha(brainProof),currentPreparationSynced:true};
 c.currentGoalTurnClassification='PROGRESS_OFFLINE_A1_CONTENT_COMPARISON_NATIVE_TRANSITION_STILL_PENDING';
 c.documents=await Promise.all(c.documents.map(async f=>({...f,sha256:await sha(f.path)})));
 c.secondBrainPendingDocuments=await Promise.all(c.secondBrainPendingDocuments.map(async f=>({...f,sha256:await sha(f.path)})));
 c.handoverSha256=await sha('docs/G2_G4_G5_GROUP_HANDOVER_20261018.md');await dump(file,c);
 const saved=await json(file);for(const f of [...saved.documents,...saved.secondBrainPendingDocuments]){await bound(f);docCount++;}await bound(saved.latestA1OfflineContinuation);await bound(saved.latestOfflineSecondBrain);
}
for(const f of proof.sources)await bound(f);
const final={timestamp:new Date().toISOString(),status:'A1_CONTINUATION_CURRENT_HANDOVERS_AND_FROZEN_EVIDENCE_READ_BACK_VERIFIED',proofSha256:await sha(proofPath),documentHashes:docCount,secondBrainSha256:await sha(brain),a1PlanSha256:await sha(planPath),a1ManifestFiles:a1.manifestFiles,cbaaManifestFiles:manifest.files.length,historicalNativeJournals:wave.journals.length,installedCc53b7Unchanged:true,currentNativeScopeHeld:true,transitionDecisionPending:true,nativeCalls:0,processActions:0,fullGoalComplete:false};
await dump('docs/A1_CONTINUATION_FINAL_READBACK_20261019.json',final);console.log(JSON.stringify(final));
