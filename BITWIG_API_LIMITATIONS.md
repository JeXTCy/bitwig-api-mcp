## 2026-11-03 — Clipinhalte, absoluter Key-Origin und Whole-Clip-Readback in API 25

Ein lokaler `javap`-Audit der installierten Bitwig-API 25 bestätigt, dass `Clip` Rasterzellen über `getStep(channel,x,y)` und Änderungs-Callbacks anbietet, dazu Rangegetter und die Einzeloperationen `duplicateContent`, `transpose` und `quantize`. Es gibt in der geprüften öffentlichen Schnittstelle keine vollständige Noten-/Eventliste, keinen Notenzähler, keine absoluten Scrolloffsets, keinen Getter für `getStepSize()` und keinen MIDI-Key-Origin-Getter. `NoteStep` liefert nur lokale x/y/channel-Werte. `NoteGridScopes` liest ein begrenztes Cursorfenster mit wiederholten stabilen Samples, kein vollständiges Clipinventar.

- `bitwig_duplicate_clip_content`: bestehende Verifikation prüft Play-/Loopwerte, Scope und Revision, aber nicht alle duplizierten Noteninhalte. Ein begrenzter Zellenscan wäre kein Vollclipnachweis; `success=false` beibehalten.
- `bitwig_set_absolute_midi_note`: `scrollToKey` und eine lokale Rasterzelle beweisen den absoluten Tonhöhenursprung nicht. Der angeforderte MIDI-Wert ist kein unabhängiger Readback; `absolutePitchIndependentlyRead=false` und `success=false` beibehalten.
- `bitwig_transform_notes` mit `transposeClip`/`quantizeClip`: API-Aufrufe haben keinen Rückgabewert; begrenzte Rasterreads decken keinen ganzen Clip ab. `VERIFICATION_UNAVAILABLE` beibehalten.
- `bitwig_configure_note_input_mpe` und `bitwig_map_note_input_aftertouch` können Setter ausführen, aber Konfiguration/Processingwirkung nicht unabhängig zurücklesen; den ausgeführten, unverifizierten Status nicht zu Erfolg hochstufen.
- `bitwig_invoke_action` bleibt generisch ohne Action-spezifische Postcondition; `executed=true` beweist den Aufruf, nicht die Wirkung.

Ein positiver nativer/Proxy-Erfolgsstatus für diese Fälle benötigt entweder eine öffentliche vollständige Inventur-/Origin-API oder einen getrennten, ausdrücklich begrenzten Produktvertrag. Diese lokalen Interfacebefunde sind keine Live-Bitwig-Abnahme.

## Arranger-Clip-Erzeugung und absolute Platzierung — API-25-Audit, Nachprüfung 2026-11-03

- Die installierten Bitwig-API-25-Javadocs beschreiben `ControllerHost.createArrangerCursorClip(int,int)` als Cursor auf den aktuell selektierten Arranger-Clip. Das ist weder Clip-Erzeugung noch eine absolute Startpositions-API. `Arranger` stellt Sichtbarkeit, Cue-Marker, Lane-Höhe und Zoom bereit; eine Methode zum Erzeugen oder Platzieren beliebiger Arranger-Clips wurde im öffentlichen API-Vertrag nicht gefunden.
- API-Nuance: `Clip.getPlayStart()` liefert einen `SettableBeatTimeValue`; `getPlayStop()` einen Beat-Time-Wert für die Clip-Länge, und `getTrack()` liefert die zugehörige Spur. Die Javadocs definieren für `getPlayStart()` aber keinen absoluten Projekt-/Arranger-Zeitursprung und keine stabile serialisierbare Clip-ID. Der aktuelle `bitwig_clip_play_range`-Pfad bindet ausschließlich Launcher-Clips. Der offizielle User Guide unterscheidet die Arranger-Sektion `Time (Position)`/`Length` von Launcher-`Start`/`Stop`, die den abzuspielenden Ausschnitt des Clip-Inhalts beschreiben. Ob `getPlayStart()` am Arranger-Cursor die absolute Arranger-Position abbildet oder setzt, ist im vorliegenden Projekt weder implementiert noch belegt.
- Das Projekt-Graph-/Notenmodell braucht für einen schreibbaren Clip stabile Identität. Der Arranger-Cursor liefert dem hier geprüften Pfad keine verifizierte Clipidentität; die vorhandene Scope-Grenze blockiert daher Arranger-Noten-Descendants/-Writes. Generische `SessionSnapshot`-Reads von `arrangerClip.*` bleiben mit `TARGET_IDENTITY_UNAVAILABLE` gesperrt. `bitwig_get_arranger_state` umgeht diesen generischen Pfad nicht: ohne `cells` fragt es nur Arranger und Transport ab; mit 1–256 expliziten Zellen ruft es separat den bestehenden `bitwig_get_notes(cursor:"arranger")`-Readback auf. Der Clip-Sample bleibt `verified=false`, `clipIdentityVerified=false`, `fullClipVerified=false` und `cursorMayFollowUiSelection=true`. `completeArrangerTimeline=false` bleibt zwingend.
- `bitwig_create_note_clip` erzeugt einen Launcher-Slot anhand Track, Scene und Länge. `bitwig_set_notes` arbeitet im gebundenen relativen Raster. `bitwig_import_midi_notes` importiert höchstens 128 einfache Noten aus SMF-Format 0/1 mit PPQ in ein bereits gebundenes relatives Launcher-/Selection-Raster; es bietet keinen absoluten Arranger-Zielbalken und meldet keinen vollständigen MIDI-Dateiimport oder absoluten Pitch-Nachweis.
- Offline-Dateiroute: der separate SongStructure-Exporter kodiert in 4/4 einen Clipstart als `(startBar - 1) * 4`; Bar 65 ergibt Beat 256. Das belegt nur die erzeugte Datei-/Exporterrepräsentation. Historische Bitwig-Importreads bestätigten Tracks und Cue-Marker, nicht vollständige Arranger-Clipstarts/-Noten oder persistente Reopen-Gleichheit.
- UI-Routen laut offiziellem aktuellen Bitwig User Guide: MIDI-/Browser-Clip kann auf eine gewünschte Timelineposition und geeignete Spur gezogen werden; Launcher-Clips können in den Arranger aufgenommen werden. Keine dieser UI-Routen wurde in diesem Audit ausgeführt oder unabhängig zurückgelesen. Sie liefern daher keine aktuelle MCP-Fähigkeit und keinen `NATIVE_PASS`.
- Belege: lokale API-25-Javadocs `ControllerHost.html`, `Arranger.html`, `Clip.html`, `Transport.html`; Quellpfade `src/legacy/midi-file-notes.mjs`, Arranger-Read-Handler und `extension/src/main/java/de/jextcy/bitwigmcp/Graph.java`; separate Exporterquelle `C:\Users\JeXTCy-Razer\SongStructure\src\main\dawprojectExporter.ts` (SHA-256 `bdc37b0a9e630881a670133c9f89d82e4126b8ef2e854e83d8b5ed8d097e00bb`). Offizielle Bedienwege: [Arranger Clips](https://www.bitwig.com/userguide/latest/arranger_clips_and_the_browser_panel/), [Browsers](https://www.bitwig.com/userguide/latest/browsers/) und [Recording Launcher Clips](https://www.bitwig.com/userguide/latest/recording_launcher_clips/).

### Play-Start-Marker und Transportposition — synthetischer Kandidat, nicht nativ bestätigt

Die lokalen API-25-Javadocs beschreiben Transport.playStartPosition als setzbaren Beat-Time-Wert für die Play-Start-Markerposition. Die neue synthetische MCP-SDK-Regression setzt den Marker per compare-and-set auf Beat 256 (Takt 65 in 4/4) und ruft danach den vorhandenen Transportpositionspfad aus einer anderen aktuellen Position auf. Sie prüft Guard-Reads, genau ein temporäres Priming-Set, einen Transport.setPosition-Aufruf, zwei unabhängige Getterpässe und einen separaten MCP-Getter. Das ist ein OFFLINE_PASS der Orchestrierung, kein Beleg für das Verhalten einer laufenden Bitwig-Instanz.

Der offizielle User Guide beschreibt eine Bedienroute, bei der Global Record und gestarteter Transport die Wiedergabe eines Launcher-Clips in den Arranger aufnehmen; wenn der Transport durch den ersten Clip oder die erste Szene startet, beginnt die Aufnahme am Play-Start-Marker. Damit ist eine spätere Testhypothese für Beat 256 dokumentiert, aber hier weder ausgeführt noch bestätigt. Es gibt weiterhin keinen unabhängigen Arranger-Clip-, Startpositions- und Noteninhalts-Readback. Keine Aufnahme oder Arranger-Fähigkeit wird aus dem synthetischen Transporttest abgeleitet. Quelle: [Recording Launcher Clips](https://www.bitwig.com/userguide/latest/recording_launcher_clips/).
### Machbarkeitsmatrix — Phase C Offline-Prüfung — 2026-11-03

| Weg | Tatsächlich unterstützte Operation | Zielspur | Absolute Startposition | Inhalts-Readback | Safety-Risiko | Ergebnis |
|---|---|---|---|---|---|---|
| `bitwig_inspect_midi_file` | Lokale SMF-Datei sicher begrenzt prüfen: Format 0/1/2 und PPQ/SMPTE inspizieren, Ereignisse und Note-Paare ausgeben. Keine Service-/DAW-Abfrage. | Keine | Keine | Nur Dateiidentität, Bytes und begrenzte SMF-Struktur; kein Bitwig-Clipinhalt. | Lokale Datei kann zwischen Reads wechseln; zwei Reads über denselben Handle sind ausdrücklich kein atomarer Dateisystemsnapshot. | Read-only-Dateiprüfung, kein Arrangementimport. |
| `bitwig_import_midi_notes` | 1–128 einfache, gepaarte Noten aus einem ausgewählten Format-0/1-PPQ-Track/Kanal in ein bereits gebundenes relatives Raster schreiben. Exakte Step-Abbildung, keine Rundung/Clamping; Tonhöhe wird auf relative Rasterzeilen abgebildet. | Bereits gebundener/gepinnter Track-Launcher-Clip oder gebundener Launcher-Selection-Clip. | Nicht unterstützt; `targetStartStep` ist ein relativer Rasterstep (0–127), kein Bar-/Beat-Offset auf der Arranger-Zeitachse. | Zwei spätere Getter-Ticks plus vollständiges Zellsample für das gebundene relative Raster; kein absoluter Pitch-, Datei-, Arrangement-, Undo- oder Persistenznachweis. | SHA/Scope/Context/Transport-Guards, vollständiges Vorab-Read aller Zielzellen und `confirm`; einzelne Setter, nicht atomar, kein Retry/automatisches Rollback. | Nützlicher relativer MIDI-Notenimport, erfüllt Takt 65 im Arranger nicht. |
| `bitwig_create_note_clip` + `bitwig_set_notes`/`bitwig_edit_notes`/`bitwig_move_clip` | Leeren Launcher-Slot an Track/Scene anlegen, Noten im gebundenen relativen Raster setzen/bearbeiten und Launcher-Slots verschieben. `move_clip` ist kein Arranger-Timeline-Move. | Explizite Launcher-Track-/Slot- bzw. Scene-Ziele. | Keine frei festgelegte Arranger-Position. | Relative Noten-/Slotwerte innerhalb der jeweiligen Handlergrenze; `move_clip` bestätigt Slot-Metadaten, nicht den gesamten internen Clipinhalt. | Schreibende Operationen benötigen Frischscope/Guards/Bestätigung; unerwartete Wirkung führt zum Stop, kein automatisches Undo. | Launcher-Workflow, kein Arranger-Clipstart bei Bar 65. |
| `bitwig_import_launcher_file` | `.mid`/`.midi` oder WAV in einen ausdrücklich leeren Launcher-Slot über `InsertionPoint.insertFile` importieren; Quellcontainer und Hash lokal prüfen. | Explizite Launcher-Spur und Scene/Slot. | Keine Arranger-Timeline-Position; der Handler zielt auf einen Launcher-Slot. | Spätere Getter und Slotinventur bestätigen neuen Inhalt, erwarteten Namen und Erhalt anderer Slot-Metadaten; nicht MIDI-/Audio-Bytes oder Klang. | Mutierend; benötigt leeren Slot, bestätigten Scope/Transport/Build/Instanz und explizites `confirm`; nicht atomar, unbekannter Ausgang stoppt ohne Retry. | Begrenzter Launcher-Dateiimport, kein Arranger-Clipimport mit unabhängig bestätigter Position/Inhalt. |
| `bitwig_get_arranger_state` + Arranger-Cursor | Ohne `cells`: strenge öffentliche Snapshotseiten für `arranger` und `transport`. Mit 1–256 expliziten `cells` zusätzlich genau ein separater `notes`-Sample am Arranger-Auswahlcursor über den vorhandenen Readback-Pfad; kein generischer Zugriff auf `arrangerClip.*`. API-25-Clipcursor könnten außerdem `getPlayStart()`/`getPlayStop()`/`getTrack()` exponieren; der aktuelle Handler liest diese Werte nicht. | Projekt-/Transportbindung plus aktuell ausgewählter Cursor, keine frei adressierbare Zielspur für Timeline-Inventur. | Der aktuelle Handler liefert keinen absoluten Clipstart-Readback; `completeArrangerTimeline=false`. Ob der Beat-Ursprung von `getPlayStart()` am Arranger-Cursor der globale Arranger-Zeitursprung ist, ist ungeprüft. | Bounded Cell-Sample kann konsistent sein, bleibt aber `verified=false`, `clipIdentityVerified=false`, `fullClipVerified=false` und `cursorMayFollowUiSelection=true`; der Handler bindet den Sample an gleiche Projekt-/Extensionidentität vor und nach dem Read und verlangt eine exakt passende, eindeutige Rückgabe jeder angeforderten Zelle. Ohne Zellangabe kein Noteninhalt. | Read-only; höchstens 256 Zellen; Bereichs- und Duplikatfehler stoppen vor Servicezugriff; Projekt-/Extensionwechsel verwirft kombinierte Daten; Getter-Unknown/Timeout stoppt ohne Retry. | Nützlicher status- und cellbezogener Sample; keine aktuelle stabile Clipidentität, absolute Positionsbestätigung oder vollständige Arranger-Timeline. |
| `ControllerHost.createArrangerCursorClip(int,int)` / `Clip` / `Application`-Actions | API-25-Javadoc: Cursor für den aktuell selektierten Arranger-Clip; `Clip.getPlayStart()` ist ein settable Beat-Time-Wert, `getPlayStop()` ein Längenwert und `getTrack()` gibt die besitzende Spur zurück. `Application.getActions()`/`Action.invoke()` bleiben allgemeine Aktionsmechanismen; keine konkrete Action-ID für MIDI-Import plus Track-/Zeitkoordinaten wurde verifiziert. | Aktuell ausgewählter Clip; Parent-Track kann über `getTrack()` abgefragt werden. Eine stabile serialisierbare Clip-ID wurde nicht gefunden. | Der Javadoc-Ursprung von `getPlayStart()` ist nicht als absoluter Arranger-Timeline-Beat festgelegt. Cursor-Erzeugung selbst erzeugt/verschiebt keinen Clip; aktueller Graph blockiert `arrangerClip.*`-Descendants. | Kein gegenwärtig implementierter unabhängiger Track-/Timeline-/Clipinhalt-Readback. Eine Clip-Selection kann der UI folgen. | Ein Setter auf einem nicht stabil gebundenen Arranger-Cursor könnte die falsche Auswahl ändern; Action-IDs/Effekte dürfen nicht geraten oder als bestätigt gelten. | Kandidat für ein separat zu prüfendes API-Readback, aber kein belegter MCP-Weg zum Erzeugen und unabhängig Verifizieren eines Bar-65-Clips. |
| Manuelles GUI-Drag aus Browser/Datei-Explorer | Aktueller Bitwig User Guide: MIDI-Dateien und DAWPROJECT-Dateien sind Browserformate; Clips können auf gewünschte Timelineposition und passenden Track gezogen werden. | Vom Nutzer im GUI gewählter Track. | Manuell auswählbar. | GUI kann Track/Position/Clip sichtbar machen; in dieser Offlineprüfung gab es keinen unabhängigen MCP- oder Projektdatei-Readback. | Direkte DAW-Mutation; nur isolierte TEST-Kopie und frische Freigabe, nicht in `Fallout Theme`, `New 1` oder privaten Projekten. | Dokumentierter manueller Kandidat, nicht implementiert oder live getestet. |
| Launcher-Aufnahme in den Arranger | Global Record + aktiver Transport + Launcher-Clips/Szenen triggern; startet der Transport mit dem ersten Clip, beginnt die Aufnahme am Play Start Marker. | Jeweilige record-arm/Launcher-Spuren. | Über Marker/Transport manuell beeinflussbar, aber kein deterministischer MCP-Zielbar-Contract. | Aufnahme ist editierbar; aktueller MCP-Arranger-Readback belegt Track/Start/Noten nicht vollständig. | Arrangement-Write und mögliche Leerclips; Track-Record-Arming muss passend gesetzt sein. | Möglicher manueller Performance-Workflow, keine bestätigte exakte MCP-Platzierung. |
| DAWPROJECT-Austauschdatei | Externer SongStructure-Exporter schreibt zeitplatzierte Clips/Noten in Beats. Er berechnet `(startBar - 1) * 4`; in 4/4 entspricht Bar 65 Beat 256. Bitwig listet DAWPROJECT als unterstütztes Browserformat. Im aktuellen aktiven `src` ist kein integriertes DAWproject-Importwerkzeug vorhanden; ein früherer Importkandidat verweist auf ein fehlendes Modul und wurde nicht ausgeführt. | Im Exportprojekt kodierte Spur. | In der Datei kodierbar; Importwirkung in Bitwig nicht verifiziert. | Exportdatei kann unabhängig geparst werden; das bestätigt nicht, dass Bitwig Track, Position, Dauer und Noten beim Import übernimmt. | Import kann mehrere Projektobjekte anlegen; nur in einer frischen isolierten TEST-Kopie prüfen. | Getrennter Dateiaustauschweg, kein aktueller integrierter MCP-Erfolg. |

**Fazit:** Kein vorhandener MCP-Pfad erzeugt einen Arranger-Clip auf einer benannten Spur an Bar 65 und bestätigt danach Track, absolute Position, Länge und Noten unabhängig. `Clip.getPlayStart()` ist ein möglicher API-25-Probeweg, aber sein absoluter Arranger-Zeitursprung und seine Wirkung am selektierten Arranger-Cursor sind nicht belegt; der aktuelle MCP verdrahtet ihn nur in den Launcher-Clip-Play-Range-Pfad. Konkreter späterer Nachweis: aus der vorhandenen DAWPROJECT-Quelle genau eine Spur und einen 16-Takt-Clip bei Beat 256 vorbereiten, in eine frische isolierte TEST-Projektkopie importieren und Clipposition/Noten anschließend separat über Bitwig-Oberfläche und einen unabhängig geparsten Projekt-Readback vergleichen. Vor einem möglichen MCP-Setter zuerst die Cursorbindung und API-Werte read-only untersuchen. Erst danach wäre zu entscheiden, ob ein neues MCP-Readback fachlich und über die öffentliche API tragfähig ist.

API-25-Referenzen: `ControllerHost.html#createArrangerCursorClip(int,int)`, `Clip.html#getPlayStart()`, `Clip.html#getPlayStop()`, `Clip.html#getTrack()`, `SettableBeatTimeValue.html`, `Application.html#getActions()` und `Action.html#invoke()` unter `C:\Program Files\Bitwig Studio\resources\doc\control-surface\api`. Offizielle Bedienhinweise: [Arranger-Clip Inspector: Time (Position)](https://www.bitwig.com/userguide/latest/the_inspector_panel_on_arranger_clips/), [Launcher Start/Stop](https://www.bitwig.com/userguide/latest/acquiring_and_working_with_launcher_clips/), [Arranger Clips](https://www.bitwig.com/userguide/latest/arranger_clips_and_the_browser_panel/), [Browsers](https://www.bitwig.com/userguide/latest/browsers/), [Launcher-Aufnahme in den Arranger](https://www.bitwig.com/userguide/latest/recording_launcher_clips/) und [DAWPROJECT-FAQ](https://www.bitwig.com/support/technical_support/dawproject-file-format-faqs-62/). Die UI-Quellen beschreiben Bediensemantik und unterstützte Formate; sie belegen keine native Ausführung oder eine API-Zuordnung des `Clip.getPlayStart()`-Werts zur Arranger-Position.

## Aktueller Recovery- und Native-Stand — 2026-11-02

**Gesamtziel weiterhin aktiv und unvollständig.** Der originale Full192-Hauptserver und die installierte Extension verwenden Build `8e1363d5127f770a850ee6c5377c6dc1da2c0917dbcadd47926fd3fa767e17a6`, API 25 / Bitwig 6.1. Source-Seal und 192 eindeutige Runtime-Tools sind bestätigt. Legacy- und v2-Writer-Recovery erhalten das ursprüngliche Ledger; Start/Stop/Restart haben einen kontrollierten lokalen IPC-Weg.

Die korrigierte Live-Scope-Probe, einmalige TEST-Admission und Trackinventur bestanden. Der folgende einzelne Create-Track-Versuch erzeugte wegen des fehlenden Inspect-Ausführungsreceipts einen **permanenten GLOBAL_UNKNOWN bei Ledger Sequence 52**. Keine weiteren nativen MCP-Aufrufe, Retries, Rollbacks, neue Admission oder Resets. Die ursprünglichen 859 Ledgerbytes und der Marker bleiben unverändert; der UNKNOWN ist append-only erhalten. Keine zusätzliche Spur beobachtet, kein bestätigter Instrumenten-/MIDI-/Parameter-/Persistenz-/Playback-Erfolg.

Ausführliche Übergabe: [FULL192_RECOVERY_HANDOVER_20261102.md](docs/FULL192_RECOVERY_HANDOVER_20261102.md). Vollständiger Anforderungsabgleich: [FULL192_REQUIREMENTS_AUDIT_20261102.md](docs/FULL192_REQUIREMENTS_AUDIT_20261102.md). Eine Änderung der permanenten UNKNOWN-Semantik ist [nur als Entscheidungsvorlage](docs/FULL192_UNKNOWN_REVIEW_PROPOSAL_20261102.md) beschrieben und nicht freigegeben oder implementiert.
API25 stellt für Clip.scrollToKey keinen unabhängigen Getter des absoluten Notenrasterursprungs bereit. `absolutePitchContractMatched` und `localCellReadbackVerified` dürfen daher keinen absoluten Pitch-Erfolg behaupten; `absolutePitchIndependentlyRead=false` bleibt maßgeblich. Der aktuelle Inspect-Fehler ist eine Implementierungs-/Receiptlücke, keine behauptete Bitwig-API-Grenze. Der eigene Scope-Lesepfad liest tatsächlich genau einen öffentlichen StringValue-Getter; normale Graph.value-Kontextreads bleiben unverändert. Ein nicht angewendeter Inspect-Korrekturvorschlag ersetzt weder einen Fullbuild noch einen nativen Nachweis oder eine UNKNOWN-Aufklärung.
## Scroll-Navigation Safety-Abnahme — 2026-10-30 19:42 CET

- API-25-Getterproben sind in den Offline-Tests nur dann vertrauenswürdig, wenn ihr Receipt genau einen zurückgekehrten öffentlichen StringValue.get() ohne ungetrackte Effekte belegt.
- Die MCP-/Safety-Regression unterscheidet get_notes ohne Navigation von get_notes.navigate. Nicht navigierender Sample-Read ist bekannt nicht-mutierend (executed=false); die optionale Scrollnavigation bleibt eine Mutation und wird nach normalem Return als known-executed/unverified behandelt.
- Clip.scrollToKey(42) hat weiterhin keinen unabhängigen absoluten Key-Origin-Getter. Die öffentliche API-Grenze wird nicht durch lokale Rasterproben aufgehoben; das Tool antwortet mit VERIFICATION_UNAVAILABLE, ohne Retry, und der Ledger quarantänisiert den betroffenen Scope.
- Offline-Suite 29/29 PASS. Keine native API- oder Bitwig-Abnahme; Maschinenbeleg: builds/main-full192-scrollToKey-safety-offline-20261030T1842Z.json.

## Historischer Laufzeitstatus — 2026-10-30 19:31 CET

- Der aktuelle Neustartversuch scheitert vor dem Bitwig-Handshake am vorhandenen Ledger-Writer-Lock (WRITER_LOCKED). Deshalb gibt es in diesem Schritt keine aktuelle Bitwig-API- oder Noten-Readback-Aussage.
- Die bereits dokumentierte API-25-Grenze für Clip.scrollToKey(int) bleibt unverändert: normaler Return attestiert den dokumentierten Navigationsaufruf, aber ein unabhängiger absoluter Key-Origin-Getter fehlt. Diese Tatsache darf nicht mit der aktuellen Writer-Lock-Blockade oder mit Live-Verifikation vermischt werden.
- Kein nativer MIDI-/Instrument-/Parameterhandler wurde gesendet. Maschinenbeleg: builds/main-full192-start-blocked-20261030T1831Z.json.

## API-25-Note-Raster-Ursprungsgrenze — Audit 2026-10-30

- Der installierte API-25-Vertrag sagt, dass `Clip.scrollToKey(42)` den Key auf `y=0` legt; die Methode ist `void`. Ein normaler Return ist ein dokumentierter Aufrufbeleg, kein unabhängiger Readback des absoluten Key-Origins.
- `Clip.getStep(channel,x,y)`, `NoteStep.x()/y()` und Note-Grid-Callbacks liefern lokale Rasterkoordinaten. Ein unabhängiger Getter für den absoluten Key-Origin oder globalen Step-Offset wurde nicht gefunden.
- Daher `absoluteCoordinatesVerified=false` beibehalten. Bei `scrollToKey` normalem Return bekannte Ausführung melden; bei Ausnahme nach möglicher Wirkung UNKNOWN, keine Wiederholung. Unabhängigen Pitch nur über eine separate vertrauenswürdige Bitwig-Anzeige oder einen API-Getter behaupten.
- Die aktuelle Source unterscheidet jetzt `keyOriginAttestedByDocumentedScrollCall` von `keyOriginIndependentlyRead=false`. `absolutePitchContractMatched` beschreibt den dokumentierten `scrollToKey`-Vertrag plus lokalen Zellen-Readback; `absolutePitchIndependentlyRead=false` bleibt ausdrücklich bestehen. Zwei NoteStep-Getter-Samples sind kein unabhängiger Pitch-Getter.
- `NoteGridScopesTest` bestätigt offline den normalen `scrollToKey(42)`-Return, UNKNOWN nach Throw-after-effect, spätere lokale Getterpässe und dass `verified` nicht zu absoluter Koordinatenverifikation hochgestuft wird. Zusammen mit `GraphTest` und `NotesTest` im API-25-Public-Mock-Lauf PASS; keine native Bitwig-Abnahme.
- Der API-/Codeaudit ist keine native Full192-Musikworkflow-Abnahme. Maschinenbeleg und Safety-Gate: `builds/main-full192-restart-blocked-20261030T1517Z.json`.
# Bitwig-API- und Produktgrenzen

## API-25-Musikworkflow-Audit — 2026-10-30

Die lokal installierte Bitwig-6.1-API-Dokumentation und der c3e76-Handlercode belegen folgende Bausteine; das ist API-/Implementierungsunterstützung, noch kein Live-Nachweis:

- Instrumentenspur: `Application.createInstrumentTrack(int)`; `bitwig_create_track` liest Typ und neue ID unabhängig zurück.
- Polymer/Polysynth: `InsertionPoint.insertBitwigDevice(UUID)` oder `insertFile(String)`; `bitwig_insert_device` verlangt eine tatsächlich bekannte Quelle und prüft Gerätename/Anhang anschließend separat.
- Launcher-Clip: `ClipLauncherSlot.createEmptyClip(int lengthInBeats)`; vier Takte in 4/4 sind 16 Beats. Einen leeren Slot vorab bestätigen.
- MIDI: `Clip.setStep/getStep`, `NoteStep.setVelocity/setDuration` und `Clip.scrollToKey(int)` sind dokumentiert. c3e76 ergänzt `bitwig_set_absolute_midi_note`; der Getter prüft NoteOn, Velocity und Dauer, aber der absolute Pitch braucht zusätzlich die klar beschriftete Bitwig-Notenansicht einschließlich Oktave.
- Parameter: `bitwig_list_device_parameters` und `bitwig_set_parameter`; tatsächliche Device-/Parameter-ID und angezeigten Vorwert zuerst lesen, danach separat rücklesen. Normalisierte Werte belegen allein keine Hz-Einheit.
- Tempo/Taktart/Playback: `bitwig_transport` kann Tempo und Transport steuern; `bitwig_set_time_signature` setzt 4/4. API-Inventar belegt keine globale Tonart-/Key-Signature-Methode; Fis-Moll daher über Pattern/Noten ausdrücken, keine globale Eigenschaft behaupten.
- Projekt-Save/Open: weder vorhandene MCP-Tools noch die installierte API bieten eine Projektdatei-Save/Open-Methode. Save/Reopen muss für den isolierten Test über die Bitwig-GUI erfolgen und nach Wiederöffnung Track, Gerät, Clip, Noten und Parameter unabhängig vergleichen.

Die angeforderte Projektkopie `MCP TEST Full191 Music Workflow` existiert bereits mit Auto-Backups (zuletzt 50.330 Byte am 2026-10-29). Sie darf nicht überschrieben werden. Ein neuer Lauf nutzt den geprüften freien Ordner `MCP TEST Full191 Music Workflow c3e76 2026-10-30`; den exakten Projekttitel beim Speichern beibehalten, wenn Bitwig Titel und Speicherpfad getrennt annimmt.

## Full191 Selection-Fehler — Befund 2026-10-29 16:17 UTC

Der letzte persistierte Auswahlfehler ist logs/audit.jsonl:3572 vom 2026-10-29 14:04:16.753 UTC: bitwig_get_track_selection, GUARD_READ_UNKNOWN, TRACK_SELECTION_CALLBACKS, preconditionReadUnknown=true, callbackRefreshMode=ifMissing und nativeReceiptError=OTHER. Der zugehörige Runtime-Readback weist 27 Bridge-Sends, 27 Receipts, 0 Bridge-Ausnahmen und genau einen Guard-Unknown aus; ein allgemeiner Bridge-Transportausfall ist damit für diesen Aufruf nicht gestützt.

Der Stage EDITOR_OBSERVER_REGISTRATION tritt im Code beim Aufruf von Channel.addIsSelectedInEditorObserver auf. Die aktuelle 1dc78c-Offlineregression injiziert dort eine Exception und verfolgt den Fehler bis SelectionWindow.result(). Das grenzt den betroffenen Wrapperpfad ein, beweist aber nicht, ob Bitwig selbst oder die Instrumentierung ausgelöst hat; die ursprüngliche Ausnahmeklasse und Nachricht wurden nicht gespeichert. Die Quarantäne bleibt aktiv; keine Wiederholung im alten UNKNOWN-Scope.

<!-- project-save-staged-current:start -->
## Aktuell: A1 geprüft, Inhaltsvergleich für späteren Reopen vorbereitet

19.10.:73bestehende A1-Regressionsfälle und46neue Vergleichsfälle bestanden. Finaler gezielter Lauf53/53PASS enthält7Receipt-Wiederholungen; kein neuer Produktvollbuild. Rein offline vergleichen zwei Beobachtungen je Phase eigene Clips, sämtliche gelieferte Notenfelder, Marker und Dateiwerte. Unsichere/teilweise/widersprüchliche Daten werden abgewiesen; Herkunft, vollständige Notenabdeckung, MCP-Save und Reopen bleiben ausdrücklich unbestätigt. Alter cc53b7-Beleg nur als Replay geprüft. A13520Dateien/115Quellbindungen, neuerer cbaa0e3537Dateien/13Rootbindungen, installierte Extension und9historische Journale unverändert nachgelesen. Keine Kandidatenbindung geändert.

Konkrete A1-Übergangsentscheidung weiterhin ausstehend; der aktuelle menschliche Folgeauftrag bestätigt diese Grenze. Alter Reopen-Scope gehalten, Goalstatus weiterhin blocked, zugleich neuer unabhängiger Offlinefortschritt dokumentiert.0nativeRPC/UI-/Prozessaktionen. New1/persönliche Projekte geschützt.19PARTIAL/172NOT_TESTED/0FULL und191Tool-Ziel bleiben unverändert; kein Gesamtabschluss. Post-Reopen-Collector noch nicht implementiert, Anforderungen allein erlauben keine Ausführung.

[Aktuelle Übergabe](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/docs/A1_CONTINUATION_OFFLINE_HANDOVER_20261019.md); [Prüfbeleg](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/docs/A1_CONTINUATION_OFFLINE_VERIFIED_20261019.json); [Reopen-Anforderungen](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/docs/A1_SAVE_REOPEN_CONTENT_REQUIREMENTS_20261019.json).
<!-- project-save-staged-current:end -->

Stand 19.10.2026: **echte native Teilabnahme auf cc53b7**. G0 wurde mit 25 tatsächlichen Aufträgen bestanden. In genau einer eigenen TEST-Kopie wurden eine Instrumentenspur, ein MIDI-Launcherclip, zwei Noten, eine reine Velocity-Änderung, Polysynth und vier benannte Songmarker direkt per MCP bestätigt. 16 semantische Tool-Schreibaufträge; unabhängige Doppelreadbacks, keine persönlichen Projektaktionen. Die Audioengine dieser TEST-Kopie blieb inaktiv.

Eigener Save über Bitwigs UI ist mit zweimal `project.isModified=false`, unveränderten Noten/Markern und stabil geänderter Datei bestätigt. Das ist **kein MCP-Save-Nachweis**. Reopen wurde über den exakten Dateidialog beobachtet; die vollständige native Inhaltsprüfung stoppte beim neuen Nur-Lese-Host mit UNKNOWN. Aktueller Host PID47188 und dieser Bereich bleiben gehalten; keine weiteren nativen RPCs oder Cleanup-Aktionen nach dem UNKNOWN. V2 ist offline korrigiert und getestet, nicht geladen.

Aktuelle Matrix: **19 PASS_PARTIAL, 172 NOT_TESTED, 0 FULL**, 1228 finite Varianten. Capability-Metadaten zählen nur als Runtime-Teilnachweis (`verified=false` auf Toolebene). Der bestätigte Reopen-Adapterfehler ist separat ausgewiesen und macht frühere erfolgreiche Clip-Leser nicht rückwirkend ungetestet. Beatgenaue Arranger-Platzierung, vollständiger Reopen, MCP-Save, Audio und die historische Nachbardauerursache bleiben offen. Gesamtziel nicht abgeschlossen.

Maßgeblich: [nativer Ergebnisbericht](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/docs/CC53B7_NATIVE_PRODUCTION_WAVE_20261019.md), [aktueller Checkpoint](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json), [aktuelle native Matrix](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/docs/CC53B7_CURRENT_NATIVE_TOOL_MATRIX_20261019.json). Kandidat/Extension cc53b7 und Archiv SHA256 `2c075c66dc0b3d75942371c7a2aaf93a8a080426c2b99de397dc78cfa8ba896b` bleiben unverändert. Der vorherige Produktlauf mit 3952/3952 Tests wurde nicht wiederholt; kein neuer Vollbuild oder Bitwig-Neustart.

„New 1“ und persönliche Projekte bleiben vollständig geschützt. Sichtbar waren nur zwei eigene TEST-Tabs. Die installierte Computer-Use-Skillroute über `@oai/sky` war tatsächlich verfügbar; frühere pauschale UI-Blockermeldungen sind dadurch überholt und bleiben ausschließlich historische Belege.


Offizielle lokal installierte Bitwig-Controller-Javadocs und tatsächlicher Java-/Node-Code sind maßgeblich. Keine Klassen/Methoden/Einheiten aus dem Bedarf erfinden; keine Vendor-API-Massenkopien veröffentlichen.

- Controller-API, eigener MCP/HTTP-Server, WigAI und Browser-NanoDAW sind verschiedene Oberflächen. Eine Fähigkeit überträgt sich nicht automatisch.
- Launcher-/Selectioncursor und Clipplayrange beweisen keine globale Arrangerposition. Der aktuelle Plan hat keinen bestätigten beatadressierten Region-Platzierungsweg.
- NoteStep.x() liefert einen Rasterindex. Ohne exakten Onsetgetter keine originalen globalen Start-/Endwerte aus step×grid ableiten.
- Notendauerabweichung beim historischen Humanize ist beobachtet, ihre Kollisions-/Implementierungsursache ungeklärt.
- Öffentliche Save-Actions können Dialoge öffnen; Rückkehr aus invoke ist kein Saveabschluss. Projektname oder isModified=false allein beweisen keinen eigenen Dateipfad oder persistierten Inhalt. Eigener GUI-Save samt modified=false, stabilen Dateibytes und Noten/Markern vor Close ist bestätigt; vollständiger Reopen-/MCP-Save-Nachweis bleibt offen.
- Normalisierte Werte sind nicht dB/Hz; getRaw hat keine universelle natürliche Einheit. Display-/Mappingbeleg getrennt prüfen.
- Quelle/Dateiendung/SHA beweist keine Geräteklassifizierung, geladenen Bytes, Abhängigkeiten, Parameter oder Klang.
- MIDI-InspektionFormat2/SMPTE ist keine Importunterstützung. Eigener Import verwendet explizites relatives Raster, FensterexportSMF0/960PPQ; ReferenzbrowserSMF1/480PPQ hat andere Semantik. Kein allgemeiner Superset-PASS.
- ControllerHost.load gehört zu Controller-Skripten, nicht zu Projektdateiöffnung. Keine undokumentierte Öffnen-/Speichern-Methode erfinden.
- Globale Undo-/Clipboard-/Fokusaktionen haben keinen implizit bekannten eigenen Zielscope. Kein automatisches Undo oder Cleanup nach UNKNOWN.
- Installierter Sky-Computer-Use-Pfad wurde tatsächlich verwendet; keine Win32-/SendKeys-Umgehung.

Belege: [docs/PROJECT_PERSISTENCE_API_FINDINGS_20261018.md](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/docs/PROJECT_PERSISTENCE_API_FINDINGS_20261018.md), [docs/DURATION_EXACT_ONSET_API_EVIDENCE_20261018.json](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/docs/DURATION_EXACT_ONSET_API_EVIDENCE_20261018.json), [docs/REFERENCE_MIDI_TARGET_BOUNDARIES_20261019.md](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/docs/REFERENCE_MIDI_TARGET_BOUNDARIES_20261019.md). Aktueller Kandidat nur in den oben begrenzten nativen Gruppen teilgeprüft.

## Arranger-Clip-Platzierung im aktuellen OpenCode-Router (21.10.2026)

Der isolierte Vier-Werkzeug-Router stellt für den 191er-Katalog keine Arranger-Clip-Erzeugungs- oder Platzierungsfunktion bereit. `bitwig_get_arranger_state` ist ein Reader. `bitwig_create_note_clip`, `bitwig_set_notes` und `bitwig_edit_notes` sind Launcher-/Track-/Selection-Funktionen; `bitwig_move_clip` verschiebt Launcher-Slots. `bitwig_get_notes` kann den öffentlichen Arranger-Auswahlcursor lesen, weist dabei aber keine stabile Clipidentität aus. `extension/src/main/java/de/jextcy/bitwigmcp/Graph.java` verweigert `arrangerClip.*`-Writes mit `TARGET_IDENTITY_UNAVAILABLE`.

Die dateiseitig installierte Version ist Bitwig Studio 6.1.0.22652. `javap` auf der installierten `bitwig.jar` (Controller API 25, entsprechend dem aktuellen Extension-Capability-Eintrag) zeigt in `Arranger` und `TimelineEditor` keine Arranger-Clip-Erzeugungsmethode; `Project` listet Szenenfunktionen, keine Timeline-Clip-Erzeugung. `ObjectProxy` bietet `exists()` und `createEqualsValue`, aber keinen stabilen Clip-Identifier. Zwar stellt `Application.getActions()` generische Actions bereit und der Katalog enthält `bitwig_list_actions`/`bitwig_invoke_action`; der invoke-Vertrag markiert Arrangementplatzierung und Actioneffekt ausdrücklich als nicht verifiziert. Das ist eine Prüfung der öffentlichen API-Klassen und Quellverträge, kein Live-/Bitwig-Runtime-Readback.

Ergänzende Kontrolle: `ControllerHost.createArrangerCursorClip(int,int)` ist vorhanden und wird in der Extension als `arrangerClip`-Cursor registriert. Sie liefert ein `Clip`-Cursorobjekt für die Arranger-Auswahl; `Clip` enthält keinen `createEmptyClip`- oder Timeline-Platzierungsaufruf. Damit ist die zuvor geprüfte fehlende Platzierungsfunktion präziser eingegrenzt: Die öffentliche Cursorfactory existiert, erzeugt aber selbst keinen Arrangerclip und stellt keine stabile Identität für einen neuen Zielclip bereit. Lokaler Quellbeleg: `extension/src/main/java/de/jextcy/bitwigmcp/Extension.java` und `Graph.java`; installierter API-Beleg: `javap` von `ControllerHost`, `Clip`, `Arranger`, `TimelineEditor`, `CursorTrack` und `Project` aus der installierten `bitwig.jar`.

Launcher-/Cursor-/Loop-/Transportpositionen dürfen nicht als Arrangement-Clip-Platzierung ausgegeben werden. Für den vollständigen Musikworkflow braucht es einen stabil adressierbaren, öffentlich unterstützten Timeline-Clip-Weg samt unabhängigem Arranger-Readback oder eine klar belegte alternative Bitwig-API. Bis dahin bleibt die Arranger-Anforderung offen.

## OpenCode Backendfortschritt (22.10.2026)

Der neue Router kann den 191er Handlerkandidaten unter `drafts/launcher-four-note-post-runtime-20261021/candidate-node.mjs` binden und prüft dessen MCP-Katalog exakt. Der echte OpenCode-Modelllauf führte nur `bitwig_search_tools` aus; das Werkzeug durchsucht die lokale Registrierung und meldet `dawConnectionVerified=false`. Es fand keine Bitwig-Kommunikation statt.

Der native Musikworkflow bleibt wegen fehlender aktueller Scope-/Freigabe- und Lifecyclebindung offen. Die Arranger-Lücke bleibt unverändert: derzeit kein originaler Vertrag oder nachgewiesener öffentlicher Handler für Arranger-Clip-Erzeugung/-Platzierung. Der Launcher-MIDI-Clip belegt diese Funktion nicht. Details und der vorbereitete native Ablauf stehen in `drafts/opencode-dynamic-tool-router-20261021/STDIO_RUNTIME.md` und `PRODUCTION_WORKFLOW_REVIEW.md`.

## Historie und Pflege

[Vollständige vorherige Fassungen und Hashes](C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/docs/DOCUMENTATION_HISTORY_INDEX_20261019.md). Frühere Fachbelege bleiben unverändert in docs/ und eingefrorenen builds/. Aktive Dateien nach ihrem Zweck aktualisieren; keine neuen vollständigen Statuschroniken an alle Dateien anhängen. Neue Ergebnisse im Checkpoint und einem passenden Fachbeleg erfassen, dann nur betroffene aktuelle Zusammenfassungen ändern.

## Arranger-Alternativen, geprüft am 22.10.2026

Die promovierte volle MCP-Discovery bestätigt: `bitwig_get_arranger_state` ist ein Read; `bitwig_get_arranger_loop` und `bitwig_set_arranger_loop` kontrollieren die Loopregion; `bitwig_move_clip` verschiebt Launcher-Clips. Ein direkter Arranger-Clip-Erzeugungs-/Platzierungsvertrag fehlt. Kein Loop- oder Launcherstatus darf als Arrangementclip ausgegeben werden.

Die offizielle [Bitwig-Anleitung zu den zwei Sequencern](https://www.bitwig.com/userguide/latest/one_daw_two_sequencers/) dokumentiert, dass Launcher-Ausgabe in den Arranger aufgenommen werden kann. Das ist eine mögliche alternative Aufnahmefolge, verlangt aber Wiedergabe/Aufnahme und verifiziert noch keine frei gewählte feste Clipidentität/-position. Die offizielle [Arranger-Clip-Anleitung](https://www.bitwig.com/userguide/latest/arranger_clips_and_the_browser_panel/) dokumentiert Drag-and-drop eines Browser-Note-Clips auf eine gewünschte Timelineposition. Das ist ein GUI-Weg, kein vorhandener MCP- oder Modell-Dispatch. Beide Wege bleiben getrennte, ungetestete Nativeprüfungen mit eigener Scope-/Aktionsfreigabe und unabhängigen Reads.

Der 191er-Katalog enthält außerdem keinen Projekt-Speichern-/Wiederöffnen-Contract. Persistenz muss separat über einen frischen TEST-Dateipfad und tatsächliches Schließen/Neueröffnen geprüft werden. Aktueller Plan: `drafts/opencode-dynamic-tool-router-20261021/PRODUCTION_WORKFLOW_REVIEW.md`.

## OpenCode Backendstand 22.10.2026

Der Router kann `src/opencode-full191-backend.mjs` mit allen 191 Originalverträgen laden und exakt prüfen. MiniMax-Free über den normalen OpenCode-CLI-Weg rief den echten lokalen `bitwig_search_tools` Handler auf. `REGISTRY_PAGE_VERIFIED`, `executed=false` und `dawConnectionVerified=false` bedeuten nur Registrymetadaten.

Der neue Offline-Integrationstest verwendet den echten `createService()` und Handler, aber eine inert gehaltene Bridge. Aktueller Listener 8876 nur passiv erkannt; kein Portkontakt, keine Projekt-/Build-/Scopeprüfung und kein nativer Read/Write. Produktiver Live-Lifecycleprovider und frische direkte Freigabe fehlen.

Die Arranger-Clip-Platzierung hat weiterhin keinen belegten Originalvertrag. Save/Reopen hat keinen MCP-Vertrag und braucht eine eigene persistente Prüfung.

## 22.10.2026, 00:56 Europe/Berlin — Routerkatalog-Abgleich und Laufzeitstatus

OpenCode-/Routerarbeit dieses Laufs war vollständig offline. Arranger-Clip-Anlage und -Platzierung bleiben durch den dokumentierten öffentlichen API-Vertrag begrenzt; es wurde kein alternativer UI-/Importpfad ausgeführt. Der neue 191er Katalog-/Servicebeleg ändert nichts an dieser API-Grenze und enthält keinen Arranger- oder Persistenznachweis. Für jede Alternative bleibt unabhängige Bitwig-Rücklesung erforderlich.

## 22.10.2026 — MIDI-Note-Position innerhalb des Rasters

Der echte Handler `bitwig_transform_notes` bietet `moveStep` mit `dx/dy`; der Routerworkflow erlaubt diese Aktion nur mit vollständig unabhängigem Readback der Quell- und Zielzellen. `dy` wird im Verifier als relative Pitch-Koordinate auf dem Raster verwendet. Die Offline-Mocks belegen den Vergleichspfad, jedoch weder die Bitwig-seitige Semiton-Skalierung noch reale Ausführung, Rundung, Clipbindung oder Persistenz. `transposeClip` und nicht abgedeckte Transformationen bleiben gesperrt.

## 22.10.2026 — Arranger-Clip-Platzierung und öffentliche Alternativen

Die 191 Originalwerkzeuge enthalten keinen direkten Arranger-Clip-Create/Place-Vertrag; `bitwig_copy_clip`/`bitwig_move_clip` sind ausdrücklich Launcher-Slot-Operationen. Die vorhandenen allgemeinen `bitwig_list_actions`/`bitwig_invoke_action` können konkrete Application-Actions dynamisch lesen/aufrufen, aber der Invoke-Handler bestätigt weder den Actioneffekt noch eine Arrangerplatzierung. `bitwig_get_arranger_state` bietet einen Readbackkandidaten, dessen Abdeckung für konkrete Clips vor einer Abnahme geprüft werden muss.

Bitwigs aktuelle offizielle Benutzeranleitung nennt UI-Einfügen aus Browser/File-Manager, Kopieren von Launcher zu Arranger und Aufnahme der Launcher-Ausgabe auf die Arrangertracks. Quellen: [Arranger Clips and the Browser Panel](https://www.bitwig.com/userguide/latest/arranger_clips_and_the_browser_panel/), [Acquiring and Working with Launcher Clips](https://www.bitwig.com/userguide/latest/acquiring_and_working_with_launcher_clips/) sowie [Recording Launcher Clips](https://www.bitwig.com/userguide/latest/recording_launcher_clips/). Diese belegen Benutzerwege, keinen erfolgreichen MCP-/Modellworkflow. Jede Option braucht einen neuen isolierten, freigegebenen Test und unabhängiges Bitwig-Readback von Track, Position und Länge.


<!-- opencode-router-model-choice-20261022-limitations:start -->
## Aktueller OpenCode-Backendstand, 22.10.2026, 02:22 Europe/Berlin

Der 191er-Katalog ist für den Vier-Werkzeug-Router auf src/opencode-full191-backend.mjs gebunden. Die echten Handler stammen aus dem 191er Kandidaten und werden gegen den vollständigen Originalvertrag geprüft. src/server.mjs und CURRENT_RELEASE bilden weiterhin ältere Einstiege mit 62 und 93 Werkzeugen; die Releaseumschaltung ist nicht ausgeführt.

OpenCode CLI 1.18.32 verwendete das aktive kostenfreie Modell opencode/minimax-m3.1-flash-free und rief bitwig_search_tools als echten lokalen Registryhandler auf. Das Resultat verifiziert nur lokale Registrymetadaten. Bridge blieb unverbunden; keine Bitwig-Livefunktion ist durch diesen Modelllauf bestätigt.

OpenRouter MiniMax Free wird durch die aktuelle ZDR-Kontorichtlinie ausgeschlossen. Fallbacks blieben deaktiviert; keine Kontoeinstellung wurde geändert. Eine zweite Route über den kostenlosen OpenCode-Provider bestand die lokale Modellwerkzeugwahl.

Für Live-Bitwig fehlt weiterhin ein produktiver Sessionprovider mit frischem Prozess-/Projekt-/Buildscope, konkreter Admission, exklusivem Journal, Lifecycle und unabhängiger Ergebnisprüfung. Der Listener auf 127.0.0.1:8876/PID 40260 wurde nicht kontaktiert.

Arranger-Clip-Create/Place und Projekt-Save/Reopen fehlen als Originalverträge. Launcherclips, Loopregionen, Cursorpositionen oder erfolgreiche Application-Actions belegen keine Arrangementplatzierung. Native Matrix und alle offenen API-Grenzen bleiben unverändert.
<!-- opencode-router-model-choice-20261022:end -->
<!-- live-binding-gate-20261022-limitations:start -->
## Sessiongebundener OpenCode-Liveprovider, 22.10.2026

`src/opencode-slim-live-binding.mjs` bindet den Vier-Werkzeug-Router an den gepinnten 191er Backendbuild. Jeder Lauf fordert ein frisches AUTHORIZED-Manifest und prüft Bitwig-PID samt Startzeit/Loopback-Port, Projektname/Root, Build, Extensioninstanz, Scope, konkrete Toolfreigabe, Journal, Lifecycle und unabhängigen Musikworkflow-Readback. Das lokale OpenCode-Stdio-Profil kann den Manifestpfad über `environment` übergeben. Offline-Regression bestanden; das bestätigt keine Bridgeverbindung oder DAW-Änderung.

Passiv bestätigt am 22.10.2026 um 03:04 Europe/Berlin: Listener `127.0.0.1:8876` gehört PID 40260 (Start 21.10.2026 14:48:05). Diese historische Instanz wird abgewiesen und wurde nicht kontaktiert. Native Tests benötigen neue Prozess-/TEST-Projekt-/Extensionidentitäten und eine konkrete direkte A1-Freigabe; danach erst G0 und einzeln freigegebene Operationen.

MiniMax M3.1 Flash Free ist im aktuellen OpenCode-Katalog aktiv, tool-call-fähig und mit Kostenmetadaten 0/0 gelistet. Vorhandene Modellbelege bestätigen nur den lokalen Registryhandler, keine Bitwigverbindung. Arranger-Clipplatzierung und Projekt-Save/Reopen bleiben mangels direkt abnehmbaren Originalvertrags offen. Native Matrix unverändert: 19 `PASS_PARTIAL`, 172 `NOT_TESTED`, 0 `FULL` über 191 Tools/1228 Varianten.
<!-- live-binding-gate-20261022-limitations:end -->
*** End of File
<!-- minimax-production-ui-attempt-20261022-limitations:start -->
## Nachprüfung 22.10.2026, 04:06 Europe/Berlin — OpenCode-Clientstatus

CLI 1.18.21 listete MiniMax M3.1 Flash Free mit toolcall=true und Preisfeldern 0/0; Desktop-CLI v2.0.22 listete dieselbe ID ohne diese Metadaten. Der aktuelle Modellrequest endete mit HTTP 403, bevor MCP-Router oder Bitwig erreicht wurden. Das liefert keine neue Bitwig-API-Aussage.

Die v1-Weboberfläche zeigte beim Sitzungsabruf UnsupportedContentType: text/html. Die Desktop-v2-MCP-Auflistung meldete den Routerserver pending. Der aktuelle UI-/v2-Workflow ist deshalb nicht nachgewiesen. Kein Bitwig-Read/Write und keine Änderung an der nativen API-Matrix. Arranger-Clip-Platzierung und Save/Reopen bleiben wie dokumentiert offen.
<!-- minimax-production-ui-attempt-20261022-limitations:end -->


<!-- opencode-v2-standalone-20261022-limitations:start -->
## Nachprüfung 22.10.2026, 05:07 Europe/Berlin

OpenCode v2.0.32 listet opencode/minimax-m3.1-flash-free, aber der aktuelle Standalone-CLI-Modellaufruf endete vor jedem Routertool mit HTTP 403. Das leere Routerjournal (0 Einträge, gültige Kette) bestätigt, dass kein Originalhandler ausgeführt wurde. Die Ursache des HTTP-Status ist in diesem Lauf nicht attribuiert. Belegt ist nur die Ablehnung vor jedem Routertool; daraus folgt weder Bitwig-API-Erfolg noch ein Handlerfehler. V2s Modellkatalog lieferte bei diesem Lauf keine Tool-/Preismetadata. Historische kostenfreie Modellwahlresultate betreffen ausschließlich lokale Registrymetadaten.

Die V2-Rechtegenerierung verwendet nun den offiziellen Actionnamen mit dem Bindestrich aus bitwig-slim, z. B. bitwig-slim_bitwig_catalog_call. Offline-Regressionsbeleg 49/49; aktuelle V2-Modelltoolwahl bleibt unbestätigt. OpenCode V2 CLI-Dokumentation: https://dev.opencode.ai/v2/docs/mcp-servers/ und https://dev.opencode.ai/v2/docs/permissions/.

Arranger-Clip-Create/Place und Save/Reopen sind weiterhin ohne direkt abnehmbaren Originalvertrag. bitwig_get_arranger_state ist nur ein möglicher Readback und beweist keine ausgeführte Platzierung. bitwig_capture_launcher_scene überträgt Launcheraktivität in eine neue Szene, nicht notwendigerweise an eine Position auf der Arranger-Zeitachse. bitwig_invoke_action bestätigt keinen Actioneffekt. Diese APIs dürfen nicht als Ersatzbeleg ausgegeben werden.

Passiver Prozessstatus: 127.0.0.1:8876 gehört PID 40260, gestartet 21.10.2026 14:48:05. Der Listener blieb unberührt. Native Tests erfordern neue Prozess-/TEST-Projekt-/Extensionidentitäten, frische konkrete Freigabe und unabhängige Bitwig-Reads.
<!-- opencode-v2-standalone-20261022-limitations:end -->




<!-- opencode-v2-glm-native-plan-20261022-limitations:start -->
## Native-Aufnahmepunkt und aktueller Free-Providerstatus, 22.10.2026

Die aktuelle V2-CLI-Anfrage sowohl für opencode/minimax-m3.1-flash-free als auch opencode/glm-5.3-flash-free endet mit HTTP 403 vor Routertools. Das ist kein Bitwig-API-Test und bestätigt keinen Modelltoolaufruf. Frühere erfolgreiche CLI-Läufe sind auf lokale Registrymetadaten begrenzt.

Für eine kontrollierte Instrumenteneinfügung unterstützt der Live-Musikworkflow derzeit bitwig_insert_device und prüft den Geräteketten-Append unabhängig. Ein Polysynth wird über vertrauenswürdige bitwig_find_device_files-Quelle samt Hash oder eine anderweitig belegte öffentliche ID gefunden. Der genaue Kandidat darf nicht erfunden werden. Der konkrete freizugebende Ablauf und die Toolgruppen stehen in docs/OPENCODE_FIRST_NATIVE_MUSIC_TEST.md.

bitwig_cue_markers ist im Livebinding nur für request.action=window als Read zulässig; das verhindert das Ändern vorhandener Marker, wenn der Name nur in approvedTools.read steht. Marker-Neuanlage bleibt ein eigener Write über bitwig_create_cue_marker. Arranger-Clipplatzierung und Projekt-Save/Reopen haben weiterhin keinen direkt abnehmbaren Originalvertrag.
<!-- opencode-v2-glm-native-plan-20261022-limitations:end -->

<!-- a1-ui-install-manifest-order-20261022-limitations:start -->
## 22.10.2026, 06:11 Europe/Berlin — Liveabnahmegrenze

Die konkrete A1-Freigabe für Instrument-Track, Gerät, Launcher-MIDI, Notenänderung und Cue-Marker liegt nun vor. Sie genehmigt weder Arrangerplatzierung noch Projekt-Save/Reopen. Diese öffentlichen API-Grenzen bleiben bestehen.

Der zusätzliche Testcontroller wurde mit eigener ID und Port 8877 offline gebaut. Node-Dateikopie/-anlage und .NET `File.Copy` schlugen beim neuen Ziel im Bitwig-Extensions-Ordner mit `ENOENT` fehl; es wurde kein Ziel erzeugt. Die tatsächliche Ursache wurde nicht attribuiert. ACL/Defender/Policy wurden nicht geändert. Der Nutzer hat die offizielle Bitwig-UI-Installation bestätigt; bis zu unabhängiger Paket-/Handshakeprüfung gilt die Extension als nicht installiert/nicht geladen.
<!-- a1-ui-install-manifest-order-20261022-limitations:end -->
## 22.10.2026, 06:23 Europe/Berlin — A1 G0 exact-project gate

- Die UI-installierte Testextension ist hashgeprüft (Paket SHA-256 `32b196ed21f6707dfd1be5dc93222eccd71f890fb2ef4c2859815c21a74bca39`), und der Bridge-/Build-Handshake auf PID 5624 / 127.0.0.1:8877 wurde geprüft. Die historische PID 40260 blieb ausgeschlossen.
- Der Nutzer meldete ein neues TEST-Projekt als aktiv. Der frische G0-Lauf wartete 30 Sekunden auf einen Bridge-State-Frame mit dem exakten Titel `MCP TEST OpenCode A1 20261022`; keiner wurde beobachtet. Das ist `G0_EXPECTED_TEST_PROJECT_NOT_OBSERVED`.
- Der G0-Lauf endete vor Projektroot-/Track-Reads. Kein Autorisierungsmanifest, keine OpenCode-Discovery, kein gerouteter Read/Write und keine native Mutation. Native Calls: 0; kein `NATIVE_PASS`. Auf die genaue Titelanzeige wird gewartet.
- `scripts/capture-opencode-g0-scope.mjs` wartet jetzt auf den exakten Projekttitel statt den ersten eventuell veralteten Statusframe zu übernehmen und fail-closed ohne Root-Read.
- `opencode models` listete aktuell `opencode/minimax-m3.1-flash-free` sowie `opencode/deepseek-v4.1-flash-free`, `opencode/glm-5.3-flash-free` und `opencode/mimo-v2.6-flash-free`. Das ist ein OpenCode-Katalogbeleg, kein Modellaufruf. Der letzte MiniMax-Standaloneversuch bleibt HTTP 403 vor Toolereignis; kein aktueller `MODEL_TOOL_CHOICE_PASS`, keine bezahlte Ausweichroute.
- Offline-/Mock-Regression nach der G0-Änderung: `node --check scripts/capture-opencode-g0-scope.mjs` erfolgreich und `npm run test:opencode-router` 52/52 PASS, 0 FAIL; Router meldet 0 Bridgecalls und 0 native Requests. Beleg: `drafts/opencode-dynamic-tool-router-20261021/runs/2026-10-22-g0-exact-title-gate-042230Z-6e7ad97a/REGRESSION.txt`, SHA-256 `2C24F3B48E8C062A1E5A96C4A96F9C26707EC8D044297CD0D2866DDE18C364F1`.
- Coverage bleibt 19 `PASS_PARTIAL`, 172 `NOT_TESTED`, 0 `FULL` von 191 Werkzeugen / 1228 Varianten. Arranger-Schreib- und Save/Reopen-Grenzen bleiben unverändert.

## 22.10.2026, 06:46 Europe/Berlin — Native-Scope offen

Die Extension ist über Bitwigs UI installiert und der Bridge-/Build-Handshake auf dem isolierten Port 8877 wurde verifiziert. Das zuletzt gespeicherte G0-Ergebnis beobachtete den verlangten aktiven Projekttitel nicht und stoppte vor Projektroot-/Track-Reads. Es gibt daher keine aktuelle Bitwig-Readback-Evidenz für dieses Projekt. A1-Frischefenster abgelaufen; keine nativen Writes oder Manifestanlage. Bestehende Arranger- und Save/Reopen-Grenzen bleiben unverändert.

## 22.10.2026, 07:25 Europe/Berlin — Scope-Gate erneut vor Bitwig-API gestoppt

Der zweite G0-Versuch erreichte keine Projektroot-/Track-Reads, weil kein Bridge-State den erwarteten Namen `MCP TEST OpenCode A1 20261022` enthielt. Der passive Fenstertitel von PID 5624/8877 zeigte weiterhin `MCP TEST Four Notes Post 20261021`. Dies ist ein nicht gebundener Testscope, kein neuer Befund zur Bitwig-Controller-API. Die bekannte Arranger-Platzierungs- und Save/Reopen-Grenze bleibt unverändert; es wurde keine API-Funktion behauptet oder getestet.

## 22.10.2026, 09:22 Europe/Berlin — DAWproject-Import ist ein getrennter Arranger-Weg

Der SongStructure-DAWproject-Exporter schreibt Arrangement-Clips als zeitplatzierte DAWproject-Lanes und Songabschnitte als globale Marker. Das ermöglicht einen testbaren Workflow für ein neues Austauschprojekt, falls Bitwig die Datei entsprechend importiert. Es erweitert die Controller-API nicht und belegt keine Clip-Erzeugung in einem bereits offenen Projekt. Der ursprüngliche `launchDawproject`-Spawn ist nur eine Prozessübergabe; Import und Arrangement müssen nach dem Öffnen unabhängig in Bitwig gelesen werden.

MCP-Export und XSD-/Inhaltsreadback sind aktuell `OFFLINE_PASS`. Der Import ist `NOT_TESTED`, weil PID 5624 passiv den alten Projekttitel `MCP TEST Four Notes Post 20261021` zeigt und CUA keine nativen Apps bereitstellt. Ein frisches G0 und unabhängige Bitwig-Reads folgen erst, wenn das konkrete TEST-DAWproject tatsächlich aktiv ist. Projektgrenzen und Details: `docs/DAWPROJECT_OPENCODE_WORKFLOW_20261022.md`.


## 22.10.2026, 09:45 Europe/Berlin — native UI-Abnahme weiterhin blockiert

Der Nutzer hat die normale Öffnung der isolierten DAWproject-Datei ausdrücklich an den Agent delegiert. CUA kann keine nativen Apps oder Fenster inventarisieren (`apps: []`; `listApps`/`listWindows` fehlen). Das vorhandene OpenCode-Webfrontend zeigt keine Projekte/Sitzungen; Add Project ist deaktiviert. PID 5624/8877 meldet weiterhin `MCP TEST Four Notes Post 20261021`; daher kein G0 und kein Projekt-/Track-API-Aufruf. Dies ist ein UI-Bindungsblocker und kein neuer Befund zur Arranger-API. Nachweis: `drafts/opencode-dawproject-arranger-20261022/runs/2026-10-22-opencode-dawproject-deepseek-free-27a21695/OPEN_CODE_UI_AND_BITWIG_STATE.json`.


## 22.10.2026, 10:27 Europe/Berlin — Dateiöffnung und neue Arranger-Sperre

Die frühere Aussage, dass kein G0 oder Read stattfand, ist durch den späteren Lauf ergänzt. Die registrierte Windows-Öffnen-Aktion für die isolierte DAWproject-Datei wurde ausgelöst. G0 auf PID 5624/8877 bestätigte `MCP TEST OpenCode A1 20261022` mit neuer Root-ID `47bcb6e9-dc0a-4988-b934-8a4fd68aa817`; Extension-Build blieb unverändert. Track-/Marker-Reads auf demselben Root bestätigten vier Instrument-/MIDI-fähige Tracks und fünf Marker. Das sind echte native Werte, aber kein Beleg für Arranger-Clips.

Der native Readbacklauf wurde nicht vollständig abgeschlossen: Arranger-Coverage ist ausdrücklich unvollständig (`completeArrangerTimeline=false`), `bitwig_get_notes` antwortete `TARGET_NOT_FOUND`, und der abschließende Scope-Check meldete `NATIVE_SCOPE_QUARANTINED`. Keine Wiederholung, Recovery oder RPC nach Quarantäne. Unverifiziert: 20 Clipstarts, 648 MIDI-Noten, Geräte und Save/Reopen. Der direkte Controller-API-Weg zur zeitadressierten Clipplatzierung bleibt weiterhin unbelegt. Laufbericht: `drafts/opencode-dawproject-arranger-20261022/runs/native-dawproject-readback-2026-10-22T08-26-42.671Z-c44121b0-448f-4fe3-badf-230852a7b6a9/`.

## 22.10.2026, 10:45 Europe/Berlin — Arranger-API gegen DAWproject-Import abgegrenzt

Die lokale öffentliche API-Dokumentation beschreibt `ControllerHost.createArrangerCursorClip(int,int)` als Cursor für den aktuell selektierten Arranger-Clip. Sie liefert keinen allgemeinen Aufruf, der einen Clip an einer beliebigen Zeitposition neu erstellt oder platziert. Der SongStructure-DAWproject-Exporter ist daher ein getrennter vollständiger-Datei-Importweg, keine direkte Controller-API-Erweiterung.

Die Native-Metadaten für Projekt, Tracks und Marker sind bestätigt. Clipzahl/-positionen und die 648 Noten bleiben `NOT_VERIFIED`; `completeArrangerTimeline=false` plus `TARGET_NOT_FOUND` führten zur Scope-Quarantäne. PID 5624 wird nun in den Live-Bindings und G0-/Readback-Skripten verworfen. Fortsetzung nur in einem frischen Bitwig-Prozess mit neuem G0; keine Wiederholung oder Wiederherstellung der alten Scope/Journale.
## 22.10.2026, 11:34 Europe/Berlin — native UI-Zugriff weiterhin nicht verfügbar

Der CUA-Adapter meldete apps: []; Remote Desktop Commander bietet nur Dateien, Prozesse und Terminalein-/ausgabe. Es steht damit keine autorisierte Bitwig-Fenstersteuerung für die delegierte Öffnung in einer getrennten TEST-Instanz bereit. PID 5624 hält Port 8877, zeigt passiv den Zielprojektnamen und bleibt nach TARGET_NOT_FOUND/NATIVE_SCOPE_QUARANTINED gesperrt. Keine erneute Dateizuordnung oder Bridge-Anfrage an diesen Prozess. Dies ist eine Zugriffssperre; es ist kein neuer Befund zur Bitwig-Arranger-API.

## DAWproject-Import gegenüber direkter Arranger-API — 22.10.2026

Die SongStructure-Quelle implementiert die Erzeugung einer vollständigen DAWproject-Datei mit zeitpositionierten Clip-Lanes, MIDI-Noten und globalen Markern. Die Bitwig-Übergabe verwendet spawn(BitwigExecutable, [filePath]); spawn allein und der Rückgabestatus opened-in-bitwig sind keine unabhängigen Importbelege. Die Controller-API-Grenze bleibt getrennt: der Arranger-Cursor adressiert einen aktuell ausgewählten Clip und ist kein allgemeiner Clip-Platzierungsaufruf. Die DAWproject-Testdatei ist offline validiert; die tatsächliche Clip-/Notenübernahme in Bitwig ist noch nicht nativ verifiziert.


## 22.10.2026, 13:39 Europe/Berlin — Offline-Dateibeleg, nativer Import weiterhin offen

Die konkrete DAWproject-Datei wurde unabhängig aus dem Archiv gelesen: vier Tracks, 20 zeitpositionierte Arrangerclips, 648 MIDI-Noten und fünf Marker bei Beats 0, 16, 32, 48 und 112. Dies bestätigt nur den exportierten Dateiinhalt. Kein neuer Bitwig-Import, G0, Arrangerread oder Notenread fand statt. PID 5624/8877 bleibt nach TARGET_NOT_FOUND und NATIVE_SCOPE_QUARANTINED gesperrt; die geforderte neue Instanz ließ sich mit den vorhandenen UI-Werkzeugen nicht binden. Keine Dateizuordnung oder unbekannte Startoption verwendet. Die DAWproject-Lösung bleibt vom direkten Controller-API-Pfad getrennt.


## 22.10.2026, 13:43 Europe/Berlin — Titel stimmt, Scope nicht freigegeben

Die passive MainWindowTitle-Abfrage zeigt nun MCP TEST OpenCode A1 20261022 auf PID 5624. Damit ist nur der angezeigte Projekttitel bestätigt. Dieser PID wurde nach früherem TARGET_NOT_FOUND/NATIVE_SCOPE_QUARANTINED dauerhaft vom aktuellen Lauf ausgeschlossen; kein frisches G0 oder RPC wurde angesetzt. CUA hat weiterhin keine native App gebunden, und es läuft kein zusätzlicher Bitwig-App-Prozess.


## 22.10.2026, 13:45 Europe/Berlin — verfügbare Desktopsteuerung

CUA meldet apps=[]. Remote Desktop Commander antwortet für list_devices mit Reauthentifizierung erforderlich. Damit steht derzeit keine autorisierte UI-Bedienung für eine getrennte Bitwig-Instanz bereit. Keine native Aktion oder erneute Dateizuordnung durchgeführt. Die passive OpenCode-Konfigurationsprüfung ergab den vorhandenen Exporter samt Projekt-cwd; der 191er Router ist in der normalen Konfiguration nicht eingetragen.
## 22.10.2026, 13:50 Europe/Berlin — Desktop-Reauth nach Nutzeraktion weiterhin offen

Nach der Rückmeldung „Jetzt neu verbinden“ wurde mcp__codex_apps__remote_desktop_commander_list_devices erneut ausgeführt. Der Connector antwortete weiterhin exakt: This app connection requires reauthentication. Reconnect the app and try again. Die verfügbare Toolliste enthält Geräte-, Datei-, Prozess- und Terminalfunktionen, aber keinen Reauth-/Fenstersteuerungsaufruf. CUA bleibt ohne bindbare native Apps. Deshalb konnte die DAWproject nicht über eine separate UI-Instanz geöffnet werden.

Es gab keinen Prozessstart, keine Dateizuordnung, keinen G0, keinen Bridge-Aufruf, keine Bitwig-Mutation und keine Änderung am DAWproject-Artefakt. PID 5624 / Port 8877 und historische UNKNOWN-/quarantänisierte Scopes bleiben ausgeschlossen. SongStructure-Original und vorbereitete DAWproject wurden nur lesend gehasht; der bekannte Original-Exporter-Hash und DAWproject-Hash stimmen weiter mit den vorherigen Belegen überein. Kein neuer NATIVE_PASS.

Nächster nativer Schritt: Remote Desktop Commander muss in Codex eine erfolgreiche erneute Anmeldung anzeigen. Danach erst Geräteverfügbarkeit prüfen und eine getrennte Bitwig-Instanz mit frischem G0 verwenden.
## 22.10.2026, 13:53 Europe/Berlin — aktueller globaler OpenCode- und Prozessstand

Die normale OpenCode-Konfiguration wurde strukturell und ohne Ausgabe von Secret-Werten geprüft: dawproject_export_arrangement ist als lokaler Server aktiviert; bitwig-slim fehlt; der ältere Remote-Eintrag bitwig-mcp ist aktiviert. Eine globale MCP-Discovery wurde bewusst nicht gestartet, damit andere Remote-Server nicht kontaktiert werden. Die Produktionskonfiguration wurde nicht verändert.

Die passive Windows-Inventur zeigt nur BitwigStudioApp PID 5624 (Start 06:04:22, Fenstertitel MCP TEST OpenCode A1 20261022) und den Listener 127.0.0.1:8877 an diesem PID. Ein einzelner Snapshot zeigte vorübergehend Port 9876 an PID 82236; bei sofortiger Folgeabfrage bestand dieser Listener nicht mehr. Es ist keine separate Bitwig-Instanz belegt. PID 5624 bleibt nach TARGET_NOT_FOUND/NATIVE_SCOPE_QUARANTINED ausgeschlossen.

Kein Import, G0, Bridge-Aufruf, Write oder Modellrequest. Die normale Konfiguration unterstützt bereits den DAWproject-Export über OpenCode; der produktive 191er-Workflow und der native Import bleiben offen. Der Nutzer-Connector Remote Desktop Commander verlangt weiterhin Reauthentifizierung; keine verfügbare Toolaktion kann diese OAuth-Anmeldung selbst auslösen.
## 22.10.2026, 13:58 Europe/Berlin — zusätzliche Arranger-Alternative im Toolangebot

Die aktuelle Toolinventur enthält WigAI-Werkzeuge mit Beschreibungen für wigai_create_arrangement_clip, wigai_arrangement_write_note/region und wigai_create_cue_marker. Das ist ein separater Connector neben dem 191er-Router und dem DAWproject-Exporter. Die Toolbeschreibungen belegen nur ein angebotenes Interface; es gab keinen Aufruf und keinen Funktions-/Bitwig-Nachweis.

Aktuell läuft nur BitwigStudioApp PID 5624/8877, der nach TARGET_NOT_FOUND/NATIVE_SCOPE_QUARANTINED ausgeschlossen ist. Der Remote-Desktop-Connector verlangt weiterhin Reauthentifizierung. Deshalb weder WigAI-Read noch Write gegen diese Instanz. Für einen späteren frischen Scope kann WigAI als belegbare direkte Arranger-Alternative separat gegen Projektidentität, Ergebnisreadback und die konkrete Freigabe getestet werden. Der DAWproject-Import bleibt davon getrennt.


## 22.10.2026, 15:36 Europe/Berlin — OpenCode-Toolwahl und Remote-Reauth

Ein weiterer normaler OpenCode-Lauf mit kilo/cohere/north-mini-code:free führte nicht zum erlaubten Original-Read: sieben Toolteile, aber kein exakter Originalhandler, kein Fixture-Resultat und kein Routerjournal. Daher ist Toolwahl nicht abgenommen. Erfasste Kosten 0.0; keine Backend-/Bridge-/Nativewirkung. Der deterministische MOCK_PASS prüft nur den echten Handler gegen eine Mock-Bridge.

Remote Desktop Commander bleibt UNAUTHORIZED. Das verfügbare Toolmanifest enthält keine Reauth-Aktion; ohne Codex-App-UI-Reauth kann der native Bitwig-Import nicht geprüft werden. PID 5624/8877 und alter Scope bleiben gesperrt.


### 22.10.2026, 15:40 Europe/Berlin — gezielter Offline-Katalogdiagnosetest

Ein frischer, eindeutiger Runtime-Scope bestätigte über denselben Router und dieselbe Mockbindung: tools/list liefert vier Routerwerkzeuge; bitwig_catalog_groups mit {} besteht; bitwig_catalog_search mit query=metronome besteht und findet bitwig_get_metronome_settings; bitwig_catalog_describe mit names=[bitwig_get_metronome_settings] besteht. Status OFFLINE_PASS, keine Originalhandlerausführung, 0 Bridge-/Nativecalls. Beleg: drafts/opencode-router-catalog-diagnostic-20261022-c2ae9d32/.

Damit ist der frühere OpenCode-Modelltrace weiterhin PARTIAL/GUARDED, aber die Ursache für alle Toolfehler ist nicht hinreichend belegt: die im Trace sichtbaren Gruppen-/Describe-Argumente und die finalen Toolnamen waren falsch; der Modell-Suchaufruf query=metronome war dagegen schema-gültig. Der Trace bewahrte nur errorPresent, nicht den Fehlercode/-grund. Deshalb keine Alleinschuld des Modells oder der OpenCode-Adapter behaupten. Keine weitere Modellanfrage gestartet. Ein Diagnoseversuch auf das bereits existierende Routerjournal wurde mit EEXIST abgewiesen; der Journal-Schutz funktionierte, der alte Prüfbereich blieb unverändert.

## 22.10.2026, 16:03 Europe/Berlin — aktueller UI-/Connector-Blocker

Remote Desktop Commander verlangt nach der erneuten Nutzeraktion weiterhin Reauthentifizierung (`who_am_i`, `list_devices`). Die aktuellen App-Tools bieten keine OAuth-Reauth-Aktion; CUA hat keine nativen Apps gebunden. Das ist ein Zugriffs-/UI-Blocker und kein neuer Befund zur Bitwig Controller API oder Arrangerfunktion. Es wurden keine Bitwig-Prozesse oder Scopes berührt, kein G0 aufgenommen und keine Writes gesendet. PID 5624/8877 bleibt ausgeschlossen. Wiederaufnahme erst nach bestätigter Connector-Autorisierung und mit separat identifizierter TEST-Instanz plus frischem G0.

## 22.10.2026, 16:29 Europe/Berlin — DAWproject-Import gegenüber Controller-API

Der SongStructure-Exporter und die zusätzliche OpenCode-MCP-Adaption kodieren Arrangement-Lanes, Clipstart, Clipdauer, relative MIDI-Noten und globale Abschnittsmarker in eine DAWproject-Datei. Das ermöglicht einen dateibasierten Vollarrangement-Workflow, wenn Bitwig die Datei korrekt importiert. Es öffnet oder mutiert kein bereits geladenes Projekt und ist kein direkter Arranger-API-Aufruf.

Das DAWproject enthält hier keine Instrumentgeräte, Plugins, Presets oder Pluginzustände. Der neue OpenCode/Kilo-Test bestand offline inklusive Project.xsd und MetaData.xsd. Das Artefakt wurde nicht in Bitwig geöffnet; der native Import ist für diese Datei unverifiziert.

Im SongStructure-Original bedeutet spawn/opened-in-bitwig nur Prozessübergabe. Der nachgelagerte Bridge-Readback ist erforderlich. Die frühere begrenzte native Projekt-/Track-/Markerbestätigung bleibt historisch und quarantänisiert; Arrangerclips, Positionen, MIDI-Inhalt und Save/Reopen bleiben für den neuen Export offen.

Run-ID: opencode-kilo-dawproject-arrangement-isolated-20261022T142310Z-f446111c56
## 22.10.2026, 17:20 Europe/Berlin — aktueller Import- und Startstatus

Die offizielle Bitwig-Userguide-Seite belegt mehrere gleichzeitig offene Projekte als Tabs, aber liefert in der geprüften Dokumentation keinen separaten Instanzstartschalter. Ein Dateizuordnungsstart könnte deshalb nicht als sicher isoliert angenommen werden. Referenz: https://www.bitwig.com/userguide/latest/working_with_multiple_projects/ .

Aktueller passiver Zustand: PID 5624 besitzt den Listener 127.0.0.1:8877. Derselbe Prozess bleibt nach früherem TARGET_NOT_FOUND/NATIVE_SCOPE_QUARANTINED ausgeschlossen. Kein Portkontakt, G0, Import oder Write. Remote Desktop Commander verlangt weiterhin Reauthentifizierung; CUA-/Browserweg wurde zuvor von Hostzugriffspolitik gesperrt. Die 4-Spur-/20-Clip-/648-Noten-Datei besteht offline ZIP/XML/XSD, aber Bitwig-Import und Arrangerpositionen sind NOT_VERIFIED.

Der Routerstart meldet jetzt stabile freigegebene Fehlercodes, ohne sensible Exceptiontexte offenzulegen. Seine frische Manifest- und Prozessbindung bleibt unverändert und weist PID 5624 ab. 191 Toolverträge sind vorhanden, jedoch nicht 191-fach nativ abgenommen.

## Reconnect-Zustand nach Browseranmeldung — 2026-10-22 17:24:26 +02:00

Der Edge-Callback bestätigt eine ChatGPT-Anmeldung, nicht die Remote-Desktop-Connectorbindung. In dieser Laufzeit ist kein Remote Desktop Commander Tool verfügbar und die CUA native App-Inventur ist leer/nicht unterstützt. Das ist weiterhin ein Zugriffs- und UI-Blocker, kein neuer Bitwig-Controller-API-Befund. PID 5624/8877 bleibt ausgeschlossen; keine G0-, Bridge- oder DAWproject-Importaktion wurde ausgeführt.

## 22.10.2026, 18:35 Europe/Berlin — Desktop Commander ersetzt keine Bitwig-GUI

Der offizielle Remote-Agent ist online, aber die ChatGPT-App beschreibt Datei- und Terminalzugriff. Codex stellt in dieser Sitzung keine Desktop-Commander-MCP-Tools bereit; die native CUA-Appinventur bleibt leer. Das belegt keinen Zugriff auf Bitwig-Fenster und keinen DAWproject-Import. Die getrennte native Importprüfung bleibt offen; keine Änderung am bekannten Arranger-Controller-API-Befund.

## 22.10.2026, 18:39 Europe/Berlin — Live-Router-Start benötigt neues Scope-Evidence

Die Router-Produktionsfactory ist implementiert; die dokumentierte Lücke „Factory fehlt“ war veraltet. Der aktuelle Blocker ist nicht die Factory, sondern ein neues Bitwig-Testziel: die einzige passive Prozessbeobachtung war PID 5624 / Port 8877, der weiterhin quarantänisiert bleibt. Ein neues Live-Manifest darf erst aus einer frischen A1-Entscheidung und unabhängig bestätigtem G0 entstehen. Remote-Agent-Online ist kein Ersatz für Bitwig-G0 oder A1.

## 22.10.2026, 18:52 Europe/Berlin — DAWproject und aktueller UI-Scope

Die DAWproject-Datei ist ein möglicher Weg, ein vollständiges Arrangement in ein neues/importiertes Projekt zu übertragen. Bitwigs offizielle FAQ unterstützt das Öffnen über Datei > Öffnen oder Drag-and-drop; die offizielle Anleitung beschreibt mehrere geöffnete Projekte als Tabs. Das dokumentiert keinen isolierten zweiten Prozessstart. Daher darf eine Dateizuordnung nicht gegen die gehaltene Instanz ausgelöst werden.

Computer Use ist jetzt verbunden und zeigt Bitwig PID 5624 mit dem alten quarantänisierten Titel. Keine UI-Steuerung oder Bridge-Abfrage wurde gegen diesen Scope ausgeführt. In der passiven Aufnahme lauschte Port 8877 nicht. Die im früheren Scope bestätigten Trackmetadaten/Marker sind keine Evidenz für die 6 Clips, deren Positionen oder die 24 Noten des aktuellen OpenCode-Artefakts.

Die Controller-API-Abfrage bleibt unverändert: `createArrangerCursorClip` liefert einen Cursor zum aktuell gewählten Arranger-Clip; daraus folgt kein Clip-Erzeugungs- oder Platzierungsaufruf.

## 22.10.2026, 20:36 +02:00 Europe/Berlin — DAWproject-Import benötigt getrennte Prozessidentität

Die passive Windows-Inventur fand den Starter `Bitwig Studio.exe` PID 76948 mit genau einer Kindanwendung `BitwigStudioApp.exe` PID 5624; Fenstertitel `MCP TEST OpenCode A1 20261022`. Dieser Prozess bleibt quarantänisiert. Die offizielle User Guide dokumentiert mehrere offene Projekte als Tabs in derselben Anwendung, aber keine verifizierte `--new-instance`-Option oder isolierte Prozessidentität ([Bitwig User Guide](https://www.bitwig.com/userguide/latest/working_with_multiple_projects/)). Eine Dateiöffnung per Windows-Zuordnung könnte daher wieder beim gehaltenen Prozess landen. In diesem Turn kein Start/Import, kein G0 und keine Bridgeanfrage.

Der Desktop Commander Remote-Agent-Prozess ist vorhanden und PID 78500 hält TLS/443; Codex hat jedoch keinen zugehörigen Remote-MCP-Toolzugriff. Das ist kein Ersatz für UI-Steuerung, Projektidentitätsreadback oder G0. Remote-Agent-Spezifikation: [offizielles Remote Device README](https://github.com/wonderwhy-er/DesktopCommanderMCP/blob/main/src/remote-device/README.md).
## 22.10.2026, 20:18 Europe/Berlin — Import-Readback ist keine Arranger-Timeline

Der Hash der tatsächlich an Bitwig übergebenen DAWproject-Datei stimmt mit dem nativen Teilbericht überein. Das Archiv kodiert 20 Clips, 648 MIDI-Noten und 5 Marker. Bitwig hat in dem alten Scope 4 Spuren und 5 Marker unabhängig zurückgelesen; die Controller-API-Abfrage konnte keine vollständige Arranger-Timeline bestätigen und die Notenabfrage endete mit `TARGET_NOT_FOUND`. Daraus folgt weder Import noch Nichtimport der Clips. PID 5624 bleibt quarantänisiert. Keine Behauptung zu direkter Arranger-Clip-Platzierung über die öffentliche Controller-API.

## 22.10.2026, 22:27 +02:00 Europe/Berlin — Bitwig-Startversuche: Scopewechsel ungeklärt

Die native Computer-Use-API listete vor dem Versuch nur das Fenster Bitwig Studio - MCP TEST OpenCode A1 20261022. Ein isolierter 6.0-PortableApps-EXE-Starter meldete fehlende Batchdatei und öffnete kein Fenster. Ein direkter Start der kopierten Bitwig-6.1.0.22652-Binärdatei ergab PID 72308, die nach kurzer Zeit endete; es erschien kein Klonfenster. Danach wurde ein kopierter Portable-PowerShell-Launcher mit Temp-Profil ausgeführt, ohne Projektpfad.

Die aktuelle passive Inventur zeigt PID 99820 (Bitwig Studio.exe), PID 81416 (BitwigStudioApp.exe) und Audioengine PID 95256 aus C:\Program Files\Bitwig Studio. Das Fenster trägt weiterhin den alten Projekttitel; 127.0.0.1:8877 gehört PID 81416. PID 5624 ist nicht mehr vorhanden. Der neue Prozess startete um 22:23:36, während die Startversuche liefen; die Ursache ist nicht belegt. Es ist kein frisches isoliertes Testprojekt nachgewiesen.

Kein G0, kein MCP-/Bridgeaufruf, kein Projektpfad und kein expliziter UI-Write. Ob die Anwendung beim Start intern Profil- oder Projektzustand geschrieben hat, ist UNKNOWN. PID 81416/Port 8877 wird quarantänisiert und nicht kontaktiert. Vollständiger Beleg: drafts/opencode-dawproject-arranger-20261022/runs/native-start-scope-transition-20261022T2023Z-1dd3245a/NATIVE_START_ATTEMPT_RESULT.json.

## 22.10.2026, 23:51 Europe/Berlin — Getrennte Importinstanz

Der DAWproject-Dateiimport über den Windows-Prozessstart kann an eine bestehende Bitwig-Instanz weitergeleitet werden. Die SongStructure-Funktion wartet nach spawn zwar auf Bridge-Readback, ihr spawn-Ereignis selbst belegt den Import nicht. Für diesen Rechner ist der sichtbare Prozess PID 81416 / Port 8877 quarantänisiert; kein Bridgezugriff erfolgte.

Die lokale PortableApps-BAT verschiebt das Benutzerprofil %LOCALAPPDATA%/Bitwig Studio in einen Backup-Ordner, setzt eine Junction zu Data/LocalAppData/Bitwig Studio und stellt nach Programmende zurück. Sie ist kein akzeptabler Weg für einen isolierten Start und wurde nicht ausgeführt. Der isolierte PowerShell-Start hatte in einem früheren Versuch keine separate Bitwig-Instanz zur Folge. Nativ importieren erst nach einer anderen tatsächlich separaten Prozess-/Profilbindung.

## 23.10.2026, 02:07 +02:00 Europe/Berlin — API-25-Arranger-Readback und Prozessgrenze

Die installierte API-25-Javadoc beschreibt `ControllerHost.createArrangerCursorClip(int,int)` als Cursor auf die ausgewählte Arranger-Clip-Notenansicht. `Clip.getStep(channel,x,y)` liest das definierte lokale Raster. Das Interface `Arranger` stellt Ansichts-/Cue-Marker-Bank-/Zoomfunktionen bereit; im vollständigen lokalen Javadoc wurde kein `createArrangerClip`, `insertArrangerClip` oder `moveArrangerClip` gefunden. Damit ist kein direkter öffentlicher Controller-API-Create/Place-Weg belegt. Die Notenansicht liefert keine stabile Clip-ID oder globalen Arranger-Startbeats. DAWproject-Dateiimport ist weiterhin ein eigener Weg und muss separat in Bitwig verifiziert werden.

Der neue `ArrangerNoteReadback` meldet zwei konsistente Cursor-Samples ausdrücklich mit `verified=false` und `clipIdentityVerified=false`; dies kann nicht als unabhängige Arranger-Abnahme gelten. API-/Quellprüfung ist statisch, die früheren Compile-/Proxytests bleiben `OFFLINE_PASS`.

Zum aktuellen UI-Zugriff: CUA-Inventur meldet keine nativen Apps; Desktop Commander zeigt ein Online-Gerät, ist in dieser Codex-Sitzung aber nicht als Tool angebunden. Die lokale Paketbeschreibung nennt Datei-, Terminal- und Prozesswerkzeuge, keine Bildschirm-/Maussteuerung. Bitwig PID 81416/8877 bleibt quarantänisiert. Kein G0, Bridge-RPC, Import oder Native-Pass in dieser Prüfung.

## 23.10.2026, 02:15 Europe/Berlin — Arranger-Alternativen gegenüber DAWproject

Die öffentliche Controller-API-Prüfung liefert weiterhin keinen allgemeinen Clip-Erzeugungs-/Platzierungsaufruf für Arrangerclips. `createArrangerCursorClip(...)` adressiert eine aktuelle Auswahl, nicht einen frei positionierbaren Zielclip. Davon getrennt dokumentiert Bitwig UI-Wege: Clips vom Launcher in den Arranger kopieren oder getriggerte Launcher-Ausgabe im Arranger aufnehmen ([One DAW, Two Sequencers](https://www.bitwig.com/userguide/latest/one_daw_two_sequencers/)). Diese Alternativen sind nicht durch den 191er Vertrag implementiert und wurden in diesem Schritt nicht nativ getestet.

DAWproject ist ein dateibasierter Austauschweg: Der Sidecar schreibt Clips/Noten/Marker in ein neues Austauschprojekt; Positionen entstehen beim Import aus den Dateidaten. Er platziert keine Clips in einem bereits geöffneten Projekt. Die native Bestätigung bleibt offen. Bitwig-Projekte öffnen sich als Tabs derselben Anwendung; ein Tabwechsel beweist keinen unabhängigen Testhost ([Multiple Projects](https://www.bitwig.com/userguide/latest/working_with_multiple_projects/)). PID 81416/8877 bleibt gesperrt. Siehe `docs/DAWPROJECT_SOURCE_AUDIT_20261023.md`.
## 23.10.2026, 02:19 Europe/Berlin — Frische A1-Freigabe erhalten, native Oberfläche hier nicht verfügbar

Der Nutzer hat ausdrücklich eine frische A1-Freigabe für genau diese sechs einmaligen Writes erteilt: `bitwig_create_track`, `bitwig_insert_device`, `bitwig_create_note_clip`, `bitwig_set_notes`, `bitwig_edit_notes` und `bitwig_create_cue_marker`. Voraussetzung bleibt unabhängiges Bitwig-Readback je Ergebnis. Er autorisierte außerdem, die separate TEST-Oberfläche zu aktivieren.

Die frisch geladene CUA-Dokumentation wurde befolgt. `cua.getState()` lieferte `apps: []`; es waren nur Browserinventare sichtbar. Die dokumentierte optionale `cua.listWindows()`-Methode ist in dieser Sitzung nicht implementiert. Die verfügbare Werkzeugliste enthält weder Bitwig- noch Desktop-Commander-Steuerungsendpunkt. Deshalb konnte ich den Projektframe nicht aktivieren oder über die Bridge lesen. Keine A1-Entscheidungsdatei, kein G0 und kein Live-Manifest wurden erstellt; keine Bitwig-/Bridge-Anfrage oder Schreiboperation wurde ausgeführt.

Die frühere A1-Antwort autorisiert nicht das Überspringen von G0. Erst wenn eine wirklich separate Instanz mit Projekt `MCP TEST OpenCode Full191 A1 20261023`, Kandidatenextension/Controller `5c1281ef-fa26-4812-8f77-6b16ab75d695`, Port 57860 und passender Build-/Archividentität unabhängig beobachtet ist, darf ein frisches G0 aus genau diesem Host erstellt werden. PID 81416/8877, historische PID 5624/8877 und deren Sessions/Journale bleiben ausgeschlossen. Kein Arranger-Write, Save oder Reopen ist freigegeben.

Status: A1-Nutzerentscheidung erhalten; Ausführung und G0 `BLOCKED` mangels steuerbarer nativer Oberfläche in dieser Codex-Sitzung. Die bereits dokumentierten `OFFLINE_PASS`-/`MODEL_TOOL_CHOICE_PASS`-Ergebnisse des DAWproject-Exportwegs bleiben davon getrennt; kein neuer `NATIVE_PASS`. Der direkte Arranger-Write und der DAWproject-Dateiimport bleiben zwei getrennte Wege.

## 23.10.2026, 02:19 Europe/Berlin — Passiver Kandidaten-Portcheck

`Get-NetTCPConnection` meldete für TCP-Port 57860 keinen Listener. Es wurde kein Socket kontaktiert. Zusammen mit der fehlenden nativen CUA-Oberfläche gibt es weiterhin keinen nachgewiesenen Testhost/Projektframe und damit kein frisches G0. Die sechs A1-freigegebenen Writes bleiben unausgeführt.


## 23.10.2026, 03:24 Europe/Berlin — Austauschdatei gegenüber direkter Arranger-API

Der OpenCode-DAWproject-Exporter kann MIDI-Spuren, Clips mit Startzeit und Dauer, Noten, Abschnittsmarker und unterstützte CC-Automation in eine neue Austauschdatei schreiben. Ein normaler OpenCode-CLI-Modelllauf wählte den Exporter selbst; die erzeugte Datei bestand unabhängigen XSD- und Inhaltsreadback. Das ist ein Dateiaustauschpfad, keine direkte Clip-Platzierung in einem bereits offenen Bitwig-Projekt. Die tatsächliche Bitwig-Importwirkung ist weiterhin NOT_VERIFIED. Keine native Erfolgsmeldung aus der Exportantwort ableiten.


## 2026-10-23T06:01:08Z — OpenCode-Free-Modell fand sechs Musikverträge

Ein kostenloser Kilo/Cohere-OpenCode-Lauf lieferte MODEL_TOOL_CHOICE_PASS: das Modell wählte groups → search → describe und fand/las alle sechs Verträge für Track, Polysynth, MIDI-Clip, Notenanlage/-bearbeitung und Cue-Marker. Ein vorangegangener Lauf verfehlte bitwig_set_notes; Ursache war die erste Suchseite mit Standardlimit 8. Agentanweisung und Suchbeschreibung wurden um getrennte Handlungssuchen und Pagination ergänzt. Die tatsächliche Nutzerkonfiguration wurde gesichert; nur slim-router.prompt wurde geändert, alle 18 MCP-Einträge und die fail-closed-Berechtigungen blieben gleich. 5/5 fokussierte Tests bestanden. Kein Originaldispatch, Bridgekontakt oder NATIVE_PASS. Bericht: docs/OPENCODE_MUSIC_CONTRACT_MODEL_CHOICE_20261023T0600Z.md.


## 2026-10-23T06:02:56Z — MiniMax M3.1 Flash ist nicht als Free-Variante gelistet

Aktueller OpenCode-Katalog: Kilo und OpenRouter listen die aktiven MiniMax-M3.1-Flash-IDs ohne :free und mit nicht-null Kosten; es wurde kein Inferenzrequest ausgelöst. Der erfolgreiche kostenlose Modelllauf bleibt Cohere North Mini Code Free. Details in docs/OPENCODE_MUSIC_CONTRACT_MODEL_CHOICE_20261023T0600Z.md.


## 2026-10-23T06:12:16Z — Arranger-Import und Controller-Write getrennt

Die SongStructure-Wiederverwendung belegt eine Dateiimportstrecke mit vorpositionierten DAWproject-Arrangement-Lanes. Sie bestätigt nicht, dass die öffentliche Controller-API Clips in einem bereits offenen Projekt frei erzeugen/platzieren kann. Der aktuelle Bitwig-Arranger-Snapshot meldet keine vollständige Timeline; Cursorwerte besitzen keine sichere Clipidentität. Die früheren DAWproject-Reads bestätigten Projekt/Tracks/Marker, nicht die Clippositionen, 648 Noten oder Save/Reopen. Details: `docs/DAWPROJECT_NATIVE_IMPORT_READBACK_20261022.md` und `docs/OPENCODE_LIVE_SESSION_PROJECTION_AND_NATIVE_RECHECK_20261023.md`.

## 2026-10-23T06:41:33Z — OpenCode Free-Flash und aktuelles TEST-Fenster

Die installierte OpenCode CLI 1.18.32 listet opencode/mimo-v2.6-flash-free als aktiv, toolcall-fähig und mit Kostenmetadaten 0/0. Ein einzelner normaler CLI-Lauf verband den installierten Router, wurde aber vor Toolwahl mit HTTP 403 abgewiesen (MODEL_RUN_INCOMPLETE); keine Routertoolwahl, Originaldispatches, Bridgecalls oder nativen Aufrufe. Dieser Provider wird nicht erneut abgefragt. MiniMax M3.1 Flash Free war nicht gelistet; ein anders benannter opencode-go MiniMax-Slug ohne Free-Markierung wurde nicht verwendet. Der frühere kostenlose Kilo/Cohere-Lauf bleibt MODEL_TOOL_CHOICE_PASS nur für Suche und Abruf der sechs Verträge.

Die erneute Computer-Use-Inventur fand weiterhin nur das alte Fenster MCP TEST OpenCode A1 20261022; PID 81416/Port 8877 ist ausgeschlossen und Port 52390 lauscht nicht. A1 ist protokolliert bis 06:53:19Z, aber Kandidaten-Handshake, separate TEST-Instanz und frisches G0 fehlen. Kein Manifest/Write. Detail: docs/OPENCODE_FREE_FLASH_MODEL_RECHECK_20261023T0641Z.md.

## 2026-10-23T06:50:33Z — DAWproject-Modellpass bestätigt; nativer Start weiter blockiert

Der vorhandene OpenCode/Kilo-Lauf hatte den DAWproject-Exporter einmal selbst gewählt und abgeschlossen. Der aktuelle Dateihash stimmt mit dem Ergebnis überein; unabhängiger XSD-/Positionsreadback ist OFFLINE_PASS. Das beweist noch keinen Import in Bitwig und keine direkte Arranger-API-Funktion. Vollständige Evidenz: docs/DAWPROJECT_OPENCODE_MODEL_READBACK_20261023T0646Z.md.

Ein einzelner normaler Computer-Use-Start mit dem Bitwig-6.1-Prozesspfad öffnete stattdessen einen nicht zielbaren PortableApps-Prozess der Version 6.0.0.29140 (PID 106776, Elternprozess Computer-Use-Helfer, ohne Projektargument). Nur dieser zeitgleich gestartete Fehlversuch wurde beendet. Die Fensterinventur zeigte danach weiter allein das ausgeschlossene alte Projektfenster auf PID 81416/8877; Port 52390 lauscht nicht. Kein Projektwechsel, G0, Manifest, Extension-Handshake oder Write. A1 ist laut Datei bis 06:53:19Z befristet, aber ohne passenden Host nicht ausführbar. Detail: docs/OPENCODE_MODEL_AND_NATIVE_GATE_20261023T0650Z.md.

## 2026-10-23T06:53:37Z — A1 abgelaufen

Die in docs/OPENCODE_NATIVE_A1_DECISION_20261023T063319Z.json protokollierte A1 ist seit 06:53:19Z abgelaufen. Sie wird nicht wiederverwendet. Es gab keinen passenden separaten Bitwig-Host, kein frisches G0, kein Live-Manifest und keine nativen Aufrufe/Writes. PID 81416/Port 8877 bleibt ausgeschlossen; Port 52390 hatte keinen Kandidatenlistener. Jeder spätere native Schreibtest erfordert eine neue konkrete Freigabe und erneut frische Host-/G0-Prüfungen.

## 2026-10-23T09:11Z — DAWproject-Wiederverwendung und erneuerte A1

Der SongStructure-Exporter wurde erneut lesend geprüft; sein SHA-256 ist unverändert. Die kontrollierte MCP-Portierung bleibt als zusätzliches MCP-Werkzeug außerhalb der 191 Originalverträge. OpenCode/Kilo hat den Export in einem vorherigen normalen CLI-Lauf selbst gewählt. Neue Offlineprüfung: Exporter-Suite 5/5; unabhängige XSD-/Positions-/Notenprüfung 3 Tracks, 12 Clips, 48 Noten, Marker/Starts bei 0/16/32/48 Beats, 16 Beats Dauer. Bericht: docs/OPENCODE_NATIVE_A1_AND_DAWPROJECT_RECHECK_20261023T0911Z.md.

Neue direkte A1 für Kandidat 9d697558-f990-473b-809a-e74f92051e1b, Port 52390, Ablauf 09:20:52Z. PlanOnly besteht; Liveinventur zeigt aber weiter nur den ausgeschlossenen PID 81416/8877, kein Kandidatenlistener und keine installierte Kandidatenextension. Deshalb kein frisches G0, Manifest, Bridge-/MCP-Aufruf oder Write. Die Datei kodiert Arrangementpositionen, native Bitwig-Importbestätigung fehlt. Arranger-Import und direkte Controller-API-Platzierung bleiben getrennt.

## 2026-10-23T09:23Z — Erneuter Startversuch und kostenloser Router-Kataloglauf

Der exakt freigegebene Full191-Portable-Starter wurde innerhalb der A1 einmal gestartet, lieferte aber BITWIG_START_NOT_CONFIRMED: kein Kandidatenprozess, kein eigenes Fenster, kein Listener auf 52390. Sky zeigte nur das alte Projekt im ausgeschlossenen PID 81416/8877. Die A1 lief bis 09:20:52Z ab; es gab kein G0, keine Bridge-/MCP-Anfrage und keinen Write.

OpenCode CLI 1.18.32 mit dem im Kilo-Katalog aktiven, tool-call-fähigen Modell kilo/nvidia/nemotron-3.5-lightning:free (Metadatenkosten Input/Output 0) fand und beschrieb alle sechs benötigten Originalverträge über Gruppen, sieben Suchen und Describe. Der CLI-Lauf endete dennoch nach 120s ohne Abschlussantwort: MODEL_RUN_INCOMPLETE, kein kompletter MODEL_TOOL_CHOICE_PASS, null Originaldispatches und native Calls. Der globale OpenCode-Hash blieb unverändert. Bericht: docs/OPENCODE_NATIVE_RECHECK_AND_KILO_MODEL_RESULT_20261023T0923Z.md.
## 2026-10-23T09:43Z — Computer Use erreichbar; A1 abgelaufen

node_repl mit @oai/sky kann Windows-Apps inventarisieren; das einzige Bitwig-Fenster gehört weiterhin zum ausgeschlossenen PID 81416 / Port 8877 und wurde nicht aktiviert oder bedient. Der zuvor fehlende Computer-Use-Endpunkt ist damit geklärt. Die 09:00:52Z-A1 endete 09:20:52Z; kein neuer Hoststart, G0 oder nativer Aufruf. Der Portable-Sandbox-Starter wurde auf -PrepareOnly umgestellt, damit die App nach gültiger A1 über sky.launch_app gestartet werden kann. AST-Parse und -PlanOnly bestanden ohne Dateien/Prozess. Details: docs/COMPUTER_USE_RECHECK_AND_PORTABLE_PREP_20261023T0943Z.md.
## 2026-10-23T09:57Z — Frische A1; Sandboxstart ohne neuen Bitwig-Host

Die 09:46–10:06 UTC-A1 wurde für den freigegebenen Kandidaten geprüft. Sandbox-Starter korrigiert: UTC-Zeitparser, APPDATA-Zeilenprüfung und isolierter Companion-Starter. AST-Parse, PlanOnly, frische A1 und Zurückweisung der abgelaufenen A1 bestanden. Zwei @oai/sky-Startversuche erzeugten jedoch kein neues Bitwig-Fenster/Prozess; Port 52390 blieb frei. Nur das alte ausgeschlossene PID 81416/8877 blieb sichtbar. Daher kein frisches G0, keine Extension-Prüfung, kein MCP-Aufruf und keine Writes (0 native Calls). Bericht: docs/OPENCODE_NATIVE_A1_PORTABLE_LAUNCH_BLOCK_20261023T0957Z.md.

## 2026-10-23T10:28Z — Kandidatenhost weiterhin nicht isoliert

Passiver `@oai/sky.list_windows`-Snapshot zeigte ein Bitwig-Fenster: `MCP TEST OpenCode A1 20261022`. Lokale Prozessinventur: einziges `BitwigStudioApp.exe` PID 81416, Pfad `C:\Program Files\Bitwig Studio\bin\BitwigStudioApp.exe`, Startzeit 22.10.2026; Kandidatenport 52390 ohne Listener. Der Sandbox-PortableApps-Launcher protokollierte `EXE launcher started` und `BAT exited with code 0`, aber danach existierte kein separater Kandidatenprozess. Launcher-Konfiguration nennt `ProgramExecutable=App\BitwigStudio6\Bitwig Studio.exe` und `WaitForProgram=true`; diese Metadaten beweisen weder eine separate Instanz noch, ob der Aufruf an den alten Host weitergereicht wurde. Der mögliche Single-Instance-Handoff bleibt deshalb `UNKNOWN`.

Bitwigs aktueller User Guide beschreibt mehrere geöffnete Projekte als Tabs im selben Fenster ([Working with Multiple Projects](https://www.bitwig.com/userguide/latest/working_with_multiple_projects/)); die geprüften offiziellen Unterlagen belegen keine getrennte Prozessinstanz oder einen passenden Kommandozeilenschalter. Der alte Host wurde nicht aktiviert oder kontaktiert. A1 lief 10:26:06Z ab; daher kein G0 und kein Nativecall. Den Portable-Launcher ohne neue sichere Isolationsmethode nicht erneut gegen diesen Host starten.

## 2026-10-23T10:38Z — Startguard korrigiert

Drei vorbereitete Full191-PowerShell-Starter blockierten zuvor nur Prozesse aus dem PortableApps-Pfad. Der tatsächliche laufende Bitwig-Prozess stammt aus `C:\Program Files\Bitwig Studio`, sodass der alte Guard eine mögliche Single-Instance-Weiterleitung nicht verhinderte. Die Starter weisen nun alle Prozesse mit Namen `Bitwig*.exe` zurück, unabhängig vom Pfad; direkte `Process.Start`-Aufrufe prüfen Prozessbestand und Port nochmals unmittelbar vorher. PlanOnly erkennt aktuell drei Bitwig-Prozessnamen und blockiert ohne Sandbox-/Prozessstart. Der alte Handoff bleibt `UNKNOWN`, und das ist kein Nachweis für getrennte Instanzunterstützung. Vollständiger Offlinebeleg: `docs/BITWIG_PORTABLE_LAUNCH_PROCESS_GUARD_20261023.md`.

## 2026-10-23T10:52Z — Erneute Hostidentitätsprüfung

Eine neue 20-Minuten-A1 galt von 10:42:53Z bis 11:02:53Z für Port 52390 und den isolierten Full191-Kandidaten. Um 10:52:27Z sah `@oai/sky.list_windows` weiterhin nur `MCP TEST OpenCode A1 20261022`; PID 81416 hielt den ausgeschlossenen Port 8877. Port 52390 hatte keinen Listener. Daher wurde G0 nicht ausgeführt. Keine Aktivierung des alten Tabs und keine Native-/Bridge-/MCP-Aufrufe. Die Freigabe ist kein G0- oder Hostnachweis. Entscheidungsbeleg: `docs/OPENCODE_NATIVE_A1_DECISION_20261023T104253Z.json`.
## 2026-10-23T10:56Z — API-25-Arranger-Enumeration

Der lokale Javadoc-Helper verwendete C:\Program Files\Bitwig Studio\resources\doc\control-surface\api (API 25). Arranger erweitert TimelineEditor; die veröffentlichten Mitglieder enthalten keine Arranger-Clipbank. TimelineEditor bietet nur Zoom-/Scrollleistensteuerung. ControllerHost.createArrangerCursorClip(int,int) liefert den aktuell ausgewählten Arranger-Clipcursor; createArrangerClip ergibt NO_MATCH. Clip exponiert ausgewählte Clipinhalte, aber keine vollständige Timeline oder Clipstartposition. Diese Suche verifiziert keinen alternativen internen Bitwig-Weg, grenzt aber den öffentlichen Controller-API-Readback ein.

Ein Offlinekonsistenzcheck des archivierten DAWproject-Readbacks bestätigt nur vier Track- und fünf Cue-Marker-Teilbelege aus dem früheren Scope. Die Arranger-Timeline blieb unvollständig (20 erwartete Clips, tatsächliche Anzahl unbekannt); Notenread TARGET_NOT_FOUND, 648 erwartete Noten. Der Gesamtreadback ist quarantänisiert. Kein aktueller Native-Aufruf. Vollständiger Bericht: docs/ARRANGER_DAWPROJECT_AND_API_READBACK_AUDIT_20261023T1056Z.md.
## 2026-10-23T11:16Z — DAWproject bleibt separater Importpfad

Der Free-Modell-CLI-Lauf erzeugte eine XSD-valide DAWproject-Datei mit vorpositionierten Arrangementclips und Abschnittsmarkern. Keine der Dateien wurde in Bitwig geöffnet; das löst weder die öffentliche Arranger-Create-/Place-Grenze des Controller-API-25 noch belegt es nativen Import. Exakte native Timeline-Positionen, Geräte, Wiedergabe und Persistenz bleiben offen. Siehe docs/OPENCODE_DAWPROJECT_MODEL_TOOL_CHOICE_20261023T1116Z.md.

## 2026-10-23T13:31Z — DAWproject-Titel vorhanden, Bitwig-Zuordnung offen

Der eigens erzeugte G0-Shell enthält den erwarteten Projekttitel als `metadata.xml`-`Title`; `Project.xsd` definiert kein separates Namensattribut am `<Project>`-Root. Sowohl der SongStructure-Exporter als auch der portierte MCP-Exporter schreiben diesen Metadaten-Titel. Der Bitwig-Öffnungsversuch zeigte keinen Projekttab, daher ist unbestätigt, ob Bitwig `MetaData.Title` als `application.projectName` übernimmt. Save/Save As wurde nicht ausgeführt. Bericht: `docs/DAWPROJECT_IMPORT_RECHECK_20261023T1331Z.md`.

## 2026-10-23T13:37Z — Metadaten-Titel offline abgesichert

Die gezielte Exporter-Suite besteht erneut mit 6/6 Tests (`OFFLINE_PASS`). Der Shell-Test prüft nun ausdrücklich `<Title>MCP TEST OpenCode Full191 A1 20261023</Title>` in `metadata.xml`. Das sagt nichts über Bitwig-Import oder Projektidentität zur Laufzeit aus.

## 2026-10-23T13:50Z — DAWproject-Shell visuell in Bitwig angekommen

Bitwig 6.1.0.22652 zeigt den erwarteten Projekttitel und `MCP Full191 Seed`; die sichtbare Arrangerfläche ist leer. Das bestätigt visuell einen begrenzten DAWproject-Import der Shell, keine Controller-API-Fähigkeit und keine unabhängigen Noten-/Marker-/Positionswerte. Der Host ist an den ausgeschlossenen Port 8877 gebunden; voller native MCP-Test bleibt offen. Speicherdialog meldet ungespeicherte Änderungen; nicht entschieden.

## 2026-10-23T11:27Z — Aktueller Native-Gate und OpenCode-Modellbeleg

Eine passive Sky-Fensterabfrage sah nur das alte Bitwig-Projekt MCP TEST OpenCode A1 20261022; Kandidatenextension, separate TEST-Instanz und Port 52390 fehlen. Port 8877 gehört zum ausgeschlossenen PID 81416. Diese Instanz wurde weder fokussiert noch kontaktiert. Die A1 11:01:33–11:21:33Z ist abgelaufen; es gab keine Bridge-/MCP-/Nativecalls. OpenCode kann im katalog-only Router alle sechs vorgesehenen Originalverträge mit einem kostenfrei gelisteten Modell finden und abrufen; dies beseitigt die fehlende Bitwig-Instanz oder Arranger-API-Grenze nicht. Belege: docs/OPENCODE_NATIVE_A1_G0_BLOCK_20261023T1109Z.md und docs/OPENCODE_ROUTER_MODEL_TOOL_CHOICE_20261023T1125Z.md.

## 2026-10-23T11:38Z — Kandidateninstallation erneut abgegrenzt

Documents/Bitwig Studio/Extensions enthält eine ältere Bitwig-API-MCP-OpenCode-Test.bwextension, jedoch nicht das freigegebene Bitwig-API-MCP-OpenCode-Full191-Test.bwextension. Die ältere Datei blieb unangetastet. Passiv geprüft: PID 81416/Port 8877 hält weiterhin die ausgeschlossene Altinstanz; Port 52390 ist nicht gebunden. Kein neuer Host, G0 oder Bridgekontakt. Die vorangegangene A1 ist abgelaufen. Siehe docs/OPENCODE_NATIVE_A1_G0_BLOCK_20261023T1109Z.md und docs/OPENCODE_MINIMAX_FREE_RECHECK_20261023T1138Z.md.

## 2026-10-23T11:40Z — Full191-Extension stimmt mit keiner installierten Datei überein

Quellarchiv: drafts/opencode-dynamic-tool-router-20261021/full191-isolated-test-20261023T043803877Z-d710a6f3/Bitwig-API-MCP-OpenCode-Full191-Test.bwextension, SHA-256 6d8ae4807e5eeb50740b476b244abbc01efede24281f86517e8bead78d32c9b8. Read-only Hashvergleich mit allen vier Dateien im Bitwig-Extensions-Ordner: kein Treffer. Die ältere Bitwig-API-MCP-OpenCode-Test.bwextension wurde weder ersetzt noch für den Kandidatentest verwendet. Port 52390 weiterhin nicht gebunden; nur ausgeschlossener PID 81416/8877 vorhanden. Details: docs/OPENCODE_OPENROUTER_COHERE_FREE_20261023T1139Z.md.

## 2026-10-23T11:47Z — neue A1-Antwort, Kandidatenhost fehlt

Der Nutzer bestätigte erneut eine 20-Minuten-A1 für genau sechs Full191-Writes am Kandidaten `9d697558` / Port 52390. Die Freigabe blieb ungenutzt: passive Prozess-/Portinventur zeigte weiter PID 99820/95256/81416, Port 8877 bei ausgeschlossener PID 81416, keinen Listener 52390 und nur das alte Bitwig-Fenster `MCP TEST OpenCode A1 20261022`. Die Full191-Extension liegt nur im Quellarchiv, nicht im Extensions-Ordner. Kein neuer G0, keine MCP-/Bridgecalls, keine Writes, kein NATIVE_PASS. Einzelheiten: `docs/OPENCODE_NATIVE_A1_RENEWAL_20261023T1147Z.md`.
## 2026-10-23T11:53Z — aktualisierter OpenRouter-Free-Katalog und einzelner Gemma-Free-404

OpenCode 1.18.32 listete `openrouter/google/gemma-4-26b-a4b-it:free` aktiv, toolcall-fähig und mit 0/0-Kostenmetadaten. Ein einzelner normaler CLI-Modelllauf mit abgeschaltetem Fallback endete mit HTTP 404 vor Toolwahl; MCP-Discovery war verbunden, aber Toolaufrufe/Originaldispatches/Bitwig-Aufrufe blieben null. Keine Wiederholung. MiniMax M3.1 Flash ist aktuell ohne `:free` und mit positiven Kostenmetadaten gelistet; kein Paid-Aufruf. Beleg: `drafts/opencode-dynamic-tool-router-20261021/runs/catalog-only-model-choice-20261023T115249562Z-1e779983/MODEL_TOOL_CHOICE_RESULT.json`; Bericht: `docs/OPENCODE_OPENROUTER_GEMMA_FREE_20261023T1153Z.md`.
## 2026-10-23T12:42Z — Globales OpenCode-Profil und Arranger-API geprüft

Das tatsächlich installierte Profil (Hash `c0185fffe982c31447aaeb552022610e7794949059283fd1ee218e6b6d45c45c`) löst `slim-router` mit `kilo/cohere/north-mini-code:free` und genau vier Routertools auf; global bleibt `bitwig-slim` katalog-only, da kein Live-Manifest gesetzt ist. Der Free-Katalogrefresh ergab aktiv/toolcall/0-0, Kontext 256k/Ausgabe 64k, ohne Inferenz. Lokale Bitwig-6.1.0.22652-Javadocs (API 25) bestätigen `createArrangerCursorClip` als Auswahlcursor und zeigen keinen direkten Arranger-Clip-Create-/Place-Setter; Launcher-Create- und Slot-/Szenen-Methoden sind davon getrennt. Frische UI-/Prozessinventur: nur der alte ausgeschlossene PID 81416/8877, kein Kandidat 52390, kein installierter Full191-Build. A1 lief 12:33:38Z ungenutzt ab. Kein G0, Manifest, Modellrequest oder Nativewrite. Details: `docs/OPENCODE_PROFILE_AND_ARRANGER_AUDIT_20261023T1242Z.md`.

## 2026-10-23T14:27Z — G0-Event-Scope ist ein MCP-Transportfehler

Der bisherige Full191-Kandidat setzte keine extensionInstanceId im Event-Umschlag. Die bestehende event-origin-Prüfung verwirft darum seinen State-Frame, bevor der G0-Projektname geprüft werden kann. Das ist ein Fehler im Extension/Bridge-Protokoll, kein Beleg für eine Bitwig-API-Grenze. Der Extension-Scope-Fix ist offline gebaut und geprüft. Unverändert: Der öffentliche API-25-Arranger besitzt keinen belegten direkten Clip-Create-/Place-Setter; DAWproject bleibt ein separater Importweg und sein nativer vollständiger Readback fehlt.
## 2026-10-23 19:05 UTC — API-25-InsertionPoint gegen Arranger-Placement abgegrenzt

Lokale Bitwig-6.1-Javadocs API 25 geprüft (Skill query_api.ps1): InsertionPoint beschreibt allgemeine Drag-and-drop-ähnliche Einfügeziele. copySlotsOrScenes/moveSlotsOrScenes bearbeiten Slots oder Szenen an einem solchen Ziel. Alle dokumentierten Methoden, die InsertionPoint zurückgeben, wurden paketweit aufgelistet: ClipLauncherSlotOrScene.replaceInsertionPoint/nextSceneInsertionPoint/previousSceneInsertionPoint, Device.before/after/replaceDeviceInsertionPoint, DeviceChain.startOf/endOfDeviceChainInsertionPoint, DrumPad.insertionPoint sowie Track.before/afterTrackInsertionPoint. Keine davon kommt von Arranger oder TimelineEditor. Die Slot-/Scene-Ziele sind Launcher-Orte; Geräte-/Trackziele betreffen ihre jeweiligen Strukturen.

Arranger hat 24 dokumentierte Mitglieder; TimelineEditor hat 14 Zoom-/Scrollbar-Mitglieder. ControllerHost.createArrangerCursorClip liefert nur den Cursor des aktuell ausgewählten Arranger-Clips und keinen globalen Einfügepunkt oder Clipstart. createArrangerClip und createInsertionPoint/getInsertionPoint haben in der installierten API-25-Javadoc keinen Treffer. Daraus folgt kein öffentlicher direkter API-Weg für absolute Arranger-Clipplatzierung. DAWproject-Dateiimport und der unterstützte UI-Weg Launcherclip in den Arranger kopieren bleiben getrennte Optionen.

Status: OFFLINE_PASS für den lokalen Javadoc-Abgleich; kein Bitwig-Aufruf, kein Import, keine UI-Eingabe, kein Modellaufruf, kein NATIVE_PASS. SongStructure-Original bleibt unberührt. Bericht: docs/ARRANGER_INSERTION_POINT_API25_AUDIT_20261023T1905Z.md.

Ergänzung nach zusätzlicher API-25-Abfrage: Clip hat 61 dokumentierte Mitglieder und beschreibt Zugriff auf Clipinhalte. setStep(int,int,int,...) fügt eine Note über das lokale Step-/Key-Raster ein; der API-Reader fand keine getStart/setStart/setTime/setStartPosition/arrangerPosition. getLoopStart/getPlayStart betreffen Clipinhalt bzw. Wiedergabegrenzen und sind kein globaler Arrangement-Start. Das stützt die Trennung zwischen Noteninhalt und globaler Arranger-Position, ersetzt aber keinen vollständigen Beweis über undokumentierte interne Bitwig-Funktionen.


## 2026-10-23 — Laufzeitblock für den nativen Test (keine API-Grenze)

Die aktuelle Blockade ist operativ: Desktop Commander offline; Computer-Use-Metadaten zeigten den alten Projekttitel, aber das Fenster ließ sich auch nach Refresh nicht öffnen. Windows-Prozess- und Listenerinventur fand keinen Bitwig-Host. Die A1 war PID 110112/Port 63949 zugeordnet und darf nicht auf einen neuen Host übertragen werden. Zudem stimmt der aktuelle Live-Backend-Sourcehash 73891f4a1392919919931136981093c0808966bd3b2e75837cb536e4a4d92eb6 nicht mit dem Kandidatenhash 750e137c7385f40241220daf5da8b4aab3baee7d92756cb2ae2774e47e55f34c überein. Daher kein frisches G0/Write und weiterhin kein NATIVE_PASS.

Diese Blockade ändert den API-25-Befund zur direkten Arranger-Platzierung nicht und ist selbst keine Bitwig-API-Einschränkung. Bericht: docs/OPENCODE_FREE_MODEL_TOOL_CHOICE_AND_NATIVE_RECHECK_20261023T1926Z.md.

## 2026-10-23 20:13 UTC — Full191 Native-Recheck

Frisches G0 auf Bitwig 6.1.0 / PID 48512 / Port 63949 / Projekt `MCP TEST OpenCode Full191 A1 20261023` bestanden; drei Scope-Reads bestätigt. Nach dem Fix der Snapshot-Retry-Kennzeichnung passierte ein `bitwig_transport(action=get)` den normalen Vier-Werkzeug-Router als `NATIVE_READ_PASS`; 191 Originalverträge blieben auffindbar. Die erste separate Session mit `MUSIC_WORKFLOW_RESULT_NOT_CERTAIN` bleibt gehalten und wurde nicht wiederverwendet. Keine Musik-Writes, kein `NATIVE_PASS`.

Der verifizierte Track-Read zeigte den geschützten Seedtrack `MCP Full191 Seed` mit `arm=true`. Da der `bitwig_create_track`-Vertrag eine mögliche Änderung bestehender Arm-Zustände meldet und A1 Änderungen am Seedtrack ausschließt, wurden alle sechs Writes gestoppt. Nächster sicherer Schritt: frisches, ungespeichertes TEST-Projekt ohne scharfgeschaltete Bestandsspur einrichten und erst danach frisches G0/A1 für genau diesen Prozess/Projektscope binden. Kein Save, Reopen oder Arranger-Write.

OFFLINE_PASS: 45/45 gezielte Registry-/Workflow-/Manifesttests; G0-Collector, Manifest-Issuer und Read-Client syntaxgeprüft. Einzelbeleg und Artefaktpfade: `docs/OPENCODE_NATIVE_TRANSPORT_GATE_FIX_AND_A1_RECHECK_20261023T2013Z.md`. Obsidian wurde nicht geändert; Repository-Fallback siehe `docs/SECOND_BRAIN_PENDING_20261022.md`.
## 2026-10-23 20:51 UTC — DAWproject-Export ist noch kein Bitwig-Importbeleg

Der kontrollierte SongStructure-Exporter erzeugt jetzt eine XSD-valide DAWproject-Datei mit Spuren, Arrangement-Clips, relativen MIDI-Noten und Abschnittsmarkern. Der normale globale OpenCode-Agent wählte das Exporttool selbständig. Das belegt keine Bitwig-Änderung: Es gab keine Bridgecalls und keinen nativen Import/Readback. Instrumente/Plugins werden nicht eingebettet; 4/4 ist fest. Import und direkte Controller-API-Platzierung bleiben getrennte offene Wege. Bericht: docs/DAWPROJECT_SCHEMA_FIX_AND_GLOBAL_OPENCODE_MODEL_PASS_20261023T2051Z.md.

## 2026-10-24 00:40 CEST — aktueller operativer Block ist kein API-Limit

Der öffentliche Arranger-/Controller-API-Befund bleibt unverändert. Der aktuelle Musiktest wurde aus Scope-Sicherheitsgründen vor Writes gestoppt: unabhängiger Readback bestätigt den bestehenden Seedtrack `arm=true`; ein leeres TEST-Projekt ist über den Bridge-Scope noch nicht angekommen. Das ist ein Projekt-/UI-Zustandsblock, keine neu festgestellte Bitwig-API-Grenze. Details: `docs/OPENCODE_NATIVE_PROJECT_RECHECK_20261024T0040CEST.md`.
## 2026-10-24 01:30 CEST / 2026-10-23 23:30 UTC — UI verfügbar, Scopeblock bleibt operativ

Die frühere Aussage, Computer Use könne Bitwig nicht targetieren, ist für den aktuellen Turn überholt: eine frische @oai/sky-Fensteraufnahme war möglich. Sie zeigte jedoch weiter die armed Spur MCP Full191 Seed; daher wurde kein Bridge-Write versucht. Das ist keine Bitwig-API-Grenze. Die frühere A1-/Manifestfrist ist abgelaufen; der nächste native Schritt benötigt frisches G0 und eine exakt passende neue Manifestbindung.
## 2026-10-24 01:40 CEST / 2026-10-23 23:40 UTC — Host/Projektblock, keine neu festgestellte API-Grenze

Der aktuell sichtbare Tab New 4 hat Standardspuren und Inst 1 armed. Prozess PID 48512 läuft, aber der Kandidatenport 63949 ist nicht gebunden; weitere bekannte Kandidatenports sind ebenfalls nicht aktiv. Es wurde kein Bridgecall ausgeführt. Der frühere Arranger/API-Befund bleibt unverändert; aktuelle Sperre ist Projekt-/Controller-Lifecycle und fehlende Listenerbindung, nicht eine neue Bitwig-API-Grenze. Bericht: docs/OPENCODE_NATIVE_NEW4_NO_BRIDGE_20261024T0140CEST.md.

## 2026-10-24 01:44 CEST — kein neuer API-Befund

## 2026-10-24 01:44 CEST / 2026-10-23 23:44:50 UTC — frisches G0 beobachtet den gebundenen TEST-Frame nicht

Ein einmaliger read-only G0-Lauf für Bitwig 6.1.0, PID 48512, Port 63949, Extension-ID 2c13dbcd-651b-4767-9144-08d9780a9cd1 und Build f84cef9ce419c2456b43a5d9f874b900274856bfdf3eb73c92db3c17f6f4d5e6 verband sich mit dem erwarteten Host/Build. Die Bridge lieferte 28 State-Frames; 0 entsprachen dem G0-gebundenen Titel „MCP TEST OpenCode Full191 A1 20261023“. Ergebnis: NATIVE_G0_EXPECTED_PROJECT_NOT_OBSERVED / BLOCKED. Es wurden 0 G0-Scope-Reads, 0 Routercalls und 0 Writes ausgeführt; kein Manifest wurde erstellt. Kein Track-/Arm-/MIDI-/Device-/Markerstatus ist für den aktuellen Projektscope bestätigt.

Die letzte A1 endete 2026-10-23 23:33:24 UTC und wurde nicht wiederverwendet. Computer-Use-Fensterdaten widersprachen sich; ein aktueller Screenshot gelang nicht, daher ist der tatsächliche Projekttitel weiterhin nicht bestätigt. Vollbeleg: docs/OPENCODE_NATIVE_FRESH_G0_PROJECT_MISMATCH_20261024T014450CEST.md. Keine Codeänderung und keine Testsuite in diesem Schritt.

Diese Sperre stammt aus dem aktuellen Scope-/Projektframe, nicht aus einer nachgewiesenen Controller-API-Grenze. Arranger-API- und DAWproject-Befunde bleiben unverändert.


## 2026-10-24 01:49 CEST — Scope-Gate, kein API-Limit

## 2026-10-24 01:49 CEST — zweiter read-only G0 weiterhin ohne exakten Projektframe

Ein weiterer, ausdrücklich read-only G0-Capture nach kurzer Wartezeit verband sich am 2026-10-23 23:49:09 UTC mit PID 48512 / Port 63949 und dem erwarteten Extensionbuild. Wieder 28 State-Frames, 0 exakte Frames für „MCP TEST OpenCode Full191 A1 20261023“, 0 Scope-Reads, 0 Manifest, 0 Routercalls und 0 Writes. Ergebnis weiterhin BLOCKED; tatsächlicher Projektname und Inhalt bleiben unbestätigt. Die G0-Entscheidung ist nun abgelaufen. Die separate A1 war bereits um 23:33:24 UTC abgelaufen und wurde nicht benutzt.

Zweiter Fehlerbeleg: drafts/opencode-dynamic-tool-router-20261021/preflights/G0_FULL191_CAPTURE_FAILED_20261023T234909.877Z_73a214cc-5384-46dc-9c8a-978bf75aedbf.json. Gesamtbericht: docs/OPENCODE_NATIVE_FRESH_G0_PROJECT_MISMATCH_20261024T014450CEST.md. Ab jetzt keine weiteren Livecalls mit dieser alten Bindung. Benötigt werden der exakte aktive leere TEST-Titel sowie neue scopegebundene G0- und A1-Entscheidungen.

Kein neuer Befund zur Arranger- oder Controller-API.


## 2026-10-24 01:58 CEST — New 4 und Router-Isolation-Gate

Frisches read-only G0 bestätigte PID 48512/Port 63949 und exakt New 4 (1/1 passender Frame, 3/3 Scope-Reads; Root 2ccdd8c7-ed1b-45f0-a013-2dbbf3559d88). Die UI zeigte New 4*, Standardspuren Inst 1 und Audio 2, drei Launcher-Szenen und Inst 1 armed; Arm ist hier nur visuell beobachtet, nicht über die Bridge gelesen. Der Manifestvalidator weist New 4 in einem gezielten OFFLINE_PASS mit LIVE_SESSION_PROJECT_NOT_ISOLATED_TEST ab, bevor Host- oder Backendkontakt erfolgt. Kein Manifest, Routercall oder Native-Write. Die A1 endete 23:33:24Z und wurde nicht wiederverwendet. Bericht: docs/OPENCODE_NATIVE_G0_NEW4_GATE_20261024T0154CEST.md; G0-Rohbeleg ist dort verlinkt. Kein NATIVE_PASS; Musikworkflow, Modelltoolwahl, Arranger und Save/Reopen bleiben offen.

## 2026-10-24 00:05 UTC — Bridge-Scope bleibt New 4

Der frische read-only G0 für MCP TEST OpenCode Full191 A1 20261023 beobachtete in 29 Frames keinen exakten Zielframe und führte 0 Scope-Reads aus. Die noch gültige, read-only Entscheidung für New 4 bestätigte direkt danach New 4 mit 3/3 Scope-Reads, PID 48512/63949 und unverändertem Full191-Build. UI-Fenster-/Accessibility-Daten widersprachen sich; der Bridge-Readback ist maßgeblich. A1 abgelaufen; 0 Manifest, 0 Routercalls, 0 Writes. Vollbeleg: docs/OPENCODE_NATIVE_G0_REBIND_CURRENT_SCOPE_20261024T000516Z.md.

## Arranger: DAWproject-Austauschweg ist getrennt von Controller-API — 2026-10-24

Der vorhandene SongStructure-basierte DAWproject-Exporter kodiert Arrangement-Lanes, Clipstarts/-längen, cliprelative MIDI-Noten und Marker. Nach einem erfolgreichen Import können dadurch Clips an den codierten Positionen liegen; dies umgeht jedoch nicht die fehlende belegte direkte Platzierungsfunktion für einzelne Clips in einem bereits offenen Projekt. Der aktuelle Modellartefakt-Import und die vollständige Bitwig-Timeline sind nicht nativ bestätigt. Nicht als native Arrangerfähigkeit werten. Siehe docs/OPENCODE_NATIVE_SCOPE_RECHECK_AND_DAWPROJECT_20261024T0040Z.md.

## 2026-10-24 04:33 UTC – neue Fehlergrenze getrennt von API-Limit

Der aktuelle `TARGET_NOT_FOUND` beim Lesen/Einfügen eines Devices ist noch keiner öffentlichen Bitwig-API-Grenze zugeordnet. Der Scope ist wegen `router_returned_unconfirmed` gehalten; weitere Nativecalls dort unterbleiben. Dies verändert den bekannten Arranger-Befund nicht: DAWproject-Dateiimport ist ein eigener Austauschweg und kein Beweis für direkte Clip-Platzierung im geöffneten Projekt. Details: `docs/OPENCODE_NATIVE_MUSIC_WORKFLOW_PARTIAL_20261024T0420Z.md`.

## 2026-10-24 04:46 UTC – Cursor-Fehler ist implementierungsseitig behandelbar

Quellcode und Offlinefixture bestätigen, dass ein Getter auf `cursorTrack.channelId` bei `exists=false` in der Extension `TARGET_NOT_FOUND` auslösen kann. Die Node-Fokuslogik wurde so geändert, dass sie diesen Getterzustand nicht mehr abfragt. Dies ist ein OFFLINE_PASS und keine öffentliche Bitwig-API-Grenze; konkrete Liveursache und korrigierter Nativepfad bleiben ungeprüft. Der separate direkte Arranger-Platzierungsbefund bleibt unverändert.

## 2026-10-24 06:55 UTC – Modell-Exportpass ändert keine Arranger-API-Aussage

Ein kostenloser OpenCode-Modelllauf erzeugte über den separaten DAWproject-Exporter eine unabhängig lesbare Datei mit zwei Spuren, vier zeitplatzierten Clips, 16 relativen MIDI-Noten und zwei Abschnittsmarkern (`OFFLINE_PASS`). Der Modellserver meldet 0 Bitwig-Aufrufe; Import und native Clippositionen bleiben ungeprüft. Das ändert weder die bekannte fehlende öffentliche direkte Arranger-Clipplatzierung noch den Unterschied zwischen Dateiaustausch und Controller-API.

Der UI-Titel des vorgesehenen TEST-Projekts ist inzwischen frisch sichtbar. Der aktuelle NativeFix-Build 7e080119 auf Port 60783 ist aber nicht geladen; alte Ports sind kein Ersatz. Daher keine neue G0-/Native-Aussage. Details: `docs/OPENCODE_MODEL_DAWPROJECT_EXPORT_AND_NATIVE_GATE_20261024T0655Z.md`.

## 2026-10-24 07:11 UTC – UI-Rebind stoppt Installation vor G0

Der Nutzer bestätigte unmittelbar die additive NativeFix-Installation. Computer Use konnte das Explorer-Fenster nicht an den aktuellen Handle binden (`window id 56890594 was not found`); die einmalige Fensterlisten-Wiederherstellung lieferte alte/uneindeutige Explorer-Fenster. Es gab keine Eingabe und keine Dateiablage. Die Zieldatei bleibt nicht vorhanden; PID 48512 hat keinen Listener 60783. Desktop-Commander-Prozessread und Computer-Use-Fensterinventur widersprechen sich beim Projekttitel (Native 20261024 vs. Full191 A1 20261023). Daher kein frisches G0, keine Bridge-/Routercalls und keine Writes. Kein API-Befund und kein NATIVE_PASS; der Blocker liegt bei UI-Handle/Buildbindung.

## 2026-10-24 08:31 UTC – Leeres TEST-Projekt hat noch keinen Clip-Slot

Die frische Native-Abfrage meldet in `MCP TEST OpenCode Native 20261024` 0 Scenes und 0 Launcher-Slots. Der vorhandene echte `bitwig_create_note_clip`-Handler verlangt einen vorhandenen Track-/Scene-Slot und erzeugt keine Scene implizit. Das ist aktuell eine Projektvoraussetzung, keine belegte fehlende Bitwig-API-Funktion. Vor dem Clip braucht es eine separat autorisierte `bitwig_create_scene`-Operation mit `expectedCount=0`; der spätere Clip wird bei erfolgreicher Rücklesung Szene 0 adressieren. Beleg: `docs/OPENCODE_NATIVE_G0_TRACK_POLYSYNTH_AND_EMPTY_SCENES_20261024T0831Z.md`.
## 2026-10-24 09:01 UTC — Neues G0 und unabhängiger Track-/Polysynth-Readback

Fresh G0 `G0_SCOPE_VERIFIED_READ_ONLY` bestanden: 3/3 Scope-Reads, exakter Frame für `MCP TEST OpenCode Native 20261024`, PID 48512/Port 60783, 0 Writes. Ein neuer unabhängiger direkter Full191-Backend-Readlauf ist `NATIVE_READ_PASS`: genau eine bereits vorhandene Instrumentenspur (ID `37458c0e-7b9b-4648-9fc5-e1f5c025cef4`, `arm=true`) und ein Polysynth auf Index 0 wurden separat bestätigt; Track/Device bleiben unverändert. Transport-/Automationflags aus. Szenen und Launcher-Slots sind 0.

`bitwig_create_note_clip` verlangt einen schon vorhandenen ClipLauncher-Slot; der Backend-Guard verweigert Index 0 bei `totalItems=0`. Daher enthält die neue noch ausstehende A1-Anfrage zusätzlich genau eine `bitwig_create_scene(expectedCount=0)`-Vorbedingung vor den drei MIDI-Writes. Bis zur Antwort kein Write. Deterministischer Backend-Read, kein Modelltoolwahl-Beleg. Vollbericht: `docs/OPENCODE_NATIVE_G0_TRACK_DEVICE_READ_20261024T0901Z.md`; G0: `drafts/opencode-dynamic-tool-router-20261021/preflights/G0_FULL191_SCOPE_VERIFIED_READ_ONLY_20261024T090044.011Z_eb3a63f4-a424-4b31-b3c9-2182b9aacce2.json`; Native-Reads: `drafts/opencode-dynamic-tool-router-20261021/runs/native-g0-track-device-read-20261024T090053202Z-277dc340/RESULT.json`.
## 2026-10-24 09:10 UTC — Scope erneut frisch gebunden, MIDI-Writes weiter wartend

Ein neues read-only G0 bestand erneut für PID 48512/Port 60783, Build `7e080119…`, Projekt `MCP TEST OpenCode Native 20261024`, Rootrevision 26; exakter Frame, 3/3 Reads, 0 Writes. Neuer unabhängiger direkter Full191-Readback `NATIVE_READ_PASS`: bestehende Instrumentenspur und Polysynth bestätigt, arm=true; Transport-/Automationsflags aus; Szenen/Slots weiterhin 0/0. Die Szene bleibt notwendige Voraussetzung für den Clip. Keine frische A1-Antwort ist in dieser Fortsetzung eingetroffen; daher keine Writes und keine alte A1. Vollbericht `docs/OPENCODE_NATIVE_G0_TRACK_DEVICE_READ_20261024T0910Z.md`; G0 `drafts/opencode-dynamic-tool-router-20261021/preflights/G0_FULL191_SCOPE_VERIFIED_READ_ONLY_20261024T090952.677Z_a77dc46e-2520-4c37-ac8f-43e63aa5b415.json`; Reads `drafts/opencode-dynamic-tool-router-20261021/runs/native-g0-track-device-read-20261024T091005135Z-9e74d2f7/RESULT.json`.
## 2026-10-24 09:17 UTC — Frisches G0 und Track-/Polysynth-Readback

Neues read-only G0 bestand für PID 48512 / Port 60783, exaktes Projekt Native 20261024 und Rootrevision 26; 3/3 Scope-Reads, 0 Writes. Der unabhängige Full191-Backend-Read bestätigte die bereits vorhandene Instrumentenspur und Polysynth; beide blieben unverändert. Transport/Record/Automation waren aus; Szenen/Slots blieben 0/0. Die frühere A1 wurde nicht wiederverwendet. Da der Clip-Guard einen vorhandenen Slot verlangt, ist eine einzelne bitwig_create_scene(expectedCount=0)-Freigabe zusätzlich zu den drei MIDI-Writes nötig. Eine neue genaue A1 ist angefragt; bis zur Antwort keine Writes. Bericht: docs/OPENCODE_NATIVE_G0_TRACK_DEVICE_READ_20261024T0917Z.md.

## 2026-10-24 10:31 UTC — Launcher-Vorbedingung aktuell bestätigt

Im aktiven Native-TEST-Scope ergab der vollständige unabhängige Read null Szenen und null Launcher-Slots. bitwig_create_note_clip verlangt laut Originalvertrag/Backend-Guard einen vorhandenen Slot; Szene 0 wird nicht stillschweigend erzeugt. Deshalb ist vor den drei MIDI-Writes eine separate einzelne bitwig_create_scene(expectedCount=0)-Freigabe notwendig. Noch nicht freigegeben oder ausgeführt. Das korrigierte G0 verwendete das tatsächlich installierte NativeFix-Archiv (SHA-256 924d522f…5180fa), nicht den älteren Standarddateinamen. Bericht: docs/OPENCODE_NATIVE_G0_TRACK_POLYSYNTH_READ_20261024T1030Z.md.

## 2026-10-24 10:36 UTC — Aktuelle Launcher- und Scope-Bestätigung

Frischer Readback unter Extension-Instanz 7935a547-5cd9-4a9a-b3b1-077a21c2fe16 bestätigt 0 Scenes/Slots. Der Clip-Guard verlangt weiterhin einen existierenden Slot; genau eine leere Scene bleibt nötige Voroperation und ist noch nicht freigegeben. Dieselbe Spur/Polysynth wurden erneut unabhängig gelesen. Rootrevision fiel gegenüber dem 10:30-G0 von 26 auf 2, obwohl Root-ID, Projektname, Host und Build übereinstimmen; Ursache ungeklärt. Bericht: docs/OPENCODE_NATIVE_G0_TRACK_POLYSYNTH_READ_20261024T1035Z.md.

## 2026-10-24 11:25 UTC — Note-Clip-Vorbedingung erneut read-only bestätigt

Im aktuellen TEST-Projekt melden `bitwig_list_scenes` und `bitwig_list_clips` 0 Szenen/Slots. Der reale `bitwig_create_note_clip`-Guard verlangt einen existierenden Launcher-Slot. Deshalb ist vor dem Clip eine einzelne leere Scene mit `expectedCount=0` erforderlich. Das ist eine Backend-/Fixture-Vorbedingung, keine nachgewiesene fehlende Bitwig-API-Fähigkeit. Aktuelle Spur und Polysynth sind NATIVE_READ_PASS; kein Write. Bericht: `docs/OPENCODE_NATIVE_G0_TRACK_POLYSYNTH_READ_20261024T1124Z.md`.

## 2026-10-24 12:22 UTC — MIDI-API reagiert, Router-Verifier meldet UNKNOWN

Unabhängige direkte Full191-Reads zeigen, dass Noten in Bitwig gesetzt und bearbeitet werden. Der vorgelagerte Router-/Music-Workflow-Verifier klassifiziert die mutierenden Aufrufe dennoch `MUSIC_WORKFLOW_RESULT_NOT_CERTAIN` und protokolliert `router_returned_unconfirmed`. Die offene Diagnose liegt derzeit zwischen MCP-Antwort/Resultatnormalisierung und nachfolgendem Readback; dies ist kein Beleg für eine fehlende öffentliche Bitwig-MIDI-API. Keine Write-Wiederholung nach UNKNOWN. Details: `docs/OPENCODE_NATIVE_MIDI_CORE_20261024T1222Z.md`.

## 2026-10-24 12:44 UTC — Fresh G0 und unabhängiger Noten-Read im aktuellen Extension-Scope

Frisches read-only G0 bestand für Bitwig PID 48512 / Port 60783, Projekt `MCP TEST OpenCode Native 20261024`, Root `521ccda7-1823-4ffa-8c30-3cec6cb0cae7` Revision 2, Extension-Instanz `059db779-2a8f-4355-b607-a8f8b5f919a1`, Build `7e0801199c1992203a3d6063a48b6716f082ce9a9fe2a1a4396ca624c5fb2fd2`. Der produktive Vier-Werkzeug-Router entdeckte alle 191 Originalverträge und führte einen gebundenen `bitwig_get_notes`-Read mit verifiziertem Journal aus. Unabhängiger Readback bestätigt vier Noten; die erste hat Velocity 0,7, Dauer 0,75 und Transpose +2, die drei weiteren behalten ihre Werte. Klassifikation für diesen gelesenen Bitwig-Zustand: `NATIVE_PASS`.

Die freigegebenen `bitwig_set_notes`/`bitwig_edit_notes` wurden nicht erneut aufgerufen: beide waren schon zuvor einmal ausgeführt, ihre Routerantworten blieben UNKNOWN, und unabhängige Reads hatten den Effekt bestätigt. Das Retry-Verbot nach UNKNOWN bleibt maßgeblich. Diese Session enthielt null Writes, null Modellaufrufe und null Retries; daher weder MODEL_TOOL_CHOICE_PASS noch neuer Router-Write-PASS. Kein Arranger-, Marker-, Save- oder Reopen-Test. Vollbericht: `docs/OPENCODE_NATIVE_NOTE_READ_CURRENT_INSTANCE_20261024T1244Z.md`.

## 2026-10-24 — UNKNOWN-Quittungen: Ursache eingegrenzt, Diagnostik verbessert

Die beiden MIDI-Schreibläufe sind in den Sessions `22c752ec-b5a3-4b6c-8e4a-ed15578e8359` (`bitwig_edit_notes`) und `0682d03b-8caf-420c-8fb5-ab4945efb584` (`bitwig_set_notes`) jeweils mit `router_returned_unconfirmed` und `MUSIC_WORKFLOW_RESULT_NOT_CERTAIN` journalisiert. Die Journale enthalten nur den Ergebnis-Hash, nicht die Backendantwort. Der konkrete fehlende/unsichere Antwortindikator lässt sich aus diesen historischen Belegen daher nicht nachträglich bestimmen.

Der Quellpfad erklärt die Diskrepanz: `createOpenCodeSlimMusicWorkflowVerifier.verifyResult` prüft zuerst `success/verified/execution/scope` und beendet bei einer nicht sicheren Backendquittung, bevor es die unabhängigen `bitwig_get_notes`-Getter ausführt. Der Bitwig-Aufruf kann deshalb Änderungen übernommen haben, während der Router mangels als sicher eingestufter Quittung UNKNOWN journalisiert. Das alte Rohresultat wird absichtlich nicht gespeichert.

Gezielte Korrektur in `src/opencode-slim-music-workflow.mjs` und `checks/opencode-slim-music-workflow.test.mjs`: der Verifier gibt künftig nur einen datensparsamen Grundcode für fehlende Structured Content, unsichere Ausführung, Scope, Verifikation, native Seiteneffekte oder Retry-Policy aus. Die Erfolgskriterien wurden nicht gelockert. Syntaxprüfungen PASS; `npm run test:opencode-router` PASS, 139/139. Das ist ein OFFLINE_PASS für Diagnostik/Regressionsschutz, kein neuer Bitwig-Write-PASS.

Aktuelle Laufzeitprüfung: PID 48512 reagiert mit sichtbarem Fenstertitel `Bitwig Studio - MCP TEST OpenCode Native 20261024`. Für Port 60783 existiert aktuell kein Listener; auch die anderen zuletzt dokumentierten Bridge-Ports lauschen nicht. Daher wurden jetzt kein frisches G0, kein Router-Read und keine Writes ausgeführt. Die letzte G0-Instanz/Autorisierung wird nicht wiederverwendet. Vor einem neuen Schreibtest muss ein frischer Listener/G0-Scope verfügbar sein; die vorhandenen Noten bleiben unverändert.

Vollbericht zum vorherigen bestätigten Noten-Read: `docs/OPENCODE_NATIVE_NOTE_READ_CURRENT_INSTANCE_20261024T1244Z.md`. Aktuelle Bridge-Sperre und diesen Befund im Repo vormerken; Obsidian-Schreiben bleibt wegen `Access denied` blockiert.

## 2026-10-24 14:21 UTC — Grenze der Note-Receipt-Reconciliation

Der Verifier kann bei einer unsicheren Backendquittung nur die vollständige öffentliche Antwort von `bitwig_get_notes` für den aktuellen Cursor-/Kanal-Kontext vergleichen. Er kann keine Noten oder sonstigen Seiteneffekte beweisen, die dieser öffentliche Getter nicht ausgibt. Darum wird ein Ergebnis nur bei identischer Scopebindung, vollständigem Vorher-/Nachher-Fenster, exakter angefragter Änderung und unveränderten sichtbaren Nachbar-Noten hochgestuft. Ein fehlender oder abweichender Read bleibt UNKNOWN; kein Retry.

Offline-Regressionsbeleg: `npm run test:opencode-router`, 147/147. Der native Fall `20261024T140016743Z-2ce3c171` selbst bleibt `NATIVE_UNKNOWN`, weil der Router den eigenen Nachher-Read vor Einführung dieser Korrektur nicht abgeschlossen hatte. Bericht: `docs/OPENCODE_UNKNOWN_NOTE_ACK_RECONCILIATION_20261024T1421Z.md`.

## 2026-10-24 14:59 UTC — Receipt-Ambiguität gegenüber sichtbarer Mutation

Ein Backend-ACK beweist zunächst nur, dass die Bridge einen Schreibdispatch quittierte. Der Backend-Audit des historischen Note-Set-Laufs protokollierte außerdem `TARGET_STATE_VERIFIED`; der Router hatte damals aber keinen eigenen unabhängigen Nachher-Read abgeschlossen und konnte den Zielzustand daher nicht bestätigen. Die alte Rohantwort fehlt, sodass das konkrete Unsicherheitsflag (`effectsTruncated` oder `untrackedMutationPossible`) unbekannt bleibt. Der Router hielt den Lauf als `router_returned_unconfirmed`; diese Einstufung darf bei möglicher Ausführung keinen Retry auslösen.

Der Offline-Fix liest bei unsicherer Notequittung das vollständige öffentliche Notenfenster erneut und vergleicht Scope, exakten Zielübergang und sichtbare Nachbarn. Zielzustandsbeleg und Ausführungsquittung bleiben getrennt. Das belegt nur Eigenschaften, die der öffentliche Getter tatsächlich ausgibt. Ein fehlendes `executed=true` bleibt UNKNOWN. `npm run test:opencode-router`: `OFFLINE_PASS`, 152/152; kein neuer nativer Nachweis.

Vollbericht und Runtime-Blocker: `docs/OPENCODE_UNKNOWN_ACK_FIX_20261024T1459Z.md`.
## 2026-10-24 15:44 UTC — Bitwig-Hostgrenze und Receipt-Fix

- Der aktuelle Stand der bereits geänderten Routerlogik bleibt OFFLINE_PASS: checks/opencode-slim-music-workflow.test.mjs 22/22 und npm run test:opencode-router 154/154. Diese Belege stammen aus dem unmittelbar vorherigen Arbeitsschritt; es gab in dieser Hostprüfung keinen neuen Modell-, MCP- oder Bridge-Aufruf.
- Native Computer Use über @oai/sky ist jetzt verfügbar. Es wurde genau ein Bitwig-Fenster gefunden und für einen Screenshot aktiviert: Bitwig Studio - MCP TEST OpenCode Native 20261024. Die Oberfläche zeigt vorhandene Track-/MIDI-Inhalte; das ist nur visueller Kontext und kein unabhängiger Router-/Bridge-Readback.
- Passiver Prozessbaum: Starter PID 121324 → Bitwig-Anwendung PID 48512 → Audioengine PID 134940. Die Startkommandozeile verweist auf MCP TEST OpenCode Full191 A1 20261023.dawproject; das sichtbare Fenster trägt dagegen den Titel MCP TEST OpenCode Native 20261024. Diese Abweichung macht den Host ungeeignet für ein frisches G0. Listener gehören weiterhin PID 48512 (61206, 60783, 49945, 1234); keiner dieser Ports wurde kontaktiert.
- Bitwig Studio 6.1.0.22652. Der installierte Starter enthält den statischen Namen Global\BitwigStudioSingleInstanceMutex. Die offizielle Anleitung beschreibt mehrere geöffnete Projekte als Tabs derselben Anwendung, dokumentiert aber keine zweite isolierte interaktive Prozessinstanz oder --new-instance-Option: https://www.bitwig.com/userguide/latest/working_with_multiple_projects/. Vorherige Klon-/Sandboxversuche haben keinen unabhängigen Host nachgewiesen.
- Daher wurde kein weiterer Bitwig-Start versucht: bei einem globalen Single-Instance-Gate könnte der Start an den gehaltenen Host weitergereicht werden. Keine Projektumschaltung, keine Beendigung, kein G0, keine neuen Writes und keine Wiederholung historischer UNKNOWN-Befehle.
- Nächster notwendiger Schritt ist die Nutzerentscheidung, ob genau dieser isolierte TEST-Host über die normale Bitwig-Oberfläche beendet werden darf und ob ungespeicherte Änderungen dieses TEST-Projekts verworfen werden dürfen. Kein Force-Kill. Bis zur Entscheidung nur unabhängige Offlinearbeit.
### Prozess- und Scopegrenze

Der installierte Starter enthält Global\BitwigStudioSingleInstanceMutex; die öffentliche Bitwig-Anleitung beschreibt Projekt-Tabs, aber keinen nachgewiesenen Schalter für eine separate interaktive Instanz. Solange PID 48512 läuft, wird kein zweiter Standardstart versucht, weil ein Handoff an den alten Host nicht ausgeschlossen ist. Screenshot/Prozessinventur ersetzen weder G0 noch unabhängige Bitwig-Readbacks.

## 2026-10-29 22:18 UTC — Absolute MIDI-Tonhöhe bleibt ohne Raster-Key-Origin unbelegt

- Die API-25-Signaturen beschreiben `Clip.setStep(channel, x, y, ...)` als Notenrasterposition; `NoteStep.y()` liefert dieselbe aktuelle Key-Zeile, keine nachgewiesene globale MIDI-Notennummer. `Clip.scrollToKey(key)` ist öffentlich vorhanden und kann den angegebenen Key auf Rasterzeile `y=0` legen.
- Der Full191-Produktionsplan ruft vor `bitwig_set_notes` derzeit keinen bestätigten Pitch-Origin-Schritt auf. Die Extension-Metadaten geben `absoluteKeyOffset=null` und `absoluteCoordinatesVerified=false` zurück. Deshalb sind die Beispielwerte 42/45/49/52 im Workflow nur Rasterkoordinaten und beweisen nicht Fis2/A2/Cis3/E3.
- Eine absolute Tonhöhenfunktion muss einen expliziten Key-Origin im Scope führen und die Abbildung durch einen gezielten nativen Test mit unabhängigem Getter-Readback bestätigen. Bis dahin weder `absolutePitchVerified` noch eine erkannte Tonart behaupten.
- Belege: `extension/src/main/java/de/jextcy/bitwigmcp/NoteGridScopes.java`, `Notes.java`, `src/server.mjs` (`bitwig_get_notes`/`bitwig_set_notes`) und der 22:18-Offlinebericht. Kein nativer Pitch-Handler wurde in diesem Lauf ausgeführt.

## 2026-10-30 16:42 CET — Scroll-Origin und Quarantäne-Neustart

- API 25 Clip.scrollToKey(int) stellt laut Dokumentation den angefragten Key bei y=0 ein; die Methode liefert keinen unabhängigen Getter für den Cursor-Origin. NoteStep.x/y und spätere Raster-Getter sind lokale Koordinaten.
- Der Offlinevertrag darf scrollToKey(42) nur als API-Aufruf mit normalem Return attestieren. absoluteCoordinatesVerified=false; lokale doppelte Getterproben belegen den absoluten Origin nicht. get_notes bleibt nicht-read-only, weil navigate den nativen Rastercursor ändert.
- Die aktive Prozessquarantäne wird nicht persistiert. Vor einem Neustart muss ein append-only Hold geladen werden; Scope-ID darf nicht aus der aktuellen Bindung geraten werden.
- Ledger-Modul und Offline-Regression sind vorhanden, aber Serverintegration/Restart fehlt. Siehe Maschinenbeleg builds/main-full192-runtime-gate-20261030T1542Z.json.
## Fortsetzung des Safety-Gates — 2026-10-30 18:10 CET

- Die API-25-Notenrastergrenze bleibt bestehen: scrollToKey(int) liefert keinen unabhängigen absoluten Key-Origin-Readback; lokale NoteStep-Koordinaten allein beweisen keinen globalen Pitch.
- Der vorherige bitwig_get_notes-Navigationsfall bleibt der Auslöser der aktiven Quarantäne (ausgeführt, aber nicht verifiziert). Der neue Offline-Safety-Patch persistiert Admission-/Quarantäneinformationen, ist jedoch im weiterlaufenden Altprozess noch nicht aktiv; dessen /safety/status antwortet 404.
- Deshalb wurden keine weiteren nativen Note-, Clip- oder Parameterhandler ausgeführt. buildMatches=true und 192 registrierte Tools heben die bestehende Quarantäne nicht auf.
- Neustart erst nach graceful Stop des bestehenden npm start-Terminals; danach Ledger-Wiedergabe, Build/API, Projekt und Scope unabhängig prüfen. Maschinenbeleg: builds/main-full192-controlled-restart-blocked-20261030T1709Z.json.
