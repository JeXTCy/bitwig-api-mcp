import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const release=await json(join(root,'docs/CURRENT_RELEASE.json')),deployment=await json(join(root,'docs/CURRENT_RELEASE_DEPLOYMENT_FINAL.json')),http=await json(join(root,'docs/CURRENT_RELEASE_REAL_HTTP_VERIFICATION.json')),rebuild=await json(join(root,'docs/CURRENT_RELEASE_REBUILD.json'));
if(release.buildId!=='fad5cac253f96de72cc2de5d7431742d62cd8b674bf90fa7b6b19c8a49297953'){await import('./document-current-send-release.mjs');process.exit(0);}
assert.equal(deployment.installedHashVerified,true);assert.equal(deployment.httpBuildVerified,true);assert.equal(deployment.buildId,release.buildId);assert.equal(http.toolCount,71);assert.equal(rebuild.pinnedArchiveUnchanged,true);
const rootTests=await readFile(join(root,'logs/current-release-root-tests.log'),'utf8'),buildLog=await readFile(join(root,'logs/current-release-root-build.log'),'utf8');
for(const log of [rootTests,buildLog])assert.ok(log.includes('tests 329')&&log.includes('pass 329')&&log.includes('fail 0'));
assert.ok(buildLog.includes('ParameterResetTest PASS checks=58'));
const security=await json(join(root,'docs/CURRENT_RELEASE_SECURITY_VERIFICATION.json'));
const securityListener=await json(join(root,'docs/CURRENT_RELEASE_SECURITY_LISTENER_READBACK.json'));
assert.equal(security.status,'CURRENT_RELEASE_HTTP_SECURITY_SCOPE_VERIFIED');assert.equal(security.buildId,release.buildId);
assert.equal(securityListener.status,'CURRENT_RELEASE_SECURITY_LISTENER_READBACK_PASS');assert.equal(securityListener.securityReportSha256,sha(await readFile(join(root,'docs/CURRENT_RELEASE_SECURITY_VERIFICATION.json'))));
assert.equal(securityListener.processIdentityVerified,true);assert.equal(securityListener.pendingCommands,0);
const oldBackup=await json(join(root,'docs/CURRENT_RELEASE_ENTRYPOINT_BACKUP.json'));
const oldReadme=await readFile(join(oldBackup.directory,'README.md'));assert.equal(sha(oldReadme),oldBackup.entries.find(e=>e.path==='README.md').sha256);
const text=`# Project
Bitwig API MCP – aktueller kumulativer Release und Windows-Einstiege

# Date
${deployment.timestamp}

# Goal
Den vollständig übernommenen 51-Abschnitt-Auftrag weiter umsetzen: geprüften aktuellen Quellstand über normale Root-Befehle bauen/starten/testen/installieren und reale Runtime-Belege gewinnen. Kein Gesamtabschluss behauptet.

# Starting State
Historische Root-Einstiege führten Source91e6 und ältere Tests aus, während neue Funktionen nur in kumulativen Kandidaten lagen. Installierte Extension511023Byte/91e6, SHA256 aedcbf6811def2018bce600b07a0636bd1c4263b79c5ecd8814379494ed1f630; Bitwig und eigener HTTP beendet. Obsidian-Kopie neuer Parameterfeedback-Notiz war inzwischen regulär erfolgreich. Keine Freigabe für Änderungen an einem anderen Projekt; Projektwahl für erneute Live-Abnahme weiterhin offen.

# Work Performed
CURRENT_RELEASE.json bindet exakt ${release.buildId}, dessen Quellen/Lock/SDK/Archiv und acht Dokumente. Vor jedem Start/Install/Build werden Quellen, Archiv und Dokumente erneut gelesen. Aktuelle Extension bei beendetem Bitwig regulär kopiert, vorherigen Stand gesichert und beide Hashes unabhängig verglichen. Neuer eigener Node-HTTP-Server mit aktuellem Quellpfad gestartet, PID ${deployment.pid}, Loopback8875; keine alten Prozesse beendet. Echte SDK-MCP-Session bestätigt71Tools und2Resources, Statusresource gelesen,1583dokumentierte Methoden von Runtime-Verbindung getrennt, getrennte Offline-Reads abgewiesen und ungültigen Schreibauftrag vorDispatch abgewiesen. Root-Start/Test/Smoke/Install/Build verwenden jetzt den aktuellen Release. rebuild kopiert Quellen in eigenes Buildverzeichnis, kompiliert/packt/testet dort und lässt gepinntes sowie installiertes Archiv unverändert.

# Changed Files
Root README.md/package.json/build.ps1/install.ps1/start-test.ps1/test-bitwig-mcp.ps1; neue install-current-release.ps1/start-current-release.ps1/test-current-release.ps1 und scripts/*current-release*. Vorherige sechs Root-Dateien bytegetreu unter ${oldBackup.directory} gesichert. CURRENT_RELEASE*.json/Logs/isolierter Build hinzugefügt. Root src/extension/Lock und HANDOVER bleiben historische91e6-Quellen; aktiver Sourcepfad ist CURRENT_RELEASE.releaseDirectory. Original-Documents-Repository, Controllerkonfiguration, drei alte Vault-Paketziele und alle vier alten Paketquellen unverändert.

# Tools Used
Node/npm, MCP SDK1.32.0 Streamable HTTP, PowerShell, vorhandenes JDK21 javac/jar, öffentliche installierte Bitwig6.1/API25-JARs und Dokumentation. Bereits angewendeter Bitwig Control Surface API Skill. Keine Subagenten, Maussteuerung oder Sicherheitsänderungen.

# Commands
Projektroot C:\\Users\\JeXTCy-Razer\\source\\bitwig-api-mcp: npm.cmd run check; npm.cmd test; .\\build.ps1; .\\install.ps1 -CheckOnly; .\\install.ps1; .\\start-test.ps1; .\\test-bitwig-mcp.ps1. npm.cmd start startet denselben geprüften Release im Vordergrund; nicht gleichzeitig mit start-test.ps1 ausführen. Bei belegtem Port wird kein Prozess beendet. Schreibsmoke nur nach frischer bestätigter Projektbaseline mit .\\test-bitwig-mcp.ps1 -Write -Project 'EXPLIZITES_TESTPROJEKT'. Keine Schlüssel/Tokens in Befehle oder Dokumentation aufnehmen.

# Tests Performed
Root npm test329/329PASS; tatsächlicher Root rebuild329/329Node plus25Java-Testklassen einschließlich58Resetchecks PASS, Quellen115Dateien/Lock und96ModuleSyntax/71Tools/86Beispiele. Frischer Build ${rebuild.archive}; SHA256 ${rebuild.archiveSha256}. Neuer Build nicht automatisch installiert. Tatsächlicher SDK-HTTP-Endpunkt mit71Schemas/2Resources/Statusresource; zwei Offline-Leseablehnungen und falsches confirm im Reset-Schema ohne native Dispatch. Echter readonly Root-Smoke: Schritt1PASS, Schritt2INCOMPLETE/EXTENSION_NOT_CONNECTED_OR_BUILD_MISMATCH, null Schreib-/Restoreanfragen. Eigener PID/Exe/exakte UTC-Erstellungszeit/127.0.0.1-Listener unabhängig gelesen. Vorherige Mockabnahmen bleiben deren eigenen begrenzten Nachweise.

# Verified Working
INSTALLED_FILE_HASH_VERIFIED: ${release.archiveBytes}Byte, SHA256 ${release.archiveSha256} im tatsächlichen Bitwig-Zielordner. BACKUP_HASH_VERIFIED: vollständiger91e6-Vorstand in CURRENT_RELEASE_INSTALLATION.backup. ACTUAL_HTTP_MCP_VERIFIED: ${release.endpoint}, Build${release.buildId},71Tools,2Resources, Pending0. ROOT_BUILD_AND_TEST_ROUTE_VERIFIED. Diese Belege bestätigen keine Bitwig-Ausführung.

# Not Verified
Bitwig beendet; aktuelle Extension nicht im Host geladen, keine DAW-Baseline und keine realen Write/Readback/Restore-Belege für diesen Release. Vollständige EQ-/Compressor-/Clip-, Plugin-, Automation-, Audio-, Last- und Langzeitabnahme offen.1583dokumentierte API-Methoden bedeuten nicht1583ausgeführte Methoden. Vollständiger51Abschnitt-Auftrag nicht abgeschlossen.

# Problems
Für echte Live-Abnahme muss Bitwig mit einem eindeutig gewählten Testprojekt erreichbar sein. Der alte Vier-Dateien-Installer hat weiterhin seinen originalen Vorwertguard; weil die Extension absichtlich aktualisiert wurde, lehnt er dieses Ziel jetzt vor Kopieren ab. Seine drei alten Vault-Ziele werden nicht stillschweigend angewendet. Kandidatenberichte von vor18:27Z mit candidateInstalled=false sind historische lokale Nachweise; aktuelle Installation ausschließlich CURRENT_RELEASE_INSTALLATION/DEPLOYMENT_FINAL. Historische Paritätsverifier, die unveränderten91e6-Zielhash verlangen, passen nach dieser dokumentierten Installation nicht mehr auf den aktuellen Targetzustand.

# Failed Attempts
Erster Root-Patch wurde vom Patchwerkzeug vorAusführung wegen zweier Operationen auf derselben Datei abgewiesen; Dateien unabhängig gelesen, unverändert, danach Root-Einstiege mit gesicherten Vorwerthashes regulär geschrieben. Erster Prozessreadback verglich ISO-String mit automatisch von PowerShell7 aus JSON erzeugtem DateTime und lehnte ab. Tatsächlicher Prozess/PID/Exe/Listener unverändert; Ursache Typkonvertierung. Vergleich jetzt exakte UTC-Ticks mit voller Subsekundenpräzision, erneutPASS; kein Prozessneustart und kein abgeschwächter Identitätsguard.

# Technical Discoveries
Reguläre PowerShell-Kopien funktionieren jetzt sowohl für neue Vault-Notiz als auch Extension. Kein früheres Sicherheitsproblem als aktuell fortbestehend behaupten. JAR-Rebuild kann trotz identischem Sourcebuild andere Archivhashes haben (z.B. Buildmetadaten); installierter gepinnter Hash wird nicht automatisch durch Rebuild ersetzt. MCP/HTTP-Verbindung ist bei beendetem Bitwig erreichbar, native Reads melden korrekt EXTENSION_NOT_CONNECTED. PowerShell7 ISO-JSON-Datum vor exaktem Prozessvergleich typgerecht normalisieren.

# Limitations
Manifest markiert Release als lokal geprüft, nicht als gesamtes Produkt live abgenommen. PIDs sind nur mit Erstellungszeit/Executable/Listener/Version gültig. Roothistorische Quellen sind erhalten; Änderungen am aktiven Code gehören in einen neuen prüfbaren Release und dürfen einen laufenden gepinnten Stand nicht unbemerkt verändern. Rebuild aktualisiert keinen laufenden Prozess und keinen Installationshash. Kein automatisches Bitwig-Starten, kein fremdes Projekt verändert.

# TODO
Offene Projektwahl klären; Bitwig öffnen, dann geladenen Native-Build/API/Extension-Instanz/Root/Projekt/Pending unabhängig lesen. Erst danach autorisierte temporäre Kick/Bass-Fixtures im bestätigten Projekt und geforderte echte EQ-/Compressor-/Clip-Tests, Restaurierung und Cleanup. Weitere konkrete API-Lücken und Anhangpunkte einzeln prüfen. Alte Recovery-Mutationen nicht wiederholen.

# Recommended Next Steps
Bitwig mit dem gewählten Testprojekt bereitstellen. Eigener HTTP ist bereits erreichbar; kein zweiter Serverstart und keine weitere manuelle Extensionkopie nötig. Zuerst frische Read-only-Baseline, anschließend passende echte Integrationstests. Gesamtziel bleibt ACTIVE.
`;
function readable(s){for(const [a,b]of [['mit71Tools und2Resources','mit 71 Tools und 2 Resources'],['71Tools und2Resources','71 Tools und 2 Resources'],['71Tools/2Resources','71 Tools / 2 Resources'],['71Schemas/2Resources','71 Schemas / 2 Resources'],['71Tools/86Beispiele','71 Tools / 86 Beispiele'],['1583dokumentierte','1.583 dokumentierte'],['1583ausgeführte','1.583 ausgeführte'],['Bitwig6.1/API25','Bitwig 6.1 / API 25'],['SDK1.32.0','SDK 1.32.0'],['Schritt1PASS','Schritt 1 PASS'],['Schritt2INCOMPLETE','Schritt 2 INCOMPLETE'],['329/329Node','329/329 Node'],['329/329PASS','329/329 PASS'],['25Java-Testklassen','25 Java-Testklassen'],['58Resetchecks','58 Reset-Prüfungen'],['115Dateien/Lock','115 Dateien/Lock'],['96ModuleSyntax','96 Module Syntax'],['Source91e6','Source 91e6'],['Extension511023Byte/91e6','Extension 511.023 Byte / 91e6'],['Loopback8875','Loopback 8875'],['Pending0','Pending 0'],['Schritt1PASS/Schritt2INCOMPLETE','Schritt 1 PASS / Schritt 2 INCOMPLETE'],['86schema-geprüfte Beispielaufrufe','86 anhand der Schemas geprüfte Beispielaufrufe'],['Der vollständige51Abschnitt-Auftrag bleibt offen.','Der vollständige Auftrag mit 51 Abschnitten bleibt offen.'],['wenn8875frei','wenn 8875 frei'],['nur nach frischer','nur nach frischer']])s=s.replaceAll(a,b);return s;}
const securityNote=`Sicherheitsabnahme ${security.timestamp}: ${security.actualHttpChecks} tatsächliche HTTP-Prüfungen für Host/Origin/CORS und exakt 1 MiB Körpergrenze einschließlich Chunked-/UTF-8-Überlauf bestehen. ${security.optionalAuthFixtureChecks} Prüfungen der optionalen Token-Autorisierung verwenden dieselbe Produktionsmiddleware auf einem separaten flüchtigen Loopback-Listener ohne Bitwig-Brücke; ungültige Autorisierung erreicht keinen Handler, korrekte Autorisierung schon, kein Token im Fixture-Audit. Bestehende Serverkonfiguration unverändert. Frischer unabhängiger Prozess-/Erstellungszeit-/Executable-/Listener-/HTTP-Build-Abgleich ${securityListener.timestamp} bestätigt weiterhin eigenen PID ${securityListener.pid} ausschließlich auf 127.0.0.1:8875, Pending 0, Bitwig beendet. Belege: CURRENT_RELEASE_SECURITY_VERIFICATION.json und CURRENT_RELEASE_SECURITY_LISTENER_READBACK.json.`;
const handover=readable(text).replace(deployment.timestamp,securityListener.timestamp)
 .replace('# Tests Performed\n','# Tests Performed\n'+securityNote+'\n\n')
 .replace('# Limitations\n','# Limitations\nAbschnitt 46 ist für die geprüften lokalen HTTP-Standardgrenzen belegt. Diese Prüfung ist keine allgemeine Sicherheitsgarantie, keine native Listener-Abnahme bei beendetem Bitwig und kein DAW-Funktionsnachweis.\n\n')
 .replace('# Commands\n','# Commands\nZusätzliche lokale Sicherheitsabnahme: node scripts\\verify-current-release-security.mjs. Sie erzeugt ausschließlich HTTP-Negativanfragen ohne Toolmethoden sowie eine eigene lokale Middleware-Fixture; bestehende Server werden nicht beendet.\n\n');
const exportDir=join(root,'docs/second-brain-export-current-release');await mkdir(exportDir,{recursive:true});
const paths=[join(root,'docs/CURRENT_RELEASE_HANDOVER.md'),join(exportDir,'Bitwig API MCP Current Release.md')];
const previousDocs=await json(join(root,'docs/CURRENT_RELEASE_DOCUMENTATION_VERIFICATION.json'));
for(const p of paths){const previous=previousDocs.artifacts.find(e=>e.path===p);assert.ok(previous);assert.equal(sha(await readFile(p)),previous.sha256,'Dokument seit letzter eigener Ausgabe verändert');}
for(const path of paths)await writeFile(path,handover);
const readme=`# Bitwig API MCP

Aktueller Release: ${release.buildId}. Die Extension ist per Zielhash installiert; der echte HTTP-MCP-Server läuft auf ${release.endpoint} mit71Tools und2Resources. Bitwig ist aktuell beendet; die tatsächliche DAW-Wirkung des Releases ist noch nicht verifiziert. Der vollständige51Abschnitt-Auftrag bleibt offen.

## Windows

Im Projektroot:

\`\`\`powershell
Set-Location 'C:\\Users\\JeXTCy-Razer\\source\\bitwig-api-mcp'
npm.cmd run check
npm.cmd test
.\\build.ps1
.\\install.ps1 -CheckOnly
.\\install.ps1
# HTTP läuft bereits; nur starten, wenn8875frei ist:
.\\start-test.ps1
.\\test-bitwig-mcp.ps1
# Erst nach frischer bestätigter Projektbaseline:
.\\test-bitwig-mcp.ps1 -Write -Project 'EXPLIZITES_TESTPROJEKT'
\`\`\`

npm.cmd start ist der Vordergrundstart desselben Releases. Bei belegtem Port wird kein Prozess beendet. build.ps1 baut den aktuellen Quellstand in ein neues Verzeichnis unter builds; geprüftes und installiertes Archiv bleiben dabei unverändert. install.ps1 verwendet das geprüfte Manifest, erlaubt regulären Austausch nur bei beendetem Bitwig und bekanntem Vorwerthash, sichert den vorherigen Stand und liest den Zielhash erneut. Bereits passender Zielhash ist ein No-op. Root-Einstiege und npm-Scripts verwenden CURRENT_RELEASE.releaseDirectory; src/extension im Root sind erhaltene historische91e6-Quellen.

## Belege und Dokumentation

- [Aktueller Release und genaue Pfade](docs/CURRENT_RELEASE.json)
- [Handover und bekannte Grenzen](docs/CURRENT_RELEASE_HANDOVER.md)
- [Installation und Sicherung](docs/CURRENT_RELEASE_INSTALLATION.json)
- [Echter SDK-HTTP-Test](docs/CURRENT_RELEASE_REAL_HTTP_VERIFICATION.json)
- [Unabhängiger Runtime-/Dateireadback](docs/CURRENT_RELEASE_DEPLOYMENT_FINAL.json)
- [Vollständiger51Abschnitt-Auftragsabgleich](docs/FULL_GOAL_AUDIT.md)
- [86schema-geprüfte Beispielaufrufe](${release.releaseDirectory.replaceAll('\\','/')}/docs/EXAMPLES.md)

MCP: http://127.0.0.1:8875/mcp. Native Java-TCP-Brücke:127.0.0.1:8876. Diese Ports werden ausschließlich lokal gebunden. Kein stdio-MCP. SDK1.32.0, öffentliche installierte Bitwig6.1/API25.1583dokumentierte API-Methoden sind keine vollständige Laufzeitabnahme. Alle schreibenden Ergebnisse müssen ihre konkrete Verifikationsgrenze ausweisen; unbekannte Ausführung wird nicht automatisch wiederholt.

Die acht angeforderten technischen Dokumente stehen im aktuellen Releaseverzeichnis und sind im Manifest mit Pfad/Hash gebunden. Ältere Root-Dateien und Paketberichte sind datierte historische Nachweise; vor der Umstellung wurden sechs Root-Einstiege bytegetreu gesichert. Der ursprüngliche Server im Documents-Repository bleibt unverändert.
`;
const prior=await json(join(root,'docs/CURRENT_RELEASE_DOCUMENTATION_VERIFICATION.json')).catch(e=>{if(e.code==='ENOENT')return null;throw e;});
const expectedReadme=prior?.rootEntrypoints.find(e=>e.path==='README.md').sha256??oldBackup.entries.find(e=>e.path==='README.md').sha256;
assert.equal(sha(await readFile(join(root,'README.md'))),expectedReadme,'README seit eigener Dokumentation extern verändert');
await writeFile(join(root,'README.md'),readable(readme));
const evidenceFiles=[];for(const p of ['README.md','package.json','build.ps1','install.ps1','start-test.ps1','test-bitwig-mcp.ps1'])evidenceFiles.push({path:p,sha256:sha(await readFile(join(root,p)))});
const vaultPath='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP Current Release.md';
const vaultHash=await readFile(vaultPath).then(sha).catch(e=>{if(['ENOENT','EACCES','EPERM'].includes(e.code))return null;throw e;});
const vaultWritten=vaultHash===sha(Buffer.from(handover));
await writeFile(join(root,'docs/CURRENT_RELEASE_DOCUMENTATION_VERIFICATION.json'),JSON.stringify({timestamp:new Date().toISOString(),status:vaultWritten?'CURRENT_RELEASE_HANDOVER_VAULT_VERIFIED':'CURRENT_RELEASE_HANDOVER_STAGED',buildId:release.buildId,artifacts:paths.map(path=>({path,sha256:sha(Buffer.from(handover))})),rootEntrypoints:evidenceFiles,rootReadmeBackupHashVerified:true,vaultWritten,vaultPath,vaultHash},null,2)+'\n');
console.log('CURRENT_RELEASE_DOCUMENTATION_UPDATED');
