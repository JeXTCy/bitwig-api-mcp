import assert from 'node:assert/strict';
import {requireNativeCandidate,requireBrowserAcceptance,requireProtocolAuditRow} from './browser-budget-verification-core.mjs';

export function requireLiveDocumentationInputs({release,candidate,health,snapshot,protocol,browser,deployment,http,security,listener}){
 const identity=requireNativeCandidate(release,candidate,health);
 assert.equal(candidate.nodeTests,356);assert.equal(candidate.javaTestClasses.length,27);
 for(const proof of [snapshot,protocol,browser,deployment,http,security,listener])assert.equal(proof.buildId,identity.buildId,'Dokumentationsbeleg gehört zu anderem Release');
 for(const proof of [snapshot,protocol,browser])assert.equal(proof.extensionInstanceId,identity.extensionInstanceId,'Native Belege gehören zu anderer Instanz');
 assert.equal(snapshot.status,'BROWSER_BUDGET_SNAPSHOT_CURRENT_NATIVE_READONLY_SCOPE_PASS');assert.equal(snapshot.dawMutations,0);assert.equal(snapshot.sessionLifecycle.ownSessionTerminated,true);assert.equal(snapshot.sessionLifecycle.unresolvedRequests,0);assert.ok(snapshot.transportPages>1);assert.equal(snapshot.projectIdentity.project,'New 1');assert.equal(snapshot.projectIdentity.projectRootId,browser.projectRootId);
 const coverage=requireBrowserAcceptance(browser,identity.buildId,identity.extensionInstanceId);
 assert.equal(browser.phase,'COMPLETE');assert.ok(browser.sessions.length>0);assert.ok(browser.sessions.every(s=>s.ownSessionTerminated===true&&s.unresolvedRequests===0));assert.equal(browser.baselineTransport.playing,false);assert.ok(Number.isFinite(browser.baselineTransport.position));assert.equal(browser.fullGoalComplete,false);
 assert.equal(protocol.status,'BROWSER_BUDGET_CURRENT_NATIVE_PROTOCOL_FILE_AUDIT_SCOPE_PASS');assert.equal(protocol.actualProtocolHttpChecks,2);assert.equal(protocol.dawCommands,0);assert.equal(protocol.checks.length,2);assert.deepEqual(protocol.checks.map(c=>c.code),['INVALID_JSON','MCP_SESSION_REQUIRED']);assert.equal(new Set(protocol.checks.map(c=>c.requestId)).size,2);
 for(const c of protocol.checks)requireProtocolAuditRow(c.audit,c.requestId,c.code);
 assert.equal(deployment.status,'CURRENT_RELEASE_INSTALLED_AND_HTTP_INDEPENDENTLY_VERIFIED');for(const key of ['installedHashVerified','backupHashVerified','processIdentityVerified','loadedCandidateVerified'])assert.equal(deployment[key],true);
 assert.equal(http.status,'CURRENT_RELEASE_REAL_HTTP_MCP_VERIFIED');assert.equal(http.toolCount,72);assert.equal(http.resourceCount,2);assert.equal(http.statusResourceRead,true);
 assert.equal(security.status,'CURRENT_RELEASE_HTTP_SECURITY_SCOPE_VERIFIED');assert.equal(security.actualHttpChecks,14);assert.equal(security.optionalAuthFixtureChecks,6);assert.equal(listener.listenerAddress,'127.0.0.1');assert.equal(listener.processIdentityVerified,true);
 return {...identity,coverage,pid:deployment.pid,projectRootId:browser.projectRootId};
}

export function renderLiveDocumentation({identity,timestamp,baselineTransport}){
 return `# Project
Bitwig API MCP – aktueller Browser-/Audit-Release.

# Date
${timestamp}; Europe/Berlin.

# Goal
Vollständiger angenommener Neubauauftrag mit 51 Abschnitten und 729 erfassten Punkten. Der Gesamtabschluss bleibt unbewiesen.

# Starting State
Der vorherige Snapshot-Release 4a1265 bleibt mit seinen datierten EQ-/Compressor-/Clip- und elf Smoke-Belegen als historische Referenz erhalten. Diese Belege werden nicht dem neuen Build zugerechnet.

# Work Performed
Aktuell ausgewählter, installierter und geladen bestätigter Build ${identity.buildId}, native Instanz ${identity.extensionInstanceId}, Projekt New 1, Root ${identity.projectRootId}, eigener HTTP-Prozess PID ${identity.pid}. Die getrennten nativen Belege bestätigen begrenzte Snapshot-Seiten, zwei abgewiesene Protokollanfragen samt sicheren Dateiaudits und fortgesetzte Browser-Suche. Tatsächlich gelesen: ${identity.coverage.scannedEntries} von ${identity.coverage.totalEntries} gemeldeten Einträgen; ${identity.coverage.nativeBudgetExhaustions} gemessene Unterbrechungen am weichen Zeitbudget. Zwei verschiedene Ergebnisnamen separat rückgelesen. Eigener temporärer Track entfernt, eigener Browser geschlossen und ursprüngliche Mixer-/Arm-/Master-/Editor-/Mixer-Auswahl sowie Transportbaseline unabhängig geprüft. Bestätigte eigene SDK-Sitzungen ausdrücklich beendet; unbekannte Ausführung nicht automatisch wiederholt.

# Changed Files
Aktuelle Root-Übergabe, zusätzliche native Browser-Übergabe, aktuelle und zusätzliche Obsidian-Notiz sowie Dokumentationsauswahl und Hashbeleg aktualisiert. Vorwerte vorher vollständig gesichert. Die acht geprüften Kandidaten-Dokumente, das Archiv, Quellcode, Dependency-Lock und CURRENT_RELEASE.json bleiben hashidentisch.

# Tools Used
PowerShell, Node, offizielles MCP SDK 1.32, tatsächlicher lokaler HTTP-MCP-Server und passende native Bitwig-Java-Extension. Keine neuen System-/Sicherheitsänderungen durch diesen Dokumentationsabschluss.

# Commands
    node scripts/check-current-release.mjs
    node scripts/verify-current-release-final.mjs

Die einmaligen Native-Proben und das abgeschlossene Browserjournal nicht erneut starten oder mit alten Track-IDs verwenden. Historische Smoke-Kommandos enthalten bereits gelöschte Testtrack-IDs.

# Tests Performed
Kandidat: 356 Node-Tests, 27 Java-Testklassen, 272 byteverglichene Archivklassen und 107 Snapshot-Java-Prüfungen. Separate native Belege: fortgesetzte Browser-Budget-Suche mit unabhängigen Namen und Bereinigung; zwei echte Protokoll-HTTP-Ablehnungen samt Dateiaudit; begrenzte Snapshot-Seiten und unabhängige Getter. Aktuelle HTTP-/Sicherheitsbelege: 72 Tools, zwei Resources, 14 HTTP-Prüfungen und sechs optionale Auth-Fixtureprüfungen. Auth-Fixtures bleiben als lokale Fixtures gekennzeichnet.

# Verified Working
Passender Build und native Instanz durch Health und getrennte Belege bestätigt. Dokumentationsinputs und zugehörige Quelldateien/Journale per Hash geprüft. Übergaben und gesicherte Vorwerte separat rückgelesen. Browserprüfung deckt ${identity.coverage.scannedEntries} Einträge ab; vollständiger gemeldeter Katalog erfasst: ${identity.coverage.completeGlobalCatalog ? 'ja, innerhalb dieses zeitlich gelesenen Umfangs' : 'nein'}. Transportbaseline im nativen Bereinigungsbeleg: playing=${baselineTransport.playing}, Position=${baselineTransport.position}. Die unabhängige abschließende Native-Prüfung erfolgt anschließend über verify-current-release-final; diese Übergabe allein ersetzt sie nicht.

# Not Verified
Kein vollständiger API-, Audio-, Performance-, Routing-, Hardware- oder Projekt-Diskpersistenznachweis. Keine neue native EQ-/Clip-/elf-Smoke-Abnahme dieses Builds. Keine globale Browser-Katalogidentität, Cross-Page-Atomizität oder vollständige Projektserialisierung. Absolute Notenzeiten, Rasteroffset und tatsächlicher StepSize-Getter sowie die ältere Launcher-Positionsrückstellung bleiben unbewiesen.

# Problems
Das weiche 15-Sekunden-Browserbudget kann durch laufende RPCs und abschließende Prüfungen überschritten werden; keine harte Deadline oder Echtzeitgarantie. Bei unbekannter Ausführung bleiben weitere Schreiboperationen gesperrt. Zeitliche Editor-/Mixer-Auswahlbeobachtung schließt parallele manuelle Änderungen nicht atomar aus.

# Failed Attempts
Historische 4a-Abnahme: breite Browser-Suche überschritt den SDK-Timeout; spätere serverseitige Completion getrennt festgestellt. Sitzungsgrenze nach nicht ausdrücklich beendeten Clients erreicht. Neue Budget-/Sitzungslogik wurde separat geprüft; frühere Hinweise auf AUDIT_WRITE_FAILED sind damit nicht automatisch vollständig erklärt.

# Technical Discoveries
StreamableHTTPClientTransport.terminateSession beendet ausdrücklich die eigene HTTP-MCP-Sitzung. client.close allein ist kein serverseitiger Session-DELETE-Nachweis. COMMAND_EXECUTED/verified=false wird bei generischen Methoden erst durch unabhängigen Zielreadback ergänzt. Browser-nextOffset beruht auf tatsächlich gelesenen Indizes; Suchresultate bleiben nicht atomar. Protokoll-Dateiaudit verwendet erlaubte skalare Felder und UUID-Korrelation ohne Credentials oder Sitzungs-IDs.

# Limitations
Abnahmefahrer prüft höchstens 1024 Browsereinträge. Seine sichere Trackbereinigung verlangt höchstens 16 Launcher-Slots wegen der 32 nativen Invoke-Vorbedingungen; das begrenzt den Fahrer, nicht die Serverinventur. Arrangerinhalt kann nicht vollständig inventarisiert werden. Der selbst erstellte Testtrack erhielt keine Arrangermutationen. Historische Musikbelege bleiben unter ihrem ursprünglichen Build gespeichert.

# TODO
Aktuellen Vollauftrag-Audit und unabhängigen Release-Schlussreadback ausführen. Verbleibende öffentliche API-Funktionen und tatsächliche API-Grenzen anhand der 51 Abschnitte weiter prüfen und implementieren. Vor jedem neuen DAW-Test frische Instanz, Root, Projekt und Ziel-IDs lesen; Nutzerarbeit erhalten.

# Recommended Next Steps
Aktuellen Schlussreadback nach diesem Dokumentationsabschluss durchführen; dann verbleibende Anforderungen nach fehlender Implementierung, tatsächlicher API-Grenze und fehlender nativer Abnahme priorisieren. Gesamtziel bleibt ACTIVE und fullGoalComplete=false.
`;
}

// Reversible document writes still preserve all old bytes first. Selection is
// committed by the caller only after target readback. No DAW calls occur here.
export async function writeBackedDocumentation({targets,backupDirectory,io}){
 const originals=[],backups=[],artifacts=[];
 for(let i=0;i<targets.length;i++){
  const target=targets[i],old=await io.read(target.path);assert.ok(old===null||Buffer.isBuffer(old));originals.push(old);
  if(old!==null){const backup=backupDirectory+'/'+i+'.bak';await io.writeExclusive(backup,old);assert.deepEqual(await io.read(backup),old);backups.push({path:target.path,backup,sha256:io.sha(old)});}
 }
 // A user edit during backup must abort before the first overwrite.
 for(let i=0;i<targets.length;i++)assert.deepEqual(await io.read(targets[i].path),originals[i],'Dokument während Sicherung geändert');
 for(let i=0;i<targets.length;i++){
  const {path,bytes}=targets[i];assert.deepEqual(await io.read(path),originals[i],'Dokument inzwischen geändert');
  if(originals[i]===null)await io.writeExclusive(path,bytes);else await io.replace(path,bytes);
  assert.deepEqual(await io.read(path),bytes,'Dokumentrücklesung falsch');artifacts.push({path,sha256:io.sha(bytes)});
 }
 return{backups,artifacts};
}
