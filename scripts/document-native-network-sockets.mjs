import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const proof=await json(join(root,'docs/NATIVE_NETWORK_REAL_SOCKET_VERIFICATION.json')),release=await json(join(root,'docs/CURRENT_RELEASE.json')),current=await json(join(root,'docs/CURRENT_RELEASE_DOCUMENTATION_VERIFICATION.json'));
assert.equal(proof.status,'INSTALLED_NATIVE_NETWORK_REAL_SOCKET_PASS');assert.equal(proof.buildId,release.buildId);assert.equal(proof.archiveSha256,release.archiveSha256);
for(const [path,hash]of [[proof.resultPath,proof.resultSha256],[proof.logPath,proof.logSha256],[proof.testSource,proof.testSourceSha256],[proof.installedArchive,proof.archiveSha256]])assert.equal(sha(await readFile(path)),hash);
const results=await json(proof.resultPath);assert.equal(results.checks,135);assert.equal(results.cases.length,6);assert.ok(results.cases.every(c=>c.status==='PASS'));
assert.equal(proof.realSockets,true);assert.equal(proof.controllerDispatchCalls,0);assert.equal(proof.productionFilesChanged,0);
const backup=join(root,'docs/native-network-document-backups',randomUUID());await mkdir(backup,{recursive:true});
const backupEntries=[];
for(const e of current.artifacts){const b=await readFile(e.path);assert.equal(sha(b),e.sha256);const dest=join(backup,'artifact-'+backupEntries.length+'.md');await writeFile(dest,b,{flag:'wx'});assert.equal(sha(await readFile(dest)),sha(b));backupEntries.push({path:e.path,backup:dest,sha256:sha(b)});}
const currentDocPath=join(root,'docs/CURRENT_RELEASE_DOCUMENTATION_VERIFICATION.json'),oldDoc=await readFile(currentDocPath);await writeFile(join(backup,'CURRENT_RELEASE_DOCUMENTATION_VERIFICATION-before.json'),oldDoc,{flag:'wx'});
const currentVault=current.vaultPath,oldVault=await readFile(currentVault);assert.equal(sha(oldVault),current.vaultHash);const vaultBackup=join(backup,'current-release-vault-before.md');await writeFile(vaultBackup,oldVault,{flag:'wx'});assert.equal(sha(await readFile(vaultBackup)),sha(oldVault));
const nativeVault='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP Native Network.md';
await readFile(nativeVault).then(()=>{throw Error('Neue Vault-Notiz existiert bereits; kein Überschreiben');},e=>{if(e.code!=='ENOENT')throw e;});
const text=`# Project
Bitwig API MCP – reale native Socket- und Queue-Abnahme

# Date
${proof.timestamp}

# Goal
Abschnitte 40/45 und native Transportgrenzen aus 46 des vollständigen Anhangs konkret prüfen: tatsächliche installierte Network-Klasse mit realen lokalen Sockets, begrenzten Queues und Fehlerpfaden. Kein Ersatz für DAW-/Audio-Abnahme oder den vollständigen Auftrag.

# Starting State
Installierter kumulativer Release ${release.buildId}, eigener HTTP erreichbar, Bitwig geschlossen. Native Network benutzt zwei begrenzte Queues und getrennte Netzwerk-/Writerthreads. Frühere Source-/HTTP-/Mocktests belegten keinen tatsächlichen isolierten Socket-Überlauf dieser installierten Klasse.

# Work Performed
Separaten Java-Test gegen das tatsächliche installierte bwextension-Archiv kompiliert. CodeSource prüft, dass Network wirklich aus dem installierten Archiv geladen ist. Je Szenario neue Network-Instanz mit port0, tatsächlichem 127.0.0.1-Listener und echtem Socket. Framequeue selbst gelesen; kein ControllerHost erzeugt und kein Extension.execute aufgerufen. Bestehende Ports 8875/8876 nicht benutzt, keine produktive Queue verändert. Listener geschlossen und derselbe kurzlebige Port erfolgreich neu gebunden; nur eigene neu erzeugte Netzwerkthreads geprüft/joined.

# Changed Files
checks/native-network-src/de/jextcy/bitwigmcp/NativeNetworkSocketTest.java; scripts/verify-native-network-sockets.ps1; scripts/document-native-network-sockets.mjs; docs/NATIVE_NETWORK_REAL_SOCKET_VERIFICATION.json und dieser Handover. Keine produktiven Java-/Node-Quellen oder Archive verändert. Aktueller Release-Handover um den zusätzlichen begrenzten Nachweis ergänzt, alte Dokumente/Vault-Notiz vorher bytegetreu gesichert: ${backup}.

# Tools Used
PowerShell, vorhandenes Dragonwell JDK21 javac/java, Gson aus installiertem Release, installierte öffentliche Bitwig-JARs als Classpath-Abhängigkeiten, tatsächliche Java ServerSocket/Socket. Bereits angewendete Build MCP Apps und Bitwig Control Surface API Skills. Keine Service-/Socketmocks, Subagenten oder Sicherheitsänderungen.

# Commands
Im Projektroot C:\\Users\\JeXTCy-Razer\\source\\bitwig-api-mcp: .\\scripts\\verify-native-network-sockets.ps1. Erzeugt eigenes checks/native-network-sockets-GUID mit kompiliertem Test, Log und strukturiertem Ergebnis. Aktuelles Manifest und installierten Zielhash vorher/nachher prüfen. Keine Installation und kein Serverrestart. java -Xmx256m begrenzt diesen separaten Testprozess.

# Tests Performed
${proof.javaChecks} Java-Prüfungen in sechs realen Socket-Szenarien PASS: UTF-8/FIFO/Antwort-ID-Roundtrip; exakt 64 angenommene Frames plus BACKPRESSURE-Antwort für das65.; Verbindungsabbruch mit gelöschten unexecutierten Queueframes und sauberem neuen Socket; ungültiges JSON mit Disconnect; exakte native Zeichengrenze und Überschreitung vor Newline; tatsächlicher langsamer Leser mit gefüllter256-Ausgabequeue. Verschärfter letzter Test verlangt mehr als256 übernommene Ausgabeeinträge, damit Writer bereits konsumiert hat, sowie über50ms stabil volle Queue. Nichtkritische Ausgabe bleibt begrenzt, kritische Antwort bei voller Queue schließt den echten Socket. Keine garantierte Echtzeitlatenz daraus abgeleitet.

# Verified Working
Tatsächlich installierte Native-Network-Klasse, reale isolierte Loopback-Sockets, FIFO/UTF-8-Framing, Begrenzung64Commands/256Ausgaben, negative Frame-/Queuepfade, Disconnect/Reconnect und eigene Thread-/Listenerfreigabe. Installiertes Archiv vor/nachher SHA256 ${proof.archiveSha256}. Ergebnis ${proof.resultPath}, SHA256 ${proof.resultSha256}; Log ${proof.logPath}, SHA256 ${proof.logSha256}. HTTP-Build/Pending0 und getrennte DAW vor/nachher gleich.

# Not Verified
Kein geladenes Bitwig, keine Controller-Dispatch-Ausführung, keine tatsächlichen API-/Observer-/DAW-Zustandsänderungen. Keine Audioaussetzer-/Controllerlast-/Latenz-/Mehrclient-/Langzeitgarantie. Native Queue64 ist in einem isolierten JVM-Prozess geprüft, nicht unter laufender DAW-Last. Keine vollständige Abschnitt45-/46-/Goal-Abnahme.

# Problems
Bitwig geschlossen; Live-Abnahme und eindeutiges Testprojekt weiterhin erforderlich. Ungültige Frames schließen die Verbindung, ohne ein strukturiertes MCP-Ergebnis zu liefern; Fehlerverarbeitung der echten HTTP-Brücke und unbekannte bereits ausgeführte Writes sind gesonderte Pfade. Test wiederholt keine echte Mutation.

# Failed Attempts
Erste sechs Szenarien bestanden bereits. Slow-Reader-Test danach verschärft: queue256 allein könnte vor der ersten Writerentnahme kurz voll sein. Mehr als256 übernommene Einträge plus stabil volle Queue beseitigen diesen schwachen Nachweis; erneuter tatsächlicher Lauf135ChecksPASS. Erster Lauf und dessen Ergebnis bleiben im eigenen checks-Verzeichnis erhalten.

# Technical Discoveries
Native Network begrenzt1024*1024 UTF-16-Zeichen, nicht UTF-8-Bytes. Exakt diese Zeichenanzahl wird akzeptiert, auch wenn é-Payload in UTF-8 mehr als1MiB misst. Überschreitung schließt vorNewline. HTTP begrenzt dagegen1MiB tatsächliche Bytes; die Grenzen dürfen nicht gleichgesetzt werden. BACKPRESSURE bedeutet hier nachweislich:65.Frame nicht eingereiht; result.success/verified=false. Transportbeleg behauptet keine Bitwig-Ausführung. Kritische Antwortüberläufe schließen die Verbindung; nichtkritische Ausgaben können verworfen werden.

# Limitations
Klassenprovenienz-/Archivreferenz beweist identischen Produktionscode, aber die instanziierte Network läuft außerhalb des Bitwig-Hosts. Zeitmessungen betreffen nur den Testprozess. Native Framegrenze ist kein Security-Penetrationstest. Audio-/Realtime- und State-Observerabnahme bleibt offen.

# TODO
Bitwig-Native-Build/Root/Projekt readOnly prüfen; autorisierte EQ-/Compressor-/Clip-Fixture, Reads/Restore/Cleanup. Native Queue-/Thread-/Audioverhalten unter tatsächlicher DAW-Last und langer Laufzeit gesondert prüfen. Öffentliche API-Abdeckung weiter ausbauen.

# Recommended Next Steps
Reale Controller-/Audioabnahme nach verfügbarer DAW-Baseline; dieser Test kann schon jetzt reproduzierbar ohne DAW-Schreibzugriff ausgeführt werden. Gesamtziel ACTIVE, alle51Abschnitte/729Punkte erhalten.
`;
const exportDir=join(root,'docs/second-brain-export-native-network');await mkdir(exportDir,{recursive:true});
const paths=[join(root,'docs/NATIVE_NETWORK_HANDOVER.md'),join(exportDir,'Bitwig API MCP Native Network.md')];for(const p of paths)await writeFile(p,text,{flag:'wx'});
const addition=`Zusätzliche installierte Native-Socket-Abnahme ${proof.timestamp}: 135 Prüfungen in sechs realen Loopback-Szenarien für UTF-8/FIFO, Queue64/256, BACKPRESSURE, langsamen Leser, ungültige/überlange Frames, Disconnect/Reconnect sowie Thread-/Listenerfreigabe PASS. Kein Controller-Dispatch, keine DAW- oder Audioabnahme. Native Framegrenze zählt UTF-16-Zeichen; HTTP zählt UTF-8-Bytes. Details NATIVE_NETWORK_HANDOVER.md und NATIVE_NETWORK_REAL_SOCKET_VERIFICATION.json.\n\n`;
for(const e of current.artifacts){const old=await readFile(e.path,'utf8');const next=old.replace('# Tests Performed\n','# Tests Performed\n'+addition);assert.notEqual(next,old);await writeFile(e.path,next);e.sha256=sha(Buffer.from(next));}
current.timestamp=new Date().toISOString();current.status='CURRENT_RELEASE_HANDOVER_STAGED';current.vaultWritten=false;current.vaultBeforeSha256=sha(oldVault);current.vaultBackup=vaultBackup;await writeFile(currentDocPath,JSON.stringify(current,null,2)+'\n');
const report={timestamp:new Date().toISOString(),status:'NATIVE_NETWORK_DOCUMENTATION_STAGED',buildId:release.buildId,artifacts:paths.map(path=>({path,sha256:sha(Buffer.from(text))})),currentHandoverArtifacts:current.artifacts,backupDirectory:backup,backupEntries,currentVault:{target:currentVault,backup:vaultBackup,beforeSha256:sha(oldVault),wantedSha256:current.artifacts[0].sha256},newVault:{target:nativeVault,expectedAbsent:true,wantedSha256:sha(Buffer.from(text))},vaultWritten:false,fullGoalComplete:false};
await writeFile(join(root,'docs/NATIVE_NETWORK_DOCUMENTATION_VERIFICATION.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({status:report.status,buildId:release.buildId}));
