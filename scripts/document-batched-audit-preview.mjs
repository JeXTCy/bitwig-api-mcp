import {readFile,writeFile,copyFile,mkdir,access} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),read=p=>readFile(join(root,p),'utf8'),sha=x=>createHash('sha256').update(x).digest('hex');
const output='docs/BATCHED_AUDIT_PREVIEW_DOCUMENTATION.json';
try{await access(join(root,output));throw Error('Preserve existing documentation report');}catch(e){if(e.code!=='ENOENT')throw e;}
const m=JSON.parse(await read('docs/DEVELOPMENT_REQUIREMENTS.json')),r=JSON.parse(await read('docs/DEVELOPMENT_RELEASE.json')),p=JSON.parse(await read('docs/BATCHED_AUDIT_PREVIEW_ARCHIVE_VERIFICATION.json')),runtime=JSON.parse(await read('docs/BATCHED_AUDIT_PREVIEW_RUNTIME_READBACK.json'));
assert.equal(m.reviewedItems,726);assert.equal(m.requirements.length,729);assert.equal(p.nodeTestsPassed,555);assert.equal(p.nativeVerified,false);assert.equal(p.installedFallbackUnchanged,true);
const stamp=new Date().toISOString(),work=m.developmentDirectory,identity=items=>JSON.stringify(items.map(({id,section,sectionTitle,sourceLine,originalText})=>({id,section,sectionTitle,sourceLine,originalText}))),original=identity(m.requirements);
const protectedFiles=['docs/CURRENT_RELEASE.json','docs/FULL_GOAL_AUDIT.json'],protectedHashes=await Promise.all(protectedFiles.map(async f=>sha(await readFile(join(root,f)))));
const vault='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP - Gebuendelte Entwicklung 2026-10-10.md';
const history=join(root,'docs/current-status-document-history/batched-audit-preview-'+randomUUID());await mkdir(history,{recursive:true});
const docs=['README.md','docs/ARCHITECTURE.md','docs/MCP_TOOLS.md','docs/BITWIG_API_CAPABILITY_MATRIX.md','docs/INSTALL_WINDOWS.md','docs/TROUBLESHOOTING.md','docs/READBACK_VERIFICATION.md','docs/KNOWN_BITWIG_API_LIMITATIONS.md'];
for(const file of ['HANDOVER.md','README.md','docs/CURRENT_STATUS.md','docs/BATCHED_DEVELOPMENT_HANDOVER.md','docs/DEVELOPMENT_REQUIREMENTS.json','docs/DEVELOPMENT_RELEASE.json'])await copyFile(join(root,file),join(history,file.replaceAll('/','_')));
await copyFile(vault,join(history,'SECOND_BRAIN_HANDOVER.md'));
const sources=['src/bridge-dispatch-scope.mjs','src/server.mjs','src/error-contract-adapter.mjs','src/error-contract-errors.mjs','src/error-contract-logger.mjs','src/dry-run-preview.mjs','src/debug-state.mjs','src/transaction-journal.mjs','extension/src/main/java/de/jextcy/bitwigmcp/CommandEvidence.java','extension/src/main/java/de/jextcy/bitwigmcp/Extension.java','extension/src/main/java/de/jextcy/bitwigmcp/NativeEvents.java','extension/src/test/java/de/jextcy/bitwigmcp/CommandEvidenceTest.java','test/bridge-audit-trace.test.mjs','test/dry-run-preview.test.mjs','test/audit-preview-http.test.mjs','test/debug-state.test.mjs','test/transport-automation-http.test.mjs','test/transaction-journal.test.mjs'];
const evidence=await Promise.all(sources.map(async file=>({file,sha256:sha(await readFile(join(work,file)))})));
const updates={
 'S29-L913':'Eigener init-CursorTrack/FOLLOW_SELECTION-CursorDevice beobachtet UI-Auswahl mit expliziter Position, Owner und Root-/Observerrevision. Debug übernimmt nur begrenzte letzte Beobachtung aus gültigem Build-/Instanzscope; keine permanente Device-ID oder frisch bewiesene aktuelle Auswahl.',
 'S34-L1085':'DryRun nutzt vorhandene eindeutige Trackauflösung; einheitliche preview ergänzt den angefragten Selektor ausdrücklich als REQUEST_SELECTOR_ONLY. Native Resultate bleiben erhalten; mögliche vorbereitende Navigation wird ausgewiesen, kein behaupteter vollständig passiver Lauf.',
 'S34-L1086':'Device-/Routeauflösung mit vorhandenen Kontextguards; Vorschau ergänzt deklarierte Risiken und markiert mögliche Vorbereitung/Navigation. Kein vollständiger Klangzustand oder neuer aufgelöster Device-Identitätsbeleg aus Selektormetadata.',
 'S34-L1087':'Konkrete Parameter-ID/Name werden vom Fachhandler geprüft; einheitliche Vorschau behält dessen Resultat und Ambiguitätsfehler. Keine erste ähnliche Auswahl und keine universelle Parameterauflösung aus Preview allein.',
 'S34-L1088':'Tatsächlicher Istwert und verified bleiben im ursprünglichen Handlerresultat; Preview currentStateReadbackReported meldet nur diesen vorhandenen Beleg, targetMutationVerifiedByPreview immerfalse. Keine erfundenen alten Werte.',
 'S34-L1089':'Sollwert weiterhin durch Toolschema und vorhandene Skalen-/Displayguards geprüft. resolveNatural weist zusätzlich auf aktive Proben bei Ausführung hin; Preview selbst führt keine zusätzliche native Operation aus.',
 'S34-L1090':'Einheitliche begrenzte preview.risks für alle schema-validierten direkten oder verschachtelten dryRun-Anfragen: deklarierte Mutation, destruktive Ausführung, mögliche vorbereitende Navigation, Natural-Proben, Audition und unbestätigtes MIDI-Ziel. TOOL_DECLARATION_AND_PREPARATION_ONLY; keine vollständige klangliche/situative Risikoanalyse.',
 'S34-L1091':'Vorhandene AMBIGUOUS-Fehler bleiben unverändert und werden als REJECTED ausgewiesen; sonst NO_AMBIGUITY_REPORTED statt angeblich garantierter Eindeutigkeit. Schemafehler dispatchen nicht und erhalten keine erfundene native Vorschau.',
 'S35-L1108':'Request-private AsyncLocalStorage zählt tatsächliche Bridgeversuche, Socket-Sends, Antworten, Ausnahmen und unbekannte Ergebnisse. Gehashte begrenzte Sequenzdiagnose; bekannte executed/verified und Gateproof bleiben erhalten. Kein lückenloser nativer Gesamttrace.',
 'S35-L1109':'Native Controllerantworten ergänzen Kopie des vorhandenen CommandEvidence-Frames: available, entered/returned, höchstens16 instrumentierte Effekte und sichtbare Trunkierung. Audit hasht höchstens128 Befehle/16 Effekte/4096 Zeichen je Identifikator in bounded SHA256-Digest; raw Targets/Methoden/Payloads nicht gespeichert. apiTraceCoverage=INSTRUMENTED_PUBLIC_API_CALLS_ONLY. Fehlender Frame explizit unavailable, keine erfundenen Nullaufrufe.',
 'S36-L1137':'Extension.state emittiert bereits extensionVersion0.1.0; Debug zeigt nur gültige Version aus frischem kompatiblem State. Diese vorhandene Implementierung wurde bestätigt, kein zusätzlicher Versionsgetter erfunden. Offline bleibt Version unbekannt.',
 'S36-L1144':'selectedDevice bleibt ohne permanenten nativen ID-Beleg null. lastSelectedDeviceObservation zeigt optional letzte öffentliche FOLLOW_SELECTION-Beobachtung mit Track-ID/Position/Root-/Observerrevision, Instanz/Build/Zeit. currentStateVerified=false, stableDeviceIdKnown=false; wird bei Gap/Projekt-/Build-/Instanzwechsel, Disconnect, ungültigem Ereignis oder close gelöscht. Keine neue DAW-Abfrage.'
};
for(const [id,reason] of Object.entries(updates)){const item=m.requirements.find(x=>x.id===id);assert.ok(item,id);Object.assign(item,{assessmentReason:reason,assessmentAt:stamp,sourceEvidence:evidence,sourceEvidenceIsRuntimeVerification:false,localCheckpoint:p.buildId,nativeVerification:'NOT_PROVEN_FOR_CURRENT_DEVELOPMENT_BUILD',closed:false});}
m.timestamp=stamp;m.latestLocallyTestedBuild=p.buildId;
for(const group of m.groups)if(group.id==='foundation'){group.sources=evidence;group.next='Begrenzte Audit-/DryRun-/UI-Diagnose implementiert und lokal geprüft. Jetzt verbleibende realistisch implementierbare musikalische/API-Partial-Lücken priorisieren;3 Referenzpunkte39 weiter offen. Anschließend ein gemeinsamer finaler Release und breite echte native Abnahme.';}
assert.equal(identity(m.requirements),original);assert.equal(m.requirements.filter(x=>x.assessment==='REVIEW_REQUIRED').length,3);assert.equal(m.requirements.some(x=>x.closed),false);
r.previousCheckpoint={buildId:r.latestLocallyTestedBuild,archive:r.checkpointArchive,sha256:r.checkpointArchiveSha256};Object.assign(r,{timestamp:stamp,latestLocallyTestedBuild:p.buildId,checkpointArchive:p.immutableCheckpoint,checkpointArchiveSha256:p.archiveSha256,immutableCheckpoint:p.immutableCheckpoint,archiveSha256:p.archiveSha256,verification:'docs/BATCHED_AUDIT_PREVIEW_ARCHIVE_VERIFICATION.json',workingTreeAheadOfCheckpoint:false,candidateInstalled:false,nativeVerified:false,fullGoalComplete:false});delete r.workingTreeChanges;
const limits='Audit umfasst instrumentierte öffentliche API-Aufrufe, keine vollständige native Aufruffolge. DryRun-Risiken stammen aus Tooldeklaration/Vorbereitung; vorbereitende Cursorbewegungen bleiben möglich. SelectedDevice ist keine permanente UUID und letzte UI-Beobachtung ist kein aktueller unabhängiger Readback.';
const handover=`# Bitwig API MCP – gebündelte Entwicklung

Stand: ${stamp}. Ein verantwortlicher Schreibprozess, keine Subagenten. Gesamtziel51 Abschnitte/729 Originalanforderungen aktiv, nicht abgeschlossen. Verbindliche Entwicklungsstrategie: ${r.strategyAttachment}, SHA256${r.strategyAttachmentSha256}.

## Project / Goal

Projekt ${root}. Ausschließlich ${work} enthält den gemeinsamen aktuellen Laufzeitquellstand. Historischer Verzeichnisname; keine neuen Feature-Kandidaten oder Einzelinstallationen. Root-src/extension bleiben historische Rückfallquellen.

## Starting State / aktiver und vorbereiteter Stand

Installierter Rückfallbuild **${r.installedBuild}**, Extension-SHA256${p.installedArchiveSha256}. CURRENT_RELEASE und FULL_GOAL_AUDIT unverändert. Aktuelle reine Bestandsaufnahme ${runtime.timestamp}: ${runtime.listenerCount} Listener8875/8876, ${runtime.bitwigProcessCount} Bitwigprozesse. Keine eigenen Prozessstarts/-stopps oder DAW-Schreibaufrufe in dieser Etappe. Vor Installation erneut tatsächliche Prozesse/Ports/Projekte prüfen.

Gemeinsamer lokaler Checkpoint **${p.buildId}**, Archiv-SHA256 **${p.archiveSha256}**, ${p.archiveBytes}Byte. Unveränderliche Kopie: ${p.immutableCheckpoint}. Vollbuild555 Node/39 geforderte Java-Klassen plus8 Integrationsklassen bestanden,291 Klassen/4 Ressourcen bytegenau geprüft;152 Source-/Lockdateien unabhängig nachgehasht. Arbeitsbaum entspricht diesem Quellcheckpoint. **Nicht installiert; nicht nativ abgenommen.** Vorgänger cafedcc83f und ältere Checkpoints/Belege bleiben erhalten.

## Work Performed

- Private requestgebundene Auditdiagnose zählt Bridgeversuche/Sends/Receipts/Exceptions/Unknown; SHA256 fasst begrenzte gehashte Sequenz zusammen. Native Responsekopie liefert vorhandene CommandEvidence-Daten, explizit unavailable ohne Frame. Kein Überschreiben bekannter ausgeführter Operationen, keine Wiederholung nach unknown.
- Einheitliche DryRun-Preview nach Schemaprüfung; deklarierte Änderungs-/Destruktions-/Navigations-/Probe-/Audition-/MIDI-Risiken und Ambiguitäten. Originalreceipt unverändert, targetMutationVerifiedByPreview=false; Vorbereitung kann navigieren.
- UI-Device-Auswahlevent enthält explizite Position. Debug speichert ausschließlich begrenzte gültige letzte FOLLOW_SELECTION-Beobachtung mit Scope und löscht sie bei Invalidation/close. selectedDevice ohne permanente ID weiternull. Vorhandene native extensionVersion0.1.0 bestätigt.
- Safe-Receipt-Korrektur aus letzter Etappe jetzt vollständig integriert: bekanntes restore executed bleibt bei unklarer Verifikation erhalten, terminaler Unknown-Abbruch verhindert Folgeaufrufe.
- Vorherige gemeinsame Funktionen erhalten: strenge Getter-/Snapshot-/Scopeguards, MIDI1Input/1Output und typisierte Sendungen, Unknown-Abbruch bei Navigation/Tracks/Devices/Browser/Scenes/Launcher/Transaktionen, native Eventhüllen/Feed-Inventur, API25-Inventar,76 Tools/zwei Resources/100 illustrative schema-gültige Beispiele.

## Changed Files / Tools Used / Commands

Quellen und aktuelle SHA256-Anker: docs/BATCHED_AUDIT_PREVIEW_DOCUMENTATION.json. Hauptdateien bridge-dispatch-scope.mjs, server.mjs, error-contract-*.mjs, dry-run-preview.mjs, debug-state.mjs, transaction-journal.mjs, CommandEvidence.java, Extension.java, NativeEvents.java plus Tests. Tools: PowerShell/Node, MCP-SDK HTTP, eigene TCP-Port0-Fixtures, Java21/Bitwig-API25-JARs, Zip-/SHA256-Prüfung; keine neue Abhängigkeit.

Im gemeinsamen Verzeichnis: .\\build.ps1 oder npm.cmd test. Buildlog logs/batched-audit-preview-debug-build-final.log; scripts/verify-source.mjs unabhängig. Root scripts/verify-batched-audit-preview-archive.ps1 ist bereits verbraucht: vorhandenen unveränderlichen Bericht nicht überschreiben. Root install.ps1/start-test.ps1/test-bitwig-mcp.ps1 sind manifestgebundene Wrapper, nicht Dateien im Entwicklungsunterverzeichnis.

## Tests Performed / Verified Working

555 Node-Tests erfolgreich;39 erforderliche Java-Testklassen plus8 Integrationstestklassen. Archiv291 Klassen/4 Ressourcen gegen kompiliertes Verzeichnis byteverglichen. Zehn Java-Testklassen mit Produktionsklassen aus tatsächlichem Archiv erneut ausgeführt. Gezielte58 Audit-/Preview-/Debug-/Journalprüfungen und26 SDK-/Fehlervertragsprüfungen; eigener realer HTTP-/TCP-Transport mit Mockantworten samt tatsächlichem Audit-Dateireadback, keinerlei Bitwig-Ausführungsbehauptung aus diesen Fixtures. Quell-/Lockdigest und installierter Rückfallhash unabhängig geprüft.

## Failed Attempts

Erster Java-Ziellauf scheiterte an doppelter lokaler Testvariablen; Blockscope korrigiert. Erster Vollbuild553/555: zwei Transport-HTTP-Fixtures verglichen gesamte Antwort ohne neues Previewfeld. Alle ursprünglichen Receiptfelder weiterhin vollständig geprüft, Preview gesondert behauptungskonservativ geprüft. Abschließende Listener-Cleanup-Korrektur anschließend erneut mit vollständigem Build geprüft. Fehlerlogs bleiben erhalten, nicht rückwirkend als PASS geführt.

## Not Verified / Limitations

${limits} Kein aktueller Bitwig-/Hardware-/Audio-/Persistenz-/Belastungsnachweis. Keine permanente Device-UUID, universelle physikalische Parameterskala, komplette moderne Modulator-/Source-Target-Tiefenmatrix, Grid-Modul-/Kabel-CRUD oder frei editierbare Automationspunktinventur in geprüfter API25 belegt; Implementierungsgrenzen getrennt von API-Grenzen bewerten. MIDI-Sender-Rückkehr bestätigt keine physische Zustellung. Noten-Gain-Zwischenstufe weiter nur lokal modelliert.

726/729 Originalpunkte bewertet,3 Referenzpunkte39 **REVIEW_REQUIRED**: S39-L1223/S39-L1226/S39-L1228. Alle IDs/Texte/Zeilen/51 Abschnitte erhalten, alle closed=false. Bewertung ist kein Erledigungsnachweis. Aktuelle Fachgrenzen stehen in DEVELOPMENT_REQUIREMENTS. TinyFish CLI fehlt; geltende Nutzervorgabe verlangt TinyFish und erlaubt native Webausweichrecherche nur bei Rate-Limit. Keine vollständige Referenzprüfung vortäuschen.

## Problems / erhaltene unbekannte Operationen

Historischer Pressure-Stale-Request **08d18445-27d8-4f5a-a1c7-d7bb598dbdf5**, unknown/unresolved1: Originalsession niemals löschen oder Write wiederholen. Unbekannter historischer **New 1***-Tab: keine fremden/ungesicherten Änderungen verwerfen. Historisch gesichertes Hauptprojekt: logs/preserved-projects/snapshot-clip-content-20261009/New 1/New 1.bwproject, SHA2568dd8e65204bdcdc5273b4f5b62023e4bc63ab115fa5496e2332f1220da9bf333, Root60b8eb28-cc11-4d1a-90c1-339ada202ab6. Historische Baseline Inst1/Audio2/FX1/Master,110BPM4/4,stopped,pos0; kein heutiger Projektzustand daraus ableiten.

Keine Sicherheits-/Defender-/ACL-/Treiber-/Audioänderung, kein Codex-Memory-Schreibvorgang. Git vollständig untracked, keine Commits/Resets/Branchwechsel. Alte Dokumente vollständig gesichert: ${history}.

## Documentation / Second Brain

Diese Übergabe identisch in HANDOVER.md, docs/BATCHED_DEVELOPMENT_HANDOVER.md und ${vault}. DEVELOPMENT_RELEASE/DEVELOPMENT_REQUIREMENTS/CURRENT_STATUS/README und acht geforderte Fachdokumentköpfe aktualisiert; historische buildgebundene Inhalte bleiben klar markiert. Aktuelle Belege: BATCHED_AUDIT_PREVIEW_ARCHIVE_VERIFICATION.json, BATCHED_AUDIT_PREVIEW_RUNTIME_READBACK.json, BATCHED_AUDIT_PREVIEW_DOCUMENTATION.json.

## TODO / Recommended Next Steps

Verbleibende realistisch implementierbare musikalische/API-Partial-Lücken anhand Matrix priorisieren (Clips/Arranger/Audio/Routing/Automation/Modulation), konkrete zugängliche Lücken ergänzen oder nachvollziehbare öffentliche Grenze belegen. Referenzpunkte39 bei verfügbarer autorisierter Recherche abschließen. Danach **ein gemeinsamer finaler Release**, gesicherte Installation und breite native EQ-/Compressor-/Expressions-/Gain-/Launcher-/Persistenz-/Reconnect-/Smoke-Abnahme mit tatsächlichen Writes, unabhängigen Readbacks und Restore. Offline-Bitwig blockiert unabhängige Entwicklung nicht.
`;
await writeFile(join(root,'docs/DEVELOPMENT_RELEASE.json'),JSON.stringify(r,null,2)+'\n');await writeFile(join(root,'docs/DEVELOPMENT_REQUIREMENTS.json'),JSON.stringify(m,null,2)+'\n');
for(const path of [join(root,'HANDOVER.md'),join(root,'docs/BATCHED_DEVELOPMENT_HANDOVER.md'),vault])await writeFile(path,handover);
await writeFile(join(root,'docs/CURRENT_STATUS.md'),`# Aktueller Entwicklungsstand\n\n${stamp}: gemeinsamer lokal geprüfter Build **${p.buildId}**,555 Node/39+8 Java,291 Klassen/4 Ressourcen, Quellen/Lock und Archiv unabhängig geprüft. Nicht installiert/nativ verifiziert; Rückfall1a4d4968 unverändert. Begrenzte Audit-/DryRun-/UI-Diagnose und Safe-Receipt-Erhalt integriert.726/729 bewertet,3 Referenzpunkte39 ungeprüft, alle closed=false. Fachlücken und gemeinsame native Gesamtabnahme offen; HANDOVER.md maßgeblich.\n`);
await writeFile(join(root,'README.md'),`# Bitwig API MCP\n\nJava-Extension Bitwig6.1/API25 und Node/SDK-Streamable-HTTP-MCP. Gebündelte Entwicklung51/729 offen. Lokaler Checkpoint **${p.buildId.slice(0,12)}**:555 Node/39+8 Java bestanden, unveränderliches Archiv unabhängig geprüft. Nicht installiert/nativ abgenommen; installierter Rückfall1a4d4968 erhalten.726 Anforderungen bewertet/3 Referenzpunkte ungeprüft, alle closed=false.\n\n- [Übergabe](HANDOVER.md)\n- [Arbeitsmatrix](docs/DEVELOPMENT_REQUIREMENTS.json)\n- [Entwicklungsstand](docs/DEVELOPMENT_RELEASE.json)\n- [Installierter Release](docs/CURRENT_RELEASE.json)\n- [Originalaudit](docs/FULL_GOAL_AUDIT.json)\n\nIm developmentDirectory mit PowerShell .\\build.ps1 oder npm.cmd test arbeiten. Eine gemeinsame finale Installation erst nach gebündelter Implementierung; breite echte native Abnahme bleibt erforderlich.\n\n${limits}\n`);
const documentEvidence=[];
for(const file of docs){const path=join(work,file),old=await readFile(path,'utf8');await copyFile(path,join(history,'development_'+file.replaceAll('/','_')));const body=old.replace(/<!-- batched-current-scope:start -->[\s\S]*?<!-- batched-current-scope:end -->\s*/,'');
 const header=`<!-- batched-current-scope:start -->\n## Maßgeblicher gemeinsamer Entwicklungsstand\n\n${stamp}: Checkpoint **${p.buildId}**,555 Node/39+8 Java lokal bestanden, Archiv unabhängig geprüft. **Nicht installiert/nativ abgenommen.** Installierter Rückfall1a4d4968 unverändert, Gesamtauftrag51/729 offen.\n\n${limits}\n\nAktuelle Übergabe: ${join(root,'HANDOVER.md')}. Folgende ältere Absätze sind historische/buildgebundene Belege; „aktuell“/„installiert“ dort gelten nicht automatisch für diesen Entwicklungsstand.\n<!-- batched-current-scope:end -->\n\n`;
 const updated=header+body;await writeFile(path,updated);documentEvidence.push({file,sha256:sha(updated)});
}
assert.equal(await read('HANDOVER.md'),await readFile(vault,'utf8'));assert.equal(identity(JSON.parse(await read('docs/DEVELOPMENT_REQUIREMENTS.json')).requirements),original);
for(let i=0;i<protectedFiles.length;i++)assert.equal(protectedHashes[i],sha(await readFile(join(root,protectedFiles[i]))));
assert.equal(sha(await readFile(p.immutableCheckpoint)),p.archiveSha256);
await writeFile(join(root,output),JSON.stringify({timestamp:stamp,status:'BATCHED_AUDIT_PREVIEW_DOCUMENTED',buildId:p.buildId,archiveSha256:p.archiveSha256,history,sourceEvidence:evidence,documents:documentEvidence,updatedOriginalIds:Object.keys(updates),original729Preserved:true,reviewedItems:726,remainingReviews:3,allClosedFalse:true,workingTreeAheadOfCheckpoint:false,handoverSha256:sha(handover),runtimeReadback:'docs/BATCHED_AUDIT_PREVIEW_RUNTIME_READBACK.json',nativeVerified:false,fullGoalComplete:false},null,2)+'\n');
console.log(JSON.stringify({status:'DOCUMENTED',buildId:p.buildId,original729Preserved:true,reviewed:726,remainingReviews:3,handoverSha256:sha(handover),nativeVerified:false}));
