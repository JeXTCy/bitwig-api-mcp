import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
const root=resolve(import.meta.dirname,'..'),common=join(root,'release-candidates/note-preflight-evidence-20261010'),timestamp=new Date().toISOString();
const sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,'')),read=p=>json(join(root,p));
const current=await read('docs/CURRENT_RELEASE.json'),cp=await read('docs/DIRECT_PARAMETER_INCREMENT_CHECKPOINT_20261011.json'),offline=await read('docs/DIRECT_PARAMETER_INCREMENT_OFFLINE_RUNTIME_20261011.json'),backup=await read('docs/DIRECT_PARAMETER_INCREMENT_OFFLINE_SOURCE_CHECKPOINT_20261011.json');
assert.equal(cp.nodeTests,736);assert.equal(cp.javaNames.length,51);assert.equal(offline.tools,86);assert.equal(offline.resources,2);assert.equal(offline.offlineStartupVerified,true);assert.equal(offline.session.unresolvedRequests,0);assert.equal(offline.buildId,cp.buildId);
const health=await fetch('http://127.0.0.1:8875/health').then(r=>r.json()),debug=await fetch('http://127.0.0.1:8875/debug/state').then(r=>r.json());
assert.equal(health.bitwigConnected,true);assert.equal(health.buildMatches,true);assert.equal(health.state.buildId,current.buildId);assert.equal(sha(await readFile(current.extensionDestination)),current.archiveSha256);assert.equal(sha(await readFile(current.ownedNativeProjectFile)),current.ownedNativeProjectSha256);
const changedFiles=['src/direct-parameter-increment.mjs','src/server.mjs','src/batch.mjs','extension/src/main/java/de/jextcy/bitwigmcp/Extension.java','extension/src/main/java/de/jextcy/bitwigmcp/CommandEvidence.java','extension/src/test/java/de/jextcy/bitwigmcp/DirectParameterIncrementTest.java','test/direct-parameter-increment.test.mjs','test/debug-state-http.test.mjs','test/error-contract-http.test.mjs','scripts/docs.mjs','build.ps1','README.md','docs/PRODUCTION_WORKFLOWS.md','docs/MCP_TOOLS.md','docs/EXAMPLES.md'];
const sourceEvidence=[];for(const file of changedFiles)sourceEvidence.push({file,sha256:sha(await readFile(join(common,file)))});
const nativeReads={project:{path:'application.projectName',value:'Bitwig API MCP Production',requestId:'700f2ef5-fcfc-44ca-baa0-cca38b755e74',readAt:1791715309732,verified:true},root:{path:'project.getRootTrackGroup.channelId',value:'60b8eb28-cc11-4d1a-90c1-339ada202ab6',requestId:'62e18b06-c004-4083-b9d0-cad1f25056d7',readAt:1791715517926,verified:true},source:'actual purpose-built MCP public getter receipts observed in this turn; no project mutation'};
const report={timestamp,status:'DIRECT_PARAMETER_INCREMENT_IMPLEMENTED_BUILD_OFFLINE_PASS_NATIVE_PENDING',installedBuild:current.buildId,candidateBuild:cp.buildId,candidateInstalled:false,nativeIncrementVerified:false,fullGoalComplete:false,checkpoint:cp,offline,backup,changedFiles,sourceEvidence,nativeReads,cachedRuntimeObservation:{connected:health.bitwigConnected,buildMatches:health.buildMatches,buildId:health.state.buildId,extensionInstanceId:health.state.extensionInstanceId,projectName:health.state.projectName,playing:health.state.playing,queues:debug.queues,inventoryInFlight:debug.stateCache.inventoryInFlight,inventorySuspendedForUnknown:debug.stateCache.inventorySuspendedForUnknown},installedArchiveHashVerified:true,diskBaselineHashVerified:true,projectMutationsThisTurn:0,priorUnknownReceiptsCleared:false,priorOwnTemporaryObjectsCleaned:false,failedAttempts:[{evidence:'logs/direct-parameter-increment-build-20261011.log',result:'734/735 Node passed; sole failure stale example count116 after adding117th example; corrected test count, full final736/736 passed'},{result:'Initial targeted test fixture accidentally shared mutable expectedScope; clone per request; targeted tests pass'},{result:'HTTP fixture attempted port0 rejected by production guard; test now reserves temporary OS-assigned loopback port without relaxing guard'}]};
await writeFile(join(root,'docs/DIRECT_PARAMETER_INCREMENT_REPORT_20261011.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
const handover=`# Project

Bitwig API MCP. Gemeinsamer Quellstand: ${common}.

# Date

${timestamp}, Europe/Berlin.

# Goal

Bestehenden Gesamtauftrag51/729 fortsetzen. Offenen Geräteparameter-Increment/Decrement ergänzen und in die vorhandene Batch-Ausführung integrieren. Kein Abschlussaudit und keine Fertigmeldung für den Gesamtauftrag.

# Starting State

Installiert und nativ geladen eebf (${current.buildId}),85Tools. Gemeinsamer c920-Kandidat mit723Node/50Java war lokal und offline geprüft, nicht installiert. Native Gruppenmitgliedschaft nicht bestätigt; ein späterer Cursor-Unknown bleibt erhalten. Maßgebliche vorherige Übergabe: docs/TRACK_GROUPS_HANDOVER_20261011.md.

# Work Performed

Neues bitwig_increment_bound_parameter: bereits gebundene direkte Parameter-ID, Kontext, expectedCurrent und expectedScope mit Projekt/Root/Build/Instanz. delta -1..1; Ziel außerhalb0..1 abweisen. Optional expectedParameterName. Zwei gleiche Vorabbeobachtungen; nativer CAS gegen Vorwert/Parameterrevision/Projektrevisionen/Instanz; bestehender setDirect-Readback wiederverwendet. Relativer Zweig dispatcht den öffentlichen Device.incDirectParameterValueNormalized mit Resolution1048576 und delta×1048575. Zwei spätere Controller-Ticks, bei jedem Nichtnull-Delta neue Observerrevision; anschließend unabhängiger Parameter-Readback. Delta0 ohne Increment, dryRun ohne Mutation. Unknown beendet weitere Zugriffe; keine automatische Wiederholung oder Rückstellung. Batch freigegeben; ältere absolute Toolschemas über Vorgängervertrag geprüft. directParameterIncrementVersion=1 blockiert ältere native Builds vor der ersten Abfrage.

# Changed Files

${changedFiles.map(f=>'- '+f).join('\n')}

Generierte Dokumentation sowie neue Root-Checkpoint-/Restore-/Reportskripte. Nur Anforderung S12-L461 inhaltlich aktualisiert;729 Originalanforderungen bleiben identisch. CURRENT_RELEASE und installierte Extension wurden nicht umgestellt.

# Tools Used

PowerShell, Node.js, Java21, vorhandenes MCP-SDK1.32.0, echte SDK-HTTP-Tests, öffentliche API25 aus installierter Bitwig6.1-Dokumentation, Skill bitwig-control-surface-api. Kein Webfallback oder neue Dependency erforderlich.

# Commands

Im gemeinsamen Quellstand: node --test test/direct-parameter-increment.test.mjs; ./build.ps1; node scripts/verify-source.mjs. Root: node scripts/check-current-release.mjs. Checkpoint-/Restore-/Dokumentationsskripte mit Datum sind verbrauchte Einmalwege und dürfen ihre vorhandenen Journale nicht überschreiben. Alle älteren nativen Mutationsskripte bleiben verbraucht.

# Tests Performed

Finaler Build:736/736Node,51Java-Prüfklassen; neue DirectParameterIncrementTest49Prüfungen.13neue Node-Tests einschließlich signierter Deltas, Delta0, Bereichsgrenzen, veralteter Instanz/Projekt/Name/Revision, DryRun, CAS-Ablehnung, Unknown/Exception ohne Folgezugriff, unabhängiger Mismatch, Cancellation und echtem SDK-HTTP-Aufruf. Offline:${backup.comparedFiles}Dateien einschließlich${backup.dependencyFiles}Dependencies bytebestätigt, ZIP wiederhergestellt,86Tools/2Ressourcen erreichbar; getrennte temporäre Ports, Schreibauftrag ohne DAW vor Dispatch abgewiesen, eigene Sitzung beendet/unresolved0, Listenerfreigabe geprüft.

# Verified Working

Kandidat ${cp.buildId}; Archiv SHA256 ${cp.archiveSha256},${cp.archiveBytes}Bytes;296Archivklassen+4Ressourcen byteweise mit kompiliertem Stand gleich.171Source+Lock unabhängig gehasht. Offline-ZIP SHA256 ${backup.zipSha256}. Quelle/Archiv/Dokumente/SDK konsistent. Aktuell laufendes Bitwig: eebf, native Instanz ${health.state.extensionInstanceId}; aktuelle öffentliche Getter bestätigen Produktionsprojekt und Root-ID ${nativeReads.root.value}. Installierte Archivdatei entspricht ausgewähltem eebf. Gespeicherte eigene Produktionsdatei SHA256 ${current.ownedNativeProjectSha256} unverändert. Aktuelle Queue-Zähler sind nur zeitpunktbezogene Diagnostik und heben alte Unknown-Receipts nicht auf.

# Not Verified

Neuer Kandidat nicht installiert oder nativ geladen. Relativer direkter Parameter-Increment nicht nativ bestätigt. Neue konstruktive Gruppenmitgliedschaft ebenfalls offen. Kein neuer Speichern-/Neuladen-/vollständiger Inhalts-/Audio-Nachweis.

# Problems

Historische spätere Cursor-Unknown-Sitzung (requestId20311907-1f5a-4214-9bc9-245f52cd02da) bleibt ungelöst. Eigene4zusätzliche Testtracks und1Szene aus dem Gruppenversuch noch nicht unabhängig bereinigt; gespeicherte16/12-Baseline unverändert. Frische vollständige Hierarchie/Arm-/Auswahlprüfung fehlt. Details und IDs stehen in TRACK_GROUPS_HANDOVER_20261011.md. Aktuell leere Warteschlangen beweisen keine Auflösung alter Ausführungsunklarheit.

# Failed Attempts

Erster FullBuild734/735: Dokumentations-Test erwartete116statt117Beispiele. Test angepasst; final736/736. Anfangs teilten Testrequests dasselbe mutable Scopeobjekt; Fixture proRequest kopiert. HTTP-Fixture port0 vom vorhandenen Produktionsguard abgewiesen; temporären OS-Port reserviert, Guard beibehalten. Keine gescheiterten Live-Mutationen in diesem Block.

# Technical Discoveries

Öffentliche Device-Methode seitAPI1, installierteAPI25 bestätigt signed increment in0..resolution-1. Eine Zahl kleiner als Readbacktoleranz darf nicht als Delta0 behandelt werden: Nichtnull-Delta dispatcht einmal und verlangt neue Parameterrevision. Kein Clamp-/physikalischer Einheitenvertrag erfunden. Voriger health.pendingCommands=1 ist kein Nachweis einer ungeklärten nativen Mutation; debug/state trennt serialExecutor, bridgeAwaitingResponses und nativeController. Ursache der konkreten älteren1-Anzeige nicht nachträglich bewiesen.

# Limitations

Nur bereits gebundene direkte Parameter, normalisierte Einheiten; keine neue Bindung/Navigation/Transaktion/Atomizität/Persistenzbehauptung. Vorab-/Nachbeobachtungen sind gesampelt, kein atomarer DAW-Snapshot. Native Abnahme und vollständiger Gesamtauftrag offen.

# TODO

Ausstehenden nativen Zustand anhand unabhängiger frischer Getter klären; alte Receipts behalten. Eigene Testobjekte erst nach belegtem Scope und Inhalt bereinigen. Kandidat7949 bündelt auch c920-Gruppenkorrekturen; für gebündelte native Abnahme kontrollierten Wechsel erst bei gesichertem eigenen Projektzustand ausführen. Danach Gruppenmitgliedschaft, direkte positive/negative Parameteränderung samt Rückstellung, import/export, relevante Ereignisse, Dateipersistenz und musikalischen Workflow gemeinsam abnehmen. Weitere unabhängige Entwicklungsanforderungen anhand der bestehenden Matrix bearbeiten.

# Recommended Next Steps

90/10-Strategie beibehalten: weitere zusammenhängende offene Geräte-/Mixingfunktionen bearbeiten; keine Wiederholung verbrauchter Mini-Tests. Natives Paket nach gesichertem Zustand gemeinsam prüfen. Gesamtziel bleibt aktiv.
`;
await writeFile(join(root,'docs/DIRECT_PARAMETER_INCREMENT_HANDOVER_20261011.md'),handover,{flag:'wx'});
const backupDir=join(root,'docs/direct-parameter-increment-documentation-before-20261011');await mkdir(backupDir,{recursive:false});
const paths=['README.md','HANDOVER.md','PROGRESS.md','docs/DEVELOPMENT_REQUIREMENTS.json','docs/DEVELOPMENT_RELEASE.json'];
for(const path of paths)await writeFile(join(backupDir,path.replaceAll('/','__')),await readFile(join(root,path)),{flag:'wx'});
const requirements=await read('docs/DEVELOPMENT_REQUIREMENTS.json'),original=JSON.stringify(requirements.requirements.map(r=>[r.id,r.section,r.sourceLine,r.originalText]));
assert.equal(requirements.items,729);assert.equal(requirements.sections,51);
const row=requirements.requirements.find(r=>r.id==='S12-L461');assert.ok(row);row.assessment='IMPLEMENTED_WITH_SCOPE_LIMITS_NATIVE_PENDING';row.assessmentReason='Vorhandener registrierter ValueIncrement beibehalten; neuer semantischer Direct-ID-Increment mit signed normalisiertem Delta, Bound-Kontext/Projekt/Instanz/Revision-CAS, zwei späteren nativen Beobachtungen und unabhängigem Readback implementiert. Node/Java/SDK-HTTP automatisiert bestätigt; aktuelle native Abnahme offen.';row.assessmentAt=timestamp;row.sourceEvidence=sourceEvidence.filter(x=>/src\/|test\//.test(x.file));row.sourceEvidenceIsRuntimeVerification=false;row.localCheckpoint=cp.buildId;row.closed=false;row.nativeVerification='NOT_PROVEN_FOR_CURRENT_DEVELOPMENT_BUILD';row.testEvidence=['docs/DIRECT_PARAMETER_INCREMENT_CHECKPOINT_20261011.json','docs/DIRECT_PARAMETER_INCREMENT_OFFLINE_RUNTIME_20261011.json','logs/direct-parameter-increment-build-final-20261011.log'];
requirements.timestamp=timestamp;requirements.latestLocallyTestedBuild=cp.buildId;requirements.directParameterIncrement={candidateBuild:cp.buildId,installed:false,nativeVerified:false,report:'docs/DIRECT_PARAMETER_INCREMENT_REPORT_20261011.json'};
assert.equal(JSON.stringify(requirements.requirements.map(r=>[r.id,r.section,r.sourceLine,r.originalText])),original);await writeFile(join(root,'docs/DEVELOPMENT_REQUIREMENTS.json'),JSON.stringify(requirements,null,2)+'\n');
const development=await read('docs/DEVELOPMENT_RELEASE.json');Object.assign(development,{timestamp,latestLocallyTestedBuild:cp.buildId,latestBuiltCandidate:cp.buildId,checkpointArchive:cp.checkpointArchive,checkpointArchiveSha256:cp.archiveSha256,verification:'docs/DIRECT_PARAMETER_INCREMENT_CHECKPOINT_20261011.json',candidateInstalled:false,nativeVerified:false,workingSourceHash:cp.buildId,workingSourceHashIsBuiltRelease:true,workingSourceMatchesSelected:false,workingTreeAheadOfCheckpoint:false,offlineCandidateBuild:cp.buildId,offlineCandidateRuntimeVerified:true,offlineCandidateRuntimeEvidence:'docs/DIRECT_PARAMETER_INCREMENT_OFFLINE_RUNTIME_20261011.json',offlineCandidateRestoredDirectory:offline.restoredDirectory,currentHandover:'docs/DIRECT_PARAMETER_INCREMENT_HANDOVER_20261011.md',currentAcceptanceReport:'docs/DIRECT_PARAMETER_INCREMENT_REPORT_20261011.json',currentRuntimeObservation:{observedAt:timestamp,source:'cached_health_debug_no_native_dispatch',...report.cachedRuntimeObservation},fullGoalComplete:false});await writeFile(join(root,'docs/DEVELOPMENT_RELEASE.json'),JSON.stringify(development,null,2)+'\n');
const marker='current-development-20261011',block=`<!-- ${marker}:start -->\nAktuell: docs/DIRECT_PARAMETER_INCREMENT_HANDOVER_20261011.md und DIRECT_PARAMETER_INCREMENT_REPORT_20261011.json. Neuer7949-Kandidat:86Tools/2Ressourcen/117Beispiele,736Node/51Java,296Archivklassen+4Ressourcen; Offline4341Dateien samt SDK-Runtime geprüft. Relative direkte Parametersteuerung mit nativer Vorwert-/Revisionsprüfung und unabhängigem Readback; c920-Gruppenkorrekturen enthalten. Kandidat nicht installiert/nativ bestätigt. Installiert/nativ geladen eebf; aktuelles Produktionsprojekt/Root öffentlich gelesen. Alte Cursor-Unknown-Sitzung und eigene4Testtracks/1Szene erhalten; Disk-Baseline042eafaa unverändert. Gesamtauftrag51/729 offen. Nachfolgende Blöcke sind Historie.\n<!-- ${marker}:end -->`;
for(const path of paths.slice(0,3)){const text=await readFile(join(root,path),'utf8'),expression=new RegExp(`<!-- ${marker}:start -->[\\s\\S]*?<!-- ${marker}:end -->`);assert.ok(expression.test(text));await writeFile(join(root,path),text.replace(expression,block));}
const brain='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP - Produktionsentwicklung 2026-10-11.md',brainText=await readFile(brain,'utf8'),brainExpression=/<!-- production-development-current-20261011:start -->[\s\S]*?<!-- production-development-current-20261011:end -->/;assert.ok(brainExpression.test(brainText));await writeFile(join(backupDir,'SECOND_BRAIN_BEFORE.md'),brainText,{flag:'wx'});await writeFile(brain,brainText.replace(brainExpression,`<!-- production-development-current-20261011:start -->\n${handover}\n<!-- production-development-current-20261011:end -->`));
const reread=await read('docs/DEVELOPMENT_REQUIREMENTS.json');assert.equal(JSON.stringify(reread.requirements.map(r=>[r.id,r.section,r.sourceLine,r.originalText])),original);assert.equal((await read('docs/CURRENT_RELEASE.json')).buildId,current.buildId);assert.equal(sha(await readFile(current.extensionDestination)),current.archiveSha256);assert.equal(sha(await readFile(current.ownedNativeProjectFile)),current.ownedNativeProjectSha256);
const proofs=[];for(const path of [...paths,'docs/DIRECT_PARAMETER_INCREMENT_HANDOVER_20261011.md','docs/DIRECT_PARAMETER_INCREMENT_REPORT_20261011.json',brain]){const p=path.startsWith('C:')?path:join(root,path),bytes=await readFile(p);proofs.push({path:p,sha256:sha(bytes),bytes:bytes.length});}await writeFile(join(root,'docs/DIRECT_PARAMETER_INCREMENT_DOCUMENTATION_READBACK_20261011.json'),JSON.stringify({timestamp,status:'DOCUMENTATION_SOURCE_SCOPE_INSTALLED_DISK_READBACK_PASS',candidateBuild:cp.buildId,installedBuild:current.buildId,originalRequirementsPreserved:true,fullGoalComplete:false,files:proofs},null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:report.status,candidateBuild:cp.buildId,installedBuild:current.buildId,nodeTests:736,javaTests:51,tools:86,documentsReadBack:proofs.length,originalRequirementsPreserved:true,secondBrainUpdated:true,fullGoalComplete:false}));
