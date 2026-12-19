import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
const root=resolve(import.meta.dirname,'..'),common=join(root,'release-candidates/note-preflight-evidence-20261010'),vault='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP - Produktionsentwicklung 2026-10-11.md';
const sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const timestamp=new Date().toISOString(),backup=join(root,'logs/discovery-patterns-docs-before-20261011');await mkdir(backup,{recursive:true});
const relativeFiles=['README.md','HANDOVER.md','PROGRESS.md','docs/DEVELOPMENT_RELEASE.json','docs/DEVELOPMENT_REQUIREMENTS.json'];
for(const p of relativeFiles)await writeFile(join(backup,p.replaceAll('/','__')),await readFile(join(root,p)),{flag:'wx'});
await writeFile(join(backup,'SECOND_BRAIN.md'),await readFile(vault),{flag:'wx'});
const manifest=await json(join(root,'docs/CURRENT_RELEASE.json')),acceptance=await json(join(root,'docs/DISCOVERY_PATTERNS_HTTP_ACCEPTANCE_20261011.json'));
assert.equal(acceptance.nativeCallAttempts,0);assert.equal(acceptance.filesIndependentlyRead,152);assert.equal(acceptance.tools,81);assert.equal(acceptance.ownSession.unresolvedRequests,0);
assert.equal(manifest.buildId,'b3a4b2c8be7bff44a51174ee72a9cf170c4629f6a419d3c5ab381c26605cfa9d');assert.notEqual(resolve(manifest.releaseDirectory),common);
const installed=join('C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions','Bitwig-API-MCP.bwextension');assert.equal(sha(await readFile(installed)),manifest.archiveSha256);
const health=await fetch('http://127.0.0.1:8875/health').then(r=>r.json());
const sourceHash=createHash('sha256');let files=0;
async function walk(dir){for(const e of(await readdir(dir,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){const p=join(dir,e.name);if(e.isDirectory())await walk(p);else if(/\.(java|mjs|json)$/.test(e.name)){sourceHash.update(p.slice(common.length));sourceHash.update(await readFile(p));files++;}}}
await walk(join(common,'src'));await walk(join(common,'extension'));sourceHash.update(await readFile(join(common,'package-lock.json')));const workingSourceHash=sourceHash.digest('hex');assert.notEqual(workingSourceHash,manifest.buildId);
const logs=['logs/discovery-patterns-targeted-20261011.log','logs/discovery-patterns-full-node-20261011.log','logs/discovery-patterns-full-node-final-20261011.log','logs/discovery-patterns-syntax-20261011.log'];
const logEvidence=[];for(const p of logs)logEvidence.push({path:p,sha256:sha(await readFile(join(root,p)))});
assert.match(await readFile(join(root,logs[2]),'utf8'),/tests 649[\s\S]*pass 649[\s\S]*fail 0/);assert.match(await readFile(join(root,logs[3]),'utf8'),/CANDIDATE_SYNTAX_PASS.*172/);
const changed=['src/device-file-discovery.mjs','src/production-patterns.mjs','src/production.mjs','src/server.mjs','test/device-file-discovery.test.mjs','test/production-patterns.test.mjs','test/production-http.test.mjs','test/debug-state-http.test.mjs','test/error-contract-http.test.mjs','docs/MCP_TOOLS.md','docs/EXAMPLES.md'];
const changedFiles=[];for(const path of changed)changedFiles.push({path,sha256:sha(await readFile(join(common,path)))});
const report={schemaVersion:1,timestamp,status:'DISCOVERY_PATTERNS_IMPLEMENTED_LOCAL_TESTS_AND_HTTP_VERIFIED_NATIVE_PENDING',developmentDirectory:common,workingSourceHash,workingSourceFilesPlusLock:files+1,compiledNewRelease:false,installedReleaseChanged:false,installedBuild:manifest.buildId,installedArchiveSha256:manifest.archiveSha256,selectedRuntimeDirectory:manifest.releaseDirectory,selectedReleaseSourceAndArchivePreviouslyChecked:true,sourceTools:81,sourceExamples:109,sourceNodeTests:649,syntaxModules:172,javaSourceChanged:false,newJavaBuildRun:false,latestInstalledJavaTestClasses:47,nativeCallAttempts:0,httpAcceptance:'docs/DISCOVERY_PATTERNS_HTTP_ACCEPTANCE_20261011.json',httpAcceptanceSha256:sha(await readFile(join(root,'docs/DISCOVERY_PATTERNS_HTTP_ACCEPTANCE_20261011.json'))),installedNativeObservation:{connected:health.bitwigConnected,buildMatches:health.buildMatches,pendingCommands:health.pendingCommands,buildId:health.state?.buildId??null},changedFiles,logEvidence,failedAttempts:[{scope:'first targeted test',reason:'Windows temporary path used8.3JEXTCY~1 spelling; implementation correctly returned canonical realpath.',result:'34/35; fixture canonicalized; all later649passed.'},{scope:'first full Node regression',reason:'Test wrongly expected SDK tools/list additionalProperties=false; existing raw-shape registration omits this field. Actual strict HTTP argument rejection is independently tested.',result:'647/648; assertion corrected; historical contracts retained; final649/649.'}],nativeAcceptancePending:true,absoluteMidiOriginVerified:false,deviceInsertionVerified:false,audioVerified:false,fullGoalComplete:false};
const workflow=join(common,'docs/PRODUCTION_WORKFLOWS.md');
await writeFile(workflow,(await readFile(workflow,'utf8'))+`
## Lokale Gerätedateien suchen (Entwicklungsquelle, noch nicht installiert)

\`bitwig_find_device_files\` liest das in \`DEVICE_FILE_CATALOG.json\` konfigurierte installierte Factory-Verzeichnis frisch. Die dort gespeicherte alte Dateiliste wird nicht als aktueller Suchindex verwendet. \`query\` sucht ohne Beachtung der Großschreibung im Dateinamen ohne Endung, \`match\` ist \`contains\` oder \`exact\`. \`offset\`/\`limit\` paginieren deterministisch; maximal64Treffer,16MiB pro Datei und64MiB pro Aufruf. Nur reguläre lokale .bwdevice/.bwpreset-Dateien, keine Dateisymlinks, keine frei angegebenen Verzeichnisse. Ersetzte/geänderte Dateien oder überschrittene Budgets ergeben einen ausdrücklichen Fehler. Die Suche ist nicht atomar und bestätigt keinen später unveränderten Dateiinhalt.

Jeder Treffer enthält \`source:{kind:'file',path}\`, Bytezahl und SHA256. Diese Quelle passt in die vorhandene Device-Insertion und Produktion. \`verified:true\` bestätigt ausschließlich lokale Präsenz/Hash beim Lesen. Dateiname ist kein nativ bestätigter \`expectedDeviceName\`, keine öffentliche Device-UUID, Klassifikation oder Parameterliste. Insertion muss weiterhin einen ausdrücklich erwarteten Namen und unabhängigen nativen Ketten-Readback liefern. Die Suche funktioniert ohne Bitwig-Verbindung; lokale Fehler melden \`executed:false\`, \`executionUnknown:false\`, \`dawCallsIssued:0\`.

## Deklarative Notenpatterns (Entwicklungsquelle, noch nicht installiert)

Jeder Produktionsclip enthält entweder das bisherige \`notes\`-Array oder genau ein \`pattern\`. \`repeat\` wiederholt explizite Motifnoten mit \`repetitions\`, \`intervalSteps\` und optionalem \`startStep\`. \`rhythm\` verwendet \`periodSteps\`, \`repetitions\` und explizite Lanes mit \`pitch\`/\`steps\`; Defaults sind Kanal0, Velocity100, Dauer0.25Beats. \`chords\` verlangt explizite \`pitches\` je Akkord samt Schritt, Velocity und Dauer; keine automatische Harmonie- oder Stilentscheidung.

Die reine Expansion erfolgt vollständig vor DAW-Zugriff und verändert das Eingabeobjekt nicht. Grenzen:1024Noten pro Clip,8192pro Auftrag,128Schritte und128Tonhöhen im aktuellen Cursorfenster; Schritte entsprechen angeforderten0.25Beats, Dauern sind Beats. Doppelte/überlappende Patternnoten desselben Kanals und derselben Tonhöhe, Schritte außerhalb der Rhythmusperiode, Fensterausbrüche und Clip-Längenüberschreitungen werden abgewiesen. Bestehende explizite \`notes\` behalten ihren bisherigen Vertrag. Kein MIDI-Datei-Import/-Export und kein belegter absoluter Tonhöhen-/Schrittursprung.

Expandierte Noten verwenden denselben bestehenden CreateClip→GridRead→SetNotes-Batch mit frischem Kontext, Root-/Instanzguards, Unknown-Abbruch und abschließendem Disarm nur neuer Track-IDs. \`patternCount\`/\`noteCount\` machen den Umfang sichtbar. Ein DryRun bestätigt nur den Plan; keine native Noten- oder Klangbestätigung. Der isolierte echte HTTP-Lauf las152Dateien mit unabhängigem SHA256-Vergleich, drei Patternpläne mit8/16/6Noten und0DAW-Aufrufen.649Node-Tests bestehen; neuer Build/Installation/native Abnahme stehen aus. Rootnachweis: docs/DISCOVERY_PATTERNS_REPORT_20261011.json.
`);
report.changedFiles.push({path:'docs/PRODUCTION_WORKFLOWS.md',sha256:sha(await readFile(workflow))});
await writeFile(join(root,'docs/DISCOVERY_PATTERNS_REPORT_20261011.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
const handover=`# Project

Bitwig API MCP; gemeinsame Entwicklungsquelle: ${common}.

# Date

${timestamp}; Europe/Berlin.

# Goal

Weitere fehlende Produktionsfunktionen gebündelt ergänzen, während die bereits angefragte manuelle b3a4-Wiederöffnung aussteht. Gesamtauftrag51Abschnitte/729Anforderungen bleibt offen.

# Starting State

b3a4 installiert, HTTP8875 vorhanden, native Verbindung derzeit ${health.bitwigConnected}. Vorheriger Stand: docs/PLAYBACK_READBACK_HANDOVER_20261011.md. Bereits angefragter manueller Start weiter ausstehend; automatischer Start zuvor vor Dispatch mit blocked by policy abgewiesen. Keine erneute Umverpackung dieses Starts.

# Work Performed

Installierte b3a4-Runtime vor Änderungen auf ihren tatsächlich wiederhergestellten/hashgeprüften Offline-Snapshot gepinnt. Kein Extension-Austausch, HTTP-Neustart oder Bitwig-Start. Gemeinsame Entwicklungsquelle ergänzt lokale Factory-Dateisuche als81.Tool sowie repeat/rhythm/chords im vorhandenen Produktionscompiler. Alle Patterns vor DAW-Zugriff expandiert, Grenzen/Mehrdeutigkeiten strikt geprüft, bestehender Noten-Batch und finaler Disarm wiederverwendet. Discovery bestätigt nur aktuelle Dateibytes, keinen nativen Device-Namen/Insertion/Parameter.

# Changed Files

Gemeinsame Quelle: src/device-file-discovery.mjs, production-patterns.mjs, production.mjs, server.mjs; zugehörige neue Tests sowie production-http/debug-state-http/error-contract-http. docs/PRODUCTION_WORKFLOWS.md, MCP_TOOLS.md, EXAMPLES.md. Root: drei neue Paket-/Dokumentationsskripte, Pin-Skript, CURRENT_RELEASE/DEVELOPMENT_RELEASE/Anforderungsmatrix, aktueller Bericht und diese Übergabe. Digests im Bericht.

# Tools Used

PowerShell, Node, MCP SDK StreamableHTTP, Zod, lokale Factory-Dateien, SHA256. Keine neuen Dependencies. TinyFish weiterhin weder installiertes Tool noch CLI; keine alternative Webrecherche. Keine native Mutation.

# Commands

In gemeinsamer Quelle: npm test; npm run check; node scripts/docs.mjs. Root: node scripts/check-current-release.mjs liest den gepinnten80Tool/105Beispiel-Release. HTTP-Akzeptanzskript verify-discovery-patterns-http-20261011.mjs hat sein wx-Journal bereits geschrieben; nicht unverändert wiederholen. Nach tatsächlich neuer manueller Bitwig-Wiederöffnung nur das noch unbenutzte native-playback-bundled-acceptance-20261011.mjs gemäß vorheriger Übergabe einmal ausführen.

# Tests Performed

649/649Node,0Skip; Syntax172Module. Echter isolierter HTTP/SDK-Server mit echtem Bridge(0) ohne DAW:81Tools/2Resources,152aktuelle lokale Dateien unabhängig erneut gelesen/gehasht, repeat/rhythm/chords-Pläne8/16/6Noten,0nativeCallAttempts, eigene Session beendet/unresolved0, Listener separat freigegeben. Aktueller Release-Checker bestätigt b3a4-Snapshot/Archiv/Quellhash; installierter Archivhash separat identisch.

# Verified Working

Lokale Suche und begrenzte Patternkompilierung samt realem MCP-Protokoll und unveränderten bisherigen Toolverträgen. Installierter b3a4 SHA${manifest.archiveSha256}; ausgewählte Runtime ${manifest.releaseDirectory}. Arbeitsquellhash ${workingSourceHash} ist noch kein neu gebauter Release. Quell-/Lockdateien insgesamt nach aktuellem Algorithmus: ${files+1}.

# Not Verified

Neue Funktionen nicht installiert oder nativ ausgeführt. b3a4 native Ladung/Playback-/Stop-/Arm-/Ereignisabnahme bleibt ausstehend. Kein neuer Java-/Extension-Build für diese ausschließlich Node-Änderungen. Build-info in gemeinsamer Arbeitsquelle beschreibt letzten gebauten b3a4, nicht den neuen Arbeitsquellhash. Kein absoluter MIDI-Ursprung, Arrangerregion-/Automationspunktnachweis, akustischer Test oder vollständiger729Abschluss.

# Problems

Aktuelle native Verbindung fehlt; letzte Health pendingCommands=${health.pendingCommands}. Keine neue Rückfrage: frühere manuelle Wiederöffnung bleibt bereits angefragt. S39dreiRecherchepunkte weiterhin TinyFish-abhängig. Historische Unknown-Journale und Paging-Ursache bleiben erhalten.

# Failed Attempts

Erster gezielter Test34/35wegen Windows8.3Pfadschreibweise; Fixture auf realpath korrigiert. Erster vollständiger Lauf647/648wegen unzutreffender additionalProperties-Erwartung an bestehende SDK-Raw-Shape-Werbung; echte strikte Argumentablehnung durch HTTP belegt, Erwartung gezielt korrigiert. Finale649/649. Logs mitSHA im Bericht erhalten.

# Technical Discoveries

Factory-Dateien sind ein funktionierender lokaler Discovery-Weg ohne erfundene Device-UUID. Datei-/Hashnachweis ist zeitlich begrenzt und kein Device-Klassen-/Parameterbeweis. Pattern-Expansion benötigt keinen zweiten nativen Notenschreibweg und kann vollständig ohne Verbindung validiert werden. 8.3Windows-Pfade vor Identitätsvergleichen kanonisieren.

# Limitations

Nur konfiguriertes lokales Factory-Verzeichnis; keine vollständige VST-/CLAP-/User-Preset-Inventur. Max64Treffer/16MiBDatei/64MiBAufruf; keine Atomizität. Patterns höchstens1024Noten/Clip,8192/Auftrag,128Schritte im aktuellen Cursorfenster. Keine musikalische Geräte-/Tonhöhenzuordnung erfinden.

# TODO

1. Tatsächlich neue b3a4-Verbindung prüfen und vorbereitetes natives Bundle einmal ausführen; Unknown nie wiederholen.
2. Weitere fehlende Funktionsblöcke aus Matrix bündeln; Entwicklung81/109 vom gepinnten installierten80/105 klar trennen.
3. Erst nach sinnvoll gebündelter Entwicklung neuen vollständigen Release erstellen und native Endabnahme zusammenführen.

# Recommended Next Steps

Native Health/Build/Projekt bei manuellem Wiederöffnen prüfen; ohne Verbindung nächste unabhängige fehlende Workflowfunktion implementieren. Keine erneute identische Beweisschleife oder Installation allein zum Erzeugen eines neuen Hashs.
`;
await writeFile(join(root,'docs/DISCOVERY_PATTERNS_HANDOVER_20261011.md'),handover,{flag:'wx'});
const dev=await json(join(root,'docs/DEVELOPMENT_RELEASE.json'));Object.assign(dev,{timestamp,integrationPhase:'DISCOVERY_PATTERNS_IMPLEMENTED_LOCAL_VERIFIED_B3A4_PINNED_NATIVE_REOPEN_PENDING',workingTreeAheadOfCheckpoint:true,workingSourceAheadOfSelected:true,sourceMatchesSelectedRelease:false,selectedManifestSourceMatches:true,sourceTools:81,sourceExamples:109,latestSourceNodeTests:649,latestSourceRegression:'logs/discovery-patterns-full-node-final-20261011.log',latestSourceSyntaxModules:172,discoveryPatternsReport:'docs/DISCOVERY_PATTERNS_REPORT_20261011.json',currentHandover:'docs/DISCOVERY_PATTERNS_HANDOVER_20261011.md',workingSourceHash,workingSourceHashIsBuiltRelease:false,currentNativeObservation:report.installedNativeObservation,fullGoalComplete:false});await writeFile(join(root,'docs/DEVELOPMENT_RELEASE.json'),JSON.stringify(dev,null,2)+'\n');
const matrix=await json(join(root,'docs/DEVELOPMENT_REQUIREMENTS.json'));matrix.timestamp=timestamp;matrix.discoveryPatterns={status:report.status,report:'docs/DISCOVERY_PATTERNS_REPORT_20261011.json',sourceTools:81,sourceExamples:109,nodeTests:649,installedBuild:manifest.buildId,installedSourceTools:80,installedSourceExamples:105,compiledNewRelease:false,nativeVerified:false,closed:false};
for(const id of ['S22-L745','S30-L957','S40-L1269']){const item=matrix.requirements.find(r=>r.id===id);assert.ok(item);item.discoveryPatternsLocalDevelopment={report:'docs/DISCOVERY_PATTERNS_REPORT_20261011.json',timestamp,scope:id==='S22-L745'?'Fresh local factory-file discovery only; no native device/name/classification proof.':'Bounded repeat/rhythm/chords compiler reuses existing note batch; no native expanded-pattern execution or absolute MIDI origin proof.',nodeTests:649,installed:false,nativeVerified:false};}
assert.equal(matrix.requirements.length,729);await writeFile(join(root,'docs/DEVELOPMENT_REQUIREMENTS.json'),JSON.stringify(matrix,null,2)+'\n');
const banner=`Aktuell: docs/DISCOVERY_PATTERNS_HANDOVER_20261011.md; Bericht docs/DISCOVERY_PATTERNS_REPORT_20261011.json. Gemeinsame Entwicklungsquelle81Tools/109Beispiele,649/649Node und172Syntaxmodule; neue lokale Factory-Dateisuche sowie repeat/rhythm/chords-Patterns. Echter isolierter HTTP-Lauf152Dateien unabhängig gehasht,8/16/6Noten-DryPläne und0DAW-Aufrufe bestätigt. Neue Quelle noch nicht gebaut/installiert/nativ abgenommen. Installierter b3a4-Release bleibt auf seinen tatsächlichen Offline-Snapshot gepinnt:80Tools/105Beispiele,633Node/47Java. Native Wiederöffnung/gebündelte Abnahme weiterhin ausstehend; Gesamtauftrag51/729 offen. Folgende ältere Blöcke sind Historie.`;
for(const file of ['README.md','HANDOVER.md','PROGRESS.md']){const p=join(root,file),old=await readFile(p,'utf8'),start='<!-- current-development-20261011:start -->',end='<!-- current-development-20261011:end -->',a=old.indexOf(start),b=old.indexOf(end);assert.ok(a>=0&&b>a);await writeFile(p,old.slice(0,a)+start+'\n'+banner+'\n'+end+old.slice(b+end.length));}
await writeFile(vault,'<!-- discovery-patterns-current-20261011:start -->\n'+handover+'\n<!-- discovery-patterns-current-20261011:end -->\n\n'+await readFile(vault,'utf8'));
console.log(JSON.stringify({status:report.status,nodeTests:649,syntaxModules:172,workingSourceHash,workingSourceFilesPlusLock:files+1,installedBuild:manifest.buildId,bitwigConnected:health.bitwigConnected,secondBrainSha256:sha(await readFile(vault)),fullGoalComplete:false}));
