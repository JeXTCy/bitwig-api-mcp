import {readFile,writeFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
const sha=b=>createHash('sha256').update(b).digest('hex'),path='docs/LAUNCHER_SURVEY_CLUSTER_READY_CURRENT_CHECKPOINT_20261016.json',raw=await readFile(path),c=JSON.parse(raw),old=await readFile(c.handover);assert.equal(sha(old),c.handoverSha256);
const dir='builds/launcher-survey-cluster-ready-doc-backup-20261016/';await writeFile(dir+'READY_CHECKPOINT_preclarify.json',raw,{flag:'wx'});await writeFile(dir+'HANDOVER_preclarify.md',old,{flag:'wx'});
const text=`# Aktueller verifizierter Fortsetzungsstand – 16.10.2026

Der vollständige Build in **execSession 34333** ist mit **EXIT 0** abgeschlossen. **3.470 von 3.470 Node-/SDK-/HTTP-Tests und 147 Java-Testklassen bestehen.** Für diese gebündelte Reparatur wurde genau ein vollständiger Build ausgeführt.

Neuer Kandidat: **${c.candidateBuildId}**. Archiv: **${c.candidateArchiveSha256}**, **${c.candidateArchiveBytes} Byte**. Unabhängig geprüft wurden der Quellenhash über 392 Dateien einschließlich Dependency-Lock, die eingebettete Build-ID, die kompilierte Ressourcenreferenz sowie vier relevante Produktklassen im Archiv. Die tatsächliche SDK-/HTTP-Registry liefert unverändert **191 Toolverträge und zwei Ressourcen**. Diese Nachprüfung führte **keine Bitwig-Aufrufe** aus.

**Der neue Kandidat ist noch nicht installiert oder nativ geprüft.** Installiert und zuletzt geladen bleibt **${c.installedBuildId}**. Der laufende Host hat diesen EC8-Stand im Speicher; die DEV-Dateien enthalten bereits den neuen Kandidaten. Deshalb den alten Startscript nicht gegen die geänderten Quellen neu starten. Der geprüfte EC8-Fallback liegt unter builds/ec8-launcher-survey-cluster-prestart-20261016/dist_Bitwig-API-MCP.bwextension; SHA fb67da8bbf7eb7669e347015275a681310161abb584d2edbfbb435c0579918d2. B89-Fallback, ältere Sicherungen, geschützte Releases und fremde Extensions bleiben erhalten.

Die gebündelte Änderung repariert die explizite Init-Registrierung der drei öffentlichen Launcherdefaults-Values. Die generische Registrierung hatte den Value-Accessor clipLauncherPostRecordingAction() wegen seiner Namensendung ausgelassen; dies wurde mit der echten Produktionsregistrierung offline reproduziert. LauncherActivity und Meter liefern zusätzlich genauere Fehlerbelege. **Ihre strengen Sperren bleiben bestehen.** Die neue Diagnostik ist kein Nachweis, dass die beiden Callback-Probleme behoben wären.

Nativ bestätigt ist der **EC8-Szenenleser** mit acht Szenen und complete=true. Im selben Bitwig-Lauf wurden **121 Toolaktionen** ausgeführt: **19 Teil-PASS, zwei bekannte FAIL, ein gehaltener Meter-Quellenfehler, 169 NOT_TESTED, kein PASS_FULL**. Es gab **keine semantischen Schreibaufträge** und vier deklarierte Bindungsnavigationen. Baseline: 75.717 ms; anschließende Lesewelle: 38.136 ms. Die Quellnote und drei Neunnotenpatterns wurden frisch bestätigt. Dies ist kein Audio-, Export- oder neuer Save-Nachweis. Frühere Pässe wurden nicht auf andere Builds oder Instanzen übertragen.

**Aktuell gehalten:** Projekt **MCP TEST Scene Regression 20261016**, Instanz **${c.extensionInstanceId}**. Der Meterleser meldete **METER_CALLBACK_SCOPE_STALE**; zwölf von zwölf öffentlichen Gettern kehrten zurück, executionUnknown=false, aber die Callback-Quellenbindung war nicht bestätigt. Danach erfolgten keine weiteren nativen RPCs, keine Session-DELETE, kein Retry und kein Speichern, Schließen oder Cleanup. Der Host ist quarantänisiert, pendingCommands=0. project.isModified=false wurde zuletzt vor der Lesewelle gelesen und nach dem Stopp nicht aktualisiert. Die eigene sekundäre Spur wurde durch Bindungsnavigation scharfgeschaltet; beide eigenen Spuren waren gemutet, Transport, Aufnahme und Automationsschreiben aus. Den geschützten Tab New1 unverändert lassen.

Eigener Host: **execSession 35548**, **PID 665320**, Start **16.10.2026 06:29:32.259949 +02:00**. Script: scripts/start-ec8-scene-regression-host-20261016.mjs. Der letzte passive Abschlussbeleg bestätigt, dass Bitwig und dieser Host noch laufen. Aktuelle Prozesse, Health und Dateihashes stehen in **docs/LAUNCHER_SURVEY_CLUSTER_READY_PASSIVE_GUARD_20261016.json**. TEST-Datei und geprüfte Sicherung sind unverändert: **9dc07c670479c4f4e06e3ed7de289d82f8ed948afa8e18b765adc09c8cd6d012**, jeweils **61.041 Byte**. Das Bridgejournal enthält unverändert **1.319 RPC-Receipts**. Der Nutzer wurde um manuelles Schließen ohne Speichern und Beenden gebeten; eine Antwort nicht voraussetzen.

Die Fortsetzung beginnt nach der manuellen Auflösung mit einer unabhängigen Prüfung von Prozessabwesenheit, disconnected, pendingCommands=0 sowie Main-, Sicherungs- und Loghash. Jede veränderte Main-Datei exklusiv sichern und ihren Inhalt als ungeprüft behandeln. Als neue Baseline ausschließlich die unveränderte, früher gespeicherte und wiedergeöffnete 9dc-Sicherung verwenden.

Nur nach diesen Prüfungen den eigenen Host über **docs/EC8_SCENE_REGRESSION_HOST_CLOSE_REQUEST_20261016.json** kontrolliert schließen. Der Request muss lauten:

~~~json
{
  "buildId": "${c.installedBuildId}",
  "expectedExtensionInstanceId": null,
  "expectedLastKnownInstanceId": "${c.extensionInstanceId}"
}
~~~

Der Host schreibt **docs/EC8_SCENE_REGRESSION_HOST_CLOSED_20261016.json**. ExecSession 35548 bis zum autoritativen EXIT 0 verfolgen. Keine alte SDK-Session löschen und keine native Cleanup-Aktion ausführen.

Anschließend ist genau ein kontrollierter Extensionwechsel zum fertigen Kandidaten vorgesehen: Backup-, Hash-, Prozess- und Portguards erneut prüfen, dann eine neue exklusive TEST-Kopie mit neuem Host und neuer Instanz öffnen. Launcherdefaults zunächst rein lesend prüfen. Die bekannten callbackstrikten LauncherActivity-/Meter-Voraussetzungen vorerst als BLOCKED_PREREQUISITE führen und unabhängige Sendleser sowie musikalische G2/G3-Tests, etwa Legato mit explizit geplanten Rückstellungen, priorisieren. Auswahl-, Farb- und Devicebank-Enum-Risikopfade weiterhin auslassen.

Autoritativ sind **${path}**, **${c.matrix}**, **docs/LAUNCHER_SURVEY_CLUSTER_FULL_BUILD_TERMINAL_20261016.json**, **docs/LAUNCHER_SURVEY_CLUSTER_BUILD_ARCHIVE_READBACK_20261016.json** und **docs/LAUNCHER_SURVEY_CLUSTER_SOURCE_REGISTRY_READBACK_20261016.json**. Die Argumentmatrix umfasst alle 191 Verträge und 1.224 geplanten Varianten; 25 Variantenzeilen enthalten konkrete native Evidence. Die 21 Übergabedateien und vier lokalen Second-Brain-Pendingdateien sind aktualisiert. Der Vault bleibt policybedingt unbeschrieben, **secondBrainSynced=false**. Das Gesamtziel bleibt offen.

Die nachfolgenden vorbereitenden Abschnitte sind historisch. Angaben dort über einen noch ausstehenden vollständigen Build wurden durch diesen Anfang ersetzt.

`;
const body=old.toString('utf8'),index=body.indexOf('# Project\n');assert.ok(index>=0);await writeFile(c.handover,text+body.slice(index));c.handoverSha256=sha(await readFile(c.handover));c.handoverTextReadbackVerified=true;await writeFile(path,JSON.stringify(c,null,2)+'\n');console.log(JSON.stringify({handover:c.handover,sha256:c.handoverSha256,checkpointUpdated:true,productChanged:false}));
