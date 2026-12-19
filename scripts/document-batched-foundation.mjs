import {readFile,writeFile,copyFile,mkdir,access} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),read=p=>readFile(join(root,p),'utf8'),sha=x=>createHash('sha256').update(x).digest('hex');
const output='docs/BATCHED_FOUNDATION_DOCUMENTATION.json';
try{await access(join(root,output));throw Error('Preserve existing foundation report');}catch(e){if(e.code!=='ENOENT')throw e;}
const m=JSON.parse(await read('docs/DEVELOPMENT_REQUIREMENTS.json')),r=JSON.parse(await read('docs/DEVELOPMENT_RELEASE.json')),p=JSON.parse(await read('docs/BATCHED_FOUNDATION_ARCHIVE_VERIFICATION.json'));
assert.equal(m.reviewedItems,428);assert.equal(m.requirements.length,729);assert.equal(p.nodeTestsPassed,539);assert.equal(p.nativeVerified,false);
const stamp=new Date().toISOString(),identity=items=>JSON.stringify(items.map(({id,section,sectionTitle,sourceLine,originalText})=>({id,section,sectionTitle,sourceLine,originalText}))),original=identity(m.requirements),installed=sha(await read('docs/CURRENT_RELEASE.json')),audit=sha(await read('docs/FULL_GOAL_AUDIT.json'));
const work=m.developmentDirectory,{definitions}=await import(pathToFileURL(join(work,'src/server.mjs')).href),{parseNatural,normalize,validateDisplay}=await import(pathToFileURL(join(work,'src/core.mjs')).href);
const I='IMPLEMENTED_WITH_SCOPE_LIMITS_NATIVE_PENDING',P='PARTIAL_GENERIC_ACCESS_NATIVE_PENDING',U='PUBLIC_API_LIMITATION_IN_STATED_SCOPE',N='FINAL_INTEGRATION_PENDING';
const rows={};
function section(number,count,status,reasons){const items=m.requirements.filter(x=>x.section===number);assert.equal(items.length,count);assert.equal(reasons.length,count);items.forEach((item,index)=>{assert.equal(item.assessment,'REVIEW_REQUIRED');rows[item.id]={status,reason:reasons[index]};});}
section(1,8,I,[
 'Offizieller McpServer/StreamableHTTPServerTransport mit SDK-Initialisierung, stateful Sessions und getrennten stateless Testfixtures.',
 'Produktionsstart bindet ausdrücklich127.0.0.1:8875; lokale Bridge8876, keine öffentliche Bindung.',
 '8765 im Original ist ein Beispiel; tatsächlich dokumentierter Endpoint http://127.0.0.1:8875/mcp.',
 'HTTP- und native Netzwerkbindung ausschließlich127.0.0.1. Host-/Origin-Prüfung zusätzlich, kein Remote-Listener.',
 'JSON-Schemas/Zod und MCP structuredContent; unbekannt/executed/verified getrennt. Protokollfehler mit strukturierten Fehlerdaten.',
 '76 veröffentlichte Eingabeschemas durch SDK-/Schema-/HTTP-Tests geprüft; Schema-Gültigkeit beweist keine aktuelle DAW-Fähigkeit.',
 'Zwei Resources bitwig://status und bitwig://capabilities. Status ist empfangene Bridgebeobachtung, Inventur statisch dokumentierte API.',
 'Optionales Streaming über authentifizierten lokalen SSE-/semantic-events-Pfad; kein zusätzlicher WebSocket nötig. Gaps/Scopewechsel und begrenzte Replays explizit.'
]);
section(2,10,I,[
 'Installierte Bitwig6.1 bildet lokale Buildbasis; aktuelle Laufzeitversion nur aus verbundenem selbstberichteten State, offline unbekannt.',
 'Definition fordertAPI25; Build kompiliert Java21 gegen installierte öffentliche Bitwig-Schnittstellen. Kein Rückschluss aus SDK-Version auf Bitwig-API.',
 'Installierte offizielle Javadocs werden vom Inventurgenerator gelesen; Quellenpfad und reflektierte Signaturen bleiben nachvollziehbar.',
 'Offizielles bitwig/bitwig-extensions-Repository gelesen; README verweist auf Developer Resources der installierten Anwendung. Kein dort belegter api-25-Branch behauptet.',
 'Statisch dokumentierte Verfügbarkeit getrennt von Runtime-Bindung, aktuellem Target und Observerbereitschaft.',
 'RuntimeCapabilities.readable klassifiziert gebundene Value-Interfaces; tatsächliches Lesen verlangt Bereitschaft/Subscription/Scope oder strengen Zwei-Tick-Getterpfad.',
 'Settable-Interfaces und konkrete öffentliche Methoden getrennt von generischer Policy. Writes verlangen frisches Ziel/Vorwert/Revision und unabhängige spätere Prüfung.',
 'Observer-/markInterested-Bindungen während init; keine neu erfundene Observer-Revision für Getter-Readbacks.',
 'Fehlende Registrierung, nicht vorhandenes Target, nicht beobachteter Wert und fehlende öffentliche API werden als verschiedene Grenzen behandelt.',
 'API-limitiert nur im belegten konkreten Umfang; moderne Modulator-/Grid-/Routing-/Klangzustandsgrenzen separat, keine pauschale Voll-API-Behauptung.'
]);
section(3,7,I,[
 'resolveTarget verlangt eindeutige Kombination aus ID/Index/Name; Duplikate liefern Kandidaten statt erstem Treffer. Device-/Clip-IDs kontextgebunden.',
 'Schreibpfade lesen aktuellen Wert/Zielkontext; Scope-/Parent-/Bank-/Rootrevision unmittelbar vor Dispatch prüfen.',
 'Einmaliger öffentlicher API-Dispatch im Controllerthread; unbekannter Ausgang verhindert blindes Wiederholen.',
 'Pending-Verifikation läuft in späteren Controller-Ticks; keine blockierende Sleep-/HTTP-Arbeit im Controllerthread.',
 'Zentrale Native- und Spezialpfade lesen Istwerte erneut, typischerweise in zwei späteren Ticks; semantische Strukturpfade zusätzlich unabhängige Inventuren.',
 'Numerische Toleranz, Kontext, Revision und gegebenenfalls physikalischer Displaywert werden verglichen; Write-Rückkehr allein genügt nicht.',
 'verified=true nur im konkret belegten Readbackumfang. API-Aufrufe ohne beobachtbares Ergebnis melden VERIFICATION_UNAVAILABLE; keine Wirkungsbehauptung.'
]);
section(4,18,P,[
 'Graph.register markiert Value-Interfaces während init interested; späteres Runtime-read erzeugt keine neue Subscription.',
 'Value-Callbacks erhöhen echte beobachtete Revisionen, Graph.read verweigert unobservierte Defaults.',
 'Native Stateframes mit Instanz/Build/Projektbeobachtung; Node-Cache invalidiert bei Disconnect/Scopewechsel. Keine atomare Gesamtsession.',
 'NativeEvents bindet Device-/DirectParameter-/Selection-Observer an registrierte Fenster und konkrete Owner; keine globale vollständige Deviceinventur allein durch Events.',
 'Trackobserver an registrierten Fenster-Proxies; vollständige Trackdiffs erst nach zwei scopegleichen Inventuren.',
 'Direkte Parameter-IDs/Names/Displays/Values aus öffentlichen Observern; Rebind löscht nicht gültige IDs, kein universeller Hersteller-/Skalengetter.',
 'Eigener FOLLOW_SELECTION-Cursor für UI-Auswahl; interner Targetcursor nicht mit UI-Auswahl gleichsetzen. Pin/Owner/Revision separat.',
 'Popup-/Result-/Filterobserver an init-erstellten32/16er-Fenstern; kein vollständiger Katalog oder allgemeiner SearchText-Getter.',
 'Transport-Value-Observer und playPosition liefern beobachtete Werte; Events coalesced, keine samplegenaue Historie.',
 'Feed-Inventur nur mit bestätigten Root-/Name-Revisionen vor/nach zwei Tracklisten; unknown invalidiert Baseline und sperrt gleiche Instanz.',
 'Auswahl explizit über Selection-Fenster plus tatsächlichen UI-Cursor; gemischte/fehlende Belege bleiben unbestätigt.',
 'Deviceinventur/Tree liest konkrete Chain und Fenster; Cache ist kein vollständiger Hintergrundscan aller Devices.',
 'Bekannte Parameter nur aus aktuell gebundenem Device und beobachteten ID-Sets; früheres Device-Rebinding invalidiert Kontext.',
 'Cachewerte sind letzte Beobachtungen im angegebenen Scope, keine allgemeine Frischegarantie. Debug-Gaps/Unknown/Inventurfrische sichtbar.',
 'Launcher-Clips über konkrete Track/Scene-Fenster, Arranger nur öffentliche Cursor-/API-Sicht; keine freie globale Arranger-Clipinventur.',
 'Clipspielzustand über öffentliche Slot-/Scene-Flags und Events im gebundenen Fenster; kein garantiert vollständiger globaler Laufstatus.',
 'Playhead über Transport.playPosition und Readback; Positionspriming-Korrektur erhalten, aktuelle native gemeinsame Abnahme offen.',
 'Runtime-Capability-/Parameterinventur zeigt Bindung und Policy; Automationspunkte/Modulationsquellen sind nicht vollständig als globaler editierbarer Graph verfügbar.'
]);
section(5,8,P,[
 'Stabile Identität nur wenn öffentlich bereitgestellt: Channel.channelId; andere Ziele zusätzlich Kontext/Owner/Revision/Existenz.',
 'Track-ID basiert auf öffentlicher Channel-ID; Root-/Instanz-/Bankkontext schützt vor anderem Projekt und Rebinding.',
 'Device-ID/Route besteht aus Owner, Position und Kontext; keine öffentliche permanente Device-UUID behauptet.',
 'Clipziel über Track-ID/globalen Sceneindex/Content-/Cursorkontext; keine öffentliche permanente Clip-UUID behauptet.',
 'Globale Indizes und sichtbare Bankslots getrennt; Paging liest Bankposition und tatsächlichen globalen Index.',
 'Exakter Name ist Suchmerkmal; normalisierte optionale Suche erhält Ambiguitätsprüfung, Name allein kein Identitätsbeweis.',
 'Trackhierarchie und Devicecontainer über öffentliche Parent-/Channel-/Layer-/Pad-/Slot-Beziehungen; Grenzen des gebundenen Tiefen-/Fensterumfangs sichtbar.',
 'Handlepfade sind registrierte kontextabhängige API-Proxies; frische Context-/Root-/Ancestor-Prüfung vor Writes, keine dauerhafte UUID aus Pfad.'
]);
const toolItems=m.requirements.filter(x=>x.section===30),toolChecks=[];
for(const item of toolItems){const name=item.originalText.replaceAll('`','').trim(),d=definitions.find(x=>x.name===name);assert.ok(d,name);toolChecks.push({name,registered:true,descriptionPresent:d.description.length>20});}
section(30,19,I,toolChecks.map(x=>`${x.name} ist tatsächlich in definitions registriert und über offiziellen SDK-HTTP-Pfad schemageprüft. Semantischer Readback-/Zielumfang laut Toolbeschreibung; aktuelle native Gesamtprüfung separat offen.`));
const naturalChecks=[];for(const item of m.requirements.filter(x=>x.section===31).slice(0,10)){const value=item.originalText.replace(/^\- /,'').replaceAll('`',''),parsed=parseNatural(value);assert.ok(Number.isFinite(parsed.amount));assert.equal(validateDisplay(value,parsed),true);naturalChecks.push({value,parsed});}
section(31,14,P,[...naturalChecks.map(x=>`${x.value} wird tatsächlich als ${x.parsed.amount} ${x.parsed.unit} geparst und gegen Display verglichen. Setter benötigen belegte explizite Skala oder confirmierte Display-Inversion; keine universelle Plugin-Kurve.`),
 'raw kommt aus öffentlichem Getter; physikalischer Bereich/Einheit laut API allgemein undefiniert, nicht als Hertz/dB behaupten.',
 'Normalisierte Werte strikt0..1, endliche Zahlen und Toleranz; kein unbekanntes Natural-Mapping als Linearannahme.',
 'Display ist tatsächlicher öffentlicher String-/DirectParameter-Getter; natürliche Ziele werden zusätzlich gegen dessen Einheit und Wert geprüft.',
 'Unterstützte Eingabeeinheiten aus Parser; universelle native Parameterunit nicht verfügbar. Displayparse ist abgeleitete Einheit, nicht generell Pluginmetadatum.'
]);
const errorItems=m.requirements.filter(x=>x.section===32),errorSource=await readFile(join(work,'src/error-contract-errors.mjs'),'utf8');
section(32,22,I,errorItems.map((item,index)=>index<15?`${item.originalText}: im strukturierten Fehlervertrag mit sicherer Lösung geführt; mögliche Wrappercodes und executed/unknown werden erhalten, kein Retry aus Timeout ableiten.`:[
 'code als stabiler technischer Identifier; interne freie Exceptions werden nicht unverändert offengelegt.',
 'Deutsche konkrete Nachricht; Secrets-/Payloadfilter und sichere Meldung für uncodierte interne Fehler.',
 'requestedTarget extrahiert begrenzte zulässige Selektoren/Route; unknown/null und known-Flags statt erfundenem Ziel.',
 'Gefundene Kandidaten bei tatsächlicher Zielauflösung; bei unbekannter Kandidatenliste null, keine erfundenen Treffer.',
 'Fehlercodes haben konkrete solution; bei unklarer/ausgeführter Operation keine automatische Wiederholung.',
 'previous nur wenn tatsächlich vorhanden, known.previous separat; fehlender Vorwert bleibt unbekannt.',
 'actual nur bei realem Beleg, known.actual separat; Erfolg oder Setterargument wird nicht als Istwert ausgegeben.'
 ][index-15]));
for(const item of errorItems.slice(0,15))assert.ok(errorSource.includes(item.originalText.replace(/^\- /,'').replaceAll('`','')));
section(33,9,I,[
 'TransactionJournal.begin bindet beobachtete Root-ID/Revision, Name, konkrete Extensioninstanz und Build; begrenztes Prozessspeicherjournal.',
 'Mehrere set/setDirect/increment-Changes mit ursprünglichen Werten, Kontext und Belegen; keine atomare DAW-Transaktion.',
 'Commit liest finalen Wert je Ziel zweimal mit Scopeprüfung. Neu: erster unknown stoppt sämtliche Folgeabfragen und friert Journal für Rollback ein.',
 'COMMITTED nur bei unabhängigen finalen Wert-/Kontext-/Displaybelegen; Status bleibt eng auf aufgezeichnete gebundene Ziele beschränkt.',
 'Optionaler expliziter Rollback über gespeicherte Werte in umgekehrter letzter Schreibreihenfolge und Revision-CAS; kein globales Undo. Unknown stoppt Reads und Writes, bekannte Restore-Receipts bleiben erhalten.',
 'Low Cut30Hz als natürlicher Parameterwrite/Journal unterstützt bei konkreter belegter Parametermapping-/Displayidentität; aktuelle native EQ-Abnahme offen.',
 'Bell120Hz/-2dB sind getrennte eindeutige Parametertargets/Changes, keine aus Namen erfundene EQ-Bandzuordnung; native Geräteprüfung offen.',
 'High Shelf+1dB mit konkretem Parameter und physikalischer Skala/Displaybeleg; kein universelles EQ-Preset oder Bandtyp angenommen.',
 'Finale Commitprüfung aller letzten Zielwerte, Scope vor/zwischen/nach Reads. Gesamt-EQ-Transaktion im neuen Build nativ noch nicht abgenommen.'
]);
section(34,7,P,[
 'DryRun löst Track per ID/Index/Name eindeutig auf; manche semantische Lese-/Navigationsvorbereitung hat API-Nebenwirkungen und ist nicht als vollständig zustandsfrei garantiert.',
 'Device-/Routeauflösung mit frischem Owner-/Contextbeleg; vollständiger Klangzustand gehört nicht zur Vorschau.',
 'Konkrete Parameter-ID/Name und Ambiguität werden vor Setter geprüft; kein erster ähnlicher Treffer.',
 'Aktueller Vorwert aus tatsächlichem Read; unready/fehlende Werte führen nicht zu gefälschtem Preview.',
 'Normalisierter/natürlicher Sollwert nur bei validierter Skala; displaybasierte Suche verlangt explizites confirm und ist keine rein passive Vorschau.',
 'Destructive-/ReadOnly-Hints, confirm/allowAudition/allowUnverifiedDestination und konkrete Guards beschreiben Risiken. Keine einheitliche vollständige risk-Liste in jeder Vorschau implementiert.',
 'resolveTarget weist mehrere Kandidaten ab; DryRun beseitigt keine Ambiguität durch implizite Auswahl.'
]);
section(35,12,P,[
 'Auditwriter setzt tatsächlichen UTC-Timestamp je Eintrag; Rotation serialisiert und auf bekannte Dateinamen begrenzt.',
 'Serverseitige UUID requestId korreliert MCP-Antwort und Audit; keine Prompts/Headers/Session-Geheimnisse im Log.',
 'Tatsächlicher registrierter Toolname im Audit, unbekannte Protokollmethoden als sicherer mcp_protocol/unknown_tool-Identifier.',
 'Ziel nur als Hash begrenzter Selektoren; absichtlich keine freien Projekt-/Device-/Parameter-/Promptnamen im Audit.',
 'Vorwert bei tatsächlich bekanntem numerischem/booleschem Beleg; kein vollständiger privater Zustandssnapshot im Log.',
 'Tool/State/Executed geben Operation und Ausführungsbeleg wieder; keine vollständige Tracefolge aller internen nativen Aufrufe implementiert.',
 'apiCallHash nur wenn Ergebnis tatsächliches apiCall enthält; kein lückenloser nativer API-Call-Trace. Zusätzliche begrenzte Receiptdiagnose wäre Implementierungslücke, keine API-Grenze.',
 'Neuer Wert nur als bekanntes numeric/boolesches actual; freier Inhalt aus Schutzgründen ausgeschlossen.',
 'Verified und Actual spiegeln engen Resultbeleg; detaillierte Readbacks im Tool-/Transaktionsresultat, kein Vollzustand im Audit.',
 'State/Executed/Verified/Error strukturiert; AUDIT_WRITE_FAILED statt still behauptetem Dateierfolg.',
 'Tatsächliche Tooldauer in Millisekunden, keine pauschale Garantie für musikalische Latenz.',
 'Sicherer Fehlercode und keine freien Payloads/Stacks/Tokens; Loggerfehler löst weder Replay noch neue Interpretation des DAW-Befehls aus.'
]);
section(36,16,P,[
 'GET /health registriert, explizit connected/buildMatches/pending. HTTP200/ok allein bedeutet keine Bitwig-Verbindung.',
 'GET /version mit tatsächlichem Builddigest/-datum/SDK und beobachteten Bitwig-/API-Versionen; offline Werte null.',
 'GET /capabilities liefert dokumentierte Inventur; Runtime-Capabilities als separates MCP-Tool, nicht mit statischem Katalog verwechseln.',
 'GET /debug/state no-store; liest ausschließlich vorhandene Bridge-/Feed-/Cache-/Queue-Metadata und verursacht keine DAW-Abfrage.',
 'Bitwig connected verlangt Stateframefrische und lebenden Socket; kompatibler Build separat.',
 'Extensionversion0.1.0 aus Definition/Build, geladene Identität durch Build-/Instanzmetadaten. Keine unabhängig native Versionsbestätigung aus Offline-Config.',
 'Bitwigversion aus State, offline unbekannt; Buildbasis6.1 kein aktueller Runtimebeweis.',
 'RequiredAPI25 und beobachtete geladene apiVersion getrennt, offline null.',
 'SDK-Protokollversion und unterstützte Versionsliste; Session-negotiierte Version nicht mit global latest gleichsetzen.',
 'Tatsächlicher konfigurierte HTTP-Port/Endpoint, Produktion8875; isolierte Testserver port0.',
 'Trackzahl zeigt ALL_CHANNELS bankItemCount und vollständig bestätigte Inventur separat, nicht Master blind mitzählen.',
 'Ausgewählter Track nur soweit tatsächlicher UI-/Selectionbeleg vorhanden; Targetcursor nicht als UI-Auswahl ausgeben.',
 'SelectedDevice im debug ist weiterhin ausdrücklich unbekannt/null ohne native Stateframe-ID; separates beobachtetes UI-Auswahlereignis kein permanenter Device-UUID-Beweis.',
 'Cachebindung, Inventurversuch/-erfolg/Frische, Unknown-Sperre und Scopeverfügbarkeit tatsächlich ausgegeben.',
 'Letztes gültiges Ereignis nur Typ/Zeit und Scope; keine freien Fehler-/Payload-/Requestdaten.',
 'Node-SerialQueue, Bridge-Pending und native Pendingcounts getrennt; Listener oder leere Queue allein kein erledigter DAW-Befehl.'
]);
section(37,6,P,[
 'API25 aus Definition/Inventur/State, installierte Javadocs werden reflektiert; native geladene Version erst bei Verbindung.',
 '185 dokumentierte Typen/1583 Deklarationen statisch; Runtime-Registry prüft tatsächliche registrierte öffentliche Interfaces und Signaturen.',
 'Statische API-Inventur plus RuntimeCapabilities registry; Policy/Readiness/TargetExists/Deprecated separat.',
 'Generische Bindungen nur aus init und erlaubten öffentlichen Methoden; fehlende Boundhandles bleiben klar abgewiesen.',
 '76 Tools bleiben statisch registriert und reagieren abhängig von tatsächlicher Laufzeitfähigkeit; keine dynamische Toolentfernung bei Disconnect. Capabilityabhängige Abweisung implementiert.',
 'Generierte achtspaltige Capability-Matrix und JSONinventur, datierte Runtimebelege nicht als aktuelle Vollausführung behauptet.'
]);
const apiAreas={Application:'application',Project:'project',Transport:'transport',Arranger:'arranger',Track:'tracks / cursorTrack',CursorTrack:'cursorTrack',TrackBank:'tracks',MasterTrack:'master',SceneBank:'scenes',ClipLauncherSlotBank:'tracks.N.clipLauncherSlotBank',Clip:'clip / arrangerClip',NoteClip:'öffentliche CursorClip-/NoteStep-Bindungen (kein erfundenes NoteClip-Interface)',Device:'devices / deviceProbe',CursorDevice:'cursorDevice / eventDevice',DeviceBank:'devices',RemoteControls:'deviceRemote / cursorDevice.createCursorRemoteControlsPage',Parameter:'DirectParameter / UserControls / RemoteControls',SettableValue:'typisierte öffentliche Settable-Interfaces',Browser:'popupBrowser (kein allgemeines Browser-Objekt zwingend registriert)',PopupBrowser:'popupBrowser',Mixer:'mixer',Marker:'cueMarkers',Groove:'groove',HardwareSurface:'hardwareSurface',MIDI:'midiIn.0 / midiOut.0 / noteInput.0',Routing:'öffentliche SourceSelector-Flags / Sends / Struktur', 'Device Layers':'init-erzeugte Layer-/Containerprobe', 'Drum Pads':'init-erzeugte Pad-/Containerprobe', 'User Controls':'userControls.0..15',Actions:'application.getActions / konkrete Actionhandles'};
section(38,31,P,m.requirements.filter(x=>x.section===38).map(item=>{const name=item.originalText.replace(/^\- /,'').replaceAll('`','');return name==='docs/BITWIG_API_CAPABILITY_MATRIX.md'?'Verlangte achtspaltige Matrix wird tatsächlich generiert;1583 Deklarationen/185 Typen, statische Klassifikation getrennt von Runtime-/Musikwirkungsnachweis.':`${name}: ${apiAreas[name]??assert.fail('Unknown API area '+name)}. Registrierung/öffentlicher Methodenzugriff im gebundenen init-/Fenster-/Policyscope; keine Behauptung vollständiger moderner Objekt-, Factory-, Hardware- oder musikalischer Funktionsabdeckung. Konkrete Grenzen der Fachabschnitte bleiben maßgeblich.`;}));
section(40,19,N,m.requirements.filter(x=>x.section===40).map((item,index)=>`${item.originalText}: ${index<7?'Lokale Core-/Zielauflösungs-/Natural-/Fehler-/Schema-/Runtime-Capabilitytests vorhanden und im gemeinsamen Testlauf enthalten.':'Lokale Proxy-/HTTP-/Java-Regressionen und historische native Teilbelege vorhanden; aktuelle echte gemeinsame Bitwig-Abnahme dieses Musikfalls noch offen.'} Keine Fixture-Antwort als aktueller nativer Nachweis.`));
section(41,12,N,[
 'Root test-bitwig-mcp.ps1 delegiert an manifestgebundenen test-current-release.ps1; gemeinsamer Finalrelease noch nicht promoted.',
 'Smoke1 prüft tatsächlichen offiziellen SDK-Handshake und angebotene Tools, kein bloßer Porttest.',
 'Smoke2 verlangt connected/buildMatches/konkrete Extensioninstanz und leere Warteschlangen.',
 'Smoke3 Root-/Projektname-/Revision-Scope und echter Anwendungssnapshot.',
 'Smoke4 vollständige beobachtete Trackinventur und bankItemCount.',
 'Smoke5 tatsächliche Auswahl mit IDs innerhalb der aktuellen Trackinventur.',
 'Smoke6 Devicechain des konkreten geprüften Tracks.',
 'Smoke7 echte Parameterliste verlangt vorhandenes Device und mindestens einen beobachteten Parameter; leere Chain ist INCOMPLETE statt PASS.',
 'Smoke8 explizit freigegebenes Projekt, gestoppter Transport/Automation, guarded Metronomsetter; keine unerwartete musikalische Produktion.',
 'Smoke9 separater MCP-Readback nach Setter, Scope/Vorwert/Revision erhalten.',
 'Smoke10 nur bekannte eigene Änderung mit unveränderter Revision wiederherstellen; unklarer Setter wird nicht automatisch erneut gesendet.',
 'Smoke11 unabhängiger Restore-Readback und finaler Scope. Lokal getestete elf Stufen; neuer gemeinsamer nativer Abschluss noch offen.'
]);
const scripts=['build.ps1','install.ps1','start-test.ps1','test-bitwig-mcp.ps1'],scriptChecks=[];for(const file of scripts){const path=join(file==='build.ps1'?work:root,file),bytes=await readFile(path);assert.ok(bytes.length>0);scriptChecks.push({file,path,sha256:sha(bytes)});}
section(42,4,I,scriptChecks.map(x=>`${x.file} existiert und wurde gelesen/gehasht. Gemeinsamer Build lokal ausgeführt; Install/Start/Smoke erst mit manifestgebundenem sicheren finalen Release, tatsächlichen Prozess-/Port-/Projektvorbedingungen und Rückfallbackup. Existenz ist kein Installationsnachweis.`));
const docFiles=['README.md','docs/ARCHITECTURE.md','docs/MCP_TOOLS.md','docs/BITWIG_API_CAPABILITY_MATRIX.md','docs/INSTALL_WINDOWS.md','docs/TROUBLESHOOTING.md','docs/READBACK_VERIFICATION.md','docs/KNOWN_BITWIG_API_LIMITATIONS.md'],docChecks=[];for(const file of docFiles){const bytes=await readFile(join(work,file));assert.ok(bytes.length>0);docChecks.push({file,sha256:sha(bytes)});}
section(43,8,P,docChecks.map(x=>`${x.file} vorhanden und gehasht. Aktuelle root HANDOVER/DEVELOPMENT_RELEASE sind maßgeblich; Fachdateien enthalten datierte Vorgängerbelege und benötigen vor finaler Auslieferung redaktionelle Bereinigung. Generierte Tools/Capability-Matrix tragen aktuellen Buildscope. Dokumentexistenz beweist keine aktuelle native Abnahme.`));
section(44,7,P,[
 'Toolbeschreibungen erklären Zweck und Operationsumfang; einige generische Methoden brauchen zusätzlich inspect/API-Dokumentation.',
 'Schemas verlangen explizite IDs/Selektoren/Owner/Route/ParameterID/Sceneindex nach Tool; keine globale permanente Device-/Clip-ID versprechen.',
 'Normalisierte/Natural/Raw-Einheiten in Schema und Beschreibung; Raw undefiniert, Natural benötigt nachgewiesene Skala oder Displayinversion.',
 'Zodbereiche und konkrete native Preflights; keine generellen physikalischen Parameterbereiche ohne Gerätetypbeleg.',
 'MCP destructiveHint/readOnlyHint und confirm-/Vorwert-/Contextschutz; lesende Cursor-/Pageoperationen können sichtbare Navigationsnebenwirkungen besitzen.',
 'Beschreibungen nennen unabhängigen Readback oder VERIFICATION_UNAVAILABLE; generische invoke nicht pauschal verifiziert.',
 'structuredContent mit success/verified/executed/unknown und konkretem scope;100 schema-gültige Beispiele sind illustrativ, kein vollständiger Live-Nachweis.'
]);
section(45,9,I,[
 'Bitwig-API ausschließlich init/pump/pending-Check im Controllerthread, Netzwerkthread transportiert begrenzte JSONnachrichten.',
 'Bounded thread-safe ArrayBlockingQueues64/256 verbinden Netzwerk und Controller. Node SerialExecutor64 serialisiert semantische Workflows.',
 'Keine synchronen Netzwerkrequests aus Controller-pump; Ausgabe an separaten Writer. API-Getterlast großer Snapshots bleibt native Performanceabnahme offen.',
 'Node-/Bridge-/Native-Queues getrennt und begrenzt; Backpressure strukturiert, keine unbegrenzte Mutationqueue.',
 'Node Bridge12s, native Pendingdeadlines; Timeout bedeutet unknown, weder Wiederholung noch behauptete Abweisung.',
 'Native command/output und Node SerialQueue/Bridge Pending begrenzt. Volle Queue hat sicheren Fehler/Gapscope, kein angeblicher Erfolg.',
 'NativeEvents coalesced pro Target/Revision, begrenzte Recent/Pending-Maps; Event-Gaps sichtbar statt garantierter vollständiger Historie.',
 'Meterobserver speichern letzte Werte, semantischer SSE-Strom bounded/coalesced; keine Hardware- oder samplegenaue Latenzgarantie.',
 'Controllerpump scheduleTask50ms und Queuepoll, spätere Tickprüfungen. Blocking socket read nur Netzwerkthread; keine Controller-Busy-Waitschleife.'
]);
section(46,6,I,[
 'Native ServerSocket/Node HTTP/Bridgeclient binden bzw. verbinden ausschließlich127.0.0.1.',
 'Kein0.0.0.0-/öffentlicher Listener und kein Tunnel im Produktstart.',
 'Kein implementierter Remote-Schalter/Cloud-Fallback; lokale Konfiguration öffnet keine automatische Remote-Verbindung.',
 'Optional BITWIG_MCP_TOKEN am HTTP-Eingang, timingSafeEqual; keine Zugangsdaten im Audit/Debug oder Dokumenten.',
 'SDK-localhost-Hostvalidation und exakte lokale Origins; unerlaubte Origins vor Handler. Keine wildcard-CORS-Freigabe.',
 'HTTP-JSON1MiB, MCPresponse8MiB und begrenzte Bridge-/Native-Zeilen; strukturierte Ablehnung, unbekanntes Dispatchresultat wird nicht zum sicheren Vorabfehler umgedeutet.'
]);
section(47,6,I,[
 'Serverversion0.1.0 aus Build/SDK-Servermetadata, Source-/Lockdigest zusätzlich eindeutig.',
 'Bitwigversion aus tatsächlichem State oder null offline; installierte Buildbasis separat.',
 'RequiredAPI25 aus Definition/Build; aktuelle native APIversion nur aus Runtimebeobachtung.',
 'Offizielles SDK verhandelt MCPsessionversion; supported/latest im /version-Report, nicht als konkrete Sessionversion ausgeben.',
 'buildCommit tatsächlich git rev-parse HEAD oder null bei uncommitted/untracked Repo. Kein erfundener Commit, Sourcehash als belegte Identität.',
 'buildDate tatsächlicher UTC-Buildtimestamp; Archiv-/Quellhash unabhängig geprüft, Datum allein kein Identitätsbeweis.'
]);
section(48,4,N,[
 'EQ-Beispiel verlangt konkreten Zielparameter, frischen alten Wert und tatsächliches Display; kein universeller Frequencygetter aus Bandnamen.',
 '30Hz über belegte Skala oder confirmierte Displayinversion setzen; normalisierter0..1-Wert ist ohne Zuordnung kein30Hz-Beleg.',
 'Unabhängige spätere normalisierte und natürliche Displayreads am erhaltenen Kontext/Scope; generisches Setter-ACK genügt nicht.',
 'Bestätigung30Hz nur wenn tatsächliches Gerätedisplay übereinstimmt. Neue gemeinsame native EQ-Abnahme offen; keine globalen Gerätebehauptungen.'
]);
section(49,6,N,[
 'Korrektheit durch Preflight, eindeutige Zielauflösung, revisiongebundenen Readback und lokale Regressionen; noch offene Fachlücken nicht als fertig markieren.',
 'Unabhängige Readbacks und getrennte Implementiert/Getestet/Installiert/Nativverifiziert-Stände maßgeblich, native Finalabnahme offen.',
 '1583 öffentliche Deklarationen inventarisiert; vollständige Registrierung/Argumentunterstützung/semantische Wirkung nicht daraus ableiten. Partial-Backlog bleibt.',
 'Strukturierter deutscher Fehlervertrag und ausgeführt/unknown/noAutomaticRetry; unknown nie zu Erfolg oder sicherem Nichtausführen umdeuten.',
 'Init-Bindung, begrenzte Queues, Controllerthread, Scope-/Instanz-/Revision-Guards. Native Belastungs-/Persistenz-/Reconnectprüfung noch offen.',
 'Komfort nach belastbarer Funktion; keine zusätzlichen Muss-Anforderungen/Toolzählerei oder unnötige Featureinstallation.'
]);
section(50,19,N,m.requirements.filter(x=>x.section===50).map((item,index)=>`${item.originalText}: ${index===14?'Historischer installierter Rückfallstand1a4d4968 erhalten; der gemeinsame neue Build ist ausdrücklich NICHT installiert.':index===15||index===18?'Echte gemeinsame Integration bzw. Abschluss-Smoke noch nicht durchgeführt; historische Teilbelege bleiben buildgebunden.':index===5?'Eigenständiges vorhandenes Projektverzeichnis und ein gemeinsamer Entwicklungsstand werden weiterverwendet; kein unnötiges neues Projekt.':'Entsprechender vorhandener Implementierungs-/Build-/Dokumentationsschritt ist in Quellen und bisherigen Belegen nachvollziehbar; neu gefundene Lücken werden gezielt im gemeinsamen Verzeichnis korrigiert.'} Gesamtauftrag bleibt offen.`));
section(51,11,N,m.requirements.filter(x=>x.section===51).map(item=>`${item.originalText}: vorhandene öffentliche semantische/generische Steuerung und lokale Tests sind kein aktueller vollständiger Abnahmetest. Konkretes gesichertes Testprojekt, eindeutige Ziele, echte Writes/Readbacks/Restore und native Integration des gemeinsamen Builds noch erforderlich; bekannte Fach-/APIgrenzen offen ausweisen.`));
const groups={foundation:['src/server.mjs','src/core.mjs','src/natural.mjs','src/registered-state.mjs','src/transaction-journal.mjs','src/error-contract-adapter.mjs','src/error-contract-errors.mjs','src/error-contract-logger.mjs','src/error-contract-protocol.mjs','src/bridge.mjs','src/debug-state.mjs','src/semantic-events/feed.mjs','extension/src/main/java/de/jextcy/bitwigmcp/Graph.java','extension/src/main/java/de/jextcy/bitwigmcp/Extension.java','extension/src/main/java/de/jextcy/bitwigmcp/Definition.java','extension/src/main/java/de/jextcy/bitwigmcp/RuntimeCapabilities.java','extension/src/main/java/de/jextcy/bitwigmcp/Network.java','test/transaction-journal.test.mjs','test/transaction-http.test.mjs','test/error-contract-logger.test.mjs','scripts/build-info.mjs'],acceptance:['src/smoke.mjs','scripts/smoke.mjs','test/smoke-http.test.mjs','build.ps1']};
const evidence={};for(const [name,files] of Object.entries(groups))evidence[name]=await Promise.all(files.map(async file=>({file,sha256:sha(await readFile(join(work,file)))})));
let reviewed=0;for(const item of m.requirements){const row=rows[item.id];if(!row)continue;Object.assign(item,{assessment:row.status,assessmentReason:row.reason,assessmentAt:stamp,sourceEvidence:evidence[item.section>=40&&item.section!==45&&item.section!==46&&item.section!==47?'acceptance':'foundation'],sourceEvidenceIsRuntimeVerification:false,localCheckpoint:p.buildId,nativeVerification:'NOT_PROVEN_FOR_CURRENT_DEVELOPMENT_BUILD',closed:false});reviewed++;}
assert.equal(reviewed,298);assert.equal(identity(m.requirements),original);assert.equal(m.requirements.some(x=>x.closed),false);
m.timestamp=stamp;m.latestLocallyTestedBuild=p.buildId;m.reviewedItems=726;m.reviewedSections=[...new Set(m.requirements.filter(x=>x.assessment!=='REVIEW_REQUIRED').map(x=>x.section))].sort((a,b)=>a-b);
assert.equal(m.requirements.filter(x=>x.assessment==='REVIEW_REQUIRED').length,3);
const history=join(root,'docs/current-status-document-history/batched-foundation-'+randomUUID()),vault='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP - Gebuendelte Entwicklung 2026-10-10.md';await mkdir(history,{recursive:true});for(const file of ['HANDOVER.md','README.md','docs/CURRENT_STATUS.md','docs/BATCHED_DEVELOPMENT_HANDOVER.md','docs/DEVELOPMENT_REQUIREMENTS.json','docs/DEVELOPMENT_RELEASE.json'])await copyFile(join(root,file),join(history,file.replaceAll('/','_')));await copyFile(vault,join(history,'SECOND_BRAIN_HANDOVER.md'));
for(const group of m.groups)if(group.id==='foundation'){group.sources=evidence.foundation;group.next='298 Foundation-/Abnahmepunkte bewertet,3 Recherchepunkte39 weiter ungeprüft. Partial-Implementierungslücken vor Finalrelease bearbeiten: Audit-Calltrace, vollständige DryRun-Risikoausgabe, Diagnosescope und Dokumentbereinigung; danach breite native Abnahme.';}
const previous=r.latestLocallyTestedBuild;r.previousCheckpoint={buildId:previous,archive:r.checkpointArchive,sha256:r.checkpointArchiveSha256};Object.assign(r,{timestamp:stamp,latestLocallyTestedBuild:p.buildId,checkpointArchive:p.immutableCheckpoint,checkpointArchiveSha256:p.archiveSha256,immutableCheckpoint:p.immutableCheckpoint,archiveSha256:p.archiveSha256,verification:'docs/BATCHED_FOUNDATION_ARCHIVE_VERIFICATION.json',workingTreeAheadOfCheckpoint:false,candidateInstalled:false,nativeVerified:false,fullGoalComplete:false});delete r.workingTreeChanges;
let h=await read('HANDOVER.md');h=h.replace(/^Stand: \S+\. /m,'Stand: '+stamp+'. ').replace(/Gemeinsamer lokaler Checkpoint \*\*[^*]+\*\*, SHA256 [0-9a-f]+, \d+Byte\./,`Gemeinsamer lokaler Checkpoint **${p.buildId}**, SHA256 ${p.archiveSha256}, ${p.archiveBytes}Byte.`).replace(/Unveränderliches Archiv: [^\n]+?\. Nicht installiert/,`Unveränderliches Archiv: ${p.immutableCheckpoint}. Nicht installiert`).replace(/Kumulativer Vollbuild: \d+ Node-Tests/,`Kumulativer Vollbuild: ${p.nodeTestsPassed} Node-Tests`).replace(/\d+ Archivklassen und4 Ressourcen bytegenau geprüft/,`${p.compiledClassesCompared} Archivklassen und4 Ressourcen bytegenau geprüft`).replaceAll('BATCHED_BROWSER_EVENTS_ARCHIVE_VERIFICATION.json','BATCHED_FOUNDATION_ARCHIVE_VERIFICATION.json').replaceAll('batched-browser-events-build-regression-final.log','batched-foundation-build.log').replace('428/729 einzeln bewertet;301 weiter REVIEW_REQUIRED.','726/729 einzeln bewertet;3 Recherchepunkte39 weiter REVIEW_REQUIRED.');
h+='\n## Aktueller Foundation-Checkpoint\n\n'+stamp+`: Transaktionscommit/-rollback stoppen nach erstem unbekannten Scope-/Target-/Restoreergebnis sämtliche weiteren Reads/Writes. Journal bleibt executionUnknown/noAutomaticRetry, Commit-Unknown blockiert nachfolgenden Rollback; bekannte Restore-Receipts bleiben erhalten.46 gezielte Journal-/SDK-HTTP-/Commitprüfungen bestanden. Gemeinsamer Vollbuild${p.nodeTestsPassed} Node/39 geforderte Java plus${p.additionalIntegrationJavaClasses} Integrationsklassen; Archiv${p.compiledClassesCompared} Klassen/4Ressourcen bytegeprüft und unveränderlich gesichert. Keine Installation/DAWmutation.\n\n298 weitere Originalpunkte1..5/30..38/40..51 einzeln bewertet;726/729 bewertet,3 Recherchepunkte39 weiter REVIEW_REQUIRED. Alle729 Originaltexte/IDs/Zeilen/51 Abschnitte erhalten, alle closed=false; Bewertung ist KEIN Erledigungsnachweis.19 verlangte Tools tatsächlich registriert,10 natürliche Beispielwerte tatsächlich geparst/displayverglichen,4 Scripts/8 geforderte Dokumente vorhanden und gehasht. Aktuelle Laufzeit readonly docs/BATCHED_FOUNDATION_RUNTIME_READBACK.json:0 Listener8875/8876,0 Bitwigprozesse, installierte SHA und CURRENT_RELEASE unverändert.\n\nNoch realistische Implementierungs-/Dokumentlücken vor Finalrelease: begrenzter durchgehender API-Call-/Receiptdiagnoseumfang im Audit (aktuell nur optionaler apiCallHash), konsistente DryRun-Risiko-/Navigationseffektangaben, genaue native SelectedDevice-/Versiondiagnose soweit öffentlich belegbar, historische Fachdocs bereinigen. Static tools bleiben registriert und weisen unsupported zur Laufzeit ab; keine dynamische Toolentfernung behaupten. Alle Partial-Fachbewertungen in DEVELOPMENT_REQUIREMENTS bleiben maßgeblich und müssen nach technischer Machbarkeit umgesetzt oder mit genauer Grenze bewertet werden. Referenzen39 noch unvollständig: offizielle Bitwig-/DrivenByMoss-Repositoryseiten gelesen, Rohdateien/API25-Branch nicht abrufbar; TinyFish CLI nicht gefunden, nach entdeckter Nutzerregel keine weitere native Fetch-Ausweichrecherche. Kein behaupteter vollständiger HTTP-/RPC-Referenzvergleich.\n\nNächster konkreter Schritt: diese verbleibenden implementierbaren Partial-Lücken gezielt im selben Entwicklungsverzeichnis beheben, Referenzprüfung39 mit verfügbarer autorisierter Recherche fortsetzen. Erst danach gemeinsamer finaler Release, sichere Installation und breite echte Abnahme inklusive EQ/Compressor/Expressions/Gain/Launcher/Persistenz/Reconnect/Smoke. Offline-Bitwig blockiert unabhängige Entwicklung nicht. Pressure-Unknown-Originalsession und unbekannter New1*-Tab bleiben unberührt.\n`;
for(const file of [join(root,'HANDOVER.md'),join(root,'docs/BATCHED_DEVELOPMENT_HANDOVER.md'),vault])await writeFile(file,h);
await writeFile(join(root,'docs/DEVELOPMENT_REQUIREMENTS.json'),JSON.stringify(m,null,2)+'\n');await writeFile(join(root,'docs/DEVELOPMENT_RELEASE.json'),JSON.stringify(r,null,2)+'\n');
await writeFile(join(root,'docs/CURRENT_STATUS.md'),`# Aktueller Entwicklungsstand\n\n${stamp}: Gemeinsamer Checkpoint${p.buildId},${p.nodeTestsPassed} Node/39+8 Java;76Tools/2Resources/100Beispiele. Native Scope-Revisionen, Browser-/Event-Unknown und Transaktionsstop lokal geprüft. Nicht installiert/nativ verifiziert.726/729 bewertet,3 Recherchepunkte39 ungeprüft; alle closed=false, zahlreiche Partial-Implementierungs-/Abnahmegrenzen weiterhin offen. Rückfallstand unverändert. Maßgeblich ../HANDOVER.md.\n`);
let readme=await read('README.md');readme=readme.replace(previous.slice(0,8),p.buildId.slice(0,8)).replace('534 Node-Tests','539 Node-Tests').replace('428 Anforderungen bewertet,301 weiter offen.','726 Anforderungen bewertet,3 Recherchepunkte ungeprüft. Implementierungslücken und native Gesamtabnahme weiterhin offen.');await writeFile(join(root,'README.md'),readme);
assert.equal(installed,sha(await read('docs/CURRENT_RELEASE.json')));assert.equal(audit,sha(await read('docs/FULL_GOAL_AUDIT.json')));
const report={timestamp:stamp,status:'BATCHED_FOUNDATION_DOCUMENTED',buildId:p.buildId,history,original729Preserved:true,newlyReviewed:reviewed,reviewedItems:726,remainingReviews:3,allClosedFalse:true,sourceEvidence:evidence,requiredToolChecks:toolChecks,naturalExampleChecks:naturalChecks,scriptChecks,documentChecks:docChecks,handoverSha256:sha(h),nativeVerified:false,fullGoalComplete:false};
await writeFile(join(root,output),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({documented:true,build:p.buildId,reviewed:726,remainingReviews:3,fullGoalComplete:false,handoverSha256:sha(h)}));
