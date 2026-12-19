import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const release=await json(join(root,'docs/CURRENT_RELEASE.json')),http=await json(join(root,'docs/CURRENT_RELEASE_REAL_HTTP_VERIFICATION.json')),deploy=await json(join(root,'docs/CURRENT_RELEASE_DEPLOYMENT_FINAL.json')),rebuild=await json(join(root,'docs/CURRENT_RELEASE_REBUILD.json')),parity=await json(join(root,'docs/CURRENT_RELEASE_ARCHIVE_CODE_PARITY.json')),security=await json(join(root,'docs/CURRENT_RELEASE_SECURITY_VERIFICATION.json')),listener=await json(join(root,'docs/CURRENT_RELEASE_SECURITY_LISTENER_READBACK.json')),promotion=await json(join(root,'docs/SEND_BANK_PROMOTION_EXECUTION.json')),prep=await json(join(root,'docs/SEND_BANK_PROMOTION_PREPARATION.json'));
for(const p of [http,deploy,rebuild,parity,security,listener,promotion])assert.equal(p.buildId,release.buildId);
assert.equal(http.toolCount,release.tools);assert.equal(http.sendBankReadOnlyToolVerified,true);assert.equal(http.sendBankOfflineRejected,true);
assert.equal(deploy.installedHashVerified,true);assert.equal(deploy.processIdentityVerified,true);assert.equal(deploy.bitwigConnected,false);
assert.equal(promotion.processesStopped,1);assert.equal(rebuild.pinnedArchiveUnchanged,true);assert.equal(parity.status,'CURRENT_RELEASE_REBUILD_CLASS_BYTES_IDENTICAL');
const logs={};for(const name of ['current-release-root-tests','current-release-root-build']){const b=await readFile(join(root,'logs/'+name+'.log')),s=b.toString();assert.ok(s.includes('tests '+release.nodeTests)&&s.includes('pass '+release.nodeTests)&&s.includes('fail 0'));logs[name]=sha(b);}
const buildLog=await readFile(join(root,'logs/current-release-root-build.log'),'utf8');for(const name of release.javaTestClassNames)assert.ok(buildLog.includes(name+' PASS'));assert.ok(buildLog.includes('SendBankStateTest PASS checks=76 receipts=6 mutations=0'));
const prior=await json(join(root,'docs/CURRENT_RELEASE_DOCUMENTATION_VERIFICATION.json'));
const paths=[join(root,'docs/CURRENT_RELEASE_HANDOVER.md'),join(root,'docs/second-brain-export-current-release/Bitwig API MCP Current Release.md')];
for(const p of paths)assert.equal(sha(await readFile(p)),prior.artifacts.find(e=>e.path===p).sha256);
assert.equal(sha(await readFile(join(root,'README.md'))),prior.rootEntrypoints.find(e=>e.path==='README.md').sha256);
const install=await json(join(root,'docs/CURRENT_RELEASE_INSTALLATION.json'));
const text=`# Project
Bitwig API MCP – aktueller kumulativer Send-Bank-Release

# Date
${new Date().toISOString()}

# Goal
Vollständig übernommenen Anhang mit 51 Abschnitten und 729 extrahierten Punkten umsetzen. Dieser Schritt übernimmt den lokal geprüften Send-Bank-Stand in Installation, HTTP und normale Root-Befehle. Gesamtziel bleibt ACTIVE und nicht vollständig verifiziert.

# Starting State
Aktiver und installierter Build ${release.previousBuildId} mit 71 Tools. Bitwig geschlossen, Pending 0, eigener Server PID ${promotion.previousPid}; dessen exakte Erstellungszeit, Exe, Startlog, Loopbacklistener und HTTP-Build wurden vor Stop erneut geprüft. Historische Root-src/extension sind weiterhin getrennte 91e6-Quellen.

# Work Performed
30 bisherige Release-Dateien/Logs sowie eigene Vault-Notiz vor Änderungen bytegetreu gesichert: ${prep.backupDirectory}. Neuen Manifeststand vor Auswahl separat geprüft. Genau einen eigenen HTTP-Prozess beendet, keinen fremden Prozess und kein Bitwig. Vorherige Extension regulär gesichert, neue kopiert, beide Hashes unabhängig geprüft. Neuer eigener Node PID ${deploy.pid} auf 127.0.0.1:8875; aktueller Sourcepfad ${release.releaseDirectory}. CURRENT_RELEASE.json bindet Build, Source/Lock, SDK, Archiv und acht Dokumente. Root-Einstiege verwenden diesen Stand. Historischer Reset-Selektor verweigert jetzt Überschreiben eines neueren Release.

# Changed Files
docs/CURRENT_RELEASE.json und dessen aktuelle Installations-/Runtime-/Test-/Sicherheits-/Handoverbelege, Root README.md, scripts/promote-send-bank-release.ps1, prepare-send-bank-promotion.mjs, document-current-send-release.mjs, verify-current-release-runtime-guards.ps1 sowie generische aktuelle Verifier. Kandidatenquellen und gepinntes Archiv nach erfolgreichem Build unverändert. Frühere Send-Kandidatenberichte behalten ihren datierten Umfang candidateInstalled=false; dieser aktuelle Handover und CURRENT_RELEASE_* belegen die spätere Installation.

# Tools Used
Build MCP Apps Skill, Bitwig Control Surface API Skill, vorhandenes PowerShell/Node/npm/JDK21, MCP SDK ${release.sdkVersion}, installierte öffentliche Bitwig 6.1 / Controller API 25. Kein Subagent und keine Sicherheitsänderung.

# Commands
Projektroot C:\\Users\\JeXTCy-Razer\\source\\bitwig-api-mcp: npm.cmd run check; npm.cmd test; .\\build.ps1; .\\install.ps1 -CheckOnly; .\\start-test.ps1 -CheckOnly; .\\test-bitwig-mcp.ps1. Start verweigert belegten Port; laufenden Server nicht erneut starten. Write-Smoke braucht explizites Projekt und frische Native-Baseline. Historische Promotion ist einmalig, Vorwertguard verweigert Wiederholung. node scripts/verify-current-release-http.mjs; node scripts/verify-current-release-security.mjs; .\\scripts\\verify-current-release-runtime-guards.ps1; node scripts/verify-current-release-final.mjs.

# Tests Performed
Root ${release.nodeTests}/${release.nodeTests} Node-Tests PASS. Vollständiger Root-Rebuild: dieselben Node-Tests und ${release.javaTestClasses} direkt gestartete Java-Testklassen, einschließlich 76 Send-Bank-Prüfungen und sechs Dispatcherreceipts. ${release.sourceFilesPlusLock} Source-/Lockdateien, ${release.syntaxModules} Syntaxmodule, ${release.tools} Tools und ${release.examples} schema-geprüfte Beispiele. Rebuild ${rebuild.archive}; SHA256 ${rebuild.archiveSha256}. ${parity.compiledClassesCompared} gepackte Klassennamen und Bytes zwischen gepinntem Archiv und Rebuild identisch; keine Bitwig-/Testklassen gepackt. Echter SDK-HTTP-Test bestätigt ${http.toolCount} Schemas, zwei Resources und Statusresource; Send-Tool readOnly, Offlinefehler und unerlaubtes Mutationsfeld abgewiesen. 14 tatsächliche HTTP-Sicherheitsprüfungen plus sechs Prüfungen derselben optionalen Auth-Middleware auf separatem flüchtigem Loopbacklistener. Start bei belegtem Port und Write ohne Projekt verweigert. Readonly-Smoke INCOMPLETE: Transport PASS, Native EXTENSION_NOT_CONNECTED_OR_BUILD_MISMATCH; null Writes und Restores.

# Verified Working
Installiertes Archiv ${release.archiveBytes} Bytes, SHA256 ${release.archiveSha256}, Backup ${install.backup} mit SHA256 ${install.beforeSha256}. Echter HTTP-Build ${release.buildId}; PID ${deploy.pid}, exakte Prozessidentität, Loopbacklistener und Pending 0 unabhängig gelesen. Lokale Send-Bank-Implementierung und öffentliche Interface-/Dispatcherprüfungen; kein Getter aus echter DAW in diesem Stand.

# Not Verified
Bitwig geschlossen; Native-Build nicht geladen und kein tatsächlicher Send-Bank-/EQ-/Compressor-/Clip-/Plugin-/Audio-Readback dieses Release. Eine MCP-Sitzung beweist keine DAW-Wirkung. 1.583 dokumentierte öffentliche Methoden sind keine vollständige Methodenausführung. Vollständige Routing-Matrix und Send-Destination-IDs unbekannt.

# Problems
Eindeutig gewähltes Testprojekt und geladene Extension fehlen für Live-Abnahme. Frühere Freigabe betrifft eigene temporäre Kick/Bass-Tracks im damaligen New 1; vor neuen Writes aktuelle Projektidentität und Root frisch prüfen. Keine alte Mutation oder Recovery wiederholen.

# Failed Attempts
Erster zusätzlicher Stop-Guard verweigerte vor Kill wegen CIM-Mikrosekunden gegenüber .NET-100-ns-Auflösung (500 ns Rest). Nur submikrosekündlichen Rest zur CIM-Darstellung entfernt; exakter Vergleich und alle übrigen Guards erhalten. Eigener Prozess danach genau einmal beendet. Erster neuer HTTP-Test erwartete executed=false beim allgemeinen Offlinefehler; tatsächlicher bestehender Fehlervertrag liefert executed=null und verified=false. Test auf tatsächlichen Unknown-Vertrag korrigiert, keine Produktionsänderung und kein Erfolg erfunden.

# Technical Discoveries
Rebuild-JAR-Hash kann wegen Archivmetadaten abweichen, während sämtliche 271 gepackten Klassen bytegleich sind. Normaler Windows-Copy reicht für Extension und Vault, keine Defender-/ACL-Umgehung. Send-Bank-Fenster liest zweimal ohne Navigation oder Setter; normalized/raw/display/Mode/Enabled/Automation/Farbe und globale Bankindizes sind lokal geprüft. Raw-Einheit und Routingziel-ID bleiben unbekannt; Name/Farbe sind kein Identitätsbeweis. executed=false in erfolgreichem Native-Send-Read bedeutet keine Mutation; allgemeiner Offlinefehler behält executed=null.

# Limitations
Abschnitt 1 für lokalen HTTP-MCP-Transport und Abschnitt 46 für geprüfte HTTP-Standardgrenzen belegt; kein vollständiger API-/DAW-/Sicherheitsabschluss. Native TCP-Listener derzeit nicht aktiv. Source-/Archiv-/Dokumentprüfung allein bestätigt keine Hostwirkung. Neue Promotion hält Quellen/Archive/Logs des vorherigen Release und historischen Originalserver unverändert verfügbar.

# TODO
Native Build/API/Root/Projekt/Pending nach Öffnen von Bitwig readOnly prüfen; autorisierte echte EQ-/Compressor-/Clip-Abnahme im bestätigten Projekt, unabhängige Reads, Wiederherstellung und Cleanup. Verbleibende Anhangpunkte und öffentliche API-Lücken weiter einzeln bearbeiten.

# Recommended Next Steps
Bitwig mit eindeutig gewähltem Testprojekt bereitstellen. Extension ist bereits installiert und eigener HTTP erreichbar; zuerst frische Native-Baseline, dann abgegrenzte Integrationstests. Vollständiger Auftrag bleibt offen.
`;
for(const p of paths)await writeFile(p,text);
const readme=`# Bitwig API MCP

Aktueller kumulativer Release: ${release.buildId}. Extension per Zielhash installiert; eigener HTTP-MCP auf ${release.endpoint}: ${release.tools} Tools, zwei Resources. Bitwig geschlossen; DAW-Wirkung noch nicht verifiziert. Vollständiger Auftrag mit 51 Abschnitten bleibt offen.

Im Projektroot: npm.cmd run check, npm.cmd test, .\\build.ps1, .\\install.ps1 -CheckOnly, .\\test-bitwig-mcp.ps1. Der HTTP läuft bereits. .\\start-test.ps1 verweigert belegte Ports. Write-Smoke ausschließlich mit explizitem bestätigtem Testprojekt: .\\test-bitwig-mcp.ps1 -Write -Project 'EXPLIZITES_TESTPROJEKT'.

Root-Einstiege verwenden den unter [CURRENT_RELEASE.json](docs/CURRENT_RELEASE.json) gepinnten Quellstand. Root src/extension bleiben historische Quellen. Rebuild erfolgt separat und ersetzt weder gepinntes noch installiertes Archiv.

- [Aktueller Handover, Tests, bekannte Grenzen und Sicherungen](docs/CURRENT_RELEASE_HANDOVER.md)
- [Unabhängiger Installations-/Prozessreadback](docs/CURRENT_RELEASE_DEPLOYMENT_FINAL.json)
- [Echte SDK-HTTP-Sitzung](docs/CURRENT_RELEASE_REAL_HTTP_VERIFICATION.json)
- [Gesamter Auftragsabgleich](docs/FULL_GOAL_AUDIT.md)
- [${release.examples} schema-geprüfte Beispiele](${release.releaseDirectory.replaceAll('\\','/')}/docs/EXAMPLES.md)

Send-Bank-Tool liest ein beobachtetes Fenster ohne Änderung. Vollständige Routingmatrix und Send-Ziel-IDs bleiben unbekannt. Öffentliche installierte Bitwig 6.1 / API 25; SDK ${release.sdkVersion}. Keine öffentliche Freigabe und kein stdio-MCP. Technische Dokumente mit Pfad/Hash im Release-Manifest.
`;
await writeFile(join(root,'README.md'),readme);
const entrypoints=[];for(const p of ['README.md','package.json','build.ps1','install.ps1','start-test.ps1','test-bitwig-mcp.ps1'])entrypoints.push({path:p,sha256:sha(await readFile(join(root,p)))});
const report={timestamp:new Date().toISOString(),status:'CURRENT_RELEASE_HANDOVER_STAGED',buildId:release.buildId,artifacts:paths.map(path=>({path,sha256:sha(Buffer.from(text))})),rootEntrypoints:entrypoints,rootReadmeBackupHashVerified:true,vaultWritten:false,vaultPath:prep.vault.target,vaultBeforeSha256:prep.vault.sha256,logs};
await writeFile(join(root,'docs/CURRENT_RELEASE_DOCUMENTATION_VERIFICATION.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,buildId:release.buildId}));
