import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {resolve,join} from 'node:path';
const root=resolve(import.meta.dirname,'..'),working=join(root,'release-candidates/note-preflight-evidence-20261010'),sha=b=>createHash('sha256').update(b).digest('hex'),read=p=>readFile(join(root,p),'utf8');
const output='docs/BATCHED_MIDI_NAVIGATION_DOCUMENTATION.json';
try{await read(output);throw Error('Preserve existing documentation checkpoint');}catch(e){if(e.code!=='ENOENT')throw e;}
const matrix=JSON.parse(await read('docs/DEVELOPMENT_REQUIREMENTS.json')),proof=JSON.parse(await read('docs/BATCHED_MIDI_NAVIGATION_ARCHIVE_VERIFICATION.json')),release=JSON.parse(await read('docs/DEVELOPMENT_RELEASE.json'));
if(proof.status!=='BATCHED_MIDI_NAVIGATION_PACKAGED_REGRESSION_PASS'||matrix.items!==729||matrix.sections!==51||matrix.requirements.length!==729)throw Error('Catalog or packaged checkpoint not confirmed');
const original=matrix.requirements.map(({id,section,sectionTitle,sourceLine,originalText})=>({id,section,sectionTitle,sourceLine,originalText})),originalHash=sha(JSON.stringify(original)),auditHash=sha(await read('docs/FULL_GOAL_AUDIT.json')),currentHash=sha(await read('docs/CURRENT_RELEASE.json'));
const stamp=new Date().toISOString(),history=join(root,'docs/current-status-document-history/batched-midi-navigation-'+randomUUID());await mkdir(history,{recursive:true});
for(const p of ['HANDOVER.md','README.md','SPEC.md','docs/CURRENT_STATUS.md','docs/BATCHED_DEVELOPMENT_HANDOVER.md','docs/DEVELOPMENT_REQUIREMENTS.json','docs/DEVELOPMENT_RELEASE.json'])await copyFile(join(root,p),join(history,p.replaceAll('/','_')));
const I='IMPLEMENTED_WITH_SCOPE_LIMITS_NATIVE_PENDING',P='PARTIAL_GENERIC_ACCESS_NATIVE_PENDING',U='PUBLIC_API_LIMITATION_IN_STATED_SCOPE';
const deviceReasons={
 'Device-ID lesen':[P,'Device-ID ist Track-ID/Position beziehungsweise Kontext/Route; keine permanente Device-UUID. Chain-Änderungen invalidieren Adressen.'],
 'Device-Hersteller erkennen, wenn API verfügbar':[U,'Device hat in der geprüften API25 keinen allgemeinen Hersteller-Getter. presetCreator bezeichnet Preset-Ersteller, nicht Plugin-Hersteller. Browser-Creator kann ergänzende Inhaltsmetadaten liefern, beweist aber nicht jeden geladenen Hersteller.'],
 'Device-Type erkennen':[P,'Device.deviceType und isPlugin sind öffentlich und gebunden; diese Kategorien bestimmen nicht zuverlässig VST2/VST3/CLAP-Format oder eindeutige Plugin-Produktidentität.'],
 'Device auswählen':[P,'select_device_route bindet einen eigenen gepinnten Cursor mit Objektgleichheit. Device.selectInEditor ist generisch verfügbar; interne Cursor-Auswahl beweist keine UI-Auswahl.'],
 'Device aktivieren/deaktivieren':[I,'Device.isEnabled ist öffentliches beobachtetes SettableBooleanValue; generischer Set/Read mit Scope und späteren Gettern.'],
 'Bypass':[P,'Device.isEnabled bietet Aktivierung/Deaktivierung. Kein universeller separater Bypass-/Wet-Dry-Getter für alle Plugins; geräteeigene Bypass-Parameter müssen entdeckt werden.'],
 'Device verschieben, falls API verfügbar':[I,'move_device nutzt InsertionPoint.moveDevices, getrennte Quell-/Zielbindungen, Chain-Differenzen und Objektgleichheit. Unknown stoppt alle Reads/Restores; kein vollständiger Plugin-State-Vergleich.'],
 'Device löschen':[I,'delete_device nutzt DeleteableObject.deleteObject mit Ziel-/Chain-Guards und unabhängiger Chain-Differenz. Unknown stoppt weitere Cursorzugriffe.'],
 'Device duplizieren, falls API verfügbar':[I,'duplicate_device nutzt InsertionPoint.copyDevices und exakte Chain-Differenz; kein vollständiger serialisierter Plugin-State-Nachweis.'],
 'Device Browser öffnen':[I,'browser_open/BrowserControls verwenden öffentliche InsertionPoint-/PopupBrowser-Bindungen; Scope/Existenz unabhängig prüfen.'],
 'Devices laden':[P,'Browserauswahl plus Commit und Chain-Differenz vorhanden. Tatsächliche installierte Inhalte/Formatspezifika und jeder Commit bleiben nativ abzunehmen.'],
 'Presets laden':[P,'device_presets/BrowserControls nutzen öffentliche Preset-/Browserpfade und Readback; kein vollständiger Preset-Audio-/Plugin-State-Nachweis.'],
 'Presets wechseln':[I,'DevicePresets stellt getrennte begrenzte Legacy-Preset-Bindungen und bewachte Wechsel mit Readback bereit. Deprecated ist kein pauschales API-Verbot.'],
 'Preset Name lesen':[I,'Device.presetName ist gebundenes beobachtetes StringValue; Cursor-/Device-Scope muss stimmen.'],
};
const parameterReasons={
 'Parameter Name':[I,'Device.addDirectParameterNameObserver und Parameter.name liefern tatsächliche Namen.'],
 'Display Name':[P,'Öffentlicher Parameter.name und direkte Namen sind verfügbar. Separater universeller kurzer/langer Display-Name ist nicht garantiert; unbekannte Felder nicht aus Namen erfinden.'],
 'aktueller normalisierter Wert':[I,'Direkte NormalizedValue-Observer beziehungsweise Parameter.value/RangedValue.get. Direkte Device-Werte sind Observerdaten, keine unabhängige synchrone Getterinventur.'],
 'angezeigter Wert':[I,'Direkter ValueDisplayObserver beziehungsweise RangedValue.displayedValue liefert tatsächliche Zeichenfolge.'],
 'Einheit':[P,'Display/parseNatural unterstützen erkannte Hz/dB/ms/Ratio/BPM. API hat keine universelle physikalische Unit-/Skalenmetadaten für sämtliche Direct-Parameter.'],
 'Min/Max, soweit verfügbar':[P,'Normalized0..1 ist bekannt; getRaw definiert keine allgemeine physikalische Min-/Max-Skala. Belegte Caller-Mapping oder begrenzte Displayproben; fehlende Grenzen unbekannt.'],
 'Default':[U,'Parameter.reset öffentlich, aber kein allgemeiner Parameter.getDefault. RangedValue.getOrigin ist kein Default-Nachweis. ParameterReset liest Reset-Zielwert, garantiert keinen erfundenen Default.'],
 'Exists':[P,'Parameter erbt ObjectProxy.exists; direkte Parameter haben IDs/Device-Existenz, keinen einzelnen DirectParameter.exists-Getter.'],
 'Modulated Value, falls verfügbar':[P,'Parameter.modulatedValue öffentlich und über registrierte Parameter lesbar. Kein allgemeiner DirectParameter-Modulationsgetter oder komplette Modulationsroute.'],
 'Automationsstatus':[I,'Parameter.hasAutomation und ParameterAutomation-Spezialtool mit beobachteter Owner-/Page-Bindung; keine Punktinventur.'],
 'Read':[I,'Direkte Parameterliste/readDirect und generische registrierte Parameter-/RangedValue-Reads. Observerbereitschaft und Scope begrenzen Aussage.'],
 'Write':[I,'set_parameter/setDirect und registrierte Parameter.value-Setter mit Vorwert-/Scopeprüfung und späterer Bestätigung; natürliche Einheiten nur belegte Skala/Display.'],
 'Reset':[P,'ParameterReset nutzt öffentlichen Parameter.reset und spätere Getter für unterstützte Owner-/Page-Bindungen. Beliebiger Direct-Parameter-ID-Reset ohne Parameterobjekt ist nicht implementiert.'],
 'Increment/Decrement':[P,'ValueIncrement für registrierte SettableRangedValue sowie beobachtete berechnete Ziele; Device.incDirectParameterValueNormalized öffentlich, vollständiger semantischer Direct-ID-Increment noch separat zu prüfen.'],
 'Observer':[I,'Direct ID/Name/Value/Display-Observer und registrierte Values; keine neue native Frischegarantie aus statischer Inventur.'],
};
const modulationReasons={
 'Modulatoren erkennen':[P,'LegacyModulationScopes bindet acht öffentliche Device.getModulationSource-Einträge. Keine vollständige moderne Modulator-/Track-Modulator-Inventur in API25 nachgewiesen.'],
 'Modulatoren auswählen':[P,'ModulationSource.toggleIsMapping mit frischem Legacy-Scope/Vorwert/Mapping-Readback vorhanden; kein universeller moderner Modulator-Auswahlcursor.'],
 'Parameter lesen':[P,'Legacy Macro.getAmount/Parameter.value und Device-Remote-/Direct-Parameter lesbar; nicht jede interne moderne Modulator-Eigenschaft exponiert.'],
 'Parameter setzen':[P,'Registrierte Legacy-Macro-/Remote-/Device-Parameter über generische Set/Readback-Guards; vollständige moderne Modulatorparameter-Inventur fehlt.'],
 'Modulationswerte':[P,'Parameter.modulatedValue liefert den modulierten Parameterwert. Kein allgemeiner Live-Modulator-Ausgangs-/Signalinventurgetter.'],
 'Remote Controls':[I,'Für16 Device-Fenster CursorRemoteControlsPage mit acht Parameters und Page-Namen/Index gebunden; Paging generisch. Nicht auf acht Direct-Parameter begrenzt.'],
 'Mapping-Status':[P,'ModulationSource.isMapping/isMapped und bewachtes toggleIsMapping sind für Legacy-Bindungen erreichbar; keine komplette Source-Target-Matrix.'],
 'Modulation Amount':[U,'Legacy Macro.getAmount liefert Macro-Steuerwert. Öffentliche ModulationSource besitzt keinen allgemeinen Source-Target-Tiefengetter/-setter; nicht mit Macro-Amount oder modulatedValue gleichsetzen.'],
 'Modulator Pages':[P,'CursorRemoteControlsPage.pageNames/selectedPageIndex/pageCount zugänglich. Remote-Control-Pages sind keine allgemeine moderne Modulator-Page-Inventur.'],
 'Device Modulators':[P,'Acht Legacy-Quellen/Macros am gepinnten Device, nicht vollständige moderne Modulatorhierarchie.'],
 'Track Modulators':[U,'In geprüften Track-/Device-/ModulationSource-Deklarationen keine allgemeine Track-Modulator-Bank/CRUD-Route. Track-Parameter/Device-Macros sind andere zugängliche Teilfunktionen; UI-Erkundung bleibt Alternative.'],
};
const automationReasons={
 'Automation Write':[I,'TransportAutomation arrangier-/launcherWrite mit Scope, Vorwert, späteren Getter-Pässen. Keine aufgezeichneten Inhalte daraus ableiten.'],
 'Automation Read':[P,'Öffentliche Write-/Override-/hasAutomation-Flags und aktuelle Parameterwerte; kein allgemeines zeitbasiertes Lesen von Automationspunkten.'],
 'Automation Modes':[I,'Öffentlicher automationWriteMode und bewachte touch/latch/write-Enumwerte in TransportAutomation.'],
 'Parameter Automation':[P,'Parameter.hasAutomation, deleteAllAutomation und restoreAutomationControl zugänglich; kein allgemeiner Punkt-/Kurveneditor.'],
 'Automation Status':[I,'Transport-Flags und Parameter.hasAutomation unabhängig als Values/Scopes lesen; Punktsammlung nicht verifiziert.'],
 'Touch/Latch/Write, falls vorhanden':[I,'TransportAutomation bietet nachgewiesene öffentliche Mode-Enumwerte touch/latch/write; Parameter.touch zusätzlich generische öffentliche Operation.'],
 'Clip Automation':[P,'Launcher-Automationsschreibflag/Clip-Playback vorhanden. Kein allgemeiner Clip-Automationspunkt-CRUD in geprüfter API25.'],
 'Arranger Automation':[P,'Arranger-Automationsschreibflag/Transport vorhanden. Kein allgemeiner frei editierbarer Arranger-Automationspunkteditor in geprüfter API25.'],
 'Automation Values':[P,'Aktueller normalisierter/Raw-/modulierter Parameterwert öffentlich; kein beliebiger Automationswert nach Zeitposition.'],
 'Automation Enable/Disable':[P,'Transport-Aufnahme-/Write-Flags zugänglich; kein allgemeiner parameterweiser Read-Enable-Flag für sämtliche Automationsspuren.'],
 'Automation Override':[I,'Transport.isAutomationOverrideActive und öffentliche Parameter-/Transport-Steuerungen lesen; tatsächliche Zielwerte getrennt prüfen.'],
 'Restore Automation Control':[P,'Transport.resetAutomationOverrides bewacht und lokal geprüft; Parameter.restoreAutomationControl generisch, konkreter Parameterzustand benötigt unabhängige Zielprüfung.'],
};
const sources=['src/server.mjs','src/traversal.mjs','src/navigation-evidence.mjs','src/devices.mjs','src/move.mjs','src/natural.mjs','extension/src/main/java/de/jextcy/bitwigmcp/Extension.java','extension/src/main/java/de/jextcy/bitwigmcp/LegacyModulationScopes.java','extension/src/main/java/de/jextcy/bitwigmcp/ParameterReset.java','extension/src/main/java/de/jextcy/bitwigmcp/ParameterAutomation.java','extension/src/main/java/de/jextcy/bitwigmcp/TransportAutomation.java','docs/api-inventory.json'];
const sourceEvidence=await Promise.all(sources.map(async file=>({file,sha256:sha(await readFile(join(working,file)))})));
let newlyReviewed=0;
for(const item of matrix.requirements){const text=item.originalText.replace(/^- /,'');let pair;
 if(item.section===11)pair=deviceReasons[text]??(text.includes('traversieren')||text==='alle Devices eines Tracks finden'?[I,'Device-/Layer-/Pad-/FX-Slot-Banks, list_devices/list_device_tree und objektgeprüfte Routen vorhanden; maxDepth/maxNodes/Paging begrenzen Inventur. Unknown beendet Reads und Restores.']:[P,'Allgemeine Device-Banks/directParameter-Observer/Browser unterstützen geladene Inhalte. Pluginformat, konkrete Installation, Parameterumfang und jeder genannte native Typ benötigen native Abnahme; keine spezifische Formatidentität aus isPlugin.']);
 if(item.section===12)pair=parameterReasons[text];
 if(item.section===13||item.section===14)pair=[P,`${text}: über tatsächliche Direct-IDs/Namen/Werte, Parameter-/Remote-Bindungen und Display-Suche zugänglich, soweit das konkrete Device diese Eigenschaft exponiert. Keine hart erfundene EQ-/Compressor-Zuordnung oder Skala. Exakte/normalisierte Namen, ID und Index werden aufgelöst; Mehrdeutigkeiten abweisen. Sidechain-Quellrouting nicht aus einem beliebigen Parameterwert ableiten. Jeder Devicefall bleibt nativ abzunehmen.`];
 if(item.section===15)pair=[P,`${text}: generische Native-/Plugin-Device-/Direct-Parameter-/Browserpfade und Layer-/Pad-/Slot-Traversierung sind implementiert. Exakte IDs/Namen und verfügbare Inhalte vor Nutzung entdecken; kein nachgewiesener Gesamttest dieses Device-Typs im aktuellen Build.`];
 if(item.section===16)pair=modulationReasons[text];
 if(item.section===17)pair=text.includes('Patch-Struktur')||text.includes('Module')||text.includes('Kabel')?[U,`${text}: geprüfte API25 stellt Device-/Parametersteuerung, aber keinen allgemeinen Grid-Modul-/Kabel-/Patch-Struktur-CRUD bereit. UI-/Preset-Bedienung als Alternative untersuchen; keine native MCP-Patch-Editierbarkeit behaupten.`]:[P,'Grid als tatsächliches Device über normale Device-/Direct-/Remote-Parameterpfade steuerbar, soweit Parameter öffentlich exponiert sind. Kein interner Patchinhalt daraus abgeleitet.'];
 if(item.section===18)pair=automationReasons[text];
 if(item.section>=11&&item.section<=18&&!pair)throw Error('Explicit assessment missing '+item.id+' '+text);
 if(pair){newlyReviewed++;Object.assign(item,{assessment:pair[0],assessmentReason:pair[1],assessmentAt:stamp,sourceEvidence,localCheckpoint:proof.buildId,nativeVerification:'NOT_PROVEN_FOR_CURRENT_DEVELOPMENT_BUILD',closed:false,sourceEvidenceIsRuntimeVerification:false});}
 if(item.section===28&&item.sourceLine<=892)Object.assign(item,{assessment:I,assessmentReason:`${text}: MidiBindings deklariert/bindet einen Input/Output und eigenen NoteInput, typisierte Channel-Voice-/SysEx-Sendungen sowie Callback-Status. SysEx vor crashgefährdetem API-Eintritt validieren. Keine Hardware-/Zustellungsbestätigung; NoteInput ignoriert MIDI-Kanal. 176 Java-Checks/44 Belege und echter SDK-HTTP-Pfad lokal geprüft. Keine Hardwareautowahl, keine Treiberänderung; eigener Input startet außerhalb All Inputs.`,assessmentAt:stamp,sourceEvidence:await Promise.all(['extension/src/main/java/de/jextcy/bitwigmcp/MidiBindings.java','extension/src/main/java/de/jextcy/bitwigmcp/MidiMessages.java','src/midi-schema.mjs','test/midi-http.test.mjs'].map(async file=>({file,sha256:sha(await readFile(join(working,file)))}))),localCheckpoint:proof.buildId,closed:false});
}
if(newlyReviewed!==131)throw Error('Expected131 individually reviewed device items');
matrix.reviewedItems=matrix.requirements.filter(r=>r.assessment!=='REVIEW_REQUIRED').length;matrix.reviewedSections=[...new Set(matrix.requirements.filter(r=>r.assessment!=='REVIEW_REQUIRED').map(r=>r.section))].sort((a,b)=>a-b);matrix.latestLocallyTestedBuild=proof.buildId;matrix.timestamp=stamp;
for(const group of matrix.groups){for(const entry of group.sources)entry.sha256=sha(await readFile(join(working,entry.file)));if(group.id==='hardware_midi')group.next='MIDI-Port-/Input-/Output-Grundlage lokal implementiert/geprüft; gemeinsame native Init-/Port-Abnahme und freiwilliges explizites Testziel erforderlich. Kein physischer Zustellungsnachweis aus API-Rückkehr.';if(group.id==='devices_parameters_modulation')group.next='131 Einzelpunkte bewertet; Device/Parameter-/EQ-/Compressor-/Automationfälle und verbleibende Modulations-/Plugin-/Browsergrenzen im gemeinsamen Release nativ prüfen. Keine vollständigen modernen Modulator-/Grid-Patch-CRUD-Fähigkeiten vortäuschen.';}
if(originalHash!==sha(JSON.stringify(matrix.requirements.map(({id,section,sectionTitle,sourceLine,originalText})=>({id,section,sectionTitle,sourceLine,originalText}))))||matrix.requirements.some(r=>r.closed))throw Error('Original catalog or open state altered');
const prior={buildId:release.latestLocallyTestedBuild,archive:release.checkpointArchive,sha256:release.checkpointArchiveSha256};Object.assign(release,{timestamp:stamp,latestLocallyTestedBuild:proof.buildId,checkpointArchive:proof.immutableCheckpoint,checkpointArchiveSha256:proof.archiveSha256,immutableCheckpoint:proof.immutableCheckpoint,archiveSha256:proof.archiveSha256,verification:'docs/BATCHED_MIDI_NAVIGATION_ARCHIVE_VERIFICATION.json',previousCheckpoint:prior,candidateInstalled:false,nativeVerified:false,fullGoalComplete:false});
const remaining=729-matrix.reviewedItems;
const handover=`# Bitwig API MCP – gebündelte Entwicklung

Stand: ${stamp}. Ein verantwortlicher Schreibprozess, keine Subagenten. Verbindlicher Auftrag: ${matrix.goalAttachment}. 51 Abschnitte/729 Originalanforderungen vollständig erhalten; Gesamtziel aktiv und nicht abgeschlossen. Gemeinsames Verzeichnis ${working}; keine separaten Feature-Kandidaten/Installationen.

## Aktive und vorbereitete Stände

Installierter Rückfallstand1a4d4968: CURRENT_RELEASE unverändert, Archiv-SHA256 cecf3aeddc8075d49080f02326a1d329e76769469f17bf6c2e6bb12d7f1c87a1. Frische Readonly-Prüfung11:16UTC: localhost8875 verweigerte Verbindung,0 Bitwig-Prozesse. Frühere PID110540 daher nicht als aktuell lebend annehmen; vor Integration Serverprozess/Port frisch identifizieren. Kein Prozess/Bitwig wurde in dieser Etappe durch den Agenten gestartet oder beendet. Kein DAW-Schreibaufruf.

Gemeinsamer lokaler Checkpoint **${proof.buildId}**, SHA256 ${proof.archiveSha256}, ${proof.archiveBytes}Byte. Unveränderliches Archiv: ${proof.immutableCheckpoint}. Nicht installiert/nativ verifiziert. Vorheriger MIDI-Checkpoint b7abc954 bleibt archiviert, 492 Node-Tests; davor4e620c8e. Root-runtime-Sources sind historische Stände; ausschließlich developmentDirectory aus DEVELOPMENT_RELEASE weiterentwickeln. Git weiterhin vollständig untracked, keine Commits/Resets/Branchwechsel.

## Implementiert

- Erhaltene Grundlagen: konservative Noten-Preflight-Ausführungsbelege; Zwei-Tick-Readback und echte Receiver/Pin/Exists-Prüfung; geplante Gain-Zwischenstufe für drei historische Kollisionen; Natural-Proben stoppen nach unknown; strenge Status-Snapshotseiten mit sichtbaren Fehlern und Scope. Gain-Zwischenstufe weiterhin nur lokal modelliert, native Wirksamkeit offen.
- MIDI: Definition1 Input/1 Output, public MidiIn/MidiOut-Bindungen in init, eigener MCP Note Input1. consumeEvents=false, includeInAllInputs=false; keine Hardwareauswahl/Autoerkennung. Callbackzähler/letzte Short-MIDI-Metadata; SysEx-Payload nicht gespeichert/ausgegeben.
- bitwig_midi: state und typisierte NoteOn/Off,CC,PitchBend,Channel-/PolyPressure,ProgramChange,Raw-Channel-Voice/SysEx. Frische Projekt-/Instanz-/Port-Kontexte, confirm und explizite Zustimmung zu unbestätigtem Ziel. SysEx-Framing/7Bit vor API-Eintritt prüfen: ungültiges SysEx kann abAPI19 Controller abstürzen lassen. NoteInput-Kanal wird laut öffentlicher API ignoriert. Generische MidiOut-/NoteInput-Sendungen gesperrt; Capability-Matrix verweist auf semantischen Pfad.
- Öffentliche Sender-Rückkehr bedeutet executed=true/verified=false/VERIFICATION_UNAVAILABLE, keine behauptete Hardwarezustellung/musikalische Wirkung. Ausnahme nach Sendung unknown/noAutomaticRetry. Status prüft tatsächliche Bindingrefs auch nach Gettern/abschließend, Root-ABA verwirft Werte.
- navigation-evidence: gemeinsamer terminaler Zustand für verschachtelte Device-/Bank-/Cursor-Traversierungen, Route-Selection, Device-CRUD und Move. Nach unbekanntem Getter/Setter/Navigation keine weiteren API-Reads/Writes/Restores. Erste unklare Rückstellung beendet übrige. Bekannte Hauptmutation bleibt als executed=true erhalten, unklare Folgeabfrage separat. Unvollständige Unknown-Bäume werden unterdrückt. Weitere semantische Bereiche noch prüfen.

## Tests und Belege

Kumulativer Vollbuild: ${proof.nodeTestsPassed} Node-Tests, ${proof.javaClassesPassed} geforderte Java-Klassen plus${proof.additionalIntegrationJavaClasses} Integrationsklassen,51 Java-Testquellen. ${proof.compiledClassesCompared} Archivklassen und4 Ressourcen bytegenau geprüft; gepackte MidiBindingsTest und vier Notenklassen bestanden. Source-/Lock-Digest unabhängig geprüft. Alle75 Eingabeschemas/zwei Resources;98 schema-gültige illustrative Beispiele. Lockfile unverändert. Beleg docs/BATCHED_MIDI_NAVIGATION_ARCHIVE_VERIFICATION.json; Log logs/batched-midi-navigation-build.log.

MIDI:176 Java-Checks/44 tatsächliche Dispatcherbelege; stateful/stateless SDK-HTTP prüft native Ergebnisse und Schemaabweisung ohne Dispatch. Unknown-eigene Sessions nicht DELETEd; bekannte eigene Sessions beendet. Historischer Baselinehash unverändert; fünf MIDI-Sendedeclarations werden exakt auf bewusste Policyänderung verglichen. Kein nativer Hardwaretest.

Navigation:28 gezielte Tests bestanden, darunter Unknown-Pin, Bankquery/Paging, Move-Setup/-Mutation/-Readback/-Restore; nach Unknown0 Folgeaufrufe. Erster Anpassungslauf korrigierte alte Erwartung executionUnknown=false bei unklarer Folgeabfrage und erhielt bekanntes executed=true. Fehlende native executed-Felder jetzt explizitnull; widersprüchliche true/unknown-Belege behalten true, bleiben unknown. Erste MIDI-Zieltests24/26: frisch erzeugte Inventur benötigte datierte Belege und historische Policyprüfung; korrigiert26/26. Fehlversuche erhalten, nicht rückwirkend als PASS markieren.

## Anforderungsbewertung und Grenzen

${matrix.reviewedItems}/729 einzeln bewertet;${remaining} weiter REVIEW_REQUIRED. Neu131 Punkte in Abschnitten11..18 plus MIDI9 aktualisiert. Alle Originaltexte/IDs/Zeilen gleich, alle closed=false. Quellenanker sind keine Funktions-/Runtimebeweise. EQ/Compressor/native/VST2/VST3/CLAP benötigen konkrete Device-/Parameter-/Displayabnahme. Keine permanente Device-UUID, allgemeiner Hersteller-/Defaultgetter, universelle physikalische Skala, komplette moderne Modulator-/Source-Target-Tiefenmatrix, Grid-Modul-/Kabel-CRUD oder frei editierbare Automationspunktinventur in geprüfter API25 nachgewiesen. Legacy8 Quellen/Macros und Parameter-/Remote-/Write-/Override-Teile getrennt dokumentieren; API-Grenze nicht mit Implementierungsgrenze verwechseln.

## Schutz und Fortsetzung

Zusätzlicher historischer New1*-Tab bleibt unbekannt: keine fremde/unbekannte Arbeit verwerfen. Hauptprojekt zuletzt gesichert unter logs/preserved-projects/snapshot-clip-content-20261009/New 1/New 1.bwproject, SHA2568dd8e65204bdcdc5273b4f5b62023e4bc63ab115fa5496e2332f1220da9bf333; keine neue Projektprüfung daraus behaupten. Historischer Pressure-Stale-Request08d18445-27d8-4f5a-a1c7-d7bb598dbdf5 bleibt unknown/unresolved1, Originalsession nicht löschen. Keine Sicherheits-/ACL-/Defender-/Treiber-/Audioänderung, keine Codex-Memory-Schreibvorgänge.

Nächster Schritt: Track/Mixer/Routing9/10/26/27, Browser/Presets/UI22..25 und Ereignisse29 einzeln prüfen und reale Lücken im selben Verzeichnis ergänzen. Verbleibende Navigation-/Unknown-Grenzen in Track-/Scene-/Launcher-/Browser-/Paging-Handlern prüfen. Dann restliche Foundation-/Acceptance-Anforderungen bewerten. Erst nach gebündelter Implementierung gemeinsamer finaler Build und gesicherte Installation/native breite Abnahme einschließlich EQ/Compressor/Expressions/Gain/Launcher/Persistenz/Reconnect. Bitwig offline ist kein Grund, unabhängige Entwicklung zu stoppen.

## Dokumentation / Second Brain

Diese Übergabe steht identisch in HANDOVER.md, docs/BATCHED_DEVELOPMENT_HANDOVER.md und Obsidian06_Musik/Bitwig API MCP - Gebuendelte Entwicklung 2026-10-10.md. Alte zentrale Dokumente vor Aktualisierung vollständig gesichert unter ${history}. DEVELOPMENT_RELEASE/DEVELOPMENT_REQUIREMENTS/CURRENT_STATUS/README aktualisiert, FULL_GOAL_AUDIT und installierter CURRENT_RELEASE unverändert.
`;
await writeFile(join(root,'docs/DEVELOPMENT_REQUIREMENTS.json'),JSON.stringify(matrix,null,2)+'\n');await writeFile(join(root,'docs/DEVELOPMENT_RELEASE.json'),JSON.stringify(release,null,2)+'\n');
const vault='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP - Gebuendelte Entwicklung 2026-10-10.md';await copyFile(vault,join(history,'SECOND_BRAIN_HANDOVER.md'));
for(const p of [join(root,'HANDOVER.md'),join(root,'docs/BATCHED_DEVELOPMENT_HANDOVER.md'),vault])await writeFile(p,handover);
await writeFile(join(root,'docs/CURRENT_STATUS.md'),`# Aktueller Entwicklungsstand\n\n${stamp}: Checkpoint ${proof.buildId},${proof.nodeTestsPassed} Node/${proof.javaClassesPassed} geforderte Java-Klassen;${matrix.reviewedItems}/729 bewertet,${remaining} noch zu prüfen. MIDI und terminale Device-Navigation lokal implementiert/geprüft, nicht installiert/nativ verifiziert. Installierter1a4-Hash unverändert; letzter Readonly-HTTP-Versuch Verbindung verweigert,0 Bitwig. Kein Gesamtabschluss. Maßgeblich ../HANDOVER.md.\n`);
await writeFile(join(root,'README.md'),`# Bitwig API MCP\n\nJava-Extension für Bitwig6.1/API25 und Node/SDK-Streamable-HTTP-MCP. Gebündelte Entwicklung51/729; Gesamtziel offen. Installierter Rückfallstand1a4d4968, lokaler Checkpoint${proof.buildId.slice(0,8)} nicht installiert. ${proof.nodeTestsPassed} Node-Tests/${proof.javaClassesPassed} geforderte Java-Klassen bestanden;${matrix.reviewedItems} Anforderungen bewertet,${remaining} weiter offen.\n\n- [Übergabe](HANDOVER.md)\n- [Arbeitsmatrix](docs/DEVELOPMENT_REQUIREMENTS.json)\n- [Entwicklungsstand](docs/DEVELOPMENT_RELEASE.json)\n- [Installierter Release](docs/CURRENT_RELEASE.json)\n- [Originalaudit](docs/FULL_GOAL_AUDIT.json)\n\nIm developmentDirectory mit PowerShell .\\build.ps1 beziehungsweise npm.cmd test arbeiten; keine kleine Featureinstallation. Erst nach gebündelter Implementierung gemeinsamer Release und vollständige native Abnahme. Frühere Dokumentation ist vor Änderungen in docs/current-status-document-history gesichert.\n`);
if(auditHash!==sha(await read('docs/FULL_GOAL_AUDIT.json'))||currentHash!==sha(await read('docs/CURRENT_RELEASE.json')))throw Error('Historical audit/installed release changed');
const hashes=await Promise.all([join(root,'HANDOVER.md'),join(root,'docs/BATCHED_DEVELOPMENT_HANDOVER.md'),vault].map(async p=>({file:p,sha256:sha(await readFile(p))})));if(new Set(hashes.map(h=>h.sha256)).size!==1)throw Error('Second Brain parity failed');
await writeFile(join(root,output),JSON.stringify({timestamp:stamp,status:'BATCHED_MIDI_NAVIGATION_DOCUMENTED',buildId:proof.buildId,originalCatalogIdentityHash:originalHash,original729Preserved:true,originalAuditUnchangedSha256:auditHash,currentReleaseUnchangedSha256:currentHash,reviewedItems:matrix.reviewedItems,remainingReviews:remaining,newDeviceItemsReviewed:newlyReviewed,history,handoverParity:hashes,candidateInstalled:false,nativeVerified:false,fullGoalComplete:false},null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({documented:true,build:proof.buildId,reviewed:matrix.reviewedItems,remaining,handoverSha256:hashes[0].sha256}));
