// Pure file evidence/docs/Second Brain work. No network or app/process control.
import assert from 'node:assert/strict';
import {readFile,writeFile,readdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=fileURLToPath(new URL('../',import.meta.url)),read=p=>readFile(resolve(root,p),'utf8');
const hash=b=>createHash('sha256').update(b).digest('hex'),sha=async p=>hash(await readFile(resolve(root,p)));
const json=async p=>JSON.parse((await read(p)).replace(/^\uFEFF/,'')),dump=(p,v)=>writeFile(resolve(root,p),JSON.stringify(v,null,2)+'\n');
const old=await json('docs/PROJECT_SAVE_STAGED_COMPONENTS_OFFLINE_VERIFIED_20261019.json');
for(const s of [...old.sources,...old.stagedClassFiles])assert.equal(await sha(s.path),s.sha256,'Historical component proof changed: '+s.path);
const native=await json('docs/CC53B7_NATIVE_PRODUCTION_WAVE_20261019.json');
assert.equal(await sha(native.ownTestFile),native.ownTestFileSha256);for(const j of native.journals)assert.equal(await sha(j.path),j.sha256);
const installed='C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension';
assert.equal(await sha(installed),'2c075c66dc0b3d75942371c7a2aaf93a8a080426c2b99de397dc78cfa8ba896b');
const fileCheck=await json('docs/PROJECT_SAVE_DISPATCHER_PRODUCT_UNCHANGED_20261019.json');assert.equal(fileCheck.currentProductFilesVerified,409);assert.equal(fileCheck.frozenManifestFilesVerified,793);
const java=await json('docs/PROJECT_SAVE_DISPATCHER_SDK_FINAL_FIXTURES_20261019.json'),component=await json('docs/PROJECT_SAVE_DISPATCHER_COMPONENT_REGRESSION_20261019.json');assert.equal(java.cases,14);assert.equal(java.checks,78);assert.equal(component.cases,42);assert.equal(component.checks,138);
const log=await read('docs/PROJECT_SAVE_DISPATCHER_SDK_FINAL_TESTS_WITH_STDIO_20261019.log');for(const line of ['# tests 53','# pass 53','# fail 0'])assert.ok(log.includes(line));
const classDirectory='checks/project-save-dispatcher-integration-20261019/de/jextcy/bitwigmcp';
const classFiles=(await readdir(resolve(root,classDirectory))).filter(p=>p.endsWith('.class')).sort().map(p=>classDirectory+'/'+p);
const sourcePaths=[
 'drafts/project-save-integration-20261019/overlay/Extension.java','drafts/project-save-integration-20261019/ProjectSaveDispatcher.java','drafts/project-save-integration-20261019/ProjectSaveDispatcherTest.java','drafts/project-save-integration-20261019/ProjectSaveStdioFixture.java',
 'drafts/project-save-integration-20261019/project-save-mcp.mjs','drafts/project-save-integration-20261019/README.md','drafts/project-save-20261019/ProjectSaveObservation.java','drafts/project-save-20261019/ProjectSaveObservationTest.java','drafts/project-save-20261019/project-save-observer.mjs',
 'checks/project-save-dispatcher-sdk-20261019.test.mjs','scripts/prepare-project-save-dispatcher-overlay-20261019.mjs','scripts/document-project-save-integration-20261019.mjs','scripts/check-project-save-integration-20261019.mjs',
 'release-candidates/note-preflight-evidence-20261010/extension/src/main/java/de/jextcy/bitwigmcp/Extension.java',
 ...['CommandEvidenceTest.java','TransportNavigationTest.java','TransportAutomationTest.java'].map(p=>'release-candidates/note-preflight-evidence-20261010/extension/src/test/java/de/jextcy/bitwigmcp/'+p),
 'docs/PROJECT_SAVE_DISPATCHER_SDK_FINAL_FIXTURES_20261019.json','docs/PROJECT_SAVE_DISPATCHER_COMPONENT_REGRESSION_20261019.json','docs/PROJECT_SAVE_DISPATCHER_SDK_FINAL_TESTS_WITH_STDIO_20261019.log',
 'docs/PROJECT_SAVE_DISPATCHER_COMMAND_EVIDENCE_REGRESSION_20261019.log','docs/PROJECT_SAVE_DISPATCHER_TRANSPORT_REGRESSION_20261019.log','docs/PROJECT_SAVE_DISPATCHER_PRODUCT_UNCHANGED_20261019.json'];
const entries=async paths=>Promise.all(paths.map(async path=>({path,sha256:await sha(path)})));
const proofPath='docs/PROJECT_SAVE_DISPATCHER_SDK_OFFLINE_VERIFIED_20261019.json',reportPath='docs/PROJECT_SAVE_DISPATCHER_SDK_INTEGRATION_20261019.md';
await dump(proofPath,{timestamp:new Date().toISOString(),status:'ISOLATED_REAL_DISPATCHER_AND_PUBLIC_SDK_STDIO_CHAIN_TESTED_OFFLINE',fullGoalComplete:false,
  product:{buildId:fileCheck.buildId,tools:191,changedProductFiles:0,registeredNewTools:0,packaged:false,installed:false,fullProductBuilds:0,currentNativeScopeHeld:true},
  java:{isolatedSourcesCompiled:6,additionalExistingRegressionSourcesCompiled:3,dispatcherCases:14,dispatcherAssertions:78,componentCases:42,componentAssertions:138,commandEvidenceAssertions:33,transportNavigationAssertions:128,transportNavigationReceipts:38,release:21},
  node:{tests:53,pass:53,fail:0,newSdkCases:28,existingCoordinatorCases:25,completeSdkToJavaStdioCasesIncluded:2,unexpectedNetworkListenerOrProviderAttempts:0,explicitOfflineJavaChildProcesses:2},
  admission:{trustedHostOnlyIssuer:true,publicGrantTool:false,publicArbitraryPath:false,publicArbitraryAction:false,oneUse:true,maxLifetimeMs:30000,boundedReplayEntries:64,cryptographicAuthorization:false,independentActiveFilenameFromJava:false},
  observations:{specializedPendingDeadline:true,outerMutationReceiptPreserved:true,connectionLossStopsCurrentSaveTick:true,pumpExceptionPreservesKnownActionAndHold:true,separateGuardAndTargetUnknown:true,noPostFileReadAfterUnknown:true},
  limits:{nativeBitwigCalls:0,realProjectWrites:0,bitwigStarts:0,hostStarts:0,hostStops:0,extensionSwaps:0,mcpSaveVerified:false,activeFileAssociationVerified:false,projectContentVerified:false,reopenVerified:false,httpTransportTested:false},
  priorFullProductTestsNotRepeated:3952,priorNativeMatrix:{PASS_PARTIAL:19,NOT_TESTED:172,FULL:0},
  historicalComponentEvidenceVerified:true,installedExtensionUnchanged:true,ownSavedProjectUnchanged:true,historicalUnknownJournalsVerified:native.journals.length,
  sources:await entries(sourcePaths),classes:await entries(classFiles),
  failedAttempts:['Initial pump-disconnect regression observed two unrelated getter reads in same tick; specialized path now terminates that tick before generic observers.','Initial existing-test compilation omitted TransportAutomationTest fixture dependency; included that unchanged test helper and compiled successfully.'],
  nextStep:'Prepare complete separate release candidate and product/HTTP integration; no installation or native continuation before safe resolution of held Reopen scope.'});
const report=`# Projekt-Save: Dispatcher und MCP-SDK integriert geprüft

19.10.2026. Fortsetzung des gespeicherten Komponentenstands; Gesamtziel bleibt aktiv. **Kein natives RPC, kein Bitwig-/Hoststart oder -stopp, kein Extensionwechsel und keine echte Projektänderung in dieser Runde.** Reopen-UNKNOWN bleibt gehalten; persönliche Projekte unangetastet.

## Implementiert

Isoliertes Overlay des unveränderten produktiven Extension.java mit fünf exakt geprüften Quellankern. Ein dedizierter ProjectSaveDispatcher verbindet vorhandene öffentliche Save-/Getteroperation, Controller-Pending, Deadline, Mutation-Frame und Verbindungsbindung. Der generische Actionhandler und seine Quarantäne bleiben unverändert. Sechs isolierte Quellen gegen den exakten eingefrorenen cc53b7-JAR/API25 kompiliert, kein voller Produktbuild und kein neues Installationsarchiv.

Die tatsächliche Dispatcherprüfung zeigte drei nötige Integrationskorrekturen: generischer4Sekunden-Pending-Timeout passt nicht zur eigenen begrenzten Save-Beobachtung; äußere Antwort muss genau den Save-Mutation-Frame behalten; Verbindungsabbruch und Fehler im restlichen Pump müssen Save halten und bekannte Setter-Rückkehr erhalten. Ein erster Disconnecttest beobachtete zwei weitere Getter im selben Tick. Spezialisierter Pfad beendet diesen Tick jetzt sofort vor generischen Beobachtern. Spätere normale Controller-Ereignisbeobachtung wird dadurch nicht als neuer Saveversuch behandelt; die gehaltene Savebindung lässt keine neuen Save-/Stateoperationen zu.

Hostseitig existiert eine ausschließlich intern aufrufbare Zulassungsregistrierung. Sie prüft den vorhandenen frischen G0-UI-Witness, die eigene kanonische Datei samt Hash, Root/Build/Instanz und Verbindungsgeneration. Der Client erhält ausschließlich eine opake einmalige Zulassung, maximal30Sekunden gültig, begrenzter Replaybestand64. Keine öffentliche Grant-, Pfad-, Save-As-, freie Action- oder Cleanup-Funktion. Im isolierten SDK registrierter Name: bitwig_observe_assigned_project_save. Das ist **kein neuer192.Tool im laufenden Produkt**.

Der private Bridgekanal vertraut dem Host gemäß bestehender Architektur. Admission ist eine Hostbehauptung nach dessen Prüfungen, keine kryptografische Benutzerautorisierung und kein von Java selbst gelesener Dateipfad. Alle tatsächlichen UI-/Dateizulassungen dieser Runde sind ausdrücklich synthetische Testfixtures. Keine reale native Zulassung wurde ausgestellt. Ein Caller-confirm kann sie nicht ersetzen.

Journale reservieren vor Dispatch. Unklare private Zulassung hält den Bereich, bestätigt aber0Saveaufrufe; ein unklarer tatsächlich angefragter Save bleibt Target-UNKNOWN. Identitätswechsel verhindern spätere Datei-Leser. Kein Retry/Undo/Reset/Cleanup. Bekannte Save-Rückkehr wird auch bei späterem Getter-/Dateifehler nicht in unbekannte Ausführung umetikettiert.

## Tatsächlich geprüft

- 14 Java-Dispatcherfälle/78 Assertions über Extension.execute und echte Pending-/Pump-Logik, öffentliche API-Proxys. Verbindungswechsel, Scopewechsel, Replay, Save As, Getter-/Action-UNKNOWN, Transportdeadline und Fehler im restlichen Pump.
- 42 bestehende Komponentenfälle/138 Assertions gegen das Overlay erneut bestanden. Bestehende CommandEvidence: 33 Assertions; TransportNavigation: 128 Assertions/38 Receipts. Erster Compileversuch der bestehenden Tests benötigte deren unveränderten TransportAutomationTest-Helfer; danach erfolgreich. Compiler meldet die bereits vorhandene deprecated API-Nutzung des übernommenen Extensionquelltexts.
- 53/53 Nodefälle: 28 neue SDK-/Registryfälle, 25 bestehende Koordinatorfälle. Zwei der 28 laufen vom öffentlichen SDK über den Node-Koordinator per Standard-I/O in einen separaten Java-Testprozess bis Extension.execute; Positivpfad und Action.invoke-Exception. Die übrigen nutzen ausgewiesene Java-Dispatcherfixtures. Die beiden Java-Kinder sind absichtliche Offline-Testprozesse, keine Bitwig-/MCP-Hoststarts. Netzwerk-/Listener-/weitere Providerwächter: 0 unerwartete Versuche.
- Temporäre eigene Dateien wurden mit unabhängigen tatsächlichen Dateihandles gelesen; deren Bytes sind synthetisch und ausdrücklich keine gültigen Bitwigprojekte. Die Dateischreibwirkung wird vom Testmodell separat erzeugt, nicht als Bitwig-Formatnachweis ausgegeben.
- Produkt: 409 Dateien; eingefrorener Kandidat: 793 Dateien; 13a-Fallback, installierter Extensionhash, a008-Projektdatei und alle 9 historischen Journale gehasht unverändert. 3952 historische Produkttests nicht erneut ausgeführt; keine vollständige Produkt-/HTTP-Abnahme dieser Änderung.

## Nachweisgrenze und offene Arbeit

Bestätigt ist die Offline-Integration bis zum echten Handler mit öffentlichen Interface-Fixtures. Nicht bestätigt sind eine native Savewirkung, aktuell unabhängige aktive Dateizuordnung, musikalische Inhalte auf Platte, Reopen und Verursachung der Dateischreibwirkung. Auch ein positives Ergebnis lässt mcpSaveVerified, persistenceVerified, projectContentVerified, reopenVerified und saveCausationVerified false. Die Prüfung eines Flagübergangs samt stabil geänderten Bytes am zuvor beobachteten eigenen Pfad ist enger als ein vollständiger sicherer Save.

Produkt und installierte Extension bleibencc53b7/191Tools. Native Matrix unverändert19PASS_PARTIAL/172NOT_TESTED/0FULL. Native G0-/Reopen-Aktionen sind im gehaltenen Bereich nicht erlaubt. Diese Offline-Ergebnisse räumen keinen UNKNOWN auf. Arrangerplatzierung und historischer Nachbardauervergleich bleiben ebenfalls offen.

Nächster unabhängiger Schritt: isolierte Integration in einen getrennten vollständigen Kandidaten überführen, bestehende191Tools/Generikquarantäne erhalten, Produkt-/HTTP-Regression und das kontrollierte eigene Dateizulassungsverfahren validieren. Installation erst nach sicherem getrennt dokumentiertem Lifecycle-Einstieg ohne Fortsetzen der gehaltenen Kette. Vor echtem MCP-Save sind reale Datei-, Inhalts- und Reopenbelege nötig.

Maschinenbeleg: PROJECT_SAVE_DISPATCHER_SDK_OFFLINE_VERIFIED_20261019.json. Quellenvertrag: drafts/project-save-integration-20261019/README.md. Standard-I/O-Test: checks/project-save-dispatcher-sdk-20261019.test.mjs. Build: JDK21 javac --release21 gegen das eingefrorene cc53b7-Archiv plus installierte bitwig.jar/libs.jar. Test: node --test checks/project-save-dispatcher-sdk-20261019.test.mjs checks/project-save-staged-coordinator-20261019.test.mjs.
`;
await writeFile(resolve(root,reportPath),report);
const start='<!-- project-save-staged-current:start -->',end='<!-- project-save-staged-current:end -->';
const block=`${start}
## Aktuelle Offline-Entwicklung: Save-Dispatcher und öffentlicher SDK-Pfad

19.10.: Isolierte Java-Dispatcher-/Pending-/Verbindungsintegration und interner eigener Dateizulassungsweg implementiert.14Dispatcherfälle/78Assertions plus42Komponentenfälle/138Assertions PASS; bestehende CommandEvidence33 und TransportNavigation128Assertions PASS.53/53Nodefälle, einschließlich2echter SDK→Node→Java-Handler-Ketten über Offline-Standard-I/O. Keine neue native Bitwigwirkung, kein Produktvollbuild/Extensionwechsel; Produktcc53b7/191Tools und historischer UNKNOWN unverändert. Reopen bleibt gehalten. MCP-Save, musikalische Dateiinhalte und Reopen nativ weiterhin nicht bestätigt.

[Ergebnis und nächste Integration](${resolve(root,reportPath).replaceAll('\\','/')}); [Quell-/Klassen-/Testbelege](${resolve(root,proofPath).replaceAll('\\','/')}). Historische Komponentenbelege bleiben unverändert; neue Integration ist noch kein installierter Kandidat oder192.Tool.
${end}`;
function update(text){const a=text.indexOf(start),b=text.indexOf(end);if(a>=0&&b>=a)text=text.slice(0,a)+text.slice(b+end.length);const n=text.indexOf('\n');return text.slice(0,n+1)+'\n'+block+'\n'+text.slice(n+1);}
const checkpointPath='docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json',checkpoint=await json(checkpointPath);
const affected=['HANDOVER.md','PROGRESS.md','TEST_RESULTS.md','BUG_CLUSTER_BACKLOG.md','BITWIG_API_LIMITATIONS.md','docs/G2_G4_G5_GROUP_HANDOVER_20261018.md',...checkpoint.secondBrainPendingDocuments.map(x=>x.path)];
for(const path of affected)await writeFile(resolve(root,path),update(await read(path)));
const brain='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP - Native Produktion cc53b7 2026-10-19.md';
const brainText=update(await readFile(brain,'utf8'));await writeFile(brain,brainText);assert.equal(await readFile(brain,'utf8'),brainText);
const brainProof='docs/PROJECT_SAVE_DISPATCHER_SDK_SECOND_BRAIN_SYNC_20261019.json';await dump(brainProof,{timestamp:new Date().toISOString(),currentOfflineIntegrationSynced:true,note:brain,sha256:await sha(brain),allHistoricalPendingExportsSynced:false,securityOrAclChanges:0});
for(const path of [checkpointPath,'docs/NATIVE_CONDITIONAL_RELEASE_PREFLIGHT_20261018.json']){
 const c=await json(path);assert.equal(c.currentScopeHeld,true);assert.equal(c.nativeActionsAllowed,false);c.timestamp=new Date().toISOString();
 c.latestStagedSaveIntegration={path:proofPath,sha256:await sha(proofPath),findings:reportPath,findingsSha256:await sha(reportPath),dispatcherCases:14,dispatcherAssertions:78,nodeCases:53,publicSdkToJavaStdioCasesIncluded:2,registeredInProduct:false,packaged:false,nativeVerified:false};
 c.latestOfflineSecondBrain={path:brainProof,sha256:await sha(brainProof),currentPreparationSynced:true};
 c.documents=await Promise.all(c.documents.map(async x=>({...x,sha256:await sha(x.path)})));c.secondBrainPendingDocuments=await Promise.all(c.secondBrainPendingDocuments.map(async x=>({...x,sha256:await sha(x.path)})));c.handoverSha256=await sha('docs/G2_G4_G5_GROUP_HANDOVER_20261018.md');await dump(path,c);
}
console.log(JSON.stringify({status:'ISOLATED_SAVE_INTEGRATION_DOCUMENTED',javaDispatcherCases:14,nodeTests:53,documentsUpdated:affected.length,secondBrainSynced:true,nativeCalls:0,fullGoalComplete:false}));
