import {readFile,writeFile,mkdir} from 'node:fs/promises';import {createHash} from 'node:crypto';import {resolve,join} from 'node:path';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex'),json=async p=>JSON.parse((await readFile(join(root,p),'utf8')).replace(/^\uFEFF/,'')),assert=(v,m)=>{if(!v)throw Error(m);};
const b=await json('docs/QUERY_RESULTS_CANDIDATE_BUILD_VERIFICATION.json'),p=await json('docs/QUERY_RESULTS_CANDIDATE_PARITY_VERIFICATION.json'),f=await json('docs/QUERY_RESULTS_CANDIDATE_FINAL_STATE_VERIFICATION.json'),baseline=await json('docs/QUERY_RESULTS_BASELINE_REPRODUCTION.json'),live=await json('docs/QUERY_RESULTS_CURRENT_RUNTIME_READ_PROBE.json');
assert(b.status==='QUERY_RESULTS_CANDIDATE_BUILD_PASS'&&p.status==='QUERY_RESULTS_CANDIDATE_PARITY_PASS'&&f.status==='QUERY_RESULTS_CANDIDATE_STAGED_FINAL_PASS'&&p.buildId===b.buildId&&f.candidateBuildId===b.buildId,'Nachweise nicht zugeordnet');assert(baseline.status==='LOCAL_QUERY_EVIDENCE_AND_NULL_GAP_REPRODUCED'&&live.status==='LIVE_QUERY_NULL_SUBSTITUTION_AND_MISSING_EVIDENCE_REPRODUCED'&&live.writeToolRequests===0&&live.observedImmediateBaselineUnchanged,'Reproduktion fehlt');
for(const[file,hash]of [[b.archive,b.archiveSha256],[b.testLog,b.testLogSha256],[b.javaFixtureFile,b.javaFixtureSha256]])assert(sha(await readFile(file))===hash,'Beleg verändert');const api=await readFile(join(root,'docs/QUERY_RESULTS_API_SIGNATURES.txt'),'utf8');for(const s of ['getAction(java.lang.String)','getActions()','getParameter(int)','getParameterCount()','SettableRangedValue value()'])assert(api.includes(s),'Öffentliche Signatur fehlt');
const now=new Date().toISOString(),text=`# Bitwig API MCP – präzise öffentliche Getter-Ergebnisse

## Projekt / Datum / Ziel

${now}. Projekt C:/Users/JeXTCy-Razer/source/bitwig-api-mcp. Vollständiger übernommener Anhang mit 51 Abschnitten und 729 extrahierten Punkten bleibt ACTIVE und unvollständig. Dieser Teil verbessert generische öffentliche Getter, beobachtete Quellbindung, wahrheitsgemäße Fehler- und Ausführungsnachweise, insbesondere Abschnitte 3/4/5/12/25/32/37/38/40/44/49.

Gemeinsamer Kandidat ${b.directory}, Build ${b.buildId}, Basis ${b.baseBuildId}. Originalprojekt Documents/ChatGPT/Bitwig-MCP-Server unangetastet. Voriger PlayingNotes-Kandidat bleibt erhalten; keine Installation oder Änderung am laufenden 91e6-Server.

## Ausgangszustand / Reproduktion

Die alte Extension gab für Query keine eigene CommandEvidence an. Ein tatsächlich vor dem Getter abgewiesenes gebrochenes Integer-Argument besaß deshalb kein executed-Feld. Fehlende Information blieb im späteren HTTP-Adapter konservativ UNKNOWN, obwohl der native Pfad genaue Nichtausführung kennen könnte. Zudem ersetzte Extension.query einen tatsächlichen null-Getter-Rückgabewert durch ein leeres Objekt und meldete TARGET_STATE_READ.

Alte Produktionsklassen aus 8a25 mit öffentlichem ParameterBank-Mock kompiliert und Extension.execute ausgeführt: getParameter(1.5) INVALID_ARGUMENTS, Gettercounter0 und kein executed; gültiger getParameter(0) genau einmal mit tatsächlichem null, Antwort data={}. LOCAL_QUERY_EVIDENCE_AND_NULL_GAP_REPRODUCED in QUERY_RESULTS_BASELINE_REPRODUCTION.json. Lokaler Produktionscode-Nachweis mit Mocks, kein Bitwig-Write.

Echte alte Runtime91e6 am ${live.timestamp}: installierte öffentliche Application.getAction(String)- und Transport.play()-Signaturen durch inspect bestätigt. Lokal installiertes Application-Javadoc nennt ausdrücklich null bei nicht vorhandener Action-ID. Query auf eine eigene eindeutig nicht vorhandene Action-ID lieferte success=true/data={}; Query von Transport.play wurde mit QUERY_NOT_READ_ONLY vor dem Mutationsaufruf abgewiesen und ohne HTTP-executed-Feld beantwortet. Sechs gelesene Values vor/nach identisch: Root, Projektname, playing, erste Track-ID, Volume und Tempo. Zwei Query-Anfragen, keine Write-Tools, kein invoke/Playback. QUERY_RESULTS_CURRENT_RUNTIME_READ_PROBE.json; allein kein vollständiger Beweis der Unverändertheit aller unobservierten Zustände. Neuer Kandidat nicht beteiligt.

## Arbeit / geänderte Dateien

Neu QueryResults.java, QueryResultsTest.java und test/query-results-http.test.mjs. Angepasst Graph.java, CommandEvidence.java, Extension.java, src/server.mjs, test/method-arguments-http.test.mjs und build.ps1. 142 Dateien unverändert, sechs angepasst und drei neu. Alle69Schemas unverändert;68Beschreibungen gleich, eine Query-Beschreibung präzisiert. Alle77Beispielbodies identisch und gegen reale Schemas geprüft. Dependencies/Lockdatei unverändert, keine neue Installation;13ältereKandidatenarchive und Parentquelle unverändert geprüft. Kein Commit/Push.

CommandEvidence.start umfasst Query. Ablehnungen vor dem angeforderten öffentlichen Getter liefern executed=false/enteredApiCalls0/returnedApiCalls0. Query-Deadlinefehler verwenden denselben Nachweis. Reflection-Eintritt mit Exception und ohne Rückkehr bleibt executed=null/EXECUTION_UNKNOWN, kein Retry. Ein zurückgekehrter Getter bleibt executed=true auch wenn danach die Quellbindung nicht mehr stimmt. Keine Null-Information als Nichtausführung oder erfolgte Mutation interpretieren.

Graph trennt invokeRaw, Ergebnisplanung und Bindungskommit. Bestehende Mutationsaufrufe behalten ihren bisherigen bindResult-Pfad. Query hält neue Array-/Objekthandles zunächst in einer lokalen Map und veröffentlicht sie erst nach der letzten Scopeprüfung. Keine neue Factory, markInterested oder Observerregistrierung nach init. Readiness prüft jetzt auch den tatsächlichen Parameter.value-Empfänger: ein zur Laufzeit zurückgegebener Parameterhandle erhält keine erfundene beobachtete Revision und sein get bleibt vor Beobachtung abgewiesen. Bereits in init beobachtete Parameter funktionieren weiter.

QueryResults prüft Methodenpolicy und vollständige Argumenttypen, erfasst aktuelle Root-ID, Root-Value-Referenz und -Revision, registrierte Quell-/Ancestor-/Value-Empfängerreferenzen und Graph.context. Vor/nach dem angeforderten Getter und nach Ergebnisplanung müssen sie gleich sein. Am Ende der Scopeprüfung nochmals Root prüfen, da Kontextgetter neue Beobachtungen liefern können. Bei Root-/Epoch-/Quell-/Parent-/Kontextwechsel STALE_TARGET, kein neuer Ergebnishandle wird publiziert. Es ist keine atomare DAW-Snapshotgarantie.

Erfolg bedeutet ausschließlich tatsächlicher Rückgabewert des öffentlichen Readonly-Getters bei geprüfter beobachteter Quellbindung: state=PUBLIC_QUERY_RESULT_READ, sourceBindingVerified=true, resultIdentityVerified=false, mutationStateVerified=false, atomic=false. data kann echtes null sein; Arrays behalten null-Elemente und registrieren ausschließlich die tatsächlich zurückgegebenen Objekte. Ergebnisobjekt-/Device-/Clipidentität nicht behauptet. Handlepfade bleiben kontextgebunden und können bei späteren Queries neu belegt werden; frischen Kontext/Scope verwenden.

executionScope=requested_public_getter_only bezeichnet genau den angeforderten reflektierten Getter. Interne require-/Argument-/Kontext-/Root-Prüfgetters sind nicht in enteredApiCalls/returnedApiCalls gezählt. Das Feld ist kein Gesamtsummenbeweis aller öffentlichen Getter im Task und kein Mutationsnachweis. Der bestehende HTTP-Fehleradapter darf native Fehlerevidenz um bekannte Ziel-/Vorwertfelder ergänzen; native Felder bleiben erhalten.

## Werkzeuge / Befehle

Windows PowerShell, vorhandenes Node und offizielles MCP-SDK, JDK21/Gson, installierter Bitwig6.1/API25-JAR und lokale öffentliche Javadocs. Build-MCP-Apps-Skill bereits angewandt. javap-Signaturen in QUERY_RESULTS_API_SIGNATURES.txt; kein Blog-/API-Namenraten.

\`\`\`powershell
& '${b.directory}\\build.ps1'
& 'C:\\Users\\JeXTCy-Razer\\source\\bitwig-api-mcp\\scripts\\verify-query-results-candidate.ps1'
node 'C:\\Users\\JeXTCy-Razer\\source\\bitwig-api-mcp\\scripts\\verify-query-results-parity.mjs'
\`\`\`

Diese Befehle bauen/prüfen nur lokal, installieren nicht. Vorbereitung bereits ausgeführt; nicht unkontrolliert erneut einen Kandidatenordner erzeugen. Schlussleser verlangen einen frischen eigenen Prozessnachweis und verwenden nur vorhandene alte bitwig_api_read-Tools. Historische Fehlerprobes nicht als neue Abnahme wiederholen.

## Tests / verifiziert

Abschließender Vollbuild Exit0: ${b.nodeTests} Node-Tests, ${b.javaTestClasses.length} explizit ausgeführte Java-Testklassen, ${b.queryResultsJavaChecks} neue Java-Prüfungen. Typfehler, Query-Mutation, unbekannte Handles/Methoden, abgelaufene Deadline und unbeobachtete Values erreichen den angeforderten Getter nicht. Scalar-/null-/Array-/öffentliche Objektergebnisse erhalten; Exception nach Getter-Eintritt bleibt unbekannt, rohe Exceptionnachricht fehlt im Wire. Rootwechsel, gleicher Root mit neuer Revision, Target-/Parent-/Kontextwechsel und Projektwechsel während der letzten Kontextprüfung abgewiesen; neue Handles nicht veröffentlicht. Unbeobachteter Runtime-Parameter verweigert, beobachteter init-Parameter gelesen. Alle bisherigen258NodeTests und19JavaKlassen bestehen weiterhin.

Acht tatsächliche Java-Receipts über16echteSDKHTTPCalls mit Service-/Bridge-Mocks, stateful/stateless. Beide erhalten exakt native Scalar/null-Daten und false/null/true-Ausführungsunterschiede. Native Fehlerfelder einzeln streng verglichen und zusätzliche HTTP-Ziel-/known-Felder separat geprüft. Keine Kandidat-NativeTCP-/Bitwig-Abnahme. Lokale Gettercounter sind keine Behauptung über den echten Host.

Archiv ${b.archiveBytes} Byte, SHA256 ${b.archiveSha256}; Service/Build-ID/Ausschluss von Bitwig-/Testklassen unabhängig geprüft. SourceHash103 inklusiveLock/Syntax85 korrekt. Buildlog SHA256 ${b.testLogSha256}; Javafixture SHA256 ${b.javaFixtureSha256}. Separate Paritätsprüfung PASS;13ältereArchive und eingefrorenes3c36Paket unverändert.

Tatsächliche16SDK-Value-Reads ${f.timestamp}: HTTP/Native91e6, eigenerPID${f.ownHttpPid}/Exec90423/127.0.0.1:8875 über CIM/Startzeit/Exe/Command/Listener bestätigt. New1, Root ${f.verifiedReadValues['project.getRootTrackGroup.channelId']}, stopped,8Tracks/8Scenes/Viewport0/Tempo140BPM. Erste Tracklautstärke0.5407418735600996, exists=true/hasAutomation=false; vier Transportflagsfalse. Root an beidenReadenden gleich. Keine alte4Track-/Tempo-Baseline restauriert, Ursache historischer ÄnderungenUNKNOWN. Kein Prozessstart/-stop oder Sicherheitswechsel. Laufzeitnachweise sind datiert, keine Langzeitdaemon-Garantie.

## Fehlversuche / technische Entdeckungen

Erster Vollbuild: Java93PASS, Node259/261PASS. Zwei neueHTTPTests erwarteten einen vollständig unveränderten Fehlerobject; etablierterAdapter ergänzt target/candidates/known/previous/actual/requested. Assertions korrigiert: alle Native-Felder exakt bewahren und zusätzliche Adapterfelder gesondert prüfen. Keine Produktionsfehlerbehandlung abgeschwächt. logs/query-results-candidate-build-first-failed.log erhalten.

Zweiter Vollbuild261PASS vor abschließender Bindungsprüfung; als logs/query-results-candidate-build-before-binding-review-pass.log erhalten. Danach Quellprüfung konkret verbessert: neue Ergebnisbindings bis letzterScopeprüfung lokal halten; Root nochmals nachKontextgettern prüfen; Getterzählerumfang auf demWire benennen. NeueLateContext-/Array-/PublicObject-Tests ergänzen104JavaChecks. Abschließender gesamterBuild261/20/104PASS, keinTest ausgelassen.

## Nicht verifiziert / Probleme / Grenzen

2679-Kandidat nicht installiert/geladen. Tatsächlicher neuer Null-/Ausführungs-/Quellscopevertrag am echten Bitwig-Host noch nicht abgenommen. Getter-Readbeweis ersetzt keinen unabhängigen Mutationsreadback. Keine stabile Ergebnisobjekt-UUID oder globale Bank-/Projektatomizität garantiert. Alle öffentlichen Methoden-/nullableArgument-/Observer-/init-Bindungen noch nicht vollständig abgenommen; nullable Rückgabewert hier bewahrt, nullable generische Methodenargumente bleiben separat zu implementieren.

Alte91e6-DryRun8/11INCOMPLETE, PlayingNotes-Observerlücke und historischeScene-Auswahl[]→[7] bleiben getrennteLiveprobleme. Keine alten Root-/Recoveryjournale wiederholen. Voller51Abschnitt-Auftrag inklusiveEQ/Compressor/Clips/Routing/Hardware/Audio-/Langzeitabnahme weiterhinoffen. Unbewiesen bedeutet nicht automatisch fehlend oder öffentlich verboten.

## Dokumentation / Second Brain / Übergabe

Diese separate Übergabe, SPEC/CURRENT_STATUS/FULL_GOAL_AUDIT aktualisiert; datierte frühereBelege erhalten. Root HANDOVER.md und eingefrorenes3c36Vier-Dateien-Paket unangetastet. GeschützterVault zuvorRX/EBADF; keineSchreibumgehung, Rechte-/Defenderänderung oder erneuteKopierfrage. NeueWissenskopie nur lokal docs/second-brain-export-query-results/Bitwig API MCP Query Results.md, SHA identisch zurProjektübergabe. Obsidian-Übernahme nicht verifiziert.

## TODO / nächster sinnvoller Schritt

Bereits angefragtes exakt eingefrorenes3c36Paket unabhängig rücklesen. Neuester gemeinsamer2679Kandidat braucht eigenen eindeutigenInstallationsschritt und HTTP-/Native-/Root-Abgleich. VorLifecycle echte eigeneProzessidentität erneut prüfen. Danach neueReadonlyQuery-Nachweise aufechtemHost prüfen; notwendigeMutationen nur mit autorisierten eigenen temporärenKick/Bass-Testtracks, neuerBaseline/IDs undCleanup. WeitereNullableArgument-/API-/Bindungs-/Observer-/Fehlervertragslücken gezieltbearbeiten. GesamtgoalACTIVE.
`;
await writeFile(join(root,'docs/QUERY_RESULTS_CANDIDATE_HANDOVER.md'),text);await writeFile(join(b.directory,'docs/QUERY_RESULTS_CANDIDATE_HANDOVER.md'),text);await writeFile(join(b.directory,'docs/QUERY_RESULTS_API_SIGNATURES.txt'),api);const staged=join(root,'docs/second-brain-export-query-results');await mkdir(staged,{recursive:true});const target=join(staged,'Bitwig API MCP Query Results.md');await writeFile(target,text);assert(sha(await readFile(target))===sha(text),'Wissenskopie abweichend');
const marker='<!-- query-results-candidate:start -->',end='<!-- query-results-candidate:end -->',note=`${marker}\nStand ${now}: jüngster gemeinsamer Kandidat ${b.buildId};261 Node-Tests/20 Java-Klassen/104 neueQueryChecksPASS. Öffentliche Query erhält echte null-/Array-/Objektergebnisse und false/null/true-Getterausführungsnachweise; Root-/Quell-/Parent-/Contextguards, Ergebnisbindings erst nach letzter Prüfung. sourceBindingVerified=true/resultIdentityVerified=false/mutationStateVerified=false/atomic=false, Zähler ausschließlich angeforderterGetter.69Schemas/77Beispiele unverändert,68Beschreibungen gleich/1präzisiert,SourceHash103/Syntax85/Archiv/ParitätPASS. Alte91e6Lücken lokal/live reproduziert,12beobachteteVorher-/NachherValues gleich; neuerKandidatnichtinstalliert/liveabgenommen.16aktuelleSDKReadonlyValues bestätigenNew1/stopped/8Tracks/140BPM;3c36Paketunverändert/SecondBrainnurlokalvorbereitet. Details docs/QUERY_RESULTS_CANDIDATE_HANDOVER.md; vollerAuftrag51Abschnitte/729PunkteACTIVE.\n${end}`;
for(const file of ['SPEC.md','docs/CURRENT_STATUS.md']){let t=await readFile(join(root,file),'utf8');if(t.includes(marker)){const a=t.indexOf(marker),z=t.indexOf(end,a);assert(z>=0,'OffenerMarker');t=t.slice(0,a)+note+t.slice(z+end.length);}else t+='\n\n'+note+'\n';await writeFile(join(root,file),t);}
const report={timestamp:now,status:'QUERY_RESULTS_CANDIDATE_DOCUMENTATION_STAGED_PASS',buildId:b.buildId,projectHandover:'docs/QUERY_RESULTS_CANDIDATE_HANDOVER.md',stagedSecondBrain:target,stagedSha256:sha(text),publicSignatureSha256:sha(api),baselineReproductionSha256:sha(await readFile(join(root,'docs/QUERY_RESULTS_BASELINE_REPRODUCTION.json'))),liveReadProbeSha256:sha(await readFile(join(root,'docs/QUERY_RESULTS_CURRENT_RUNTIME_READ_PROBE.json'))),vaultWriteVerified:false,frozenPackageChanged:false,candidateInstalled:false,liveCandidateVerified:false,goalComplete:false};await writeFile(join(root,'docs/QUERY_RESULTS_CANDIDATE_DOCUMENTATION_VERIFICATION.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
