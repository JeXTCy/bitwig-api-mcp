import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';import {join,resolve} from 'node:path';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,'')),sha=b=>createHash('sha256').update(b).digest('hex');
const c=await json('docs/EC8_SCENE_REGRESSION_CURRENT_CHECKPOINT_20261016.json'),off=await json('docs/EC8_LAUNCHER_SURVEY_CLUSTER_OFFLINE_20261016.json'),proof=await json('docs/SCENE_READ_FIX_BUILD_ARCHIVE_READBACK_20261016.json'),protect=await json('docs/G5_SEND_GUARD_FULL_BUILD_READBACK_20261015.json');assert.equal(off.nodeExitCode,0);assert.equal(off.javaRegressionClasses,3);assert.equal(sha(await readFile(off.log)),off.logSha256);
for(const f of protect.protectedFiles)assert.equal(sha(await readFile(f.path)),f.sha256);assert.equal(sha(await readFile(proof.installedPath)),proof.archiveSha256);
const fallback='builds/ec8-launcher-survey-cluster-prestart-20261016/dist_Bitwig-API-MCP.bwextension';assert.equal(sha(await readFile(fallback)),proof.archiveSha256);assert.equal(sha(await readFile(c.bridgeLog.path)),c.bridgeLog.snapshotSha256);
const root=resolve('release-candidates/note-preflight-evidence-20261010'),hash=createHash('sha256');let files=0;async function walk(dir){for(const e of(await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const p=join(dir,e.name);if(e.isDirectory())await walk(p);else if(/\.(java|mjs|json)$/.test(e.name)){hash.update(p.slice(root.length));hash.update(await readFile(p));files++;}}}await walk(join(root,'src'));await walk(join(root,'extension'));hash.update(await readFile(join(root,'package-lock.json')));const candidate=hash.digest('hex');assert.notEqual(candidate,c.buildId);
const changes=[];for(const name of ['LauncherDefaults','LauncherActivity','ChannelMeterBinding','LauncherDefaultsTest','LauncherActivityFreshnessTest','ChannelMeterBindingTest']){const path='release-candidates/note-preflight-evidence-20261010/extension/src/'+(name.endsWith('Test')?'test':'main')+'/java/de/jextcy/bitwigmcp/'+name+'.java';changes.push({path,sha256:sha(await readFile(path))});}
const buildPre={timestamp:new Date().toISOString(),status:'LAUNCHER_SURVEY_CLUSTER_OFFLINE_VERIFIED_FULL_BUILD_PREPARED',expectedCandidateSourceDigest:candidate,sourceFilesPlusLock:files+1,installedBuildId:c.buildId,installedPath:proof.installedPath,installedArchiveSha256:proof.archiveSha256,fallbackArchive:fallback,changes,protectedFiles:protect.protectedFiles,offlineReceipt:'docs/EC8_LAUNCHER_SURVEY_CLUSTER_OFFLINE_20261016.json',offlineReceiptSha256:sha(await readFile('docs/EC8_LAUNCHER_SURVEY_CLUSTER_OFFLINE_20261016.json')),nodeTargetedTests:56,javaRegressionClasses:3,javaDefaultChecks:1313,javaActivityChecks:548,heldScope:c.expectedScope,bridgeLog:c.bridgeLog,nativeScopeHeld:true,newNativeCalls:0,fullBuildAttemptsThisWave:0,installationPerformed:false,fullGoalComplete:false,secondBrainSynced:false};
await writeFile('docs/LAUNCHER_SURVEY_CLUSTER_BUILD_PRESTART_20261016.json',JSON.stringify(buildPre,null,2)+'\n',{flag:'wx'});
const handover='docs/LAUNCHER_SURVEY_CLUSTER_HANDOVER_20261016.md';const text=`# Project

Bitwig API MCP. DEV: release-candidates/note-preflight-evidence-20261010. Original20, Ergänzungen0–7, Native8, Reset8 und Gruppenteststrategie bleiben offen.

# Date

16.10.2026, Fortsetzung nach manueller Auflösung von MCP TEST Independent Survey 20261016.

# Goal

Szenenfix nativ prüfen, unabhängige Leser im selben Lauf sammeln, gemeinsame Infrastrukturprobleme gebündelt offline untersuchen.

# Starting State

Bitwig unabhängig beendet, alte Main-Datei und geprüfte Sicherung unverändert9dc07c…/61041Byte. Alter eigener Host14691 kontrolliert beendet, EXIT0. Alte B89/ceb-,0692- und4c-Scopes bleiben gehalten. Vollständig geprüfter Szenenfix EC8 genau einmal installiert, ArchivSHA fb67da8b…; B89-Fallback und sechs geschützte Dateien unverändert.

# Work Performed

Eine frische TEST-Kopie **MCP TEST Scene Regression 20261016**, Instanz **${c.extensionInstanceId}**, tatsächlicher installierter/geladener Build **${c.buildId}**. Eigener Host35548: scripts/start-ec8-scene-regression-host-20261016.mjs. Baseline77Aktionen/4deklarierte Bindungsnavigationen: Root/beideSpuren, eineQuellnote unddreiNeunnotenpatterns sowie191Toolverträge/2Ressourcen verifiziert, project.isModified=false. Anschließend44reineLeseraktionen: Szenenplaybackfix besteht nativ, complete=true/8Szenen. Weitere G5/G6-Leser bestätigt. Zwei bekannte Failures gesammelt und nach Scopechecks fortgesetzt: LauncherDefaults LAUNCHER_DEFAULT_BINDING_UNAVAILABLE, LauncherActivity LAUNCHER_CALLBACK_NOT_FRESH. Meterleser hält mit METER_CALLBACK_SCOPE_STALE an:12von12Getter zurück/executionUnknown=false, Quellenbindung nicht bestätigt, Hostquarantäne. Keine FolgerPCs/SessionDELETE/Save/Close. 121Aktionen,0semantischeWrites,19Teil-PASS/2FAIL/1gehaltenerQuellen-UNKNOWN/169NOT_TESTED/0PASS_FULL. TEST-Datei/Sicherung9dc unverändert. Modified=false zuletzt vor der Lesewelle, nicht nach Stop aktualisiert. Eigene sekundäre Spur war durch deklarierte Bindungsnavigation arm=true; beide eigenen Spuren mute=true, Transport/Aufnahme/Automationsschreiben aus. Kein Hör-/Audio-/neuerSave-Nachweis.

Gebündelte Offline-Welle: Die generische Graph-Registrierung überspringt Namen mit Action-Endung, darunter clipLauncherPostRecordingAction() als öffentlicher SettableEnumValue. Reale Produktionsregistrierung im Proxytest reproduziert die Lücke. LauncherDefaults.install registriert jetzt seine drei exakten öffentlichen Value-Accessors beim Init; Receiverkonflikte bleiben abgewiesen, echte Observer/Revisions erforderlich. Keine generische Traversal-Whitelist geöffnet. LauncherActivity liefert den tatsächlichen Callbackpfad/epoch/minimum/revision bei Freshness-Ablehnung. Meter liefert gemessene Unterschiede zwischen gehaltenem Callback-Scope und aktuellem Scope. Beide Sperren unverändert; keine Callback-Umetikettierung, keine Akzeptanz alter Werte. Die konkrete native Meterursache ist damit noch nicht rückwirkend bewiesen. LauncherActivity bleibt bewusst callbackstrikt und nicht als repariert ausgeben.

# Changed Files

Sechs Java-Dateien gemäß docs/LAUNCHER_SURVEY_CLUSTER_BUILD_PRESTART_20261016.json: LauncherDefaults, LauncherActivity, ChannelMeterBinding und die jeweiligen gezielten Testklassen. Neue Root-Test-/Install-/Scope-/Dokumentationsskripte und Receipts. EC8-Archiv und Quellen vorher unter builds/ec8-launcher-survey-cluster-prestart-20261016 gesichert. Projektfremde und geschützte Dateien unverändert.

# Tools Used

PowerShell, Node.js, tatsächliches MCP-SDK/HTTP, Bitwig Studio6.1/API25, DragonwellJava21/javac, @oai/sky nur zum nötigen Appstart und Dateiöffnen. Keine Browseraktionen/globalen Audio-/MIDI-/Sicherheitsänderungen.

# Commands

Native Treiber abgeschlossen, nicht wiederholen: scripts/native-ec8-scene-regression-baseline-20261016.mjs und scripts/native-ec8-scene-g5-g6-read-regression-20261016.mjs. Offline-Test abgeschlossen: scripts/test-ec8-launcher-survey-cluster-offline-20261016.ps1. Nächster notwendiger vollständiger Build vorbereitet: scripts/build-launcher-survey-cluster-20261016.ps1, exclusives Log checks/launcher-survey-cluster-full-build-20261016/full-build.log. Existierenden Build bis Terminal verfolgen, nie doppelt starten.

# Tests Performed

Produktions-Init-Lücke offline reproduziert: LauncherDefaultsInit GAP_REPRODUCED checks5. Nach Reparatur Init17Checks bestanden. Gebündelt3Java-Testklassen bestanden (Defaults1313Checks/91Receipts, Activity548Checks/116Receipts; Meterwerte im targeted.log),56Node-/SDK-/HTTP-Tests bestanden. Alle neue Evidence offline; kein neuer nativer PASS für Java-Änderungen. Build vorbereitet, noch kein vollständiger Build dieser neuen Quellen behauptet.

# Verified Working

Geladener EC8-Szenenleser nativ bestätigt, Baseline-Musikinhalte erhalten. Native-Matrix docs/EC8_SCENE_REGRESSION_NATIVE_MATRIX_20261016.json. Stopreceipt docs/EC8_SCENE_REGRESSION_STALE_METER_STOP_20261016.json. Offline-Welle docs/EC8_LAUNCHER_SURVEY_CLUSTER_OFFLINE_20261016.json. Quellenhash der noch ungebauten Reparatur **${candidate}**,392DateieninklusiveLock; nicht mit geladenem EC8 verwechseln.

# Not Verified

Neue Init-Reparatur/Diagnostik nicht vollständig gebaut, nicht installiert/nativ getestet. Launcherdefaults möglicherweise weiterhin durch unveränderten strikten LauncherActivity-Guard blockiert; Initialisierung allein ist keine native Gesamtreparatur. Meter-Callback-Ursache nicht nachträglich belegbar. Kein Export,Audio,Hörtest,Arrangementschreibtest oder Vollabnahme.

# Problems

Aktuell gehaltener Scope **MCP TEST Scene Regression 20261016**, Host35548. Nutzer wurde konkret um manuelles Schließen ohne Speichern und Beenden gebeten; Antwort nicht voraussetzen. Keine native Folgeaktion, auch bei passivem disconnect nicht automatisch Scope freigeben. New1 nicht speichern/schließen. Alte Scopes bleiben gehalten. Installiertes EC8 und in laufendem Host importierteEC8-Module unterscheiden sich jetzt von geänderten DEV-Dateien; alten Host niemals gegen neue Quellen neu starten.

# Failed Attempts

PowerShell Get-FileHash konnte das offene Append-Bridgejournal nicht lesen; gemeinsame ReadWrite-Lesefreigabe erlaubte passiven Hash ohne Hoständerung. Keine native Aktion dadurch ausgelöst. Vor Fensterbindung wurde einmal kein passendes Fenster gefunden; ohne Input anschließend eindeutiges tatsächliches BitwigStudioApp-Fenster gebunden. Kein Input in Codex.

# Technical Discoveries

Wert-Accessors können auf Action enden; deren Auslassung muss gezielt im Init geschlossen werden, ohne beliebige Actions freizugeben. LauncherWindow-stableGetters haben den Szenenleser nativ repariert. LauncherActivity verwendet separate callbackstrikte Beobachtungen und wird durch dieses Ergebnis nicht automatisch frisch. Stale Meter-Callbacks dürfen nicht auf einen aktuellen Kanal umetikettiert werden; bekannte Getterausführung und ungeklärte Quellenbindung sind unterschiedliche Nachweise.

# Limitations

191registriert bleibt ungleich191akzeptiert. 0vollständig akzeptierte Toolverträge. Native Safety pro Prozess, gehaltene Scopes zusätzlich dokumentiert. Second Brain policybedingt read-only, secondBrainSynced=false; vier lokale Pendingdateien aktualisiert.

# TODO

Genau einen vollständigen Build der gebündelten Welle bis autoritativem Terminal verfolgen. Nach Erfolg unabhängigen Source-/Archiv-/eingebetteten Build-ID-Readback und tatsächliche SDK-Registry prüfen. Noch nicht installieren, solange Bitwig/alter Scope offen ist. Nutzerauflösung anschließend unabhängig per Prozess/Health/pending0/Dateihashes prüfen; geänderteMain exklusiv sichern, nicht als Baseline übernehmen. Eigenen35548Host nur über seinen guardedCloseRequest sauber beenden.

# Recommended Next Steps

Nach sicherem manuellen Prozessende und bestandenem Build einmalige neue Installation. Frische eigene Kopie aus unveränderter9dc-Sicherung, neue Instanz. Native Baseline, Initdiagnose/Launcherdefaults rein lesend, bekannte strikte LauncherActivity-/Meterpfade vorläufig BLOCKED_PREREQUISITE statt erneut als Voraussetzung auslösen. Unabhängige Sendleser sowie musikalische G2/G3-Welle priorisieren, etwa Legato mit explizit geplanten Rückstellungen erst nach unabhängig bestätigter Änderung. UngeklärteFarbe/Auswahl/Devicebankenum weiterhin auslassen. Strict UNKNOWN unverändert.
`;
await writeFile(handover,text,{flag:'wx'});
const delta=`<!-- launcher-survey-cluster-offline-current:start -->
## Aktuell: Drei Lesefehler gemeinsam untersucht, Init-Reparatur und Diagnoseverbesserungen offline geprüft

16.10.2026: Geladener EC8-Szenenfix nativ bestätigt; 121Aktionen/19Teil-PASS/2FAIL/1gehaltenerMeter-Quellenfehler/169NOT_TESTED. Kein semantischer Write. Scope MCP TEST Scene Regression 20261016 /${c.extensionInstanceId} weiter gesperrt, Host35548. Nutzerauflösung ausstehend, keine RPCs nach Meterstop. Datei und geprüfte Sicherung9dc/61041Byte unverändert. Build/Instanzbelege nicht übertragen.

Gebündelte neue DEV-Änderungen: Launcherdefaults-Init bindet seine drei öffentlichen Values ausdrücklich, nachdem reale Produktionsregistrierung die generische Action-Namenslücke reproduzierte. LauncherActivity-/Meter-Ablehnungen liefern präzise gemessene Frische-/Quellscope-Diagnostik bei unverändert strengen Sperren. DreiJava-Klassen plus56Node-/SDK-/HTTP-Tests bestanden. **Neue Quellen ${candidate} sind noch nicht vollständig gebaut oder installiert; tatsächlich geladen bleibt EC8 ${c.buildId}.** Ein vollständiger Build für diese gesamte Welle vorbereitet; kein automatischer Extensionwechsel im gehaltenen Scope. Native Launcherdefaults-Reparatur und konkrete native Meterursache noch nicht bestätigt.

Fortsetzbare Detailübergabe **${handover}**, Buildvorbereitung **docs/LAUNCHER_SURVEY_CLUSTER_BUILD_PRESTART_20261016.json**, gezielteTests **docs/EC8_LAUNCHER_SURVEY_CLUSTER_OFFLINE_20261016.json**. Korrigierte gemessene GUI-Zahl dieses Fortsetzungslaufs:11ComputerUse-Toolaufrufe/**19sky-API-Aufrufe**,1Appstart/1Projektöffnung/1Extensiontausch/0Saves/0BrowserUse. Voriger21sky-Wert war ein Zählfehler. LokaleSecond-Brain-Pendingdateien aktualisiert; Vault bleibt policybedingt unbeschrieben/secondBrainSynced=false. Gesamtziel offen.
<!-- launcher-survey-cluster-offline-current:end -->

`;
const backupDir='builds/launcher-survey-cluster-offline-doc-backup-20261016';await mkdir(backupDir,{recursive:false});const documents=[];for(const d of c.documents){const b=await readFile(d.path);assert.equal(sha(b),d.sha256,d.path);const backup=backupDir+'/'+d.path.replace(/[\\/:]/g,'_');await writeFile(backup,b,{flag:'wx'});const corrected=b.toString('utf8').replace('11 ComputerUse-Toolaufrufe mit 21 sky-API-Aufrufen','11 ComputerUse-Toolaufrufe mit 19 sky-API-Aufrufen');await writeFile(d.path,delta+corrected);documents.push({path:d.path,sha256:sha(await readFile(d.path)),backup,previousSha256:sha(b)});}
await writeFile('docs/LAUNCHER_SURVEY_CLUSTER_OFFLINE_CURRENT_CHECKPOINT_20261016.json',JSON.stringify({...c,timestamp:new Date().toISOString(),status:buildPre.status,candidateSourceDigest:candidate,installedBuildId:c.buildId,fullBuildPrepared:true,fullBuildStarted:false,fullBuildTerminal:false,installationPerformed:false,changedFiles:changes,documents,handover,handoverSha256:sha(await readFile(handover)),buildPrestart:'docs/LAUNCHER_SURVEY_CLUSTER_BUILD_PRESTART_20261016.json',guiMetrics:{...c.guiMetrics,skyApiAttempts:19}},null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({candidateSourceDigest:candidate,sourceFilesPlusLock:files+1,documents:documents.length,handover,fullBuildPrepared:true}));
