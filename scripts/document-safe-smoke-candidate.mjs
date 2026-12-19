import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import {join,resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse((await readFile(join(root,p),'utf8')).replace(/^\uFEFF/,''));
const b=await json('docs/SAFE_SMOKE_CANDIDATE_BUILD_VERIFICATION.json'),p=await json('docs/SAFE_SMOKE_CANDIDATE_PARITY_VERIFICATION.json'),runtime=await json('docs/SAFE_SMOKE_RUNTIME_INVENTORY.json');
if(b.status!=='SAFE_SMOKE_CANDIDATE_BUILD_PASS'||p.status!=='SAFE_SMOKE_CANDIDATE_PARITY_PASS')throw Error('Verifikation fehlt');
const text=`# Bitwig API MCP: sicherer Windows-Smoke-Test

## Projekt und Datum
Neuer HTTP-MCP-Server mit Java-Extension. ${new Date().toISOString()}.
Projekt: ${root}. Kandidat: ${b.directory}.

## Ziel
Abschnitt 41 des vollständig übernommenen Anhangs verlangt elf getrennte Schritte einschließlich Parameterprüfung, Teständerung, unabhängigen Rücklesens, Wiederherstellung und deren Prüfung. Die übrigen 51 Abschnitte mit 729 extrahierten Punkten bleiben Teil des Auftrags. Der Gesamtauftrag ist weiterhin offen.

## Ausgangszustand und Diagnose
Der vorherige Smoke-Test in Build c008 übersprang bei leerer Device Chain die Parameterprüfung und konnte trotzdem PASS melden. Sein finally-Block schrieb den alten Metronomwert ohne Vorwertvergleich oder Projektprüfung, auch nach einer fehlgeschlagenen Teständerung. Die Diagnose beruht auf dem vorhandenen Quelltext; diese alte Wiederherstellung wurde nicht an einem Benutzerprojekt ausgelöst.
Bitwig und der eigene HTTP-Prozess waren bei der aktuellen unabhängigen Inventur abwesend. Eine frühere Session New 1 ist historisch belegt, derzeit jedoch nicht lesbar. Der Grund für das Beenden ist UNKNOWN.

## Durchgeführte Arbeit
- Elf einzelne Prüfzustände statt eines pauschalen PASS. Leere Geräte-/Parameterlisten führen zu INCOMPLETE.
- Standardmäßig sieben lesende Prüfungen. Schritte 8–11 werden im Lesemodus ausdrücklich NOT_REQUESTED; fullSmokeVerified bleibt false.
- Schreibmodus verlangt einen ausdrücklich genannten Projektnamen, passenden Build und beobachtete Projektwurzel samt Revision sowie eine konkrete Java-Extension-Instanz.
- Der Test verändert ausschließlich transport.isMetronomeEnabled bei gestopptem Transport, deaktivierter Arranger-Aufnahme und deaktiviertem Automation Write. Er erstellt keine Tracks oder Geräte.
- Der native Setter prüft expectedExtensionInstanceId und optionale preconditions einschließlich observedRevision direkt vor dem Aufruf. CAS über expectedCurrent bleibt erhalten. String-Revisionswerte, Brüche, negative Werte und Zahlen außerhalb des exakt darstellbaren JSON-Integer-Bereichs werden verworfen.
- Wiederherstellung nur nach einem bestätigten Testsetter und bei unverändertem aktuellen Wert/Context/Observer-Revision. Wurde der Originalwert bereits unabhängig beobachtet, ist kein Restore-Setter nötig. Bei unbekannter Ausführung mit verändertem Wert wird kein Restore geraten; der Bericht verlangt weitere Prüfung.
- Rootwechsel, neue Root-Revision bei gleicher ID, neue Extension-Instanz und manuelle ABA-Wertänderungen verhindern die Wiederherstellung. Ein fehlgeschlagener Test bleibt fehlgeschlagen, selbst wenn der Originalwert später gelesen wurde.
- Jede Operation erfolgt höchstens einmal; keine Wiederholung nach verlorener Schreib-/Restore-Antwort. Berichte sind datiert und überschreiben frühere Nachweise nicht. Ungeprüfte Exception-Texte und URL-Zugangsdaten werden nicht ausgegeben.

## Geänderte Dateien
Fünf vorhandene Dateien im separaten Kandidaten: src/server.mjs, extension/src/main/java/de/jextcy/bitwigmcp/Extension.java, build.ps1, scripts/smoke.mjs und test-bitwig-mcp.ps1.
Drei neue Dateien: src/smoke.mjs, test/smoke-http.test.mjs und extension/src/test/java/de/jextcy/bitwigmcp/SmokeGuardsTest.java.
Im Projekt wurden zusätzliche Prüfskripte und diese Dokumentation angelegt. check-normalized-runtime.ps1 kann nun einen separaten Berichtspfad erhalten. Eine versehentliche Aktualisierung des früheren Runtime-Berichts wurde nach Sicherung des neuen Berichts bytegenau anhand seines zuvor dokumentierten Hashes zurückgenommen; beide Messzeitpunkte liegen getrennt vor.
Das eingefrorene Vier-Dateien-Paket, seine Quellen/Ziele, das installierte 91e6-Archiv und 15 vorherige Kandidatenarchive blieben unverändert. Der neue Kandidat wurde nicht installiert.

## Werkzeuge und Befehle
PowerShell, Node, offizielles MCP SDK, Java 21, lokal installierte Bitwig-API-25-Archive und bitwig-control-surface-api-Skill. Keine neue Dependency.
Build: im Kandidaten .\\build.ps1. Projektprüfung: .\\scripts\\verify-safe-smoke-candidate.ps1 und node scripts/verify-safe-smoke-parity.mjs.
Nach getrennt verifizierter Installation und Verbindung des genau passenden Kandidaten:

\`\`\`powershell
Set-Location '${b.directory}'
.\\test-bitwig-mcp.ps1 -Project 'New 1'
# Vollständige elf Schritte; expliziter Track ist optional:
.\\test-bitwig-mcp.ps1 -Write -Project 'New 1' -TrackId '<frisch gelesene Channel-ID>'
\`\`\`

Die Channel-ID stammt aus einer neuen Live-Inventur. Bei einem anderen freigegebenen Projekt den Namen entsprechend ersetzen. Nicht auf der Grundlage eines alten Projekt-Snapshots starten.

## Tests und verifizierte Ergebnisse
Vollständiger Build mit Exit 0: ${b.nodeTests} Node-Tests, ${b.javaTestClasses.length} Java-Testklassen, ${b.syntaxModules} geprüfte JavaScript-Module und ${b.sourceFilesPlusLock} Source-/Lock-Dateien. Neue Abnahme: 20 Fälle über echte SDK-HTTP-Verbindungen zu Service-Mocks und 18 Java-Prüfungen am Produktionssetter mit öffentlichen Interface-Mocks. Diese Tests sind kein Bitwig-Live-Nachweis.
Archiv: ${b.archive}; ${b.archiveBytes} Bytes; SHA256 ${b.archiveSha256}.
Build-ID: ${b.buildId}. Service-Eintrag, eingebettete Build-ID, kompilierte Guard-Symbole und Ausschluss gebündelter Bitwig-/Testklassen geprüft.
Kompatibilität: 160 bestehende Dateien unverändert, fünf gezielt geändert, drei ergänzt; 68 Tool-Schemas vollständig unverändert und bestehende Felder von bitwig_api_set_value erhalten. Zwei optionale Guards ergänzt. 69 Tools und 77 unveränderte, erneut schemavalidierte Beispielaufrufe.
Echter CLI-Lauf ohne Bitwig: logs/safe-smoke-offline-cli.log, erwarteter Abbruch INCOMPLETE, kein Schreibmodus. Keine neue Bitwig-Mutation.

## Nicht verifiziert und Grenzen
Neue Guards und alle elf Smoke-Schritte noch nicht gegen Bitwig ausgeführt. Kein hörbarer Audiotest, keine abgeschlossene API-/Plugin-/Projekt-Vollabdeckung. Die Source-Build-ID deckt src/extension/Lock ab; Windows-/CLI-Skripte werden zusätzlich über Datei-Parität und Berichtshashes geprüft.
Root-ID/Revision und Extension-Instanz beschreiben beobachtete Scope-Bindungen, keine persistente bwproject-Dateiidentität. Lesen und Prüfen über mehrere HTTP-Aufrufe ist kein atomarer Gesamtprojekt-Snapshot. Native Guards reduzieren Änderungen zwischen Lesen und Schreiben; es wird keine ununterbrochene Erfassung beliebiger Benutzeränderungen behauptet.
Lesende Track-/Device-Inventur kann interne Banks/Cursor navigieren. Der Test verspricht keine Wiederherstellung des gesamten UI-/Cursor-Zustands. Er stellt allein den geprüften Metronomwert wieder her. Verdeckte Änderungen ohne Observer-Revision sind nicht erkennbar. Unbekannte Ausführung mit verändertem Wert verlangt manuelle oder neue gezielte Zustandsprüfung, keine automatische Überschreibung.

## Fehlversuche
Erster Java-Lauf scheiterte an einem zu engen Vergleich des Test-Fehlertexts: Graph.read liefert OBSERVATION_NOT_READY mit Zielpfad. Test auf Code mit optionalem Pfadsuffix korrigiert; der Produktionsfehler blieb erhalten. Log: logs/safe-smoke-candidate-build-first-java-test-failure.log. Anschließend vollständiger Build bestanden.

## Probleme und TODO
1. Eine neue Live-Session und ein freigegebenes Testprojekt fehlen; die Projektfrage bleibt offen. Frühere Freigabe eigener Kick-/Bass-Testtracks in New 1 gilt nur in diesem Scope mit neuer Baseline.
2. Das eingefrorene ältere Installationspaket ist weiterhin pending. Keinen neueren Kandidaten stillschweigend an dessen Stelle installieren.
3. Vault-Verzeichnis hat für CodexSandboxUsers aktuell ReadAndExecute/Synchronize. Neue Übergabe nur lokal unter docs/second-brain-export-safe-smoke vorbereitet; tatsächliches Schreiben im Second Brain nicht verifiziert. ACL/Defender wurden nicht geändert.
4. Nach konkret abgestimmter Installation: Build-/Instanz-/Root-Nachweis, sieben lesende Stufen, dann elf Stufen mit geeignetem bestehendem Testgerät oder ausdrücklich freigegebenen eigenen Fixtures. Fehlende Parameter dürfen nicht durch einen positiven Teststatus verdeckt werden.
5. Weitere offene API-Bereiche und Live-Abnahmen stehen in FULL_GOAL_AUDIT.md/json. Kein Gesamtabschluss aus diesem Teilfortschritt ableiten.

## Empfohlener nächster Schritt
Ein klar freigegebenes Projekt wieder öffnen, den konkreten kumulativen Kandidaten zur Installation bringen und die neue Live-Baseline prüfen. Erst danach Smoke-/EQ-/Compressor-/Clip-Abnahme fortsetzen.
`;
await writeFile(join(root,'docs/SAFE_SMOKE_CANDIDATE_HANDOVER.md'),text);
await writeFile(join(b.directory,'docs/SAFE_SMOKE_CANDIDATE_HANDOVER.md'),text);
const stage=join(root,'docs/second-brain-export-safe-smoke');await mkdir(stage,{recursive:true});await writeFile(join(stage,'Bitwig API MCP Safe Smoke.md'),text);
await writeFile(join(b.directory,'README.md'),`# Bitwig API MCP – Kandidat ${b.buildId.slice(0,12)}\n\nKumulativer neuer HTTP-Server und Java-Extension, lokal gebaut und getestet, noch nicht installiert oder live abgenommen. Details: [Übergabe](docs/SAFE_SMOKE_CANDIDATE_HANDOVER.md).\n\nMCP: http://127.0.0.1:8875/mcp. Lesetest: .\\test-bitwig-mcp.ps1 -Project 'New 1'. Vollständiger Schreibtest nach Installation/Live-Baseline: .\\test-bitwig-mcp.ps1 -Write -Project 'New 1'. Alle elf Schritte müssen bestehen; leere Device Chain verhindert vollständigen Erfolg.\n`);
const marker='> Stand Safe Smoke: zusätzliche Guards und expliziter Projektname für den Schreibtest. Kandidat nicht installiert/live geprüft. Verbindlicher aktueller Umfang: [Safe-Smoke-Übergabe](SAFE_SMOKE_CANDIDATE_HANDOVER.md).\n\n';
for(const name of ['READBACK_VERIFICATION.md','INSTALL_WINDOWS.md']){
 const path=join(b.directory,'docs',name);let old;
 try{old=await readFile(path,'utf8');}catch(error){if(error.code!=='ENOENT')throw error;old=`# Windows-Installation dieses Kandidaten\n\nDer Kandidat ist gebaut, jedoch nicht installiert. Das ältere eingefrorene Vier-Dateien-Paket bleibt ein eigener offener Vorgang. Dieses Archiv nicht anstelle einer anderen Manifestquelle kopieren.\n\nVorbereitung: JDK 21, Node >=22 und installierte Bitwig Studio 6.1/API 25. Im Kandidatenverzeichnis: .\\build.ps1.\n\nNach eindeutigem Übergang auf diesen Kandidaten: .\\install.ps1 sichert eine vorhandene gleichnamige Extension und prüft den kopierten Hash. Ziel ist C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension. Bei geschütztem Ordner die Sicherheitsregeln unverändert lassen und die konkret geprüfte Datei über den vorgesehenen manuellen Schritt kopieren. Archiv-SHA256: ${b.archiveSha256}.\n\nBitwig Settings → Controllers → JeXTCy → Bitwig API MCP. Datei-Kopie allein beweist keine Ladung. HTTP aus demselben Kandidatenverzeichnis über .\\start-test.ps1 auf freien Ports starten; keine fremden Prozesse beenden. GET /health muss verbunden sein, Build ${b.buildId} und die konkrete extensionInstanceId anzeigen. Anschließend Projektname/Root-ID/Revision und Transport neu lesen.\n\nLesetest: .\\test-bitwig-mcp.ps1 -Project 'New 1'. Vollständiger Test: .\\test-bitwig-mcp.ps1 -Write -Project 'New 1'. Optional -TrackId mit frisch gelesener Channel-ID. Vorhandenes zugängliches Gerät mit Parametern nötig; andernfalls INCOMPLETE. Datierte Berichte unter docs/LIVE_SMOKE_*.json. Diese Anleitung dokumentiert eine noch offene Installation und Live-Abnahme.\n`;}
 if(old.startsWith(marker))old=old.slice(marker.length);await writeFile(path,marker+old);
}
const artifacts=[];for(const path of ['docs/SAFE_SMOKE_CANDIDATE_HANDOVER.md','docs/SAFE_SMOKE_CANDIDATE_BUILD_VERIFICATION.json','docs/SAFE_SMOKE_CANDIDATE_PARITY_VERIFICATION.json','docs/SAFE_SMOKE_RUNTIME_INVENTORY.json','docs/second-brain-export-safe-smoke/Bitwig API MCP Safe Smoke.md','logs/safe-smoke-offline-cli.log'])artifacts.push({path,sha256:sha(await readFile(join(root,path)))});
const report={timestamp:new Date().toISOString(),status:'SAFE_SMOKE_DOCUMENTATION_STAGED',buildId:b.buildId,artifacts,secondBrainWriteVerified:false,secondBrainStageOnly:true,candidateInstalled:false,liveCandidateVerified:false,fullGoalComplete:false,runtimeProofTimestamp:runtime.timestamp};
await writeFile(join(root,'docs/SAFE_SMOKE_DOCUMENTATION_VERIFICATION.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,artifacts:artifacts.length}));
