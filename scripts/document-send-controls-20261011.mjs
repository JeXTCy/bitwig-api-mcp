import assert from 'node:assert/strict';import {readFile,writeFile,mkdir} from 'node:fs/promises';import {createHash} from 'node:crypto';import {resolve,join} from 'node:path';
const root=resolve(import.meta.dirname,'..'),common=join(root,'release-candidates/note-preflight-evidence-20261010'),timestamp=new Date().toISOString(),sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,'')),read=p=>json(join(root,p));
const current=await read('docs/CURRENT_RELEASE.json'),cp=await read('docs/SEND_CONTROLS_CHECKPOINT_20261011.json'),offline=await read('docs/SEND_CONTROLS_OFFLINE_RUNTIME_20261011.json'),backup=await read('docs/SEND_CONTROLS_OFFLINE_SOURCE_CHECKPOINT_20261011.json');
assert.equal(cp.nodeTests,751);assert.equal(cp.javaNames.length,52);assert.equal(offline.tools,87);assert.equal(offline.resources,2);assert.equal(offline.offlineStartupVerified,true);assert.equal(offline.session.unresolvedRequests,0);assert.equal(offline.buildId,cp.buildId);
const health=await fetch('http://127.0.0.1:8875/health').then(r=>r.json()),debug=await fetch('http://127.0.0.1:8875/debug/state').then(r=>r.json());assert.equal(health.bitwigConnected,true);assert.equal(health.buildMatches,true);assert.equal(health.state.buildId,current.buildId);assert.equal(sha(await readFile(current.extensionDestination)),current.archiveSha256);assert.equal(sha(await readFile(current.ownedNativeProjectFile)),current.ownedNativeProjectSha256);
const changedFiles=['src/send-controls.mjs','src/server.mjs','src/batch.mjs','src/production.mjs','extension/src/main/java/de/jextcy/bitwigmcp/SendControlsState.java','extension/src/main/java/de/jextcy/bitwigmcp/Extension.java','extension/src/main/java/de/jextcy/bitwigmcp/CommandEvidence.java','extension/src/test/java/de/jextcy/bitwigmcp/SendControlsStateTest.java','test/send-controls.test.mjs','test/send-controls-http.test.mjs','test/debug-state-http.test.mjs','test/error-contract-http.test.mjs','scripts/docs.mjs','build.ps1','README.md','docs/PRODUCTION_WORKFLOWS.md','docs/MCP_TOOLS.md','docs/EXAMPLES.md','docs/send-controls-java-fixtures.json'];
const sourceEvidence=[];for(const file of changedFiles)sourceEvidence.push({file,sha256:sha(await readFile(join(common,file)))});
const report={timestamp,status:'SEND_MODE_ENABLE_PRODUCTION_IMPLEMENTED_BUILD_OFFLINE_PASS_NATIVE_PENDING',installedBuild:current.buildId,candidateBuild:cp.buildId,candidateInstalled:false,nativeSendControlsVerified:false,fullGoalComplete:false,checkpoint:cp,offline,backup,changedFiles,sourceEvidence,projectMutationsThisTurn:0,priorUnknownReceiptsCleared:false,priorOwnTemporaryObjectsCleaned:false,cachedRuntimeObservation:{connected:health.bitwigConnected,buildMatches:health.buildMatches,buildId:health.state.buildId,extensionInstanceId:health.state.extensionInstanceId,projectName:health.state.projectName,playing:health.state.playing,queues:debug.queues,inventoryInFlight:debug.stateCache.inventoryInFlight,inventorySuspendedForUnknown:debug.stateCache.inventorySuspendedForUnknown},installedArchiveHashVerified:true,diskBaselineHashVerified:true,previousNativeGetterEvidence:'docs/DIRECT_PARAMETER_INCREMENT_REPORT_20261011.json',firstBuild:{evidence:'logs/send-controls-build-20261011.log',tests:750,passed:750,result:'PASS; then added fresh control read after level and mandatory integer getter-pass check, plus negative missingPasses test'},finalBuild:{evidence:'logs/send-controls-build-final-20261011.log',tests:751,passed:751},knownLimits:['No freely selectable routing destination or destination UUID','No audio verification','No current native validation of new mode/enable workflow','No transaction, retry or rollback','Previous own temporary objects and unknown receipts retained']};
await writeFile(join(root,'docs/SEND_CONTROLS_REPORT_20261011.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
const handover=`# Project

Bitwig API MCP. Gemeinsamer Quellstand: ${common}.

# Date

${timestamp}, Europe/Berlin.

# Goal

Bestehenden Gesamtauftrag51/729 fortsetzen. Send-Aktivierung und AUTO/PRE/POST in generische Steuerung, Batch und musikalische Produktionspläne integrieren. Voriger Goal-Turn war Fortschritt durch7949-Implementierung/Build/Offline-Nachweise. Gesamtziel bleibt aktiv und unvollständig.

# Starting State

Installiert/nativ geladen eebf (${current.buildId}),85Tools. Kandidat7949 mit736Node/51Java,86Tools und relativen direkten Geräteparametern war lokal/offline geprüft, nicht installiert. Davor c920-Gruppenkorrekturen implementiert, nativ nicht bestätigt. Die neue Entwicklung enthält beide Pakete. Vorherige Übergaben: DIRECT_PARAMETER_INCREMENT_HANDOVER_20261011.md und TRACK_GROUPS_HANDOVER_20261011.md.

# Work Performed

Neues bitwig_configure_send mit read/update, erwartetem Projekt-/Root-/Build-/Instanz-Scope, gebundenem Ownerpfad, Channel-ID, globalem Send-Index und Namen. Update benötigt vollständige expectedCurrent:{sendMode,enabled}, einzelne changes und confirm. Keine Navigation. Neues natives SendControlsState erweitert vorhandenes SendBankState.capture, bestätigt zwei gleiche Getterpässe inklusive Objektbindung und liefert18 beobachtete Projekt-/Owner-/Bank-/Send-/Transportvorbedingungen mit Revisionen, Zielkontexte sowie tatsächlichen Pegel/Pre-Fader-Status. Public sendMode AUTO/PRE/POST seitAPI10, isEnabled seitAPI18, installierteAPI25 bestätigt. Neue Capability sendControlsVersion1.

Vorhandene generische native Setter verwenden: Revisionen/Kontext/Vorwert/Instanz unmittelbar vor Dispatch prüfen, danach zwei spätere Controller-Ticks und unabhängige Send-State-Abfrage. Deaktivieren zuerst, Modus danach, Aktivieren zuletzt. Nur gestoppt ohne Aufnahme/AutomationWrite und bestehende Send-Automation; beobachteten Pegel und Nachbarwert erhalten. Unknown, Scopeänderung, Cancellation oder fehlender Readback stoppen; Teilreceipts bleiben erhalten. Keine Transaktion oder automatische Wiederholung/Rückstellung.

Produktionssends erhalten optionale sendMode/enabled-Felder. Ohne sie bleibt der alte Plan unverändert. Mit ihnen folgt nach dem Pegelsetter eine frische Kontrollabfrage; deren vollständiges Wertepaar wird per Batch-Referenz zum erwarteten Vorwert der Konfiguration. Erst anschließend folgen finale Disarm-/Unmute-Schritte. So wird kein möglicherweise veraltetes Modus-/Enabled-Paar aus der ersten Bankinventur verwendet.

# Changed Files

${changedFiles.map(f=>'- '+f).join('\n')}

Neue Root-Checkpoint-/Restore-/Reportskripte. Root-Status und gezielt S10-L374/S27-L872 aktualisiert. Keine Änderung an CURRENT_RELEASE, installierter Extension, alten Checkpoints oder Produktionsdatei.

# Tools Used

PowerShell, Node.js, Java21, bestehendes MCP-SDK1.32.0, reale SDK-/HTTP-Schicht, öffentliche installierte API25 (Bitwig6.1), Skill bitwig-control-surface-api. Keine zusätzliche Dependency oder Systemänderung.

# Commands

Gemeinsam: node --test test/send-controls.test.mjs test/send-controls-http.test.mjs test/production-sends.test.mjs (HTTP-Test benötigt erzeugte Javafixtures); ./build.ps1; node scripts/verify-source.mjs. Root: node scripts/check-current-release.mjs. Neue datierte Checkpoint-/Restore-/Dokumentationsskripte sind verbrauchte Einmalwege. Keine alten nativen Mutationsskripte erneut ausführen.

# Tests Performed

751/751Node,52Java-Prüfklassen; neue SendControlsStateTest25Prüfungen.15neue Node-Tests inklusive vorhandener Bank außerhalb des ersten Fensters, globalem Index, Modus-/Aktivierungsreihenfolge, No-op, DryRun, striktem Schema, aktiven Transportflags, Automation, Scope/Owner-ABA, Cancellation, Teilfehlern/Unknown, fehlenden Getterpässen, Pegeländerung und optionalem Produktionsplan. Java prüft tatsächlich Extension.execute, Read/Set/Pending mit öffentlichen Interface-Proxies. Deren echte Receipts durch realen SDK-HTTP-Client und Produktionshandler verarbeitet;7Bridge-Aufrufe für zwei Feldänderungen,0Unknown. Invalides Schema erreicht die Brücke nicht. Vorgängerschemas und119Beispiele geprüft.

# Verified Working

Kandidat ${cp.buildId}; SHA256 ${cp.archiveSha256},${cp.archiveBytes}Bytes. ${cp.comparedClasses}Archivklassen+4Ressourcen bytegleich mit kompiliertem Stand;174Source+Lock unabhängig gehasht. Offline:${backup.comparedFiles}Dateien inklusive${backup.dependencyFiles}Dependencies, ZIP SHA256 ${backup.zipSha256},${backup.zipBytes}Bytes. Wiederhergestellter Server startet mit87Tools/2Ressourcen; Disconnected-Write vor Dispatch abgewiesen, eigene Sitzung beendet/unresolved0, temporärer Listener wieder frei. Kandidat nicht installiert. eebf-Archivdatei entspricht aktuellem Manifest; Health meldet passende Verbindung/Instanz ${health.state.extensionInstanceId}. Eigene gespeicherte Produktionsdatei SHA256 ${current.ownedNativeProjectSha256} unverändert. Frische öffentliche Projekt-/Root-Getter stammen aus dem vorherigen7949-Goal-Turn und sind im dortigen Report mit Request-IDs dokumentiert; dieser Block verwendet für den Laufzeitstatus nur cached Health/Debug.

# Not Verified

Neuer Send-Workflow nicht nativ in Bitwig bestätigt. Ebenso relative direkte Parameter und konstruktive Gruppenmitgliedschaft des Gesamtpakets. Keine neue Datei-Persistenz-, Wiedergabe-, Audio- oder vollständige Inhaltsprüfung. Automatisierte Public-Interface-Proxies sind kein nativer Nachweis.

# Problems

Alte Cursor-Unknown-Sitzung request20311907-1f5a-4214-9bc9-245f52cd02da bleibt ungelöst. Eigene4Testtracks und1Szene noch nicht bereinigt; gespeicherte16/12-Baseline unverändert. IDs und Konsumstatus sämtlicher nativer Einmalproben stehen in TRACK_GROUPS_HANDOVER_20261011.md. Kein Save, Quit, Neustart oder weitere native Mutation in diesem Block. Leere aktuelle Warteschlangen heben alte Unknown-Receipts nicht auf.

# Failed Attempts

Keine gescheiterten Live-Versuche. Erster vollständiger Entwicklungsstand750/750pass; vor dem finalen Build wurden frischer Modus-/Enabled-Read nach Pegel und explizite Integer-Prüfung fehlender Getterpässe ergänzt. Final751/751pass. Java-Map-Schlüsselreihenfolge besitzt keine Semantik; Node vergleicht diese Strukturen kanonisch, unabhängig von JSON-Reihenfolge.

# Technical Discoveries

Send.isEnabled ist schreibbar; ein Pegelauftrag allein beschreibt keine explizite Aktivierungsabsicht. Send.sendMode besitzt öffentliche AUTO/PRE/POST-Werte. State-/Identitätsreadback und spätere Setterbeobachtung bleiben getrennt. sendBank liefert keine stabile Destination-UUID; Modus/Enabled beweisen weder Zielroute noch hörbaren Send. isPreFader wird beobachtet, besonders AUTO nicht geraten. Native State-Abfrage bündelt die Metadaten und Revisionsvorbedingungen ohne zahlreiche einzelne MCP-Getter.

# Limitations

Nur vorhandene initialisierte Sends auf tracks.N oder cursorTrack, globaler Index muss im aktuellen Bankfenster liegen. Keine Auswahl/Paging, freien Zielrouten, Atomizität, Rückstellung oder Persistenz. Vorhandene Send-Automation blockiert Updates. Nur Modus/Aktivierung; Pegelsetter separat wiederverwendet. Native Abnahme bleibt offen.

# TODO

Gesamten gespeicherten eigenen Zustand und alte Cursor-Unklarheit durch unabhängige frische Getter klären. Nicht durch Löschen von Sitzungen, blindes Wiederholen oder Mutieren fremder Projekte umgehen. Eigene temporäre Objekte erst nach belegtem Scope/Inhalt bereinigen. Kandidat6631 bündelt c920-Gruppen,7949-Increment und Send-Controls. Kontrollierten Wechsel erst bei gesichertem eigenen Zustand durchführen. Dann Gruppenmitgliedschaft, relative Parameter samt Rückstellung, Send-Modus/Enable/Pegel samt Rückstellung, Import/Export, relevante Ereignisse und musikalischen Persistenzworkflow gemeinsam nativ abnehmen. Anforderungsmatrix bleibt729Originalanforderungen, keine Vollabdeckung behauptet.

# Recommended Next Steps

90/10-Strategie beibehalten. Nächste unabhängige offene Funktionsgruppe auswählen oder den nativen Zustand für den gebündelten Wechsel klären; keine Wiederholung verbrauchter Mini-Tests. Gesamtziel bleibt aktiv.
`;
await writeFile(join(root,'docs/SEND_CONTROLS_HANDOVER_20261011.md'),handover,{flag:'wx'});
const backupDir=join(root,'docs/send-controls-documentation-before-20261011');await mkdir(backupDir,{recursive:false});const paths=['README.md','HANDOVER.md','PROGRESS.md','docs/DEVELOPMENT_REQUIREMENTS.json','docs/DEVELOPMENT_RELEASE.json'];for(const path of paths)await writeFile(join(backupDir,path.replaceAll('/','__')),await readFile(join(root,path)),{flag:'wx'});
const requirements=await read('docs/DEVELOPMENT_REQUIREMENTS.json'),original=JSON.stringify(requirements.requirements.map(r=>[r.id,r.section,r.sourceLine,r.originalText]));assert.equal(requirements.items,729);assert.equal(requirements.sections,51);
for(const id of ['S10-L374','S27-L872']){const row=requirements.requirements.find(r=>r.id===id);assert.ok(row);row.assessment='IMPLEMENTED_WITH_SCOPE_LIMITS_NATIVE_PENDING';row.assessmentReason='Vorhandene SendBank-/Pegelsteuerung um semantisches AUTO/PRE/POST und Enable/Disable mit nativen18Revisionsvorbedingungen, späterem Setterreadback und unabhängigem State-Readback ergänzt; Batch und optionale Produktionsfelder integriert. Native Zielroute/UUID und Klang bleiben unbekannt; neue native Abnahme offen.';row.assessmentAt=timestamp;row.sourceEvidence=sourceEvidence.filter(x=>/^(?:src\/|extension\/|test\/)/.test(x.file));row.sourceEvidenceIsRuntimeVerification=false;row.localCheckpoint=cp.buildId;row.closed=false;row.nativeVerification='NOT_PROVEN_FOR_CURRENT_DEVELOPMENT_BUILD';row.testEvidence=['docs/SEND_CONTROLS_CHECKPOINT_20261011.json','docs/SEND_CONTROLS_OFFLINE_RUNTIME_20261011.json','logs/send-controls-build-final-20261011.log'];}
requirements.timestamp=timestamp;requirements.latestLocallyTestedBuild=cp.buildId;requirements.sendControls={candidateBuild:cp.buildId,installed:false,nativeVerified:false,report:'docs/SEND_CONTROLS_REPORT_20261011.json'};assert.equal(JSON.stringify(requirements.requirements.map(r=>[r.id,r.section,r.sourceLine,r.originalText])),original);await writeFile(join(root,'docs/DEVELOPMENT_REQUIREMENTS.json'),JSON.stringify(requirements,null,2)+'\n');
const development=await read('docs/DEVELOPMENT_RELEASE.json');Object.assign(development,{timestamp,latestLocallyTestedBuild:cp.buildId,latestBuiltCandidate:cp.buildId,checkpointArchive:cp.checkpointArchive,checkpointArchiveSha256:cp.archiveSha256,verification:'docs/SEND_CONTROLS_CHECKPOINT_20261011.json',candidateInstalled:false,nativeVerified:false,workingSourceHash:cp.buildId,workingSourceHashIsBuiltRelease:true,workingSourceMatchesSelected:false,workingTreeAheadOfCheckpoint:false,offlineCandidateBuild:cp.buildId,offlineCandidateRuntimeVerified:true,offlineCandidateRuntimeEvidence:'docs/SEND_CONTROLS_OFFLINE_RUNTIME_20261011.json',offlineCandidateRestoredDirectory:offline.restoredDirectory,currentHandover:'docs/SEND_CONTROLS_HANDOVER_20261011.md',currentAcceptanceReport:'docs/SEND_CONTROLS_REPORT_20261011.json',currentRuntimeObservation:{observedAt:timestamp,source:'cached_health_debug_no_native_dispatch',...report.cachedRuntimeObservation},fullGoalComplete:false});await writeFile(join(root,'docs/DEVELOPMENT_RELEASE.json'),JSON.stringify(development,null,2)+'\n');
const marker='current-development-20261011',block=`<!-- ${marker}:start -->\nAktuell: docs/SEND_CONTROLS_HANDOVER_20261011.md und SEND_CONTROLS_REPORT_20261011.json. Kandidat6631:87Tools/2Ressourcen/119Beispiele,751Node/52Java,298Archivklassen+4Ressourcen; Offline${backup.comparedFiles}Dateien samt SDK-Runtime geprüft. Send-Modus/Aktivierung mit Revision-CAS, vorhandenen Settern, späterem Readback und Produktion integriert; c920-Gruppen/7949-Increment enthalten. Kandidat nicht installiert/nativ bestätigt. Installiert/nativ geladen eebf. Alte Cursor-Unknown-Sitzung und eigene4Testtracks/1Szene erhalten; Disk-Baseline042eafaa unverändert. Gesamtauftrag51/729 offen. Nachfolgende Blöcke sind Historie.\n<!-- ${marker}:end -->`;
for(const path of paths.slice(0,3)){const text=await readFile(join(root,path),'utf8'),expression=new RegExp(`<!-- ${marker}:start -->[\\s\\S]*?<!-- ${marker}:end -->`);assert.ok(expression.test(text));await writeFile(join(root,path),text.replace(expression,block));}
const brain='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP - Produktionsentwicklung 2026-10-11.md',brainText=await readFile(brain,'utf8'),brainExpression=/<!-- production-development-current-20261011:start -->[\s\S]*?<!-- production-development-current-20261011:end -->/;assert.ok(brainExpression.test(brainText));await writeFile(join(backupDir,'SECOND_BRAIN_BEFORE.md'),brainText,{flag:'wx'});await writeFile(brain,brainText.replace(brainExpression,`<!-- production-development-current-20261011:start -->\n${handover}\n<!-- production-development-current-20261011:end -->`));
assert.equal(JSON.stringify((await read('docs/DEVELOPMENT_REQUIREMENTS.json')).requirements.map(r=>[r.id,r.section,r.sourceLine,r.originalText])),original);assert.equal((await read('docs/CURRENT_RELEASE.json')).buildId,current.buildId);assert.equal(sha(await readFile(current.extensionDestination)),current.archiveSha256);assert.equal(sha(await readFile(current.ownedNativeProjectFile)),current.ownedNativeProjectSha256);
const proofs=[];for(const path of [...paths,'docs/SEND_CONTROLS_HANDOVER_20261011.md','docs/SEND_CONTROLS_REPORT_20261011.json',brain]){const p=path.startsWith('C:')?path:join(root,path),bytes=await readFile(p);proofs.push({path:p,sha256:sha(bytes),bytes:bytes.length});}await writeFile(join(root,'docs/SEND_CONTROLS_DOCUMENTATION_READBACK_20261011.json'),JSON.stringify({timestamp,status:'DOCUMENTATION_SOURCE_SCOPE_INSTALLED_DISK_READBACK_PASS',candidateBuild:cp.buildId,installedBuild:current.buildId,originalRequirementsPreserved:true,fullGoalComplete:false,files:proofs},null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({status:report.status,candidateBuild:cp.buildId,installedBuild:current.buildId,nodeTests:751,javaTests:52,tools:87,documentsReadBack:proofs.length,originalRequirementsPreserved:true,secondBrainUpdated:true,fullGoalComplete:false}));
