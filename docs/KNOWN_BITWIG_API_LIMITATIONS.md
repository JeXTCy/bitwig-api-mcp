# API-Grenzen und Implementierungsgrenzen

## Durch Inventur eingegrenzte API-Fähigkeiten

- Öffentliche Device-API enthält direkte Parameter-ID-/Name-/Normalized-/Display-Observer und Setter; keine pauschale 8-Parameter-Grenze behaupten. Die tatsächlich gemeldeten Parameter sind pro Device maßgeblich.
- Parameter bietet allgemeinen Raw-Getter/-Setter, dokumentiert aber keinen universellen physikalischen Bereich oder eine Einheitenskala. Hz/dB/ms/Ratio sind pro Parameter zu belegen und zurückzulesen; optional kann die begrenzte beobachtete Display-Suche verwendet werden, mit ausdrücklicher Freigabe, stummem Track und ohne Automationsaufnahme.
- SourceSelector bietet in der installierten API nur hasNoteInputSelected/hasAudioInputSelected. Eine createSourceBank-Methode existiert dort nicht; es wurde keine erfunden. Keine vollständige beliebige Track-I/O-Routing-Matrix behaupten. Andere konkrete Routing-/Hardware-Bindings können über die öffentliche Inventur geprüft werden.
- PopupBrowser hat Content-Type-/Filter-/Result-Banks, Auswahl und Commit/Cancel. In der geprüften öffentlichen Schnittstelle fehlt ein Search-Text-Setter. Implementierte Suche filtert gelesene aktuelle Ergebnisse und kennzeichnet unvollständiges Paging.
- Für Grid-Patch-Module und Kabel fand die installierte Inventur kein öffentliches Patch-Struktur-Modell. Generische erreichbare Device-/Remote-/Direct-Parameter sind davon getrennt. Patch-Struktur-CRUD wird nicht simuliert.
- Für eine vollständige Arranger-Clip-Sammlung samt frei adressierbarer Clip-Position/-Verschiebung wurde kein öffentliches Objektmodell gefunden. Ein Arranger-Cursor beweist keinen kompletten Projekt-Snapshot.
- Für Audio-Warp-/Onset-/Crossfade-Punkt-CRUD und frei editierbare Arranger-Automationspunkt-Sammlungen liefert die geprüfte Inventur keinen angebundenen Editor. Keine entsprechende Erfolgsmeldung erzeugen. Genauere Teilfunktionen bleiben pro Methode zu prüfen.

## Aktuelle Implementierungsgrenzen (keine pauschalen Bitwig-API-Verbote)

- Live-Initialisierung, Abschnitt 48, Metronom-Readback/Restore, Track-/Device-Strukturabläufe und begrenzte Hierarchie-Reads sind auf ihren jeweiligen datierten Testbuilds verifiziert. Aktuelle Root-Laufzeiten stehen in RUNTIME_TRACK_TREE_PERFORMANCE.json; daraus folgt kein Audio-/Parallelitäts-/Langzeit-Lasttest. Weitere Device-Typen und allgemeine Abläufe bleiben offen.
- Öffentliche API-Inventur ist breiter als Default-Bindung. Runtime inspect/handles plus init Binding Plan sind maßgeblich; nicht jede der 1.583 Signaturen ist bereits als komfortabler spezialisierter Ablauf angebunden.
- Default Noten-Werkzeug: Launcher-Cursor, Kanal 0..15 einzeln, 128 Schritte à 0.25 Beats im aktuellen Cursor-Raster. Note Expressions sowie gezieltes Bearbeiten/Löschen mit Vorwertprüfung sind implementiert. Keine komplette beliebig lange Clip-Inventur; absolute Zeitposition und verschobenes Raster nicht gleichsetzen.
- Allgemeine Transaktionen journalisieren Value-Writes und direkte Parameter. Nicht jede Action oder strukturelle Operation hat einen reversiblen Journal-Eintrag. Keine automatische globale Undo-Rücknahme.
- API-Action-Inventur vorhanden; nicht beobachtbare Datei-/UI-/Editorwirkungen bleiben COMMAND_EXECUTED/verified=false. Save-As und tatsächlicher Disk-Persistenznachweis fehlen.
- Stereo-RMS/Peak-Observer für Track-/Master-/gebundene Layer-Kanäle sind implementiert, mit Channel-ID, Zeitstempel und API-Auflösung. Keine garantierte dB-Skala oder hörbare Bewertung. Keine dedizierten MIDI-In/Out-Tools; Definition hat null MIDI-Ports. API-Verfügbarkeit im Bericht ist kein Funktionsnachweis.
- Verschachtelte Banks werden während init angelegt; Depth-/Handle-Limits und benötigte Cursor-Bindungen bleiben sichtbar. Projekt-State-Snapshot umfasst gebundene Fenster, nicht jeden Event einer bwproject-Datei.

## Bestätigte Akzeptanz mit begrenztem Umfang

Echte Tracks → Kick Devices → erreichbare EQ-Parameter → 30-Hz-Low-Cut-Display → Compressor -12 dB / 4:1 → Kick relativ -1 dB → Bass-Clip/Noten → Start bei Takt 33. Alle Schritte benötigen echte unabhängige Readbacks und Wiederherstellung/Testprojekt. SECTION_48_LIVE_PASS ist bestätigt; Evidenz ACCEPTANCE_RESULTS.json. Weitere öffentliche API-Abdeckung und Plugin-/Hardware-/Routing-Abnahmen bleiben offen.



## Gepinnte Cursor nach Geräte-Löschung

Direktes Löschen des gepinnten Cursor-Geräts reproduzierte einen leeren Cursor, der sich nachträglich nicht zuverlässig neu binden ließ. Semantisches bitwig_delete_device verhindert dies durch vorheriges Cursor-Parken beziehungsweise Entpinnen bei letzter Root-Chain. Externe/generische deleteObject-Aufrufe umgehen diesen Ablauf; entsprechende Inventurfehler bleiben ehrlich complete=false. Dies ist ein beobachtetes Bitwig-6.1-Laufzeitverhalten, kein allgemeines API-Verbot.

## Group-Create und Paging-Stabilität

Die vorhandene öffentliche Action Create Group Track wurde im Test mehrfach ausgeführt, ohne eine neue Channel-ID zu erzeugen. Ein ausgeführter Action-Aufruf bleibt deshalb verified=false. Die Ursache ist offen; kein Bitwig-API-Verbot daraus ableiten. Die frühere native Group-Kopie-/Move-Fixture belegt nur ihre bekannte eigene Struktur und ersetzt keine vollständige allgemeine Group-Inhaltsprüfung.

Zwei Audio-Create-Abläufe erzeugten neue IDs, deren anschließende Paging-Readbacks zunächst fehlschlugen. Die IDs wurden später unabhängig journalisiert und entfernt. Begrenztes Nachlesen ausgeführter Paging-Setter ist implementiert; anhaltende Verzögerungen oder Kontextwechsel bleiben Fehler. Keine garantierte maximale Reaktionszeit und keine blinde Wiederholung von Create/Delete.


## Native Auswahlcallbacks

Öffentliche Editor-/Mixer-Callbacks sind der tatsächliche Auswahlzustand; der interne Zielcursor ist kein UI-Nachweis. Owner-Wechsel invalidieren Flags bis neuen echten Callbacks. Editor-Auswahl zusätzlich gegen separaten followSelection-Cursor geprüft. Native Methoden einmal ausführen, später neue Revision/Flag/ID/Kontext lesen, anschließend gesamte Auswahl-Inventur mit Paging. SSE track.selection_changed stammt aus echten Callbacks. Live bestätigt für eigene Tracks samt zweitem Bankfenster; manuelle Mehrfachauswahl und Master-Auswahländerung noch nicht gezielt live geprüft. Kein atomarer UI-Snapshot bei parallelen manuellen Änderungen. Details TRACK_SELECTION.md.


## Pressure-/Gain-Verifikation und native Nebeneffekte

## Aktuelle Pressure-/Gain-Prüfung

Testbuild a1483e45810a458c5435ea5983966b42af65c10c5936f1b92632eee7ebea5d57, Abschluss 2026-10-04T12:09:06.119Z. New 1, eigene Bass-/Launcher-Fixture. Pressure einzeln in gemuteten und ungemuteten Noten und vier Werte auf API-Kanälen 0/1/15 unabhängig gelesen. Verifikation über zwei spätere öffentliche Getter-Zyklen ohne erfundene Observer-Revision. 19 weitere Fields gestaffelt bestätigt. Batch-Guards, Delete/Restnote und unabhängiger ursprünglicher Projektzustand nach eigenem Track-Cleanup bestätigt.

Alle 15 benannten Checks bestanden. Einzelne Pressure-Änderungen werden in zwei späteren Controller-Zyklen durch frische öffentliche Getter geprüft, anschließend separat per HTTP-MCP gelesen. Der Notenbelegungs-Observer muss dafür keine Revision liefern; keine künstlichen Events. Veralteter Clip-Kontext bleibt gesperrt.

Gain-Getter normalisiert als gainNative / 2; Rohwert und Konvention bleiben explizit sichtbar. DrivenByMoss StepInfoImpl am datierten Commit 7348cda4 bestätigt dieselbe Adapterkonvention. Historischer Vierpunkt-Nachweis auf Build 17be (RUNTIME_NOTE_GAIN_FOUR_VALUES.json): 0/0.25/0.5/1 → native 0/0.5/1/2. Diese Abnahme ist keine Bestätigung beliebiger weiterer Gain-Updates.

Property-Schreibvorgänge werden gestaffelt, mit frischem NoteStep und kumulativem Readback; Gain vor übrigen Expressions, Pressure zuletzt. 19 übrige Fields bestätigt. Vollständiger 21-Field-Batch weiterhin READBACK_MISMATCH. Native Gain-Updates können Vorwerte behalten; andere Expressions setzen Pressure auf 0 zurück. Wiederholte Getter über einen Extension-Neustart bestätigten Pressure-Persistenz nicht. Die genaue öffentliche Setter-/Getter-Cache-Ursache bleibt offen. Bereits gesendete Änderungen bleiben sichtbar; keine automatischen Wiederholungen oder Undo-Zusage.

Eigene Test-Fixture entfernt und ursprüngliche drei Tracks, Master, Mixer/Arm, Scenes/Clip-Inhalte und primäre Auswahl Audio 2 unabhängig bestätigt.

Grenzen: Kein vollständiger 21-Field-Batch-PASS: Gain-Updates bleiben bei bestimmten Vorwerten aus; genaue öffentliche Setter-/Getter-Cache-Ursache offen. Andere Expression-Schreibvorgänge können Pressure auf 0 zurücksetzen; kein Erhalt aller nicht angeforderten Expressions zugesichert. Hot Reload lieferte zuvor gesetzte Pressure-Werte erneut als 0; Persistenz der Getter-/Projektwerte über Extension-Neustart nicht nachgewiesen. Nur vier eigene Noten auf drei API-Kanälen im 128-Step-Raster. Keine akustische Bewertung, Disk-Speicherung oder vollständige UI-/Undo-Wiederherstellung. Gesamtgoal ACTIVE: Group-Create, Scene-/Clip-CRUD, lange Fenster, Routing/Hardware/Plugin-/Langzeitabnahmen offen.

Evidenz RUNTIME_NOTE_UNITS.json, privates logs/note-mute-pressure-journal.json. Gesamtgoal ACTIVE; nächste praktische Abnahme Scene-/Clip-CRUD, Expressions-Persistenz und Gain-Vorwertfälle.


## Launcher-Kopie und Verschieben

Testbuild 57400ccffdfdbe3807f6a66a65356f0f800978390bffeff85e894f5265dc7038, Abschluss 2026-10-04T13:04:17.241Z. New 1, nur zwei eigene temporäre Instrument-Tracks: Launcher-Kopie zwischen Tracks und Move innerhalb eines Tracks in vorher leere Slots. Separate native Quell-/Zielbanken, vollständige Vorwertprüfung, spätere neue Inhalts-/Farb-Observer und frische Getter; danach gesamte unabhängige Slot-Inventuren samt Quellerhalt/-leerung und unveränderten weiteren Slots. Gesonderte Prüfung aller 16 Notenkanäle: vier Noten auf 0/1/15 sowie Loop-Start und 16 Beats am Ziel exakt erhalten. Clip-Rename/Delete sowie dokumentiertes Farb-Setter-Ergebnis und Schutz eines belegten Zielslots getrennt geprüft. Eigene IDs entfernt; ursprüngliche Tracks/Master/Mixer/Arm, acht Scenes, Originalclips und primäre Editor-/Mixer-Auswahl separat zurückgelesen.

Alle 22 benannten Checks bestanden. Zwei separate init-CursorTracks mit Ein-Slot-Banks behalten unabhängige Channel-IDs und globale Scene-Indizes. Native Vorbedingungen prüfen Projekt, Owner, Slotanzahl, Offset, Existenz, Name, Farbe, Inhalt und Playback-/Recording-/Queue-Zustände unmittelbar vor einem einzigen copyFrom/moveTo-Aufruf. Bereits belegte Ziele bleiben gesperrt. Nach Ausführung folgen neue echte Inhaltsrevisionen, unabhängige Getter und gesamte Slot-Inventuren. Quellleerung oder Quellerhalt sowie unveränderte weitere Slots werden ausdrücklich geprüft. Tool-Erfolg betrifft Slot-Metadaten und Struktur; contentVerified=false. Die gesonderte viernotige Fixture bestätigt alle 16 API-Kanäle, vier NoteOn-Ziele auf 0/1/15 sowie Loop-Start und 16 Beats. Keine Vollabnahme interner Audio-/Automation-Daten.

Vorherige Kopien auf 3c608 und c88f hatten vier übereinstimmende Noten, aber abweichende Farben; beide bleiben READBACK_MISMATCH. RGBA-Float-Setter liefert beispielsweise 0.6 angefordert → 0.5960784554 gelesen. Auch Schwarz wurde als Grau 0.3176470697 gelesen. Keine verallgemeinerte Palette-/Quantisierungsursache behauptet. Auch die öffentliche ColorValue.get()/SettableColorValue.set(Color)-Übertragung der geerbten Quellfarbe lieferte eine Abweichung und bleibt unverifiziert. Bestätigt sind Kopie und Move mit ausdrücklich gefärbten Quellclips; in diesen Fällen war kein zusätzlicher Farbsetter nötig. Keine erhöhte Toleranz. Allgemeines Clip-Färben per Float-RGBA weiterhin unverifiziert.

Move erzeugte den strukturell richtigen Zielslot, während der Note-Cursor zunächst den alten Szenenindex meldete. Drei rein navigierende Bindungsversuche änderten dies nicht. Separates Lesen des anderen eigenen Tracks und anschließendes neues Binden bestätigte schließlich die vier Zielnoten und Loop-Grenzen; der Move wurde nicht wiederholt. Der erste Move wurde vor zusätzlichem Noten-Read gelöscht und bleibt hierfür unverifiziert. Beim Erzeugen des zusätzlichen Farbclips wurde Inhalt erstellt, danach scheiterte Unpin wegen geändertem Kontext; keine erneute Clip-Erzeugung. Neuer unabhängiger Read bestätigte den bestehenden eigenen Clip. Diese Fehler bleiben im privaten Journal erhalten.

Rename und Delete unabhängig bestätigt; belegter Zielslot, stale-Name, gleicher Quell-/Zielslot und Dry Run geprüft. Nur die zwei eigenen Track-IDs entfernt. Ursprüngliche drei Tracks plus Master, Mixer/Arm, acht Scenes, Originalclips, ARRANGE, Root-Gruppe und tatsächliche primäre Editor-/Mixer-Auswahl Audio 2 wiederhergestellt und separat gelesen. Transport blieb gestoppt.

Grenzen: Kein vollständiger Beweis sämtlicher interner Audio-/Automation-Daten oder beliebiger Expressions: Tool contentVerified=false; gesonderte Noten-Fixture eng begrenzt. Vorherige Kopien mit abweichender Farbe bleiben READBACK_MISMATCH; identische Noten machen diesen Fehler nicht zum Erfolg. Float-RGBA-Setter kann abweichende Getter-Werte liefern. Auch öffentliche Color-Übertragung einer geerbten Quellfarbe verfehlt exakten Readback. Bestätigte Copy-/Move-Fälle haben bereits explizite Quellfarben und benötigen keinen weiteren Farbsetter. Keine Clip-Wiedergabe/-Aufnahme, Audio-Clips, Scene-CRUD, gleichzeitige manuelle Änderungen oder Audio-/Langzeittests damit bestätigt. Gesamtgoal ACTIVE, vollständiger Anhang bleibt offen.

Evidenz [RUNTIME_LAUNCHER_STRUCTURE.json](RUNTIME_LAUNCHER_STRUCTURE.json); privates logs/launcher-structure-journal.json und logs/launcher-color-probes.json.

Nächste Arbeiten: allgemeine Float-/Color-Semantik und Cursor-Neubindung nach Move klären; danach native Scene-CRUD über öffentliche API, weiterer Routing-/MIDI-/Plugin-Ausbau. Das Gesamtziel bleibt aktiv.


## Aktueller Ausbau: explizite Note-Cursor-Bindung

Testbuild 3af4c1943b0a5116f53877d1379d538cffdb44a9c03d18dd7c9b78b405d4ddd6, Bericht 2026-10-04T13:41:44.583Z. New 1: Erstellen und direktes Binden, Schreiben/Lesen von vier Noten über alle 16 Kanäle; moderner Same-Track-Move strukturell bestätigt, Inhalt separat nach Cursor-Wechsel gelesen. Kopie mit Farbabweichung bleibt fehlgeschlagen. Direkte Bindung nach Move bleibt fehlgeschlagen. Eigene Tracks entfernt und ursprüngliche Baseline unabhängig gelesen.

Native NoteBinding prüft Projekt, Track-ID, Szene und Slot-Vorwerte vor jedem Controller-Schritt. Unpin, select/showInEditor, beobachtete Zielidentität und erneutes Pin werden getrennt abgewartet. Kein erneutes Erzeugen/Schreiben/Verschieben bei verzögertem Readback. Neue/kopierte eigene Clips lassen sich direkt binden; vier Noten auf Kanälen 0/1/15 und 16 Beats wurden über alle 16 Kanäle separat gelesen. Die öffentliche InsertionPoint.copySlotsOrScenes/moveSlotsOrScenes ersetzt deprecated Slot-Methoden. Das öffentliche Quell-Color-Objekt wird vor einer Strukturmutation erfasst.

Die moderne Kopie lief genau einmal. Vier Noten und Loop stimmen, aber Quelle blau 0.2352941334 und Ziel blau 0.2313725650 unterscheiden sich trotz öffentlichem set(Color). Ergebnis bleibt READBACK_MISMATCH, verified=false. Keine erhöhte Toleranz oder behauptete Palette-/Quantisierungsursache.

Der moderne Move lief genau einmal und bestätigte Metadaten/Quellleerung/unveränderte übrige Slots. Direkte Zielbindung scheiterte bei Stage 2: Cursor blieb auf Szene 2 statt 5. Ein gesonderter Cursor-Wechsel über den anderen eigenen Track ermöglichte anschließend die unabhängige Prüfung aller vier Zielnoten und Loop-Grenzen. Dieser Nachlesetest repariert oder bestätigt die direkte Move-Bindung nicht.

Während der Fixture wurde #Western aktiv. Weitere Aktionen wurden vor Mutation abgebrochen; nach Rückkehr zu New 1 wurden ursprüngliche Track-/Master-IDs erneut geprüft. Die Fixture prüft Projekt und gestoppten Transport vor jedem journalisierten Aufruf. Keine Schreibzugriffe auf Western.

Beide eigenen Track-IDs entfernt; ursprüngliche Tracks/Master/Mixer/Arm, acht Scenes, Originalclips, ARRANGE, Root-Gruppe und primäre Editor-/Mixer-Auswahl Audio 2 unabhängig zurückgelesen. Metronom-Write/Read/Restore und direkter Codex-Desktop-Read bestanden. Keine Projektspeicherung, akustische Bewertung oder vollständige Undo-Historie bestätigt.

Nachweise: [RUNTIME_NOTE_BINDING.json](RUNTIME_NOTE_BINDING.json), [BUILD_VERIFICATION.json](BUILD_VERIFICATION.json), [LIVE_SMOKE.json](LIVE_SMOKE.json). Privates abgeschlossenes Journal logs/cursor-binding-journal.json; früheres logs/launcher-structure-journal.json erhalten.


## Auswahlbasierte Noten nach Move

Bericht 2026-10-04T15:00:44.607Z, Testbuild 4e8561be6c80f7bc78c5829b1ff69a40361dbeced52183cff95c8625f7fb603d. New 1, nur eigene Kick/Bass-Tracks: cursor=selection bindet verschobenen Clip Szene 2 direkt ohne Track-Umweg. Alle 16 Notenkanäle gelesen; zusätzliche Kanal-15-Note geschrieben, Velocity auf 0.5 geändert, Note gelöscht und ursprüngliche vier Noten/16-Beat-Loop getrennt wieder bestätigt. Fremder alter Kontext nach Clip-Auswahlwechsel verweigert. Kein Pin für den öffentlichen Auswahlcursor behauptet. Abschließende Rückbindung auf Kick lief auf diesem Build aus der Frist; spätere reine Getter bestätigten vier Originalnoten und Loop ohne Wiederholung der Bindung. Originalfehler bleibt erhalten. Eigene Tracks entfernt und Baseline separat gelesen.

Beim direkten Nach-Move-Test meldete der Track-Cursor noch Szene 0, während der unabhängige öffentliche Auswahlcursor korrekt Szene 2 meldete. Der neue ausdrücklich wählbare Modus cursor=selection verwendet diesen zweiten Clip mit eigenem 128x128-Raster, StepSize 0.25 und echtem NoteStep-Observer. Bindung erfolgt weiterhin über expliziten Track und globalen Szenenindex mit Vorwertprüfung im Controller-Thread. Lesen/Write/Edit/Delete erhalten den gewählten Modus. Jede Mutation benötigt den frischen exakten launcherSelection-Kontext; Auswahlwechsel sperren weitere Setter und spätere Readbacks.

Der öffentliche Auswahlclip hat keine Pin-Funktion: pinSupported=false und bindingRoot=launcherSelection werden ausgegeben. cursor=track bleibt Standard und verlangt weiterhin einen tatsächlichen Pin. Zusätzlich invalidiert jeder tatsächlich versandte Move die alte Track-Notenbindung bereits vor dem nativen Aufruf. Ein noch gepinnter alter Track-Cursor wird danach für Reads und Writes mit STALE_TARGET gesperrt; erst eine vollständig verifizierte neue Track-Bindung hebt diese Sperre auf. Live wurde der eigene Kick-Clip von Szene 0 nach 2 verschoben, mit Pin=true vor dem Move; alter Read und Write wurden beide verweigert. Keine synthetische Pin-Eigenschaft, keine stillschweigende Zusammenlegung der Modelle, kein behaupteter Fix des alten Track-Cursors. Bestehende Track-/Create-Flows bleiben kompatibel.

Live geprüft: alle 16 Kanäle und vier originale Move-Noten; zusätzliche Kanal-15-Note mit Velocity 70/127 und Duration 0.25 Beat; Velocity auf 0.5 geändert und separat gelesen; Zusatznote gelöscht und vier Originalnoten/16-Beat-Loop bestätigt. Nach gezieltem Wechsel zum anderen eigenen Clip wurde der alte Kontext mit STALE_TARGET verweigert; unabhängige Reads beider Clips bestätigten keinen fremden Write. Die letzte Rückbindung auf Kick meldete READBACK_MISMATCH bei Fristablauf; spätere reine Getter bestätigten korrektes Ziel, alle vier Originalnoten und unveränderten Loop ohne weiteren Bindungs- oder Schreibaufruf. originalSelectionAcceptanceCompleted=false und finalRebindTimedOut=true erhalten diese Unterscheidung im Bericht. Der direkte Nach-Move-Read vor dieser Guard-Probe benötigte keinen anderen Track als Umweg.

Fehlversuche bleiben erhalten: Cursor.selectFirst änderte Szene nicht; CursorClip.selectClip über den korrekt beobachteten Auswahlclip änderte den alten Track-Cursor ebenfalls nicht. Auswahl des leeren eigenen Quellslots bestätigte keinen leeren Track-Cursor; deshalb keine nachfolgende Zielauswahl als Reparatur ausgeführt.

Historisch auf Build 33eab4: Move 6 nach 7 meldete bei Ablauf READBACK_MISMATCH. RUNTIME_SELECTION_NOTES_33eab4.json erhält diesen früheren Versuch. Auf aktuellem Build ist dagegen Move 0 nach 2 strukturell verifiziert; die nun offene Verzögerung betrifft die abschließende Auswahl-Rückbindung nach dem Kontextwechsel. Beim historischen Versuch bestätigte eine spätere vollständige Slot-Inventur Quelle leer und Ziel befüllt, danach direkte Auswahl-Bindung und vier Noten/Loop. Die ursprüngliche Toolantwort bleibt fehlgeschlagen. Ein inzwischen veralteter Quell-Bindungsversuch scheiterte vor einer weiteren Move-Mutation. Keine Wiederholung des Moves. Eine zuverlässige Frist-/Nachverfolgung verspäteter Strukturwirkungen bleibt offen.

Eigene Kick-/Bass-IDs entfernt; ursprüngliche drei Tracks plus Master, Mixer/Arm, acht Scenes, Originalclips, ARRANGE, Root-Gruppe und primäre Editor-/Mixer-Auswahl Audio 2 unabhängig bestätigt. Finaler Metronom-Write/Read/Restore und direkte Desktop-Reader bestanden. Nicht gespeichert; keine akustische Bewertung oder vollständige Undo-Wiederherstellung behauptet.

Nachweis: [RUNTIME_SELECTION_NOTES.json](RUNTIME_SELECTION_NOTES.json). Privates abgeschlossenes Journal logs/selection-move-guard-journal.json. Frühere Cursor-/Launcher-Journale und Berichte bleiben datiert erhalten.


## Scene-Workflows am Projektende

nextSceneInsertionPoint adressiert Inhalte der nächsten vorhandenen Scene, keinen garantierten Struktur-Insert. Der fehlgeschlagene Live-Versuch bleibt erhalten; neue leere Scene muss ausdrücklich erstellt werden. Beliebige Einfügeposition ist hier noch nicht implementiert, nicht pauschal als öffentliche API-Unmöglichkeit belegt. Float-Blau quantisiert; set(Color) nur für aktuellen roten Scene-Fall bestätigt.

Details [SCENE_STRUCTURE.md](SCENE_STRUCTURE.md), datierter Nachweis [RUNTIME_SCENE_STRUCTURE.json](RUNTIME_SCENE_STRUCTURE.json).


## Scene-Projektidentität

Projektidentität stammt aus öffentlichen beobachteten Application.projectName und Project.getRootTrackGroup.channelId; exists=true und nichtleere Werte sind erforderlich. Beide Werte werden in einem Controller-Thread-Command gelesen. Scene Create/Rename/Color/Delete und Source/Target-Transfers verlangen die vollständige Identität unmittelbar vor dem nativen Aufruf. Node prüft sie vor/nach Inventuren, beim Binden und in Readbacks; der ursprüngliche Wert wird in Append/Delete-Fortsetzungen übernommen. Wechsel zu anderem Root trotz gleichem Namen führt zu STALE_TARGET. Nach bereits bestätigtem Dispatch bleibt executed=true mit Dispatch-/Teilphasenbeleg erhalten; kein automatischer Retry. Scene-Fensterrückstellung erfolgt nur bei gleicher aktueller Identität.

Die Channel-UUID ist ein zusätzlicher beobachteter Kontextfingerabdruck. Die API dokumentiert sie als Channel-UUID, nicht als garantierte global eindeutige Projektdatei-ID. Gleichnamige Kopien mit identischen Channel-IDs, Wechsel weg und zurück zwischen Reads oder verzögerte API-Beobachtungen werden damit nicht vollständig ausgeschlossen. Kein atomarer Projektsnapshot und keine Sicherheits-/Undo-Garantie. Andere nicht umgestellte Mutationstypen besitzen dadurch nicht automatisch diesen neuen Scene-Guard.

Aktueller begrenzter Nachweis siehe PROJECT_IDENTITY.md; vorherige befüllte Scene-Abnahmen bleiben datiert. Stand 2026-10-04: 56 HTTP-MCP-Tools, 106 bestandene Node-Tests und Java-Prüfungen. Installierter Build e578dabfad8d mit Source/Archiv/Installation/HTTP/Bitwig abgeglichen. Scene-Abläufe prüfen nun Projektname und beobachtete öffentliche Projektwurzel-Channel-ID im Controller sowie zwischen Teilphasen und während Readbacks. Native Abweisung falscher/fehlender IDs und reguläre Abläufe mit eigenen leeren Scenes live bestätigt. Testscenes entfernt, vollständige Originalbaseline separat bestätigt. Vollständiger Auftrag mit 51 Abschnitten bleibt offen.


## Öffentliche Scene-Auswahl – aktueller Nachweis

bitwig_get_scene_selection liest alle vorhandenen Scenes in globalen Fenstern mit 16 Einträgen und meldet tatsächliche öffentliche Scene.addIsSelectedInEditorObserver-Callbacks samt Revision, Zeit und Auswahlindizes. Anzahl, Index, Existenz, Name, Farbe, Clip-Anzahl und beobachtete Projektidentität werden gegen vollständige Inventuren verglichen. Die Banknavigation wird nur bei identischem Projekt zurückgestellt; das Ergebnis ist zeitlich beobachtet und kein atomarer Projektsnapshot. Keine exklusive oder stabil per Scene-UUID identifizierte Auswahl behauptet.

bitwig_select_scene verlangt sceneIndex, expectedName, expectedCount und confirm=true. Eine separate während init erzeugte Ein-Slot-Scene-Bank prüft alle Vorwerte im Controller-Thread. Scene.selectInEditor wird für ein noch nicht ausgewähltes Ziel genau einmal gesendet; der spätere Auswahlcallback muss im selben Observer eine neue Revision haben. Anschließend bestätigt eine unabhängige komplette globale Auswahl-Inventur den Zielzustand. Bei bereits beobachtet ausgewähltem Ziel: executed=false, verified=true, newCallbackRequired=false. Dry Run: executed=false, verified=false. Fehler bewahren Dispatchbelege; Unknown/Timeout nicht automatisch wiederholen.

Nach Strukturänderungen kann die private Zielbank durch automatische Indexbegrenzung einen ungültigen Cache haben. Ein öffentlicher Observer aus dem unabhängigen normalen Scene-Fenster darf nur bei identischem Projekt, Count, Index und allen Metadaten einspringen. Sein scopePath wird für Vorwert und spätere Revision festgehalten; Zähler verschiedener Observer sind nicht vergleichbar. Ein fehlender Callback in der Gesamtinventur erlaubt höchstens eine begrenzte rein lesende Fensternavigation zu einer anderen vorhandenen Scene und zurück. Identität vor den Schritten sowie Metadaten nachher prüfen; observerWindowRefreshes nennt diesen Wiederanlauf. Bleibt der Callback unbekannt, bleibt die Inventur unverifiziert. Dies löst keinen selectInEditor-Setter aus.

Stand 2026-10-04: 61 HTTP-MCP-Tools, 123 bestandene Node-Tests und Java-Prüfungen. Installierter Build 6ce942eded5e mit Source/Archiv/Installation/HTTP/Bitwig abgeglichen. Vollständige Scene-Playback-Inventur, Scene.launch, launchWithOptions und Launcher-Bankstop mit eigener Kick/Bass-Fixture in globaler Scene17 live bestätigt. Eigene Tracks/Clips und elf Scenes entfernt; Originalstruktur/Auswahl separat bestätigt; aktueller Playhead 629.4016666666139 statt ursprünglicher 0, vollständige Baseline INCOMPLETE. Vollständiger Auftrag mit 51 Abschnitten bleibt offen.


## Scene-Playback – aktueller Nachweis

Stand 2026-10-04: 61 HTTP-MCP-Tools, 123 bestandene Node-Tests und Java-Prüfungen. Installierter Build 6ce942eded5e mit Source/Archiv/Installation/HTTP/Bitwig abgeglichen. Vollständige Scene-Playback-Inventur, Scene.launch, launchWithOptions und Launcher-Bankstop mit eigener Kick/Bass-Fixture in globaler Scene17 live bestätigt. Eigene Tracks/Clips und elf Scenes entfernt; Originalstruktur/Auswahl separat bestätigt; aktueller Playhead 629.4016666666139 statt ursprünglicher 0, vollständige Baseline INCOMPLETE. Vollständiger Auftrag mit 51 Abschnitten bleibt offen.

bitwig_get_scene_playback liest die vollständige Scene-/Track-/Slot-Matrix durch globale Track- und Scene-Fenster, ohne feste Projektgröße. Die flache Track-Bank enthält verschachtelte Tracks; Master ist separat. Öffentliche isPlaying/isRecording/isPlaybackQueued/isRecordingQueued/isStopQueued-Values stammen aus interessierten Observern und Gettern. Projektname/Root-ID, Anzahl und Metadaten werden erneut geprüft. Ergebnis ist zeitlich beobachtet und kein atomarer Projektsnapshot.

bitwig_launch_scene verlangt sceneIndex, expectedName, expectedCount und confirm=true. Vorwerte einer unabhängigen Ein-Slot-Scene-Bank sowie Projektwurzel, Scene-/Track-Bankanzahl und Record-/Automation-Flags werden direkt im Controller geprüft. Ein Aufruf von Scene.launch beziehungsweise launchWithOptions; letzterer erlaubt genau quantization=[default,none,8,4,2,1,1/2,1/4,1/8,1/16] und launchMode=[default,from_start,continue_or_from_start,continue_or_synced,synced]. Nachher vollständige unabhängige Matrix: alle beobachteten befüllten Zielslots spielen, keiner davon queued/stopQueued, mindestens ein zuvor nicht spielender Zielslot ist neu gestartet, Metadaten/Tracks/Root unverändert. Bereits laufende Clips beweisen keinen Neustart; leere Scene ohne neue Zielaktivität bleibt nach Ausführung unverifiziert. Queue allein ergibt keinen Erfolg. waitMs=100..120000; nach Timeout nicht erneut starten.

bitwig_stop_launcher verlangt die vollständige frisch gelesene Liste aller regulären Channel-IDs, expectedCount und confirm=true. Ein öffentlicher SceneBank.stop-Aufruf; sein Wirkungskreis ist der Launcher der Root-Bank. Spätere komplette Matrix muss alle playing/recording/queue/stopQueued-Flags false und Metadaten unverändert bestätigen. Bereits inaktiv: nativer Dry-Preflight und separate Inventur, executed=false/verified=true. Kein erfundener Scene.stop und kein Transport.stop-Aufruf in diesem Tool. Tatsächlicher Transportzustand und alle Slot-Änderungen werden zurückgegeben. Aufnahme/Automation aktiv oder vorgemerkt wird in diesen neuen Flows konservativ abgewiesen; generische öffentliche API-Verfügbarkeit dadurch nicht als API-Limit ausweisen.

Dry Runs führen keinen Launch-/Stop-Setter aus. Nach bereits bestätigtem Dispatch bleibt executed=true bei späterem Fehler erhalten; ungewisse Ausführung bleibt null/EXECUTION_UNKNOWN, keine Wiederholung. Neu erkannter Projektwechsel wird vor der nächsten Nachinventur abgewiesen. restartVerified=false, emptySlotBehaviorVerified=false, contentVerified=false: vollständige Slot-Aktivität und Metadaten beweisen weder internen MIDI-/Audio-Inhalt, Clip-Neustart noch nicht beobachtbare Einstellungen leerer Stop-Slots.

Details [SCENE_PLAYBACK.md](SCENE_PLAYBACK.md). Playhead-Rückstellung auf 0 OFFEN: tatsächlicher aktueller Playhead 629.4016666666139, Transport stopped, playStartPosition0. Vollständige Baseline INCOMPLETE; keine vollständige Wiederherstellung behaupten. Gezieltes Stoppen einer einzelnen Scene als transparenter koordinierter Track-Workflow; launchAlt/release/returnToArrangement; Recording- und Group-Playback-Abnahmen; Quantisierungs-/Queue-Transitions und alle Optionskombinationen; lange Notenfenster; befüllte Multitrack-/Audio-/Automation-Inhalte und Concurrent-Tests; Track-Cursor nach Move; Group-Create; Routing/MIDI/Hardware/Modulatoren; vollständige VST2/VST3/CLAP-Matrix; Audio-/Langzeit-/Parallelitäts-Abnahme. Tatsächlicher gleichnamiger Projektdateiwechsel nicht live getestet. Kein vollständiger API- oder Anhang-Abschluss. Gesamtgoal bleibt ACTIVE.
