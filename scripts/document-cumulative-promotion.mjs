import assert from 'node:assert/strict';
import {readFile,writeFile,copyFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const plan=await json(join(root,'docs/CUMULATIVE_PROMOTION_PLAN.json')),v=await json(join(root,'docs/CUMULATIVE_PROMOTION_VERIFICATION.json'));
assert.equal(v.status,'CUMULATIVE_PROMOTION_PREFLIGHT_VERIFIED_NO_DEPLOYMENT');assert.equal(v.pureGuardChecks+v.transitionChecks,121);assert.equal(v.protectedFilesUnchanged,true);
const text=`# Project
Bitwig API MCP – vorbereiteter kumulativer Releasewechsel

# Date
${new Date().toISOString()}

# Goal
Den vollständigen Anhang weiter umsetzen. Konkreter nächster Runtime-Schritt: den kumulativen Kandidaten bed8 mit integrierter Capability Matrix installieren und ausschließlich den geprüften eigenen HTTP-Server ersetzen. Keine Gesamtabschlussbehauptung.

# Starting State
Aktiv/geladen ist 4a1265; installierter SHA256 eb8d952b48670127775c9491506edc2e2b5ce32f60095a364badfd965b2c9328. Eigener HTTP PID55220, UTC-Start2026-10-05T23:07:08.8947680Z. Bitwig ist beim letzten Preflight geöffnet (Wrapper28856, App25340, Engine53992), verbunden, beide Pendingzähler0. Kein Laufzeitwechsel erfolgt.

# Work Performed
Root-Installer auf manifestgebundenen geprüften Installationsweg umgestellt; bisheriger ungeprüfter dist-Copy entfernt. Vollständige CIM-Inventur verlangt Systemprozess und erkennt Wrapper, Hauptprozess, verwandte/unklare Bitwig-Prozesse sowie Installationspfad. Alle blockieren den Dateiaustausch. Wechselplan pinnt Kandidatenmanifest, zehn Kontrollskripte, alte Aktivmanifest-/Startrecordhashes und unabhängig hashbestätigte Sicherung der installierten Extension. Ablauf trennt Kopierückkehr von Zielhash, Killrückkehr von Prozessende und Startrückkehr von HTTP-Identität. Nach Fehlern keine automatischen Wiederholungen, Portübernahmen oder Rollbacks; Teilzustand im eigenen Journal.

# Changed Files
install.ps1; install-current-release.ps1; scripts/current-release-common.ps1; scripts/bitwig-process-guard.ps1; cumulative-promotion-guards.ps1; cumulative-transition-core.ps1; promote-cumulative-release.ps1; prepare-cumulative-promotion.mjs; test-cumulative-promotion-guards.ps1; test-cumulative-transition-core.ps1; verify-cumulative-promotion-preflight.ps1; zugehörige JSON-/Markdownnachweise. Der eingefrorene Kandidat bleibt unverändert.

# Tools Used
PowerShell7, CIM Win32_Process, Get-NetTCPConnection, SHA256, Node26, offizieller MCP-SDK im vorher geprüften Kandidaten. Aktuell nur lesende HTTP/version-/health-Abfragen, keine DAW-Mutation.

# Commands
Nur Prüfung ohne Runtime-Wechsel:
~~~powershell
& .\\scripts\\verify-cumulative-promotion-preflight.ps1
& .\\scripts\\promote-cumulative-release.ps1 -CheckOnly
~~~
Apply erst nach ausdrücklicher menschlicher Freigabe genau dieses Plans und selbst gespeichertem/geschlossenem Bitwig. Zwei Applyflags ersetzen keine menschliche Zustimmung. Ausführung: promote-cumulative-release.ps1 -Apply -UserConfirmedSavedAndClosedBitwig -UserAuthorizedExactOwnHttpRestart. Bei geänderten Pins/PID/Startzeit nicht umgehen; neu prüfen.

# Tests Performed
11 PowerShelldateien syntaxgeprüft;55 reine Guardchecks;66 tatsächliche Kontrollflusschecks mit12 simulierten Fehlerpositionen. Keine realen Stops/Kopien in Fixtures. Tatsächlicher Apply-Einstieg ohne explizite Flags abgewiesen; Root-Installer CheckOnly bestätigt Noop inklusive abschließendem Backslash, falscher Zielordner vor Kopie abgewiesen. Tatsächlicher kumulativer CheckOnly bestätigt exakten eigenen Prozess. Vier geschützte Laufzeit-/Installationsdateien vor/nach Prüfungen bytegleich.

# Verified Working
Der neue kumulative Wechsel ist konkret vorbereitet. Kandidatverzeichnis ${plan.candidateDirectory}, ArchiveSHA256 ${plan.archiveSha256},624108Byte. Lokale datierte Kandidatenabnahme392Node/28Java/116Syntax;72Tools/90Beispiele;273Archivklassen. Vier Vorzustandsdateien unabhängig gesichert in ${plan.installedBackup.path}. Aktiver4a-Zielhash, Manifest, Start-/Installationsrecords unverändert;0Produktionsprozesse gestartet/beendet.

# Not Verified
Kandidat nicht installiert oder in Bitwig geladen. Snapshotseiten, native Ereignistags, Cachefrische, Musik-/Routing-/gesamteAPI-Abnahme nicht durch lokale Fixtures bewiesen. Frühere DAW-Belege bleiben ihrem Build/Datum/Projekt zugeordnet. nativeVerified/fullGoalComplete=false.

# Problems
Menschliche Antwort auf den aktualisierten konkreten Kandidatenwechsel steht aus. Die bisherige unbeantwortete79be-Anfrage ist durch diesen kumulativen Plan ersetzt; bisherige Freigaben für andere Builds/PIDs sind kein55220/bed8-Auftrag. Installation benötigt selbst gespeichertes und geschlossenes Bitwig, um ungesicherte Arbeit zu schützen.

# Failed Attempts
Vorbereitung erwartete zunächst einen nicht vorhandenen CURRENT_RELEASE_DEPLOYMENT.json; ENOENT, nur drei lokale Teilbackups angelegt, kein Laufzeitwechsel. Vorhandene tatsächliche Records danach verwendet; neue vollständige Sicherung separat erstellt. Wiederholung des alten verify-capability-matrix-final.mjs scheitert erwartungsgemäß am bewusst geänderten Root-install.ps1-Hash. Sein alter PASS bleibt datierter Vorzustandsbeleg; neuer Installationsweg erhält separate Prüfungen. Nicht als aktuellen PASS ausgeben oder alte Hashassertion schwächen.

# Technical Discoveries
Bitwig Studio.exe mit Leerzeichen und die AudioEngine müssen neben BitwigStudioApp.exe berücksichtigt werden. Fehlgeschlagene oder leere CIM-Inventur beweist geschlossenes Bitwig nicht. Bitwigprozessnames allein können unklare Hilfsprozesse übersehen; Installationspfadgrenze verhindert Verwechslung mit ähnlich benannten Nachbarordnern. PID allein beweist eigene Prozessidentität nicht; UTC-Startzeit, Exe, exakte Startzeile, Loopbacklistener und Build werden gemeinsam geprüft. CommandLines, Header und Tokens werden nicht in Nachweisen gespeichert.

# Limitations
Zwischen getrennten Windows-Prüfungen besteht ein kleines Zeitfenster; vor jedem kritischen Schritt wird erneut geprüft. Kein automatisches Bitwig-Schließen oder -Öffnen, kein Fremdprozessstop, keine Sicherheitsänderung. Teilfehler bewusst stoppen, tatsächlichen Zielhash/Manifest/Prozesszustand separat nachlesen. Der identische bed8-SourceBuild unterscheidet Dokumentationskandidaten nicht; Verzeichnis/Archiv/Manifest-/Generator-/Inventurhashes sind maßgeblich.

# TODO
Nach menschlicher Freigabe Closedzustand und Pins frisch bestätigen, genau diesen Plan anwenden, tatsächliche Datei-/HTTP-Identität unabhängig prüfen. Danach Bitwig durch Benutzer öffnen lassen und native Readback-Abnahme im freigegebenen New1 durchführen; eigene temporäre Kick/Bass erlaubt, danach gezielt aufräumen. Alle51Anhangsabschnitte/729Punkte bleiben vollständig erhalten.

# Recommended Next Steps
Aktualisierte Freigabe für kumulativen bed8/Matrixkandidaten und ausschließlich PID55220 einholen. Bis zur Antwort nur unabhängige lokale/read-only-Arbeit; keine Applyflags eigenmächtig als Zustimmung setzen.
`;
const paths=[join(root,'docs/CUMULATIVE_PROMOTION_HANDOVER.md'),join(root,'HANDOVER.md'),'C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP Cumulative Promotion.md'];
const backup=join(resolve(plan.installedBackup.path,'..'),'HANDOVER-before.md');await copyFile(join(root,'HANDOVER.md'),backup);const artifacts=[];
for(const p of paths){await writeFile(p,text);const b=await readFile(p);assert.equal(sha(b),sha(text));artifacts.push({path:p,sha256:sha(b)});}
await writeFile(join(root,'docs/CUMULATIVE_PROMOTION_DOCUMENTATION.json'),JSON.stringify({timestamp:new Date().toISOString(),status:'CUMULATIVE_PROMOTION_HANDOVER_VAULT_HASH_VERIFIED',artifacts,rootHandoverBackup:{path:backup,sha256:sha(await readFile(backup))},nativeVerified:false,fullGoalComplete:false},null,2)+'\n');
console.log(JSON.stringify({status:'CUMULATIVE_PROMOTION_HANDOVER_VAULT_HASH_VERIFIED',copies:3,runtimeChanged:false}));
