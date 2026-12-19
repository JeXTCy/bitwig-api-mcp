import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),read=p=>readFile(join(root,p)),json=async p=>JSON.parse((await read(p)).toString().replace(/^\uFEFF/,'')),sha=b=>createHash('sha256').update(b).digest('hex');
const release=await json('docs/CURRENT_RELEASE.json'),start=await json('docs/CURRENT_RELEASE_HTTP_START.json'),native=await json('docs/SNAPSHOT_ALIAS_NATIVE_READBACK.json'),aliases=await json('docs/SNAPSHOT_ALIAS_NATIVE_EVIDENCE.json'),reads=await json('docs/SNAPSHOT_ALIAS_NATIVE_READ_RECEIPTS.json'),audit=await json('docs/SNAPSHOT_ALIAS_NATIVE_VALUE_REGISTRY_AUDIT.json'),saved=await json('docs/NEW1_PRESERVATION_REOBSERVED.json');
assert.equal(release.buildId,'222ff46bdabffa64456d55fde852bfad78f229037b7ba684b44c0d4b0660db89');assert.equal(native.nativeReadbackVerified,true);assert.equal(aliases.status,'NATIVE_SAME_OBJECT_ALIAS_ABSENCE_AND_OWN_SESSION_PASS');assert.equal(reads.ownSessionTerminated,true);assert.equal(reads.unresolvedRequests,0);assert.equal(audit.everyRegisteredPathReadTwice,true);
assert.equal(sha(await readFile(release.extensionDestination)),release.archiveSha256);assert.equal(sha(await readFile(saved.ObservedProjectFile.Backup)),saved.ObservedProjectFile.Sha256);
const stamp=new Date().toISOString(),history=join(root,'docs/current-status-document-history','snapshot-alias-installed-'+stamp.replace(/[:.]/g,'-'));await mkdir(history,{recursive:true});
const names=['HANDOVER.md','README.md','docs/CURRENT_STATUS.md','docs/FULL_GOAL_AUDIT.json','docs/FULL_GOAL_AUDIT.md'];const before=new Map();for(const name of names){const b=await read(name);before.set(name,b);await writeFile(join(history,name.split('/').at(-1)),b,{flag:'wx'});}
const note=`# Bitwig API MCP – Installierter Stand und native Alias-Abnahme

Datum ${stamp}. Gesamtauftrag 51 Abschnitte / 729 Anforderungen bleibt offen.

## Tatsächlicher aktueller Stand

Build ${release.buildId} ist installiert, aktiver HTTP-Build und in Bitwig6.1/API25 geladen. Quellen ${release.releaseDirectory}. Archiv ${release.archiveBytes} Byte, SHA256 ${release.archiveSha256}. Eigener HTTP-Server localhost:8875/mcp, PID${start.pid}, UTC-Erstellung ${start.processCreation}; vor Prozessverwaltung frisch exakt prüfen. Extension-Instanz ${native.extensionInstanceId}, New 1, Root ${native.projectRootId}. 72 Tools / zwei Resources. Kumulativ enthält dieser Stand Notenzellen87ca56d, Value-Read-Receipts b01611c und Snapshot-Aliasnachweise222ff46. Root src/extension bleiben historische Basis.

## Speicherdiagnose und Sicherung

UI zunächst New 1* ohne Dialog, Dateimenü und Sichern unter beobachtet. Save Project öffnete; danach verschwanden Bitwig-Prozesse. Kein Beenden-Befehl, kein Dateiname, kein Save-Knopf vom Agenten ausgeführt. Log meldet um19:38:14 Sichern, um19:38:23–24 Beenden/Controllerstop, danach Engine-Fehler0xC0000420/0xC0000005 und Exitcode-1073741819. Initiator des Beendens und Ursache unbekannt; kein Kausalbeweis für Save-As-Crash. Keine Treiber-/Audio-/Sicherheitsänderung.

Die tatsächlich neu geschriebene Datei ${saved.ObservedProjectFile.Path}, ${saved.ObservedProjectFile.Bytes} Byte, SHA256 ${saved.ObservedProjectFile.Sha256}, ist als ${saved.ObservedProjectFile.Backup} unabhängig gesichert. Eigene Save-As-Ziele fehlen weiter. Vollständigkeit aller zuvor ungespeicherten Inhalte unbekannt. Nach Öffnen genau dieser hashgeprüften Datei stimmen ursprüngliche Tracks/Master, Mixer/Arm und Auswahl mit Baseline überein. Transport in zwei unabhängigen Getterpässen gestoppt/getPosition=playPosition=playStartPosition=0. Root-ID blieb gleich; keine allgemeine ID-Stabilitätsbehauptung. Belege NEW1_PRESERVATION_REOBSERVED.json / SNAPSHOT_ALIAS_NATIVE_READBACK.json.

## Installation und Fehlversuche

Geschlossenes Bitwig, Quellen/Archiv/Dokumente, alter eigener PID57040 mit exakter UTC-Identität, Listener und Pending0 vorgeprüft. Direkte Copy-Item scheiterte mit AccessDenied, vor Serverstop/Manifestauswahl. Alte Extension/Manifeste/Startbelege hashgeprüft erhalten. Normaler autorisierter Explorertransfer: erster Copy/Paste nach Adresseingabe ohne Dateiübertragung; erneute Kopie und Verlaufnavigation ohne Texteingabe lieferte Ersatzdialog. Parent-Capture zeigte Dialog nicht zuverlässig, separates zurückgegebenes Dialogfenster ausgewählt; tatsächlicher Replace-Knopf per A11y ausgeführt. Neuer Zielhash unabhängig bestätigt. Keine Schutzregel geändert.

Finalize prüfte Closed-/eigene Prozess-/Offline-/Pending0-Grenzen erneut, beendete ausschließlich eigenePID57040, wählte neues Manifest und startete eigenenPID${start.pid}. Alter Stand in docs/snapshot-alias-transition/9e0ff7fd-cc09-4b74-9b3d-040f1177e940 gesichert; erfolgreicher Wechsel in docs/snapshot-alias-transition/e76cf403-c89c-4243-aa7f-a587094699d0/EXECUTION.json. Nicht erneut Promote gegen den alten Stand ausführen. SNAPSHOT_ALIAS_INSTALLATION.json und SNAPSHOT_ALIAS_HTTP_START.json bestätigen Dateien/Server. SDK-Offlinetest bei tatsächlich geschlossenem Bitwig:72 Tools/zwei Resources/Inventurhash, EXTENSION_NOT_CONNECTED mit executed=false und eigene Session beendet. Danach bestehendes Bitwig mit gesicherter Projektdatei gestartet; geladener Build unabhängig aus nativer Verbindung bestätigt.

## Native Ergebnisse

Jeder der26.162 registrierten Valuepfade zweimal über103 Seiten gelesen. Je6.241 beobachtet/verifiziert,19.849 beobachtet abwesend,72 unverifiziert. Nicht atomar und keine vollständige Projekt- oder API-Abdeckung. Alle58 früheren TARGET_NOT_FOUND-Fehlerpfade wurden in beiden aktuellen Durchgängen zu TARGET_NOT_PRESENT. Separate native Zweipassprüfung tracks.0.sendBank.1 zeigt zwei abwesende Werte mit tatsächlichem kanonischem existsPath tracks.0.sends.1.exists, echter Revision und Quelle observed_same_object_identity_exists_getter. Kein erfundener Parameterwert, keine neuen Handles, keine DAW-Mutation.

Der früher unklare fehlende tracks.0.sendBank.1.exists-Read meldet nun nativ executed=false. Zwei Durchgänge direkter Exists-/hasContent-Getter bestanden, eigene MCP-Sitzung regulär beendet/unresolved0. Vorige zwei ungeklärte reine Reads gehörten zum beendeten95354b-Prozess; kein erzwungenes Session-DELETE ausgeführt. Alle aktuellen eigenen Prüfsitzungen regulär beendet. Belege SNAPSHOT_ALIAS_NATIVE_VALUE_REGISTRY_AUDIT.json / SNAPSHOT_ALIAS_NATIVE_EVIDENCE.json / SNAPSHOT_ALIAS_NATIVE_READ_RECEIPTS.json.

72 verbleibende OBSERVATION_NOT_READY-Felder:6Groove,16Send-Aliase,50Clipfarben. Zusätzliche nun präsente Cursor-/Launcher-Bindungen erklären weitere Felder gegenüber der vorherigen58er-Beobachtungslücke. Fehlende Callback-Revision bleibt sichtbar; Getterbereitschaft nicht erfunden. Routingziel, Audioqualität und Performance bleiben unbewiesen.

## Getestet / nicht verifiziert

Lokaler Vollbuild418 Node-/31 geforderte Java-Testklassen,118 neue Alias-Checks,123 Syntaxmodule/130 Source+Lock bestanden. Archiv gegen b01611c:277 identische Einträge, vier erwartete Deltas; API-Inventur inhaltlich bis auf Timestamp/Reihenfolge unverändert. Native Alias-/Read-Receipt-Fixes und enger Baseline-Readback verifiziert. Neue get_notes.cells-Schreib-/Lesefolge, aktuelle volle EQ-/Compressor-/Clip-Abnahme, absolute Notenzeiten und vollständige öffentliche API-Abnahme weiterhin offen. Keine akustische Bewertung.

## Geänderte Dateien und Tools

Neue Rootskripte stage-snapshot-alias-release.mjs, promote-snapshot-alias-release.ps1, verify-snapshot-alias-installed-offline.mjs, audit-snapshot-alias-native-values.mjs, probe-snapshot-alias-native-read-receipts.mjs, verify-snapshot-alias-native-baseline.mjs, verify-snapshot-alias-native-evidence.mjs und document-snapshot-alias-installation.mjs. CURRENT_RELEASE/Installation/Start, neue JSON-Belege, Handover/Status/Originalaudit. Keine neuen Kandidatenquellen nach geprüftem Build verändert. PowerShell, Java/Node/MCP SDK, Computer-Use-Skill über @oai/sky; keine Codex-UI-Automation.

## Second Brain

Diese aktuelle Notiz liegt vor einer normalen Explorerübertragung nur im Projekt. Ziel: C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP - Installierter Stand 222ff46 2026-10-09.md. Vault-Schreibung erst nach unabhängigem Zieldateihash behaupten. Vorige URI-Zieldatei fehlt; alter bed8-Vaulttext unverändert erhalten. Kein Memory-Update.

## Nächster sinnvoller Schritt

Eigene stumme temporäre Kick/Bass-Tracks in freigegebenem New1 für tatsächliche get_notes.cells-Abnahme erstellen, IDs und Baseline vorher frisch erfassen, native NoteOn/NoteSustain/Empty/selected über zwei spätere Pässe prüfen, eigene Testobjekte entfernen und Baseline wiederherstellen. Danach die72 Beobachtungslücken anhand öffentlicher API untersuchen; absolute Notenzeiten und übrigen Gesamtauftrag weiterbearbeiten. Alte953/029-gepinnte Prüfer nicht unverändert ausführen. Projekt ist geöffnet; kein weiterer Shutdown aufgrund eines Save-Aufrufs nötig.
`;
await writeFile(join(root,'docs/SNAPSHOT_ALIAS_INSTALLATION_HANDOVER.md'),note,{flag:'wx'});
await writeFile(join(root,'docs/second-brain-export-note-cells/Bitwig API MCP - Installierter Stand 222ff46 2026-10-09.md'),note,{flag:'wx'});
const update=`\n## Installierter und nativ geprüfter Stand222ff46\n\n${stamp}: Build222ff46 jetzt installiert/HTTP/geladen, eigenerPID${start.pid}, Instanz ${native.extensionInstanceId}, New1. Alle58 früheren Send-Aliasfehler nativ als beobachtete Abwesenheit bestätigt. Neuer direkter Read-Fehler executed=false, eigene Sessions regulär beendet.26.162 Pfade zweimal:6.241 verifiziert/19.849 abwesend/72 Beobachtungslücken. Mixer/Arm/Auswahl und Transport0 entsprechen Baseline. Frische Projektdatei hashgeprüft gesichert; komplettes vorheriges Unsaved-Dokument unbewiesen. Save-As-Ziele fehlen; Beenden-Initiator unbekannt, Agent gab kein Quit aus. Details docs/SNAPSHOT_ALIAS_INSTALLATION_HANDOVER.md. Notenzellen-Mutation/full51/729-Abnahme bleibt offen.\n`;
for(const name of ['README.md','docs/CURRENT_STATUS.md'])await writeFile(join(root,name),before.get(name).toString()+update);
await writeFile(join(root,'HANDOVER.md'),'# Bitwig API MCP – aktueller Handover\n\n'+note.replace(/^# [^\n]+\n/,'')+'\nHistorische Übergabe vor Installation: '+history+'\n');
const original=JSON.parse(before.get('docs/FULL_GOAL_AUDIT.json')),scope=a=>({preamble:a.preamble,sections:a.sections.map(s=>({number:s.number,title:s.title,sourceLineStart:s.sourceLineStart,sourceLineEnd:s.sourceLineEnd,specification:s.specification,items:s.items.map(i=>({line:i.line,text:i.text}))}))}),preserved=structuredClone(scope(original));
const evidence=['docs/NEW1_PRESERVATION_REOBSERVED.json','docs/SNAPSHOT_ALIAS_STAGED_RELEASE.json','docs/SNAPSHOT_ALIAS_INSTALLATION.json','docs/SNAPSHOT_ALIAS_HTTP_START.json','docs/SNAPSHOT_ALIAS_INSTALLED_OFFLINE_VERIFICATION.json','docs/SNAPSHOT_ALIAS_NATIVE_READBACK.json','docs/SNAPSHOT_ALIAS_NATIVE_VALUE_REGISTRY_AUDIT.json','docs/SNAPSHOT_ALIAS_NATIVE_EVIDENCE.json','docs/SNAPSHOT_ALIAS_NATIVE_READ_RECEIPTS.json'];
for(const path of evidence)if(!original.currentEvidence.some(e=>e.path===path))original.currentEvidence.push({path,sha256:sha(await read(path)),filePresenceProvesCompletion:false});
for(const e of original.currentEvidence)e.sha256=sha(await read(e.path));for(const s of original.sections)for(const e of s.currentEvidence??[])e.sha256=sha(await read(e.path));
Object.assign(original,{timestamp:stamp,generator:'installed cumulative222ff46 actual native alias/read and scoped baseline refresh',activeSourceBuildId:release.buildId,httpBuildId:release.buildId,loadedBuildId:release.buildId,extensionInstanceId:native.extensionInstanceId,projectRootId:native.projectRootId,fullGoalComplete:false,knownCurrentFailure:'72 native Observer-Felder unverifiziert. Vollständige vorangegangene Unsaved-Sitzung nicht bewiesen; frische Diskdatei gesichert und enger Baseline-Readback bestanden. Save-As-Ziele fehlen; Quit-Initiator unbekannt. Notenzellen-/vollständige API-/Musik-Abnahme offen.'});
original.currentNativeAliasChecks={prior58AliasFailuresResolved:true,directMissingReadExecutedFalse:true,ownReadSessionTerminated:true,registryPaths:26162,passes:2,verifiedPerPass:6241,absentPerPass:19849,unverifiedPerPass:72,noteCellsNativeMutationVerified:false};
assert.deepEqual(scope(original),preserved);assert.equal(original.sections.length,51);assert.equal(original.sections.reduce((n,s)=>n+s.items.length,0),729);
await writeFile(join(root,'docs/FULL_GOAL_AUDIT.json'),JSON.stringify(original,null,2)+'\n');await writeFile(join(root,'docs/FULL_GOAL_AUDIT.md'),before.get('docs/FULL_GOAL_AUDIT.md').toString()+update+'\nAlle51 Originalabschnitte und729 Originalanforderungstexte unverändert.\n');
console.log(JSON.stringify({status:'INSTALLED_NATIVE_ALIAS_DOCUMENTATION_SCOPE_PRESERVED',buildId:release.buildId,sections:51,items:729,history,secondBrainWriteVerified:false}));
