import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
const root=resolve(import.meta.dirname,'..'),json=async p=>JSON.parse((await readFile(join(root,p),'utf8')).replace(/^\uFEFF/,'')),sha=b=>createHash('sha256').update(b).digest('hex');
const release=await json('docs/CURRENT_RELEASE.json'),sw=await json('docs/LAUNCHER_AUTOARM_RELEASE_SWITCH_20261011.json'),http=await json('docs/LAUNCHER_AUTOARM_INSTALLED_HTTP_20261011.json'),native=await json('docs/LAUNCHER_AUTOARM_NATIVE_BUNDLED_20261011.json'),offline=await json('docs/LAUNCHER_AUTOARM_OFFLINE_SOURCE_CHECKPOINT_20261011.json'),oldNative=await json('docs/LAUNCHER_FILE_NATIVE_BUNDLED_20261011.json'),playback=await json('docs/LAUNCHER_FILE_NATIVE_CONTINUATION_20261011.json');
assert.ok(native.session,'Native Sitzung muss beendet sein');assert.equal(native.unknownExecution,false);assert.equal(native.session.unresolvedRequests,0);assert.equal(native.session.ownSessionTerminated,true);assert.equal(http.buildId,release.buildId);assert.equal(sw.buildId,release.buildId);assert.equal(http.tools,84);assert.equal(sha(await readFile(release.extensionDestination)),release.archiveSha256);assert.equal(sha(await readFile(release.ownedNativeProjectFile)),release.ownedNativeProjectSha256);
const vault='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP - Produktionsentwicklung 2026-10-11.md',backup=join(root,'logs/launcher-autoarm-native-docs-before-20261011');await mkdir(backup);for(const p of ['README.md','HANDOVER.md','PROGRESS.md','docs/DEVELOPMENT_RELEASE.json','docs/CURRENT_RELEASE.json','docs/DEVELOPMENT_REQUIREMENTS.json'])await writeFile(join(backup,p.replaceAll('/','__')),await readFile(join(root,p)),{flag:'wx'});const oldVault=await readFile(vault,'utf8');await writeFile(join(backup,'SECOND_BRAIN.md'),oldVault,{flag:'wx'});
const timestamp=new Date().toISOString(),report={timestamp,status:native.status,buildId:release.buildId,archiveSha256:release.archiveSha256,selectedRuntimeDirectory:release.releaseDirectory,tools:84,resources:2,examples:114,nodeTests:700,javaTestClasses:49,archiveClasses:295,archiveResources:4,sourceFilesPlusLock:166,offlineFilesCompared:4333,offlineZip:offline.zip,offlineZipSha256:offline.zipSha256,installationEvidence:'docs/LAUNCHER_AUTOARM_RELEASE_SWITCH_20261011.json',installedHttpEvidence:'docs/LAUNCHER_AUTOARM_INSTALLED_HTTP_20261011.json',nativeEvidence:'docs/LAUNCHER_AUTOARM_NATIVE_BUNDLED_20261011.json',historicalPersistenceEvidence:'docs/LAUNCHER_FILE_NATIVE_BUNDLED_20261011.json',historicalPlaybackEvidence:'docs/LAUNCHER_FILE_NATIVE_CONTINUATION_20261011.json',savedProjectEvidence:'docs/LAUNCHER_AUTOARM_NATIVE_SAVE_QUIT_READBACK_20261011.json',autoarmDiagnosisEvidence:'docs/NOTE_WINDOW_EXPORT_NATIVE_AUTOARM_DIAGNOSIS_20261011.json',previousInstalledExportEvidence:'docs/LAUNCHER_AUTOARM_NATIVE_SAVE_QUIT_20261011.json',nativeScope:native.expectedScope,loadedInBitwig:true,nativeMidiImportFourNotesVerified:native.nativeMidiImportFourNotesVerified===true,installedExportToolAndIndependentMidiBytesVerified:native.installedExportToolAndIndependentMidiBytesVerified===true,wavMetadataOnlyVerified:native.wavMetadataOnlyVerified===true,wavContentVerified:false,temporaryOwnObjectsRemovedVerified:native.temporaryOwnObjectsRemovedVerified===true,finalStoppedDisarmedBaselineVerified:native.finalStoppedDisarmedBaselineVerified===true,nativeFailure:native.failure??null,oldSavedFullProductionPersistenceVerified:oldNative.savedOriginalProductionPersistenceVerified===true,historicalPlaybackMatrixAndStopVerified:playback.playbackMatrixAndStopVerified===true,exportedMidiFile:native.export?.filePath??null,ownedProjectSha256:release.ownedNativeProjectSha256,session:native.session,allToolsNativelyExecuted:false,fullClipExportVerified:false,absoluteCoordinatesVerified:false,newImportPersistenceVerified:false,completeEventStreamVerified:false,acousticAudioVerified:false,fullGoalComplete:false};
await writeFile(join(root,'docs/LAUNCHER_AUTOARM_REPORT_20261011.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
Object.assign(release,{installed:true,installationScope:'OWN_BITWIG_EXTENSION_REGULAR_FILE_COPY',loadedInBitwig:true,nativeVerified:false,nativeVerificationScope:'Current native build/project identity; individual import/export results in nativeEvidence, not all tools.',nativeEvidence:report.nativeEvidence,installationEvidence:report.installationEvidence,installedHttpEvidence:report.installedHttpEvidence,fullGoalComplete:false});await writeFile(join(root,'docs/CURRENT_RELEASE.json'),JSON.stringify(release,null,2)+'\n');
const dev=await json('docs/DEVELOPMENT_RELEASE.json');Object.assign(dev,{timestamp,installedBuild:release.buildId,latestLocallyTestedBuild:release.buildId,candidateInstalled:true,checkpointArchive:release.immutableCheckpoint,checkpointArchiveSha256:release.archiveSha256,immutableCheckpoint:release.immutableCheckpoint,archiveSha256:release.archiveSha256,verification:'docs/LAUNCHER_AUTOARM_CHECKPOINT_20261011.json',installationEvidence:report.installationEvidence,integrationPhase:native.status,fallbackBuild:sw.previousBuildId,fallbackArchive:sw.fallbackArchive,selectedRuntimeDirectory:release.releaseDirectory,offlineSourceCheckpointEvidence:'docs/LAUNCHER_AUTOARM_OFFLINE_SOURCE_CHECKPOINT_20261011.json',offlineSourceRuntimeEvidence:'docs/LAUNCHER_AUTOARM_OFFLINE_RUNTIME_20261011.json',offlineSourceZip:offline.zip,offlineSourceZipSha256:offline.zipSha256,preparedManifest:'docs/LAUNCHER_AUTOARM_RELEASE_20261011.json',sourceTools:84,sourceExamples:114,nodeTests:700,latestSourceNodeTests:700,latestSourceRegression:join(root,'logs/launcher-autoarm-bundled-build-20261011.log'),latestProjectSaveEvidence:report.savedProjectEvidence,latestSavedProjectSha256:release.ownedNativeProjectSha256,nativeReleaseBindingVerified:true,nativeCurrentBuildAcceptanceComplete:false,nativeVerified:false,nativeMidiImportFourNotesVerified:report.nativeMidiImportFourNotesVerified,nativeBoundedMidiExportVerified:report.installedExportToolAndIndependentMidiBytesVerified,nativeCurrentBuildEvidence:report.nativeEvidence,currentHandover:'docs/LAUNCHER_AUTOARM_HANDOVER_20261011.md',fullGoalComplete:false});await writeFile(join(root,'docs/DEVELOPMENT_RELEASE.json'),JSON.stringify(dev,null,2)+'\n');
const handover=`# Project

Bitwig API MCP, gemeinsamer Quellstand release-candidates/note-preflight-evidence-20261010.

# Date

${timestamp}, Europe/Berlin.

# Goal

Bestehenden Server zuverlässig vervollständigen und real in Bitwig prüfen. Diese Fortsetzung: nativen Launcher-Importfehler beheben, begrenzten MIDI-Fensterexport ergänzen, gemeinsamen Release installieren und nativ prüfen. Gesamtauftrag 51 Abschnitte/729 Anforderungen bleibt aktiv.

# Starting State

Historisch installierter0b1c mit83Tools. Eigene Produktionskopie:16 reguläre Tracks,12Szenen,25Clips/270Noten,15Devices/392öffentliche Parameter. Vollständiger voriger489a-Dateistand nach Wiederöffnung auf0b1c bestätigt. 0b1c-Import stoppte bekannt vor insertFile: Node verlangte ein exists-Feld, das reale Launcher-Inventare nicht liefern.

# Work Performed

Inventarvertrag berichtigt; native gebundene Slot-exists-Prüfung bleibt erhalten. Tool bitwig_export_note_window hinzugefügt: frische Projekt-/Build-/Instanz-/Kontextprüfung, zwei native Notenpässe, ausdrücklich relatives Raster, SMF0/960PPQ, exklusiv neu angelegte lokale Datei mit Byte-/SHA-Rücklesung. Keine überschriebenen Exporte. Keine neue Dependency.

Releasefad3 gebaut, Offlinequelle inklusive Dependencies separat aus ZIP wiederhergestellt und gepinnt; reguläre Extension-Kopie, eigener HTTP-Server und SDK bestätigt. Auf ausdrückliches „mach du das“ gewöhnliches Start-Process der tatsächlichen Bitwig-EXE mit eigener Projektdatei erfolgreich; kein erneuter Policy-Block. Neue native Instanz ${native.expectedScope.extensionInstanceId}. Testjournal ${report.nativeEvidence}: ${native.status}.

# Changed Files

Gemeinsame src/launcher-autoarm.mjs, src/launcher-file.mjs, src/server.mjs, src/dry-run-preview.mjs, src/production-examples.mjs, neue Exporttests, Importtests/Fixture und generierte Tool-/Workflow-Dokumentation. Root scripts/native-launcher-autoarm-import-export-20261011.mjs, Checkpoint-/Release-/Installations-/Readback-Scripts und Belege. Root README.md/HANDOVER.md/PROGRESS.md/DEVELOPMENT_RELEASE.json/CURRENT_RELEASE.json sowie dieses Handover und Obsidian-Notiz. Gepinnte wiederhergestellte Quellen bleiben unverändert.

# Tools Used

PowerShell, Node.js, offizielles MCP SDK1.32.0/StreamableHTTP, installierter lokaler Bitwig API MCP, lokale offizielle Controller-API25-Dokumentation, Bitwig6.1, Java-Build; Skill bitwig-control-surface-api bereits angewandt.

# Commands

Read-only: node scripts/check-current-release.mjs. Server: node scripts/start-current-release.mjs. Gemeinsamer Build: PowerShell release-candidates/note-preflight-evidence-20261010/build.ps1. Native einmalige Harness-Scripts NICHT erneut ausführen; Journal mit wx schützt vor Wiederholung. --plan-only erstellt keinen nativen Journal und sendet keine DAW-Aufrufe.

# Tests Performed

700/700Node,49Java-Prüfklassen. 295Archivklassen+4Ressourcen unabhängig byteverglichen;166Quellen+Lock. Offline-ZIP4333Dateien inklusive3858Dependencydateien byteverglichen. Separater Offline-SDK-Runtime84Tools/2Ressourcen und disconnected-write-Gate/SessionDELETE/Freigabe eigener temporärer Listener. Installierter echter SDK84Tools/2Ressourcen/114Beispiele, Schemas/Gerätesuche/Patternplan. Native Belege separat von Mocks.

# Verified Working

Installierter/geladener Build ${release.buildId}; ExtensionSHA ${release.archiveSha256}. Neue gespeicherte DateiSHA ${release.ownedNativeProjectSha256}, Wiederöffnung mit passender Projekt-/Root-ID und16/12Inventar bestätigt. Die redundante Auswahl derselben Spur wurde auf56c7 nativ als Autoarm-Ursache reproduziert (docs/NOTE_WINDOW_EXPORT_NATIVE_AUTOARM_DIAGNOSIS_20261011.json). Der fad3-Import lässt passende Cursor nach frischer Identitätslesung unverändert; Arm-/native Vorbedingungen bleiben bestehen. Ein bekannter Vorbereitungstopp ohne insertFile wird separat dokumentiert, erst nach überprüftem Disarm erfolgt der erste tatsächliche Dateiaufruf. Voriger gespeicherter Stand voll nativ:25Clips/270Noten/15Devices/392Parameter/3Sendbanken, hasAutomation=true. Auf0b1c:16Patternnoten, Cliploop8→4→8 mit erhaltenen Noten, Send.25; vollständige19/14Playbackmatrix/Stop und positive interne Kick/Bass/Return-Meter. Originale temporäre3Tracks/2Szenen entfernt; Autoarm erkannt und unabhängig zurückgestellt, allarm=false.

Auf fad3: MIDI-Import4Basisnoten=${report.nativeMidiImportFourNotesVerified}; installierter Export+unabhängig geparste MIDI-Bytes=${report.installedExportToolAndIndependentMidiBytesVerified}; WAV-Slotmetadaten=${report.wavMetadataOnlyVerified}; neue temporäre2Tracks/1Szene entfernt=${report.temporaryOwnObjectsRemovedVerified}; final16/12gestoppt/disarmed=${report.finalStoppedDisarmedBaselineVerified}. Sitzung ownSessionTerminated=${native.session.ownSessionTerminated}, unresolved=${native.session.unresolvedRequests}. Exportdatei: ${report.exportedMidiFile??'noch keine'}.

# Not Verified

WAV-Sampleinhalt/akustischer Klang, vollständiger Clip-MIDIexport, absolute Rasterkoordinaten, StepSizeGetter, Reimport exportierter Datei, Persistenz neuer temporärer Imports, freie Arrangerregionen/exakte Automationspunkte, alle84Tools nativ und Gesamtauftrag. Export ist ausdrücklich Basic Notes ohne Expressions/PlaybackConditions. Temporäre Testobjekte wurden nicht gespeichert. Ereignisstream hatte Lücken; keine vollständige Eventdeckung behauptet.

# Problems

${native.failure?JSON.stringify(native.failure):'Keine unbekannte Ausführung in dieser neuen nativen Prüfung.'} Historische Unknown-Receipts bleiben unverändert; keine Wiederholung oder nachträglicher DELETE. Projektwahl kann Autoarm auslösen; vollständige Arm-Rücklesung vor Wiedergabe/Import notwendig.

# Failed Attempts

0b1c-Import CLIP_NOT_FOUND vor nativer Ausführung: falsches fixturespezifisches exists-Feld. Zwei Node-Regressionsfehler betrafen predecessor Toolhash-Liste und Windows Junction-Fixturecleanup; gezielt korrigiert,700Tests bestanden. Save war bekannt executed=true, aber Generic Action success=false/VERIFICATION_UNAVAILABLE; nie erneut gesendet. Unabhängige Datei-/isModified=false-Rücklesung bestätigte neuen880e447-Stand; NormalQuit einmal, Windows vollständig geschlossen vor Installation. Alte489a-Datei als Backup erhalten. Früherer programmatischer Start blockiert; heutiger regulärer Start ausdrücklich beauftragt und erfolgreich.

# Technical Discoveries

Launcher-Inventar hat kein exists-Feld; nur gebundener Slotzustand besitzt reale Existenzprüfung. insertFile ist void und erfordert spätere native Revision/hasContent/Name-Pässe. MIDIinhalt braucht gesonderte get_notes-Prüfung. Audio-Metadaten beweisen keine PCM-/Klanggleichheit. Generic Action-Ausführung benötigt unabhängigen Zustand statt success-Flag. Zeit-/Pitch-Koordinaten des öffentlichen Notenrasters sind fensterbezogen.

# Limitations

API25/Bitwig6.1, nur lokaler SMF0/WAV-Import mit Hash/kanonischenPfaden und explizit leerem eigenen Slot; keine unbekannten Wiederholungen. Exporte maximal4096Basisnoten, einKanal, positive exakte960PPQ-Zeiten; doppelte/überlappende gleiche Tonhöhen abgewiesen. SourceStillCurrent nach Dateischreiben nicht behauptet. Matrix729Bewertungen/closures unverändert.

# TODO

Verbleibende Anforderungen anhand DEVELOPMENT_REQUIREMENTS.json bündeln, publicAPI-Limits getrennt halten. Native Tool-/Audio-/Persistenzlücken mit neuen eindeutigen Journals gezielt schließen; keine verbrauchten Harness-Scripts oder bekannten Mutationen erneut senden.

# Recommended Next Steps

${native.failure?'Zuerst bekannten Stopp anhand Journal unabhängig untersuchen; bereits ausgeführte Import-/Deleteaktionen nicht wiederholen.':'Anschließend gebündelte verbleibende Kernanforderungen und erreichbare Audio-/Automations-/Arrangergrenzen bearbeiten; nur technisch nachgewiesene Matrixeinträge schließen.'} Gesamtziel bleibt offen.
`;
await writeFile(join(root,'docs/LAUNCHER_AUTOARM_HANDOVER_20261011.md'),handover,{flag:'wx'});const pattern=/<!-- production-development-current-20261011:start -->[\s\S]*?<!-- production-development-current-20261011:end -->/;assert.ok(pattern.test(oldVault));await writeFile(vault,oldVault.replace(pattern,'<!-- production-development-current-20261011:start -->\n'+handover+'\n<!-- production-development-current-20261011:end -->'));
const banner='Aktuell: docs/LAUNCHER_AUTOARM_HANDOVER_20261011.md und LAUNCHER_AUTOARM_REPORT_20261011.json. Installiert und nativ geladenfad3:84Tools/2Ressourcen/114Beispiele;700Node/49Java,295Archivklassen+4Ressourcen,Offline4333Dateien. Eigene Produktion16/12 bestätigt. Native MIDI4Noten='+report.nativeMidiImportFourNotesVerified+', Exportbytes='+report.installedExportToolAndIndependentMidiBytesVerified+', WAV-Metadaten='+report.wavMetadataOnlyVerified+', Cleanup='+report.temporaryOwnObjectsRemovedVerified+'. Klang/volleTimeline/Gesamtauftrag51/729 offen. Ältere Blöcke sind Historie.';
for(const name of ['README.md','HANDOVER.md','PROGRESS.md']){const p=join(root,name);let old=await readFile(p,'utf8');old=old.replace(/<!-- current-development-20261011:start -->[\s\S]*?<!-- current-development-20261011:end -->/,'<!-- current-development-20261011:start -->\n'+banner+'\n<!-- current-development-20261011:end -->');if(name==='README.md'){old=old.replace(/Installiert: Build[^\n]+/,'Installiert und nativ geladen: Build `'+release.buildId+'`, Extension-SHA256 `'+release.archiveSha256+'`. Projekt-/Root-/Instanzbindung nativ bestätigt; begrenzte Abnahme siehe aktuelles Handover.').replace(/83 MCP-Tools[^\n]+/,'84 MCP-Tools,2 Ressourcen,114 schemagültige Beispiele. Gebündelter Build:700 Node-Tests,49 Java-Prüfklassen;295 Archivklassen und4 Ressourcen byteverglichen. Neue Pakete: Gerätesuche/Patterns, Clip-Wiedergabegrenzen, Launcher-Dateiimport und begrenzter MIDI-Fensterexport.').replace(/Die native eigene Produktionskopie umfasst[^\n]+/,'Die eigene Produktionskopie umfasst16 reguläre Tracks,12Szenen,25Launcher-Clips/270Noten/15Devices. Der vorangehende gespeicherte Stand samt392öffentlichen Geräteparametern/3Sendbanken wurde nach Wiederöffnung unabhängig bestätigt. Interne positive RMS-/Peakwerte und hasAutomation=true sind bestätigt. Der neue880e447-Dateistand ist mit derselben Projekt-/Root-Struktur wieder geöffnet. Klang, freie Arranger-Timeline und exakte Automationspunkte bleiben unbestätigt. Historische Unknown-Receipts bleiben unberührt.');}await writeFile(p,old);}
const matrix=await json('docs/DEVELOPMENT_REQUIREMENTS.json'),beforeMatrix=JSON.parse(await readFile(join(backup,'docs__DEVELOPMENT_REQUIREMENTS.json'),'utf8'));assert.equal(matrix.requirements.length,729);for(let i=0;i<729;i++){for(const k of ['id','assessment','closed'])assert.equal(matrix.requirements[i][k],beforeMatrix.requirements[i][k]);}assert.ok((await readFile(vault,'utf8')).includes(handover));assert.equal((await json('docs/CURRENT_RELEASE.json')).releaseDirectory,release.releaseDirectory);console.log(JSON.stringify({status:'FAD3_NATIVE_SCOPED_REPORT_CURRENT_MANIFEST_DOCS_VAULT_729_UNCHANGED_READBACK_PASS',nativeStatus:native.status,fullGoalComplete:false}));
