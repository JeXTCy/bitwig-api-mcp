import assert from 'node:assert/strict';import {readFile,writeFile,mkdir} from 'node:fs/promises';import {createHash,randomUUID} from 'node:crypto';import {resolve,join,basename} from 'node:path';import {execFileSync} from 'node:child_process';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse(await readFile(p,'utf8'));
const docPath=join(root,'docs/DEBUG_STATE_CANDIDATE_DOCUMENTATION.json'),docs=await json(docPath),proof=await json(join(root,'docs/DEBUG_STATE_CANDIDATE_VERIFICATION.json')),manifest=await json(docs.stagedManifestPath);assert.equal(sha(await readFile(docs.stagedManifestPath)),docs.stagedManifestSha256);
const log=await readFile(join(proof.directory,'logs/debug-state-build-first-failed.log'),'utf8');assert.match(log,/tests 367/);assert.match(log,/pass 366/);assert.match(log,/fail 1/);
const backup=join(root,'docs/debug-state-final-document-backups',randomUUID());await mkdir(backup,{recursive:true});const previous=[];
for(const [i,path]of [docPath,docs.stagedManifestPath,...docs.requiredDocuments.map(e=>e.path),...docs.artifacts.map(e=>e.path)].entries()){const bytes=await readFile(path),saved=join(backup,i+'-'+basename(path));await writeFile(saved,bytes,{flag:'wx'});assert.equal(sha(await readFile(saved)),sha(bytes));previous.push({original:path,path:saved,sha256:sha(bytes)});}
const date=new Date().toISOString(),prefix=`> Lokaler Debug-Kandidat ${proof.buildId}, ${date}: 367 Node-Tests, 27 Java-Testklassen und 108 Syntaxmodule bestanden. Alle 272 gepackten Klassen wurden mit dem frischen Kompilat verglichen. 72 MCP-Verträge und 90 Beispiele sind erhalten. Noch nicht installiert oder nativ abgenommen; aktiv bleibt Build 4a1265. Der geprüfte Kandidat 79be29 bleibt unverändert. Ältere Standangaben unten sind datierte Referenzen. Maßgeblich: docs/DEBUG_STATE_CANDIDATE_HANDOVER.md.\n\n`;
const description=`## Debug-Diagnose dieses Kandidaten\n\nGET /debug/state liest bestehende State-, Cache- und Feed-Metadaten und sendet Cache-Control: no-store. Serienwarteschlange, ausstehende Bridge-Antworten und native Controller-Warteschlange werden getrennt gemeldet. Weil sie sich überschneiden können, bleibt die Gesamtsumme unbekannt. Ereignisse enthalten ausschließlich einen erlaubten Typ, Empfangszeit und Instanzbezug. Payloads, Header, Session-IDs und freie Fehlermeldungen werden nicht ausgegeben. Ein Debug-GET löst keinen nativen Getter, Refresh oder Projektwrite aus. Disconnect und neue Extension-Instanz verwerfen vorige Ereignismetadaten.\n\nselectedDevice=null bedeutet unbekannte native UI-Auswahl. numberOfTracks bezeichnet das ALL_CHANNELS-bankItemCount und kann den Master enthalten. lastInventoryAttemptOrSuccessAt bestätigt keine erfolgreiche Inventurzeit; lastSuccessfulInventoryAt bleibt null und freshnessVerified bleibt false. Unterstützte SDK-Protokollversionen beweisen keine Aushandlung für einen Debug-GET. Die verbundenen HTTP-Tests verwenden native Fixtures; die zusätzliche echte Bridge auf Port 0 prüft den Offlinepfad. Eine native Debug-Abnahme und vollständige Projektsynchronisation bleiben offen.\n\n`;
for(const e of docs.requiredDocuments){const bytes=await readFile(e.path);assert.equal(sha(bytes),e.sha256);const old=bytes.toString('utf8'),marker='## Vorhandene Architektur und datierte Teilbelege\n\n',index=old.indexOf(marker);assert.ok(index>=0);await writeFile(e.path,prefix+description+old.slice(index));const b=await readFile(e.path);e.sha256=sha(b);e.bytes=b.length;}
const note=`# Project
Bitwig API MCP – kumulativer Debug-Kandidat f16f32.

# Date
${date}; Europe/Berlin.

# Goal
Vollständiger Neubauauftrag mit 51 Abschnitten und 729 Punkten. Debug-, Cache-, Queue- und Versionsdiagnose als reale Implementierung voranbringen. Der Gesamtabschluss bleibt unbewiesen.

# Starting State
Aktiv und installiert: 4a1265, eigener HTTP PID55220, StartUTC 2026-10-05T23:07:08.8947680Z. Native Instanz beim Readback: ${proof.activeExtensionInstanceId}. Die ausdrückliche Freigabe zum Sichern und selbst Schließen von Bitwig sowie zum Wechsel auf den geprüften 79be29-Kandidaten steht weiter aus. Sie wird nicht durch f16f32 ersetzt.

# Work Performed
Separater Kandidat ${proof.directory}, basierend auf unverändertem 79be29. Diagnosemodul, no-store-Route und Listenerabbau integriert. Die Vorschau-Sperre für echte Brücken wurde nicht in die Produktion übernommen. Der echte Server und die frisch gepackte Extension erwarten Build ${proof.buildId}. SPEC vor Umsetzung aktualisiert; historische Vorschau-SPEC mit identischem Bytehash unter docs/debug-state-preview-spec.md erhalten.

# Changed Files
Im Kandidaten nur src/server.mjs geändert; src/debug-state.mjs und zwei Debug-Testdateien ergänzt. Alle übrigen Src-, Java-, Script- und Testdateien sowie der Dependency-Lock sind gegen 79be29 unverändert. Acht Kandidatendokumente, getrennte Übergabe und Vault-Notiz aktualisiert. Vorwerte sind in ${backup} gesichert; das vorherige Dokumentationsbackup enthält zusätzlich die hashgeprüfte installierte Extension. Aktive und geprüfte 79be29-Dateien blieben unverändert.

# Tools Used
Build-MCP-Apps-Skill, Node26.7, SDK1.32, vorhandenes JDK21, installierte öffentliche Bitwig6.1/API25-Dokumentation und Interfaces, PowerShell, echtes HTTP/Streamable HTTP und SHA256. Keine neuen Abhängigkeiten oder Sicherheits-, Audio- und Treiberänderungen.

# Commands
    node scripts/check-current-release.mjs docs/DEBUG_STATE_STAGED_RELEASE.json
    Set-Location '${proof.directory}'
    .\\build.ps1
Rebuilds in einem neuen Verzeichnis ausführen: Archiv- und Erzeugungsdaten ändern sich. Gepinnte Archive und historische Belege nicht überschreiben. Root build.ps1 unterstützt separate Builds.

# Tests Performed
Vollständiger Windows-Build: 367 Node-Tests (356 bisherige und 11 neue), 27 Java-Testklassen, 108 Syntaxmodule, 122 Source-/Java-/Lockdateien. Alle 72 MCP-Verträge einschließlich Schemas, Beschreibungen und Annotations sowie 90 Beispiele exakt erhalten und validiert. Jede der 272 gepackten Klassen bytegleich zum frischen Kompilat; 39 Java-Testquelldateien gegen das Archiv kompiliert, 107 Snapshotprüfungen und sechs Dispatcher-Receipts mit öffentlichen API-Mocks bestanden. Zusätzliche echte Bridge-Port0-/HTTP-Vorschau: Version, Debug, Ressourcen, 72 Tools und Bereichsablehnung vor Dispatch; null native Aufrufe, eigene Session beendet und Port neu gebunden.

# Verified Working
Nur der lokale Code-, Build-, Archiv- und HTTP-Umfang. Archiv-SHA256 ${proof.archiveSha256}, ${proof.archiveBytes} Byte. Vorheriger installierter 4a-Stand gesichert; aktive und 79be29-Quell-/Archiv-/Dokumentprüfungen bestanden. Aktive Health-Build-/Instanz-/Projektangaben vor und nach der isolierten Vorschau identisch. Keine DAW-Mutation.

# Not Verified
f16f32 ist nicht installiert oder in Bitwig geladen. Native Debug-Abnahme, ausgewähltes Device, Cache-Aktualität, Audio sowie vollständige Projekt-, Routing- und API-Abnahme bleiben offen. Alte Musik-, Snapshot- und elfSmoke-Belege einer früheren Instanz bleiben historisch. fullGoalComplete=false.

# Problems
Der vorhandene Feed weist keine bestätigte letzte erfolgreiche Inventurzeit oder Bindung des Cache an die konkrete Extension-Instanz nach. ALL_CHANNELS kann Master enthalten; ein interner Device-Cursor bestätigt keine UI-Auswahl. Kein automatischer Neustart von PID55220.

# Failed Attempts
Erster Vollbuild: 367 Tests, 366 bestanden, ein Inventurvergleich fehlgeschlagen. Der Erzeugungszeitpunkt ändert sich beim Rebuild. Zusätzlich ist die Reihenfolge von Class.getMethods nicht garantiert. Der endgültige Vergleich entfernt ausschließlich generatedAt und sortiert ausschließlich reflectedMethods. Alle Signaturen, Policy-Felder und Duplikate bleiben erhalten; die übrigen Inhalte sind gleich. Fehllog unter logs/debug-state-build-first-failed.log bewahrt. Danach vollständiger Build mit 367 Tests bestanden.

# Technical Discoveries
Primärquelle: https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Class.html#getMethods(). Reflektierte Überladungsreihenfolge ist kein semantischer API-Unterschied. Scripts und Node-Tests gehören nicht zum Src-/Java-/Lock-Builddigest und werden zusätzlich separat hashgeprüft. Nach zwei Builds identifizieren BuildDate und BuildID gemeinsam das frische Kompilat.

# Limitations
Verbundene Debug-Tests nutzen native Fixtures; Port0 mit echter Bridge bestätigt nur Offlinepfad und Buildbindung. Getterdiagnose ersetzt keine vollständige Projektsynchronisation. Der bestehende Raw-SSE-Listener bleibt an der Test-Brücke; Debug- und Feed-Listener werden entfernt. Alte native 79be29-Verifier sind ausschließlich an diesen Build gebunden und dürfen für f16f32 nicht umgangen werden.

# TODO
Cache- und weitere API-Anforderungen fortführen. Ein späterer f16f32-Wechsel benötigt eine eigene geprüfte Promotion mit Vorwertbackup, Prozessidentität, leerer Queue, geschlossenem Bitwig und ausdrücklicher Freigabe. Danach frische IDs und native Debug-, Browser-, Snapshot- und Bereinigungsreadbacks. Die ausstehende 79be29-Freigabe ist keine f16f32-Freigabe.

# Recommended Next Steps
Aktiven 4a- und geprüften 79be29-Stand erhalten. Als unabhängigen nächsten Schritt die Cachebindung an die konkrete Extension-Instanz untersuchen; Aktualität niemals aus HTTP200 ableiten. Vor nativer Umstellung menschliche Arbeitssicherung und Freigabe beachten.
`;
for(const e of docs.artifacts){assert.equal(sha(await readFile(e.path)),e.sha256);await writeFile(e.path,note);const b=await readFile(e.path);assert.equal(b.toString('utf8'),note);e.sha256=sha(b);e.bytes=b.length;}
manifest.requiredDocuments=docs.requiredDocuments;manifest.documentMetadataUpdatedAt=date;manifest.requiredDocumentBackup=backup;await writeFile(docs.stagedManifestPath,JSON.stringify(manifest,null,2)+'\n');docs.stagedManifestSha256=sha(await readFile(docs.stagedManifestPath));docs.finalDocumentReadbackAt=date;docs.finalDocumentBackup=backup;docs.finalDocumentBackups=previous;await writeFile(docPath,JSON.stringify(docs,null,2)+'\n');
execFileSync(process.execPath,['scripts/check-current-release.mjs',docs.stagedManifestPath],{cwd:root,stdio:'pipe'});console.log(JSON.stringify({status:'DEBUG_STATE_CANDIDATE_DOCUMENT_LANGUAGE_AND_COUNTS_READBACK_PASS',documents:8,handovers:3,backups:previous.length,nativeVerified:false}));
