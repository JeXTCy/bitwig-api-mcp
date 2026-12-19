import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,'')),sha=b=>createHash('sha256').update(b).digest('hex');
const current=await json('docs/CURRENT_RELEASE.json'),candidate=await json('docs/EVENT_GAP_RECOVERY_RELEASE_20261011.json'),cp=await json('docs/EVENT_GAP_RECOVERY_CHECKPOINT_20261011.json'),offline=await json('docs/EVENT_GAP_RECOVERY_OFFLINE_RUNTIME_20261011.json');
assert.notEqual(candidate.buildId,current.buildId);assert.equal(offline.buildId,candidate.buildId);assert.equal(offline.offlineStartupVerified,true);
const installed=sha(await readFile(current.extensionDestination));assert.equal(installed,current.archiveSha256);
const health=await fetch('http://127.0.0.1:8875/health',{signal:AbortSignal.timeout(5000)}).then(r=>r.json());assert.equal(health.buildMatches,true);assert.equal(health.state.buildId,current.buildId);
const status={timestamp:new Date().toISOString(),status:'EVENT_GAP_FIX_AUTOMATED_AND_OFFLINE_VERIFIED_NATIVE_SWITCH_PENDING',installedBuildId:current.buildId,installedArchiveSha256:installed,
 candidateBuildId:candidate.buildId,candidateArchiveSha256:candidate.archiveSha256,candidateInstalled:false,candidateNativeVerified:false,
 nodeTests:cp.nodeTests,javaCheckClasses:cp.javaNames.length,archiveClassesByteCompared:cp.comparedClasses,archiveResourcesByteCompared:cp.resourcesByteCompared,
 offlineStartupVerified:true,offlineFilesByteCompared:offline.restoredFilesCompared,tools:offline.tools,resources:offline.resources,
 nativeObservation:{connected:health.bitwigConnected,buildMatches:health.buildMatches,projectName:health.state.projectName,extensionInstanceId:health.state.extensionInstanceId,playing:health.state.playing,pendingCommands:health.pendingCommands},
 currentRuntimeDirectory:current.releaseDirectory,commonDevelopmentDirectory:candidate.releaseDirectory,fullGoalComplete:false,
 next:'User manually reopens saved own production file; independently verify final b3e persistence before a guarded candidate extension switch. Do not mutate New 1 or repeat denied launch.'};
await writeFile('docs/EVENT_GAP_RECOVERY_FINAL_STATE_20261011.json',JSON.stringify(status,null,2)+'\n',{flag:'wx'});
const development=await json('docs/DEVELOPMENT_RELEASE.json');
Object.assign(development,{timestamp:status.timestamp,latestLocallyTestedBuild:candidate.buildId,latestSourceNodeTests:617,nodeTests:617,
 latestSourceRegression:'logs/event-gap-recovery-build-20261011.log',verification:'docs/EVENT_GAP_RECOVERY_CHECKPOINT_20261011.json',
 preparedManifest:'docs/EVENT_GAP_RECOVERY_RELEASE_20261011.json',candidateInstalled:false,checkpointArchive:cp.checkpointArchive,checkpointArchiveSha256:cp.archiveSha256,
 immutableCheckpoint:cp.checkpointArchive,archiveSha256:cp.archiveSha256,workingSourceAheadOfSelected:true,sourceMatchesSelectedRelease:false,
 integrationPhase:status.status,eventGapRecovery:status,fullGoalComplete:false});
await writeFile('docs/DEVELOPMENT_RELEASE.json',JSON.stringify(development,null,2)+'\n');
const requirements=await json('docs/DEVELOPMENT_REQUIREMENTS.json');
requirements.latestLocallyTestedBuild=candidate.buildId;
const selected=new Set(['S29-L906','S29-L907','S29-L908','S29-L909','S29-L910','S29-L915','S29-L916','S29-L917','S29-L918']);
const evidence=[];for(const file of ['extension/src/main/java/de/jextcy/bitwigmcp/Extension.java','extension/src/test/java/de/jextcy/bitwigmcp/NativeEventEnvelopeTest.java','test/native-event-wire-http.test.mjs'])evidence.push({file,sha256:sha(await readFile(candidate.releaseDirectory+'/'+file))});
for(const r of requirements.requirements)if(selected.has(r.id)){assert.equal(r.closed,false);r.eventGapRecovery={buildId:candidate.buildId,evidence:'docs/EVENT_GAP_RECOVERY_REPRODUCTION_20261011.json',automatedVerified:true,nativeVerified:false};r.eventGapRecoverySourceEvidence=evidence;}
requirements.eventGapRecovery={...status,affectedRequirements:[...selected],assessmentCountsChanged:false};
await writeFile('docs/DEVELOPMENT_REQUIREMENTS.json',JSON.stringify(requirements,null,2)+'\n');
const acceptance=await json('docs/PRODUCTION_ACCEPTANCE_REPORT_20261011.json');
acceptance.eventGapRecoveryCandidate=status;acceptance.selectedRuntimeDirectory=current.releaseDirectory;acceptance.commonDevelopmentDirectory=candidate.releaseDirectory;
await writeFile('docs/PRODUCTION_ACCEPTANCE_REPORT_20261011.json',JSON.stringify(acceptance,null,2)+'\n');
const banner=`<!-- event-gap-recovery-20261011:start -->\nAktuelle Fortsetzung: docs/EVENT_GAP_RECOVERY_HANDOVER_20261011.md. Ereignislücken-Fehler reproduziert und im gemeinsamen Quellstand korrigiert: Kandidat ${candidate.buildId},617Node-Tests/47Java-Prüfklassen; Java-Pumpe→TCP→HTTP/SSE und Offline-Restart geprüft. Kandidat NICHT installiert/nativ geladen. Installierter b3e-Stand bleibt über CURRENT_RELEASE an die bytegeprüfte wiederhergestellte Quellkopie gebunden. Finale Produktions-Persistenz und nativer Kandidatenwechsel offen. Ältere Angaben zum eingefrorenen gemeinsamen Quellstand sind historische Zustände.\n<!-- event-gap-recovery-20261011:end -->\n\n`;
for(const path of ['HANDOVER.md','PROGRESS.md','docs/PRODUCTION_ACCEPTANCE_20261011.md']){const old=await readFile(path,'utf8');assert.ok(!old.includes('<!-- event-gap-recovery-20261011:start -->'));await writeFile(path,banner+old);}
const readme=await readFile('README.md','utf8');await writeFile('README.md',banner+readme);
console.log(JSON.stringify(status));
