import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join,resolve,basename} from 'node:path';
import {createHash} from 'node:crypto';
const root=resolve(import.meta.dirname,'..'),common=join(root,'release-candidates/note-preflight-evidence-20261010');
const sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const cp=await json(join(root,'docs/TRANSPORT_CANCELLATION_CHECKPOINT_20261011.json')),offline=await json(join(root,'docs/TRANSPORT_CANCELLATION_OFFLINE_RUNTIME_20261011.json')),source=await json(join(root,'docs/TRANSPORT_CANCELLATION_OFFLINE_SOURCE_CHECKPOINT_20261011.json')),current=await json(join(root,'docs/CURRENT_RELEASE.json'));
assert.equal(cp.nodeTests,774);assert.equal(cp.javaNames.length,52);assert.equal(offline.buildId,cp.buildId);assert.equal(offline.offlineStartupVerified,true);assert.equal(offline.tools,87);assert.equal(offline.session.unresolvedRequests,0);
const timestamp=new Date().toISOString(),docs='docs/TRANSPORT_CANCELLATION_',handover=docs+'HANDOVER_20261011.md',reportPath=docs+'REPORT_20261011.json';
const brain='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP - Produktionsentwicklung 2026-10-11.md';
const changed=['README.md','HANDOVER.md','PROGRESS.md','docs/DEVELOPMENT_RELEASE.json','docs/DEVELOPMENT_REQUIREMENTS.json',brain];
const backup=join(root,'logs','transport-cancellation-documentation-'+timestamp.replace(/[:.]/g,'-'));await mkdir(backup,{recursive:true});
for(let i=0;i<changed.length;i++)await writeFile(join(backup,i+'-'+basename(changed[i])),await readFile(resolve(root,changed[i])),{flag:'wx'});
assert.equal(sha(await readFile(current.extensionDestination)),current.archiveSha256);assert.equal(sha(await readFile(current.ownedNativeProjectFile)),current.ownedNativeProjectSha256);
const selectedManifestHash=sha(await readFile(join(root,'docs/CURRENT_RELEASE.json')));
const native=await json(join(root,docs+'NATIVE_READONLY_20261011.json'));
assert.equal(native.transportRead.value,false);assert.equal(native.transportRead.verified,true);
const health=await (await fetch('http://127.0.0.1:8875/health')).json();assert.equal(health.bitwigConnected,true);assert.equal(health.buildMatches,true);assert.equal(health.state.buildId,current.buildId);assert.equal(health.state.projectName,'Bitwig API MCP Production');
const report={timestamp,status:'TRANSPORT_CANCELLATION_AND_RECEIPT_BOUNDARIES_AUTOMATED_AND_OFFLINE_VERIFIED',buildId:cp.buildId,archiveSha256:cp.archiveSha256,archiveBytes:cp.archiveBytes,nodeTests:774,javaTests:52,archiveClasses:cp.comparedClasses,resources:4,tools:87,mcpResources:2,examples:121,sourceFilesPlusLock:174,offlineEvidence:docs+'OFFLINE_RUNTIME_20261011.json',installed:false,nativeVerified:false,installedBuild:current.buildId,nativeReadOnlyEvidence:docs+'NATIVE_READONLY_20261011.json',currentRuntimeObservation:health,changes:['MCP signal forwarded separately from native payload to existing transport position helper','Cancellation checked between asynchronous reads and between known preparation and final position command','Known preparation and final receipt retained on later cancellation','Missing/inconsistent/unknown execution receipts stop immediately without further reads or retry','Lost first preparation response classified conservatively as execution unknown','Local journal failure exposes filesystem code only, without path or raw payload'],regressionHistory:{preFixEvidence:docs+'PRE_FIX_REPRODUCTION_20261011.json',newRegressionTests:7,firstTargetedRun:'12 passed, 7 failed; one initial test harness schema error subsequently corrected; other six reproduced actual helper failures',afterFixTargeted:42,firstFullBuild:'773/774; existing group journal test stopped at BATCH_JOURNAL_WRITE_FAILED after known action',journalRecheck:'13/13 and 17/17 passed; filesystem rename diagnostic40/40 passed',journalFailureCause:'UNKNOWN; transient local write failure not independently attributed; no native retry or speculative journal rewrite',finalFullBuild:774},oldUnknownReceiptsPreserved:true,liveTemporaryObjectsPreserved:true,selectedManifestUnchanged:true,storedProjectUnchanged:true,requirementCategoriesChanged:false,fullGoalComplete:false};
const summary=`Aktuell: ${handover}. Kandidat ${cp.buildId.slice(0,8)}:87Tools/2Ressourcen/121Beispiele,774Node/52Java,298Archivklassen+4Ressourcen; wiederhergestellte Offline-Runtime geprüft. Positionsabbruch und Teilreceipts korrigiert; alle bisherigen Produktionsänderungen enthalten. Nicht installiert/nativ bestätigt; geladen eebf. Aktuelles eigenes Projekt und isPlaying=false über öffentliche Getter bestätigt. Ursprüngliche Unknown-Belege und gespeicherte042eafaa-Baseline erhalten. Gesamtauftrag51/729 offen. Nachfolgende Blöcke sind Historie.`;
for(const file of ['README.md','HANDOVER.md','PROGRESS.md']){
 const path=join(root,file),body=await readFile(path,'utf8'),block='<!-- current-development-20261011:start -->\n'+summary+'\n<!-- current-development-20261011:end -->';
 assert.match(body,/<!-- current-development-20261011:start -->[\s\S]*?<!-- current-development-20261011:end -->/);
 await writeFile(path,body.replace(/<!-- current-development-20261011:start -->[\s\S]*?<!-- current-development-20261011:end -->/,block));
}
const reqPath=join(root,'docs/DEVELOPMENT_REQUIREMENTS.json'),requirements=await json(reqPath);
const originalRows=r=>JSON.stringify(r.requirements.map(x=>[x.id,x.section,x.sectionTitle,x.sourceLine,x.originalText]));
const scopeBefore=originalRows(requirements),scopeHash=requirements.originalScopeHash;
assert.equal(requirements.requirements.length,729);requirements.latestLocallyTestedBuild=cp.buildId;
requirements.transportCancellation={timestamp,buildId:cp.buildId,report:reportPath,implemented:true,automatedVerified:true,nativeVerified:false};
for(const id of ['S7-L250','S7-L251']){const row=requirements.requirements.find(r=>r.id===id);assert.ok(row);row.transportCancellationEvidence=reportPath;}
await writeFile(reqPath,JSON.stringify(requirements,null,2)+'\n');
const reread=await json(reqPath);assert.equal(originalRows(reread),scopeBefore);assert.equal(reread.originalScopeHash,scopeHash);
const devPath=join(root,'docs/DEVELOPMENT_RELEASE.json'),dev=await json(devPath);
Object.assign(dev,{timestamp,latestLocallyTestedBuild:cp.buildId,latestBuiltCandidate:cp.buildId,checkpointArchive:cp.checkpointArchive,checkpointArchiveSha256:cp.archiveSha256,verification:docs+'CHECKPOINT_20261011.json',candidateInstalled:false,nativeVerified:false,workingSourceHash:cp.buildId,workingSourceHashIsBuiltRelease:true,workingSourceMatchesSelected:false,workingTreeAheadOfCheckpoint:false,offlineCandidateBuild:cp.buildId,offlineCandidateRuntimeVerified:true,offlineCandidateRuntimeEvidence:docs+'OFFLINE_RUNTIME_20261011.json',offlineCandidateRestoredDirectory:offline.restoredDirectory,currentHandover:handover,implementationHandover:handover,currentAcceptanceReport:reportPath,currentRuntimeObservation:health,fullGoalComplete:false});
await writeFile(devPath,JSON.stringify(dev,null,2)+'\n');
const text=`# Project

Bitwig API MCP; ${common}.

# Date

${timestamp}, Europe/Berlin.

# Goal

Bestehenden Gesamtauftrag51/729 nach neuem Master fortsetzen. Vorhandenen mehrstufigen Transportpositionsablauf gegen MCP-Abbruch und verlorene Receipts absichern. Kein zweiter Transportweg.

# Starting State

Bitwig lief bereits; kein Neustart erforderlich. Installiert eebf, vorausgehender Kandidat3c29 offline geprüft. Eigene Produktion und gestoppter Transport jetzt über echte öffentliche Getter unabhängig bestätigt; das beweist keine neue Kandidatenabnahme.4eigene temporäre Tracks/1Szene und frühere Unknown-Sitzungen bleiben erhalten.

# Work Performed

Abbruchsignal als separaten vierten Helperparameter weitergegeben, damit es nicht in native JSON-Payloads gelangt. Vor und nach asynchronen Vorabreads sowie zwischen Vorbereitung, abschließendem Positionsbefehl und Getterprüfung auf Abbruch prüfen. Bei bestätigtem Priming und späterem Abbruch executed=true/PARTIAL_EXECUTION samt Primingreceipt; nach bestätigtem Schlussbefehl auch dessen Receipt behalten. Fehlende/widersprüchliche/Unknown-Receipts verhindern weitere Getter und Befehle. Verlust der ersten Setterantwort jetzt konservativ EXECUTION_UNKNOWN. Bereits dispatchte Befehle werden nicht storniert. Keine Wiederholung/Rückstellung.

Bestehendes Batchjournal um pfadfreien filesystemCode bei lokalen Schreibfehlern ergänzt. Keine Journal-Retrylogik oder Ursachenbehauptung.

# Changed Files

Gemeinsame src/transport-position.mjs, src/server.mjs, src/batch-journal.mjs, test/transport-position.test.mjs, README.md; generiertes build-info.json und Toolsdokumentation. Neue datierte Root-Prüfskripte/JSON-Belege; aktuelle README/HANDOVER/PROGRESS und Entwicklungsmetadaten. Original729Zeilen und Kategorien unverändert; nur additive Positions-Evidenz.

# Tools Used

PowerShell, Node/MCP-SDK1.32.0, Java21, bestehender build.ps1, Bitwig-API-Skill mit installierten API25-Dokumenten, lokaler Bitwig-MCP für zwei reine Getter. Kein neues Tool/Dependency und keine Audio-/Sicherheits-/Konfigurationsänderung.

# Commands

node --test test/transport-position.test.mjs; gemeinsamer build.ps1; node scripts/check-current-release.mjs. Datierten Checkpoint-/Reproduktions-/Dokumentationsskripte sind verbrauchte Einmalwege, nicht erneut starten oder Belege überschreiben.

# Tests Performed

Sieben neue Regressionstests: registrierter Handler nach Primingabbruch, bereits abgebrochen, Abbruch beim letzten Vorabread, verlorene Primingantwort, widersprüchliche Primingreceipts, Unknown-Schlussreceipt, Abbruch nach bekanntem Schlussreceipt. Eingefrorenen3c29-Handler separat mit Service-Fixture geprüft: führt Schlussbefehl trotz Abort aus. Anschließend42gezielte Tests bestanden. Final774/774Node und52Java bestanden.

# Verified Working

Kandidat ${cp.buildId}, ArchivSHA256 ${cp.archiveSha256},${cp.archiveBytes}Bytes.298Klassen+4Ressourcen bytegleich mit frischem Kompilat;174Source+Lock unabhängig bestätigt. Offline ${source.comparedFiles}Dateien; tatsächlicher Restore startet,87Tools/2Ressourcen gelesen, Disconnected-Write vor Dispatch abgewiesen, eigene Sitzung beendet/unresolved0 und Listener erneut gebunden. Installiertes eebf und gespeicherte042eafaa-Datei hashgleich. Native Getter nur aktueller Projektname/Root und isPlaying=false.

# Not Verified

Neuer Kandidat nicht installiert/nativ geladen. Gruppenmitgliedschaft, DirectParameterIncrement, SendControls, gemischter Datei-Produktionsablauf, neue Ereignisse und Persistenz weiterhin gemeinsam nativ abnehmen. Keine Audio-/vollständigen Inhalts-/Arranger-Timeline-/Automationspunktbelege.

# Problems

Erster Vollbuild773/774: vorhandener Gruppenjournaltest stoppte wegen BATCH_JOURNAL_WRITE_FAILED nach bekannter Action vor Unknown-Move. Isolierter Test zunächst gleich gescheitert, später13/13 sowie17/17bestanden; final774/774. Ursache UNKNOWN,40lokale Renameproben fehlerfrei; kein Zusammenhang mit Positionsfix bewiesen. Diagnosecode hilft bei Wiederholung. Andere offene/ungespeicherte Tabs aktuell nicht vollständig inventarisiert; eigene aktive Projektidentität allein erlaubt keinen Quit/Restart.

# Failed Attempts

Erster Vorabtest12/19; darunter eine fehlerhafte Schema-Parse-Annahme im neu geschriebenen registrierten Handlertest, korrigiert auf z.object(schema). Der eingefrorene alte registrierte Handler wurde anschließend unabhängig reproduziert. Restoreskript führte den Offline-Verifier bereits erfolgreich samt Beleg aus; ein redundanter anschließender Direktaufruf ohne erforderlichen Verzeichnispfad scheiterte vor weiteren Aktionen mit ERR_INVALID_ARG_TYPE. Kein Restore oder erfolgreicher Verifier wurde wiederholt. Fehlgeschlagenes erstes Vollbuildlog bleibt logs/transport-cancellation-build-20261011.log erhalten; erfolgreicher Build logs/transport-cancellation-final-build-20261011.log.

# Technical Discoveries

Abbruchsignal im oberen MCP-Adapter reicht nicht aus, wenn ein mehrstufiger Unterhandler es verwirft. Erfolg/verified ohne explizites boolesches executed ist kein belastbarer Ausführungsbeleg für einen vorbereiteten Folgewrite. Ein bekannter Vorbereitungseffekt bleibt auch bei abgebrochenem Hauptschritt Teil des Resultats.

# Limitations

Tests verwenden öffentliche Service-/API-Fixtures und echte Offline-SDK-Runtime, keine neue DAW-Mutation. Signal kann bereits laufende native Befehle nicht zurücknehmen. Kein Gesamtabschluss51/729.

# TODO

Gebündelte native Abnahme des aktuellen Gesamtcandidate statt älterer Zwischenbuilds vorbereiten. Eigene Daten frisch prüfen; andere Tabs vor sicherem Reload klären. Original-Unknown nicht löschen/umdeuten, keine verbrauchten Mutationsskripte wiederholen.

# Recommended Next Steps

Aktuellen5258-Gesamtkandidaten bei gesicherter Reloadsituation übernehmen, dann Gruppen/MIDI-WAV-Produktion/Parameter/Sends/Ereignisse/Export/Persistenz gemeinsam abnehmen. Bis dahin eebf selektiert. Second-Brain-Übergabe enthält denselben aktuellen Entwicklungsstand.
`;
await writeFile(join(root,handover),text,{flag:'wx'});await writeFile(join(root,reportPath),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
const oldBrain=await readFile(brain,'utf8');assert.ok(!oldBrain.includes('<!-- transport-cancellation-current-20261011:start -->'));
await writeFile(brain,'<!-- transport-cancellation-current-20261011:start -->\n'+text+'<!-- transport-cancellation-current-20261011:end -->\n\n'+oldBrain);
assert.equal(sha(await readFile(join(root,'docs/CURRENT_RELEASE.json'))),selectedManifestHash);assert.equal(sha(await readFile(current.extensionDestination)),current.archiveSha256);assert.equal(sha(await readFile(current.ownedNativeProjectFile)),current.ownedNativeProjectSha256);
const files=[];for(const path of [...changed,handover,reportPath]){const b=await readFile(resolve(root,path));files.push({path,sha256:sha(b),bytes:b.length});}
await writeFile(join(root,docs+'DOCUMENTATION_READBACK_20261011.json'),JSON.stringify({timestamp,status:'DOCUMENTATION_SOURCE_SCOPE_SELECTED_RELEASE_AND_STORED_PROJECT_READBACK_PASS',files,originalScopeHash:scopeHash,originalRequirements:729,selectedManifestUnchanged:true,installedArchiveUnchanged:true,storedProjectUnchanged:true,nativeVerified:false,fullGoalComplete:false},null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:'TRANSPORT_DOCUMENTATION_AND_SECOND_BRAIN_UPDATED',buildId:cp.buildId,files:files.length,fullGoalComplete:false}));
