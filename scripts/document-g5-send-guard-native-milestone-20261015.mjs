import {readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,'')),sha=b=>createHash('sha256').update(b).digest('hex');
const prior=await json('docs/G5_SEND_GUARD_FULL_BUILD_RUNNING_CHECKPOINT_20261015.json'),proof=await json('docs/G5_SEND_GUARD_FULL_BUILD_READBACK_20261015.json'),install=await json('docs/G5_SEND_GUARD_INSTALLATION_20261015.json'),binding=await json('docs/G5_SEND_GUARD_OPENED_CLEAN_FILE_BINDING_20261015.json'),matrix=await json('docs/G5_SEND_GUARD_NATIVE_MATRIX_20261015.json'),guard=await json('docs/NATIVE_G5_SEND_DISABLED_GUARD_REGRESSION_20261015.json'),notes=await json('docs/NATIVE_G5_SEND_GUARD_MULTITRACK_CONTENT_READBACK_20261015.json'),transport=await json('docs/NATIVE_G5_SEND_GUARD_TRANSPORT_WORKSPACE_READ_WAVE_20261015.json');
for(const d of prior.documents)assert.equal(sha(await readFile(d.path)),d.sha256,d.path);assert.equal(proof.completeValidationPassed,true);assert.equal(install.installedHashVerified,true);assert.equal(guard.disabledSendGuardNativeVerified,true);assert.equal(notes.cleanFileBothTrackPatternsAndSourceCellsVerified,true);assert.equal(notes.modifiedAfterReadNavigation,false);assert.equal(transport.projectUnmodifiedVerified,true);assert.equal(matrix.unknowns,0);
for(const j of matrix.journalDigests)assert.equal(sha(await readFile(j.path)),j.sha256,j.path);
assert.equal(sha(await readFile(binding.actualFile.path)),binding.actualFile.sha256);assert.equal(sha(await readFile(proof.cleanProject.sourceBackup)),binding.actualFile.sha256);assert.equal(sha(await readFile(install.target)),proof.archiveSha256);assert.equal(sha(await readFile(proof.archive)),proof.archiveSha256);
for(const f of proof.protectedFiles)assert.equal(sha(await readFile(f.path)),f.sha256,f.path);for(const p of [proof.changedMainPreserved.actual.path,proof.changedMainPreserved.preservedCopy.path])assert.equal(sha(await readFile(p)),proof.changedMainPreserved.actual.sha256);
const h=await fetch('http://127.0.0.1:8875/health',{signal:AbortSignal.timeout(5000)}).then(x=>x.json());assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,proof.buildId);assert.equal(h.state.extensionInstanceId,matrix.extensionInstanceId);assert.equal(h.state.projectName,binding.expectedProject);assert.equal(h.pendingCommands,0);assert.equal(h.nativeSafety.quarantined,false);
const log=await readFile('docs/G5_SEND_GUARD_NATIVE_BRIDGE_20261015.ndjson'),logCheckpoint={path:'docs/G5_SEND_GUARD_NATIVE_BRIDGE_20261015.ndjson',snapshotBytes:log.length,snapshotSha256:sha(log),receipts:log.toString('utf8').trim().split('\n').length,stillOpenForAppend:true};
const reportPath='docs/G5_SEND_GUARD_NATIVE_HANDOVER_20261015.md';
const report=`# Bitwig API MCP — Send-Schutz nativ bestätigt, Gruppen gemeinsam regressioniert

Datum: 2026-10-15. Gesamtauftrag Original20 / Ergänzungen0–7 / Native8 / Reset8 aktiv und unvollständig.

## Aktueller Lauf und verifizierte Reparatur

DEV ${proof.buildId}, Archiv/Installationsziel SHA ${proof.archiveSha256}, native Instanz ${matrix.extensionInstanceId}. Eigener HTTP-/Bridgehost läuft in execSession30976 über scripts/start-g5-send-guard-native-20261015.mjs; nicht erneut starten. Default Subscriber-Gate aktiv, zuletzt pending0/quarantinedfalse. Vollbuild14474 ist beendet, exit0; kein laufender Build. 3460Node-Tests/147Java-Klassen, Syntax und SourceHash bestanden. Ein tatsächlicher Vollbuild für diese Fixwelle,1008126.0526ms Wrapperdauer. Archiv enthält genau eine veränderte Java-Klasse (SendValueState$Operation) und zwei Metadatenänderungen; API-Inventur ausschließlich neuer generatedAt. Archivklasse stimmt exakt mit gezielt geprüfter Klasse überein. Eine Extensionkopie/ein Bitwigstart in dieser Fixwelle.

Natives Gegenbeispiel des alten5dc-Builds bleibt historisch: Pegelsetter0→0.125 bestätigt, unabhängiger Send-Read enabledfalse→true unerwartet, sofort UNKNOWN. Keine Rückstellung/SessionDELETE/Save durch Agent. Ursache der Aktivierung aus diesem einen Versuch nicht abschließend bewiesen; confirmed source gap war fehlende Enabled-Vorbedingung und Nachbarprüfung.

Neue native Regression: derselbe ausdrücklich angeforderte Level0.125 gegen einen deaktivierten Send im neuen isolierten Scope wird mit SEND_DISABLED_REQUIRES_EXPLICIT_ENABLE **vor jedem Setter** abgewiesen. Zwei unabhängige Send-Bank-Reads bestätigen Level0/enabledfalse/AUTO unverändert, isModifiedfalse, Datei unverändert. Ein Schreibauftrag wurde sicher abgewiesen,0 Setter ausgeführt. Das ist ein bestätigter Schutztest; **kein positiver Send-Level-Setter-PASS und kein NOOP-Setter**. Send-Leveltool steht daher BLOCKED_PREREQUISITE mit guardNativeVerified=true; Aktivierung und positive Pegeländerung separat ungetestet. Spätere Enabled-/Receiverwechsel verhindern im Offline-Test Erfolg; deren native Mutationstests stehen noch aus.

## Eigene TEST-Datei und Benutzerabschluss

User sagte: Ich schließe das TEST-Projekt ohne Speichern und beende Bitwig selbst. Vollständige Prozessinventur bestätigte0Bitwig-Prozesse. Main-Datei hatte danach trotzdem SHAe1454ba0…/54335Bytes; separat erhalten in post-human-close-send-stop-main-20261015.bwproject. Keine Erklärung oder neue geprüfte Baseline daraus ableiten. Frühere82f04227…/54474B-Sicherung blieb erhalten.

Neue exklusive TEST-Datei wurde aus genau diesem unveränderten Backup kopiert. Beim Öffnen erforderte Bitwig einen Projektordner; automatisierte Radioeingabe wurde wegen Benutzereingabe abgewiesen. Nächster UI-Zustand/Handshake zeigte geöffnetes eigenes Projekt. Datei befindet sich nun im zusätzlichen eigenen Unterordner, Bytes unverändert. Keine automatische Dateiverschiebung/Deletion behaupten. Tatsächlich aktuell geöffnet:

${binding.actualFile.path}

SHA ${binding.actualFile.sha256},54474Bytes, Projektname ${binding.expectedProject}, Root5124bd6a-eca0-4bf5-b7bf-54285d084759. Neue Instanz/Build und eigener anderer Dateipfad isolieren den Lauf vom historischen angehaltenen Main-Scope. Die ursprüngliche e145-Datei nicht als aktuellen TEST verwenden oder überschreiben.

## Native Gruppen in derselben neuen Sitzung

174Toolaufrufe,1 sicher abgewiesener Schreibauftrag,0 tatsächlich ausgeführte semantische Setter,3 Note-Bindungsnavigationen,0 UNKNOWN. 191registrierteTools/1224Varianten:29Teil-PASS,1Monitoring-FAIL,1BLOCKED_PREREQUISITE,160NOT_TESTED,0PASS_FULL. Native191er-Inventur/2Ressourcen tatsächlich überSDK gelesen; keine alten Pässe übertragen. Historische5dc-Matrix944Aufrufe/39Teil-PASS/1FAIL/1UNKNOWN/150NOT_TESTED bleibt getrennt erhalten.

G0/G1/G5/G6/G8: Registry/Capabilities, Track-Fenster mit stableGetters, Send-Fenster beiderTracks, Ranged-Getter, Groove, Parameter-Automationsstatus, vierModulationssamples, Reset-state, PerformanceMix, Track-Crossfade, Projektmix, Arranger/Punch, MIDI-state; danach Taktart, Metronom-/Recording-Einstellungen, Arrangerloop, Masterrecording, Workspace, Actions, Transport-Inspect und Transporthandles. Nur Reads, keine Audio-/Routingziel-/Automationspunkt-/Resetwirkung behaupten.

G2/G3/G7-Inhaltsregression: beide eigenen TrackIDs und Clipmetadaten frisch gelesen. Original4435a693-a1b4-4811-b5c8-62a69b7cadbf Scene0 enthält geprüfte0/60-Quellzelle mitVelocity64/127/Dauer0.5 und leere2/62-Zelle; Scene1 enthältMCP TEST G3 MultiNote 20261015 mit9geprüftenZellen; Scene2leer. Neue6a911f30-5229-4dff-9793-3a26addc3a97 (MCP TEST G7 Secondary 20261015) Scene0 enthält dasselbe9ZellenPattern,Scene1leer. Werte im neuen Build erneut aus öffentlichen Note-Gettern gegen gespeicherten Plan geprüft; keine Übertragung alter Getterergebnisse. Keine neue Note, kein neuer Track, keine Deviceinsertion oder erneuter GUI-Save nötig. Auf der neuen Spur weiterhin kein Instrument behaupten. Native Inhaltprüfung ist kein neuer positiver Note-Write-Test oder vollständiger Song-/Audio-/Save-Reopen-Zyklus dieses neuen Builds.

Nach Bindungsnavigation zuletzt Cursor auf neuer SpurScene0; Arm kann durch diese dokumentierte Navigation true sein. Letzter reiner Transport-/Workspace-Lauf erfasste secondaryArm=${transport.secondaryArmBeforeReads}, mute=true, gestoppt/keineAufnahme/keinAutomationsschreiben, isModifiedfalse, Datei unverändert. Vor künftigen semantischen Writes frisch prüfen und ggf. eigene Spur explizit disarmen, zweimal rücklesen. Kein automatisches Save zur vermeintlichen Reparatur einer Arm-Anzeige.

## Offene Cluster und sichere Fortsetzung

- Monitoring bleibt eigener aktueller Read-FAIL: auto/AUTO; keine erfundene Cursor-Aliasgleichsetzung. Trackbank-Enum-Belege sind keine Cursor-Enum-Belege.
- Historischer Devicebank-Enum-Risikopfad audio_to_audio/audio-effect bleibt BLOCKED_API; nicht über list_devices/deviceBankWindow erneut auslösen. Unabhängige Cursor-/Value-Reads dürfen nur nach Quell-/Handle-/Kontextprüfung folgen.
- Positive Send-Pegel-/Enable-/Mode-Workflows stehen noch aus; Schutztest nicht als komplette Sendabnahme verwenden. Nur bereits explizit aktivierte Sends dürfen künftig den neuen Pegelsetter erreichen. Bei unbekannter Nachbarwirkung erneut sofort stoppen.
- Originaler Offline-MIDI-Fixture-Exit bleibt historisch ursächlich unklar; gesicherte Fehlerstände und spätere volle erfolgreiche Validierung erhalten.

Nächste unabhängige Survey-Gruppe im selben laufenden Host/Bitwig: G4-Cursorgerät und gebundene Parameter über bestehende öffentliche Handles prüfen, ohne Devicebank-Enum-Risikopfad und ohne Polysynth/EQ+ erneut einzufügen. Vorher frisches Health/Root/Dateihash/isModified prüfen. Erforderliche Tracknavigation ausschließlich innerhalb eigener gemuteter TEST-Spuren, keine generischen invoke-Factories. Erst nach sinnvoller weiterer Survey nächste Fix-Welle; keine unnötigen Builds/Swaps/Neustarts.

## Messung, Belege, Second Brain

Diese Fixwelle:1Vollbuild/1Kopie/1Bitwigstart,12ComputerUse-Toolaufrufe/20skyAPI-Versuche (davon1wegenBenutzereingabeabgewiesen),1Projektöffnen,0SaveSubmissions,0BrowserUse. Gesamter dokumentierter G5-Zyklus:3Vollbuildversuche (2historischeFehler+dieserErfolg),1zusätzlichevollständigeNode/Syntax/SourceValidierung,2Extensionwechsel,2Bitwigstartanfragen,50ComputerUse-Toolaufrufe/86skyAPI-Versuche. Keine erfundenen Einsparungszeiten. Native Bridge-Logsnapshot:${logCheckpoint.receipts}Receipts/${log.length}Bytes, appendoffen; SHA ist nur Checkpoint.

Maßgebliche JSONs: G5_SEND_GUARD_FULL_BUILD_READBACK_20261015.json, G5_SEND_GUARD_ARCHIVE_READBACK_20261015.json, G5_SEND_GUARD_INSTALLATION_20261015.json, G5_SEND_GUARD_OPENED_CLEAN_FILE_BINDING_20261015.json, G5_SEND_GUARD_NATIVE_MATRIX_20261015.json und die darin gehashten4nativenJournale. Alle geschützten Releases/Fremdextensions und beide erhaltenen Main-Dateistände erneut hashgeprüft.

Vault wegen dokumentierter Policy nicht beschrieben. Vier lokale Pending-Markdowns aktualisiert,secondBrainSynced=false. Keine Codex-Memory-Dateien geändert. Gesamtziel unvollständig.
`;
await writeFile(reportPath,report,{flag:'wx'});
const marker='g5-send-guard-native-current-20261015',block=`<!-- ${marker}:start -->
## Aktuell: Send-Schutz nativ bestätigt, 174 Aktionen im neuen Build

**2026-10-15.** Installiert und nativ geladen: **${proof.buildId}**, Archiv/Ziel **${proof.archiveSha256}**, Instanz **${matrix.extensionInstanceId}**. **3460Node/147Java/Syntax/SourceHash vollständig bestanden**, Vollbuild14474exit0. Genau eine veränderte Java-Klasse und zwei geprüfte Metadatenänderungen. Alter5dc-Fallback erhalten; CURRENT_RELEASE/geschützteReleases/Fremdextensions unverändert.

**Native Schutzregression bestanden:** Levelauftrag0.125 an deaktivierten eigenen Send wird vor jedem Setter mit SEND_DISABLED_REQUIRES_EXPLICIT_ENABLE abgewiesen. Zwei unabhängige Reads: weiterhin Level0/AUTO/enabledfalse; isModifiedfalse und Dateihash stabil. **0 Setter ausgeführt.** Positive Pegel-/Enable-/Mode-Tests stehen aus; Toolstatus BLOCKED_PREREQUISITE, kein positiver Setter-PASS/NOOP.

**Aktuelle Matrix:**191Tools/1224Varianten, **174Toolaufrufe /1sicherabgewiesenerSchreibauftrag /0semantischeSetter /3Bindungsnavigationen /0UNKNOWN /0PASS_FULL**. **29Teil-PASS /1Monitoring-FAIL /1BLOCKED_PREREQUISITE /160NOT_TESTED**. G0/G1/G5/G6/G8-Reads und9Zellen-Pattern aufbeidenTracks sowieQuellzelle/Leerzustände imneuenBuild frischbestätigt. Kein neuer Song-/Audio-/Note-Write-/Volltoolnachweis. Monitoringauto/AUTO undhistorischerDevicebank-Enum-Risikopfad bleibenoffen. Alte5dc-Matrix944Aufrufe/1UNKNOWN ist historische Evidenz, nicht aufneuenBuild übertragen.

**Tatsächlich geöffnetes eigenes TEST:** ${binding.actualFile.path}; SHA **82f04227…/54474Bytes**, Root5124bd6a…, TrackIDs4435a693…/6a911f30…. Die beim menschlichen Abschluss geänderte alteMain-Datei **e1454ba0…/54335Bytes** wurde separat erhalten und nicht als Baseline akzeptiert. Projektordnerdialog durch Benutzereingabe abgeschlossen; Datei nun im zusätzlichen eigenen Unterordner, Bytes identisch. NativeisModifiedfalse nach Note-/Transport-Reads; Cursor zuletzt neueSpurScene0, zuletzt secondaryArm=${transport.secondaryArmBeforeReads}. Vor Writes frisch scopeprüfen, ggf. ausdrücklich disarmen+zweifachlesen; keine automatische Speicherung.

**Exakte Fortsetzung:** Host läuft in **execSession30976**, scripts/start-g5-send-guard-native-20261015.mjs. Kein zweiter Host/Build. Alle vier SDK-Treiber beendet/unresolvedRequests0; kein aktiver Build. Zuerst frisches Health b89a9a1d…/645e46fa…/eigenesProjekt/pending0/quarantinedfalse sowie aktuelleRoot-/Track-/Dateibindung. Danach unabhängigeG4-Cursor-/gebundeneParameter-Reads im selbenLauf prüfen; bekanntenDevicebank-Enum-Aufruf weiter meiden, keineerneutenInstrumenteinfügungen. BeiUNKNOWN keinRetry/Rollback/SessionDELETE oder abhängigesRPC. Ausführlich: docs/G5_SEND_GUARD_NATIVE_HANDOVER_20261015.md, docs/G5_SEND_GUARD_NATIVE_MATRIX_20261015.json.

DieseFixwelle1Vollbuild/1Extensionkopie/1Bitwigstart/12ComputerUseToolaufrufe/20skyAPI-Versuche/0BrowserUse/0GUISaves; gemesseneBuildWrapperdauer1008126.0526ms. GesamtG5bisher3Vollbuildversuche+1zusätzlichevollständigeNodeValidierung,2Kopien/2Starts. Gesamtziel aktiv undunvollständig; Vaultunbeschrieben,4lokalePendingdateienaktualisiert,secondBrainSynced=false.
<!-- ${marker}:end -->

`;
const documents=[];for(const d of prior.documents){const old=await readFile(d.path,'utf8');assert.ok(!old.includes(marker));await writeFile(d.path,block+old);documents.push({path:d.path,sha256:sha(await readFile(d.path))});}
await writeFile('docs/G5_SEND_GUARD_NATIVE_CURRENT_CHECKPOINT_20261015.json',JSON.stringify({timestamp:new Date().toISOString(),status:'FULL_BUILD_INSTALLED_NATIVE_DISABLED_SEND_GUARD_AND_NEIGHBOR_CONTENT_REGRESSION_SEALED',buildId:proof.buildId,archiveSha256:proof.archiveSha256,extensionInstanceId:matrix.extensionInstanceId,hostExecSessionId:30976,hostRunning:true,buildExecSessionId:14474,buildTerminalExitCode:0,buildRunning:false,project:binding.actualFile,projectName:binding.expectedProject,projectUnmodifiedVerified:true,lastSecondaryArm:transport.secondaryArmBeforeReads,counts:matrix.counts,actions:174,refusedWriteRequests:1,confirmedSemanticSetters:0,unknowns:0,oldUnknownPreservedHistorically:true,disabledSendGuardNativeVerified:true,positiveSendSetterNativeVerified:false,matrix:'docs/G5_SEND_GUARD_NATIVE_MATRIX_20261015.json',matrixSha256:sha(await readFile('docs/G5_SEND_GUARD_NATIVE_MATRIX_20261015.json')),detailedHandover:reportPath,detailedHandoverSha256:sha(await readFile(reportPath)),bridgeLog:logCheckpoint,health:h,documents,fullGoalComplete:false,secondBrainSynced:false},null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:'NEW_SEND_GUARD_NATIVE_MILESTONE_CURRENT',documents:documents.length,buildId:proof.buildId,counts:matrix.counts,actions:174,hostExecSessionId:30976,bridgeLogBytes:log.length}));
