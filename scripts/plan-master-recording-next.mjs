import {readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),dev=join(root,'release-candidates/note-preflight-evidence-20261010'),api='C:/Program Files/Bitwig Studio/resources/doc/control-surface/api/com/bitwig/extension/controller/api',sha=b=>createHash('sha256').update(b).digest('hex');
const inventory=JSON.parse(await readFile(join(dev,'docs/api-inventory.json'),'utf8')),tools=JSON.parse(await readFile(join(root,'docs/LOCAL_TOOL_INVENTORY.json'),'utf8')),proof=JSON.parse(await readFile(join(root,'docs/API_INVENTORY_DETERMINISM_FINAL_READBACK_20261012.json'),'utf8'));assert.ok(proof.status.endsWith('_PASS'));assert.equal(tools.count,149);
const names=['bitwig_get_master_recording_state','bitwig_set_master_recording_active'];assert.ok(names.every(name=>!tools.tools.some(t=>t.name===name)));
const files=[];for(const [type,members] of [['ControllerHost',['createMasterRecorder']],['MasterRecorder',['isActive','start','stop','toggle','duration']]]){
 const path=join(api,type+'.html'),bytes=await readFile(path),text=bytes.toString('utf8'),rows=[];
 for(const name of members){const row=inventory.methods.find(r=>r.type==='com.bitwig.extension.controller.api.'+type&&r.method===name);assert.ok(row);assert.equal(row.since,20);assert.equal(row.deprecated,false);assert.ok(text.includes('id="'+name+'()"'));rows.push({method:name,documentedSignature:row.signature,since:row.since,deprecated:row.deprecated,description:row.description,reflectedMethods:row.reflectedMethods});}
 files.push({path,sha256:sha(bytes),bytes:bytes.length,members:rows});
}
assert.match(files[1].members.find(m=>m.method==='duration').description,/Only relevant when master recording is active/);
const sourceSelector=inventory.methods.filter(r=>r.type==='com.bitwig.extension.controller.api.SourceSelector');assert.deepEqual(sourceSelector.map(r=>r.method).sort(),['getHasAudioInputSelected','getHasNoteInputSelected','hasAudioInputSelected','hasNoteInputSelected'].sort());
const graph=await readFile(join(dev,'extension/src/main/java/de/jextcy/bitwigmcp/Graph.java'),'utf8'),extension=await readFile(join(dev,'extension/src/main/java/de/jextcy/bitwigmcp/Extension.java'),'utf8');assert.equal(/masterRecorder|MasterRecorder/.test(graph+extension),false);
const report={status:'NEXT_MASTER_RECORDING_PUBLIC_API_AND_LOCAL_TOOL_GAP_READBACK_PASS',timestamp:new Date().toISOString(),developmentBuildId:proof.buildId,developmentTools:149,proposedToolNames:names,proposedToolsCounted:false,implemented:false,installedApiFiles:files,sourceSelectorMembers:sourceSelector.map(r=>({method:r.method,signature:r.signature})),nativeCalls:0,nativeVerified:false,computerUseResumed:false,fullGoalComplete:false};await writeFile(join(root,'docs/MASTER_RECORDING_NEXT_API_20261012.json'),JSON.stringify(report,null,2)+'\n');
const plan=`# Nächster fachlicher Ausbau: Master-Aufnahmestatus und explizite Aktivierung

Stand2026-10-12: aktueller149er-DEV ${proof.buildId},1091 Node/83 Java. Metadatenzyklus abgeschlossen, Goal weiterhin offen. Dieser Entwurf erzeugt keinen MCPtool und ändert keinen Produktcode.

## Frisch belegte öffentliche API

ControllerHost.createMasterRecorder() liefert MasterRecorder seitAPI20. MasterRecorder.isActive() liefert BooleanValue; start()/stop()/toggle() liefern void; duration() liefert IntegerValue in Millisekunden. Alle sechs Member seitAPI20, nicht Deprecated; installierteJavadocs und tatsächliches bitwig.jar/javap gelesen. duration ist laut Dokumentation **nur relevant, während Masteraufnahme aktiv ist**. Kein Filename-/Pfad-/Format-/Samplerate-/Export-/Dateifinalisierungsaccessor dieses Interfaces. Keine Aufnahme-/Datei-/Audiosuccessbehauptung aus isActive ableiten. Voller exakter Member-/Dateihashbeleg docs/MASTER_RECORDING_NEXT_API_20261012.json.

## Nachvollziehbarer Nutzwert

bitwig_get_master_recording_state soll den projektgebundenen tatsächlich beobachteten Master-Aufnahmestatus lesen, bei aktivem Recorder zusätzlich zwei zeitlich getrennte rohe Millisekundensamples. bitwig_set_master_recording_active soll ausdrücklich genau einen gewünschten booleanStatus herstellen, per start oder stop. Keine einzelnen Richtungs-/Toggletools. Das sind zwei fachliche Read/Writeverträge für eine bisher nicht gebundene API20-Funktion, keine Aliase des Arrangement-/Launcherrecordings. Noch nicht implementiert, noch nicht zum149er-Count gezählt.

## Implementierungsgrenzen und Guards

Factory ausschließlich während init, genau einmal; MasterRecorder-, BooleanValue- und IntegerValue-Receiver typisiert sichern, markInterested und echte Observerrevisionen. Fehlende Factory/Null/Capacity/teilweise oder kalte Bindung verfügbar=false/Fehler, kein Dummy. Nicht versuchen, eine weitere generische Runtimefactory auszuführen. Extension-/CommandEvidence-/Pendingpfad mit Produktionsdispatcher prüfen. Bestehende ProjectIdentity/expectedScope/Build-/Instanz-/Root-Receiver einsetzen. Getter- und Mutationsevidenz trennen.

Reader soll bei laufendem Transport funktionieren und zwei spätere Samples samt stabiler Projekt-/Recorderidentität/Activezuordnung liefern. Dynamische Dauer ausdrücklich nicht als stabilen Setterkontexthash verwenden. Während inactive duration nicht als vergangenenDateifinalisierungswert ausgeben und möglichst nicht abfragen; milliseconds=null,durationRelevant=false. Während active roheIntegerwerte und konkrete Sampleticks/Revisionen liefern; keine unbelegte Monotonie-, maximaleLänge-, Positions- oder Audiokonsequenz erzwingen. Negative/überlaufende Werte transparent abweisen oder als ungeprüfte rawMetadaten kennzeichnen, niemals clamping/simulation.

Setter: strictInput, context/expectedScope/exakter expectedCurrent/confirm/dryRun, ausdrückliches Acknowledgement der projektweiten Master-Aufnahme und möglicher Dateiwirkung. Öffentliche Transport-/Record-/Automationflags frisch prüfen, abgestellteTransportpolicy vor Dispatch und nachfolgendenFrames. Kein Transportstart/-stop und keine GUI. Ein start/stop höchstens einmal, kein toggle. Bereits gewünschterStatus nur späterer Readback, kein Aufruf. Mindestens zwei getrennte spätere übereinstimmendeActiveframes mit neuer echter Activecallbackrevision bei Änderung. duration nach stop irrelevant, daher keine Dauer-/Reset-/Dateischließbedingung erfinden. NativeSetterrückkehr bleibt executed=true bei späteremGetterfehler; Throw-after-effect executed=null/Unknown. Timeout/Unknown sperrt weitere Fachwrites bisReload, Reader bleibt verfügbar; kein Retry/Rollback.

Neue generische MasterRecorderstart/stop/toggle-Pfade ausdrücklich auf denselben geschützten Vertrag führen oder mit SPECIALIZED_MASTER_RECORDING_REQUIRED sperren, damit neuerinitRoot die Guardpflicht nicht über api_invoke umgeht. Bloße Genericpolicy-Sperre ist kein Bitwig-API-Verbot. isActive/duration-Generics keine Audio-/Dateiverifikation zuschreiben. Factory-Signatur/Alias/Objektwechsel/Projektwechsel/ABA/CallEvidence/Sideeffects exakt testen.

Resultat kann ausschließlich **öffentlichen Active-Zielwert** bestätigen. recordingFileVerified/audioVerified/undoVerified/persistenceVerified/finalizedRecordingVerified bleibenfalse; Dateioutcome unbekannt. Ohne Filename-Getter ist sichere konkrete Export-/Dateiprüfung ein eigener späterer Pfad. RealeAufnahme bei aktivemComputerUse weiterhin nicht autorisiert; hier nur lokaleImplementierung/Mocks geplant.

## Verifikation des nächsten Zyklus

ÖffentlicheAPI-Mocks über echte Extension-/Pendingoperation; aktive/inaktiveDurationrelevanz, zweiFutureticks, positiveRevisionen, No-op/DryRun, einStart/Stop, Scope/Cold/Null/Capacity/Accessorwechsel, falsches/fehlendesEcho, Nebenwirkungen, aktiveTransportflags, PregetterUnknown, SetterUnknown und PostgetterUnknown inklusive erhaltenemexecutedtrue; Latch und Readerzugriff. Node strictSchemas/acknowledgements/actualReceiptnormalization; tatsächliche Stateful-/Stateless-SDKHTTPgegenDispatcherfixtures. Vollständiger1091/83-baselineBuildplusneuePrüfungen; alle149Vorgängerverträge erhalten, danach neuen151er-Kandidaten exklusiv einfrieren und unabhängig Quellen/Archive/Sdk/Documentsreadbackprüfen. Native151Abnahme erst später nach erneuter Autorisierung und Schutz offener Projekte.

## Verworfene Annahme dieser Priorisierung

Track.sourceSelector liefert SourceSelector mit vier öffentlichen booleanGetteraccessoren für ausgewählten Audio-/Noteinput; keine Routenliste oder Setter diesesInterfaces. Der gezielte javap-Versuch für com.bitwig.extension.controller.api.DestinationSelector meldete Klasse nicht gefunden. Daraus keine globaleRouting-API-Unmöglichkeit ableiten, aber keinen erfundenen Routing-Selector oder Ziel-ID-Setter bauen. Vorhandener bitwig_get_send_bank beschreibt dieseGrenze bereits. TrackmonitorMode ist zudem bereits in get/setTrackproperty abgedeckt und wird nicht als neues Richtungsalias gezählt.

## Schutz und Fortsetzung

Änderungen nur aktiverDEV, eingefrorene706bff/f265/93er-Archive bleiben erhalten. KeinSong/256Takte. Gesamtziel188 weiteroffen,39Tools fehlen; zwei geplanteTools sind noch nicht gezählt. AktuelleÜbergabe docs/API_INVENTORY_DETERMINISM_HANDOVER_20261012.md. Obsidianunsynchronisiert; keine neueVaultschreibprobe oder Umgehung der früheren automatischenAblehnung.
`;
await writeFile(join(root,'docs/MASTER_RECORDING_NEXT_IMPLEMENTATION_20261012.md'),plan);console.log(JSON.stringify({status:report.status,installedApiMembers:6,proposedToolNames:names,implemented:false,proposedToolsCounted:false}));
