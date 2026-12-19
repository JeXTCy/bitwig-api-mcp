// Files/documentation only; never contact native hosts or grant authority.
import {readFile,writeFile,readdir} from 'node:fs/promises';
import {resolve,relative} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {checkA1PreparedFiles} from './a1-native-file-checks-20261019.mjs';
const root=resolve(import.meta.dirname,'..'),read=p=>readFile(resolve(root,p),'utf8'),json=async p=>JSON.parse((await read(p)).replace(/^\uFEFF/,''));
const sha=async p=>createHash('sha256').update(await readFile(resolve(root,p))).digest('hex'),dump=(p,v)=>writeFile(resolve(root,p),JSON.stringify(v,null,2)+'\n');
const plan=await json('docs/A1_NATIVE_G0_G7_PREPARED_PLAN_20261019.json');assert.equal(plan.executable,false);assert.equal(plan.holdResolution.authorized,false);await checkA1PreparedFiles(plan);
const baseline=await json('docs/NOTE_READ_FAILURE_BASELINE_SEALED_FIXTURES_20261019.json'),fixed=await json('docs/NOTE_READ_FAILURE_FIXED_SEALED_FIXTURES_20261019.json');
assert.equal(baseline.checks,41);assert.equal(fixed.checks,47);assert.equal(baseline.cases.length,7);assert.equal(fixed.cases.length,8);
for(const c of fixed.cases){assert.equal(c.result.executed,c.label==='navigation-then-getter-failure');assert.equal(c.result.guardExecutionUnknown,c.label!=='arranger-positive-still-partial');}
const log=await read('docs/NOTE_READ_FAILURE_SDK_SEALED_TESTS_20261019.log');for(const line of ['tests 16','pass 16','fail 0','skipped 0','cancelled 0'])assert.ok(log.includes(line));
const baseSource='builds/project-save-integration-workspace-20261019/extension/src/main/java/de/jextcy/bitwigmcp/NoteGridScopes.java',ccSource='release-candidates/note-preflight-evidence-20261010/extension/src/main/java/de/jextcy/bitwigmcp/NoteGridScopes.java';
assert.equal(await sha(baseSource),'6468eb99ea1a00951e0e89658aa4988ff7a5ce838da533918532e9abd1e0afe7');assert.equal(await sha(ccSource),await sha(baseSource));
const reportPath='docs/NOTE_READ_FAILURE_HANDOVER_20261019.md',proofPath='docs/NOTE_READ_FAILURE_OFFLINE_VERIFIED_20261019.json';
const report=`# Project

Bitwig API MCP – Fehlerbehandlung des vorhandenen Notenlesers.

# Date

19.10.2026. Unabhängige Offlineentwicklung während der ausstehenden konkreten A1-Übergangsentscheidung. Langfristiges Ziel weiterhin aktiv.

# Goal

Den vorhandenen Arranger-Notenleser korrekt einordnen und einen konkret reproduzierten Fehler seiner Getter-Ausnahmebehandlung reparieren. Direkte native Produktion bleibt das Ziel; weder Modelltests noch UI-Workflowbeschreibung ersetzen ihre native Abnahme.

# Starting State

cc53b7 installiert; sein alter Reopen-Bereich nach historischem UNKNOWN weiterhin gehalten. A1-Kandidat a1dedf ist mit3966/3966Node-Tests und150Java-Testprogrammen vollständig offline gebaut, aber nicht installiert. Seine konkrete begrenzte Übergangsfrage bleibt unbeantwortet. Kein neuer nativer Zugriff in dieser Runde.

Quellabgleich bestätigt: bitwig_get_notes(cursor=arranger) ist bereits implementiert. Die öffentliche API liefert nur Samples des beweglichen Arranger-Auswahlcursors; matching samples schließen einen Wechsel zwischen inhaltlich gleichen Clips nicht aus. Deshalb verified=false, clipIdentityVerified=false und notesReadbackVerified=false. Kein neuer doppelter Leser implementiert. Der frühere Satz im Bericht ARRANGER_SUPPORTED_UI_WORKFLOW_20261019.md, ein Arranger-Notenleser fehle insgesamt, war falsch. Der ursprüngliche versiegelte Bericht bleibt hashgleich erhalten; ARRANGER_SUPPORTED_UI_WORKFLOW_RECHECK_20261019.md korrigiert ihn ausdrücklich. Es fehlt die unabhängig stabile Clipadresse, nicht jeder Leser.

# Work Performed

Ein echter Kontrollflussfehler ist offline über den tatsächlichen Extension.execute-/Pending-Pfad reproduziert: Eine Exception aus getStep oder isIsSelected erzeugt READBACK_FAILED, executed=false, aber keinen Guard-UNKNOWN-Beleg. Der vorhandene Node-Service lässt deshalb einen anschließenden nativen Leseauftrag passieren. Separat kann die interne Readback-Instanz nach dieser terminalen Ausnahme erneut Getter ausführen. Eine fremde IllegalArgumentException des Root-Getters wird zudem wie ein lokaler Kontextverlust behandelt.

Isolierte Korrektur in drafts/note-read-failure-20261019/NoteGridScopes.java, vier exakte Ersetzungen durch scripts/prepare-note-read-failure-overlay-20261019.mjs: Nach readFailure keine erneute observe-/sameContext-Gettersequenz; fremde Root-Getterausnahme als readFailure erkennen; guardExecutionUnknown=true und noAutomaticRetry=true ausgeben. Bekannte Navigation bleibt executed=true, reiner Leser bleibt executed=false und executionUnknown=false. Getter-Unsicherheit ist ein eigener Sachverhalt. nativeCallEvidence.available=false und preciseGetterEntryCountAvailable=false bewahren die tatsächliche Instrumentierungsgrenze.

Die Sourceklasse ist in cc53b7 und A1 bytegleich. Der Fehler ist damit im vorhandenen Code bestätigt, nicht als tatsächlich aufgetretene neue Bitwig-Störung behauptet. Kein Beweis für die Ursache des historischen Nachbarnoteneffekts; diese Untersuchung bleibt getrennt.

# Changed Files

Neue isolierte Java-Klasse/Testfixture unter drafts/note-read-failure-20261019, Overlaygenerator, öffentlicher SDK-Test, Prüf-/Berichtsdateien und dieser Dokumentationsgenerator. .gitignore schließt beide erzeugten Java-Classverzeichnisse aus. Bestehende Kandidaten-/Produktquellen, Archive, native Journale und TEST-Dateien unverändert. Der Patch ist weder integriert noch paketiert oder installiert; für die nächste gebündelte Fehlerkorrektur vorbereitet.

# Tools Used

Lokale API25-Interfaces, vorhandene Java-Dispatcher-/Fixtureklassen, Dragonwell21 javac/java, Node26.7, tatsächlicher MCP-SDK mit InMemoryTransport sowie createMcp/createService aus dem versiegelten A1-Kandidaten. Netzverbindung, Listener, Provider und Subprozessversuche innerhalb der SDK-Prüfungen durch vorhandene Offlineguards verboten. Java startet nur die benannte Offline-Testmain; der dabei erzeugte Socket wird nicht verbunden.

# Commands

node scripts/prepare-note-read-failure-overlay-20261019.mjs

javac -proc:none --release 21 mit dem unveränderten classpath aus builds/project-save-integration-workspace-20261019/docs/project-save-test-runtime.json, Ziel checks/note-read-failure-fixed-20261019. Diese Klassen müssen beim Java-Start vor dem bisherigen classpath stehen. Kein kompletter Build nötig.

node --test checks/note-read-failure-sdk-20261019.test.mjs

node scripts/check-note-read-failure-final-20261019.mjs

# Tests Performed

Tatsächlicher Java-Dispatcher und seine Readback-Klasse mit öffentlichen Interface-Fixtures: Ausgangsfehler41Assertions/7Fälle bestätigt; korrigierter Zustand47Assertions/8Fälle bestanden. Selection und Arranger, getStep-/Selected-Exceptions, vorher bekannte Navigation, Konstruktor-/Root-Ausnahme einschließlich fremder IllegalArgumentException, keine weiteren Getter nach terminalem Fehler sowie unverändert schwacher positiver Arranger-Nachweis. Konstruktor-/Root- und Wiederholungsprüfungen verwenden die Readback-Klasse direkt; die übrigen Ergebnisfixtures durchlaufen den tatsächlichen Extension.execute-/Pending-Pfad.

Vorhandene NoteGridScopesTest und NoteCellsTest gegen die neue Klasse ausgeführt: beide PASS, NoteCellsTest114Assertions. Kein live Bitwig. Anschließend16/16öffentliche SDK-Fälle PASS,0Fail/Skip/Cancel. Der SDK verarbeitet die serialisierten tatsächlichen Java-Fixture-Ergebnisse, nicht einen echten Bitwig-Prozess und nicht einen verbundenen Java-Controller. Prüft alte fehlende Quarantäne, neue gemeinsame Service-Quarantäne vor Folgedispatch, erhaltene Navigation, Root-Exceptions, erlaubte unabhängige Leseprüfung nach konsistenten Arranger-Samples, Schemaablehnung ohne Dispatch sowie fehlende Freigabe durch Reconnect/neuen Service.

Die früheren32/37Java-Assertions und12SDK-Fälle sind Teilmengen, nicht zusätzlich addieren.3966Produkt- und73A1-Einstiegstests wurden nicht erneut ausgeführt. Die gezielten Prüfungen bestätigen keine neue vollständige Releasefreigabe.

# Verified Working

Offline: tatsächliche Java-Fehlerantwort und erneute Getter im Ausgangscode reproduziert; staged Klasse verhindert erneute Getter und löst über den vorhandenen öffentlichen MCP-Weg die gemeinsame Quarantäne aus. Bekannte Ausführung und Getter-Unsicherheit werden getrennt bewahrt. Bestehende Arranger-Samples erhalten keine erfundene stabile Identität.

# Not Verified

Patch nicht nativ geladen, nicht vollständig paketiert oder live abgenommen. Kein neuer Track-, Clip-, Note-, Marker-, Arranger-, Save- oder Reopen-Erfolg. Native Matrix unverändert19PASS_PARTIAL/172NOT_TESTED/0FULL bei191Tools. Manuelle/API-Dauervergleichshälfte, genaue historische Onsets, Kollisionsursache und vollständige Persistenz weiterhin offen.

# Problems

Alter Reopen-Bereich bleibt gesperrt. Ausstehende konkrete A1-Entscheidung darf nicht aus einer automatischen Fortsetzung oder dem Dateistatus abgeleitet werden. Native Aktion, Cleanup, Restart und Kandidatenwechsel in dieser Runde unterblieben. New1/persönliche Projekte vollständig geschützt.

# Failed Attempts

Die anfangs erwogene Ergänzung eines Arranger-Lesers war nach Quellabgleich unnötig; vorhandene Implementierung und Tests weiterverwendet. Statt eines spekulativen Doppelbaus den belegten Ausnahmefehler korrigiert. Alter versiegelter Arranger-Bericht wurde nach der Korrektur hashgenau erhalten und durch einen ausdrücklich korrigierten Bericht ergänzt, damit frühere Belegketten gültig bleiben.

# Technical Discoveries

Ein reiner API-Leseauftrag mit executed=false kann trotzdem eine unklare Getter-/Scopeprüfung hinterlassen. Nur success=false reicht im vorhandenen Service nicht zum Sperren aller Folgeaufrufe. guardExecutionUnknown ist dafür der bereits unterstützte Eingang. Das ergänzt die Ausführungsinformation, statt eine nicht erfolgte Mutation zu erfinden.

# Limitations

Fixtures prüfen vorgegebene öffentliche Interface-Effekte und den echten vorhandenen Kontrollfluss, nicht das Laufzeitverhalten der DAW. Der Patch erweitert keine API-Aufrufzählung, globale Notenkoordinaten, stabile Arranger-IDs oder Dateipersistenz. Er ändert keine Freigaben. Generischer STALE_TARGET und andere nicht hier untersuchte Fehlerpfade bleiben im bisherigen Umfang.

# TODO

Diese isolierte Klasse mit der nächsten bestätigten Fehlergruppe integrieren und erst dann einmal gemeinsam bauen/prüfen. Den bereits eingefrorenen A1-Kandidaten nicht stillschweigend ersetzen; seine bisherige begrenzte Save-Abnahme bleibt ein eigener Stand. Nach tatsächlicher A1-Entscheidung den bestehenden kontrollierten Ablauf und frische UI-/Build-/Instanz-/Projekt-/Rootprüfungen verwenden. Den historischen UNKNOWN-Bereich niemals als aktuellen Testreceiver wiederverwenden.

# Recommended Next Steps

Weiter unabhängige Produktfehler bündeln. Nach tatsächlicher, gültiger Entscheidung A1-G0→ein Marker→ein Save entsprechend dem vorhandenen Plan; neue Getter-Korrektur getrennt und ehrlich als noch nicht integrierten Patch führen. Langfristiges191-Tool-Ziel nicht abgeschlossen.
`;
await writeFile(resolve(root,reportPath),report);
const paths=['scripts/prepare-note-read-failure-overlay-20261019.mjs','scripts/document-note-read-failure-20261019.mjs','scripts/check-note-read-failure-final-20261019.mjs','drafts/note-read-failure-20261019/NoteGridScopes.java','drafts/note-read-failure-20261019/NoteReadFailureTest.java','checks/note-read-failure-sdk-20261019.test.mjs','docs/NOTE_READ_FAILURE_BASELINE_SEALED_FIXTURES_20261019.json','docs/NOTE_READ_FAILURE_FIXED_SEALED_FIXTURES_20261019.json','docs/NOTE_READ_FAILURE_SDK_SEALED_TESTS_20261019.log',baseSource,ccSource,reportPath,'docs/ARRANGER_SUPPORTED_UI_WORKFLOW_RECHECK_20261019.md','.gitignore'];
async function classes(dir){const rows=[];for(const f of await readdir(resolve(root,dir),{withFileTypes:true})){const path=dir+'/'+f.name;if(f.isDirectory())rows.push(...await classes(path));else if(f.name.endsWith('.class'))rows.push({path,sha256:await sha(path)});}return rows;}
await dump(proofPath,{timestamp:new Date().toISOString(),status:'NOTE_GRID_GETTER_FAILURE_REPRODUCED_AND_STAGED_FIX_TARGETED_OFFLINE_VERIFIED',sources:await Promise.all(paths.map(async path=>({path,sha256:await sha(path)}))),classes:await classes('checks/note-read-failure-fixed-20261019'),javaBaseline:{assertions:41,cases:7},javaFixed:{assertions:47,cases:8},existingJavaRegressions:{NoteGridScopesTest:'PASS',NoteCellsTest:'PASS',NoteCellsTestAssertions:114},sdkTests:16,sdkPass:16,sdkFail:0,sdkTransport:'in_memory_no_network_with_serialized_actual_java_dispatcher_fixture_receipts',frozenProductSourceSharedSha256:await sha(baseSource),patchIntegrated:false,patchPackaged:false,patchInstalled:false,patchNativeVerified:false,newNativeRpc:0,uiInputs:0,fullBuilds:0,bitwigStartsOrStops:0,nativeHostActions:0,extensionSwaps:0,arrangerReaderAlreadyExists:true,arrangerStableIdentityVerified:false,historicalDurationCauseProven:false,nativeActionsAllowed:false,currentScopeHeld:true,pendingA1Decision:true,fullGoalComplete:false});
const start='<!-- project-save-staged-current:start -->',end='<!-- project-save-staged-current:end -->';
const block=`${start}
## Aktuell: Notenleser-Ausnahmefehler offline reproduziert und isoliert korrigiert

19.10.: Die tatsächliche Java-Fehlerantwort eines reinen Notenlesers sperrte Folgeaufrufe nicht; intern konnte nach terminaler Getter-Ausnahme erneut gelesen werden. Staged Korrektur verhindert weitere Getter und liefert getrennte Guard-Unsicherheit.47Java-Assertions/8Fälle sowie16SDK-Fälle PASS; vorhandene Raster-/Zellregressionen PASS (Zelltest114Assertions). Patch nicht integriert, paketiert, installiert oder nativ geprüft. Kein Vollbuild, Restart, Extensionwechsel oder nativer RPC. Arranger-Notenleser bereits vorhanden, aber ausdrücklich ohne stabile Clipidentität; frühere gegenteilige Formulierung korrigiert. Installiertescc53b7 und eingefrorenesa1dedf unverändert. Alter Reopen-Scope gehalten; konkrete A1-Entscheidung weiterhin ausstehend. Gesamtziel aktiv.

[Aktuelle Übergabe](${resolve(root,reportPath).replaceAll('\\','/')}); [Prüfbeleg](${resolve(root,proofPath).replaceAll('\\','/')}); [korrigierter Arranger-Workflow](${resolve(root,'docs/ARRANGER_SUPPORTED_UI_WORKFLOW_RECHECK_20261019.md').replaceAll('\\','/')}). Keine neue native Freigabe durch diese Offline-Ergebnisse.
${end}`;
function update(t){const a=t.indexOf(start),b=t.indexOf(end);if(a>=0&&b>=a)t=t.slice(0,a)+t.slice(b+end.length);const n=t.indexOf('\n');return t.slice(0,n+1)+'\n'+block+'\n'+t.slice(n+1);}
const checkpointPath='docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json',checkpoint=await json(checkpointPath),affected=['HANDOVER.md','PROGRESS.md','TEST_RESULTS.md','BUG_CLUSTER_BACKLOG.md','BITWIG_API_LIMITATIONS.md','docs/G2_G4_G5_GROUP_HANDOVER_20261018.md',...checkpoint.secondBrainPendingDocuments.map(f=>f.path)];
for(const path of affected)await writeFile(resolve(root,path),update(await read(path)));
const brain='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP - Native Produktion cc53b7 2026-10-19.md';const text=update(await readFile(brain,'utf8'));await writeFile(brain,text);assert.equal(await readFile(brain,'utf8'),text);
const brainProof='docs/NOTE_READ_FAILURE_SECOND_BRAIN_SYNC_20261019.json';await dump(brainProof,{timestamp:new Date().toISOString(),note:brain,sha256:await sha(brain),noteReadFailureDevelopmentSynced:true,allHistoricalPendingExportsSynced:false,securityOrAclChanges:0});
for(const path of [checkpointPath,'docs/NATIVE_CONDITIONAL_RELEASE_PREFLIGHT_20261018.json']){const c=await json(path);assert.equal(c.currentScopeHeld,true);assert.equal(c.nativeActionsAllowed,false);c.timestamp=new Date().toISOString();c.latestNoteReadFailureDevelopment={path:proofPath,sha256:await sha(proofPath),findings:reportPath,findingsSha256:await sha(reportPath),sdkTests:16,javaAssertions:47,integrated:false,nativeVerified:false};c.latestOfflineSecondBrain={path:brainProof,sha256:await sha(brainProof),currentPreparationSynced:true};c.currentIndependentTestJob={running:false,lastCompletedSuite:'NOTE_READ_FAILURE_SDK_SEALED_TESTS_20261019.log',lastCompletedTests:16,remainingHandle:null};c.documents=await Promise.all(c.documents.map(async f=>({...f,sha256:await sha(f.path)})));c.secondBrainPendingDocuments=await Promise.all(c.secondBrainPendingDocuments.map(async f=>({...f,sha256:await sha(f.path)})));c.handoverSha256=await sha('docs/G2_G4_G5_GROUP_HANDOVER_20261018.md');await dump(path,c);}
console.log(JSON.stringify({status:'NOTE_READ_FAILURE_OFFLINE_FIX_DOCUMENTED',sdkTests:16,javaAssertions:47,brainSynced:true,patchIntegrated:false,currentNativeScopeHeld:true,fullGoalComplete:false}));
