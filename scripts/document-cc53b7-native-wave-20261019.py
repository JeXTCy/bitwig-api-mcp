"""Update current project documentation from recorded files; no DAW/network/process calls."""
from pathlib import Path
import json, hashlib, re, datetime

root = Path(__file__).resolve().parents[1]
def read(p): return (root / p).read_text(encoding='utf-8-sig')
def obj(p): return json.loads(read(p))
def sha(p): return hashlib.sha256((root / p).read_bytes()).hexdigest()
def write(p, value): (root / p).write_text(value, encoding='utf-8')
def dump(p, value): write(p, json.dumps(value, ensure_ascii=False, indent=2) + '\n')
def link(p, label=None): return f'[{label or p}]({(root / p).as_posix()})'
now = datetime.datetime.now(datetime.timezone.utc).isoformat()
wave = obj('docs/CC53B7_NATIVE_PRODUCTION_WAVE_20261019.json')
checkpoint_path = 'docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json'
checkpoint = obj(checkpoint_path)
preflight_path = 'docs/NATIVE_CONDITIONAL_RELEASE_PREFLIGHT_20261018.json'
preflight = obj(preflight_path)
summary_path = 'docs/CC53B7_NATIVE_PRODUCTION_WAVE_20261019.md'
matrix_path = 'docs/CC53B7_CURRENT_NATIVE_TOOL_MATRIX_20261019.json'
handover_path = 'docs/G2_G4_G5_GROUP_HANDOVER_20261018.md'
archive = root / 'docs/documentation-history/pre-native-production-wave-20261019'
archive.mkdir(parents=True, exist_ok=True)
archive_rows = []
affected = list(dict.fromkeys([x['path'] for x in checkpoint['documents']] + [handover_path, checkpoint_path, preflight_path, 'docs/CONTROLLED_G0_EXECUTABLE_PREPARATION_20261019.md', 'docs/NATIVE_CONDITIONAL_RELEASE_PREFLIGHT_20261018.md']))
for p in affected:
    target = archive / p
    target.parent.mkdir(parents=True, exist_ok=True)
    if not target.exists(): target.write_bytes((root / p).read_bytes())
    archive_rows.append({'path':p, 'archived':target.relative_to(root).as_posix(), 'sha256':hashlib.sha256(target.read_bytes()).hexdigest()})
dump('docs/documentation-history/pre-native-production-wave-20261019/manifest.json', {'timestamp':now, 'files':archive_rows})

status = f'''Stand 19.10.2026: **echte native Teilabnahme auf cc53b7**. G0 wurde mit 25 tatsächlichen Aufträgen bestanden. In genau einer eigenen TEST-Kopie wurden eine Instrumentenspur, ein MIDI-Launcherclip, zwei Noten, eine reine Velocity-Änderung, Polysynth und vier benannte Songmarker direkt per MCP bestätigt. 16 semantische Tool-Schreibaufträge; unabhängige Doppelreadbacks, keine persönlichen Projektaktionen. Die Audioengine dieser TEST-Kopie blieb inaktiv.

Eigener Save über Bitwigs UI ist mit zweimal `project.isModified=false`, unveränderten Noten/Markern und stabil geänderter Datei bestätigt. Das ist **kein MCP-Save-Nachweis**. Reopen wurde über den exakten Dateidialog beobachtet; die vollständige native Inhaltsprüfung stoppte beim neuen Nur-Lese-Host mit UNKNOWN. Aktueller Host PID47188 und dieser Bereich bleiben gehalten; keine weiteren nativen RPCs oder Cleanup-Aktionen nach dem UNKNOWN. V2 ist offline korrigiert und getestet, nicht geladen.

Aktuelle Matrix: **19 PASS_PARTIAL, 172 NOT_TESTED, 0 FULL**, 1228 finite Varianten. Capability-Metadaten zählen nur als Runtime-Teilnachweis (`verified=false` auf Toolebene). Der bestätigte Reopen-Adapterfehler ist separat ausgewiesen und macht frühere erfolgreiche Clip-Leser nicht rückwirkend ungetestet. Beatgenaue Arranger-Platzierung, vollständiger Reopen, MCP-Save, Audio und die historische Nachbardauerursache bleiben offen. Gesamtziel nicht abgeschlossen.

Maßgeblich: {link(summary_path, 'nativer Ergebnisbericht')}, {link(checkpoint_path, 'aktueller Checkpoint')}, {link(matrix_path, 'aktuelle native Matrix')}. Kandidat/Extension cc53b7 und Archiv SHA256 `2c075c66dc0b3d75942371c7a2aaf93a8a080426c2b99de397dc78cfa8ba896b` bleiben unverändert. Der vorherige Produktlauf mit 3952/3952 Tests wurde nicht wiederholt; kein neuer Vollbuild oder Bitwig-Neustart.

„New 1“ und persönliche Projekte bleiben vollständig geschützt. Sichtbar waren nur zwei eigene TEST-Tabs. Die installierte Computer-Use-Skillroute über `@oai/sky` war tatsächlich verfügbar; frühere pauschale UI-Blockermeldungen sind dadurch überholt und bleiben ausschließlich historische Belege.
'''

report = f'''# Native Bitwig-Produktion auf cc53b7: Ergebnis und gehaltene Reopen-Prüfung

19.10.2026. {link('docs/CC53B7_NATIVE_PRODUCTION_WAVE_20261019.json', 'Maschinenbeleg')}.

{status}
## Nachgewiesene Gruppen

| Gruppe | Tatsächliches Ergebnis | Begrenzung |
|---|---|---|
| G0 | 25 akzeptierte reale Aufträge, genaue UI-Dateiöffnung, Projekt/Root/Build/UUID und Schutzflags | Abnahme vor Save/Close; kein G0-PASS für den später gehaltenen Reopen-Scope |
| P1 / G1–G3 | Neue eigene Instrumentenspur; Mute und bekannte Auswahl-Armeffekte gezählt; vier Beats langer Launcherclip; zwei Noten geschrieben; nur erste Velocity geändert | Rasterfenster/relative Koordinaten, keine vollständige Arranger-Timeline |
| P3 / G4 | Ein hashgeprüfter Polysynth-Insert; zwei spätere native Ketteninventuren im Tool; weitere unabhängige Inventur; zwei spätere Geräte-/Parameterleser und eigener Disarm | Öffentliche Klassifikation `instrument`; keine Behauptung über vom Plugin konsumierte Quellbytes oder Klang |
| P5 / G6 | Intro bei0, Break32, Drop48, Outro112 Beats; Named-Create plus Rename; Zeilen nach jedem Auftrag doppelt gelesen | Namen/Positionen, keine permanente Marker-ID; finaler Transport112Beats vor Close |
| G7 Save | Ein UI-Ctrl+S im bekannten eigenen Projekt; zweimal modified=false; Noten/Marker erhalten; Datei SHA a008eaa0… stabil | GUI-gestützter Save, kein MCP-Save; Reopen-Inhaltsabnahme unvollständig |

352 Top-Level-Toolaufträge, 350 akzeptierte Antworten einschließlich G0-Metadaten, 16 semantische Tool-Schreibaufträge. Das sind keine352 nativen Setter, keine350 vollständig geprüften Tools und keine vollständige Variantenabnahme. Interne Auswahl-/Pin-/Create-/Rename-Phasen bleiben in den Rohbelegen erhalten. Keine Wiedergabe, Aufnahme, persönlichen Projektaktionen oder globalen Einstellungen.

Eigene Datei: `{wave['ownTestFile']}`; SHA256 `{wave['ownTestFileSha256']}`,71500Bytes. Geprüfte b4c-Baselinequelle und alte Fehlerbelege erhalten. Vorhandener historischer TEST-Tab blieb geöffnet und inhaltlich unangetastet; nur die neue, als sauber bestätigte TEST-Kopie wurde geschlossen und exakt einmal wieder geöffnet.

## Bestätigte Treiber-/Adapterfehler und gebündelte Reparatur

1. P3 verwechselte Track-Typ `Instrument` mit Device-Typ `instrument`. Insert war nativ bestätigt, alter Versuch blieb terminal. Fehlender Erfolg wurde nicht als erneute Insert-Freigabe benutzt. Archiv der fehlerhaften Treiberbytes: {link('docs/CC53B7_P3_FAILED_DRIVER_20261019.mjs.txt')}. Aktuelle Vorlage korrigiert; exklusives Originaljournal verhindert Replay.
2. Der erste separate P3-Leser erwartete fälschlich arm=false vor Abschluss des bekannten Auswahl-Armeffekts. Dateiseitiger Vergleich bestätigte ausschließlich eigene arm:false→true; andere geprüfte Trackfelder gleich. Ursprünglich budgetierter einzelner Disarm wurde in einem separaten begrenzten Plan ausgeführt und doppelt bestätigt. Keine unbekannte Wirkung zurückgestellt.
3. Alter Host hielt nach bewusstem Close/Reopen korrekt seine alte Lifecycle-Bindung: STALE_TARGET vor nativem Dispatch. Unveränderter Guard wurde nicht gelockert. Eigener untätiger Nodehost einmal kontrolliert ersetzt; Bitwig und Extension nicht neu gestartet/gewechselt.
4. Neue Nur-Lese-Freigabeliste ließ internen `master`-Leser von `Service.track()` aus. Die innere Gate-Komposition führte zur protokollierten unsicheren Delegate-Exception. Zehnter Auftrag `bitwig_list_clips` meldete executionUnknown=true; sofortiger nativer Stopp. Bridgebeleg endet bei `op=master`, resultReceived=false. Dieser UNKNOWN bleibt historisch erhalten, auch wenn die lokale Ursache klar ist.

V2 erlaubt den bestehenden Master-Leser und setzt die reine Fähigkeitssperre **vor** den unveränderten Lifecycle-/Belegwrapper. Tatsächliche Service-Regression zunächst3PASS/3FAIL; nach Fix45/45 gezielte Fälle PASS, einschließlich bestehender30Scopefälle und9P3-Belegfälle. Vorbereitete V2: {link('scripts/cc53b7-reopen-readonly-policy-v2-20261019.mjs')} und {link('scripts/run-cc53b7-reopen-readonly-host-v2-20261019.mjs')}. Kein V2-Ausführungsplan erzeugt, V2 nicht gestartet, alter Scope nicht freigeräumt. Früherer47er-Lauf ist ein überlappender anderer Prüfstand und wird nicht hinzuaddiert.

Der erste Host-Ersetzungs-Preflight stoppte ohne Prozessmutation, weil8876 zunächst fälschlich dem Nodehost zugerechnet wurde. Tatsächlich gehört8875 dem eigenen Node und8876 der installierten Bitwig-Extension. Korrigiert:8876 muss beim exakten unveränderten Bitwigprozess bleiben. Fehlversuch und Originalplan erhalten. Kein fremder Prozess gestoppt.

## Aktueller sicherer Anschluss

- Aktueller Nur-Lese-Host PID47188 und Reopen-Scope gehalten. Nach letztem UNKNOWN keine weiteren Bitwig-RPCs, UI-Schreibaktionen, Save, Close, Neustart, Undo, Reset oder Cleanup.
- Zunächst V2 samt kontrolliertem neuen Lifecycle-Einstieg prüfen; keine Wiederholung eines vorhandenen Versuchsjournals. Eine getrennte dokumentierte Auflösung des gehaltenen Bereichs ist vor weiterem nativem Einstieg nötig. Bestehende TEST-Arbeitsfreigabe bleibt erhalten; persönliche Projekte bleiben geschützt.
- Anschließend frisch gebundene lesende Wiederöffnungsprüfung aus genau der a008-Datei: Root/Name/UUID/Build/Transport, neue eigene Spur, Slot0, vollständiges aktuelles Notenfenster, vier Marker und Polysynth getrennt doppelt lesen. Keine autoausgewählte Spur oder Context aus vorherigem Scope übernehmen.
- Direkte Arranger-Platzierung und MCP-Save bleiben Implementierungs-/Nachweisaufgaben. Die gelesene lokale öffentliche API bietet Launcher-Erstellung und Auswahlcursor; daraus keine sichere absolute Arranger-Insertion oder bestätigten Save erfinden. Keine Importdatei ersetzt diese Ziele.
- Historischen manuellen/API-Nachbarnotenvergleich auf neuer isolierter eigener Fixture durchführen, sobald der sichere native Einstieg wieder bestätigt ist. Die reine Velocity-Änderung dieser Welle erklärt den Dauerfehler nicht.

## Relevante Prüfdateien

{link('docs/CC53B7_G0_NATIVE_ACCEPTANCE_20261019.json')}; P1-, P3-, P5-, Pre-/Post-Save- und Reopen-Journale sind mit Hashes im Maschinenbeleg erfasst. {link('docs/CC53B7_REOPEN_READONLY_V2_BEFORE_20261019.log', 'Regression vor Fix')}, {link('docs/CC53B7_REOPEN_READONLY_V2_AFTER_20261019.log', 'Regression nach Fix')}. Alle Laufzeitproduktdateien409/Archiv793/13a-Fallback nach Entwicklung erneut dateiseitig geprüft, unverändert. Keine neue vollständige Produktsuite.
'''
write(summary_path,report)

# Replace obsolete current-status blocks, preserving technical sections and a
# complete pre-wave snapshot. Do not append another entire chronology.
obsolete = ['Tatsächlicher Projektzustand19.10.2026','Technischer Ausführungsblocker19.10.2026','Ausführbarer G0-Einstieg19.10.2026','Kontrollierte native Stufe19.10.2026','Host-Befehlszeilenbindung19.10.2026']
for p in [x['path'] for x in checkpoint['documents']] + [handover_path]:
    text = read(p)
    for heading in obsolete:
        text = re.sub(r'(?ms)^## '+re.escape(heading)+r'\n.*?(?=^## |\Z)','',text)
    text = re.sub(r'(?ms)^Stand19\.10\.2026\..*?^Maßgeblich:.*?\n',status+'\n',text,count=1)
    text = text.replace('Kein nativer Computerzugriff verfügbar; keine Win32-/SendKeys-Umgehung.','Installierter Sky-Computerzugriff tatsächlich genutzt; keine Win32-/SendKeys-Umgehung.')
    # If this document had no shared block, add a concise authoritative pointer.
    if summary_path not in text:
        first,sep,rest=text.partition('\n')
        text=first+'\n\n'+status+'\n'+rest
    write(p,text)

def edit(p, transform): write(p, transform(read(p)))
edit('README.md',lambda t:t.replace('Native Projektöffnung/G0 warten auf sichere UI-/TEST-Zuordnung.','Ursprüngliche eigene Öffnung/G0 und begrenzte Produktionsgruppen sind nachgewiesen; der spätere Reopen-Bereich ist gehalten.'))
edit('CAPABILITY_MATRIX.md',lambda t:t.replace('Ausstehend, G0nicht ausgeführt','Vor Close bestanden; neuer Reopen-Scope gehalten')
 .replace('| Tracks/Launcher-Clips/Noten | Fachtools und Produktionsplan implementiert | Ausstehend |','| Tracks/Launcher-Clips/Noten | Fachtools und Produktionsplan implementiert | Eine eigene Spur, ein Clip, zwei Noten und Velocity nativ doppelt bestätigt |')
 .replace('Insertion/Klassifizierung/Parameter/Klang ausstehend','Polysynth-Insertion/Klassifikation und begrenzte Parameterleser bestätigt; Klang offen')
 .replace('| Marker | Benannter Create/Readback-Workflow implementiert | Ausstehend |','| Marker | Benannter Create/Readback-Workflow implementiert | Vier benannte Marker nativ doppelt bestätigt |')
 .replace('| Projekt Save/Reopen | Guarded Actiondispatch vorhanden, spezialisierter Abschluss-/Pfadnachweis offen | Nicht nachgewiesen |','| Projekt Save/Reopen | GUI-Save geprüft; MCP-Save fehlt | GUI-Save mit modified=false und Datei-/Inhaltsnachweis; Reopen-Inhalt unvollständig |')
 .replace('docs/SCOPE_TERMINAL_20261019_TOOL_VARIANT_PLAN.json','docs/CC53B7_CURRENT_NATIVE_TOOL_MATRIX_20261019.json'))
def roadmap(t):
    return re.sub(r'(?s)(## Reihenfolge\n\n).*?(?=Stand 19\.10\.2026:)',r'\g<1>'+'''1. Gehaltenen Reopen-Bereich erhalten; keine nativen Folgeaktionen oder Cleanup nach UNKNOWN.
2. Offline korrigierten V2-Adapter samt eigenständigem kontrolliertem Lifecycle-Einstieg prüfen; alte Guardinstanz/Journale nicht zurücksetzen.
3. In separatem sicher gebundenem Nur-Lese-Scope vollständigen Reopen-Nachweis nachholen.
4. Direkte Arranger-Platzierung und verifizierbaren MCP-Save entwickeln; GUI-/Launcher-/Importnachweise getrennt führen.
5. Historischen manuellen/MCP-Nachbardauervergleich auf eigener isolierter Fixture prüfen.
6. Bestehende G0–G8-Gruppenteststrategie und langfristig191Tools/1228Varianten fortsetzen; keine pauschale Erweiterung der aktuellen nativen Freigabe.

''',t)
edit('ROADMAP.md',roadmap)
edit('TEST_BATCH_PLAN.md',lambda t:re.sub(r'(?s)(## Ausführungsvoraussetzungen\n\n).*?(?=## Ablauf)',r'\1'+'Menschliche Bereitschaft, kontrollierte Installation und ursprünglicher G0 sind tatsächlich belegt. Die konsumierten Gesamtpläne bleiben historisch executable=false und werden nicht umgeschrieben oder wiederholt. P1/P3/P5 wurden über getrennte begrenzte, belegte eigene Treiber ausgeführt. Jetzt blockiert der gehaltene Reopen-UNKNOWN, nicht eine fehlende Routinefreigabe. Neuer Einstieg erfordert separat dokumentierte sichere Lifecycle-Auflösung und frische Root-/Instanz-/Epochenbindung.\n\n',t))
edit('TEST_BATCH_RESULTS.md',lambda t:t.replace('Die aktuelle native Freigabe ist weiterhin offen.','Die aktuelle Arbeitsfreigabe bleibt bestehen; der neue Reopen-Bereich ist nach UNKNOWN gehalten.')
 .replace('## Aktuelle Ergebnisse','## Vorherige Offline-Ergebnisse (historisch; native Welle siehe oben)'))
edit('PROGRESS.md',lambda t:t.replace('## Letzte belegte Arbeit','## Frühere Offline-Arbeit vor dieser nativen Welle (historisch)')
 .replace('## Noch nicht erreicht','## Weitere Ziele: vollständiger Reopen, MCP-Save, Arranger und historische Dauerursache'))
edit('TEST_RESULTS.md',lambda t:t.replace('## Aktueller vollständiger Offline-Lauf','## Vorheriger vollständiger Offline-Lauf\n\nDie folgenden Offline-Abschnitte dokumentieren den damaligen Stand vor der oben beschriebenen echten nativen Welle. Aussagen „nicht ausgeführt“ beziehen sich auf die jeweils damalige Prüfung und ersetzen nicht die aktuellen nativen Belege.'))
def inventory(t):
    statuses={x['tool']:x['status'] for x in obj(matrix_path)['entries']}
    t=re.sub(r'(?m)^(\| \d+ \| `(bitwig_[^`]+)` \| (?:true|false) \| )NOT_TESTED( \|)$',lambda m:m[1]+statuses[m[2]]+m[3],t)
    return t.replace('64true/127false; keine native Abnahme dieses Kandidaten.','64true/127false;19begrenzte native/Runtime-Teilnachweise, keine vollständige Kandidatenabnahme.')
edit('MCP_TOOL_INVENTORY.md',inventory)
edit('BITWIG_API_LIMITATIONS.md',lambda t:t.replace('Native Computersteuerung ist nicht verfügbar; keine Win32-/SendKeys-Umgehung.','Installierter Sky-Computer-Use-Pfad wurde tatsächlich verwendet; keine Win32-/SendKeys-Umgehung.')
 .replace('Aktueller Kandidat nicht nativ abgenommen.','Aktueller Kandidat nur in den oben begrenzten nativen Gruppen teilgeprüft.')
 .replace('Eigener Save/Reopen-Inhaltsvergleich bleibt offen.','Eigener GUI-Save samt modified=false, stabilen Dateibytes und Noten/Markern vor Close ist bestätigt; vollständiger Reopen-/MCP-Save-Nachweis bleibt offen.'))
def backlog(t):
    t=re.sub(r'(?m)^\| InitialesG0 .*$', '| InitialesG0 | Bankfenster statt Paging | Ursprünglicher echter25erCollect bestanden; nach bewusstem Reopen neuer Lifecycle-Scope gehalten |',t)
    t=re.sub(r'(?m)^\| Native Freigabe .*$', '| Native Freigabe | Persönliche Bereitschaft ausdrücklich bestätigt | Arbeitsfreigabe gilt; aktueller Reopen-UNKNOWN stoppt den betroffenen Bereich |',t)
    t=re.sub(r'(?m)^\| Save/Reopen .*$', '| Save/Reopen | Eigener GUI-Save mit Datei-/Inhaltsbeleg bestätigt | MCP-Save und voller Reopen offen; neuer Adapterfehler hält den Reopen-Bereich |',t)
    if '| Reopen-Nur-Lese-Adapter |' not in t:
        t=t.replace('| Dokumentation |','| Reopen-Nur-Lese-Adapter | master fehlte; Gate innerhalb Lifecyclewrapper erzeugt UNKNOWN | V2 offline3PASS/3FAIL vor,45/45 nach Fix; nicht geladen, UNKNOWN erhalten |\n| P3-Testtreiber | Instrument/instrument verwechselt | Vorlage korrigiert; Originalbytes/terminales Journal erhalten, Insert nicht wiederholt |\n| Dokumentation |')
    return t
edit('BUG_CLUSTER_BACKLOG.md',backlog)

handover = f'''# Project

Bitwig API MCP, `{root.as_posix()}`. Aktuelle native Welle19.10.2026 auf cc53b7; langfristiges191Tool-Ziel aktiv.

# Date

19.10.2026; diese Übergabe ersetzt frühere aktuelle UI-Blockerzusammenfassungen. Frühere vollständige Dokumentfassung in docs/documentation-history/pre-native-production-wave-20261019 erhalten.

# Goal

Direkte Produktion in Bitwig über MCP priorisieren: Spuren, Instrumente, MIDI-Clips/Noten, Arranger, Marker, sicherer Save/Reopen. Keine Importdatei als Ersatz.

# Starting State

cc53b7 kontrolliert installiert, eigener Host49396 gestartet, tatsächliche TEST-Öffnung und G0 zunächst offen. Nutzer hat persönliche Arbeit selbst gesichert und den autonomen eigenen TEST-Ablauf ausdrücklich autorisiert; persönliche Projekte bleiben unveränderlich geschützt.

# Work Performed

{status}
# Changed Files

Neue begrenzte native Treiber scripts/native-cc53b7-*, Hilfssession, P3-Belegprüfer, korrigierte Nur-Lese-V2-Komposition und vorbereiteter V2-Bootstrap. Kontrollierter eigener Hostersatz mit unverändertem Projekt-/Lifecycleguard. G0-Einstieg um tatsächlich beobachteten Agenten-UI-Witness erweitert, ohne ihn als menschliche Meldung auszugeben. Hauptstatusdateien, Matrix, Ergebnisbericht und lokale Second-Brain-Pending-Dateien aktualisiert. Produktkern/Extension unverändert.

# Tools Used

PowerShell, Node26.7, Python, bestehender öffentlicher MCP-SDK über127.0.0.1:8875, echte Bitwig6.1/API25-Extension, lokale offizielle Javadocs. Installierter Computer-Use-Skill über node_repl/@oai/sky. Kein Browser, kein Sicherheits-/Audio-/MIDI-Setting geändert.

# Commands

Rein dateiseitig: `node scripts/check-controlled-native-candidate-20261019.mjs`; `node scripts/audit-cc53b7-native-wave-20261019.mjs`. Gezielte Offline-Regression: `node --test test/cc53b7-reopen-readonly-v2-20261019.test.mjs test/cc53b7-p3-recorded-classification-20261019.test.mjs checks/controlled-host-scope-20261019.test.mjs`. Vorhandene --run-/Collect-/Replace-Versuche nicht wiederholen; alle Journale sind exklusiv und historisch zu erhalten.

# Tests Performed

Echtes G0; P1/P3/P5; native Pre-/Post-Save-Doppelreads; echte UI-Save-/Close-/Reopen-Schritte. Reopen alt:1lokale Ablehnung vor nativer Ausführung. Reopen nach kontrolliertem Hostersatz:9bestätigte Leser, dann10. Toolauftrag UNKNOWN am lokalen Master-Gate. V2 offline3PASS/3FAIL vor,45/45 nach Fix. Geänderter G0-Runner24Fälle+2echte Entry-Gates PASS. Historische3952Produkttests nicht erneut ausgeführt.

# Verified Working

Eine eigene Instrumentenspur, vier Beats langer direkt erstellter Launcherclip, zwei geschriebene Noten, reine Velocity-Bearbeitung ohne gemessene Nachbarnotenänderung, Polysynth samt Klassifikation und begrenzten Parameterlesern, vier benannte Marker, eigener GUI-Save mit modified=false und stabil geänderter Datei. Alle Nachweise scope-/buildgebunden.

# Not Verified

Vollständiger nativer Reopen-Inhalt, MCP-Save, exakte Arrangerregion, Audio, gesamte191Tools/1228Varianten, Ursache des historischen Nachbardauerfehlers. 19Toolzeilen haben nur Teilnachweise, darunter eine reine Runtime-Metadatenzeile.

# Problems

Aktueller Host47188/READ_ONLY_REOPEN_V1 und nativer Reopen-Bereich gehalten. Keine weiteren RPCs oder automatisches Cleanup nach UNKNOWN. Aktuelle TEST-Datei unverändert seit Save: SHA256 `{wave['ownTestFileSha256']}`. Persönliche Projekte nicht öffnen, speichern, schließen, verwerfen oder überschreiben.

# Failed Attempts

P3-Groß-/Kleinschreibungsfehler und zu strenge erste Arm-Annahme offline geklärt; Insert nie wiederholt. Hostersatz-Preflight8876 zuerst falsch zugeordnet, vor Mutation abgewiesen und korrigiert. Nach Reopen korrekter alter Scope-Stopp; separater Nur-Lese-Host fehlte master und verpackte lokale Ablehnung als UNKNOWN. Alle Originaljournale/Belege bleiben erhalten.

# Technical Discoveries

Track-Typ `Instrument` und Device-Typ `instrument` unterscheiden. Auswahl kann ausschließlich eigene stumme Spur armen; geplanten Disarm nach allen Fokussierungen setzen und doppelt lesen. Fähigkeitssperren vor Lifecycle-/Native-Receiptwrapper setzen, sonst wird bekannte lokale Ablehnung mit einer Delegate-Ausnahme verwechselt.8875 gehört Node,8876 Bitwig. UI-Computer-Use-Verfügbarkeit vollständig prüfen: cua_repl-Ausfall beweist keinen Ausfall des getrennten installierten Sky-Skills.

# Limitations

Kein stabiler öffentlicher aktiver Projektdateipfad, keine erfundene permanente Marker-ID, Rasterindex kein vollständiger globaler NoteOn-Zeitpunkt. GUI-Save nur als solcher bestätigt. Historische UNKNOWNs werden nicht nachträglich umetikettiert. Frühere139a/Dual-Cursor-Ketten nicht wiederaufnehmen.

# TODO

Getrennt dokumentierter sicherer neuer Lifecycle-Einstieg mit offline vorbereiteter V2; gehaltene Kette nicht fortsetzen. Vollständige lesende Reopen-Abnahme nachholen. Danach tatsächliche Arranger-Platzierung/MCP-Save und kontrollierten manuellen/API-Dauervergleich lösen; weitere autorisierte Gruppen systematisch, keine pauschale191Freigabe.

# Recommended Next Steps

{link(summary_path, 'Detaillierter Ergebnisbericht mit nächstem sicheren Einstieg')}. Aktueller maschinenlesbarer Checkpoint bleibt {link(checkpoint_path)}. Keine weiteren Bitwig-/Hostaktionen für Dokumentationszwecke.
'''
write('HANDOVER.md',handover)
write(handover_path, '# Gruppenübergabe G0–G8\n\n'+status+'\n'+link('HANDOVER.md','Vollständige aktuelle Übergabe')+'\n')
write('docs/NATIVE_CONDITIONAL_RELEASE_PREFLIGHT_20261018.md','# Kontrollierte native Freigabe: aktueller Zustand\n\n'+status+'\nDie einmalige menschliche Bereitschaft ist tatsächlich vorhanden und bleibt gültig. Aktuelle native Nichtausführbarkeit folgt aus dem gehaltenen Reopen-UNKNOWN, nicht aus fehlender Routinefreigabe oder fehlender Computersteuerung. Alte Auditdateien bleiben datierte Historie.\n')
write('docs/CONTROLLED_G0_EXECUTABLE_PREPARATION_20261019.md',f'''# Kontrollierter G0-Einstieg und tatsächliche Ausführung

19.10.2026. Der bestehende Eintritt unterstützt nach24geprüften Runnerfällen sowohl echte direkte menschliche Öffnungsmeldungen als auch getrennt gekennzeichnete eigene UI-Beobachtungen. source=`AGENT_COMPUTER_USE_WINDOW_OBSERVATION` ist keine menschliche Meldung. Agentenwitness verlangt exakt beobachteten Dateidialogpfad, bestätigten Open, passenden aktiven Bitwig-Titel und ausschließlich eigene TEST-Tabs; New1, falsche App, falscher Dialogwert und unbestätigtes Öffnen werden abgewiesen. Zwei tatsächliche Default-/Negativgates bestanden.

Der echte PowerShell-Collect wurde einmal ausgeführt:25akzeptierte G0-Aufträge,50Healthsamples,77dauerhafte Journalrecords, unabhängige Wiederlesung. {link('docs/CC53B7_G0_NATIVE_ACCEPTANCE_20261019.json','Äußere tatsächliche native G0-Abnahme')}. Der reine Collector/Replayer behauptet weiterhin keine native Herkunft durch Dateikonsistenz allein. Originaler Quellenbeleg bleibt der vor Ausführung konsumierte Vorbereitungsbeleg; seine historischen Pendingflags werden nicht als jetziger Zustand gelesen.

Der ursprüngliche Einstieg/jedes existierende Journal ist verbraucht und darf nicht wiederholt werden. Nach eigenem Save/Close/Reopen ist die ursprüngliche Lifecycle-Bindung abgelaufen. Gegenwärtige Reopen-Kette bleibt gehalten; {link(summary_path,'aktueller Stand und V2-Befund')}. Keine neue Durchführung dieses ursprünglichen Collects, keine Lockerung des Guards, keine blinden Wiederholungen. Kern409/Archiv793 unverändert; weder Vollbuild noch Extensionwechsel für diese Treiberanpassung nötig.
''')

# Current brain knowledge goes to one focused note, preserving historical notes.
vault=Path('C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub')
vault_note=vault/'06_Musik/Bitwig API MCP - Native Produktion cc53b7 2026-10-19.md'
synced=False; vault_error=None
try:
    vault_note.write_bytes((handover+'\n\n'+report).encode('utf-8'))
    expected=hashlib.sha256((handover+'\n\n'+report).encode()).hexdigest()
    assert hashlib.sha256(vault_note.read_bytes()).hexdigest()==expected
    primary=vault/'06_Musik/Bitwig API MCP Handover.md'
    prior=primary.read_text(encoding='utf-8-sig')
    block=f'<!-- current-native-cc53b7:start -->\n# Aktueller Stand19.10.2026\n\nAktuelle Übergabe: [[Bitwig API MCP - Native Produktion cc53b7 2026-10-19]]. Echte native P1/P3/P5-Teilabnahme und GUI-Save; aktueller Reopen-Scope UNKNOWN/gehalten, V2 nur offline. New1 vollständig geschützt. Folgende ältere datierte Inhalte sind Historie und erteilen keine aktuellen Projekt-/Cleanuprechte.\n<!-- current-native-cc53b7:end -->\n\n'
    prior=re.sub(r'(?s)<!-- current-native-cc53b7:start -->.*?<!-- current-native-cc53b7:end -->\s*','',prior)
    primary.write_text(block+prior,encoding='utf-8')
    assert primary.read_text(encoding='utf-8').startswith(block)
    synced=True
except Exception as e:
    vault_error=type(e).__name__
brain={'timestamp':now,'currentNativeSummarySynced':synced,'allHistoricalPendingExportsSynced':False,
 'note':str(vault_note),'sha256':hashlib.sha256(vault_note.read_bytes()).hexdigest() if synced else None,
 'existingHandoverPointerUpdated':synced,'errorType':vault_error,'securityOrAclChanges':0}
dump('docs/CC53B7_SECOND_BRAIN_CURRENT_SYNC_20261019.json',brain)
for p in [x['path'] for x in checkpoint['secondBrainPendingDocuments']]:
    title={'HANDOVER.md':'Übergabe','PROGRESS.md':'Fortschritt','TEST_RESULTS.md':'Prüfungen','API_FINDINGS.md':'API-Erkenntnisse'}[Path(p).name]
    write(p,f'# Lokale Second-Brain-Referenz: {title}\n\n'+status+f'\nAktuelle konsolidierte Vault-Notiz: `{vault_note}`; Schreiben und Wiederlesung '+('bestätigt' if synced else 'nicht bestätigt')+'. Ältere historische Pending-Exporte sind damit nicht vollständig synchronisiert. '+link('docs/CC53B7_SECOND_BRAIN_CURRENT_SYNC_20261019.json','Synchronisationsnachweis')+'\n')

for state in (checkpoint,preflight):
    state.update(timestamp=now,status=wave['status'],phase='NATIVE_PRODUCTION_WAVE_REOPEN_ADAPTER_HELD',goalStatus='active',fullGoalComplete=False,
      nativeActionsAllowed=False,nativeActionsAllowedByCurrentDecision=True,userDecision='CONDITIONAL_NATIVE_RELEASE_READY_CONFIRMED',
      nativeG0Passed=False,priorNativeG0Passed=True,currentScopeHeld=True,candidateInstalled=True,candidateLoaded=True,
      loadedIdentityCurrentVerified=False,lastObservedNativeIdentityVerified=True,loadedBuildId=wave['buildId'],loadedInstanceId=wave['priorAcceptedScope']['extensionInstanceId'],
      matrix=matrix_path,matrixSha256=sha(matrix_path),counts=wave['toolMatrixCounts'],passFull=0,nativeCallsThisPhase=None,
      nativeToolRequestsThisPhase=352,semanticToolWriteRequestsThisPhase=16,personalProjectWritesPerformed=False,
      secondBrainSynced=False,secondBrainCurrentNativeSummarySynced=synced,secondBrainCurrentNativeSummaryProof='docs/CC53B7_SECOND_BRAIN_CURRENT_SYNC_20261019.json',
      currentUiActionBlocker=None,latestNativeBlocker=wave['currentHold'],pendingPersonalProjectDecision=False,
      currentOwnHost={'pid':47188,'mode':'READ_ONLY_REOPEN_V1','identityAndHttpVerified':True,'scopeHeld':True,'nativeG0Passed':False,
                      'proof':'docs/CC53B7_REOPEN_READONLY_HOST_REPLACEMENT_20261019.jsonl','doNotRestartForDocumentationUpdates':True},
      currentNativeWave={'path':'docs/CC53B7_NATIVE_PRODUCTION_WAVE_20261019.json','sha256':sha('docs/CC53B7_NATIVE_PRODUCTION_WAVE_20261019.json'),'findings':summary_path,'findingsSha256':sha(summary_path)},
      runningJournals=[{'path':'docs/CC53B7_REOPEN_READONLY_BRIDGE_20261019.ndjson','scopeHeld':True,'noFurtherNativeRequests':True}],
      currentPersonalProjectStateVerified=True,personalProjectUiStatePending=False,new1Protected=True,new1OpenObserved=False,
      previousUiBlockerResolvedByInstalledSkySkill=True,validationRunning=False,fullBuildsThisPhase=0,bitwigRestartsThisPhase=0)
    if 'currentTestTarget' in state:
        state['currentTestTarget'].update(sha256=wave['ownTestFileSha256'],controlledUiFilePathWitnessed=True,activeProjectFileExposedByControllerApi=False)
    if 'currentInstalledExtension' in state: state['currentInstalledExtension']['loadedInBitwigVerified']=True
    if 'controlledG0ExecutablePreparation' in state:
        state['controlledG0ExecutablePreparation'].update(nativeExecutionOccurred=True,nativeG0Passed=True,uiWitnessMissing=False,positiveNativeCollectExecuted=True,scope='PRIOR_SUCCESSFUL_PRE_CLOSE_G0')
    if 'controlledNativeInstallHostStage' in state:
        state['controlledNativeInstallHostStage'].update(uiProjectIdentityPending=False,stageIsHistorical=True)
    if 'nativeExecutionBlockerAudit' in state: state['nativeExecutionBlockerAudit']['historicalSupersededByActualSkyG0']=True
    if 'latestCachedRuntimeObservation' in state: state['latestCachedRuntimeObservation']['historicalSupersededByActualNativeWave']=True
    if 'musicMvp' in state:
        state['musicMvp'].update(nativeProductionPartiallyVerified=True,nativeVerifiedOwnTracks=1,nativeVerifiedOwnMidiClips=1,nativeVerifiedOwnNotes=2,
          nativeVerifiedInstrument='Polysynth',markerNativeVerified=True,nativeVerifiedOwnMarkers=4,guiAssistedSaveVerified=True,
          mcpSaveVerified=False,reopenVerified=False,arrangerTimelineVerified=False,audioVerified=False,canCreateArrangeSaveReopenVerified=False)
    state['documents']=[{'path':x['path'],'sha256':sha(x['path'])} for x in checkpoint['documents']]
    state['secondBrainPendingDocuments']=[{'path':x['path'],'sha256':sha(x['path'])} for x in checkpoint['secondBrainPendingDocuments']]
    state['handoverSha256']=sha(handover_path)
    dump(checkpoint_path if state is checkpoint else preflight_path,state)

index='docs/DOCUMENTATION_HISTORY_INDEX_20261019.md'
text=read(index)
if 'pre-native-production-wave-20261019/manifest.json' not in text:
    write(index,text+'\n\nNative Produktionswelle19.10.: vollständige vorherige aktuelle Dokumente vor Berichtigung erhalten; '+link('docs/documentation-history/pre-native-production-wave-20261019/manifest.json','Archivmanifest mit Hashes')+'.\n')
print(json.dumps({'status':wave['status'],'currentDocumentsUpdated':len(checkpoint['documents']),'currentSummaryWrittenToSecondBrain':synced,'allHistoricalPendingExportsSynced':False,'nativeActions':0},ensure_ascii=False))
