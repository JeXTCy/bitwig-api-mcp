import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
const root=resolve(import.meta.dirname,'..'),common=join(root,'release-candidates/note-preflight-evidence-20261010'),vault='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP - Produktionsentwicklung 2026-10-11.md';
const sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,'')),timestamp=new Date().toISOString();
const backup=join(root,'logs/clip-play-range-docs-before-20261011');await mkdir(backup,{recursive:true});
for(const p of ['README.md','HANDOVER.md','PROGRESS.md','docs/DEVELOPMENT_RELEASE.json','docs/DEVELOPMENT_REQUIREMENTS.json'])await writeFile(join(backup,p.replaceAll('/','__')),await readFile(join(root,p)),{flag:'wx'});
await writeFile(join(backup,'SECOND_BRAIN.md'),await readFile(vault),{flag:'wx'});
const workflow=join(common,'docs/PRODUCTION_WORKFLOWS.md');await writeFile(join(backup,'PRODUCTION_WORKFLOWS.md'),await readFile(workflow),{flag:'wx'});
let work=await readFile(workflow,'utf8');work=work.replace('enthält81Tools/109Beispiele','enthält82Tools/112Beispiele');
work+=`
## Clip-Wiedergabe-/Loop-Werte (Entwicklungsquelle, noch nicht installiert)

\`bitwig_clip_play_range\` bündelt Lesen und Ändern der öffentlichen \`Clip.getPlayStart/getPlayStop/getLoopStart/getLoopLength/isLoopEnabled\`-Values. Zuerst mit \`bitwig_bind_note_clip\` einen Launcher-Clip binden; dessen frischen Kontext und den erwarteten Projekt-/Root-/Build-/Instanz-Scope übergeben. \`request.action=read\` liefert fünf Werte, Identität und Revisionen aus zwei vollständigen gleichen Samples. \`update\` verlangt alle fünf \`expectedCurrent\`-Werte, mindestens ein \`changes\`-Feld und \`confirm:true\`; Start-/Stop-/Loopstart-Anforderungen sind ab0Beats, Loop-Länge größer0. Werte dürfen voneinander abweichen; getPlayStop wird wegen der öffentlichen API-Benennung/Dokumentation nicht als absolute Timeline-Endposition interpretiert.

Das Werkzeug blättert oder bindet keinen Cursor. Track-Cursor muss gepinnt sein, selection bleibt ungepinnt; ein Arranger-Cursor wird hier nicht als veränderbares Ziel angenommen. Native Unterstützung verlangt \`state.clipPlaybackGuardVersion=1\`; ältere Extension wird vor jedem DAW-Aufruf abgewiesen. Die vorhandenen nativen Setter erhalten Instanzguard, vollständige Identitäts-/Vorwert-/Transport-Vorbedingungen und einen gezielten \`NoteCursorScope\`-Schutz. Invalidierte Track-Clip-Bindung, Entpinnen und Pin-Observer-ABA werden vor Eintritt beziehungsweise in den späteren Getterpässen erkannt. Selection-Values werden ausschließlich während init registriert.

Änderungen erfolgen in expliziter Reihenfolge playStart→playStop→loopStart→loopLength→loopEnabled, nur bei gestopptem Transport ohne Aufnahme oder beide Automationsschreibfreigaben. Vor jedem Setter stimmen aktuelle Werte und Revisionen mit dem vorherigen bestätigten Stand überein. Nach jedem Setter müssen zwei spätere native Getterpässe samt Clip-Schutz, zwei neue vollständige Samples, Identität und unveränderte übrige Values bestätigen. Bei API-seitig gekoppelten Änderungen wird deshalb angehalten; kein automatisches Nachsetzen. Es gibt keine Atomizität oder Rückstellung.

\`receipts\` bewahrt jeden ausgeführten Feldschritt. Eine spätere Unknown-Quittung löscht bereits bekannte Setter nicht; danach keine Getter, Setter oder automatische Rückstellung. DryRun liest Scope/Vorwerte und erzeugt einen Plan ohne Navigation oder Setter. Das Werkzeug ist auch im bestehenden Batch erlaubt. Loop-Kürzen löscht keine Noten und bestätigt keine vollständige Clip-/Audio-/Arrangerregion, unveränderten Clip-Inhalt oder Dateipersistenz. Ein numerischer Zielwertvergleich verwendet1e-6Toleranz.

Prüfung:665Node-Tests bestanden;102Java-Quellen einschließlich Tests mit API25 kompiliert. Drei gezielte Java-Prüfklassen bestanden: ClipPlayRangeBindings62, LaterReadback34, SetValuePreflight93Checks. Tatsächliche Java-Setter-/Unknown-Quittungen durch vorhandenen Service, neuen Workflow und echten MCP-HTTP-Adapter geführt. Vier abschließende HTTP-Tests bestätigen außerdem: bestätigte eigene Sessions werden beendet; Unknown-Sitzung wird nicht automatisch per DELETE gelöscht. Kein live Bitwig in diesen Prüfungen. Bericht: Root docs/CLIP_PLAY_RANGE_REPORT_20261011.json.
`;
await writeFile(workflow,work);
const manifest=await json(join(root,'docs/CURRENT_RELEASE.json'));assert.equal(manifest.buildId,'b3a4b2c8be7bff44a51174ee72a9cf170c4629f6a419d3c5ab381c26605cfa9d');assert.notEqual(resolve(manifest.releaseDirectory),common);
const installedHash=sha(await readFile('C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension'));assert.equal(installedHash,manifest.archiveSha256);
const health=await fetch('http://127.0.0.1:8875/health',{signal:AbortSignal.timeout(5000)}).then(r=>r.json());
const changed=['src/clip-play-range.mjs','src/server.mjs','src/batch.mjs','src/dry-run-preview.mjs','src/production.mjs','extension/src/main/java/de/jextcy/bitwigmcp/ClipPlayRangeBindings.java','extension/src/main/java/de/jextcy/bitwigmcp/Extension.java','extension/src/test/java/de/jextcy/bitwigmcp/ClipPlayRangeBindingsTest.java','test/clip-play-range.test.mjs','test/clip-play-range-http.test.mjs','test/fixtures/clip-play-range.mjs','test/debug-state-http.test.mjs','test/error-contract-http.test.mjs','build.ps1','docs/clip-play-range-java-fixtures.json','docs/PRODUCTION_WORKFLOWS.md','docs/MCP_TOOLS.md','docs/EXAMPLES.md'];
const changedFiles=[];for(const path of changed)changedFiles.push({path,sha256:sha(await readFile(join(common,path)))});
const source=createHash('sha256');let sourceFiles=0;
async function walk(dir){for(const e of(await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const p=join(dir,e.name);if(e.isDirectory())await walk(p);else if(/\.(java|mjs|json)$/.test(e.name)){source.update(p.slice(common.length));source.update(await readFile(p));sourceFiles++;}}}
await walk(join(common,'src'));await walk(join(common,'extension'));source.update(await readFile(join(common,'package-lock.json')));const workingSourceHash=source.digest('hex');assert.notEqual(workingSourceHash,manifest.buildId);
const logPaths=['logs/clip-play-range-java-20261011.log','logs/clip-play-range-targeted-20261011.log','logs/clip-play-range-http-tests-20261011.log','logs/clip-play-range-http-final-20261011.log','logs/clip-play-range-full-node-20261011.log','logs/clip-play-range-syntax-20261011.log'];
const logEvidence=[];for(const path of logPaths)logEvidence.push({path,sha256:sha(await readFile(join(root,path)))});
const fullLog=await readFile(join(root,logPaths[4]),'utf8');assert.match(fullLog,/tests 665[\s\S]*pass 665[\s\S]*fail 0/);
const java=await readFile(join(root,logPaths[0]),'utf8');for(const [name,n]of [['ClipPlayRangeBindingsTest',62],['LaterReadbackTest',34],['SetValuePreflightTest',93]])assert.ok(java.includes(name+' PASS checks='+n));
const syntax=JSON.parse((await readFile(join(root,logPaths[5]),'utf8')).split(/\r?\n/).find(s=>s.startsWith('{')));assert.equal(syntax.status,'CANDIDATE_SYNTAX_PASS');
const report={schemaVersion:1,timestamp,status:'CLIP_PLAY_RANGE_IMPLEMENTED_JAVA_AND_MCP_HTTP_VERIFIED_NATIVE_PENDING',developmentDirectory:common,workingSourceHash,workingSourceFilesPlusLock:sourceFiles+1,sourceTools:82,sourceExamples:112,nodeTests:665,finalAdditionalHttpTests:4,syntaxModules:syntax.modules,javaSourceFilesCompiled:102,javaTestClassesRun:3,javaChecks:{ClipPlayRangeBindingsTest:62,LaterReadbackTest:34,SetValuePreflightTest:93},javaPublicApiMocksOnly:true,nativeBitwigUsed:false,fullJavaRegressionRun:false,newArchiveBuilt:false,newFunctionsInstalled:false,installedBuild:manifest.buildId,installedArchiveSha256:installedHash,selectedRuntimeDirectory:manifest.releaseDirectory,installedNativeObservation:{connected:health.bitwigConnected,buildMatches:health.buildMatches,pendingCommands:health.pendingCommands,buildId:health.state?.buildId??null},knownWritesPreservedAfterUnknown:true,noLaterCallsAfterUnknown:true,unknownOwnSessionAutomaticallyDeleted:false,arrangerTimelineVerified:false,clipContentVerifiedUnchanged:false,persistenceVerified:false,fullGoalComplete:false,changedFiles,logEvidence,predecessorDevelopmentReport:'docs/DISCOVERY_PATTERNS_REPORT_20261011.json',remainingNativeBundle:'scripts/native-playback-bundled-acceptance-20261011.mjs'};
await writeFile(join(root,'docs/CLIP_PLAY_RANGE_REPORT_20261011.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
const handover=`# Project

Bitwig API MCP; gemeinsame Entwicklungsquelle ${common}. Vorherige Übergaben: docs/DISCOVERY_PATTERNS_HANDOVER_20261011.md und docs/PLAYBACK_READBACK_HANDOVER_20261011.md.

# Date

${timestamp}, Europe/Berlin.

# Goal

Fehlende Track-/Clip-/MIDI-/Arrangementfunktionen im vorhandenen Server vervollständigen. Dieses Paket ergänzt zusammenhängende Clip-Wiedergabe-/Loop-Werte; Gesamtauftrag51/729 bleibt offen.

# Starting State

Installiert b3a4, auf tatsächlichen Offline-Snapshot gepinnt; neue lokale Gerätesuche und repeat/rhythm/chords bereits in der gemeinsamen Quelle,649Node. Bitwig derzeit verbunden=${health.bitwigConnected}; zuvor angefragte manuelle Wiederöffnung weiter ausstehend. Kein erneuter programmatischer Start nach vorherigem blocked by policy.

# Work Performed

Neues bitwig_clip_play_range für zuvor gebundene Launcher-Cursor track/selection: zwei vollständige gleiche Lesesamples oder bewachte sequenzielle Änderungen der fünf öffentlichen Playback-/Loop-Values. Alte Native-Extension ohne clipPlaybackGuardVersion1 vor DAW-Zugriff abweisen. NoteCursorScope wiederverwendet, ungültige Bindung/Pin/Pin-Revision/ABA im bestehenden nativen Setter bis zu dessen zwei späteren Getterpässen geprüft. Selection-Getter ausschließlich in init registriert. Vollständige Vorwerte/Revisionen/Owner/Projekt/Instanz/gestoppte RecordWriteOff-Vorbedingungen. Keine Navigation, Retry oder Rückstellung. Einzelreceipts und bekannte frühere Writes bei späterem Unknown erhalten; danach keine weiteren Zugriffe. Batch-Unterstützung und bestehende MCP-Architektur integriert.

Vorheriger Block bleibt erhalten: lokale Factory-Dateisuche mit152unabhängig gehashten Dateien und begrenzte repeat/rhythm/chords-Expansion im vorhandenen Notenbatch. Details und Grenzen in PRODUCTION_WORKFLOWS sowie vorheriger Übergabe.

# Changed Files

src/clip-play-range.mjs, server.mjs, batch.mjs, dry-run-preview.mjs, production.mjs; Extension.java und ClipPlayRangeBindings.java; zugehörige Java-/Node-/HTTP-Tests, gemeinsam genutzte Testfixture, build.ps1 samt neuem Java-Test. Native Mockquittungen, generierte MCP_TOOLS/EXAMPLES und PRODUCTION_WORKFLOWS aktualisiert. Root aktueller Bericht/Übergabe, Entwicklungsmanifest, nur betroffene Matrixpunkte und Statusbanner. Alle18Quell-/Test-/Dokumentdateien mitSHA im Bericht.

# Tools Used

PowerShell, JDK21, installierte öffentliche BitwigAPI25-Javadocs und Klassen, Node/Zod/MCP SDK StreamableHTTP. Keine Dependencies/Installation/Sicherheitsänderungen. TinyFish weiterhin nicht verfügbar; keine neue Webrecherche.

# Commands

Gemeinsame Quelle: npm test; npm run check; node scripts/docs.mjs. Root scripts/test-clip-play-range-java-20261011.ps1 kompiliert alle102Java-Dateien in ein neues eigenes Klassenverzeichnis und führt drei relevante Klassen aus. Vollständiger Release-build.ps1 enthält den neuen Test für spätere Gesamtabnahme. Dokumentationsskript document-clip-play-range-20261011.mjs ist durch wx-Backups/Journale verbraucht, nicht erneut ausführen.

# Tests Performed

665/665Node. Vier zusätzliche abschließende echte HTTP-Prüfungen für Session-Ende und Unknown-Nichtlöschung. Syntax${syntax.modules}Module.102Java-Dateien gegen installierte API25 kompiliert; drei Klassen bestanden:62neueClipPlayRangeChecks,34LaterReadback,93SetValuePreflight. Echte Extension.execute/set/pending-Quittungen durch Workflow und realen MCP-HTTP-Adapter geleitet. Pin-ABA, Move-Invalidation, Instanzwechsel, Getterticks, No-op, ThrowAfterSetter, Vorwert-/Sibling-/Scopeänderung, fehlender Schutz/Getterbeleg, Cancel und Record/Write/Play-Flags geprüft. Keine liveDAW.

# Verified Working

Gemeinsame Entwicklung82Tools/112Beispiele. Arbeitsquellhash ${workingSourceHash},${sourceFiles+1}Quell-/Lockdateien. Neuer Node-Workflow, native Schutzlogik und HTTP-Komposition automatisiert bestätigt. Installiertes Archiv weiterhin b3a4 SHA${installedHash}; kein Austausch oder Neustart. Ausgewählte Runtime bleibt ${manifest.releaseDirectory} mit80Tools/105Beispielen.

# Not Verified

Neue Quelle noch nicht als vollständiger Release gebaut/installiert/nativ geladen; vollständige48Java-Prüfklassen jetzt nicht erneut ausgeführt, nur alle kompiliert und drei gezielte ausgeführt. b3a4-Playback-/Stop-/Arm-/Ereignis-Bundle weiterhin unbenutzt. Neue Clipregion-Funktion nativ nicht ausgeführt. Kein absoluter MIDI-/Arrangerregion-Nachweis, unveränderter Clipinhalt, Dateipersistenz oder akustischer Erfolg aus diesen Tests.

# Problems

Bitwig-Verbindung fehlt. Frühere manuelle Startfrage bleibt bereits gestellt; keine erneute Frage oder umverpackter Start. S39dreiTinyFish-Referenzpunkte und alte Unknown-Journale/Paging-Ursache bleiben offen.

# Failed Attempts

Keine fehlgeschlagenen relevanten Prüfungen in diesem Paket. Native API-Fähigkeiten anhand der installierten Javadocs und tatsächlichen Java-Interfaces geprüft.

# Technical Discoveries

SettableBeatTimeValue erweitert SettableDoubleValue; vorhandener generischer Setter nutzt echte Beat-Werte. getPlayStop-Dokumentation benennt eine Länge, der Methodenname einen Stop: Rohwert deshalb transparent als öffentlicher Getterwert ohne absolute Timeline-Interpretation behandeln. Loop-Kürzen ist keine Notenlöschung. Native Cursor-Invalidation und Pin-Observer-ABA müssen bei generischem Region-Setter erhalten bleiben; allein gleicher Track/Scene/Name genügt nicht. Ältere Native-Version vor Dispatch sperren, wenn sie neue Guard-Felder ignorieren würde.

# Limitations

Nur zuvor gebundener Launcher-Cursor, keine freie Timeline-Adressierung. Fünf Werte, sequenziell/nicht atomar; API-gekoppelte zusätzliche Änderungen stoppen den Auftrag. Sollvergleich1e-6, neue Start/Stop/Loopstart-Werte ab0; kein negativer Pre-roll. Native Erfolg bleibt an tatsächliche spätere Abnahme gebunden.

# TODO

1. Bei tatsächlich neuer b3a4-Verbindung noch unbenutztes natives Bundle gemäß vorheriger Übergabe einmal ausführen; Unknown nie wiederholen.
2. Ohne Verbindung weitere real implementierbare Matrixlücken bearbeiten; keine Tests/Installationen ohne neue Fragestellung wiederholen.
3. Entwicklungspakete gebündelt vollständig bauen, prüfen und als neuen Release abnehmen; b3a4Marker fehlt absichtlich, neue Clipregion-Tools müssen ihn ablehnen.

# Recommended Next Steps

Native Health bei tatsächlich manueller Wiederöffnung prüfen; sonst nächste fehlende Kern-/Produktionsfunktion implementieren. Nach zusammenhängender Entwicklung ein gemeinsamer Release mit48Java-Klassen und vollständiger nativer musikalischer Abnahme.
`;
await writeFile(join(root,'docs/CLIP_PLAY_RANGE_HANDOVER_20261011.md'),handover,{flag:'wx'});
const dev=await json(join(root,'docs/DEVELOPMENT_RELEASE.json'));Object.assign(dev,{timestamp,integrationPhase:'CLIP_PLAY_RANGE_IMPLEMENTED_LOCAL_VERIFIED_B3A4_PINNED_NATIVE_REOPEN_PENDING',sourceTools:82,sourceExamples:112,latestSourceNodeTests:665,latestSourceRegression:logPaths[4],latestSourceSyntaxModules:syntax.modules,workingSourceHash,workingSourceHashIsBuiltRelease:false,workingTreeAheadOfCheckpoint:true,workingSourceAheadOfSelected:true,sourceMatchesSelectedRelease:false,clipPlayRangeReport:'docs/CLIP_PLAY_RANGE_REPORT_20261011.json',currentHandover:'docs/CLIP_PLAY_RANGE_HANDOVER_20261011.md',currentNativeObservation:report.installedNativeObservation,fullGoalComplete:false});await writeFile(join(root,'docs/DEVELOPMENT_RELEASE.json'),JSON.stringify(dev,null,2)+'\n');
const matrix=await json(join(root,'docs/DEVELOPMENT_REQUIREMENTS.json'));matrix.timestamp=timestamp;matrix.clipPlayRange={report:'docs/CLIP_PLAY_RANGE_REPORT_20261011.json',status:report.status,nativeVerified:false,installed:false,closed:false,nodeTests:665};for(const id of ['S20-L704','S20-L705']){const item=matrix.requirements.find(r=>r.id===id);assert.ok(item);item.clipPlayRangeDevelopment={timestamp,report:'docs/CLIP_PLAY_RANGE_REPORT_20261011.json',scope:'Public bound-launcher playback/loop values with native scope/CAS/later-getter guards; no arranger timeline or content deletion proof.',nodeTests:665,javaChecks:62,installed:false,nativeVerified:false};}assert.equal(matrix.requirements.length,729);await writeFile(join(root,'docs/DEVELOPMENT_REQUIREMENTS.json'),JSON.stringify(matrix,null,2)+'\n');
const banner='Aktuell: docs/CLIP_PLAY_RANGE_HANDOVER_20261011.md; Bericht docs/CLIP_PLAY_RANGE_REPORT_20261011.json. Gemeinsame Entwicklung82Tools/112Beispiele,665Node-Tests;102Java-Dateien kompiliert und drei gezielte Prüfklassen62/34/93Checks bestanden. Neuer Clip-Playback-/Loop-Workflow mit bestehendem nativen Setter, Clip-Scope/Pin-ABA/Instanzschutz, Vorwerten, späteren Getterpässen und Unknown-Abbruch; zuvor lokale Device-Dateisuche und deklarative Patterns ergänzt. Neue Quelle noch nicht gebaut/installiert/nativ abgenommen. Installierter b3a4 bleibt auf seinen80Tool/105Beispiel-Offline-Snapshot gepinnt. Native manuelle Wiederöffnung/gebündelte Abnahme und Gesamtauftrag51/729 offen. Folgende ältere Blöcke sind Historie.';
for(const file of ['README.md','HANDOVER.md','PROGRESS.md']){const p=join(root,file),old=await readFile(p,'utf8'),start='<!-- current-development-20261011:start -->',end='<!-- current-development-20261011:end -->',a=old.indexOf(start),b=old.indexOf(end);assert.ok(a>=0&&b>a);await writeFile(p,old.slice(0,a)+start+'\n'+banner+'\n'+end+old.slice(b+end.length));}
const oldVault=await readFile(vault,'utf8'),vStart='<!-- discovery-patterns-current-20261011:start -->',vEnd='<!-- discovery-patterns-current-20261011:end -->',a=oldVault.indexOf(vStart),b=oldVault.indexOf(vEnd);assert.equal(a,0);assert.ok(b>a);await writeFile(vault,'<!-- production-development-current-20261011:start -->\n'+handover+'\n<!-- production-development-current-20261011:end -->'+oldVault.slice(b+vEnd.length));
console.log(JSON.stringify({status:report.status,sourceTools:82,sourceExamples:112,nodeTests:665,syntaxModules:syntax.modules,workingSourceHash,workingSourceFilesPlusLock:sourceFiles+1,bitwigConnected:health.bitwigConnected,secondBrainSha256:sha(await readFile(vault)),fullGoalComplete:false}));
