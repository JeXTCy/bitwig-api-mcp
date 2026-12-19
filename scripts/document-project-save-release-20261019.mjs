// Documentation/readback only; no application/process/provider operations.
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),hash=b=>createHash('sha256').update(b).digest('hex');
const read=p=>readFile(resolve(root,p),'utf8'),sha=async p=>hash(await readFile(resolve(root,p))),json=async p=>JSON.parse((await read(p)).replace(/^\uFEFF/,'')),dump=(p,v)=>writeFile(resolve(root,p),JSON.stringify(v,null,2)+'\n');
const proofPath='docs/PROJECT_SAVE_RELEASE_FULL_OFFLINE_VERIFIED_20261019.json',reportPath='docs/PROJECT_SAVE_RELEASE_CURRENT_HANDOVER_20261019.md',p=await json(proofPath);
assert.equal(p.nodeTests,3966);assert.equal(p.nodeFail,0);assert.equal(p.javaTestMainClassesExecutedByFullBuild,150);assert.equal(p.installed,false);
const manifest=await json(p.manifest);assert.equal(await sha(p.manifest),p.manifestSha256);for(const f of manifest.files)assert.equal(await sha(resolve(p.path,f.path)),f.sha256);
const startup=await read('docs/PROJECT_SAVE_RELEASE_STARTUP_SUPPLEMENT_20261019.log');assert.ok(startup.includes('# tests 2')&&startup.includes('# pass 2')&&startup.includes('# fail 0'));
const base=await json('docs/PROJECT_SAVE_RELEASE_CC53B7_UNCHANGED_20261019.json');assert.equal(base.currentProductFilesVerified,409);assert.equal(base.frozenManifestFilesVerified,793);
const native=await json('docs/CC53B7_NATIVE_PRODUCTION_WAVE_20261019.json');for(const f of native.journals)assert.equal(await sha(f.path),f.sha256);assert.equal(await sha(native.ownTestFile),native.ownTestFileSha256);
assert.equal(await sha('C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension'),'2c075c66dc0b3d75942371c7a2aaf93a8a080426c2b99de397dc78cfa8ba896b');
const report=`# Project

Bitwig API MCP – vollständiger separater Offline-Kandidat für den spezialisierten TEST-Save.

# Date

19.10.2026. Fortschritt durch tatsächliche Quellintegration, vollständigen Build, Regression und gehashtes Archiv; Gesamtziel aktiv.

# Goal

Direkte Musikproduktion in Bitwig über MCP, einschließlich zuverlässigem Speicherweg. Persönliche Projekte und historische UNKNOWN-Ergebnisse schützen. Alle 191 bestehenden Tools weiterentwickeln; keine künstlichen Toolzahlen oder Importdateien als Produktionsersatz.

# Starting State

Installierte Extension: cc53b7. Eigene native Teilproduktion und UI-Save sind bestätigt; anschließender Reopen-Bereich bleibt nach UNKNOWN gehalten. Vorige Runde prüfte isolierte Save-Komponenten über SDK und Java-Dispatcher. Noch kein vollständiges Kandidatenpaket dafür vorhanden.

# Work Performed

Im separaten Verzeichnis builds/project-save-integration-workspace-20261019 wurde die bestehende Architektur vollständig weiterverwendet. Aktueller ursprünglicher Produktbaum und installierte Extension unverändert. Neuer Kandidat: **${p.candidateBuildId}**. Archiv: dist/Bitwig-API-MCP.bwextension, SHA256 **${p.archiveSha256}**, ${p.archiveBytes} Bytes.

Eigener Datei-/UI-Witness ist an vertrauenswürdige Build-/Archivmetadaten gebunden, statt cc53b7 fest zu kodieren. Zusätzliche Zulassung verlangt frisch bestandene G0-Abnahme samt Projekt/Root/Instanz/Verbindung und vorhandene Schutzbedingungen. Sie ist ausschließlich intern über den kontrollierenden Host ausstellbar; kein öffentliches Grant-/Dateipfad-/Save-As-Tool. Caller-confirm ersetzt sie nicht.

Der Save-Vertrag durchläuft die vorhandene Service.call, Requestbelege, native Quarantäne und denselben SerialExecutor wie andere Tools. Standardkatalog bleibt191. Nur ausdrücklich konfigurierte TEST-Hosts bieten zusätzlich bitwig_observe_assigned_project_save an:192sichtbare Verträge in diesem Modus, kein zusätzlicher vollständig nativ verifizierter Produktionstool-Nachweis.

Der private Bridgekanal vertraut wie bisher dem Host. Admission ist keine kryptografische Benutzerautorisierung und kein von Java selbst ermittelter Dateipfad. Java bestätigt genau eine abgeglichene Save-Action und zwei spätere Cleanflag-Frames. Host prüft anschließend unabhängige Dateihandles, sofern kein UNKNOWN auftrat. Kein automatischer Retry/Undo/Reset/Cleanup. Verbindungswechsel oder nachgelagerter Fehler erhalten bekannte Setter-Rückkehr und halten den betroffenen Bereich.

# Changed Files

Nur im separaten Kandidaten: src/server.mjs, assigned-project-save-feature.mjs, assigned-test-witness.mjs, project-save-observer.mjs, project-save-registry.mjs; spezialisierte Java-Operation/-Dispatcher und Tests; test/assigned-project-save-http.test.mjs. Vollständige Quellen und Testartefakte sind im Manifest mit3520Dateihashes versiegelt;418Produkt-/Java-Test-/Bindingdateien plus Lock fließen in den vorhandenen Quellhash ein.

Archivprüfung:506Klassen. Gegenüber dem eingefrorenen cc53b7 sind ausschließlich Extension.class und build-info.json geändert; fünf neue Saveklassen ergänzt. Übrige vorhandene Klassen sowie API-Inventur, Bindingplan, Serviceprovider und Lizenz unabhängig geprüft. Keine Testklassen im Extensionarchiv, API25 und Java21 unverändert.

# Tools Used

PowerShell, Node26.7, bestehender gelockter MCP-SDK1.32.0, JDK21, installierte öffentliche API25-JARs/Dokumente, Python-Standardbibliothek für Archivprüfung, öffentliche API-Testobjekte, eigene Standard-I/O-Java-Testprozesse und flüchtige Loopback-HTTP-Testserver. Keine Bitwigverbindung.

# Commands

Ein vollständiger Lauf: builds/project-save-integration-workspace-20261019/build-offline-save.ps1. Sitzung49788 ist nach bestätigtem Exit0 beendet; kein wartender Build und kein Neustart nötig. Log: docs/PROJECT_SAVE_RELEASE_FULL_BUILD_20261019.log. Reine Versiegelung: scripts/collect-project-save-release-20261019.py.

Die Projektabhängigkeiten werden über eine lokale node_modules-Junction aus dem geprüften Bestand wiederverwendet. **Kein npm ci und kein rekursives Cleanup des Junctions im separaten Kandidaten.** Gson und API-Inventur übernommen; keine Downloads oder Systeminstallationen. Das Archiv wurde einmal vollständig gebaut; keine Extension installiert oder gestartet.

# Tests Performed

- **3966/3966 Node-/SDK-/HTTP-Tests**,0Fail/Cancel/Skip/Todo. Das sind3952bestehende Fälle plus14neue Kandidaten-HTTP-Fälle; keine früheren überlappenden53Komponentenfälle hinzuaddiert.
- **150 Java-Testprogramme** im vollständigen Build:136direkt benannte und14über die bestehende Fixture-Schleife gestartete Klassen. Zusätzlich bestehender API-Inventurmain. Neue Save-Komponenten42Fälle/138Assertions und Dispatcher14Fälle/78Assertions eingeschlossen.
- **492 Syntaxmodule** und unabhängiger vorhandener SourceHash-PASS. Neue Test-Runtimepfade zeigen auf die tatsächlich frisch kompilierten Test-/Produktklassen dieses Kandidaten.
- **2/2 zusätzliche tatsächliche startServer-/HTTP-Startfälle** außerhalb der3966er Suite: Standard191/optional192, korrekte Kandidatenversion, keine öffentliche Zulassungsroute und keine Zulassungsdaten im Debugstatus. Provider ausdrücklich nicht verbunden;0Provideraufrufe.
- Alle3520Manifestdateien, Archiventries, Buildmetadaten und ursprünglicher cc53b7-Produktbaum409/frozen793/Fallback erneut dateiseitig geprüft. Installierte Extension, eigene a008-Projektdatei und9historische Journale unverändert.

# Verified Working

Öffentlicher SDK-Vertrag über echten HTTP-/Service-Pfad bis zum tatsächlichen Java-Dispatcher mit öffentlichen API-Testobjekten; zustandsbehaftet und zustandslos. UNKNOWN der modellierten Action sperrt anschließend auch andere native Tools über gemeinsame Quarantäne. Ein parallel angefragter Leser wartet im gemeinsamen SerialExecutor hinter Save. Aufnahme-/Wiedergabe-, G0-, persönlicher-Tab-, Scope-/Kandidaten- und Replaygrenzen offline geprüft.

# Not Verified

Kein tatsächlicher Save durch diesen neuen MCP-Pfad in Bitwig, kein aktueller Dateipfad aus Java, keine musikalische Inhaltsprüfung auf Platte, keine tatsächliche Wiederöffnung und keine Klangabnahme. Synthetische eigene temporäre Testbytes sind ausdrücklich keine gültigen Bitwigprojekte. Auch positive Ergebnisse lassen mcpSaveVerified, persistenceVerified, projectContentVerified, reopenVerified und saveCausationVerified false.

# Problems

Reopen-UNKNOWN bleibt gehalten. Keine Installation, Hostablösung, Projektöffnung/-schließung oder neue native Aktion durch diesen Offline-PASS freigegeben. New1 und alle persönlichen Projekte bleiben geschützt. Aktuelle native Matrix unverändert19PASS_PARTIAL/172NOT_TESTED/0FULL. Der neue Kandidat ist **nicht installiert, nicht geladen und nicht nativ abgenommen**.

# Failed Attempts

Keine fehlgeschlagenen Funktionsfälle im vollständigen Build. Eine zusätzliche inline-Python-Auswertung scheiterte an PowerShell-Quoting, ohne Projektwirkung; durch einen separaten Node-Dateileser ersetzt. Eine anfängliche Zählung erfasste nur136explizite Java-Testmains; die14tatsächlich ausgeführten Fixtures der vorhandenen Schleife wurden anhand Buildskript und Log ergänzt. Keine Tests für diese Korrektur erneut ausgeführt.

# Technical Discoveries

ARRANGER_DIRECT_API_PATHS_RECHECK_20261019.json enthält Hashes und deklarierte Methoden von elf installierten öffentlichen Interfaces. InsertionPoint bietet copySlotsOrScenes; die geprüften Empfänger liefern jedoch keinen Einfügepunkt an einer absoluten Arranger-Taktposition. Das beweist keine Unmöglichkeit aller UI-/Actionwege. Direkte taktgenaue Arranger-Platzierung bleibt offen.

# Limitations

Ein beobachteter Flagübergang und geänderte stabile Bytes am zuvor beobachteten eigenen Pfad sind enger als ein vollständig nachgewiesener Projektspeicherweg. Der generische Actionhandler bleibt unverändert geschützt. Standardkatalog191 und langfristiger vollständiger191Toolnachweis bleiben getrennt von der optionalen experimentellen Beobachtungsschnittstelle.

# TODO

Kontrollierten neuen nativen Einstieg samt aktuellem Kandidaten-/Archiv-/Backupnachweis und eigener Dateizuordnung vorbereiten, ohne die gehaltene Kette fortzusetzen. Vor Installation ist der gehaltene Bereich gesondert sicher zu klären; persönliche Projekte dürfen nicht gefährdet werden. Danach native G0-/Save-/Datei-/Inhalts-/Reopen-Abnahme, Arranger-Workflow und kontrollierter manueller/API-Nachbardauervergleich. Keine unbekannten früheren Writes blind wiederholen.

# Recommended Next Steps

Quell- und Artefaktversiegelung dieses Kandidaten für den nächsten kontrollierten Einstieg verwenden. Diese Runde erteilt keine native Freigabe und räumt keinen UNKNOWN auf. Gesamtziel bleibt aktiv. Maschinenbeleg: PROJECT_SAVE_RELEASE_FULL_OFFLINE_VERIFIED_20261019.json; Manifest im separaten Kandidaten; Build-/Startup-/API-Prüfbelege in docs.
`;
await writeFile(resolve(root,reportPath),report);
const start='<!-- project-save-staged-current:start -->',end='<!-- project-save-staged-current:end -->';
const block=`${start}
## Aktueller separater Save-Kandidat: vollständig offline gebaut und geprüft

19.10.: Kandidat **a1dedf** im separaten Verzeichnis erstellt und mit3520Manifestdateien versiegelt.3966/3966Node-/SDK-/HTTP-Tests,150Java-Testprogramme und492Syntaxmodule PASS; zusätzlich2/2tatsächliche Serverstart-/HTTP-Fälle mit getrenntem Providerersatz. Standard191Tools; optionaler enger TEST-Savevertrag nur nach interner eigener Dateiadmission und frischer G0-Abnahme. Gemeinsame Servicequarantäne und Serialisierung bestätigt. Installiertescc53b7, ursprünglicher Produktbaum, eigene Projektdatei und historische Journale unverändert. Kein neuer nativer Aufruf oder Extensionwechsel; Reopen-UNKNOWN bleibt gehalten. MCP-Save/Inhalt/Reopen weiterhin nativ nicht bestätigt.

[Vollständige Übergabe und nächste Grenzen](${resolve(root,reportPath).replaceAll('\\','/')}); [Quell-/Archiv-/Gesamtprüfbelege](${resolve(root,proofPath).replaceAll('\\','/')}). Gesamtziel aktiv; keine native Freigabe aus Offline-PASS ableiten.
${end}`;
function update(text){const a=text.indexOf(start),b=text.indexOf(end);if(a>=0&&b>=a)text=text.slice(0,a)+text.slice(b+end.length);const n=text.indexOf('\n');return text.slice(0,n+1)+'\n'+block+'\n'+text.slice(n+1);}
const checkpointPath='docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json',checkpoint=await json(checkpointPath);
const affected=['HANDOVER.md','PROGRESS.md','TEST_RESULTS.md','BUG_CLUSTER_BACKLOG.md','BITWIG_API_LIMITATIONS.md','docs/G2_G4_G5_GROUP_HANDOVER_20261018.md',...checkpoint.secondBrainPendingDocuments.map(x=>x.path)];
for(const path of affected)await writeFile(resolve(root,path),update(await read(path)));
const brain='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP - Native Produktion cc53b7 2026-10-19.md';
const brainText=update(await readFile(brain,'utf8'));await writeFile(brain,brainText);assert.equal(await readFile(brain,'utf8'),brainText);
const brainProof='docs/PROJECT_SAVE_RELEASE_SECOND_BRAIN_SYNC_20261019.json';await dump(brainProof,{timestamp:new Date().toISOString(),currentIndependentReleaseSynced:true,note:brain,sha256:await sha(brain),allHistoricalPendingExportsSynced:false,securityOrAclChanges:0});
for(const path of [checkpointPath,'docs/NATIVE_CONDITIONAL_RELEASE_PREFLIGHT_20261018.json']){
 const c=await json(path);assert.equal(c.currentScopeHeld,true);assert.equal(c.nativeActionsAllowed,false);c.timestamp=new Date().toISOString();
 c.latestIndependentReleaseBuild={status:p.status,running:false,execSessionId:null,completedExecSessionId:49788,exitCode:0,candidateBuildId:p.candidateBuildId,workspace:p.path,log:p.buildLog.path,newNativeCalls:0,installed:false,currentNativeScopeHeld:true};
 c.latestFullSaveCandidate={path:proofPath,sha256:await sha(proofPath),findings:reportPath,findingsSha256:await sha(reportPath),candidateBuildId:p.candidateBuildId,archive:p.archive,archiveSha256:p.archiveSha256,manifest:p.manifest,manifestSha256:p.manifestSha256,nodeTests:3966,javaTestPrograms:150,installed:false,nativeVerified:false};
 c.latestOfflineSecondBrain={path:brainProof,sha256:await sha(brainProof),currentPreparationSynced:true};
 c.documents=await Promise.all(c.documents.map(async x=>({...x,sha256:await sha(x.path)})));c.secondBrainPendingDocuments=await Promise.all(c.secondBrainPendingDocuments.map(async x=>({...x,sha256:await sha(x.path)})));c.handoverSha256=await sha('docs/G2_G4_G5_GROUP_HANDOVER_20261018.md');await dump(path,c);
}
console.log(JSON.stringify({status:'FULL_OFFLINE_SAVE_CANDIDATE_DOCUMENTED_AND_BRAIN_READBACK_VERIFIED',documentsUpdated:affected.length,buildId:p.candidateBuildId,nodeTests:3966,installed:false,nativeScopeHeld:true,fullGoalComplete:false}));
