import{readFile,writeFile,mkdir}from'node:fs/promises';import{createHash}from'node:crypto';import assert from'node:assert/strict';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,'')),sha=b=>createHash('sha256').update(b).digest('hex');
const c=await json('docs/SCENE_READ_FIX_WAVE_PROGRESS_20261016.json'),build=await json('docs/SCENE_READ_FIX_BUILD_ARCHIVE_READBACK_20261016.json'),registry=await json('docs/SCENE_READ_FIX_SOURCE_REGISTRY_READBACK_20261016.json'),terminal=await json('docs/SCENE_READ_FIX_FULL_BUILD_TERMINAL_20261016.json'),passive=await json('docs/SCENE_READ_FIX_READY_PASSIVE_GUARD_20261016.json');
assert.equal(terminal.exitCode,0);assert.equal(build.nodeTests,3470);assert.equal(build.javaTestClasses,147);assert.equal(registry.sourceHashVerified,true);assert.equal(registry.toolContractsUnchanged,true);assert.equal(registry.toolCount,191);assert.equal(registry.newNativeCalls,0);assert.equal(passive.pendingCommands,0);assert.equal(passive.nativeSafety.quarantined,true);assert.equal(passive.loadedBuildId,c.buildId);assert.equal(registry.candidateBuildId,build.candidateBuildId);
for(const d of c.documents)assert.equal(sha(await readFile(d.path)),d.sha256,d.path);assert.equal(sha(await readFile(build.archive)),build.archiveSha256);assert.equal(sha(await readFile(build.installedPath)),build.installedSha256);assert.equal(sha(await readFile(build.fallbackArchive)),build.fallbackArchiveSha256);assert.equal(sha(await readFile(terminal.log)),terminal.logSha256);
const log=await readFile(c.bridgeLog.path);assert.equal(log.length,c.bridgeLog.bytes);assert.equal(sha(log),c.bridgeLog.snapshotSha256);
const prefix='release-candidates/note-preflight-evidence-20261010/';const changed=['src/scene-playback.mjs','test/scene-playback.test.mjs','test/scene-read-rejection-http.test.mjs','test/fixtures/scene-playback-known-read-rejection.native.json','extension/src/test/java/de/jextcy/bitwigmcp/LauncherWindowTest.java','docs/launcher-window-service-inputs.json'];const changedFiles=[];for(const file of changed)changedFiles.push({path:prefix+file,sha256:sha(await readFile(prefix+file))});
const handoverPath='docs/SCENE_READ_FIX_WAVE_HANDOVER_20261016.md';
const handover=`# Project

Bitwig API MCP, C:/Users/JeXTCy-Razer/source/bitwig-api-mcp; autorisierter DEV release-candidates/note-preflight-evidence-20261010. Original20, Ergänzungen0–7, Native8, Reset8 und Gruppenteststrategie bleiben vollständig offen.

# Date

16.10.2026; native unabhängige Lesewelle, anschließend eine gebündelte Offline-Reparatur und ein vollständiger Build.

# Goal

Nach Nutzerauflösung des alten Auswahl-Scopes unabhängige Funktionen in derselben neuen TEST-Sitzung prüfen, Fehler sammeln und gemeinsame Ursache gezielt reparieren. Keine unnötigen Builds/Extensionwechsel und keine unsichere native Fortsetzung.

# Starting State

Nutzer kündigte Schließen ohne Speichern und Beenden von MCP TEST Group Survey Isolated20261016 an. Prozessabwesenheit bestätigt; Main änderte sich auf cf2d98546e2b47250b8a197db9c64930e510de724ce28785c57b8b52e3e6ab54/63460Byte, Inhalt/Ursache/Discard UNKNOWN. Exklusive hashgeprüfte Kopie logs/native-priority-TEST-20261014/post-b89-selection-human-boundary-changed-main-20261016.bwproject. Unveränderte9dc-Sicherung61041Byte erhalten. Eigener alter Host79543/PID647604 nach disconnected/pending0 kontrolliert beendet,EXIT0. Alte0692-/4c-Scopes weiter gesperrt.

# Work Performed

Neue exklusive Kopie MCP TEST Independent Survey20261016 aus geprüfter9dc-Sicherung erstellt, neuerHost14691 gestartet, Bitwig einmal gestartet und neueKopie einmal geöffnet. NeuerInstance ceb14d3d-69c4-4e6e-8305-ad7f01dad13e, B89 unverändert geladen. 77Baselineaktionen bestätigen Root/beideTracks/Quellnote+drei9-Noten-Patterns,191Toolverträge/2Ressourcen und isModified=false. Vier deklarierte Bindungsnavigationen können bekannte Auto-Armwirkung haben; beide eigenenSpuren gemutet, Transport/Aufnahme/Automationsschreiben aus.

Weitere29Toolaktionen als reine Leser: PerformanceMix, Masteraufnahme, Workspace, Groove, Projektmix und Arrangerzustand PASS_PARTIAL. Launcherdefaults LAUNCHER_DEFAULT_BINDING_UNAVAILABLE gesammelt; frischerScopecheck und unabhängigeLeser fortgesetzt. Danach SzenePlayback nativ LAUNCHER_CALLBACK_NOT_FRESH, executed=false/executionUnknown=false/guardExecutionUnknown=false,36von36Guardaufrufen zurück,0Mutationsaufrufe. NativeFailure zeigt scenes.0.exists callbackEpoch2/minimum2 im alten callbacks-Modus. Wrapper machte daraus executionUnknown=true und sperrteScope. Keine weiterenRPCs,0semantischeWrites in dieserSitzung. Der aktuelleScope bleibt gesperrt, unabhängig von der jetzt belegten Wrapper-Ursache; keine rückwirkende Freigabe/SessionDELETE/Save/Close.

Eine gebündelte DEV-Reparatur: ScenePlayback fordert wie die bestehende Launcher-Inventur stableGetters für Metadaten und Playbackzeilen an und validiert echte gebundene Getter-/Callback-/Identitäts-/ABA-Evidence. Vollständig bekannte native Ablehnungen bekommen einen privaten request-lokalen Bridge-Dispatchmarker. Adapter verlangt lückenlose bekannte Bridge-Receipts; GuardUNKNOWN/fehlendeEvidence/unvollständigeRückkehr bleiben UNKNOWN und quarantänisiert. executed=true bedeutet hier bekannte öffentliche Lesedispatches, keinen semantischen Setter. Keine globale Toleranzlockerung, kein Enumalias, keine gefälschte Callbackfrische. Java-Fixture generiert jetzt auch für Playback echte Produktions-Getterreceipts.

# Changed Files

${changed.map(file=>'- '+prefix+file).join('\n')}

Zusätzlich Rootscripts/Receipts/21bestehendeÜbergabedateien und diesesDokument. Entwicklungs-dist/build-info und generierte Testfixtures durch normalen vollständigenBuild aktualisiert. GeschützteReleases/fremdeExtensions und installierteB89 unverändert.

# Tools Used

PowerShell, Node.js, offizielles MCP-SDK über tatsächliches StreamableHTTP, Bitwig Controller API25/Studio6.1, Java21/javac, lokale offizielle Javadocs, @oai/sky über NodeREPL für erforderlichen Appstart/Dateidialog. Kein BrowserUse, keine globalenMIDI-/Audio-/Sicherheitsänderungen.

# Commands

Vollständiger Build bereits terminal EXIT0, **nicht erneut starten**: scripts/build-scene-read-fix-wave-20261016.ps1, execSession94451. Log ${terminal.log}. Wrapperterminal docs/SCENE_READ_FIX_FULL_BUILD_TERMINAL_20261016.json.

Abgeschlossene Archive-/Source-/SDK-Nachprüfung: scripts/readback-scene-read-fix-build-20261016.ps1 und scripts/readback-scene-read-fix-registry-20261016.mjs. wx-Ausgaben existieren; ebenfalls nicht blind wiederholen. AlteB89-Treiber und altenHost nicht gegen geänderteDEV-Quellen neu starten.

# Tests Performed

Gezielte45Tests bestanden; breitereGruppe84von85, einzigerFehler war stateless-Sitzungsclose-Testannahme, korrigiert und8von8neuenSDK/HTTP-Fällen bestanden. Danach **ein vollständiger Build mit3470von3470Node-/SDK-/HTTP-Tests und147Java-Testklassen erfolgreich**, Syntax und SourceHash392DateieninklusiveLock bestätigt. NeuerGenuineNegativeFixture aus tatsächlichenB89Receipts abgeleitet; seine Nutzung ist Offline-Replay, kein neuerBitwig-PASS. Testfälle prüfen bekannteAblehnung+erlaubtenunabhängigenLeser sowie GuardUNKNOWN/fehlendeEvidence/unvollständigeRückkehr+gesperrtenFolgezugriff. Stateful/stateless über tatsächlichesSDK/HTTP. Java LauncherWindowTest separat3036Prüfungen/178Receipts aus Produktionsdispatcher mit öffentlichenAPI-Proxies, keine native Abnahme.

# Verified Working

Kandidat **${build.candidateBuildId}**; Archiv **${build.archiveSha256}/${build.archiveBytes}Byte**; eingebettetes build-info.json stimmt. Extension.class referenziert /build-info.json per getResourceAsStream; keine BuildInfo.class oder kompilierteBuild-ID-Konstante annehmen. SourceHash separat erneut gelesen. TatsächlicheSDK/HTTP-Registry unverändert191Toolverträge/2Ressourcen,0nativeAufrufe. InstallierteB89 **${build.installedSha256}** sowie Fallback **${build.fallbackArchive}** hashidentisch. Sechs geschützteDateien unverändert.

LetzteB89Instanzmatrix:106nativeToolaktionen,15Teil-PASS/1bekannterFAIL/1WrapperUNKNOWN/174NOT_TESTED,0PASS_FULL,0semantischeWrites. DieseBelege gehören weiterhin B89/ceb14d…, nicht dem neuenKandidaten.

# Not Verified

Kandidat weder installiert noch inBitwig geladen/getestet. Kein neuer Save/Reopen/Export/Hör-/Audio-/Arrangementschreibnachweis. LauncherDefaults-Bindung, historischerAuswahlObserver und Farb-/Enumcluster nicht als repariert ausgeben. Kein Pass auf denKandidaten übertragen.

# Problems

Aktueller eigener TEST-Scope MCP TEST Independent Survey20261016 ist noch geöffnet/gehalten, eigenerHost **execSession14691**, pending0/quarantinedtrue. Installiert und nativ geladen weiterhin B89 **${c.buildId}**. Datei und Sicherung9dc…/61041Byte passiv bestätigt. Keine native Aktion nach Stop. GeschützterNew1-Tab unverändert offen; nicht speichern/schließen. Quelldateien sind jetztKandidat, deshalb altenStartscript nicht neu starten oder Quarantäne leeren.

# Failed Attempts

Kein vollständigerBuild fehlgeschlagen. Eine SDK-Testannahme über SessionDELETE bei statelessHTTP war falsch und wurde präzise korrigiert; keine Sicherheitslockerung. Zusätzliche Archivprüfung erwartete fälschlich BuildInfo.class; vorInstallation anhand realemSource/ZIP korrigiert. Build-ID kommt aus eingebetteterRessource. NativeUnbekanntheit wurde dadurch nicht nachträglich behauptet oder freigegeben.

# Technical Discoveries

Fehlende neueCallbacks nachProjektfence sind von echten Getterfehlern zu unterscheiden. Vorhandener stableGetters-Modus beweist aktuelle Werte und unverändertebeobachteteIdentität, ohne Callbackepoch künstlich zu erhöhen. Ein bekannter nativerRead-Fail darf nicht bloß wegen geworfenerDomainError in unbekannteGesamtausführung umgewandelt werden. Private Dispatchprovenienz schützt davor, beliebigen Fehlerdetails pauschal zu vertrauen. NativeReceiptguard36/36 undmutations0 erlauben diese konkrete Offline-Diagnose; der alteScope bleibt gehalten.

Launcherdefaults-Methoden sind in lokalenTransport-Javadoc exakt SettableEnumValue defaultLaunchQuantization(), SettableEnumValue clipLauncherPostRecordingAction(), SettableBeatTimeValue getClipLauncherPostRecordingTimeOffset(). NativeBinding trotzdem unavailable; konkrete fehlendeIdentity/Handle-/Receiverursache noch nicht belegt. Vor zukünftigenWrites diese drei existierendenHandles rein lesend prüfen, keine Fabrik/Neuregistrierung im gehaltenenScope.

# Limitations

191registriert bedeutet nicht191nativakzeptiert. Kandidat aktuell0nativeTool-PASS. UngeklärteFarb-/Observer-/Monitoring-/Devicebankcluster separat erhalten. Vault weiterhinblocked by policy, secondBrainSynced=false; vier lokaleSecond-Brain-Pendingdateien aktualisiert.

# TODO

Nutzerauflösung des aktuellgehaltenenTEST-Scope abwarten. NachmanuellemBeenden Prozessabwesenheit/Health/disconnected/pending0 und Dateihashes unabhängig prüfen. Jede neueDateiänderung exklusiv sichern, nie ungeprüftalsBaseline übernehmen. Nur eigenenHost14691 über vorhandenen guardedCloseRequest sauber beenden, keinKill/SessionDELETE. Danach autorisierten einzigenExtensionwechsel zum fertigenKandidaten mit Backup-/Hash-/Prozessguards ausführen und tatsächlichgeladenenBuild/Instanz bestätigen.

# Recommended Next Steps

Neue eigene exklusiveTEST-Kopie aus unveränderter9dc-Sicherung, neuerHost/neuesBridgejournal und neueInstanz. ZuerstBaseline und **Szenen-Inventur/Playbackleser** nativ regressionstesten; danach unabhängige G5/G6-Leser einschl.Punch/Launcheraktivität/Send-/Meterzustand. BekannteLauncherdefaults-Ablehnung sammeln und unabhängigeLeser fortsetzen, solange keinUNKNOWN. Keine erneuteAuswahl-/Farb- oder Devicebank-Enum-Risikokette. Erst nach sichererLesewelle musikalischeG2/G3-Erweiterungen, etwaLegato mit separat bestätigten explizitenNotenrückstellungen. VollständigesZiel bleibt offen.
`;
await writeFile(handoverPath,handover,{flag:'wx'});
const delta=`<!-- scene-read-fix-ready-current:start -->
## Aktuell: Szenen-Lesereparatur fertig gebaut und offline geprüft; native Freigabe ausstehend

16.10.2026. **Ein vollständiger Build erfolgreich:3470Node-/SDK-/HTTP-Tests,147Java-Testklassen,Syntax und SourceHash392DateieninklusiveLock.** Kandidat **${build.candidateBuildId}**, Archiv **${build.archiveSha256}/${build.archiveBytes}Byte**. Zusätzliche Source-/ZIP-/SDKHTTP-Nachprüfung bestanden, unveränderte191Toolverträge/2Ressourcen,0nativeAufrufe. Kein zweiterBuild. KeineInstallation/Extensionwechsel und kein nativerKandidaten-PASS.

**Gebündelt korrigiert:** ScenePlayback-Metadaten/Playbackzeilen verwenden vorhandenen streng validierten stableGetters-Modus; bekannte nativeRead-Ablehnungen erhalten nur bei privater lückenloserDispatchprovenienz bekanntenAusführungsstatus. GuardUNKNOWN/fehlendeEvidence/unvollständigeRückkehr bleiben gesperrt. Echte Java-Dispatcherfixtures aktualisiert, positive/negative SDK-Fälle abgedeckt. AndereFarb-/AuswahlObserver-/Enumcluster nicht alsbehoben markieren.

**NativeGrenze unverändert:** installiert/geladenB89 **${c.buildId}**, Instanzceb14d3d-69c4-4e6e-8305-ad7f01dad13e, eigenerHost14691, Projekt **MCP TEST Independent Survey20261016** (im echtenNamen Leerzeichen vorDatum), pending0/quarantinedtrue. 106nativeAktionen/0Writes/15Teil-PASS/1FAIL/1WrapperUNKNOWN/174NOT_TESTED/0Voll-PASS bleibennurB89-Historie. KeineFolge-RPCs/SessionDELETE/Save/Close/Retry/Rollback nachStop. Datei/9dc-Sicherung61041Byte unverändert. AktuellenScope nicht durch Serverneustart freigeben. GeschütztenNew1-Tab nichtspeichern/schließen. Altecf2/47b/c04-Sicherungen erhalten. B89-Archiv jetzt unverändert unter **${build.fallbackArchive}** gesichert; DEV-dist ist absichtlich derneueKandidat.

**Fortsetzung:** Nutzerauflösung des aktuellenTEST-Scope, dannProzess-/Dateigrenze prüfen undneueÄnderungenseparatsichern. Erst danach einmaliger kontrollierter autorisierterExtensionwechsel und neue isolierteTEST-Sitzung. SzenePlayback/Freshness-Regressionsgruppe vor weiteremWrite-Survey; unabhängigeG5/G6-Leser ohne Auswahl-/Farb-/Devicebankrisikopfade bündeln. Autoritativ **${handoverPath}**, **docs/SCENE_READ_FIX_BUILD_ARCHIVE_READBACK_20261016.json**, **docs/SCENE_READ_FIX_SOURCE_REGISTRY_READBACK_20261016.json**. AlleFullBuild-/wx-Treiber bereitsbeendet, nichtblindwiederholen. 21bestehendeÜbergaben plus neueFixübergabe; SecondBrainlokalvorbereitet/Vaultunverändert, secondBrainSynced=false. Gesamtziel offen.
<!-- scene-read-fix-ready-current:end -->

`;
const dir='builds/scene-read-fix-ready-doc-backup-20261016';await mkdir(dir,{recursive:false});const documents=[];for(const d of c.documents){const bytes=await readFile(d.path),backup=dir+'/'+d.path.replace(/[\\/:]/g,'_');await writeFile(backup,bytes,{flag:'wx'});await writeFile(d.path,delta+bytes.toString('utf8'));documents.push({path:d.path,sha256:sha(await readFile(d.path)),backup,previousSha256:sha(bytes)});}
const checkpoint={...c,timestamp:new Date().toISOString(),status:'SCENE_READ_FIX_BUILD_AND_OFFLINE_REGISTRY_VERIFIED_NATIVE_SCOPE_HELD_USER_RESOLUTION_REQUIRED',buildRunning:false,fullBuildExecSessionId:94451,fullBuildTerminalExitCode:0,fullBuildAttemptsThisWave:1,candidateBuildId:build.candidateBuildId,candidateArchive:build.archive,candidateArchiveSha256:build.archiveSha256,nodeTests:3470,javaTestClasses:147,sourceHashVerified:true,toolContractsUnchanged:true,installedBuildId:c.buildId,installedArchiveSha256:build.installedSha256,fallbackArchive:build.fallbackArchive,installationPerformed:false,nativeCandidateVerified:false,changedFiles,handover:handoverPath,handoverSha256:sha(await readFile(handoverPath)),documents,receipts:['docs/SCENE_READ_FIX_FULL_BUILD_TERMINAL_20261016.json','docs/SCENE_READ_FIX_BUILD_ARCHIVE_READBACK_20261016.json','docs/SCENE_READ_FIX_SOURCE_REGISTRY_READBACK_20261016.json','docs/SCENE_READ_FIX_READY_PASSIVE_GUARD_20261016.json'].map(path=>({path})),fullGoalComplete:false,secondBrainSynced:false};for(const r of checkpoint.receipts)r.sha256=sha(await readFile(r.path));
await writeFile('docs/SCENE_READ_FIX_READY_CURRENT_CHECKPOINT_20261016.json',JSON.stringify(checkpoint,null,2)+'\n',{flag:'wx'});for(const d of documents)assert.equal(sha(await readFile(d.path)),d.sha256);console.log(JSON.stringify({status:checkpoint.status,candidate:build.candidateBuildId,archiveSha256:build.archiveSha256,nodeTests:3470,javaTestClasses:147,documents:documents.length,newHandover:handoverPath,installed:false,nativeCandidateVerified:false}));
