import assert from 'node:assert/strict';import {readFile,writeFile,mkdir} from 'node:fs/promises';import {createHash} from 'node:crypto';import {execFileSync} from 'node:child_process';import {resolve,join} from 'node:path';
const root=resolve(import.meta.dirname,'..'),common=join(root,'release-candidates/note-preflight-evidence-20261010'),timestamp=new Date().toISOString(),sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,'')),local=p=>json(join(root,p));
const release=await local('docs/CURRENT_RELEASE.json'),navigation=await local('docs/NATIVE_ROOT_NAVIGATION_SCHEMA_CORRECTED_20261011.json'),disarm=await local('docs/NATIVE_OWN_GROUP_BETA_SERIALIZED_DISARM_20261011.json'),final=await local('docs/NATIVE_ROOT_RECOVERY_FINAL_STATE_20261011.json'),oldUnknown=await local('docs/TRACK_GROUPS_NAVIGATION_RESUME_NATIVE_20261011.json');
assert.equal(navigation.shownRootRestoredVerified,true);assert.equal(disarm.allTracksDisarmedVerified,true);assert.equal(final.allTracksDisarmedVerified,true);assert.equal(final.trackBankOffsetRestoredVerified,true);assert.equal(oldUnknown.unknownExecution,true);for(const r of [navigation,disarm,final]){assert.equal(r.unknownExecution,false);assert.equal(r.session.unresolvedRequests,0);assert.equal(r.session.ownSessionTerminated,true);}
assert.equal(sha(await readFile(release.ownedNativeProjectFile)),release.ownedNativeProjectSha256);assert.equal(sha(await readFile(release.extensionDestination)),release.archiveSha256);
const protectedFiles=['docs/CURRENT_RELEASE.json','docs/DEVELOPMENT_REQUIREMENTS.json','docs/TRACK_GROUPS_NATIVE_BUNDLED_20261011.json','docs/TRACK_GROUPS_NAVIGATION_RESUME_NATIVE_20261011.json','docs/TRACK_GROUPS_DEDICATED_CREATE_PROBE_20261011.json'];const protectedBefore={};for(const p of protectedFiles)protectedBefore[p]=sha(await readFile(join(root,p)));
const selectedCheck=JSON.parse(execFileSync(process.execPath,['scripts/check-current-release.mjs'],{cwd:root,encoding:'utf8'})),sourceCheck=JSON.parse(execFileSync(process.execPath,['scripts/verify-source.mjs'],{cwd:common,encoding:'utf8'}));assert.equal(sourceCheck.sourceHash,'6631df63f41bde79a2ab0211f39c8ae3a12dcec8e3180d3a8de25dfcdbc0abc7');
const health=await fetch('http://127.0.0.1:8875/health',{signal:AbortSignal.timeout(8000)}).then(r=>r.json());assert.equal(health.bitwigConnected,true);assert.equal(health.state.buildId,release.buildId);assert.equal(health.state.extensionInstanceId,navigation.expectedScope.extensionInstanceId);
const report={timestamp,status:'NATIVE_ROOT_VIEW_ARM_AND_BANK_RECOVERY_INDEPENDENTLY_VERIFIED',installedBuild:release.buildId,candidateBuild:sourceCheck.sourceHash,candidateInstalled:false,fullGoalComplete:false,navigationRequestId:navigation.navigation.requestId,navigationExecutedOnce:true,navigationInitiallyUnverified:true,independentRootGetterRequestId:navigation.shown.requestId,shownRootId:final.values['project.getShownTopLevelTrackGroup.channelId'],projectRootId:navigation.expectedScope.projectRootId,projectName:final.values['application.projectName'],extensionInstanceId:health.state.extensionInstanceId,nonMasterTrackCount:final.tracks.count,baselineTrackIdsAndNamesRetained:true,allTracksDisarmedVerified:true,trackBankOffsetRestoredVerified:true,transport:final.values,ownContentMutation:{trackId:'f79ed46e-7948-41e4-bcaf-3eb1f00a4400',property:'arm',previous:true,actual:false},ownOtherTrackMetadataUnchanged:true,oldUnknownReceiptsCleared:false,originalUnknownReplayed:false,ownTemporaryObjectsCleaned:false,projectSaved:false,quitOrRestartRequested:false,projectFileSha256:release.ownedNativeProjectSha256,installedArchiveSha256:release.archiveSha256,selectedCheck,sourceCheck,evidence:['docs/NATIVE_GROUP_CURSOR_READONLY_RECOVERY_20261011.json','docs/NATIVE_ROOT_NAVIGATION_RECOVERY_20261011.json','docs/NATIVE_ROOT_NAVIGATION_SCHEMA_CORRECTED_20261011.json','docs/NATIVE_OWN_GROUP_BETA_DISARM_RECOVERY_20261011.json','docs/NATIVE_OWN_GROUP_BETA_SERIALIZED_DISARM_20261011.json','docs/NATIVE_ROOT_RECOVERY_FINAL_STATE_20261011.json'],knownRejectedAttempts:['Navigation preconditions.observedRevision rejected by published schema before handler; executed=false, executionUnknown=false.','Disarm revision precondition rejected CONCURRENT_CHANGE; enteredApiCalls=0, executed=false, executionUnknown=false. Subsequent serialized batch excludes background bank paging.'],sessions:[navigation.session,disarm.session,final.session],protectedBefore};
const handover=`# Project

Bitwig API MCP; gemeinsamer Entwicklungsstand release-candidates/note-preflight-evidence-20261010. Native Wiederherstellung der eigenen Produktionskopie.

# Date

${timestamp}, Europe/Berlin.

# Goal

Bestehenden Gesamtauftrag weiterführen. Nach blockierter Cursor-/Gruppeninventur aktuellen nativen Zustand unabhängig lesen, eigene Testspur entschärfen und den Zustand für die gebündelte Abnahme wiederherstellen. Gesamtauftrag51/729 bleibt offen.

# Starting State

Installiert/nativ geladen eebf, Instanz ${report.extensionInstanceId}; Kandidat6631 lokal gebaut und offline geprüft, nicht installiert. Voriger Implementierungsblock: Send-Modus/Enabled, relative direkte Parameter und konstruktive Gruppensteuerung. Siehe SEND_CONTROLS_HANDOVER_20261011.md. Frühere Cursor-Unknown-Anfrage20311907-1f5a-4214-9bc9-245f52cd02da bleibt erhalten. Aktive eigene Projektkopie hatte4Testtracks und1Szene zusätzlich zur gespeicherten16/12-Baseline.

# Work Performed

Verzögerte Toolrückgaben eingesammelt; kein Start wiederholt. Öffentliche Getter bestätigten Projekt-/Rootbindung und angezeigte eigene leere Group390588f8-4dae-4c30-becb-de2a6738f549; cursorTrack.exists=false. Folgegetter channelId wurde bekannt vor API-Eintritt TARGET_NOT_FOUND abgewiesen, kein neues Unknown.

Application.navigateToParentTrackGroup einmal nativ ausgeführt, Entry/Return belegt. Generischer Invoke bleibt korrekt verified=false/COMMAND_EXECUTED; separater öffentlicher Getter bestätigt danach Root-ID ${report.projectRootId}, Revision4. Vollständige flache Inventur bestätigt20Nicht-Master-Tracks, davon die16ursprünglichen IDs/Namen und4eigene Testtracks. Count20 umfasst auch Group und FX-Tracks; native Bank zählt21 einschließlich Master.

Eigene Group Beta20261011 war arm=true. Strikter einzelner Setter wurde vor API-Eintritt wegen geänderter Revision abgewiesen. Vorhandenen serialisierten Batch mit Projekt-/Root-/Build-/Instanzbindung und Transportprüfungen genutzt; ausschließlich diese eigene Spur arm=false. Danach IDs/Reihenfolge sowie Name/Typ/Volume/Pan/Mute/Solo aller Tracks unverändert bestätigt. Trackbank auf ursprünglichen Offset0 zurückgestellt. Getrennter Schlussclient bestätigt nochmals alle20Arms=false, gleichen Trackbestand und vier Transportflags=false. Eigene abgeschlossene Sitzungen beendet/unresolved0.

# Changed Files

Neue datierte Recovery-Skripte und sechs Evidence-JSONs; NATIVE_ROOT_RECOVERY_REPORT_20261011.json und diese Übergabe. RootREADME/HANDOVER/PROGRESS, DEVELOPMENT_RELEASE und Second Brain fortgeschrieben. Gemeinsame Implementierungsquellen, installierte Extension, CURRENT_RELEASE, Anforderungsmatrix und alte Unknown-Journale unverändert.

# Tools Used

PowerShell, Node.js, lokales MCP-SDK, bestehender HTTP8875-/native8876-Pfad, öffentliche API25-Getter, Application.navigateToParentTrackGroup, vorhandener serialisierter Batch und Value-Setter. Kein UI-Automationsersatz, Prozessstop, Quit, Restart oder neuer Build.

# Commands

node scripts/check-current-release.mjs; im gemeinsamen Entwicklungsverzeichnis node scripts/verify-source.mjs. Sämtliche datierten Recovery-Mutations- und Dokumentationsskripte sind verbrauchte Einmalwege. Nicht erneut ausführen oder deren Journale überschreiben.

# Tests Performed

Reale MCP-/Bitwig-Aufrufe mit getrenntem Zielreadback; Scope-/Instanz-/Transportguards, IDs/Reihenfolge/Mixer-/Arm-Inventur, Bankoffset-Rückstellung und Sitzungsabschluss geprüft. Selektierter eebf-Releasequellstand/Archivdokumentation erneut geprüft. Arbeitsdigest unabhängig erneut6631 mit174Source+Lock. Vorige751Node-/52Java-Ergebnisse gehören zum6631-Implementierungsblock; in diesem Block kein vollständiger Build/Testlauf erforderlich, da dessen Quellen unverändert.

# Verified Working

Projekt Bitwig API MCP Production, Root ${report.projectRootId}, native Instanz ${report.extensionInstanceId}. Root-Ansicht, Offset0,20Nicht-Master-Tracks, alle unscharf. Wiedergabe/Aufnahme/Arranger-AutomationWrite/Launcher-AutomationWrite=false. Verifizierte Änderung der eigenen Beta-Arm-Eigenschaft. Gespeicherte Projektdatei unverändert SHA256 ${report.projectFileSha256}; installierte Extension unverändert SHA256 ${report.installedArchiveSha256}. Kandidat6631 weiterhin nicht installiert.

# Not Verified

Der alte Unknown-Ausgang wird durch die Wiederherstellung nicht geklärt. Keine neue vollständige Parent-/Noten-/Device-/Routing-/Szenen-/Persistenz-/Audioinventur. Keine bestätigte konstruktive Gruppenmitgliedschaft, kein nativer SendControls- oder DirectParameterIncrement-Nachweis für6631. Keine vollständige Inventur anderer offener Projekt-Tabs oder sicherer Quit aller Tabs.

# Problems

Vier eigene Testtracks und eine Szene bleiben live erhalten, nicht gespeichert/bereinigt. Aktuelle flache Inventur und Root-Ansicht belegen keine unveränderten Parent-IDs. Vollständige Gruppeninventur innerhalb einer leeren Group scheiterte historisch beim privaten Zielcursor. Diese Probe nicht wiederholen. Originale Unknown-Sitzung nicht löschen.

# Failed Attempts

Erster Rückkehrplan enthielt observedRevision im generischen Invoke-preconditions-Schema; dieses Feld unterstützt nur das separate Value-Setter-Schema. Rejected vor Handler, keine Navigation. Korrigierter Plan war die einzige tatsächlich ausgeführte Parent-Navigation. Einzelner Disarmplan erhielt CONCURRENT_CHANGE vor Setter/API-Eintritt; Bank-Paging kann zwischen getrennten Toolaufrufen Observerrevisionen ändern. Geänderter serialisierter Batch nutzt den bestehenden Handler und schließt die Hintergrundinventur während seiner Schritte aus. Kein blindes Replay unbekannt ausgeführter Befehle.

# Technical Discoveries

Root-/Shown-Group-Getter sind unabhängig vom fehlenden aktuellen Trackcursor lesbar. Öffentliche Parent-Navigation kann die Root-Ansicht wiederherstellen, ohne Trackinhalt zu löschen. Generischer Invoke-Ausführungsbeleg und unabhängiger Shown-Getter gemeinsam sind nötig; Invoke allein meldet korrekt keinen verifizierten Zielzustand. Hintergrundinventur kann durch Bank-Paging ABA-Revisionen erzeugen; strenge Guards verhindern dann den Setter. Zusammengehörige native Arbeit über vorhandenen SerialExecutor bündeln.

# Limitations

Die gemeinsame Implementierung ist unverändert. Dieser Recovery-Lauf repariert keine generische Cursor-API und garantiert keine atomare DAW-Aufnahme. Keine Schlussfolgerung von leeren Warteschlangen auf geklärte historische Unknown-Receipts.

# TODO

6631 in einer nachweislich sicheren nativen Reload-Situation gebündelt abnehmen. Konstruktive Gruppenmitgliedschaft sowie DirectParameterIncrement/SendControls prüfen. Eigene Testdaten nur nach frischer Identitäts-/Inhaltsprüfung bereinigen. Persistenz und alle noch offenen Originalanforderungen getrennt bestätigen.

# Recommended Next Steps

Weitere fehlende Originalanforderungen im gemeinsamen Quellstand gebündelt entwickeln; vorbereiteten6631-Kandidaten beim nächsten sicheren Reload gemeinsam nativ prüfen. Vor Quit/Tabwechsel andere offene oder ungespeicherte Projekte inventarisieren; aktive eigene Projektidentität allein reicht nicht.
`;
const backupDir=join(root,'docs/native-root-recovery-documentation-before-20261011');await mkdir(backupDir,{recursive:false});
const changed=[];async function backedWrite(path,content){const old=await readFile(path);await writeFile(join(backupDir,changed.length+'-'+path.split(/[\\/]/).at(-1)),old,{flag:'wx'});await writeFile(path,content);changed.push(path);}
for(const p of ['README.md','HANDOVER.md','PROGRESS.md']){const path=join(root,p),old=await readFile(path,'utf8'),start='<!-- current-development-20261011:start -->',end='<!-- current-development-20261011:end -->',a=old.indexOf(start),b=old.indexOf(end);assert.ok(a>=0&&b>a);const note=`${start}\nAktuelle Laufzeitübergabe: docs/NATIVE_ROOT_RECOVERY_HANDOVER_20261011.md und NATIVE_ROOT_RECOVERY_REPORT_20261011.json. Eigene Produktionskopie nativ bestätigt: Root-Ansicht/Trackbank0,20Nicht-Master-Tracks und alleArms=false, vierTransportflags=false. Ursprüngliche16IDs/Namen sowie Mixerfolge erhalten; gespeicherte042eafaa-Baseline unverändert. Alte Cursor-Unknown-Receipts und4eigene Testtracks/1Szene bleiben erhalten. Implementierung: SEND_CONTROLS_HANDOVER_20261011.md, Kandidat6631 mit87Tools/751Node/52Java offline geprüft, nicht installiert; geladen eebf. Gesamtauftrag51/729 offen. Nachfolgende Blöcke sind datierte Historie.\n${end}`;await backedWrite(path,old.slice(0,a)+note+old.slice(b+end.length));}
const devPath=join(root,'docs/DEVELOPMENT_RELEASE.json'),dev=await json(devPath);dev.timestamp=timestamp;dev.implementationHandover='docs/SEND_CONTROLS_HANDOVER_20261011.md';dev.currentHandover='docs/NATIVE_ROOT_RECOVERY_HANDOVER_20261011.md';dev.nativeRootRecoveryReport='docs/NATIVE_ROOT_RECOVERY_REPORT_20261011.json';dev.currentRuntimeObservation={observedAt:final.timestamp,source:'native_public_getters_flat_inventory_and_separate_final_client',buildId:release.buildId,extensionInstanceId:report.extensionInstanceId,projectName:report.projectName,projectRootId:report.projectRootId,shownRootVerified:true,allTrackArmsFalseVerified:true,nonMasterTracks:20,trackBankOffset:0,oldUnknownResolved:false};await backedWrite(devPath,JSON.stringify(dev,null,2)+'\n');
const second='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP - Produktionsentwicklung 2026-10-11.md',oldSecond=await readFile(second,'utf8');assert.ok(!oldSecond.includes('<!-- native-root-recovery-20261011:start -->'));await backedWrite(second,'<!-- native-root-recovery-20261011:start -->\n'+handover+'<!-- native-root-recovery-20261011:end -->\n\n'+oldSecond);
const handoverPath=join(root,'docs/NATIVE_ROOT_RECOVERY_HANDOVER_20261011.md'),reportPath=join(root,'docs/NATIVE_ROOT_RECOVERY_REPORT_20261011.json');await writeFile(handoverPath,handover,{flag:'wx'});changed.push(handoverPath);await writeFile(reportPath,JSON.stringify(report,null,2)+'\n',{flag:'wx'});changed.push(reportPath);
const readback=[];for(const path of changed)readback.push({path,sha256:sha(await readFile(path))});for(const p of protectedFiles)assert.equal(sha(await readFile(join(root,p))),protectedBefore[p]);assert.equal(sha(await readFile(release.ownedNativeProjectFile)),release.ownedNativeProjectSha256);assert.equal(sha(await readFile(release.extensionDestination)),release.archiveSha256);
const evidence={timestamp:new Date().toISOString(),status:'NATIVE_ROOT_RECOVERY_DOCUMENTATION_READBACK_PASS',files:readback,protectedFilesUnchanged:true,projectFileUnchanged:true,installedExtensionUnchanged:true,sourceHash:sourceCheck.sourceHash,fullGoalComplete:false};await writeFile(join(root,'docs/NATIVE_ROOT_RECOVERY_DOCUMENTATION_READBACK_20261011.json'),JSON.stringify(evidence,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({status:evidence.status,files:readback.length,sourceHash:evidence.sourceHash,nonMasterTracks:20,allTracksDisarmedVerified:true,oldUnknownResolved:false,fullGoalComplete:false}));
