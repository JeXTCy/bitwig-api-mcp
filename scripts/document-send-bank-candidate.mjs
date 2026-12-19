import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join,resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const proof=await json(join(root,'docs/SEND_BANK_CANDIDATE_VERIFICATION.json')),archive=await json(join(root,'docs/SEND_BANK_ARCHIVE_VERIFICATION.json')),api=await json(join(root,'docs/SEND_BANK_API_EVIDENCE.json')),preview=await json(join(root,'docs/SEND_BANK_REAL_HTTP_PREVIEW.json')),runtime=await json(join(root,'docs/SEND_BANK_RUNTIME_READBACK.json'));
assert.equal(proof.status,'SEND_BANK_CANDIDATE_LOCAL_BUILD_PARITY_PASS');assert.equal(archive.buildId,proof.buildId);assert.equal(preview.buildId,proof.buildId);assert.equal(preview.previewClosed,true);assert.equal(api.status,'SEND_BANK_INSTALLED_PUBLIC_API_EVIDENCE_PASS');assert.equal(runtime.buildId,proof.baseBuildId);
const note=`# Project
Bitwig API MCP – beobachtete Send-Bank und Routing-Grenzen

# Date
${preview.timestamp}

# Goal
Den vollständig übernommenen Auftrag mit 51 Abschnitten weiter umsetzen, insbesondere Sends/Mixer/Track-Routing (9/10/27). Erreichbare öffentliche Send-Werte mit eindeutiger Owner-Bindung anbieten; kein globales Routing-Inventar erfinden.

# Starting State
Aktiver installierter und tatsächlich laufender Release ${proof.baseBuildId} auf http://127.0.0.1:8875/mcp hat 71 Tools. Bitwig ist bei frischem Prozess-/HTTP-Readback beendet, Pending 0. Generische Send-Handles existieren, aber kein spezialisiertes vollständiges beobachtetes Send-Fenster. Projektwahl für weitere Live-Abnahme noch offen. Originalprojekt und vorhandene Controllerkonfiguration bleiben erhalten.

# Work Performed
Neuer kumulativer Kandidat ${proof.buildId} in ${proof.directory}. Native SendBankState.read über tatsächlichen Extension.execute eingebunden. Neues Tool bitwig_get_send_bank verlangt gebundenen Channelpfad und expectedChannelId. Zwei Getterpässe prüfen Root-/Projekt-/Owner-/Bankbindung, alle gelesenenen Values und Revisionen, Bankgröße/Offset sowie tatsächliche Objekt-/Value-Empfänger. Keine Auswahl, Paging, API-Setter oder automatische Wiederholung. Send-Namen bleiben auch bei Duplikaten getrennt. Ziel-ID bleibt unbekannt.

# Changed Files
Neu: extension/src/main/java/de/jextcy/bitwigmcp/SendBankState.java, extension/src/test/java/de/jextcy/bitwigmcp/SendBankStateTest.java, src/send-bank-schema.mjs, test/send-bank-http.test.mjs. Extension.java Dispatcher, server.mjs Toolregistrierung und scripts/docs.mjs ergänzt; build.ps1 ruft den Java-Test auf. Zwei ältere Tests zählen nun ausdrücklich 72 Tools/88 Beispiele. Alle bisherigen 71 Schemas/Beschreibungen/Annotations und 86 Beispielbodies unabhängig gleich. Keine andere vorherige Java-/Node-/Testquelle und kein Dependency-Lock verändert. Root-Scripts scripts/*send-bank* und SEND_BANK*.json sind separate Vorbereitung/Verifikation/Dokumentation; sie wählen oder installieren keinen Release.

# Tools Used
Bitwig Control Surface API Skill, lokale offizielle Bitwig-Javadoc/API-JARs, JDK 21 javap/javac/java/jar, Node/npm, vorhandenes MCP SDK 1.32.0, PowerShell. Keine zusätzlichen Abhängigkeiten, Subagenten oder Maussteuerung.

# Commands
Kandidatenbuild: & '${proof.directory}\\build.ps1'. Root-Nachweise: node scripts\\verify-send-bank-candidate.mjs; .\\scripts\\verify-send-bank-archive.ps1; node scripts\\capture-send-bank-api-evidence.mjs; node scripts\\verify-send-bank-runtime-preview.mjs. Letzter Aufruf startet nur eine flüchtige eigene HTTP-Vorschau auf einem vom Betriebssystem gewählten lokalen Port und schließt sie; kein bestehender Prozess wird beendet. Bei Bitwig-Verbindung vor Offline-Prüfung bricht die Vorschau ab. Kein Produktionsstart auf 8875 über Kandidatenbuild. Root build/install/start/test verwenden weiterhin CURRENT_RELEASE.json mit fad5.

# Tests Performed
Vollständiger Build: 333 Node-Tests, 26 direkt vom Build gestartete Java-Testklassen, 98 Module Syntax, 118 Quell-/Lock-Dateien, 72 Tools und 88 anhand ihrer Schemas geprüfte Beispiele. SendBankStateTest: 76 Prüfungen ohne Mutation; gültiges Fenster, Index 18, leere/letzte Bank, nicht verfügbare Sendposition, gleiche Namen, falscher Owner, nicht initialisierte Bank, unbeobachtete Werte, NaN/Range/Enum-Fehler, ungültige Größe/Position, Getterfehler, Root-Epoch-/Owner-/stille Value-/Objektänderung während Reads und fehlende Inputbindung. Sechs tatsächliche native Extension.execute-Receipts über zwölf SDK-HTTP-Aufrufe mit Bridge-Mock, fünf Schemaablehnungen vor Dispatch. Separat alle Testquellen gegen das fertige Archiv kompiliert: dieselben 76 Prüfungen und sechs gepackte Dispatcher-Receipts PASS. Wirklicher Kandidaten-HTTP auf flüchtigem Port bestätigt 72 Tools/2 Resources, neues Schema, Offline-Leseablehnung und ungültige Mutationfelder; echte Bridge, keine Service-/Bridge-Mocks in dieser Vorschau. Vorschau-Port nach Schließen wieder bindbar. Buildlog ${proof.testLog}, SHA256 ${proof.testLogSha256}.

# Verified Working
LOCAL_SOURCE_BUILD_PARITY_PASS und PACKAGED_NATIVE_DISPATCH_PASS. Fertiges Archiv ${proof.archive}, ${proof.archiveBytes} Byte, SHA256 ${proof.archiveSha256}. ACTUAL_HTTP_PREVIEW_PASS mit echter SDK-Sitzung; ausschließlich HTTP-/Offlinebeleg. Gepackte Klassen enthalten SendBankState samt Frame/Capture und den Dispatcher; keine Bitwig-Implementierungs-/Testklassen gepackt. Bestehende installierte Extension und HTTP-Build fad5 unabhängig erhalten.

# Not Verified
Dieser Kandidat ist nicht installiert und nicht im tatsächlichen Bitwig geladen. Kein echter Send-State-/Paging-/Level-/Mode-/Routing-/Audio-Readback. Kein vollständiges Routing-Inventar, alle 51 Abschnitte und 729 extrahierten Anforderungen bleiben im Gesamtaudit erhalten; kein Gesamtabschluss.

# Problems
Bitwig und frische Testprojektbaseline fehlen. Neuer Kandidat muss vor echter Native-Abnahme gemeinsam als Extension und HTTP ausgewählt/gebaut/installiert werden. Aktiven fad5-HTTP nicht allein wegen Kandidatenexistenz oder früheren Timeouts beenden. Vor einem begrenzten eigenen Neustart die konkrete PID/Erstellungszeit/Exe/Listener und Pending erneut prüfen. Fremde/andere Ports nicht übernehmen.

# Failed Attempts
Erster Kandidaten-Build: 331/333 Node-Tests, zwei Fehler waren alte starre Zählwerte 71/86. Ursachen gezielt angepasst, bisherige Verträge zusätzlich unverändert geprüft, vollständiger neuer Build 333/333 PASS. Fehlgeschlagener Log unter logs/send-bank-candidate-build-attempt-1.log erhalten. Beim zweiten Build löste PowerShell den relativen Tee-Logpfad nach Push-Location im Kandidaten auf; der verifizierte finale Logpfad steht deshalb ausdrücklich oben, der alte Root-Log ist kein PASS-Beleg. Ein Patchanker war unvollständig, Werkzeug lehnte vor Änderung ab; danach exakten Anker verwendet. Ein Werkzeugaufruf zum Archivverifier scheiterte an JavaScript-Quoting vor Ausführung, anschließend korrigiert. Ein anfänglicher kombinierter Leseaufruf wurde von automatischer Richtlinienprüfung ohne nähere Begründung abgewiesen; einzelne reine Datei-/Prozess-/HTTP-Reads funktionierten regulär.

# Technical Discoveries
Öffentliches SourceSelector-Interface hat genau vier Deklarationen für zwei Statuswerte (aktuelle/deprecated Aliasgetter), keine createSourceBank. Das ist eine Einschränkung dieses Interfaces, kein globales API-Verbot. Interne com.bitwig.extension.api.project.routing-Klassen sind keine öffentlich unterstützte Controller-Schnittstelle und wurden nicht benutzt. SendBank navigiert Sends; Bank.itemCount ist Gesamtzahl, getSizeOfBank Fenstergröße und getCapacityOfBank initiales Maximum. Send liefert sendChannelColor (seit API 2), isPreFader/sendMode (seit API 10; AUTO/PRE/POST), isEnabled (seit API 18), geerbte Parameterwerte/Automation. Kein Send-Destination-ID-Getter aus dieser Schnittstelle. Raw hat keinen universell garantierten physikalischen Bereich. Elf tatsächliche installierte primäre Interface-/Javadoc-Quellen mit Hashes und javap-Signaturen in SEND_BANK_API_EVIDENCE.json.

# Limitations
completeBankWindowCoverage bestätigt nur die Indexabdeckung der gebundenen Send-Bank und bedeutet keine vollständige Routing-Matrix. Für größere Banks: aktuellen sendBank.scrollPosition über vorhandenen beobachteten Value-Pfad ändern, neues Fenster lesen, Voroffset mit frischem Scope zurückstellen; diese Abfrage selbst paginiert nicht. Nur während init wirklich angelegte Sends/Channels werden akzeptiert. Master/Layer/Pad ohne initialisierte Send-Bank wird BINDING_NOT_CONFIGURED, nicht unsupported_by_bitwig_api. Gleichnamige Return-Namen oder gleiche Farben sind keine Zielidentität. Nicht existente Sendpositionen innerhalb einer Bank werden als exists=false berichtet. Inputflags ohne Binding sind unbekannt, kein falsches false. Zweimalige Controller-Getter sind ein beobachteter Fensternachweis und keine atomare oder zeitübergreifende Projektgarantie. Channel-Farben liefern keine hörbare Bewertung.

# TODO
Neuen gemeinsamen Kandidaten nach vollständiger Quellen-/Archivprüfung auswählen, eigenen aktuellen HTTP begrenzt aktualisieren und tatsächliche Extensioninstallation prüfen. Bitwig mit eindeutigem Testprojekt öffnen; Native-Build/Instanz/Root/API/Projekt/Pending prüfen. Danach reale Send-Inventur mit Bankpaging und Voroffset-Rückstellung sowie EQ-/Compressor-/Clip-Akzeptanz auf autorisierten eigenen Kick/Bass-Tracks. Weitere öffentliche Routing-/Hardware-Bindungen einzeln untersuchen; keine vollständige Verfügbarkeit aus Reflection oder Mock-PASS ableiten.

# Recommended Next Steps
Zuerst echte Bitwig-/Projektbaseline herstellen und kumulativen Build gemeinsam in Native-/HTTP-Runtime übernehmen. HTTP 8875 ist aktuell weiterhin fad5 mit 71 Tools; die geschlossene Kandidatenvorschau mit 72 Tools ist kein laufender Produktionsendpoint. Gesamtziel ACTIVE.
`;
const exportDir=join(root,'docs/second-brain-export-send-bank');await mkdir(exportDir,{recursive:true});
const paths=[join(root,'docs/SEND_BANK_CANDIDATE_HANDOVER.md'),join(exportDir,'Bitwig API MCP Sends.md'),join(proof.directory,'HANDOVER.md')];for(const path of paths)await writeFile(path,note);
const readme=`# Bitwig API MCP – Send-Bank-Kandidat\n\nBuild ${proof.buildId}; kumulativ auf fad5. 72 Tools/88 Beispiele, 333 Node-Tests/26 Java-Testklassen lokal PASS; neue Send-Abfrage bitwig_get_send_bank. Nicht installiert, keine echte Bitwig-Abnahme. Root CURRENT_RELEASE.json bleibt fad5 auf8875. Die tatsächliche flüchtige HTTP-Vorschau wurde geschlossen.\n\n[Übergabe](HANDOVER.md) enthält Dateien, Befehle, Belege und verbleibende Grenzen.\n`;
await writeFile(join(proof.directory,'README.md'),readme);
const limits=join(proof.directory,'docs/KNOWN_BITWIG_API_LIMITATIONS.md'),before=await readFile(limits,'utf8');
if(!before.includes('## Beobachtete Send-Bank'))await writeFile(limits,before+'\n## Beobachtete Send-Bank\n\nNeues bitwig_get_send_bank liefert Owner-/Root-gebundenes aktuelles Send-Fenster mit globalen Indizes, Namen, normalized/raw/display, Pre-Fader, AUTO/PRE/POST, enabled, Automation und Returnfarbe. Keine Destination-ID oder globale Routing-Matrix. SourceSelector bietet nur zwei Eingangsstatuswerte; keine globale API-Abwesenheit daraus ableiten. init-fremde Banken bleiben BINDING_NOT_CONFIGURED. Echter Native-Readback dieses Kandidaten steht aus. Details ../HANDOVER.md.\n');
const report={timestamp:new Date().toISOString(),status:'SEND_BANK_HANDOVER_EXPORT_WRITTEN',buildId:proof.buildId,artifacts:await Promise.all(paths.map(async path=>({path,sha256:sha(await readFile(path))}))),candidateReadme:{path:join(proof.directory,'README.md'),sha256:sha(await readFile(join(proof.directory,'README.md')))},candidateLimitations:{path:limits,sha256:sha(await readFile(limits))},vaultWritten:false,fullGoalComplete:false};
await writeFile(join(root,'docs/SEND_BANK_DOCUMENTATION_VERIFICATION.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,artifacts:paths.length,fullGoalComplete:false}));
