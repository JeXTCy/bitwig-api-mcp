import{readFile,writeFile,copyFile}from'node:fs/promises';
const json=async name=>JSON.parse((await readFile('docs/'+name+'.json','utf8')).replace(/^\uFEFF/,'')),put=(p,t)=>writeFile(p,t.trim()+'\n');
const [r,b,source,smoke,audit,discovery,metadata,desktop,baseline]=await Promise.all(['RUNTIME_SCENE_STRUCTURE','BUILD_VERIFICATION','SOURCE_VERIFICATION','LIVE_SMOKE','RUNTIME_READ_AUDIT','RUNTIME_DISCOVERY','RUNTIME_METHOD_EVIDENCE','CODEX_DESKTOP_SCENE_APPEND_READBACK','FINAL_SCENE_APPEND_BASELINE'].map(json));
if(r.status!=='LIVE_SCENE_STRUCTURE_SCOPED_PASS'||r.testedBuildId!==b.buildId||!b.installedArchiveMatches||!b.bitwigConnected||!b.buildMatches||source.status!=='SOURCE_HASH_PASS'||source.sourceHash!==b.buildId||[smoke,audit,discovery,metadata,baseline].some(x=>x.currentBuildId!==b.buildId)||smoke.status!=='LIVE_WRITE_READBACK_RESTORE_PASS'||audit.status!=='LIVE_READ_AUDIT_PASS'||!discovery.sceneStructureSchemasAvailable||metadata.status!=='SCOPED_CAPABILITY_RESOURCE_PASS'||desktop.testedBuildId!==b.buildId||desktop.status!=='CODEX_DESKTOP_READER_VERIFIED'||baseline.status!=='FINAL_BASELINE_PASS')throw Error('Aktuelle unabhängige Nachweise fehlen.');
const log=await readFile('logs/build-scene-append.log','utf8');if(!log.includes('SceneStructureScopesTest PASS')||!log.includes('tests 100')||!log.includes('fail 0'))throw Error('Build-/Testnachweis fehlt.');
for(const [from,to]of[['docs/CURRENT_STATUS.md','docs/HISTORICAL_STATUS_SCENE_CRUD_1e6a.md'],['HANDOVER.md','docs/HISTORICAL_HANDOVER_SCENE_CRUD_1e6a.md']])if(!await readFile(to,'utf8').catch(()=>null))await copyFile(from,to);
const intro=`Stand 2026-10-04: ${discovery.toolsDiscovered} HTTP-MCP-Tools, 100 bestandene Node-Tests und Java-Prüfungen einschließlich SceneStructureScopesTest. Installierter Build ${b.buildId.slice(0,12)} mit Source/Archiv/Installation/HTTP/Bitwig abgeglichen. Scene-Duplizieren und Verschieben ans Projektende mit vollständigem Metadaten-Abgleich und separaten Viernoten-/Loop-Reads live bestätigt. Eigene Testdaten entfernt, Originalbaseline erneut bestätigt. Vollständiger Auftrag mit 51 Abschnitten bleibt offen.`;
const detail=`## Scene-Workflows am Projektende

Bericht ${r.timestamp}, Testbuild ${r.testedBuildId}. ${r.scope}

bitwig_duplicate_scene hängt über Project.createScene ausdrücklich eine neue leere Scene an. Danach binden zwei unabhängige init-Scene-Banks Quelle und diesen leeren Zielindex. Der Controller prüft Projekt, Scene-Anzahl, globale Indizes, Existenz, Namen, Farben, clipCount, gestoppten Transport, verschiedene Ziele und clipCount=0 am Ziel. target.replaceInsertionPoint().copySlotsOrScenes(source) wird einmal aufgerufen; Zielname und beobachtetes öffentliches Color-Objekt werden übernommen. Der komplette spätere Scene-/Launcher-Metadatenvergleich verlangt genau eine zusätzliche letzte Spalte und Erhalt sämtlicher bisherigen Spalten.

bitwig_move_scene_to_end nutzt ebenfalls eine explizit angehängte leere Scene und genau einen moveSlotsOrScenes-Aufruf. Der komplette unabhängige Zwischenabgleich muss die Inhalte am Ende, leere Quellslots und erhaltene andere Spalten bestätigen. Erst dann wird die bisherige Quell-Scene mit clipCount=0 gelöscht. Ein weiterer vollständiger Abgleich verlangt die exakte endgültige Reihenfolge. Quelle bereits am Ende wird abgewiesen. Name/Farbe sind Metadaten; contentVerified=false für pauschale Audio-/Noten-/Automation-Inhalte.

Die Launcher-Matrix verwendet direkt die bestehenden Slotbanken der expliziten Track-Bankelemente. Jede native Seite prüft Channel-ID und globale Scene-Indizes; kein gemeinsamer Track-/Notencursor für diese Inventur. Vollständige interne Inventuren verwenden die tatsächliche Scene-Anzahl, ohne die frühere 4096-Grenze. Öffentliche list_scenes/list_clips begrenzen nur eine einzelne Abfrage; vollständige interne Launcher-Inventuren kombinieren Seiten.

Die Abläufe bestehen aus mehreren verifizierten Teilphasen und sind nicht atomar. effects und createdScene dokumentieren bekannte Teilwirkungen; executionUnknown bleibt bei unsicherer Teilphase erhalten. Fehlgeschlagene Übertragung löscht keine Quell-Scene. Kein automatischer Retry, kein allgemeiner Rollback und kein globales Undo. Dry Run prüft die existierende Quelle unmittelbar im Controller und erzeugt keine Scene. Strukturtransfer invalidiert den alten Track-Notencursor; selection-Reads/Writes besitzen ihren eigenen Kontext.

Live: Quelle bei Index 17 außerhalb des ersten Fensters, vier MIDI-Noten auf Kanälen 0/1/15 und 16-Beat-Loop. Duplicate 19→20 Scenes, Ziel 19; Source erhalten. Move über neue leere Scene 20 und Entfernung leerer Quelle 17, final 20 Scenes und Ziel 19. Jeweils alle 16 MIDI-Kanäle separat gelesen, vier Noten/Loop bestätigt und alter Track-Cursor mit STALE_TARGET abgewiesen. Dry Runs ohne Änderung. Danach eigener Kick-Track und sämtliche eigenen Scenes entfernt; Originaltracks/Master/Mixer/Arm, acht leere Scenes/Slots, Audio-2-Auswahl, Root, ARRANGE, Position 0, Metronom aus und stopped unabhängig bestätigt.

Nachweise [RUNTIME_SCENE_STRUCTURE.json](RUNTIME_SCENE_STRUCTURE.json), [FINAL_SCENE_APPEND_BASELINE.json](FINAL_SCENE_APPEND_BASELINE.json). Privates abgeschlossenes Journal logs/scene-structure-journal.json niemals neu abspielen. Scene-CRUD zuvor auf Build 1e6a2beb8f1e, Auswahl-Noten/Clip-Move auf 4e8561 und Abschnitt 48 auf c9ad4afe separat datiert; historische Ergebnisse nicht pauschal auf aktuellen Build übertragen.

Fehlversuche bleiben erhalten: Blau [0,0,1,1] ergab [0,0,0.99607849,1] und korrekt READBACK_MISMATCH. Der erste gemeinsame-Cursor-Dry-Run wurde vor Mutation abgewiesen. Die erste Annahme nextSceneInsertionPoint erzeuge eine neue Scene war falsch: Inhalte wurden in die eigene vorhandene leere Scene 18 kopiert, Anzahl blieb 19. Inventur verweigerte Erfolg, keine Wiederholung. Javadoc sagt Inhalt in nächster Scene; daraus keinen Scene-Struktur-Insert ableiten. Der korrigierte Ablauf erstellt die neue Scene ausdrücklich. Arbiträre Farben, volle Audio-/Automation-Daten und beliebige Scene-Einfügepositionen bleiben offen.
`;
const remaining='Scene-Launch/Stop/Selection als eigene geschützte Flows und zusätzlicher Root-/Master-ID-Projektguard für gleichnamige Projekte; beliebige Scene-Einfügepositionen; Multitrack-/Audio-/Automation-Inhalte und Concurrent-Tests; Track-Cursor nach Move und verzögerte Auswahl-Rückbindung; beliebige Farbquantisierung; lange Notenfenster; kombinierte Expressions/Gain/Pressure-Persistenz; Group-Create; Routing/MIDI/Hardware/Modulatoren; VST2/VST3/CLAP-Matrix; Recording sowie Parallelitäts-/Audio-/Langzeit-Abnahme.';
const brief=`## Scene-Workflows am Projektende\n\nbitwig_duplicate_scene und bitwig_move_scene_to_end nutzen ausdrücklich eine neue leere Scene am Ende, getrennte Scene-Banks und vollständige unabhängige Metadaten-/Slot-Matrix-Abgleiche. Move entfernt die Quelle erst nach bestätigter Leerung. Mehrere Teilphasen sind nicht atomar; effects/createdScene bei Fehler lesen, kein automatischer Retry. Live Index 17, vier MIDI-Noten/16 Beats am neuen Ziel und Source-Erhalt nach Copy bestätigt. Sämtliche eigenen Testdaten entfernt und ursprüngliche Baseline wieder gelesen.\n\nDetaillierter Vertrag und erhaltene Fehlversuche: [SCENE_STRUCTURE.md](SCENE_STRUCTURE.md); Nachweise [RUNTIME_SCENE_STRUCTURE.json](RUNTIME_SCENE_STRUCTURE.json) und [FINAL_SCENE_APPEND_BASELINE.json](FINAL_SCENE_APPEND_BASELINE.json). Beliebige Einfügepositionen, Audio-/Automation-/Multitrack-Inhalte, Quantisierung und allgemeine Undo-Garantie bleiben offen.\n`;
const current=`# Aktueller Prüfstand

${intro}

- Projekt C:/Users/JeXTCy-Razer/source/bitwig-api-mcp
- HTTP-MCP http://127.0.0.1:8875/mcp; Java-Brücke 127.0.0.1:8876
- Bitwig 6.1.0 / API 25 / JDK 21
- Build-ID ${b.buildId}
- Archiv-/Installations-SHA256 ${b.sha256}
- Eigener HTTP-PID ${b.serverPid}; zeitabhängig
- Runtime-Handles ${audit.runtime.data.handleCount}; warnings=[]

${brief}

## Weitere Nachweise und Grenzen

${metadata.scopedMethodCount} öffentliche Signaturzeilen besitzen datierte begrenzte Runtime-Nachweise; ${r.verifiedMethods.length} davon im aktuellen Scene-Workflow. Überladene Farbsetter behalten ihren getrennten Scope: float RGBA historisch, set(Color) aktueller roter Scene-Fall. Die statische Inventur aller 1.583 Signaturen bleibt verified=false. Der echte HTTP-Capability-Resource-Read bestätigt datierte Berichte und ihre Builds. Frischer SDK-Client entdeckt ${discovery.toolsDiscovered} Tools einschließlich der beiden Scene-Flows; ${desktop.registeredToolCountObserved} bereits geladene Desktop-Reader bestätigen aktuelle Werte. Neue Desktop-Schemas bleiben unbestätigt.

Historische [Scene-CRUD-Abnahme](RUNTIME_SCENE_CRUD.json), [Auswahl-Noten-Abnahme](RUNTIME_SELECTION_NOTES.json) und [Abschnitt-48-Abnahme](ACCEPTANCE_RESULTS.json) bleiben erhalten. Aktueller Read-Audit und Metronom-Write/Read/Restore bestanden; keine neue EQ-/Compressor-/Plugin-/Audio-Abnahme daraus ableiten.

## Offen

${remaining} Keine vollständige API- oder Anhang-Abnahme. Fehlende Serverfunktionen nicht als unsupported_by_bitwig_api umetikettieren. Gesamtgoal bleibt ACTIVE.

Nächste Arbeit: öffentliche Scene-Auswahl-/Launch-/Stop-Bindungen und lange Notenfenster. Vor neuen Fixtures Originalbaseline und New 1 prüfen; vorhandene Journale nicht überschreiben und unsichere Mutationen nicht wiederholen. Vault-Schreiben und Readback in SECOND_BRAIN_EXPORT.json und SECOND_BRAIN_READBACK.json.
`;
await put('docs/CURRENT_STATUS.md',current);await put('docs/SCENE_STRUCTURE.md','# Scene-Duplizieren und Verschieben ans Ende\n\n'+detail);
for(const p of ['README.md','docs/TEST_RESULTS.md']){let t=await readFile(p,'utf8');t=t.replace(/Stand 2026-10-04:[^\n]+/,intro).split('\n\n## Scene-Verwaltung')[0].split('\n\n## Scene-Workflows am Projektende')[0];await put(p,t+'\n\n'+(p.startsWith('docs/')?brief:brief.replaceAll('](SCENE_','](docs/SCENE_').replaceAll('](RUNTIME_','](docs/RUNTIME_').replaceAll('](FINAL_','](docs/FINAL_')));}
for(const [p,note]of [['docs/ARCHITECTURE.md','Zwei init-Scene-Banks halten Quelle und Ziel unabhängig. Launcher-Inventur benutzt direkte Track-Slotbanken mit Channel-ID-/Scene-Index-Guards statt gemeinsamem Notencursor. Neue Scene am Ende ausdrücklich erstellen, Inhalte/Metadaten übertragen und vollständige Matrix lesen; bei Move erst verifizierte leere Quell-Scene löschen. Kein atomarer Workflow.'],['docs/READBACK_VERIFICATION.md','Create, Transfer und optionaler Source-Delete besitzen getrennte Nachweise. effects/createdScene bewahren Teilzustände, executionUnknown bewahrt unsichere Teilphase. Fehlende vollständige Zwischenmatrix verhindert Source-Delete. Erfolg auf Scene-/Launcher-Metadaten begrenzt; vier MIDI-Noten/Loop sind separater Scope. Vollständige Originalbaseline erneut geprüft.'],['docs/KNOWN_BITWIG_API_LIMITATIONS.md','nextSceneInsertionPoint adressiert Inhalte der nächsten vorhandenen Scene, keinen garantierten Struktur-Insert. Der fehlgeschlagene Live-Versuch bleibt erhalten; neue leere Scene muss ausdrücklich erstellt werden. Beliebige Einfügeposition ist hier noch nicht implementiert, nicht pauschal als öffentliche API-Unmöglichkeit belegt. Float-Blau quantisiert; set(Color) nur für aktuellen roten Scene-Fall bestätigt.']])await put(p,(await readFile(p,'utf8')).split('\n\n## Scene-Verwaltung')[0].split('\n\n## Scene-Workflows am Projektende')[0]+'\n\n## Scene-Workflows am Projektende\n\n'+note+'\n\nDetails [SCENE_STRUCTURE.md](SCENE_STRUCTURE.md), datierter Nachweis [RUNTIME_SCENE_STRUCTURE.json](RUNTIME_SCENE_STRUCTURE.json).');
let spec=(await readFile('SPEC.md','utf8')).split('\n\n## Scene-Duplizieren und Verschieben')[0];spec=spec.replace('Copy/Move/Launch, nichtleere und paginierte Runtime-Abnahmen offen.','Historische Scene-CRUD-Abnahme; heutige Duplizier-/Move-to-end-Flows siehe unten. Launch, Multitrack-/Audio-/Automation-Inhalte und allgemeine Einfügepositionen offen.');await put('SPEC.md',spec+'\n\n## Scene-Duplizieren und Verschieben\n\nExplizite Quelle/globaler Index/frischer Name/Scene-Anzahl; stopped und vollständig inaktive Slot-Matrix. Neue leere Scene am Ende ausdrücklich über Project.createScene erzeugen. Quelle/Ziel in getrennten init-Scene-Banks mit Projekt/Anzahl/Index/Existenz/Name/Farbe/Clip-Anzahl unmittelbar vor genau einer replaceInsertionPoint-Übertragung prüfen. Ziel muss leer und von Quelle verschieden sein. Name und öffentliches Color separat übernehmen. Vollständige Scene- und reguläre Track-/Slot-Inventur bestätigt Originalsicherung und Ziel. Move: erst nach vollständigem Zwischenabgleich und Source clipCount=0 die Quelle löschen; finale vollständige Permutation prüfen. Dry Run erzeugt nichts; Fehler bewahren Teilphasen/createdScene, kein automatischer Retry oder allgemeines Undo. Mehrere Phasen nicht atomar; contentVerified=false für pauschale interne Daten. Details und datierte Live-Abnahme [docs/SCENE_STRUCTURE.md](docs/SCENE_STRUCTURE.md).');
let status=await readFile('docs/IMPLEMENTATION_STATUS.md','utf8');status=status.replace('54 Werkzeuge','56 Werkzeuge').replace(/\| Clip Launcher\/Scenes \|[^\n]+/,'| Clip Launcher/Scenes | Vollständige direkte Track-Slotbank-Inventur; Clip-Copy/Move; Scene-CRUD; Duplicate und Move ausdrücklich ans Ende mit leerer neuer Scene und getrennter Matrix-Verifikation je Teilphase | Live Index 17, 4 Noten/16 Beats, Append und leere Source-Entfernung, Dry Runs, alter Track-Cursor-Guard, vollständige Cleanup-Baseline bestätigt. Beliebige Einfügeposition, Launch/Stop/Selection, Multitrack/Audio/Automation und Concurrent-Tests offen |');await put('docs/IMPLEMENTATION_STATUS.md',status);
const handover=`# Project
Bitwig API MCP – unabhängiger nativer Java-/HTTP-MCP-Server, C:/Users/JeXTCy-Razer/source/bitwig-api-mcp.

# Date
2026-10-04. Letzter Scene-Nachweis ${r.timestamp}, finaler Baseline-Read ${baseline.timestamp}.

# Goal
Vollständiger übernommener 51-teiliger Anhang: maximale nachgewiesene öffentliche Bitwig-Controller-API-Abdeckung. Gesamtgoal ACTIVE, nicht abgeschlossen. Anhänge: C:/Users/JeXTCy-Razer/.codex/attachments/9a841329-6a9e-4e11-bd08-cefce7c1ebf6/pasted-text-1.txt. Benutzer hat den vollständigen Anhang übernommen sowie eigene temporäre Kick/Bass-Tracks in New 1 mit Cleanup genehmigt.

# Starting State
Build 1e6a2beb8f1e, 54 Tools, 90 Node-Tests, Scene-CRUD live. Historische Noten-/Device-/Track-/Abschnitt-48-Berichte vorhanden. Neue Arbeit begann mit nachgewiesener New-1-Baseline: Inst 1, Audio 2, FX 1 plus Master, acht leere Scenes, Audio 2 ausgewählt, stopped. Vorheriger Status/Handover bleiben in docs/HISTORICAL_STATUS_SCENE_CRUD_1e6a.md und HISTORICAL_HANDOVER_SCENE_CRUD_1e6a.md erhalten.

# Work Performed
Zwei unabhängige init-Scene-Banks; native Guard-/Empty-target-/Dry-Run-/Unknown-Semantik. Direkte Track-Slotbank-Inventur ersetzt den gemeinsamen Cursor für list_clips und vollständige Launcher-Matrix. Scene-Inventuren nutzen echte Anzahl ohne 4096-Inventurgrenze. Live-Test widerlegte die angenommene Strukturwirkung von nextSceneInsertionPoint. Korrigiert: bitwig_duplicate_scene erstellt neue leere Scene am Ende und kopiert Inhalte/Name/Color; bitwig_move_scene_to_end überträgt in neue leere Scene, verifiziert komplette Zwischenmatrix, löscht erst die leere Quelle und verifiziert die Endmatrix. Teilphasen/Restzustände in effects/createdScene, keine automatischen Wiederholungen. Überladene Capability-Nachweise getrennt erhalten. Installiert, live getestet, eigene Fixture entfernt, unabhängige Baseline und Docs/Vault aktualisiert.

# Changed Files
src/scene-structure.mjs, scenes.mjs, server.mjs; Extension.java, SceneStructureScopes.java, SceneStructureScopesTest.java, GraphTest.java; test/scene-structure.test.mjs, scenes.test.mjs, http.test.mjs. Runtime-/Baseline-/Discovery-/Capability-/Build-Prüf-/Dokumentations-/Vault-Scripts und zugehörige Docs. Aktueller Build ${b.buildId}, SHA256 ${b.sha256}, eigener Node-PID ${b.serverPid} (zeitabhängig). Git codex/new-bitwig-api-mcp, alle Projektdateien untracked, keine Commits/Pushes.

# Tools Used
Build MCP Apps Skill, PowerShell, JDK 21 Dragonwell, installierte Bitwig-6.1.0-API-25-Javadocs/bitwig.jar/libs.jar, Gson 2.13.2, Node 26.7, MCP SDK 1.32.0, Zod/Express, echter Streamable-HTTP-MCP-Client und 45 geladene Desktop-Reader. Tool-only-UX; keine öffentliche Exposition. Nur eigene Extension und eigene Node-Prozesse installiert/neugestartet. Bitwig-Prozess und alte Server erhalten.

# Commands
PowerShell im neuen Projekt: .\\build.ps1; .\\install.ps1; .\\scripts\\verify-build.ps1; node scripts/verify-source.mjs; .\\test-bitwig-mcp.ps1 -Write; node scripts/runtime-read-audit.mjs; node scripts/runtime-discovery.mjs; node scripts/runtime-method-evidence.mjs; node scripts/verify-final-baseline.mjs; node scripts/verify-scene-structure.mjs; node scripts/docs.mjs --tools-only; node scripts/document-scene-structure.mjs; node scripts/export-second-brain.mjs. Vor Restart eigene PID, ExecutablePath, CommandLine und Port 8875 prüfen. Start-Process -WindowStyle Hidden. Journal-Stages nicht erneut ausführen.

# Tests Performed
100 Node-Tests, Java Graph/Notes/Traversal/Selection/Launcher/Scene-Prüfungen inklusive SceneStructureScopesTest, Syntax und npm audit 0. Scope-, Anzahl-, Name-, Farbe-, Transport-, leere Zielscene-, gleiche Ziele-, Aktivitäts-/Unknown-Guards, Dry Run, append-before-transfer, no-delete-on-mismatch/unknown, fehlende Vorwerte und eine Übertragung pro Flow. ZIP/Service-Provider/Lizenz, keine Bitwig-/Testklassen, Source-/Archiv-/Installations-/HTTP-/Host-Build-Abgleich. Echter MCP-Discovery mit 56 Tools, lesender Audit, Metronom-Write/Read/Restore, Resource-Metadaten gegen Originalberichte, Desktop-Reads, unabhängige finale Originalbaseline.

# Verified Working
${r.scope} Aktuelle Baseline FINAL_SCENE_APPEND_BASELINE.json mit allen 13 Prüfungen true. ${metadata.scopedMethodCount} datierte öffentliche Signaturzeilen, davon ${r.verifiedMethods.length} im aktuellen Scene-Scope; statische Inventur weiterhin verified=false. HTTP 8875 / TCP 8876, API 25, ${audit.runtime.data.handleCount} Handles, warnings=[], pending=0. Build/Source/Install/Host/HTTP identisch.

# Not Verified
${remaining} Neue Scene-Tool-Schemas im bereits geladenen Desktop-Registry-Cache nicht bestätigt (45 cached Tools, frischer SDK entdeckt 56). Historische EQ+/Compressor+/Gain-/Pressure-/Device-/Track-Abnahmen nicht auf aktuellem Build vollständig wiederholt. Keine hörbare Bewertung, keine native bwproject-Disk-Speicherung oder Wiederherstellung der Undo-Historie. Gesamtauftrag offen.

# Problems
Allgemeine Float-/RGB-Quantisierung und Cursor-Latenzen. Mehrteilige Scene-Flows können bei Fehler eine zusätzliche Scene oder übertragene Inhalte hinterlassen; effects/createdScene und neue Inventur lesen. Quell-Scene wird bei unbestätigter Übertragung nicht gelöscht. Globale Scene-Indizes/Metadaten sind keine permanente Scene-ID. Source-/Target-Inventur ist zeitlich beobachtet und kein atomarer Gesamtprojektsnapshot.

# Failed Attempts
Blau [0,0,1,1] wurde als [0,0,0.99607849,1] gelesen; korrekt READBACK_MISMATCH, nicht wiederholt. Gemeinsamer Track-Cursor verweigerte im ersten Dry Run rechtzeitigen Readback; keine Scene-Mutation. nextSceneInsertionPoint.copySlotsOrScenes(Scene) kopierte in eigene bestehende Scene 18, keine neue Spalte; vollständiger Abgleich verweigerte Erfolg. Dieser Versuch bleibt im Originaljournal und Report, nicht wiederholt. Erste Java-Annahmen (SceneBank.getItemAt ohne Cast, Varargs-Mock als Einzelobjekt, ColorValue statt Color an set) durch tatsächlichen öffentlichen Vertrag korrigiert; fehlgeschlagene Builds nicht installiert. Frühere Note-/Group-/Gain-/Pressure-/Farb-/API-Fehlschläge im historischen Handover und datierten Berichten erhalten.

# Technical Discoveries
nextSceneInsertionPoint adressiert laut installierter Javadoc Inhalte der nächsten vorhandenen Scene. Scene-Strukturappend benötigt explizites Project.createScene. replaceInsertionPoint plus copySlotsOrScenes/moveSlotsOrScenes überträgt Scene-Clip-Inhalte; Metadaten separat übernehmen und unabhängig bestätigen. ColorValue.get liefert öffentliches Color; SettableColorValue.set(Color) separat von float-RGBA-Overloads bewerten. SceneBank.getItemAt liefert beim kompilierten Vertrag ObjectProxy und braucht Scene-Cast. Direkte init-Track-Slotbanken ermöglichen vollständige Matrix ohne Notencursor-Navigation. Löschen nach bestätigter Source-Leerung verschiebt Indizes: Note-Bindung invalidieren.

# Limitations
${r.limits} Weitere belegte API-/Servergrenzen in KNOWN_BITWIG_API_LIMITATIONS.md und IMPLEMENTATION_STATUS.md; fehlende Implementierung nie allein als Bitwig-API-Limit behaupten. Historische Berichte behalten Builds/Fehler. Journal logs/scene-structure-journal.json abgeschlossen und nur lesen; alle eigenen IDs/Scenes entfernt.

# TODO
Scene-Auswahl/Launch/Stop und lange Notenfenster; allgemeine Scene-Einfügeposition; befüllte Multi-Track-/Audio-/Automation-Szenarien; weitere vollständige Anhangspunkte gemäß IMPLEMENTATION_STATUS.md. Native Group-Create-Fehlschläge und Expression-Persistenz weiter diagnostizieren. Neue Desktop-Schemas ohne riskante globale Konfigurationsänderung entdecken.

# Recommended Next Steps
Originalbaseline in New 1 zuerst lesen. Root-/Master-ID zusätzlich zum Projektnamen unmittelbar im Scene-Dispatch prüfen. Öffentliche Scene-Auswahl-/Launch-/Stop-Bindungen oder Notenfenster mit belegbarem Offset-/Kontextschutz ausbauen. Nur eigene eindeutig identifizierte Fixtures, vor/nachher unabhängige Gesamt-/Inhalts-Reads, Cleanup/Arm-/UI-Restore und finale Baseline. Native Mutationen bei Mismatch/Unknown nie automatisch wiederholen. Goal aktiv lassen, solange der vollständige 51-teilige Auftrag offen ist.
`;
await put('HANDOVER.md',handover);console.log(JSON.stringify({documented:true,currentBuildId:b.buildId,tests:100,tools:discovery.toolsDiscovered,scopedMethods:metadata.scopedMethodCount,sceneEndFlowsLiveVerified:true,fullGoalComplete:false}));
