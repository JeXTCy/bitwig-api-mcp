"""Archive exact accumulated handovers and publish evidence-bound current entrypoints."""
from pathlib import Path
from datetime import datetime,timezone
import hashlib
import json

root=Path(__file__).resolve().parents[1]
stamp=datetime.now(timezone.utc).isoformat()
archive_rel='docs/documentation-history/pre-consolidation-20261019'
archive=root/archive_rel
assert not archive.exists(),'Archive already exists; do not overwrite or repeat consolidation.'
def load(name):return json.loads((root/name).read_text(encoding='utf-8-sig'))
def sha(name):return hashlib.sha256((root/name).read_bytes()).hexdigest()
def write(name,value):(root/name).write_text(value,encoding='utf-8',newline='\n')
def save(name,value):write(name,json.dumps(value,ensure_ascii=False,indent=2)+'\n')
c_name='docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json'
c=load(c_name)
proof_name='docs/SCOPE_TERMINAL_FINAL_OFFLINE_VERIFIED_20261019.json'
proof=load(proof_name)
contracts_name='docs/SCOPE_TERMINAL_20261019_CONTRACTS.json'
contracts=load(contracts_name)
matrix_name='docs/SCOPE_TERMINAL_20261019_TOOL_VARIANT_PLAN.json'
matrix=load(matrix_name)
assert c['candidateBuildId']==proof['candidateBuildId'] and proof['nodeTests']['pass']==3952
assert not c['personalWorkReadyConfirmed'] and not c['candidateInstalled'] and not c['validationRunning']
assert len(contracts['tools'])==len(matrix['entries'])==191
assert sum(len(v['variants']) for v in matrix['entries'])==1228
assert all(v['status']=='NOT_TESTED' and v['nativeEvidence']==[] for v in matrix['entries'])
assert len({v['name'] for v in contracts['tools']})==191
assert all(sha(v['path'])==v['sha256'] for v in c['documents'])
plan_name='docs/MUSIC_MVP_NATIVE_ACCEPTANCE_PLAN_20261018.json'
plan=load(plan_name)
assert not plan['executable'] and not plan['nativeActionsAllowed'] and not plan['personalWorkReadyConfirmed']
comparison=load('docs/REFERENCE_CURRENT_191_COMPARISON_20261018.json')
assert comparison['referenceRepositoryReview']['currentContentReviewLedger']['cumulativeDistinctFullContentReviews']==155
paths=[v['path'] for v in c['documents']]+[c['handover']]
assert len(paths)==len(set(paths))==16
original={name:(root/name).read_bytes() for name in paths}
for name in paths:
 target=(root/name).resolve()
 assert target.is_relative_to(root.resolve()) and target.is_file() and not target.is_symlink()
archive.mkdir(parents=True)
entries=[]
for name,data in original.items():
 target=archive/name;target.parent.mkdir(parents=True,exist_ok=True)
 with target.open('xb') as stream:stream.write(data)
 digest=hashlib.sha256(data).hexdigest();assert hashlib.sha256(target.read_bytes()).hexdigest()==digest
 entries.append({'originalPath':name,'archivedPath':archive_rel+'/'+name,'sha256':digest,'bytes':len(data),'lines':len(data.decode('utf-8-sig').splitlines())})
# Preserve pre-edit machine context as well; no historical proof is rewritten.
for name in [c_name,plan_name]:
 data=(root/name).read_bytes();target=archive/name;target.parent.mkdir(parents=True,exist_ok=True);target.write_bytes(data)
 entries.append({'originalPath':name,'archivedPath':archive_rel+'/'+name,'sha256':hashlib.sha256(data).hexdigest(),'bytes':len(data),'machineSnapshot':True})
manifest={'timestamp':stamp,'purpose':'Exact historical handovers before current-document consolidation','files':entries,'historicalUnknownsPreserved':True,'filesDeleted':0,'nativeActions':0}
save(archive_rel+'/MANIFEST.json',manifest)
history='docs/DOCUMENTATION_HISTORY_INDEX_20261019.md'
write(history,'# Dokumentationshistorie vor Konsolidierung\n\n19.10.2026. Alle alten Fassungen bytegenau erhalten; ältere Angaben sind historische Zustände, keine aktuelle native Freigabe. Die Archive enthalten frühere technische Befunde, Tabellen, Gruppenergebnisse und UNKNOWNs. Kein Quellcode, Projekt, Backup oder Fehlerprotokoll gelöscht.\n\n| Ursprünglicher Pfad | Bytes | Archiv |\n|---|---:|---|\n'+'\n'.join(f"| `{v['originalPath']}` | {v['bytes']} | [Archiv]({(root/v['archivedPath']).as_posix()}) |" for v in entries)+f"\n\n[Hashmanifest]({(archive/'MANIFEST.json').as_posix()}). Frühere Dokumentationsaudits erwarten die damals aktiven Bytes; deren Hashes lassen sich nun über originalPath/archivedPath dieses Manifests prüfen. Aktueller Stand: [HANDOVER.md]({(root/'HANDOVER.md').as_posix()}).\n")

def link(name,label=None):return f"[{label or name}]({(root/name).as_posix()})"
summary=f"""Stand19.10.2026. Entwicklungsbaum: `release-candidates/note-preflight-evidence-20261010`.

- Kandidat `{proof['candidateBuildId']}`; ArchivSHA256 `{proof['archiveSha256']}`.
- Offline: **3952/3952 Tests**,487 Syntaxmodule,409 Produkt-/Lockdateien,793 eingefrorene Dateien.501 Java-Klassen bytegleich übernommen; kein neuer Java-Vollbuild.148 direkte Java-Test-Main-Aufrufe sind historische Basisnachweise, keine neue Ausführung.
- Native Matrix des aktuellen Kandidaten: **191 NOT_TESTED,0FULL**,1228 finite Varianten. Sechs lokale SDK-Aufträge/0Bridgecalls ergeben nur2lokale Teilprüfungen, keine native Abnahme.
- Kandidat nicht installiert, nicht nativ geladen oder abgenommen. Kein laufender Prüflauf. Persönliche TEST-Bereitschaft **nicht bestätigt**; alle nativen Aktionen gesperrt.
- „New1“ und alle persönlichen Projekte nicht speichern, verwerfen, schließen oder verändern. Keine Interpretation automatischer Fortsetzungen als Freigabe.

Maßgeblich: {link(c_name,'aktueller Checkpoint')}, {link(proof_name,'vollständiger Offline-Beleg')}, {link(plan_name,'noch nicht ausführbarer Produktionsplan')}.
"""
boundary="""UNKNOWN, unklare Identität oder unerwartete Wirkung: betroffenen nativen Scope sofort halten; keine weiteren nativen Reads zum nachträglichen Beweis, kein Retry, Undo, Reset, Reload oder automatisches Cleanup. Historische UNKNOWNs bleiben unverändert. Ein erfolgreicher MCP-Aufruf, Cachewert, Dateihash, Profilvergleich oder Toolzähler ersetzt keinen unabhängigen Bitwig-Nachweis.
"""
history_note=f"\n## Historie und Pflege\n\n{link(history,'Vollständige vorherige Fassungen und Hashes')}. Frühere Fachbelege bleiben unverändert in docs/ und eingefrorenen builds/. Aktive Dateien nach ihrem Zweck aktualisieren; keine neuen vollständigen Statuschroniken an alle Dateien anhängen. Neue Ergebnisse im Checkpoint und einem passenden Fachbeleg erfassen, dann nur betroffene aktuelle Zusammenfassungen ändern.\n"
documents={}
documents['README.md']='# Bitwig API MCP\n\nZiel ist ein stabiler, musikalisch nutzbarer Server mit191 sinnvollen Tools. Priorität bis25.10.2026: Tracks, MIDI-Clips und Noten direkt in Bitwig erzeugen/bearbeiten, Arrangerplatzierung, Abschnittsmarker und überprüfbares Projektspeichern. MIDI-/DAWproject-Dateien bleiben ergänzende Tests.\n\n## Aktueller Stand\n\n'+summary+'\n## Einstieg\n\n'+ '\n'.join('- '+link(n,l) for n,l in [('HANDOVER.md','Fortsetzung und Sicherheitsgrenzen'),('ROADMAP.md','Prioritäten'),('TEST_RESULTS.md','Nachweisstand'),('CAPABILITY_MATRIX.md','Funktionen und Grenzen'),('MCP_TOOL_INVENTORY.md','191 aktuelle Toolverträge'),('BITWIG_API_LIMITATIONS.md','API-/Produktgrenzen')])+'\n\n## Start und Installation\n\nDer generische Root-Releasezeiger nennt weiterhin einen älteren93-Tool-Stand. `install-current-release.ps1` und `start-current-release.ps1` daher nicht als Befehle für den aktuellen Kandidaten verwenden. Native Installation/Start erst nach ausdrücklicher Bereitschaft, passender Sicherheitsprüfung und kontrolliertem Plan; noch keine Berechtigung dazu.\n'+history_note
documents['HANDOVER.md']='# Übergabe: Bitwig API MCP\n\n## Ziel und Ausgangszustand\n\nDas bestehende Projekt fortsetzen; alle191Tools und relevanten Varianten systematisch prüfen. Direkte native Musikproduktion hat Vorrang. Alter Cross-Track-Move und historische Notendauer-/Nachbarnotenfälle bleiben UNKNOWN oder unbewiesen; kein blindes Wiederholen.\n\n'+summary+f"""
## Geprüfte Änderungen

Batch-Kindinventuren erben den ursprünglichen Projektanker. Terminale Samplingfehler sperren alle aktiven Vorfahren derselben Bridge; vorverankerte fremde Kindanker werden vor Handlereintritt abgewiesen. Andere Bridges und reine lokale Eingabeablehnung bleiben getrennt. Neun zusätzliche Tests: Ausgang4PASS/5FAIL, nach Fix80/80gezielte Tests und3952/3952Vollsuite. Der öffentliche Batch stoppte den untersuchten Kindfehler bereits vor der zusätzlichen Helferkorrektur. Keine Erklärung des historischen Nachbarnotenfehlers behauptet.

Code: src/inventory-scope.mjs; frühere Batch-Anpassung src/batch.mjs im Entwicklungsbaum. {link('docs/SCOPE_TERMINAL_INHERITANCE_FINDINGS_20261019.md','Diagnose')}. Frühere97df- und1a3315-Baselines bleiben eingefroren. Aktuelles Archiv: `{Path(proof['frozen']['path'])/'Bitwig-API-MCP.bwextension'}`.

## Nächste sichere Schritte

1. Keine native Aktion, solange ausdrückliche persönliche Bereitschaft fehlt. Die offene einmalige Rückfrage nicht wiederholt stellen.
2. Nach Bestätigung persönliche Projektsicherheit erneut prüfen. Wiederhergestelltes New1 oder fremdes Projekt unangetastet lassen; gegebenenfalls stoppen.
3. Genau geprüften Kandidaten mit gesichertem Fallback kontrolliert installieren/starten, soweit konkret freigegeben. Root-Installer nicht blind benutzen.
4. Frisches lesendes G0: Verbindung, Build, Extension-/Instanz-ID, Projekt/Root, Cursor, Transport-/Aufnahme-/Schutzflags.
5. Nur nach bestandenem G0 begrenzte eigene Produktionsgruppen, nach jedem Write unabhängiger Doppelreadback und Original-/Slot-/Verbindungsprüfung. Instrumenten-Insert ausschließlich als einzelner Insert-Schritt im vorhandenen bitwig_batch mit frischem expectedScope.
6. Save/Arranger und manuellen/MCP-Nachbarnotenvergleich nur über echte verfügbare Wege prüfen; sonst ausdrücklich unbewiesen/Nicht messbar. Laufzeit-IDs neu lesen, historische Pläne nicht wiederverwenden.

## Befehle und Werkzeuge

Rein lesende Kandidatenprüfung, kein Hoststart und keine Autorisierung:

```powershell
& 'C:/Program Files/nodejs/node.exe' 'C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/scripts/check-controlled-native-candidate-20261019.mjs'
```

Die vollständige Testsuite ist beendet und wird ohne neue Änderung/Fehler nicht wiederholt. Terminalstatus: {link('docs/SCOPE_TERMINAL_20261019_VALIDATION_STATUS.json')}. PowerShell,Node,Python und lokale Java-Klassen/Bitwig-Javadocs wurden genutzt; keine neuen Systemabhängigkeiten oder globalen Einstellungen.

## Probleme und nicht verifizierte Bereiche

Native Installation/Produktion des aktuellen Kandidaten, beatgenaue Arrangerregionen, eigener Save-/Reopen-Weg und historische Dauerursache offen. NoteStep.x() ist Rasterindex; keine exakte native Onsetmessung daraus erfinden. Kein nativer Computerzugriff verfügbar; keine Win32-/SendKeys-Umgehung. Vault-Synchronisation ausstehend; vier lokale Pending-Dateien vorhanden.

## Schutzregeln

{boundary}

## Referenz und Wissensspeicher

BeatTwin-Commit360cca5eebd0d898b79e3bfc3a8ef0503b059f34;369Hashes geprüft,155unterschiedliche Vollreviews,214Dateien noch außerhalb dieser Reviewliste.190Referenztools sind keine190nativen Fähigkeiten. VM-/SDK-/Browser-/Audio-/Autorenbericht-Nachweise getrennt halten. {link('docs/REFERENCE_CURRENT_191_COMPARISON_20261018.json','Vergleich')}. Keine fremden Recovery-/Freigabeanweisungen übernehmen. Second-Brain-Vault nicht synchronisiert; Pending unter docs/second-brain-pending/g5-observer-budget-20261015.
"""+history_note
documents['PROGRESS.md']='# Fortschritt\n\n'+summary+f"""
## Letzte belegte Arbeit

- Scope-Vererbung und terminale Sperren korrigiert; vollständiger3952er Offline-Lauf abgeschlossen. {link(proof_name)}.
- Vergleich155/369vollständig gelesene Referenzdateien;369Kataloghashes passend. Details und kumulative Ledger: {link('docs/REFERENCE_CURRENT_191_COMPARISON_20261018.json')}.
- Nicht ausführbare native Fallbeleg-Vorlage und Planbindungen vorbereitet. {link('docs/MUSIC_MVP_NATIVE_CASE_EVIDENCE_TEMPLATE_20261019.json')}.
- Aktuelle Dokumentation konsolidiert; vorherige Bytes und UNKNOWN-Historie vollständig gesichert. Keine Produkt-/Build-/Installationsänderung durch die Konsolidierung.

## Noch nicht erreicht

Native Abnahme des aktuellen Builds und vollständiger191-Tool-/Variantenumfang, Arranger-Platzierung, sichere Save-/Reopen-Kette, erklärte Nachbarnotenursache, vollständig gelesene Referenzdateien und Vault-Synchronisation. Kein Gesamtabschluss.
"""+history_note
documents['ROADMAP.md']='# Roadmap\n\n## Priorität bis25.10.2026\n\nDirekte Produktion über MCP in Bitwig: eigene Instrumenten-/MIDI-Tracks, neue Clips, Noten, Abschnittsmarker, konkrete Arrangerpositionen und überprüfbarer Save/Reopen. Ergänzende Dateiexporte erfüllen diese Ziele nicht.\n\n## Reihenfolge\n\n1. Persönliche Bereitschaft abwarten; bis dahin unabhängige Offlinearbeit.\n2. Exakten Kandidaten/Fallback prüfen und nur innerhalb Freigabe kontrolliert bereitstellen.\n3. G0lesend mit frischen Laufzeitidentitäten bestehen.\n4. Zusammengehörige Track-/Clip-/Noten-/Instrumentengruppen in einer TEST-Sitzung ausführen; Fehler sammeln und gemeinsame Ursache prüfen.\n5. Gebündelt reparieren, gezielte Regression; Builds/Extensionwechsel/Neustarts nur bei Bedarf.\n6. Marker und echte Arranger-Platzierung; keine Launcher-/Panel-/Importgleichsetzung.\n7. Sicherer eigener Savepfad, bestätigte Fertigstellung, unabhängige Datei-/Inhaltsprüfung, optional eigener Reopen.\n8. Manuellen/MCP-Dauervergleich mit tatsächlich messbaren Anfang-/Endwerten durchführen; keine Ursache vorwegnehmen.\n9. Langfristig191Tools/1228Varianten, Referenzvollreview und Bitwig-Skill/Second-Brain weiter vervollständigen.\n\n'+summary+'\n'+boundary+history_note
documents['TEST_RESULTS.md']='# Testnachweise\n\n'+summary+f"""
## Aktueller vollständiger Offline-Lauf

{link('docs/SCOPE_TERMINAL_20261019_FULL_NODE.log','Rohprotokoll')}; {link('docs/SCOPE_TERMINAL_20261019_VALIDATION_STATUS.json','terminaler Wrapperstatus')}; {link(proof_name,'unabhängige Paket-/Quellprüfung')}.3952Tests/PASS,0FAIL/0CANCEL/0SKIP/0TODO.487Syntaxmodule und409Produkt-/Lockdateien. Prüflauf beendet, kein Neustart erforderlich.

Gezielte Scopegruppe80/80; neue Regressionen9. Fünf vorher fehlschlagende Schutzfälle sind im Baseline-Log erhalten. Kein neuer Java-Vollbuild;501Klassen bytegleich übernommen. Die148 historischen Java-Test-Main-Befehle nicht als neue Ausführungen zählen.

## Was dieser Lauf nicht beweist

Keine geladene Bitwig-Version, native Track-/Clip-/MIDI-/Geräte-/Arranger-/Speicherwirkung, Audio oder subjektive Musikqualität. Historische eigene native Fälle gelten ausschließlich für ihre damaligen Builds/Instanzen/Projekte; UNKNOWNs bleiben UNKNOWN. Die sechs lokalen SDK-Aufträge zeigen nur Dateisuche/Helper/DryPlan/Ablehnung mit0Bridgecalls, keine vollständige native Funktion.

## Referenzprüfung

155Dateien vollständig gelesen,369Hashes geprüft. Aktuelle Inhaltsreviews führen keine erneuten Referenztests aus. Quellenregex, VM-Observer, SDK-InMemory, Browserzustand und private Autorenberichte sind unterschiedliche Belegklassen. {link('docs/REFERENCE_MIX_TRANSPORT_TEST_REVIEW_20261019.md')}.
"""+history_note
documents['TEST_BATCH_PLAN.md']='# Gruppentestplan\n\nDie bestehende G0–G8-Strategie bleibt maßgeblich; keine neue umfassende native191-Tool-Freigabe.\n\n'+summary+f"""
## Ausführungsvoraussetzungen

{link(plan_name,'konkreter Produktionsplan')} und {link('docs/MUSIC_MVP_INSTRUMENT_GROUP_PREPARED_PLAN_20261018.json','Instrumentengruppe')} sind executable=false/nativeActionsAllowed=false; Scope-/Track-IDs ungebunden. Erst ausdrückliche persönliche Bereitschaft und frisches G0 machen eine konkret freigegebene TEST-Gruppe ausführbar. Historische13a-/UUID-/Rootpläne sind keine aktuelle Bindung.

## Ablauf

Verwandte Funktionen in derselben Sitzung bündeln. Nach jedem Write eigene Original-/Kopien-/Slot-/Identitätsnachweise unabhängig doppelt lesen. Bestätigte Einzeleffekte und tatsächliche Setter getrennt zählen. Bei UNKNOWN sofort Bereich halten, keine fehlenden Belege nachträglich durch native Zugriffe ergänzen. Gemeinsame Ursachen offline untersuchen, gebündelt reparieren, gezielt regressieren. Aufwendige Builds und Neustarts vermeiden.

{link('docs/MUSIC_MVP_NATIVE_CASE_EVIDENCE_TEMPLATE_20261019.json','Fallbeleg-Vorlage')}: Source-/Archiv-/Build-/Instanz-/Projektbindung, Vorzustand, Dispatch, tatsächlicher Nachzustand sowie Audio und Persistenz getrennt. Keine unbekannten historischen Writes wiederholen; alte Referenz-Live-Scripts und standardmäßig schreibenden Runner nicht einsetzen.

## Ungeklärte Produktionsgates

Arranger-Regionen an konkreten Beats, aktiver eigener Projektdateipfad/Saveabschluss/Reopen, exakte Onsetmessung und Dauerursache. Nicht durch Offlineimport, Browser-Song oder OK-Antwort ersetzen.
"""+history_note
documents['TEST_BATCH_RESULTS.md']='# Gruppentestergebnisse\n\n'+summary+'\n## Aktuelle Ergebnisse\n\nFür diesen Kandidaten keine native Gruppe abgenommen. Die aktuelle191-Tool-Matrix enthält ausschließlichNOT_TESTED. Ältere G0–G8-Belege, Teilwirkungen und gesperrte Bereiche sind in der archivierten vollständigen Fassung und den ursprünglichen Fachjournalen erhalten; sie werden nicht aufcc53b7übertragen.\n\nOffline-Scope-Regressionsgruppe80/80 und Vollsuite3952/3952bestanden. Keine Semantik aus Toolanzahl oder Buildstatus ableiten.\n\n## Historische Ungewissheit\n\nCross-Track-Move und damalige unbestätigte Schreibwirkungen bleiben unverändert dokumentiert. Unabhängig beobachtete Nachbarnoten-Dauerabweichung beweist die Wirkung im damaligen Scope, aber noch keine automatische Kollisionsursache. Die aktuelle native Freigabe ist weiterhin offen.\n'+history_note
documents['BUG_CLUSTER_BACKLOG.md']='# Fehlercluster und offene Nachweise\n\n| Bereich | Befund | Aktueller Stand |\n|---|---|---|\n| Batch-/Kindscope | Neuverankerung konnte ursprünglichen Batchanker verlassen | Offline repariert, native Regression ausstehend |\n| Terminale Inventuren | Teilweise Samplingfehler/mehrere Vorfahren nicht dauerhaft gesperrt | Offline repariert;80gezielt/3952gesamtPASS |\n| Nachbarnotendauer | Historische ungeforderte Daueränderung in eigener Kopie | Ursache offen; Original damals unverändert belegt, kein Kausalitätsschluss |\n| Exakter Notenbeginn | Öffentlicher Rasterindex liefert keinen exakten Onset | Messweg für manuellen/API-Vergleich offen; sonst Nicht messbar |\n| Arranger-Region | Keine bestätigte beatadressierte Clip-Platzierung | Kernziel offen; Launcher/Panel/ImportkeinErsatz |\n| Save/Reopen | Aktiver eigener Dateipfad und spezialisierter Abschlussnachweis fehlen | Generischer Actiondispatch reicht nicht |\n| Native Freigabe | Persönliche Arbeit nicht ausdrücklich als gesichert bestätigt | Kein nativer Zugriff/Wechsel/Neustart |\n| Dokumentation | Bisüber1MB/200historischeBlöcke je aktivemDokument | Konsolidiert; Bytes vollständig archiviert |\n\n'+boundary+'\nFachbelege: '+link('docs/SCOPE_TERMINAL_INHERITANCE_FINDINGS_20261019.md')+', '+link('docs/DURATION_NEIGHBOR_CAUSE_RESEARCH_20261018.md')+', '+link('docs/DURATION_EXACT_ONSET_MEASUREMENT_FINDINGS_20261018.md')+', '+link('docs/PROJECT_PERSISTENCE_API_FINDINGS_20261018.md')+'.\n'+history_note
documents['CAPABILITY_MATRIX.md']='# Fähigkeiten und Nachweisgrenzen\n\n'+summary+'\n| Funktion | Offline/Implementierung | Native Abnahme dieses Kandidaten |\n|---|---|---|\n| Verbindung/Build/Instanz/Projekt | Guards und Testpfade vorhanden | Ausstehend, G0nicht ausgeführt |\n| Tracks/Launcher-Clips/Noten | Fachtools und Produktionsplan implementiert | Ausstehend |\n| Geräte/Instrumente | Lokale Factorydateisuche und gepinnte Quellen geprüft | Insertion/Klassifizierung/Parameter/Klang ausstehend |\n| Marker | Benannter Create/Readback-Workflow implementiert | Ausstehend |\n| Arranger-Clipregion | Kein bestätigter direkter Platzierungsweg | Nicht nachgewiesen |\n| Projekt Save/Reopen | Guarded Actiondispatch vorhanden, spezialisierter Abschluss-/Pfadnachweis offen | Nicht nachgewiesen |\n| MIDI-Dateiinspektion/-Fensterexport | Begrenzte lokale Dateifunktionen implementiert | Kein vollständiger Clip-/Song-/Projektbeweis |\n| Audio | Lokale Analyse-/Schnittstellen getrennt | Kein aktueller nativer Klangnachweis |\n| Dauer-/Nachbarnotenschutz | Guard/Readback und Regression vorhanden | Historische Ursache offen |\n\nVollständige191-Tool-/1228-Variantenliste: '+link(matrix_name)+'. Lokale2PARTIAL dürfen nicht zur nativen Matrix addiert werden. BeatTwin155/369Vollreviews/190Toolzeilen sind kein umfassender Funktionsparitäts-PASS.\n'+history_note
inventory_rows=[]
for i,tool in enumerate(contracts['tools'],1):
 annotation=tool.get('annotations',{})
 hint='true' if annotation.get('readOnlyHint') is True else 'false' if annotation.get('readOnlyHint') is False else 'unbekannt'
 inventory_rows.append(f"| {i} | `{tool['name']}` | {hint} | NOT_TESTED |")
documents['MCP_TOOL_INVENTORY.md']='# Inventar:191 MCP-Toolverträge\n\nQuelle: '+link(contracts_name)+'. Build`'+proof['candidateBuildId']+'`.191eindeutige Namen,1228finite Varianten. Die Spalte readOnlyHint ist ein Schemahinweis und kein Nachweis fehlender Cursor-/Lese-Nebeneffekte.64true/127false; keine native Abnahme dieses Kandidaten. Vollständige Beschreibungen und Inputschemas im JSON.\n\n| Nr. | Tool | readOnlyHint | Native Evidenz |\n|---:|---|---|---|\n'+'\n'.join(inventory_rows)+'\n'+history_note
assert sum(t.get('annotations',{}).get('readOnlyHint') is True for t in contracts['tools'])==64
documents['BITWIG_API_LIMITATIONS.md']='# Bitwig-API- und Produktgrenzen\n\nOffizielle lokal installierte Bitwig-Controller-Javadocs und tatsächlicher Java-/Node-Code sind maßgeblich. Keine Klassen/Methoden/Einheiten aus dem Bedarf erfinden; keine Vendor-API-Massenkopien veröffentlichen.\n\n- Controller-API, eigener MCP/HTTP-Server, WigAI und Browser-NanoDAW sind verschiedene Oberflächen. Eine Fähigkeit überträgt sich nicht automatisch.\n- Launcher-/Selectioncursor und Clipplayrange beweisen keine globale Arrangerposition. Der aktuelle Plan hat keinen bestätigten beatadressierten Region-Platzierungsweg.\n- NoteStep.x() liefert einen Rasterindex. Ohne exakten Onsetgetter keine originalen globalen Start-/Endwerte aus step×grid ableiten.\n- Notendauerabweichung beim historischen Humanize ist beobachtet, ihre Kollisions-/Implementierungsursache ungeklärt.\n- Öffentliche Save-Actions können Dialoge öffnen; Rückkehr aus invoke ist kein Saveabschluss. Projektname oder isModified=false allein beweisen keinen eigenen Dateipfad oder persistierten Inhalt. Eigener Save/Reopen-Inhaltsvergleich bleibt offen.\n- Normalisierte Werte sind nicht dB/Hz; getRaw hat keine universelle natürliche Einheit. Display-/Mappingbeleg getrennt prüfen.\n- Quelle/Dateiendung/SHA beweist keine Geräteklassifizierung, geladenen Bytes, Abhängigkeiten, Parameter oder Klang.\n- MIDI-InspektionFormat2/SMPTE ist keine Importunterstützung. Eigener Import verwendet explizites relatives Raster, FensterexportSMF0/960PPQ; ReferenzbrowserSMF1/480PPQ hat andere Semantik. Kein allgemeiner Superset-PASS.\n- ControllerHost.load gehört zu Controller-Skripten, nicht zu Projektdateiöffnung. Keine undokumentierte Öffnen-/Speichern-Methode erfinden.\n- Globale Undo-/Clipboard-/Fokusaktionen haben keinen implizit bekannten eigenen Zielscope. Kein automatisches Undo oder Cleanup nach UNKNOWN.\n- Native Computersteuerung ist nicht verfügbar; keine Win32-/SendKeys-Umgehung.\n\nBelege: '+link('docs/PROJECT_PERSISTENCE_API_FINDINGS_20261018.md')+', '+link('docs/DURATION_EXACT_ONSET_API_EVIDENCE_20261018.json')+', '+link('docs/REFERENCE_MIDI_TARGET_BOUNDARIES_20261019.md')+'. Aktueller Kandidat nicht nativ abgenommen.\n'+history_note
group=c['handover']
documents[group]='# Gruppenübergabe: G2/G4/G5 und Produktionspriorität\n\n'+summary+'\nDer konkrete aktuelle Testplan ist '+link(plan_name)+'. Native Bereitschaft und G0stehen aus; aktuelle IDs ungebunden. Fachgruppen Copy/Rename/Noten, Geräte/Instrumente und Marker nur im eigenen TEST-Scope nach konkreter Freigabe; gemeinsame Fehler sammeln und gebündelt reparieren. Die historischen13a-,Dual-Cursor-,Humanize- undUNKNOWN-Ketten bleiben im Archiv und ursprünglichen Journal erhalten. Keine Fortsetzung einer gesperrten alten Kette.\n\nInstrumenten-Insert im scoped Einzelschritt-Batch. Keine Neuauswahl des Originals ohne Plan; Original/Kopie unabhängig prüfen. Echte Arrangerregion und sicherer Save/Reopen offen. Vollständige Fortsetzung: '+link('HANDOVER.md')+'.\n'+boundary+history_note
pending='docs/second-brain-pending/g5-observer-budget-20261015/'
documents[pending+'HANDOVER.md']='# Second-Brain-Pending: Übergabe\n\nNoch nicht im Obsidian-Vault synchronisiert. Geprüfter lokaler Projektstand19.10.2026.\n\n'+summary+'\nFür die nächste Sitzung: '+link('HANDOVER.md')+' lesen, ausdrückliche persönliche TEST-Bereitschaft nicht aus automatischer Fortsetzung ableiten. Scope-Fix offline verifiziert; native Produktion/Save/Arranger und Dauerursache offen. Historische UNKNOWNs erhalten.\n'+history_note
documents[pending+'PROGRESS.md']='# Second-Brain-Pending: Fortschritt\n\nVault nicht synchronisiert. Kandidatcc53b7offline3952/3952PASS;155/369Referenzdateien vollständig gelesen,369Hashes geprüft. Aktuelle Dokumentation konsolidiert; alle alten Bytes im Hasharchiv. Keine native Abnahme oder Installation.\n\nAktuelle Fortschrittsquelle: '+link('PROGRESS.md')+'. Maschinenstand: '+link(c_name)+'.\n'+history_note
documents[pending+'TEST_RESULTS.md']='# Second-Brain-Pending: Testnachweise\n\nVault nicht synchronisiert.3952/3952Node-/SDK-/HTTP-Tests,487Syntaxmodule und409Produkt-/Lockdateien bestanden;501Java-Klassen exakt übernommen,keinneuerJava-Vollbuild.793eingefrorene Dateien.80gezielteScope-Tests bestanden.191nativeNOT_TESTED/0FULL; sechs lokaleSDK-Aufträge/0BridgecallsnurTeilfunktionen.\n\nBeleg: '+link(proof_name)+'. Übersicht: '+link('TEST_RESULTS.md')+'. Native Bereitschaft fehlt.\n'+history_note
documents[pending+'API_FINDINGS.md']='# Second-Brain-Pending: API-Erkenntnisse\n\nVault nicht synchronisiert.\n\n- Batch-/Kindinventuren müssen ursprünglichen Root/Revision/Build/Instanzanker erben; terminale Samplingfehler sperren aktive passende Vorfahren ohne neue Reads.\n- Rasterindex ist kein exakter NoteOn-Start; historische Nachbardauerwirkung erklärt keine Ursache.\n- Launcher-/Selectioncursor und Arrangerregion sind getrennt. Öffentlicher direkter Platzierungsweg unbestätigt.\n- Actiondispatch/Projektname/modified=false/Dateihash allein beweisen keinen vollständigen Save.\n- Browserinstrumente, Browser-Save, VM-Observer und MIDI-Dateien sind keine native Bitwig-Funktionsevidenz.\n- Versionsgebundene Livebelege nicht auf spätere Builds übertragen; UNKNOWN ohne Folgezutritt/Retry/Undo/Cleanup.\n\nAusführlicher: '+link('BITWIG_API_LIMITATIONS.md')+', '+link('docs/BITWIG_SKILL_NATIVE_FINDINGS_20261018.md')+'.\n'+history_note
assert set(documents)==set(paths)
for name,value in documents.items():
 assert len(value.encode())<40000,name
 write(name,value)
 for entry in entries:
  if entry['originalPath']==name:assert sha(entry['archivedPath'])==entry['sha256']
# Archive establishes recoverability for historical hash-audits without rewriting them.
report_name='docs/DOCUMENTATION_CONSOLIDATION_20261019.json'
report={'timestamp':stamp,'status':'EXACT_HISTORY_PRESERVED_CURRENT_DOCUMENTS_CONSOLIDATED','candidateBuildId':proof['candidateBuildId'],'archiveManifest':archive_rel+'/MANIFEST.json','archiveManifestSha256':sha(archive_rel+'/MANIFEST.json'),'preservedFiles':entries,'rewrittenCurrentFiles':[{'path':name,'sha256':sha(name),'bytes':(root/name).stat().st_size} for name in paths],'bytesBefore':sum(len(v) for v in original.values()),'bytesAfter':sum((root/name).stat().st_size for name in paths),'fileDeletes':0,'productSourcesChanged':False,'testsRepeated':0,'builds':0,'nativeActions':0,'personalWorkReadyConfirmed':False,'secondBrainSynced':False,'fullGoalComplete':False}
save(report_name,report)
c.update(timestamp=stamp,documentationFormat='consolidated-current-v1',documentationHistoryIndex=history,documentationHistoryManifest=archive_rel+'/MANIFEST.json',documentationConsolidation={'proof':report_name,'sha256':sha(report_name),'historicalBytesPreserved':True,'currentDocumentsHavePurposeSpecificSummaries':True,'appendFullStatusChroniclesToEveryFile':False})
c['previousDocumentationAudit']=c['latestDocumentationAudit'];c['latestDocumentationAudit']='docs/DOCUMENTATION_CONSOLIDATION_HANDOVER_AUDIT_20261019.json'
c['goalContinuationAudit']={'previousTurn':'progress','currentTurn':'progress','evidence':'Exact old handovers archived and hash-readback verified;16 accumulated canonical/pending documents replaced by distinct current-purpose summaries and complete191-tool inventory.'}
for entry in c['documents']:entry['sha256']=sha(entry['path'])
c['handoverSha256']=sha(c['handover']);save(c_name,c)
audited=paths+[history,report_name,c_name,str(Path(__file__).relative_to(root)).replace('\\','/')]
audit={'timestamp':stamp,'status':'CONSOLIDATED_CURRENT_AND_EXACT_ARCHIVED_HISTORY_HASH_READBACK_PASS','files':[{'path':name,'sha256':sha(name)} for name in audited],'archivedFilesVerified':len(entries),'nativeActions':0,'productSourcesChanged':False,'secondBrainSynced':False,'fullGoalComplete':False}
save(c['latestDocumentationAudit'],audit)
assert all(sha(v['path'])==v['sha256'] for v in load(c['latestDocumentationAudit'])['files'])
assert all(sha(v['archivedPath'])==v['sha256'] for v in load(archive_rel+'/MANIFEST.json')['files'])
print(json.dumps({k:report[k] for k in ['status','bytesBefore','bytesAfter','fileDeletes','testsRepeated','nativeActions']}))
