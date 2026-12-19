import assert from 'node:assert/strict';import {readFile,writeFile,mkdir} from 'node:fs/promises';import {join,resolve,basename} from 'node:path';import {createHash} from 'node:crypto';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse((await readFile(join(root,p),'utf8')).replace(/^\uFEFF/,''));
const current=await json('docs/CURRENT_RELEASE.json'),cp=await json('docs/TRANSPORT_CANCELLATION_CHECKPOINT_20261011.json'),installed=await json('docs/TRANSPORT_CANCELLATION_INSTALLED_HTTP_20261011.json'),transition=await json('docs/TRANSPORT_CANCELLATION_RELEASE_SWITCH_20261011.json'),quit=await json('docs/TRANSPORT_CANCELLATION_SAVE_QUIT_20261011.json'),external=await json('docs/TRANSPORT_CANCELLATION_EXTERNAL_SAVE_CLOSED_20261011.json');
assert.equal(current.buildId,cp.buildId);assert.equal(installed.tools,87);assert.equal(installed.resources,2);assert.equal(installed.httpVerified,true);assert.equal(installed.session.unresolvedRequests,0);assert.equal(transition.installedHashVerified,true);assert.equal(transition.manifestSelected,true);
assert.equal(sha(await readFile(current.extensionDestination)),cp.archiveSha256);assert.equal(sha(await readFile(current.ownedNativeProjectFile)),external.fileSha256);assert.equal(external.fileSha256,current.ownedNativeProjectSha256);assert.equal(quit.quit,undefined);assert.equal(quit.unknownExecution,false);
const timestamp=new Date().toISOString(),handover='docs/BUNDLED_5258_SWITCH_HANDOVER_20261011.md',reportPath='docs/BUNDLED_5258_SWITCH_REPORT_20261011.json',brain='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP - Produktionsentwicklung 2026-10-11.md';
const paths=['README.md','HANDOVER.md','PROGRESS.md','docs/CURRENT_RELEASE.json','docs/DEVELOPMENT_RELEASE.json','docs/DEVELOPMENT_REQUIREMENTS.json',brain],backup=join(root,'logs','bundled-5258-switch-documents-'+timestamp.replace(/[:.]/g,'-'));await mkdir(backup,{recursive:true});for(let i=0;i<paths.length;i++)await writeFile(join(backup,i+'-'+basename(paths[i])),await readFile(resolve(root,paths[i])),{flag:'wx'});
const health=await(await fetch('http://127.0.0.1:8875/health')).json();assert.equal(health.bitwigConnected,false);assert.equal(health.pendingCommands,0);
const report={timestamp,status:'BUNDLED_5258_INSTALLED_HTTP_VERIFIED_NATIVE_LAUNCH_POLICY_REJECTED',buildId:cp.buildId,archiveSha256:cp.archiveSha256,archiveBytes:cp.archiveBytes,nodeTests:774,javaTests:52,tools:87,resources:2,examples:121,archiveClasses:298,archiveResources:4,sourceFilesPlusLock:174,installed:true,httpVerified:true,nativeLoadedVerified:false,nativeVerified:false,fullGoalComplete:false,serverPid:transition.newServerPid,saveActionKnownExecuted:true,saveTargetVerificationBeforeClosure:false,ownQuitSubmitted:false,externalSavedFileObserved:true,externalProjectSha256:external.fileSha256,externalProjectBytes:external.fileBytes,externalSaveCauseAttribution:'UNKNOWN',live20Track13ScenePersistenceAfterReopenVerified:false,beforeSaveDiskBackup:quit.backupFile,newSavedDiskBackup:'logs/production-before-bundled-5258-20261011/Bitwig API MCP Production-after-external-save.bwproject',oldUnknownReceiptsPreserved:true,launchRejected:true,rejectionReason:'blocked by policy',manualStartRequested:true,repeatedHumanLaunchRequestCannotOverrideReview:true,launchBypassAttempted:false,currentRuntimeObservation:health,developmentEvidence:'docs/TRANSPORT_CANCELLATION_REPORT_20261011.json',installationEvidence:'docs/TRANSPORT_CANCELLATION_RELEASE_SWITCH_20261011.json',installedHttpEvidence:'docs/TRANSPORT_CANCELLATION_INSTALLED_HTTP_20261011.json',launchEvidence:'docs/TRANSPORT_CANCELLATION_NATIVE_START_REJECTED_20261011.json',fallbackBuild:'eebfe43332ec7ad47930302b469b93988a4f0b301d4f28dff454bfc358337a63',fallbackArchive:transition.fallbackArchive};
const text=`# Project

Bitwig API MCP; gemeinsamer Quellstand release-candidates/note-preflight-evidence-20261010. Aktuelle ausführbare Auswahl aus dessen wiederhergestelltem unveränderlichem Offline-Checkpoint5258.

# Date

${timestamp}, Europe/Berlin.

# Goal

Bestehenden Gesamtauftrag51/729 fortsetzen; geprüften Gesamtkandidaten für gebündelte native Abnahme übernehmen. Ziel weiter offen.

# Starting State

Bitwig lief mit eebf und eigener Produktion.5258 enthält bisherigen Gruppen-/DirectParameterIncrement-/SendControls-/Datei-Produktionsstand plus Positions-Abbruchkorrektur. Entwicklung und Offline-Prüfung siehe docs/TRANSPORT_CANCELLATION_HANDOVER_20261011.md. Benutzer bestätigte ausdrücklich, dass nur die Produktionskopie offen ist.

# Work Performed

Eigene gespeicherte042eafaa-Datei vor Save gesichert.20Live-Tracks samt IDs/Reihenfolge/allArms=false und13Scenes vor Save gelesen. Save einmal bekannt ausgeführt, aber30nachfolgende Getter weiter isModified=true und Datei unverändert. Kein Quit vom Agenten gesendet; keine Wiederholung. Benutzer meldete keinen sichtbaren Dialog. Danach unabhängig neue Datei cdd60c6c und sämtliche Bitwig-Prozesse absent beobachtet. Ursache dieses Speicherns/Beendens UNKNOWN; weder dem eigenen Save noch dem Benutzer zugeschrieben. Neuen gespeicherten Dateistand zusätzlich gesichert.

Eigenen HTTP156076 anhand vollständiger Exe/CommandLine/Startzeit/Port/Build/pending0 identifiziert und ausschließlich diesen beendet.5258 bei bestätigt geschlossenem Bitwig und freien Ports regulär installiert, eebf-Archiv+alte Manifeste gesichert. Native Zielbytes, Auswahl und neuer HTTP155160 unabhängig bestätigt. Echter SDK-Client entdeckt87Tools/2Resources, liest beide, prüft neue Schemata, lokaleFM-4-Dateisuche und Produktionsplan-DryRun; eigene Sitzung beendet/unresolved0. Kein neuer nativer Produktionswrite nach Save.

# Changed Files

Installed Bitwig-API-MCP.bwextension; docs/CURRENT_RELEASE.json jetzt5258 mit neuer gespeicherter Projekt-SHA; Root-Entwicklungsmetadaten und aktuelle Markdown-Zeiger. Datierten Save-/Switch-/Installations-/HTTP-/Policy-Journale und Einmalskripte. Original729Anforderungen/Kategorien nicht geschlossen oder ersetzt; zusätzliche Save-Evidenz.

# Tools Used

Bestehende Bitwig-MCP-Tools und echter MCP-SDK, PowerShell-Prozess-/Port-/SHA-Prüfung, vorhandener regulärer Offline-Installer. Keine Sicherheits-/ACL-/Treiber-/Audioänderung. Keine GUI-Automationsumgehung.

# Commands

node scripts/check-current-release.mjs; node scripts/start-current-release.mjs. Save-/Stop-/Install-/Dokumentationsskripte dieses Blocks sind verbraucht; nicht wiederholen. Vor Prozessaktionen immer frische Identität prüfen.

# Tests Performed

774Node/52Java bestanden,298Klassen+4Ressourcen byteverglichen. Offline4348Dateien/3858Dependencies kopiert/gehasht/gezippt/tatsächlich wiederhergestellt und SDK-Runtime geprüft. Nach Installation Datei-Hash und HTTP-Version sowie87Tools/2Ressourcen erneut bestätigt. Native Getter vor Save: eigener Name/Root,20Track-IDs,allArms=false,13Scenes, vierTransportflags=false.

# Verified Working

Installiert und ausgewählt ${cp.buildId}; ArchivSHA256 ${cp.archiveSha256},${cp.archiveBytes}Bytes. Neuer eigener HTTPPID${transition.newServerPid}. Gespeicherte Produktion SHA256 ${external.fileSha256},${external.fileBytes}Bytes; alte042eafaa- und neuecdd60c6c-Version separat erhalten. Installer-Fallback eebf. Momentan connected=false/pending0; dies ist keine native Build-Ladebestätigung.

# Not Verified

5258 noch nicht nativ geladen. Nach erneutem Öffnen20/13-Persistenz einschließlich eigener4Tracks/1Szene erst verifizieren; gespeicherter neuer Dateihash allein beweist Inhalte nicht. Gruppenmitgliedschaft, DirectParameterIncrement, SendControls, gemischte MIDI/WAV-Produktion, Export, Ereignisse, neue Persistenz und Klang bleiben offen.

# Problems

Automatische Freigabeprüfung wies den normalen Start von Bitwig Studio.exe mit eigener gespeicherter Projektdatei mit blocked by policy ab, bevor der Befehl ausgeführt wurde. Keine nähere Begründung vorhanden. Wiederholter Benutzerauftrag mach du das kann diese technische Sperre nicht übersteuern; kein alternativer Startpfad versucht. Exakt dieser Startschritt muss manuell erfolgen; danach kann die native Abnahme fortgesetzt werden.

# Failed Attempts

Save-Zielzustand im unmittelbaren Nachtest nicht erreicht, trotz bekannt ausgeführter Action; kein erneuter Save/kein Quit. Spätere unabhängige neue Datei und Prozessabwesenheit erlaubten sicheren Offline-Wechsel, lösen den Save-Zielnachweis nicht rückwirkend auf. Frühere sporadische lokale Journal-Schreibfehler siehe Entwicklungsübergabe; finale Tests bestanden, genaue Ursache offen. Historische Cursor-Unknowns weiterhin ungelöst.

# Technical Discoveries

Action.invoke-Rückkehr beweist Speichern nicht. Spätere externe Dateiveränderung darf nicht kausal als eigener Erfolg ausgegeben werden. Installierter Datei-/HTTP-Build und native geladene Extension bleiben getrennte Zustände.

# Limitations

Öffentliche API liefert keine dauerhafte Projektdateipfad-UUID und keine vollständige UI-Dialoginventur. Keine native GUI-Automation verfügbar. Keine unbekannten Sitzungen gelöscht oder als aufgelöst markiert. Gesamtauftrag51/729 bleibt aktiv.

# TODO

Benutzer öffnet C:\\Users\\JeXTCy-Razer\\source\\bitwig-api-mcp\\logs\\native-production-20261010T235726Z\\Project\\Bitwig API MCP Production.bwproject. Danach Health→Build5258→neue Instanz→öffentlicher Projekt-/Rootgetter→Track-/Scene-Persistenz. Alte Unknown-Aufträge nicht erneut senden.

# Recommended Next Steps

Nach manuellem Start aktuellen Gesamtkandidaten gebündelt nativ abnehmen. Unter passenden frischen Guards auf eigener Produktion arbeiten; Originale und gespeicherte Sicherungen erhalten. Der wiederholte Startauftrag rechtfertigt keinen Umgehungsversuch der Freigabeprüfung.
`;
await writeFile(join(root,handover),text,{flag:'wx'});await writeFile(join(root,reportPath),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
Object.assign(current,{installed:true,loadedInBitwig:false,nativeVerified:false,nativeAcceptanceStatus:'INSTALLED_HTTP_VERIFIED_NATIVE_START_POLICY_REJECTED',installationEvidence:'docs/TRANSPORT_CANCELLATION_RELEASE_SWITCH_20261011.json',installedHttpEvidence:'docs/TRANSPORT_CANCELLATION_INSTALLED_HTTP_20261011.json',nativeStartEvidence:'docs/TRANSPORT_CANCELLATION_NATIVE_START_REJECTED_20261011.json'});await writeFile(join(root,'docs/CURRENT_RELEASE.json'),JSON.stringify(current,null,2)+'\n');
const dev=await json('docs/DEVELOPMENT_RELEASE.json');Object.assign(dev,{timestamp,installedBuild:cp.buildId,candidateInstalled:true,nativeVerified:false,nativeLoadedVerified:false,nativeCurrentBuildEvidence:'docs/TRANSPORT_CANCELLATION_NATIVE_START_REJECTED_20261011.json',nativeVerificationScope:'installed file and HTTP verified; new native load blocked by automatic approval review',workingSourceMatchesSelected:true,selectedRuntimeDirectory:current.releaseDirectory,selectedManifestSourceMatches:true,currentHandover:handover,currentAcceptanceReport:reportPath,currentRuntimeObservation:health,fullGoalComplete:false});await writeFile(join(root,'docs/DEVELOPMENT_RELEASE.json'),JSON.stringify(dev,null,2)+'\n');
const req=await json('docs/DEVELOPMENT_REQUIREMENTS.json'),scopeBefore=JSON.stringify(req.requirements.map(r=>[r.id,r.section,r.sourceLine,r.originalText]));assert.equal(req.requirements.length,729);req.installedBuild=cp.buildId;req.bundled5258Switch={timestamp,report:reportPath,nativeVerified:false};req.requirements.find(r=>r.id==='S6-L212').saveAttemptEvidence='docs/TRANSPORT_CANCELLATION_SAVE_QUIT_20261011.json';await writeFile(join(root,'docs/DEVELOPMENT_REQUIREMENTS.json'),JSON.stringify(req,null,2)+'\n');assert.equal(JSON.stringify((await json('docs/DEVELOPMENT_REQUIREMENTS.json')).requirements.map(r=>[r.id,r.section,r.sourceLine,r.originalText])),scopeBefore);
const summary=`Aktuell: ${handover}.5258 installiert/ausgewählt/HTTP-geprüft:87Tools/2Ressourcen/121Beispiele,774Node/52Java,298Klassen+4Ressourcen. Native Bitwig-Ladung offen: automatischer Start mit blocked by policy abgewiesen; Benutzeraktion nötig. Eigene neue gespeichertecdd60c6c-Datei und alte042eafaa-Version gesichert;20/13-Live-Metadaten vor Save bestätigt, neue Persistenz ungeprüft. Alte Unknown-Belege erhalten. Gesamtauftrag51/729 offen; folgende Blöcke historisch.`;
for(const file of ['README.md','HANDOVER.md','PROGRESS.md']){const p=join(root,file),body=await readFile(p,'utf8');await writeFile(p,body.replace(/<!-- current-development-20261011:start -->[\s\S]*?<!-- current-development-20261011:end -->/,'<!-- current-development-20261011:start -->\n'+summary+'\n<!-- current-development-20261011:end -->'));}
const body=await readFile(brain,'utf8');assert.match(body,/<!-- transport-cancellation-current-20261011:start -->/);await writeFile(brain,body.replace(/<!-- transport-cancellation-current-20261011:start -->[\s\S]*?<!-- transport-cancellation-current-20261011:end -->/,'<!-- transport-cancellation-current-20261011:start -->\n'+text+'<!-- transport-cancellation-current-20261011:end -->'));
const files=[];for(const p of [...paths,handover,reportPath]){const bytes=await readFile(resolve(root,p));files.push({path:p,sha256:sha(bytes),bytes:bytes.length});}assert.equal(sha(await readFile(current.extensionDestination)),cp.archiveSha256);assert.equal(sha(await readFile(current.ownedNativeProjectFile)),external.fileSha256);
await writeFile(join(root,'docs/BUNDLED_5258_SWITCH_DOCUMENTATION_READBACK_20261011.json'),JSON.stringify({timestamp,status:'INSTALLED_SELECTED_PROJECT_BACKUPS_ORIGINAL729_AND_DOCUMENTATION_READBACK_PASS',files,originalRequirements:729,installedArchiveHashVerified:true,newSavedProjectHashVerified:true,nativeLoadedVerified:false,fullGoalComplete:false},null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({status:report.status,buildId:cp.buildId,files:files.length,fullGoalComplete:false}));
