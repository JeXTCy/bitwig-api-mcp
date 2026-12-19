// Documentation/Second Brain only. Does not grant or exercise native authority.
import {readFile,writeFile,readdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {checkA1PreparedFiles} from './a1-native-file-checks-20261019.mjs';
const root=resolve(import.meta.dirname,'..'),read=p=>readFile(resolve(root,p),'utf8'),json=async p=>JSON.parse((await read(p)).replace(/^\uFEFF/,''));
const sha=async p=>createHash('sha256').update(await readFile(resolve(root,p))).digest('hex'),dump=(p,v)=>writeFile(resolve(root,p),JSON.stringify(v,null,2)+'\n');
const priorPath='docs/NOTE_READ_FAILURE_OFFLINE_VERIFIED_20261019.json',prior=await json(priorPath);
for(const f of [...prior.sources,...prior.classes])assert.equal(await sha(f.path),f.sha256,f.path);
const plan=await json('docs/A1_NATIVE_G0_G7_PREPARED_PLAN_20261019.json');assert.equal(plan.executable,false);assert.equal(plan.holdResolution.authorized,false);await checkA1PreparedFiles(plan);
const baseline=await json('docs/NOTE_READ_TERMINAL_BASELINE_FIXTURES_20261019.json'),fixed=await json('docs/NOTE_READ_TERMINAL_FIXED_SEALED_FIXTURES_20261019.json'),getter=await json('docs/NOTE_READ_TERMINAL_GETTER_SEALED_FIXTURES_20261019.json');
assert.equal(baseline.checks,48);assert.equal(fixed.checks,48);assert.equal(getter.checks,47);assert.equal(fixed.cases.length,5);assert.equal(getter.cases.length,8);
const log=await read('docs/NOTE_READ_TERMINAL_SDK_FINAL_TESTS_20261019.log');for(const line of ['tests 19','pass 19','fail 0','cancelled 0','skipped 0'])assert.ok(log.includes(line));
const reportPath='docs/NOTE_READ_TERMINAL_BUNDLE_HANDOVER_20261019.md',proofPath='docs/NOTE_READ_TERMINAL_BUNDLE_OFFLINE_VERIFIED_20261019.json';
const report=`# Project

Bitwig API MCP – gebündelte terminale Notenleser-Sicherheit.

# Date

19.10.2026. Die vorige Runde war Fortschritt: Getter-Ausnahmefehler reproduziert und separat korrigiert. Diese Runde ergänzt die eng verwandte Projekt-/Cursorverlustbehandlung. Hauptziel und native Produktionspriorität unverändert.

# Goal

Der bestehende Leser muss bei einer Getter-Ausnahme oder nach erkannter ungültiger Bindung terminal stoppen und den vorhandenen gemeinsamen Hostschutz auslösen. Keine neue native Freigabe, keine Fortsetzung des historischen UNKNOWN-Bereichs.

# Starting State

Installiertescc53b7, eingefrorenesa1dedf und früherer Getter-Patch bleiben unverändert. Ausstehende A1-Übergangsentscheidung noch unbeantwortet; currentScopeHeld=true, nativeActionsAllowed=false. Kein nativer Auftrag, keine UI-Eingabe oder Prozessaktion in dieser Runde.

# Work Performed

Zusätzlichen Fehler im tatsächlichen Extension.execute-/Pending-Pfad mit öffentlichen Interface-Fixtures reproduziert: Nach Root-/Cursorreceiverwechsel stoppt der Notenscan mit STALE_TARGET, doch result() ruft weitere Kontextgetter auf und die Antwort executed=false/guardExecutionUnknown=false sperrt den Node-Service nicht. Auch der vorige Getter-Patch allein behebt dies nicht. Nach Rückkehr zur alten Rootidentität bleibt der interne Fehler zwar bestehen, erneute Getter finden aber dennoch statt.

Gemeinsame vorbereitete Korrektur ausschließlich in drafts/note-read-terminal-bundle-20261019/NoteGridScopes.java. Aus dem hashgeprüften früheren Patch mit vier exakten Ersetzungen erzeugt; Gesamtänderung gegen eingefrorenes A1 als NoteGridScopes.patch reviewbar. sameContext() liest nach readFailure oder contextLost nicht erneut. guardExecutionUnknown=true und noAutomaticRetry=true auch bei verlorener Bindung. bindingScopeUnconfirmed benennt fehlenden Bindungsnachweis, ohne bei einer bloßen Getter-Ausnahme einen tatsächlich beobachteten Projektwechsel zu behaupten. getterReadEvidence.executionUnknown bleibt getrennt: bei einer bekannten Rootabweichung false, bei Getter-Ausnahme true. Reiner Leser weiterhin executed=false/executionUnknown=false; bekannte Navigation weiterhin executed=true. Fehlerhilfe fordert Halten ohne Folgeabfrage/Retry/Reset/Cleanup.

# Changed Files

Neu: Bundle-Javaklasse, gezielter Java-Test, reviewbare Ein-Datei-Patchdatei, Generator, SDK-Regression und zugehörige Prüf-/Übergabedateien. Aktuelle Status-/Test-/Problem-/Handover-Abschnitte sowie Second Brain aktualisiert. Alte Quell-/Belegbytes und .gitignore unverändert; neue Class-Ausgaben liegen unter dem bereits ignorierten checks/note-read-failure-fixed-20261019/terminal-baseline beziehungsweise terminal-fixed. Nur diese selbst erzeugten Classverzeichnisse wurden nach Pfad-/Inhaltsprüfung dorthin verschoben.

# Tools Used

Bitwig-Control-Surface-API-Skill und vorhandene API25-Interface-Fixtures; tatsächliche Extension.execute-/Pending-/Readback-Klassen, Dragonwell21 javac/java, Node26.7, echter MCP-SDK mit InMemoryTransport, createMcp/createService des versiegelten A1-Kandidaten. Offlineguard verbietet Netzwerk, Listener und Subprozesse während der SDK-Prüfungen. Python difflib erzeugt nur den reviewbaren Patch.

# Commands

node scripts/prepare-note-read-terminal-bundle-20261019.mjs

Gezielt javac -proc:none --release 21 -encoding UTF-8 für NoteGridScopes.java und NoteReadTerminalScopeTest.java. Vorhandener Classpath aus builds/project-save-integration-workspace-20261019/docs/project-save-test-runtime.json; beim Teststart terminal-fixed zuerst, dann checks/note-read-failure-fixed-20261019 und bisheriger Classpath. Kein kompletter Build.

Java-Mains: NoteReadTerminalScopeTest fixed, NoteReadFailureTest fixed, NoteGridScopesTest und NoteCellsTest. Jede neue Ergebnisfixture mit CREATE_NEW; ältere Zwischenstände erhalten.

node --test checks/note-read-terminal-sdk-20261019.test.mjs

node scripts/check-note-read-terminal-final-20261019.mjs

# Tests Performed

**48Assertions/5Java-Fixturefälle** im Endstand bestanden; vorherige Variante mit48Assertions gezielt als ungeschützte Baseline bestätigt. Vier serialisierte Fehlerfälle durchlaufen den echten Dispatcher: Selection/Arranger × Root-/Receiverwechsel; zusätzlich positive Selection. Direkte Track-/Selection-Readbackprüfungen belegen keinen weiteren Getter nach terminalem Kontextverlust, auch nach Rückkehr der früheren Rootidentität.

Vorigen Getter-Fix gegen das neue Bundle erneut geprüft: **47Assertions/8Fälle PASS**. Vorhandene NoteGridScopesTest und NoteCellsTest gegen neue Klasse PASS, Zelltest114Assertions. **19/19SDK-Fälle PASS**,0Fail/Skip/Cancel: reproduzierte alte Folgedispatches, neue Quarantäne, sieben Getterfehlerfälle inklusive bekannter Navigation, positive Selection, schwacher Arranger-Sample-Nachweis, Schemafehler ohne Dispatch und gemeinsame Quarantäne trotz neuem Service/Identitätsrückkehr.

SDK verarbeitet serialisierte tatsächliche Java-Fixture-Ergebnisse über echte Handler; kein live Bitwig und keine verbundene Controller-Instanz. Frühere19erZwischenläufe und17/19Fehlversuch nicht addieren. Keine Wiederholung des3966erProduktlaufs oder73erA1-Einstiegslaufs.

# Verified Working

Offline reproduzierter zusätzlicher Bindungsverlustfehler; gemeinsam kompilierte Getter-/Bindungskorrektur und vorhandene Regressionen bestanden. Hostquarantäne vor nächstem Bridge-Delegate bestätigt. Reine Reads, bekannte Navigation und unbestätigte Bindung bleiben getrennte Angaben. Neuer reviewbarer Patch betrifft nur eine Produktklasse und ist nicht integriert, paketiert, installiert oder nativ abgenommen.

# Not Verified

Keine neue native Funktion bestätigt.19PASS_PARTIAL/172NOT_TESTED/0FULL bei191Tools unverändert. Arrangerclipadresse, exakter Notenbeginn, manueller/API-Dauervergleich, historische Kollisionsursache und vollständiger MCP-Save/Reopen weiter offen. Keine persönliche Projektaktion.

# Problems

Aktuell gehaltener Reopen-Scope und konkrete ausstehende A1-Übergangsentscheidung. Automatische Goal-Fortsetzung ist keine Zustimmung. Die neue Bundleklasse darf nicht in das eingefrorene A1-Archiv eingeschoben werden; damit wäre dessen Buildidentität falsch. A1s vorhandener begrenzter G0/Marker/Save-Plan bleibt ein eigener Stand.

# Failed Attempts

Der erste SDK-Lauf war17/19: Zwei Tests verlangten nativeCallEvidence.available an direkt erzeugten Readback-Fixtures, die den Extension.respond-Wrapper gerade nicht durchlaufen. Test korrigiert: Direkte Fixtures müssen das Feld weiter weglassen, tatsächliche Dispatcherfixtures melden available=false. Kein Produktverhalten passend zum falschen Test geändert. Anschließend19/19PASS. Der erste Entwurf nannte das neue Feld bindingScopeLost; vor Versiegelung durch bindingScopeUnconfirmed ersetzt, damit eine Getter-Ausnahme keinen beobachteten Identitätsverlust vortäuscht. Danach Java und SDK erneut bestanden.

# Technical Discoveries

Terminaler Notenscan und terminale Gettersequenz sind unterschiedliche Eigenschaften. Ein Rückgabepfad darf nach erkanntem Identitätsverlust nicht noch einmal den alten Receiver beobachten. Ein bekannter fehlgeschlagener reiner Read benötigt dabei keinen erfundenen Schreib-UNKNOWN; das vorhandene guardExecutionUnknown genügt für die gemeinsame Quarantäne.

# Limitations

Die gezielten Tests decken diesen Leser und seine vorhandene Hostbehandlung ab, nicht pauschal alle STALE_TARGET-Pfade,191Tools oder die ganze API. Keine neue API, Instrumentierungszählung oder stabile Arranger-ID. Kein manueller/API-Kausalvergleich. Bestehende temporäre Arrays/Samples werden bei ungültiger Bindung nicht als Notenerfolg ausgegeben.

# TODO

Die kombinierte Ein-Datei-Korrektur für die nächste gebündelte Integration verwenden und dann einmal vollständig bauen. Vorigen isolierten Patch nicht zusätzlich erneut anwenden; er ist bereits enthalten. Bestehende Archive und UNKNOWN-Historie erhalten. Nach tatsächlicher A1-Entscheidung nur den dafür vorbereiteten kontrollierten G0→Marker→Save-Ablauf und neue unabhängige Identitätsbelege verwenden.

# Recommended Next Steps

Weitere unmittelbar produktrelevante Fehler unabhängig untersuchen, bis die gehaltene native Grenze konkret aufgelöst werden darf. Native Produktionsabnahme hat Vorrang, sobald ihre Voraussetzungen erfüllt sind. Kein Gesamtabschluss.
`;
await writeFile(resolve(root,reportPath),report);
async function classes(dir){const rows=[];for(const f of await readdir(resolve(root,dir),{withFileTypes:true})){const path=dir+'/'+f.name;if(f.isDirectory())rows.push(...await classes(path));else if(f.name.endsWith('.class'))rows.push({path,sha256:await sha(path)});}return rows;}
const paths=['scripts/prepare-note-read-terminal-bundle-20261019.mjs','scripts/document-note-read-terminal-bundle-20261019.mjs','scripts/check-note-read-terminal-final-20261019.mjs','drafts/note-read-terminal-bundle-20261019/NoteGridScopes.java','drafts/note-read-terminal-bundle-20261019/NoteGridScopes.patch','drafts/note-read-terminal-bundle-20261019/NoteReadTerminalScopeTest.java','checks/note-read-terminal-sdk-20261019.test.mjs','docs/NOTE_READ_TERMINAL_BASELINE_FIXTURES_20261019.json','docs/NOTE_READ_TERMINAL_FIXED_SEALED_FIXTURES_20261019.json','docs/NOTE_READ_TERMINAL_GETTER_SEALED_FIXTURES_20261019.json','docs/NOTE_READ_TERMINAL_SDK_FINAL_TESTS_20261019.log',priorPath,reportPath];
await dump(proofPath,{timestamp:new Date().toISOString(),status:'TERMINAL_NOTE_READER_GETTER_AND_SCOPE_FAILURE_BUNDLE_TARGETED_OFFLINE_VERIFIED',sources:await Promise.all(paths.map(async path=>({path,sha256:await sha(path)}))),classes:await classes('checks/note-read-failure-fixed-20261019/terminal-fixed'),baselineAssertions:48,terminalScopeAssertions:48,terminalFixtureCases:5,priorGetterRegressionAssertions:47,priorGetterRegressionCases:8,existingJavaRegressions:{NoteGridScopesTest:'PASS',NoteCellsTest:'PASS',NoteCellsTestAssertions:114},sdkTests:19,sdkPass:19,sdkFail:0,sdkTransport:'in_memory_with_serialized_actual_java_dispatcher_and_direct_readback_fixtures',patchIncludesPriorGetterFix:true,patchIntegrated:false,patchPackaged:false,patchInstalled:false,patchNativeVerified:false,newNativeRpc:0,uiInputs:0,fullBuilds:0,extensionSwaps:0,processActions:0,personalProjectActions:0,nativeActionsAllowed:false,currentScopeHeld:true,pendingA1Decision:true,historicalDurationCauseProven:false,fullGoalComplete:false});
const start='<!-- project-save-staged-current:start -->',end='<!-- project-save-staged-current:end -->';
const block=`${start}
## Aktuell: Getter- und Bindungsverlustfehler des Notenlesers gemeinsam korrigiert

19.10.: Zusätzlichen Fehler nach Root-/Cursorverlust reproduziert: Fehlerantwort las erneut Kontext und sperrte den Host nicht. Kombinierter Ein-Datei-Patch stoppt terminale Gettersequenz und sperrt Folgedispatches; reine Reads und bekannte Navigation werden korrekt getrennt.48neue Java-Assertions,47Getter-Regressionassertions sowie19SDK-Fälle PASS; vorhandene Raster-/Zelltests PASS (Zelltest114Assertions). Patch reviewbar, noch nicht integriert, paketiert, installiert oder nativ abgenommen. Kein Vollbuild, nativer RPC, UI-Eingriff, Prozessstart/-stopp oder Extensionwechsel. Installiertescc53b7 und eingefrorenesa1dedf unverändert. Alter Reopen-Scope gehalten; konkrete A1-Entscheidung ausstehend. Native Matrix19PARTIAL/172NOT_TESTED/0FULL; Gesamtziel aktiv.

[Aktuelle Übergabe](${resolve(root,reportPath).replaceAll('\\','/')}); [Prüfbeleg](${resolve(root,proofPath).replaceAll('\\','/')}); [gebündelter Patch](${resolve(root,'drafts/note-read-terminal-bundle-20261019/NoteGridScopes.patch').replaceAll('\\','/')}). Keine native Freigabe durch Offline-Ergebnisse.
${end}`;
function update(t){const a=t.indexOf(start),b=t.indexOf(end);if(a>=0&&b>=a)t=t.slice(0,a)+t.slice(b+end.length);const n=t.indexOf('\n');return t.slice(0,n+1)+'\n'+block+'\n'+t.slice(n+1);}
const checkpointPath='docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json',checkpoint=await json(checkpointPath),affected=['HANDOVER.md','PROGRESS.md','TEST_RESULTS.md','BUG_CLUSTER_BACKLOG.md','BITWIG_API_LIMITATIONS.md','docs/G2_G4_G5_GROUP_HANDOVER_20261018.md',...checkpoint.secondBrainPendingDocuments.map(f=>f.path)];
for(const path of affected)await writeFile(resolve(root,path),update(await read(path)));
const brain='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP - Native Produktion cc53b7 2026-10-19.md',text=update(await readFile(brain,'utf8'));await writeFile(brain,text);assert.equal(await readFile(brain,'utf8'),text);
const brainProof='docs/NOTE_READ_TERMINAL_BUNDLE_SECOND_BRAIN_SYNC_20261019.json';await dump(brainProof,{timestamp:new Date().toISOString(),note:brain,sha256:await sha(brain),terminalNoteReadBundleSynced:true,allHistoricalPendingExportsSynced:false,securityOrAclChanges:0});
for(const p of [checkpointPath,'docs/NATIVE_CONDITIONAL_RELEASE_PREFLIGHT_20261018.json']){const c=await json(p);assert.equal(c.currentScopeHeld,true);assert.equal(c.nativeActionsAllowed,false);c.timestamp=new Date().toISOString();c.latestNoteReadTerminalBundle={path:proofPath,sha256:await sha(proofPath),findings:reportPath,findingsSha256:await sha(reportPath),sdkTests:19,terminalAssertions:48,priorGetterAssertions:47,integrated:false,nativeVerified:false};c.latestOfflineSecondBrain={path:brainProof,sha256:await sha(brainProof),currentPreparationSynced:true};c.currentIndependentTestJob={running:false,lastCompletedSuite:'NOTE_READ_TERMINAL_SDK_FINAL_TESTS_20261019.log',lastCompletedTests:19,remainingHandle:null};c.documents=await Promise.all(c.documents.map(async f=>({...f,sha256:await sha(f.path)})));c.secondBrainPendingDocuments=await Promise.all(c.secondBrainPendingDocuments.map(async f=>({...f,sha256:await sha(f.path)})));c.handoverSha256=await sha('docs/G2_G4_G5_GROUP_HANDOVER_20261018.md');await dump(p,c);}
console.log(JSON.stringify({status:'TERMINAL_NOTE_READ_BUNDLE_DOCUMENTED',sdkTests:19,javaAssertions:48,priorGetterRegressionAssertions:47,secondBrainSynced:true,nativeScopeHeld:true,fullGoalComplete:false}));
