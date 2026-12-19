import assert from 'node:assert/strict';import {readFile,writeFile,mkdir} from 'node:fs/promises';import {createHash} from 'node:crypto';import {join,resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..'),common=join(root,'release-candidates/note-preflight-evidence-20261010'),timestamp=new Date().toISOString(),sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,'')),read=p=>json(join(root,p));
const current=await read('docs/CURRENT_RELEASE.json'),cp=await read('docs/PRODUCTION_FILE_CLIPS_CHECKPOINT_20261011.json'),offline=await read('docs/PRODUCTION_FILE_CLIPS_OFFLINE_RUNTIME_20261011.json'),backup=await read('docs/PRODUCTION_FILE_CLIPS_OFFLINE_SOURCE_CHECKPOINT_20261011.json');
assert.equal(cp.nodeTests,766);assert.equal(cp.javaNames.length,52);assert.equal(offline.tools,87);assert.equal(offline.resources,2);assert.equal(offline.offlineStartupVerified,true);assert.equal(offline.session.unresolvedRequests,0);assert.equal(offline.buildId,cp.buildId);assert.equal(sha(await readFile(current.extensionDestination)),current.archiveSha256);assert.equal(sha(await readFile(current.ownedNativeProjectFile)),current.ownedNativeProjectSha256);
const health=await fetch('http://127.0.0.1:8875/health',{signal:AbortSignal.timeout(8000)}).then(r=>r.json());assert.equal(health.bitwigConnected,true);assert.equal(health.buildMatches,true);assert.equal(health.state.buildId,current.buildId);
const protectedFiles=['docs/CURRENT_RELEASE.json','docs/TRACK_GROUPS_NAVIGATION_RESUME_NATIVE_20261011.json','docs/NATIVE_ROOT_RECOVERY_FINAL_STATE_20261011.json'],protectedBefore={};for(const p of protectedFiles)protectedBefore[p]=sha(await readFile(join(root,p)));
const paths=['README.md','HANDOVER.md','PROGRESS.md','docs/DEVELOPMENT_RELEASE.json','docs/DEVELOPMENT_REQUIREMENTS.json'],backupDir=join(root,'docs/production-file-clips-documentation-before-20261011');await mkdir(backupDir,{recursive:false});for(const p of paths)await writeFile(join(backupDir,p.replaceAll('/','_')),await readFile(join(root,p)),{flag:'wx'});
const changedFiles=['src/production.mjs','src/launcher-file.mjs','src/server.mjs','test/production-file-clips.test.mjs','test/production-http.test.mjs','test/error-contract-http.test.mjs','README.md','docs/PRODUCTION_WORKFLOWS.md','docs/MCP_TOOLS.md','docs/EXAMPLES.md'];const sourceEvidence=[];for(const file of changedFiles)sourceEvidence.push({file,sha256:sha(await readFile(join(common,file)))});
const report={timestamp,status:'MIXED_FILE_CLIP_PRODUCTION_IMPLEMENTED_FULL_BUILD_AND_OFFLINE_PASS_NATIVE_PENDING',candidateBuild:cp.buildId,installedBuild:current.buildId,candidateInstalled:false,nativeFileProductionVerified:false,fullGoalComplete:false,checkpoint:cp,offline,backup,changedFiles,sourceEvidence,projectMutationsThisTurn:0,priorUnknownReceiptsCleared:false,projectFileSha256:current.ownedNativeProjectSha256,installedArchiveSha256:current.archiveSha256,actualNativeLastReadback:'docs/NATIVE_ROOT_RECOVERY_FINAL_STATE_20261011.json',currentCachedHealth:{buildId:health.state.buildId,extensionInstanceId:health.state.extensionInstanceId,connected:health.bitwigConnected,buildMatches:health.buildMatches,projectName:health.state.projectName,playing:health.state.playing},requirementRowsUpdated:['S9-L338','S19-L670'],requirementCategoriesChanged:false,original729ScopePreserved:true};
const handover=`# Project

Bitwig API MCP; bestehender gemeinsamer Runtime-Quellstand release-candidates/note-preflight-evidence-20261010.

# Date

${timestamp}, Europe/Berlin.

# Goal

Bestehenden Gesamtauftrag51Abschnitte/729Originalanforderungen und neueren Master fortsetzen. Tatsächliche Lücke schließen: bitwig_build_production unterstützte nur erzeugte MIDI-Noten/Patterns, obwohl ein einzelner SMF0-/WAV-Import bereits existierte. Gemischte musikalische Aufträge jetzt über denselben Importpfad ermöglichen. Gesamtziel aktiv, nicht vollständig erreicht.

# Starting State

Letzter Block war verifizierter nativer Fortschritt: eigene Produktion auf Root-Ansicht, Trackbank0,20Nicht-Master-Tracks/allArms=false und vierTransportflags=false wiederhergestellt. Beleg NATIVE_ROOT_RECOVERY_HANDOVER_20261011.md. Gespeicherte16/12-Baseline042eafaa unverändert;4eigene Testtracks/1Szene live erhalten. Installiert eebf, Kandidat6631 mit87Tools/751Node/52Java offline geprüft und nicht installiert. Keine Wiederholung verbrauchter nativer Proben.

# Work Performed

Vorhandenes Produktionsclipschema additiv um source:{path,sha256}, expectedClipName und mandatory lengthMode=source ergänzt. WAV auf Audio/Hybrid, SMF0 auf Instrument/Hybrid. MIDI-Noten/Patterns unverändert; gleiche Abschnitte/Tracks können unterschiedliche Cliparten enthalten. Dateiclips erzeugen keinen leeren MIDI-Clip und keine erfundenen Noten. Import verwendet bestätigte neue Track-ID und neue Szene aus Batchreferenzen. section.lengthBeats gilt ausschließlich für erzeugte Notenclips; Dateiclips behalten Quelldauer und bestätigen diese nicht.

Alle unterschiedlichen Dateiquellen vor executeBatch über vorhandenen inspectLauncherFile prüfen: absolut/lokal/regulär/ohne Symlink/Junction, SHA256, max8MiB und unterstützter Container. Fehler einer späteren Quelle verhindert schon erste Szene/Track. Cancellation berücksichtigt. Der bestehende Import prüft unmittelbar vor öffentlichem insertFile erneut. Ein Plan-DryRun liest weder Dateien noch DAW-Zustand; filePreflightPerformed=false.

Bestehender Import erhält optionale explizite disarmTarget=true. Erst nach allen möglicherweise automatisch scharfschaltenden Cursorbindungen exacten gepinnten Zieltrack entschärfen: öffentliche Scope-/ID-/Name-/Pin-/Slot-/Bank-/Transport-/Revisionsvorbedingungen und Extensioninstanz/CAS. Vorhandenen nativen Setter mit zwei späteren Getterpässen plus unabhängiger Arm-Abfrage wiederverwenden. Kein neuer Java-Mutationspfad. Default ohne Option bleibt unverändert: armed wird abgewiesen. Import-DryRun entschärft nichts.

preparationEffects behält den Arm-Setterreceipt auch bei späterem Dateifehler, Import-No-op oder Unknown. Bekannte Vorbereitung wird nicht als executed=false verborgen. Kein Re-arm/Retry/Rollback. Fehlender expliziter ganzzahliger getterPasses-Nachweis verhindert nun auch beim Import selbst die Verifikationsmeldung. Produktionsplan fordert Entschärfen nur für frisch erzeugte IDs an und behält finalen Disarm-vor-Unmute-Ablauf.87Tools,2Ressourcen und121schemagültige Beispiele.

# Changed Files

${changedFiles.map(f=>'- '+f).join('\n')}

Root-Checkpoint-/Restore-/Dokumentationsskripte, neue datierte Report-/Handoverdateien, aktuelle Rootstatusblöcke und Second Brain. Keine Javaquellen, neue Dependencies, installierte Runtime oder gespeicherte Produktionsdatei verändert.

# Tools Used

PowerShell, Node.js, Java21, bestehendes MCP-SDK1.32.0, realer lokaler SDK-/HTTP-Vertrag, vorhandene Batch-/Import-/Setterhandler und installierte öffentliche API25. Skill bitwig-control-surface-api war bereits angewandt. Öffentliche InsertionPoint.insertFile(String)-Dokumentation lokal geprüft: möglicher stiller No-op, deshalb vorhandener nativer Inhalt-/Namensreadback erforderlich. Kein nativer Live-Schreibauftrag in diesem Block.

# Commands

Gemeinsamer Stand: node --test test/production-file-clips.test.mjs test/production-http.test.mjs test/production-patterns.test.mjs test/production-sends.test.mjs test/track-group.test.mjs; ./build.ps1; node scripts/verify-source.mjs. Root: node scripts/check-current-release.mjs. Neue datierte Checkpoint-/Release-/Restore-/Dokumentationsskripte sind verbrauchte Einmalwege. Nicht erneut starten, alte Journale nicht überschreiben.

# Tests Performed

Gezielte34Tests und anschließend53Tests bestanden; vollständiger Build766/766Node und52Java-Prüfklassen bestanden.15neue Node-Tests einschließlich gemischtem Plan, strikten Konflikt-/Typ-/Längenverträgen, fehlenden/geänderten/invaliden Quellen vor DAW-Zugriff, später fehlender Quelle vor erster Mutation, Cancellation, Defaultarmed-Sperre, Auto-arm→expliziterDisarm→Import, fehlenden Getterpässen, known/unknown/lost Setterantworten, Scopewechsel vor Setter und Dateiersetzung nach bekanntem Disarm. Vollständige Produktionskomposition über vorhandenen Batchdispatcher und realen Importhandler mit öffentlichen Service-Fixtures; SDK-/HTTP-Prüfung der neuen Schemata, Planvalidierung und Preflightfehler vor nativen Befehlen. Diese Fixtures sind keine native Bitwig-Abnahme.

# Verified Working

Kandidat ${cp.buildId}, ArchivSHA256 ${cp.archiveSha256},${cp.archiveBytes}Bytes. ${cp.comparedClasses}Klassen+4Ressourcen bytegleich mit frischem Kompilat;174Source+Lock unabhängig bestätigt. Vollständiges Buildlog SHA256 ${cp.buildLogSha256}. Offline${backup.comparedFiles}Dateien/${backup.dependencyFiles}Dependencies; ZIP${backup.zipBytes}Bytes, SHA256 ${backup.zipSha256}. Tatsächlich wiederhergestellter Server startet, SDK entdeckt87Tools/2Ressourcen und liest beide; Disconnected-Write vor Dispatch abgewiesen, eigene Sitzung beendet/unresolved0, temporärer Listener wieder frei. Archiv/Quellencheckpoint unveränderlich neu angelegt. Installiertes eebf-Archiv und gespeicherte042eafaa-Produktionsdatei erneut hashbestätigt. Aktuelle Verbindung und passende Build-/Instanz aus Health; aktuelle nativen Objektgetter stammen ausdrücklich aus vorigem Recoveryblock.

# Not Verified

Kandidatddd97bcd nicht installiert oder nativ geladen. Gemischter Produktions-Dateiworkflow und explizite Importvorbereitung nicht nativ in Bitwig abgenommen. Konstruktive Gruppenmitgliedschaft, DirectParameterIncrement und SendControls ebenfalls weiter offen. Importierte Dateilänge, vollständige MIDI-/Audio-/Automationinhalte, tatsächlich konsumierte Bytes, Arranger-Timeline, Klang und neue Persistenzprüfung unbestätigt.

# Problems

Alte Cursor-Unknown-Anfrage20311907-1f5a-4214-9bc9-245f52cd02da bleibt erhalten; unabhängige Wiederherstellung klärt deren Ausgang nicht.4eigene Testtracks/1Szene live unbereinigt. Keine frische Inventur fremder offener/ungespeicherter Tabs; Quit/Restart daher nicht aus aktiver eigener Projektidentität ableiten. Lese-/Schreibschema cached Codextools kann älter sein; tatsächlicher Kandidat besitzt87Tools.

# Failed Attempts

Kein gescheiterter nativer Versuch in diesem Block. Gezielte Tests und erster vollständiger Build ohne Fehler. Fehlende Quelldateien, Hash-/Containerfehler, Auto-arm ohne Opt-in, fehlende Getterpässe, SetterUnknown und Dateiaustausch nach Disarm wurden absichtlich als Negativfälle geprüft und sicher gestoppt.

# Technical Discoveries

Dateiquellen im Produktionsplan müssen vor erster Strukturmutation geprüft werden; Prüfung erst beim jeweiligen Import lässt bei spät fehlender Datei unnötige Teilproduktion zurück. Cursorbindung kann vor Import auto-arm erzeugen. Entschärfen muss deshalb nach allen Bindungen und unter vollständigem nativem Scope passieren. Ein Teilreceipt für Arm bleibt relevant, auch wenn noch kein Import dispatcht wurde. insertFile meldet öffentliche Ausführung, keine Dateibyte-/Format-/Klanggarantie; mehrere unabhängige Inhalts-/Metadatenprüfungen bleiben nötig.

# Limitations

Gleiche vorhandene Importgrenzen: einspuriges SMF0/PPQ oder RIFF/WAVE-PCM16/24 mono/stereo, max8MiB pro Quelle. Keine URLs/UNC/Umleitungen/MP3/Multitrack-MIDI. Kein automatisches Zuschneiden auf Abschnittslänge. Kein öffentlicher frei editierbarer Arrangerimport erfunden. Batch bleibt max512Schritte,16Tracks,32Abschnitte und8192explizite Noten. Keine Atomizität oder Rollbackgarantie; Dateiänderung nach Disarm darf bekannte Arm-Wirkung zurücklassen.

# TODO

Originalanforderungen weiter gebündelt vervollständigen. Beim sicheren Reload den aktuellen Gesamtcandidate statt6631 verwenden; dieser enthält Gruppen-, DirectParameterIncrement-, SendControls- und Datei-Produktionsänderungen. Gruppenmitgliedschaft/relativeParameter/SendControls/Datei-Produktionsablauf/Ereignisse/Persistenz gemeinsam nativ abnehmen. Eigene temporäre Daten erst nach frischer Identitäts-/Inhaltsprüfung bereinigen. Original729Zeilen bleiben erhalten, keine pauschalen Abschlusszahlen.

# Recommended Next Steps

Weitere tatsächlich fehlende Kern-/Produktionsfunktionen im gemeinsamen Stand gebündelt entwickeln. Native Reload-/Abnahmesituation mit gesicherten eigenen Daten und geklärten anderen Tabs herstellen; danach neuen Gesamtcandidate prüfen. Aktuelles eebf bleibt bis dahin selektiert, Rückfallarchiv im aktuellen Manifest erhalten.
`;
await writeFile(join(root,'docs/PRODUCTION_FILE_CLIPS_REPORT_20261011.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});await writeFile(join(root,'docs/PRODUCTION_FILE_CLIPS_HANDOVER_20261011.md'),handover,{flag:'wx'});
const requirements=await read('docs/DEVELOPMENT_REQUIREMENTS.json'),original=JSON.stringify(requirements.requirements.map(r=>[r.id,r.section,r.sourceLine,r.originalText]));requirements.timestamp=timestamp;requirements.latestLocallyTestedBuild=cp.buildId;requirements.productionFileClips={candidateBuild:cp.buildId,installed:false,nativeVerified:false,report:'docs/PRODUCTION_FILE_CLIPS_REPORT_20261011.json',handover:'docs/PRODUCTION_FILE_CLIPS_HANDOVER_20261011.md',scope:'Newer master mixed audio/MIDI high-level production; existing729 rows retained and no category closed.'};
for(const id of report.requirementRowsUpdated){const item=requirements.requirements.find(r=>r.id===id);assert.ok(item);item.productionFileClipsEvidence={candidateBuild:cp.buildId,report:'docs/PRODUCTION_FILE_CLIPS_REPORT_20261011.json',nativeVerified:false,scope:id==='S9-L338'?'Explicit post-navigation guarded arm=false preparation with retained partial receipt.':'Existing file-import content-presence/expected-name verification composed into production; full contents not proved.'};}
assert.equal(JSON.stringify(requirements.requirements.map(r=>[r.id,r.section,r.sourceLine,r.originalText])),original);await writeFile(join(root,'docs/DEVELOPMENT_REQUIREMENTS.json'),JSON.stringify(requirements,null,2)+'\n');
const development=await read('docs/DEVELOPMENT_RELEASE.json');Object.assign(development,{timestamp,latestLocallyTestedBuild:cp.buildId,latestBuiltCandidate:cp.buildId,checkpointArchive:cp.checkpointArchive,checkpointArchiveSha256:cp.archiveSha256,verification:'docs/PRODUCTION_FILE_CLIPS_CHECKPOINT_20261011.json',candidateInstalled:false,nativeVerified:false,workingSourceHash:cp.buildId,workingSourceHashIsBuiltRelease:true,workingSourceMatchesSelected:false,workingTreeAheadOfCheckpoint:false,offlineCandidateBuild:cp.buildId,offlineCandidateRuntimeVerified:true,offlineCandidateRuntimeEvidence:'docs/PRODUCTION_FILE_CLIPS_OFFLINE_RUNTIME_20261011.json',offlineCandidateRestoredDirectory:offline.restoredDirectory,implementationHandover:'docs/PRODUCTION_FILE_CLIPS_HANDOVER_20261011.md',currentHandover:'docs/PRODUCTION_FILE_CLIPS_HANDOVER_20261011.md',currentAcceptanceReport:'docs/PRODUCTION_FILE_CLIPS_REPORT_20261011.json',fullGoalComplete:false});await writeFile(join(root,'docs/DEVELOPMENT_RELEASE.json'),JSON.stringify(development,null,2)+'\n');
const marker='current-development-20261011',block=`<!-- ${marker}:start -->\nAktuell: docs/PRODUCTION_FILE_CLIPS_HANDOVER_20261011.md und PRODUCTION_FILE_CLIPS_REPORT_20261011.json. Kandidatddd97bcd:87Tools/2Ressourcen/121Beispiele,766Node/52Java,298Archivklassen+4Ressourcen; Offline${backup.comparedFiles}Dateien samt SDK-Runtime geprüft. Gemischte WAV-/SMF0-Produktionsclips mit globaler Datei-Prüfung vor erster Mutation, ausdrücklichem Entschärfen nach Bindung und erhaltenen Teilreceipts implementiert. Gruppen/DirectParameterIncrement/SendControls enthalten. Nicht installiert/nativ bestätigt; geladen eebf. Letzter nativer Readback: Root-/Bank0/all20Arms=false, vierFlags=false, siehe NATIVE_ROOT_RECOVERY_HANDOVER. Alte Unknown-Belege und eigene4Testtracks/1Szene erhalten, gespeicherte042eafaa-Baseline unverändert. Gesamtauftrag51/729 offen. Nachfolgende Blöcke sind Historie.\n<!-- ${marker}:end -->`;
for(const p of paths.slice(0,3)){const text=await readFile(join(root,p),'utf8'),expression=new RegExp(`<!-- ${marker}:start -->[\\s\\S]*?<!-- ${marker}:end -->`);assert.ok(expression.test(text));await writeFile(join(root,p),text.replace(expression,block));}
const brain='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP - Produktionsentwicklung 2026-10-11.md',brainText=await readFile(brain,'utf8');assert.ok(!brainText.includes('<!-- production-file-clips-current-20261011:start -->'));await writeFile(join(backupDir,'SECOND_BRAIN_BEFORE.md'),brainText,{flag:'wx'});await writeFile(brain,`<!-- production-file-clips-current-20261011:start -->\n${handover}\n<!-- production-file-clips-current-20261011:end -->\n\n${brainText}`);
assert.equal(JSON.stringify((await read('docs/DEVELOPMENT_REQUIREMENTS.json')).requirements.map(r=>[r.id,r.section,r.sourceLine,r.originalText])),original);for(const p of protectedFiles)assert.equal(sha(await readFile(join(root,p))),protectedBefore[p]);assert.equal(sha(await readFile(current.extensionDestination)),current.archiveSha256);assert.equal(sha(await readFile(current.ownedNativeProjectFile)),current.ownedNativeProjectSha256);
const proofs=[];for(const p of [...paths,'docs/PRODUCTION_FILE_CLIPS_HANDOVER_20261011.md','docs/PRODUCTION_FILE_CLIPS_REPORT_20261011.json',brain]){const path=p.startsWith('C:')?p:join(root,p),bytes=await readFile(path);proofs.push({path,sha256:sha(bytes),bytes:bytes.length});}await writeFile(join(root,'docs/PRODUCTION_FILE_CLIPS_DOCUMENTATION_READBACK_20261011.json'),JSON.stringify({timestamp,status:'DOCUMENTATION_ORIGINAL_SCOPE_SOURCE_AND_INSTALLED_DISK_READBACK_PASS',candidateBuild:cp.buildId,installedBuild:current.buildId,originalRequirementsPreserved:true,protectedFilesUnchanged:true,fullGoalComplete:false,files:proofs},null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({status:report.status,candidateBuild:cp.buildId,installedBuild:current.buildId,nodeTests:766,javaTests:52,tools:87,documentsReadBack:proofs.length,originalRequirementsPreserved:true,secondBrainUpdated:true,fullGoalComplete:false}));
