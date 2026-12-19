import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {constants} from 'node:fs';
import {createHash} from 'node:crypto';
const json=async p=>JSON.parse(await readFile(p,'utf8')),sha=b=>createHash('sha256').update(b).digest('hex');
const result=await json('docs/CONNECTION_STABILITY_FINAL_VALIDATION_20261016.json'),proof=await json('docs/CONNECTION_STABILITY_ARTIFACTS_VERIFIED_FINAL_20261016.json'),frozen=await json('docs/CONNECTION_STABILITY_FROZEN_CANDIDATE_20261016.json'),passive=await json('docs/CONNECTION_STABILITY_FINAL_PASSIVE_20261016.json');
assert.equal(result.nodeFail,0);assert.equal(result.nodePass,result.nodeTests);assert.equal(proof.candidateBuildId,result.candidateBuildId);assert.equal(passive.nativeSafety.quarantined,true);
const checkpointPath='docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json',checkpoint=await json(checkpointPath),backup='builds/connection-stability-documentation-before-20261016';await mkdir(backup);
await copyFile(checkpointPath,backup+'/previous-checkpoint.json',constants.COPYFILE_EXCL);
const handover='docs/CONNECTION_STABILITY_HANDOVER_20261016.md';
const current=`
## Aktuell: Lifecycle-Absicherung offline geprüft; native Freigabe offen

16.10.2026. DEV-Kandidat **${proof.candidateBuildId}**, Archiv **${proof.archiveSha256}/${proof.archiveBytes} Byte**; **nicht installiert oder nativ geladen**. Installiert bleibt d6a20409f74c061c6d71b77abb566628d9c1e23c93d08726168f05fab55935e2, Archivhash 1aea80f120db168eb8a55313713b7546d5c8d5eacf17310bdaf88e4a2dde3ee8. Finale Prüfung: **${result.nodePass}/${result.nodeTests} Node-/SDK-/HTTP-Tests, EXIT0**, 141 Java-Prüfaufrufe mit 147 benannten PASS-Klassen; neuer Lifecycle-Test mit 14 Prüfungen und fünf zusätzliche TCP-/Recorded-Replaytests PASS. Syntax, 395 Quell-/Lockdateien, 494 Archivklassen, drei separat kompilierte Extensionklassen sowie **191 unveränderte Toolverträge und zwei Ressourcenverträge** unabhängig geprüft. Genau ein Gesamtbuild, zunächst EXIT1 wegen sieben alten Fixtures; danach gezielte Java-Nachkompilierung, Ressourcennormalisierung, Packaging und vollständige Node-Nachprüfung. Kein zweiter Gesamtbuild. Details und Zwischenfehler: [Übergabe](${handover}).

Bewiesene Codefehler korrigiert: Quarantäne desselben Bridgeobjekts bleibt über UUID-Wechsel, Reconnect und ABA erhalten; alte Socketdaten und Antworten können neue Requests nicht beeinflussen. Zusammengehörige RPCs behalten ihre Requestbindung. Connect ist idempotent. Java-Pendingchecks sind an den ursprünglichen Dispatchsocket gebunden. Ein datensparsamer Ring mit 32 Ereignissen liefert monotone Lifecycle-Korrelation über health. **Die Ursache der echten Bitwig-Neuinitialisierungen bleibt UNKNOWN; keine native Stabilitätsheilung behauptet.** Der öffentliche Heartbeat hat keine autoritative Root-ID; native Root-/Contextguards bleiben unverändert nötig.

**Aktuell passiv beobachtet:** Extension getrennt, pending0, quarantine=true/unidentifiedFailure=true; bei Prozessabfrage kein Bitwig. Der Agent hat Bitwig weder beendet noch gestartet. Die TEST-Datei war bereits vor unserem Snapshot extern geändert: 6c51f996e016454c1c36104e141c0dffde47b728eaf5bb885cadd1cb71ac880c/63888 Byte; separat gesichert, keine verifizierte neue Baseline. Geprüfte Sicherung b4c4d1e09aced0b8b6afd47ecb542394a1ce89e1f10d1a2d7bdf88abc72170c9/61039 Byte und beide Bridgejournale sind unverändert. Der aktuelle Tabzustand von New1 ist nicht messbar. Die Entscheidung „Gesperrte TEST-Kopie offen lassen“ bleibt bindend; externe Änderungen sind keine Recoveryfreigabe.

Historische native Evidenz gilt ausschließlich für d6a/ddd226b8-b7c7-42aa-bdf3-93a17c1d6058: 191 Tools, 1020 Toolaktionen, 11 Writeaufträge/10 bestätigt, 34 PASS_PARTIAL/1 UNKNOWN/156 NOT_TESTED/0 PASS_FULL. Der tatsächlich dispatchte Cross-Track-Move bleibt UNKNOWN. **Keine neuen nativen RPCs, Installationen, Host-/Extension-/Bitwig-Neustarts oder GUI-Aktionen; kein Save, Close, Discard, Cleanup, Retry, Undo oder DELETE der gehaltenen Session.** Ephemere Offline-Testserver wurden separat beendet; deren Sessioncleanup löst den gehaltenen Scope nicht auf.

Nächste Grenze: ausdrückliche Entscheidung zum extern beendeten/geänderten Scope und zur konkreten neuen Stabilitätstestumgebung. Kein automatischer Scopewechsel oder Neustart. Bis dahin ist Phase C **BLOCKED**, das Gesamtziel bleibt offen. [Kausale Diagnose](docs/CONNECTION_STABILITY_CAUSAL_DIAGNOSIS_20261016.md), [Validierung](docs/CONNECTION_STABILITY_FINAL_VALIDATION_20261016.json), [eingefrorener Kandidat](docs/CONNECTION_STABILITY_FROZEN_CANDIDATE_20261016.json). Original20+0–7+Native8+Reset8 bleiben vollständig aktiv. Vier lokale Second-Brain-Pendingdateien aktualisiert, Vault nicht beschrieben, **secondBrainSynced=false**. Nachfolgende Abschnitte sind historisch; frühere Offen-, Build- oder Freigabeangaben sind kein aktueller Livezustand.
`;
// Keep prose readable; technical tokens remain stable.
const readable=current;
const documents=[];
for(const doc of checkpoint.documents){
 const before=await readFile(doc.path),text=before.toString('utf8');await copyFile(doc.path,backup+'/'+doc.path.replaceAll('/','_'),constants.COPYFILE_EXCL);
 const start='<!-- status-wire-cluster-current:start -->',end='<!-- status-wire-cluster-current:end -->',a=text.indexOf(start),b=text.indexOf(end,a);
 const next=a>=0&&b>=0?text.slice(0,a)+start+readable+end+text.slice(b+end.length):'<!-- connection-stability-current:start -->'+readable+'<!-- connection-stability-current:end -->\n\n'+text;
 await writeFile(doc.path,next);documents.push({path:doc.path,sha256:sha(await readFile(doc.path)),previousSha256:sha(before),backup:backup+'/'+doc.path.replaceAll('/','_')});
}
const text=`# Project
Bitwig API MCP – Verbindungsstabilität vor weiteren Gruppentests.

# Date
16.10.2026, ${result.timestamp}. Branch: codex/new-bitwig-api-mcp. DEV: release-candidates/note-preflight-evidence-20261010.

# Goal
Ursachen der zwei echten Abbrüche untersuchen, belegte Lifecycle-/Quarantänelücken korrigieren, anschließend nur autorisierte native Stabilitätsabnahme. Original20, Ergänzungen0–7, Native8 und Reset8 bleiben vollständig erhalten. Kein Rewrite, keine Toolreduktion, keine Songproduktion.

# Starting State
Historisch d6a/ddd, tatsächlich dispatchter Move UNKNOWN, gehaltene TEST-Kopie; letzte Nutzerentscheidung KEEP_OPEN. Neue passive Prüfung: kein Bitwig, health getrennt/pending0/quarantänisiert. TEST-Datei schon extern auf 6c51f996…/63888 Byte geändert; Ursprung unbekannt. Bytekopie vor unserer Arbeit separat gesichert. Alte geprüfte Sicherung b4c4d1…/61039 Byte und beide Journale unverändert. Alle 393 ursprünglichen Quellhashes plus Lock vor Änderung gleich. Neun Pflichtdokumente und deren identische aktuelle Statusblöcke gelesen; Obsidian-Regeln/Status/Handover/MIDI-Lifecycle gelesen, bestehende Vault-Schreibsperre beibehalten.

# Work Performed
Zwei Ereignisketten mit Zeitgrenzen rekonstruiert: receipt.at ist Antwort-/Ablehnungszeit, kein exakter Dispatchzeitpunkt. Hypothesen mit Beleg, Gegenbeleg, Lücke und sicherem Prüfschritt stehen in CONNECTION_STABILITY_CAUSAL_DIAGNOSIS_20261016.md.

Gezielter Fix: Neue UUIDs löschen keine Quarantäne. In-flight-Resultate und abhängige Requestketten verlieren ihre Bindung bei Connection-/Scopegenerationwechsel. Alte Socketdaten/Closeereignisse beeinflussen keine neue Verbindung; Connect ist idempotent. Java-Pending trägt den Originalsocket, auch bei Wechsel während des ersten Setters. Kein späterer Writecheck auf neuer Verbindung, kein Retry/Rollback/Ersatzreceipt. Ein begrenzter Ring enthält nur korrelierte Transportmetadaten, keine Projektinhalte oder Secrets. Bekannte Host-Close-Aufträge und beobachtete Socketwechsel werden getrennt; keine erfundene Bitwig-Ursache.

# Changed Files
Produkt im DEV: src/bridge.mjs, src/bridge-dispatch-scope.mjs, src/native-scope-safety.mjs, src/server.mjs und extension/src/main/java/de/jextcy/bitwigmcp/Extension.java.

Tests: test/bridge-lifecycle.test.mjs, test/lifecycle-receipt-http.test.mjs; test/native-scope-safety.test.mjs und test/offline-dispatch.test.mjs gezielt angepasst. Neuer Java-Test ControllerLifecycleIsolationTest.java, Buildhook in DEV/build.ps1. Rootcheck checks/controller-init-exit-sequence-20261016.test.mjs; bestehende Recorded-Replays unverändert. Root-Helfer für complete/verify/freeze/document-connection-stability sowie 28 aktuelle Dokumente einschließlich vier lokaler Pendingdateien.

# Tools Used
PowerShell, Node, Java21/javac/jar, lokale öffentliche Bitwig-API25/JARs, MCP-SDK1.32.0, isolierte TCP-/SDK-/HTTP-Fixtures, Python zipfile für unabhängige Archivprüfung, Skill bitwig-control-surface-api. Keine Subagents, Modellwechsel, GUI, Browser, echten Bitwig-RPCs oder Systemänderungen.

# Commands
- Gesamtbuild einmal: & './release-candidates/note-preflight-evidence-20261010/build.ps1'
- Inkrementelle Java-Prüfung: scripts/complete-connection-stability-java-batch-20261016.ps1; enthält jetzt auch die bestehende capability-matrix-Normalisierung.
- Finaler Node-Lauf: npm.cmd test im DEV; Log CONNECTION_STABILITY_CLEAN_NODE_SUITE_20261016.log.
- Supplemental: node --test checks/controller-init-exit-sequence-20261016.test.mjs checks/status-wire-recorded-disconnect-20261016.test.mjs checks/remaining-recorded-move-disconnect-20261016.test.mjs
- Exklusiv schreibende Verifikations-/Freeze-/Dokumentationshelfer nicht blind wiederholen; für neue Läufe neue Receiptpfade verwenden.

# Tests Performed
Final **${result.nodePass}/${result.nodeTests} Node PASS, EXIT0**. 141 Java-Prüfaufrufe mit 147 benannten PASS-Klassen, EXIT0; ControllerLifecycleIsolationTest mit 14 Prüfungen. Supplemental 5/5 PASS: vier erhaltene Recordedtests einschließlich 232 exakt übereinstimmender Move-Requests plus Folge über drei simulierte TCP-Instanzen.

SDK-/HTTP-Negativfälle beweisen keinen Write vor Dispatch, genau einen Write bei verlorenem Receipt, kein Auto-Replay, keine weitere abhängige RPC-Aktion und kein DELETE der ungeklärten Session. Reconnect und spätes Receipt heben Quarantäne nicht auf. Java Factory/Exit/Pump/Setter laufen tatsächlich gegen öffentliche API-Proxies. Echtes init wird nicht aufgerufen, weil es Produktport8876 bindet; die init/exit-Ereignisfolge ist eine ausdrücklich isolierte Fixture. Rootguards bleiben maßgeblich: Heartbeats enthalten keine autoritative Root-ID.

# Verified Working
Quell-/Lockhash über 395 Dateien: ${proof.candidateBuildId}. Archiv: ${proof.archiveSha256}, ${proof.archiveBytes} Byte, 494 Klassen bytegleich dem finalen Buildverzeichnis; drei Extensionklassen zusätzlich separat kompiliert und bytegleich. Gegenüber d6a sind nur Extension.class, Extension$Pending.class, build-info.json und api-inventory.json verändert. API-Inventur semantisch gleich, nur generatedAt anders. 191 exakte Toolverträge und zwei Ressourcenverträge per echtem SDK gleich; eigener Metadata-Testserver geschlossen, Session beendet, unresolved0/nativeCalls0.

Eingefrorener Kandidat: ${frozen.path}. Der Source-Snapshot benötigt für Standalone-Nutzung generierte Fixtures und Dependencies; kein behauptetes portables Installationspaket. Installiert bleibt das unveränderte d6a-Archiv, der neue Kandidat ist nicht installiert oder nativ abgenommen.

# Not Verified
Ursache der Bitwig-Neuinitialisierungen und Bedeutung der 19 Warnungen nicht bewiesen. 34533 registrierte Pfade sind keine OS-Handle- oder Observerzahl. Kein nativer Stabilitätsnachweis und kein neuer Live-PASS. Move bleibt UNKNOWN. Keine neue Save-/Reopen-/Playback-/Audio-/Exportabnahme. Aktueller New1-Tabzustand nicht messbar. Extern geänderte TEST-Datei ist kein verifizierter Baselineersatz. Quarantäne bleibt prozesslokal und wird nicht über Serverneustarts persistiert; Neustart ist ohne Scopeauflösung keine zulässige Recovery.

# Problems / Failed Attempts
- Korrigierte Red-Fixture beweist fünf Nodefehler. Der erste Red-Lauf hatte zusätzlich einen Fixture-Timingfehler; deshalb gilt der getrennte korrigierte Red-Beleg. Java-Pending-Red beweist Callbackausführung auf anderem Socket; finale 14 Checks PASS.
- Einziger Gesamtbuild EXIT1: 3512/3519 Node PASS, sieben alte Offline-Fixtures ohne UUID/Connectionbindung. Fixture korrigiert, bestehende Assertions unverändert.
- Folgelauf 3518/3519 PASS: Mein inkrementeller Helfer ließ die vorhandene JSON-Normalisierung aus. Isolierter Vergleich: gleiche Inhalte, 624 Byte Escapingdifferenz. Vorhandenen Normalisierungsschritt ergänzt, Generatortests2/2 PASS, finale Suite komplett grün. Kein zweiter Gesamtbuild.
- Der erste Archivprüfer verlangte fälschlich bytegleiche Inventur. Der Diff zeigte ausschließlich generatedAt als semantischen Feldunterschied; Bytegleichheit und Inhaltsgleichheit anschließend getrennt geprüft. Alle Zwischenlogs bleiben erhalten.

# Technical Discoveries
Belegte Absicherungslücken sind nicht automatisch Ursache der alten UUID-Wechsel. MIDI-Reenumeration ohne Zeiten und 89 stabile Stichproben beweisen keine Kausalität; ein späterer UUID-Wechsel ist durch den dokumentierten UI-Toggle konfundiert. Pendingchecks können mehrstufige Writes enthalten; Originalverbindung vor dem Check prüfen. Eine verworfene Callbackkette rehabilitiert bereits dispatchte Wirkungen nicht.

# Limitations / TODO
Phase C ist **BLOCKED**: keine automatische Auflösung aus externem Shutdown/Dateiänderung ableiten. Historische Matrix d6a/ddd: 34 PASS_PARTIAL, 1 UNKNOWN, 156 NOT_TESTED, 0 PASS_FULL; keine Übertragung auf13a. Vollständige 191er-Abnahme einschließlich Clips/Noten, Mixer/Sends, Devices/EQ, Automation, Arrangement, Save/Reopen/Playback/Audio/Export bleibt offen. Vier Second-Brain-Pendingdateien lokal aktualisiert; Vault unverändert, secondBrainSynced=false.

# Recommended Next Steps
1. Nutzerentscheidung zur extern beendeten/geänderten unsicheren TEST-Kopie und zur konkreten neuen Stabilitätstestumgebung. Vorher keine nativen RPCs, Installation, Host-/Bitwig-Neustarts oder Scopewechsel.
2. Nur bei Freigabe: eigene Hostidentität, pending0, Datei/Backups und installierten Hash passiv erneut prüfen. Alte UNKNOWN-Belege erhalten, keine alte Session löschen; kontrollierter Host-/Extensionwechsel ausschließlich im freigegebenen Umfang. New1 nicht verändern.
3. Frische eigene TEST-Kopie aus unabhängig geprüfter Sicherung, neue Build-/Instance-/Project-/Rootbindung. Zuerst gebündelte Lifecycle-/Reconnect-Lesetests und längere Beobachtung ohne semantische Writes; danach kontrollierte Writes mit Doppelreadback. Bei neuer Ungewissheit sofort Stop und Receiptsicherung.
4. Gruppenteststrategie G0/G1/G2/G3… fortsetzen: gemeinsame Fehler sammeln, gebündelt reparieren, gezielt regressieren. Keine191 Einzelneustarts.
`;
await writeFile(handover,text+'\n',{flag:'wx'});
checkpoint.timestamp=result.timestamp;checkpoint.status='OFFLINE_LIFECYCLE_SAFETY_BATCH_VERIFIED_NATIVE_PHASE_BLOCKED';checkpoint.phase='A_B_OFFLINE_COMPLETE_C_AUTHORIZATION_REQUIRED';checkpoint.previousCheckpoint=backup+'/previous-checkpoint.json';
checkpoint.candidateBuildId=proof.candidateBuildId;checkpoint.archiveSha256=proof.archiveSha256;checkpoint.installed=false;checkpoint.candidateInstalled=false;checkpoint.loadedBuildId=null;checkpoint.loadedInstanceId=null;
checkpoint.nativeEvidenceScope={buildId:'d6a20409f74c061c6d71b77abb566628d9c1e23c93d08726168f05fab55935e2',extensionInstanceId:checkpoint.testedInstanceId};checkpoint.lastNativeTestScope=checkpoint.activeTestScope;checkpoint.activeTestScope=null;checkpoint.activeProject=null;
checkpoint.candidateNativeBaselineVerified=false;checkpoint.candidateNativeStatusGroupVerified=false;checkpoint.candidateMixerSpecificReadVerified=false;
checkpoint.passiveHealth=passive;checkpoint.bitwigRunning=false;checkpoint.hostRunning=true;checkpoint.new1Open=null;checkpoint.testProjectClosed=null;checkpoint.externalTabStateUnknown=true;checkpoint.currentScopeHeld=true;
checkpoint.externalTestFileChange={sha256:'6c51f996e016454c1c36104e141c0dffde47b728eaf5bb885cadd1cb71ac880c',bytes:63888,nativeBaselineVerified:false,source:'passive baseline before this batch',backup:'builds/connection-stability-prechange-20261016/current-external-test-file.bwproject'};
checkpoint.handover=handover;checkpoint.handoverSha256=sha(await readFile(handover));checkpoint.documents=documents;checkpoint.connectionStabilityValidation='docs/CONNECTION_STABILITY_FINAL_VALIDATION_20261016.json';checkpoint.frozenCandidate=frozen.path;
checkpoint.fullBuildsThisWave=1;checkpoint.initialFullBuildExitCode=1;checkpoint.revalidatedFullNodeSuite=result.nodePass;checkpoint.javaTestClasses=147;checkpoint.javaTestInvocations=141;checkpoint.extensionSwapsThisWave=0;checkpoint.bitwigRestartsThisWave=0;checkpoint.hostRestartAfterInterruption=0;
checkpoint.goalStatus='active';checkpoint.previousBlockedGoalStatusReceipt=checkpoint.goalStatusReceipt;delete checkpoint.goalStatusReceipt;checkpoint.nativePhaseBlocked=true;checkpoint.fullGoalComplete=false;checkpoint.secondBrainSynced=false;
checkpoint.nextStep='Obtain direct human resolution/authorization for the externally ended and changed TEST scope and a concrete fresh stability test environment; no native RPC, recovery, installation, host restart or project action before authorization. Preserve New 1 and historical UNKNOWN.';
await writeFile(checkpointPath,JSON.stringify(checkpoint,null,2)+'\n');
for(const d of documents)assert.equal(sha(await readFile(d.path)),d.sha256);
await writeFile('docs/CONNECTION_STABILITY_DOCUMENTATION_READBACK_20261016.json',JSON.stringify({timestamp:new Date().toISOString(),documents,documentsVerified:documents.length,handover,checkpoint:checkpointPath,fullGoalComplete:false,secondBrainSynced:false},null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({documentsVerified:documents.length,handover,phaseC:'BLOCKED',goalComplete:false,secondBrainSynced:false}));
