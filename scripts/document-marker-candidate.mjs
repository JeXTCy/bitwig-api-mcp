import {readFile,writeFile,mkdir} from 'node:fs/promises';import {createHash} from 'node:crypto';import {execFileSync} from 'node:child_process';import {join,resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const build=await json(join(root,'docs/MARKER_CANDIDATE_BUILD_VERIFICATION.json')),parity=await json(join(root,'docs/MARKER_CANDIDATE_PARITY_VERIFICATION.json')),runtime=await json(join(root,'docs/MARKER_RUNTIME_INVENTORY.json'));
if(build.buildId!==parity.buildId||build.candidateInstalled!==false||build.liveCandidateVerified!==false)throw Error('Beweisumfang stimmt nicht');
const docBase='C:/Program Files/Bitwig Studio/resources/doc/control-surface/api/com/bitwig/extension/controller/api';
const sources=[];for(const name of ['CueMarker','CueMarkerBank','Bank','Scrollable','Arranger','SettableBeatTimeValue']){const p=join(docBase,name+'.html'),b=await readFile(p);sources.push({path:p,sha256:sha(b),bytes:b.length});}
const signatures=execFileSync('C:/Users/JeXTCy-Razer/.jdks/dragonwell-ex-21.0.10/bin/javap.exe',['-classpath','C:/Program Files/Bitwig Studio/bin/bitwig.jar','com.bitwig.extension.controller.api.CueMarker','com.bitwig.extension.controller.api.CueMarkerBank','com.bitwig.extension.controller.api.SettableBeatTimeValue','com.bitwig.extension.controller.api.Bank'],{encoding:'utf8'});
await writeFile(join(root,'docs/MARKER_API_EVIDENCE.json'),JSON.stringify({timestamp:new Date().toISOString(),status:'INSTALLED_PRIMARY_API_MARKER_SIGNATURES_VERIFIED',apiVersion:25,sources,publicJarSignatures:signatures,scrollToMarkerMeaning:'Global index becomes visible; exact bank offset not guaranteed by Javadoc.',positionUnit:'BeatTimeValue beats',publicPermanentMarkerIdFound:false,colorAccessor:'getColor returns ColorValue, not SettableColorValue',launchDeleteDuplicateNotImplementedByThisTool:true,liveExecutionVerified:false},null,2)+'\n');
const text=`# Project
Bitwig API MCP — öffentlicher Cue-Marker-Ablauf, kumulativer Kandidat.

# Date
${new Date().toISOString()} (2026-10-05, Europe/Berlin).

# Goal
Vollständigen verbindlichen Anhang mit51Abschnitten/729extrahierten Punkten weiter umsetzen. Teilfortschritt für Arranger/Cue-Marker, API-Inventur, sichere Werte, MCP-Schemas und Readback. Kein Gesamtabschluss.

# Starting State
Kumulativer Transaktionskandidat ${parity.baseBuildId}; vorherige69Tools/77Beispiele bleiben erhalten. Marker-Bank bereits über lokale init-time binding-plan.json createCueMarkerBank(16) gebunden; Bankitems/Observer über Graph.register. Eigenständiger neuer Server, Original-Documents-Repository unverändert. Frische Runtime-Inventur ${runtime.timestamp}: ${runtime.status}; kein erreichbarer aktueller Projektzustand. Historische91e6-Abnahmen nicht auf diesen Kandidaten übertragen. Offene Projektwahl-Frage nicht erneut gestellt.

# Work Performed
Neues bitwig_cue_markers mit strengem diskriminiertem request-Schema: window, scroll, rename, position. window liest beobachtete Exists-/Name-/Beat-Positionen und liefert globale Indizes, Bankoffset/-kapazität/Gesamtzahl sowie vollständiges=false bei Teilfenstern. Leere/tail Fenster zeigen Exists=false, keine erfundenen Marker. Zwei Getter-Snapshots beim window-Aufruf; nicht atomar.

scroll nutzt dokumentiertes CueMarkerBank.scrollToMarker(globalIndex), prüft anschließende Sichtbarkeit des Index statt eines erfundenen exakten Offsets. Schon sichtbarer Index erzeugt keinen API-Dispatch. Kein Gesamtlistenexport mit automatischem Restore der Bank. Große Listen sind über wiederholtes scroll/window erreichbar; jeweils den neuen Kontext verwenden.

rename/position verlangen globalen im aktuellen Fenster sichtbaren Index, erwarteten Namen, exakt typisierten Vorwert, frischen Kontext und confirm. Position in Beats; keine undocumented Domainrange erfunden. DryRun führt keine Marker-Setter oder Navigation aus. Keine automatische Rollback-/Undo-Aktion. Änderung benötigt neue Value-/Scroll-Observerrevision und zwei konsistente Getterpässe auf zwei späteren Controller-Ticks; kein unmittelbarer Settererfolg. Kontext schützt beobachtete Root-ID/Revision/Exists/Projektname, Bankgeneration, andere Markerwerte/Revisionen und die Graph-Lebensdauer über einen internen Zufallsnonce. Dieser Nonce ist keine Bitwig-Marker-ID. Ein geänderter Slot/Bank/Graph verweigert oder begrenzt die Bestätigung.

Positionieren kann Marker neu sortieren. Bei veränderter Nachbarschaft nach dem Setter bleibt executed=true, verified=false/STale-Guard; dieselbe permanente Entität ist nicht bewiesen. Zwei Pässe beweisen den beobachteten gebundenen Wert, keine exklusive Urheberschaft, kontinuierliche Stabilität oder vollständige Strukturidentität. Generic API-Pfade bekommen durch dieses Tool keinen pauschalen Marker-Gesamtbeweis.

CommandEvidence erfasst Marker-Aufrufeintritt/Rückkehr und Vorwert. Exception nach Setter-/Scroll-Eintritt bleibt executed=null/EXECUTION_UNKNOWN, keine Wiederholung. Pending-Readfehler verlieren bekannten Dispatch nicht.

# Changed Files
Nur neuer Kandidat ${build.directory}. Neu CueMarkers.java, CueMarkersTest.java, src/cue-marker-schema.mjs, test/cue-marker-http.test.mjs, test/cue-marker-schema.test.mjs. Geändert Extension/Graph/CommandEvidence, src/server.mjs, build.ps1, scripts/docs.mjs und zwei alte reine Mengenassertions in Tests. ${parity.changed.length} angepasste/${parity.unchanged.length} unveränderte/${parity.added.length} neue Projektdateien im Paritätsumfang. Root-Scripts und neue docs/MARKER_* Belege. Keine neue Dependency.

# Tools Used
Bitwig Control Surface API Skill; installierte primäre API25-Javadoc und öffentliche JAR-Signaturen; JDK21 javac/javap/jar; Node26.7; SDK1.32.0 Streamable HTTP; PowerShell; öffentliche API-Proxies als Testmocks. Keine Subagenten, Mausautomation, laufende Bitwig-Aufrufe, globale Konfiguration/ACL/Defender-Änderungen.

# Commands
Im Kandidaten: .\\build.ps1; node scripts/verify-source.mjs. Im neuen Projektroot: .\\scripts\\verify-marker-candidate.ps1; node scripts/verify-marker-parity.mjs. Nach separat geklärter neuer Installation/Projektwahl: .\\test-bitwig-mcp.ps1 -Project 'EXPLIZITES_TESTPROJEKT'; Schreib-Smoke erst nach frischer Health-/Build-/Instanz-/Root-/Projekt-Abnahme mit -Write. Das vorhandene alte Vier-Dateien-Paket nicht stillschweigend ersetzen.

# Tests Performed
${build.nodeTests} Node-Tests und${build.javaTestClasses.length} Java-Testklassen PASS; ${build.newJavaChecks} neue Java-Checks der tatsächlichen CueMarkers.Operation mit öffentlichen Interface-Mocks. ${build.syntaxModules} Module syntaktisch geprüft; Sourcehash aus${build.sourceFilesPlusLock} Dateien/Lock erneut gelesen. Sieben echte aus dem Java-Mocklauf erzeugte Receipts über14tatsächliche SDK-HTTP-Roundtrips in stateless/stateful Sessions, Bridge gemockt. Zwei weitere Schema-/Handler-Tests. Das ist kein End-to-End-HTTP→TCP→Bitwig-Beweis. Dry/noop, fehlende Bestätigung/Vorwerte, globale32er Navigation, fehlende Values, Root-/Bank-/Slot-/Graphwechsel, leere/tail/inkonsistente Fenster, neue Observer, zwei spätere Ticks, unbekannter Dispatch, Mismatch und bereits erfolgte Nebenwirkung getestet.

# Verified Working
Lokaler vollständiger Build/Kompilierung/Paketierung/Testpass, ${build.tools} Tools/${build.examples} schema-gültige Beispiele. Alle69früheren Schemas/Beschreibungen und77früheren Aufrufbodies byteinhaltlich erhalten, vier neue Beispiele angehängt. ${parity.previousArchivesVerified} ältere Archive und eingefrorene Paketquellen/-ziele hashgeprüft. Archiv-Service/embedded Build und CueMarkers/Operation/Graph/Extension-Symbole unabhängig aus Classbytes nachgelesen. Build ${build.buildId}; Archiv ${build.archiveBytes} Byte/SHA256 ${build.archiveSha256}.

# Not Verified
Neuer Kandidat nicht installiert/aktiviert oder gegen Bitwig live ausgeführt. Marker-Obserververhalten/Bankklemmen/-Reordering/Launch/Delete/Duplicate im Host, echte unabhängige Marker-Rücklese-/Restore-Abnahme, EQ/Compressor/Clip-Gesamtabnahme, Audio/UI/Disk-/Langzeit-/Parallelitätslast bleiben offen. Aktueller Projektname unbekannt; kein Bitwig oder dauerhafter HTTP-Server gestartet.

# Problems
Runtime beendet, UrsacheUNKNOWN. Projekt für neue Live-Abnahme noch zu klären. Second-Brain-Schreibgrenze bleibt bestehen: aktuelle ACL für CodexSandboxUsers nur ReadAndExecute/Synchronize; frühere tatsächliche Agentenwriter gescheitert. Kein alternativer Writer oder Rechte-Bypass. Vault nicht aktualisiert; aktuelles Wissen lokal für Übergabe vorbereitet. Alter manueller Paketbericht weiterhin nicht vorhanden.

# Failed Attempts
Erster Build: neue49Java-Checks damals noch47bestanden; zwei ältere Node-Mengenassertions erwarteten69Tools/77Beispiele statt70/81. Erwartungen gezielt angepasst, erneuter vollständiger Build324/324PASS. Vorheriges Log separat aufbewahrt. Erste Paritätsprüfung: vorangestellte neue Beispiele verschoben frühere JSON-RPC-IDs; Generator auf Anhängen geändert und Beispiele neu erzeugt. Erneute ParitätsprüfungPASS, alteBodies jetzt vollständig erhalten. Keine historischen Belege überschrieben.

# Technical Discoveries
Lokale CueMarkerBank.scrollToMarker(int) dokumentiert globalen Index und Sichtbarkeit, keinen exakten neuen Bankoffset. CueMarker.name() SettableStringValue, position() SettableBeatTimeValue, getColor() ColorValue (lesbar), launch(boolean), Deleteable-/DuplicableObject. Ein permanentes Marker-ID-Mitglied wurde in diesem Interface nicht gefunden; daraus kein globales API-Verbot anderer Markerwege ableiten. position nutzt öffentliche BeatTime-/DoubleValue-Skala, keine0..1-Normalisierung. Init-Bank existiert schon, keine Netzwerk-Factory benötigt.

# Limitations
Spezialisiertes Tool liefert beobachtetes Fenster, keine permanente Marker-ID/atomare Aufnahme oder gesamte Projektstruktur. Farbe weiter generisch lesbar, in diesem Tool kein erfundener Setter. Launch/Delete/Duplicate nicht durch dieses neue Tool umgesetzt; andere API-Inventurwerte sind kein Ausführungsnachweis. Transaktionsjournal dieses Kandidaten bleibt für dessen geprüfte Value-/Parameter-/Increment-Changes; dieser Marker-Workflow ist nicht automatisch journalisiert. Keine vollständige Arranger-, Routing-, Hardware-/MIDI-, Plugin- oder öffentliche API-Abdeckung bestätigt.

# TODO
Neue konkrete Installation/Runtime/Projektwahl klären, Root und Baseline frisch lesen. Eigene kontrollierte Markerfixture im expliziten Testprojekt nur nach geklärtem Scope anlegen, window/scroll/name/position im Host testen und unabhängig zurücklesen; Originalwerte und Bankfenster gezielt restaurieren und nachlesen. Übrige 51Abschnitte weiter umsetzen; keine pauschalen Success-/Completion-Claims.

# Recommended Next Steps
Weitere lokal bearbeitbare Funktionslücken mit installierter API abgleichen; bei erreichbarer autorisierter Runtime gemeinsame neueste Kandidateninstallation konkret vorbereiten und bestehendes altes Paket berücksichtigen. Erst Build-/Instanz-/Projekt-Rücklese, dann echte kontrollierte Abnahme. Erwarteter MCP-Endpoint http://127.0.0.1:8875/mcp aktuell nicht erreichbar. Fertiges lokales Archiv: ${build.archive}.
`;
const paths=[join(root,'docs/MARKER_CANDIDATE_HANDOVER.md'),join(build.directory,'docs/MARKER_CANDIDATE_HANDOVER.md')];await mkdir(join(root,'docs/second-brain-export-markers'),{recursive:true});paths.push(join(root,'docs/second-brain-export-markers/Bitwig API MCP Cue Markers.md'));
for(const p of paths)await writeFile(p,text);
const prefix=`Aktueller kumulativer Cue-Marker-Kandidat ${build.buildId}:324Node/24Java/49neue Mockchecks;70Tools/81Beispiele. Nicht installiert/live verifiziert. Aktueller Stand: [Marker-Handover](MARKER_CANDIDATE_HANDOVER.md). Nachfolgende frühere Kandidatenangaben sind historisch.\n\n`;
for(const n of ['ARCHITECTURE','TROUBLESHOOTING','READBACK_VERIFICATION','KNOWN_BITWIG_API_LIMITATIONS']){const p=join(build.directory,'docs/'+n+'.md');await writeFile(p,prefix+await readFile(p,'utf8'));}
const readme=join(build.directory,'README.md');await writeFile(readme,`Aktueller Kandidat ${build.buildId}; Details [Cue-Marker-Handover](docs/MARKER_CANDIDATE_HANDOVER.md). Nicht installiert/live geprüft.\n\n`+await readFile(readme,'utf8'));
const prep=await json(join(root,'docs/MARKER_CANDIDATE_PREPARATION.json'));
const install=join(build.directory,'docs/INSTALL_WINDOWS.md');let installText=await readFile(install,'utf8');installText=installText.replaceAll(parity.baseBuildId,build.buildId).replaceAll(prep.baseArchiveSha256,build.archiveSha256).replaceAll(prep.baseDirectory,build.directory);await writeFile(install,prefix+installText);
await writeFile(join(root,'docs/MARKER_DOCUMENTATION_VERIFICATION.json'),JSON.stringify({timestamp:new Date().toISOString(),status:'MARKER_HANDOVER_STAGED_NOT_APPLIED',buildId:build.buildId,artifacts:await Promise.all(paths.map(async p=>({path:p,sha256:sha(await readFile(p))}))),vaultWritten:false,currentRuntimeInventory:runtime,frozenPackageUnchanged:true},null,2)+'\n');console.log('MARKER_DOCUMENTATION_STAGED');
