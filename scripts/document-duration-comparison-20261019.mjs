// Offline evidence/documents only. Does not authorize or execute native work.
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {compareDurationBranches} from './duration-branch-comparison-20261019.mjs';
import {checkA1PreparedFiles} from './a1-native-file-checks-20261019.mjs';
const root=resolve(import.meta.dirname,'..'),read=p=>readFile(resolve(root,p),'utf8'),hash=b=>createHash('sha256').update(b).digest('hex'),sha=async p=>hash(await readFile(resolve(root,p)));
const json=async p=>JSON.parse((await read(p)).replace(/^\uFEFF/,'')),dump=(p,v)=>writeFile(resolve(root,p),JSON.stringify(v,null,2)+'\n');
const plan=await json('docs/A1_NATIVE_G0_G7_PREPARED_PLAN_20261019.json');assert.equal(plan.executable,false);assert.equal(plan.holdResolution.authorized,false);await checkA1PreparedFiles(plan);
const a1=await json('docs/A1_NATIVE_PREPARATION_VERIFIED_20261019.json');assert.equal(a1.tests.tests,73);assert.equal(a1.tests.pass,73);assert.equal(a1.sourceHashesVerified,115);assert.equal(await sha(a1.planPath),a1.planSha256);
const log=await read('docs/DURATION_BRANCH_COMPARISON_SEALED_TESTS_20261019.log');for(const line of ['# tests 35','# pass 35','# fail 0'])assert.ok(log.includes(line));
const sealPath='docs/DURATION_NEIGHBOR_NATIVE_VERIFIED_20261018.json',seal=await json(sealPath),growthPath='docs/DURATION_GROWTH_NATIVE_20261018.json';
const growthRef=seal.files.find(f=>f.path===growthPath);assert.ok(growthRef);assert.equal(await sha(growthPath),growthRef.sha256);
const growth=await json(growthPath),action=growth.actions.find(a=>a.index===24);assert.equal(action.name,'bitwig_humanize_notes');assert.equal(action.result.executed,true);assert.equal(action.result.verified,false);assert.equal(action.result.executionUnknown,false);
assert.deepEqual(action.result.neighborDifferences,[{channel:0,step:2,pitch:60,field:'duration',expected:.25,actual:.125,requestedTarget:false}]);assert.equal(seal.negativeIndependentOriginalAfterWriteNotReadDueImmediateStop,true);
const request={channel:0,step:0,pitch:60,beforeDuration:.25,afterDuration:.625};assert.equal(growth.requestedTargetDuration,.625);
const historical={formatVersion:1,request,manual:{method:'manual',state:'NOT_EXECUTED'},mcp:{method:'mcp',state:'HELD'}};
const result=compareDurationBranches(historical);assert.equal(result.status,'COMPARISON_INCOMPLETE');assert.equal(result.internalCollisionCauseProven,false);
const historicalPath='docs/DURATION_BRANCH_COMPARISON_HISTORICAL_GAP_20261019.json';await dump(historicalPath,{timestamp:new Date().toISOString(),status:'HISTORICAL_GROWTH_EFFECT_PRESERVED_COMPARISON_EVIDENCE_INCOMPLETE',historicalSource:{path:growthPath,sha256:growthRef.sha256,actionIndex:24,scope:action.args.expectedScope},knownHistoricalResult:{executed:true,verified:false,executionUnknown:false,errorCode:action.result.error.code,neighborDifferences:action.result.neighborDifferences,originalAfterWriteNotReadDueImmediateStop:true,exactOnsetsVerified:false},comparison:result,newNativeCalls:0,historicalEvidenceModified:false,missing:['Manual branch from an independently verified identical baseline','Two independent original-after snapshots for the held negative branch','Actual numerical Inspector start/end/duration readings','A new native comparison is separate work; do not reconstruct missing measurements or continue the held historical branch']});
const reportPath='docs/DURATION_BRANCH_COMPARISON_HANDOVER_20261019.md',proofPath='docs/DURATION_BRANCH_COMPARISON_OFFLINE_VERIFIED_20261019.json';
const report=`# Project

Bitwig API MCP – Auswertung des manuellen/API-Dauervergleichs und Abschluss der A1-Einstiegsprüfung.

# Date

19.10.2026. Voriger Zielturn: konkreter Fortschritt durch neue Belegerhaltung im nativen Treiber. Dessen bereits gestarteter Prüflauf ist jetzt nachweislich abgeschlossen: Handle40707 nicht mehr vorhanden, vollständiges terminales Log73/73PASS/0Fail/Cancel/Skip. Kein Neustart des verschwundenen Testhandles.

# Goal

Den historischen Nachbarnotenbefund sauber zwischen beobachtetem Hostverhalten, API-/MCP-Unterschied und unzureichender Messung unterscheiden. Native Musikproduktion und vollständiger191Toolnachweis bleiben Gesamtziel; keine Reduktion auf Testzahlen oder Offline-Dateien.

# Starting State

Installiert weiterhincc53b7. Separater vollständiger Kandidat a1dedf mit3966Tests,150Java-Testprogrammen und492Syntaxmodulen aus der vorherigen Runde unverändert und nicht installiert. Aktueller Reopen-Scope gehalten. Konkreter A1-Übergang im Chat angefragt; keine menschliche Antwort in dieser Runde. Das automatische Fortsetzungssignal ist keine neue native Zustimmung.

# Work Performed

Die A1-Prüfbelege, aktuelle Statusdateien und Second Brain zunächst von66auf den tatsächlich abgeschlossenen **73erEndlauf** aktualisiert. Sieben zusätzliche Fälle bestätigen: begrenzten zurückgegebenen Ausführungsbeleg vor Health-/Scope-Postcheck sichern; bei späterem Fehler bekannte Setter-Rückkehr erhalten; vollständigen Ergebnisbody erst nach bestätigter eigener Scopebindung protokollieren. Keine native Ausführung aus dieser Prüfung ableiten.115Entry-/SDK-Dateien und3520Kandidatenmanifestdateien erneut geprüft.

Neu scripts/duration-branch-comparison-20261019.mjs: reine Offline-Auswertung der zwei später tatsächlich zu messenden Zweige manual/mcp. Kein Transport, keine automatische Ausführung, kein neues MCP-Tool und keine Produkt-/Extensionänderung. Pro Zweig zwei identische Vor- und Nachsamples mit Projekt/Root/Build/Instanz, Track-/Clipbindung und Rasterrevision erforderlich. Beide Ausgangsinhalte und begrenzte Pitch-/Kanalabdeckung müssen gleich sein. Unterschiedliche Zielkopien und unabhängiges erhaltenes Original ausdrücklich verlangen; geänderte Scope-/Originaldaten zurückweisen.

Nur der gewünschte Dauerauftrag gilt als angeforderte Änderung. Neue/verschwundene Noten und alle sonstigen NoteOn-Felder werden im Ergebnis als unangefordert ausgewiesen. Ein MCP-Vergleich muss genau den beabsichtigten Einzel-Dauerauftrag samt bekannter Ausführung enthalten; ein manueller Vergleich genau eine dokumentierte Dauerwerteingabe. Das beweist keine tatsächliche Setteranzahl oder unabhängige Methodenherkunft: diese Flags bleiben false.

Optionale exakte Messungen akzeptieren nur tatsächlich bereitgestellte numerische Inspectorwerte mit expliziter Einheit Beats, Anfang/Ende/Dauer und Beobachtungsreferenz für jede erfasste Note. Schritt×Rastergröße, Pixelmessung und aus API-Dauer abgeleiteter Beginn werden abgewiesen. Konsistenz von Ende−Anfang und Dauer prüfen; zwischen beiden Zweigen identische präzise Vorwerte verlangen. Fehlt diese Messung, wird NOT_MEASURABLE ausgegeben. Auch konsistente Eingabewerte sind keine unabhängig bewiesene native Messherkunft; exactOnsetsVerified bleibt false.

Gleiche Ergebnisse beider Zweige heißen nur CROSS_METHOD_SUPPLIED_OUTCOMES_AGREE; abweichende Ergebnisse verlangen weitere Receiver-/Koordinaten-/Aufrufanalyse. Weder internes Kollisionsverhalten noch MCP-Ursache wird automatisch als bewiesen ausgegeben. Eine fehlende/gehaltene Vergleichshälfte bleibt COMPARISON_INCOMPLETE. Keine automatische Kompensation, Wiederholung oder neue native Erlaubnis.

# Changed Files

Neu: scripts/duration-branch-comparison-20261019.mjs, checks/duration-branch-comparison-20261019.test.mjs und zugehörige Prüf-/Berichtsdateien. Aktualisiert: scripts/document-a1-native-preparation-20261019.mjs, dessen aktuelle A1-Belege/Übergaben, Fortschritts-/Test-/Problemdateien und Second Brain. Eingefrorene Kandidaten, installierte Extension, Baselines und historische native Journale unverändert.

# Tools Used

Node26.7, reine JavaScript-Auswertung, lokale JSON-/Markdown-Dateien und vorhandene Beleg-/Hashprüfer. Kein Browser-/Computer-Use, kein Bitwig-/Hoststart, keine Installation oder Native-MCP-Anfrage in dieser Runde. Der bereits laufende Node-Testhandle wurde einmal geprüft und nach terminalem Log als beendet behandelt.

# Commands

node --test checks/duration-branch-comparison-20261019.test.mjs. Endlog DURATION_BRANCH_COMPARISON_SEALED_TESTS_20261019.log. A1-Endlauf A1_NATIVE_COMPLETE_ENTRY_FINAL_TESTS_20261019.log wurde nicht erneut gestartet.73und35sind getrennte gezielte Prüfstände, kein zusätzlicher vollständiger Produktlauf.

# Tests Performed

**35/35 neue Vergleichsfälle PASS**,0Fail/Skip/Cancel: gleiche saubere Ergebnisse, beiderseits gleiche Nachbarverkürzung, MCP-only-Abweichung ohne Ursachenvorwegnahme, nicht erreichter Zielwert, fehlende/gehaltene Zweige, verschiedene Baselines, gleiche Zielkopie wiederverwendet, nicht unabhängiges Original, widersprüchliche Doppelreads, Scope-/Instanzwechsel, geändertes Original, doppelte/fehlende Zellen, zusätzlicher oder falscher MCP-Setter, unbekannte Ausführung, fehlende/wiederholte manuelle Eingabe, verbotene persönliche Projektbezeichnung, exakte numerische Messwerte, unterschiedliche Onsets trotz gleicher Rasterwerte, abgeleitete/falsche/unvollständige Messungen und fremde Fehlercodes/-texte. Alle neuen Tests sind ausdrücklich synthetische Offline-Fälle.

Historischen echten Growth-Bericht gegen seinen unveränderten18.10Seal gehasht. Aktion24 enthält weiterhin executed=true, verified=false, executionUnknown=false und die unangeforderte Nachbardauer0.25→0.125 bei step2/pitch60/channel0. Ziel0.25→0.625. Der damalige sofortige Stopp verhinderte einen nachgelagerten unabhängigen Originalleser. Dies wird ausdrücklich nicht mit einem erfundenen Nachlauf ergänzt.

Eine getrennte Auswertung des tatsächlich vorhandenen historischen Evidenzumfangs ergibt **COMPARISON_INCOMPLETE**: manueller Zweig nicht durchgeführt, Originalnachlesung nach Negativfall fehlend, exakte Onsets nicht gemessen. NeuerGapbeleg DURATION_BRANCH_COMPARISON_HISTORICAL_GAP_20261019.json. Der bekannte Nachbareffekt bleibt bestätigt; die Ursache bleibt offen.

# Verified Working

Auswertung vollständig gelieferter Modellzweige, Unterscheidung von Raster-/Numerikvergleich, strenge Baseline-/Scope-/Originalprüfung und Verweigerung kausaler Schlussbehauptungen. A1-Treiber bewahrt bekannte Rückkehrbelege vor späterer Scopeprüfung. Originalhistorie und eingefrorene Archive bleiben unverändert. Second Brain aktualisiert und zurückgelesen.

# Not Verified

Kein tatsächlich durchgeführter manueller/API-Vergleich; keine unabhängige numerische Messherkunft; keine Kollisionsursache, keine vollständige Clip-/Dateipersistenz oder neue native Abnahme. Native Matrix bleibt19PASS_PARTIAL/172NOT_TESTED/0FULL. Keine Änderung der191bestehenden Tools oder zusätzliche nativ angenommene Funktion.

# Problems

Konkrete A1-Übergangsentscheidung weiter ausstehend. Historischer Reopen-Bereich nicht aufgelöst; nativeActionsAllowed=false. Persönliche Projekte und New1 unverändert geschützt. Für den späteren kontrollierten Vergleich fehlen die tatsächlichen frischen Branch-/Inspector-Belege. Offline-Auswertung füllt diese Lücke nicht mit simulierten Ergebnissen.

# Failed Attempts

Bei einer Textaktualisierung der Testzahl wurden versehentlich auch Ziffern innerhalb erwarteter Hash-/Buildstrings ersetzt. Der vorhandene Installationshashvergleich brach vor weiterer Dokumentaktualisierung ab. Exakte bekannte Hash-/Buildwerte wiederhergestellt und Prüfzähler gezielt aktualisiert; danach erfolgreich. Keine Dateiinstallation oder native Wirkung. Frühere30/34Vergleichstestläufe sind Teilmengen des35erEndstands und werden nicht addiert.

# Technical Discoveries

Ein identischer sichtbarer Rasterzustand kann unterschiedliche präzise Onsets verdecken. Der Vergleich benötigt daher eigenständige Anfangs-/End-/Dauermessungen und darf eine Übereinstimmung der API-Rasterfelder nicht als vollständige zeitliche Gleichheit ausgeben. Gleichzeitig ist ein Unterschied zwischen manueller und MCP-Ausführung allein kein bewiesener Implementierungsfehler; Aufrufreceiver, tatsächlich ausgeführte Setter und gleiche Voraussetzungen müssen gesondert nachgewiesen werden.

# Limitations

Die Auswertung prüft Konsistenz der gelieferten Daten, authentifiziert aber weder Screenshot-/Messherkunft noch Methodenattribution. Deshalb bleiben nativeComparisonVerified, exactOnsetsVerified, internalCollisionCauseProven, mcpImplementationCauseProven und nativeFollowupAuthorized auch bei positiven Vergleichen false. Nur begrenzte sichtbare Pitch-/Kanalabdeckung, kein atomarer vollständiger Clipzustand.

# TODO

Ausstehende konkrete Antwort zum vorbereiteten A1-Übergang übernehmen; ohne Antwort nicht installieren oder den gehaltenen Scope bereinigen. Bei gültiger Zustimmung den existierenden Plan samt115Quellen/3520Manifestdateien erneut prüfen und den dokumentierten G0→Marker→Save-Ablauf ausführen. Die neue Vergleichsauswertung ist ausdrücklich kein Teil dieser begrenzten A1-Schreibfreigabe.

Für den eigenständigen späteren Dauervergleich frische unbelastete Zielkopien, bekannte deterministische Daueränderung, Original-/Nachbar-Doppelreads und tatsächliche numerische Inspectorwerte erfassen; keine alten UNKNOWN-Writes wiederholen. Bereits bestätigten Nachbarschutz nicht erneut als fehlende Reparatur implementieren. Ergänzender Arranger-UI-Weg ist dokumentiert und bleibt noch auszuführen; kein Import als Ersatz.

# Recommended Next Steps

Weiter unabhängig am Produktionsworkflow arbeiten, während der konkrete A1-Entscheid aussteht. Bestehende ausführbare Übergabe: A1_NATIVE_TRANSITION_HANDOVER_20261019.md; neue Vergleichslogik als gemeinsame Auswertung für den späteren tatsächlichen manuellen/API-Vergleich verwenden. Gesamtziel bleibt aktiv.
`;
await writeFile(resolve(root,reportPath),report);
const sources=['scripts/duration-branch-comparison-20261019.mjs','checks/duration-branch-comparison-20261019.test.mjs','scripts/document-duration-comparison-20261019.mjs','docs/DURATION_BRANCH_COMPARISON_SEALED_TESTS_20261019.log',historicalPath,reportPath,'docs/A1_NATIVE_PREPARATION_VERIFIED_20261019.json','docs/A1_NATIVE_COMPLETE_ENTRY_FINAL_TESTS_20261019.log',growthPath,sealPath];
await dump(proofPath,{timestamp:new Date().toISOString(),status:'DURATION_COMPARISON_ANALYZER_IMPLEMENTED_TARGETED_OFFLINE_TESTS_PASSED',nodeTests:35,nodePass:35,nodeFail:0,priorA1EntryTestsCompleted:73,priorA1EntryTestsRepeated:0,endedExecHandle:40707,execHandleMissingNow:true,completeTerminalLogVerified:true,
 sources:await Promise.all(sources.map(async path=>({path,sha256:await sha(path)}))),historicalComparisonStatus:result.status,historicalDurationResultPreserved:{executed:true,verified:false,executionUnknown:false},manualNativeBranchExecuted:false,newNativeRpc:0,fullBuilds:0,bitwigStartsOrStops:0,nativeHostActions:0,extensionSwaps:0,comparisonToolRegistered:false,nativeComparisonVerified:false,internalCollisionCauseProven:false,exactOnsetsVerified:false,nativeActionsAllowed:false,currentScopeHeld:true,pendingA1Decision:true,fullGoalComplete:false});
const start='<!-- project-save-staged-current:start -->',end='<!-- project-save-staged-current:end -->';
const block=`${start}
## Aktuell: A1-Einstieg geprüft, Dauervergleich offline auswertbar

19.10.: Ausstehender A1-Übergang weiterhin NICHT freigegeben; Reopen-Scope gehalten. Bereits gestarteter gezielter Endlauf nach terminalem73/73PASS-Log beendet, kein Testjob zu übernehmen. Neue reine Vergleichsauswertung für manuelle/MCP-Dauerbearbeitung implementiert:35/35synthetische Fälle PASS. Identische unabhängige Baselines, Originalerhalt, vollständige sichtbare Nachbaränderungen und numerische Inspectorwerte getrennt prüfen. Historischer Growth-Bericht hashgleich; tatsächlicher manueller/API-Vergleich und Kollisionsursache weiterhin nicht belegt. Kein nativer RPC, kein Vollbuild/Extensionwechsel oder Host-/Bitwigstart/-stopp in dieser Runde. Kandidata1dedf und installiertescc53b7 unverändert. Gesamtziel aktiv.

[Aktuelle Übergabe und Messgrenzen](${resolve(root,reportPath).replaceAll('\\','/')}); [Offline-Prüfbelege](${resolve(root,proofPath).replaceAll('\\','/')}); [vorbereiteter nativer Anschluss](${resolve(root,'docs/A1_NATIVE_TRANSITION_HANDOVER_20261019.md').replaceAll('\\','/')}). Keine neue native Freigabe durch dieses Ergebnis.
${end}`;
function update(t){const a=t.indexOf(start),b=t.indexOf(end);if(a>=0&&b>=a)t=t.slice(0,a)+t.slice(b+end.length);const n=t.indexOf('\n');return t.slice(0,n+1)+'\n'+block+'\n'+t.slice(n+1);}
const checkpointPath='docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json',checkpoint=await json(checkpointPath),affected=['HANDOVER.md','PROGRESS.md','TEST_RESULTS.md','BUG_CLUSTER_BACKLOG.md','BITWIG_API_LIMITATIONS.md','docs/G2_G4_G5_GROUP_HANDOVER_20261018.md',...checkpoint.secondBrainPendingDocuments.map(f=>f.path)];
for(const path of affected)await writeFile(resolve(root,path),update(await read(path)));
const brain='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP - Native Produktion cc53b7 2026-10-19.md',text=update(await readFile(brain,'utf8'));await writeFile(brain,text);assert.equal(await readFile(brain,'utf8'),text);
const brainProof='docs/DURATION_COMPARISON_SECOND_BRAIN_SYNC_20261019.json';await dump(brainProof,{timestamp:new Date().toISOString(),durationComparisonAnalysisSynced:true,note:brain,sha256:await sha(brain),allHistoricalPendingExportsSynced:false,securityOrAclChanges:0});
for(const path of [checkpointPath,'docs/NATIVE_CONDITIONAL_RELEASE_PREFLIGHT_20261018.json']){const c=await json(path);assert.equal(c.currentScopeHeld,true);assert.equal(c.nativeActionsAllowed,false);c.timestamp=new Date().toISOString();c.latestDurationComparisonDevelopment={path:proofPath,sha256:await sha(proofPath),findings:reportPath,findingsSha256:await sha(reportPath),tests:35,nativeComparisonVerified:false};c.latestOfflineSecondBrain={path:brainProof,sha256:await sha(brainProof),currentPreparationSynced:true};c.currentIndependentTestJob={running:false,lastCompletedSuite:'A1_NATIVE_COMPLETE_ENTRY_FINAL_TESTS_20261019.log',lastCompletedTests:73,remainingHandle:null};c.documents=await Promise.all(c.documents.map(async f=>({...f,sha256:await sha(f.path)})));c.secondBrainPendingDocuments=await Promise.all(c.secondBrainPendingDocuments.map(async f=>({...f,sha256:await sha(f.path)})));c.handoverSha256=await sha('docs/G2_G4_G5_GROUP_HANDOVER_20261018.md');await dump(path,c);}
console.log(JSON.stringify({status:'DURATION_COMPARISON_OFFLINE_DEVELOPMENT_DOCUMENTED',tests:35,priorA1TestsCompleted:73,brainSynced:true,nativeComparisonVerified:false,currentNativeScopeHeld:true,fullGoalComplete:false}));
