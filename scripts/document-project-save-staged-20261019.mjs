// Documentation and read-back only; no DAW, process or network interaction.
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
const root=fileURLToPath(new URL('../',import.meta.url));
const read=p=>readFile(resolve(root,p),'utf8'),write=(p,s)=>writeFile(resolve(root,p),s,'utf8');
const json=async p=>JSON.parse((await read(p)).replace(/^\uFEFF/,'')),hash=b=>createHash('sha256').update(b).digest('hex');
const sha=async p=>hash(await readFile(resolve(root,p))),dump=(p,v)=>write(p,JSON.stringify(v,null,2)+'\n');
const proofPath='docs/PROJECT_SAVE_STAGED_COMPONENTS_OFFLINE_VERIFIED_20261019.json';
const proof=await json(proofPath);assert.equal(proof.javaValidation.modelCases,42);assert.equal(proof.nodeValidation.pass,25);for(const s of proof.sources)assert.equal(await sha(s.path),s.sha256);
const reportPath='docs/PROJECT_SAVE_STAGED_COMPONENTS_20261019.md';
const report=`# Spezialisierter Projekt-Save: implementierte Offline-Bausteine

19.10.2026. Vorige Zielrunde: Fortschritt durch vollständigen aufgezeichneten V2-Leser und Einstiegsgates. Aktueller Reopen-UNKNOWN bleibt gehalten;0neue native Aufträge, Hoststarts/-stops, Bitwigstarts, Extensionwechsel oder Projektwrites. Persönliche Projekte unangetastet. Kein Abschluss des Gesamtziels.

## Tatsächlich implementiert

Unter drafts/project-save-20261019 liegen eine neue Java-Operation samt Test und ein Host-Koordinator. Das ist vorhandene Projektarchitektur mit bestehenden Graph-/Getter-/Beleg-/Dateilesern, keine neue Serverimplementierung. Die Dateien sind ausdrücklich nicht im aktuellen Java-Dispatcher oder MCP-Katalog registriert; sie zählen nicht als zusätzlicher192.Tool oder vollständiger MCP-Save.

Java: öffentliche Application.getAction(String), Action.getId/getName/getMenuItemText und Action.invoke sowie bestehende Boolean-/String-Values. API25-Signaturen und installierte Dokumentseiten gehasht. Genau eine abgeglichene Save-Action, keine Save-As-/Quit-/Undo-Route. Eigener TEST-Name allein erteilt keine Rechte: zusätzliche integrationsseitige Admission für eine tatsächlich vorher zugeordnete eigene Datei ist zwingend. Dieses spätere Admission-Verfahren ist nicht durch Caller-confirm ersetzt und noch nicht an den realen Dispatcher angebunden.

Vorwerte, Root, Build/Instanz, feste Getterreceiver, Observerrevisionen, gestoppte vier Transportflags und inaktive TEST-Audioengine werden gebunden. Kontext vor Save genau einmal verbrauchen; Budget64ohne Entfernen alter Replayfences. Bereits sauberes Projekt ist keine neue Save-Wirkung und löst keinen Action-Aufruf aus. Nach Rückkehr zählt erst derselbe neue Clean-Observerstand in zwei verschiedenen späteren Controller-Ticks. Zwischenzeitliches modified-ABA beginnt die Zählung erneut. Timeout100..30000ms über monotone Zeit, Abbruch, Scope-/Receiverwechsel oder UNKNOWN halten die Binding. Kein automatisches Lesen nach terminalem Hold, Save-Retry, Undo, Reset oder Cleanup.

Node: bestehender G0-Witness unterscheidet echte direkte menschliche Meldung von eigener UI-Beobachtung. Exakter eigener Pfad/Hash unter vertrauenswürdiger Wurzel, frische Scopebindung und Action-Metadaten werden geprüft. Bestehender stableLocalFileDigest prüft reguläre kanonische Dateien und wiederholte Bytes. Journalreservierung vor Save; Post-Dateileser nur nach bestätigter nativer Statusänderung. Zwei unabhängige Datei-Handles müssen geänderte, gleiche stabile Bytes zeigen. Unveränderter Hash ist kein erfolgreicher neuer Save. Target-Ausführungsunknown und Getter-/Guardunknown bleiben getrennt; fremde Fehlermeldungen oder Fehlercodes werden nicht protokolliert/übernommen.

## Tatsächliche Prüfung und Fehlversuche

Zwei Java-Quellen gezielt mit JDK21 gegen den exakten unveränderten cc53b7-Extension-JAR und installierte bitwig.jar/libs.jar kompiliert;7neue Klassen ausschließlich im ignorierten checks/project-save-observation-20261019-Verzeichnis. Kein Produkt-/Extensionvollbuild. Bytecode enthält die vorgesehenen bestehenden Action-/Getter-Aufrufpfade. Die aktuelle Produktarchivdatei wurde nicht neu geschrieben.

Java-Endstand: **42 Modellfälle,138 Assertions PASS**. Öffentliche Interface-Proxys,0ControllerHost-Instanzen/Netzwerk/echte Bitwig-Aufrufe. Direkte neue Operation getestet, nicht Extension.execute. Anfangs32/114und41/137waren Zwischenstände und werden nicht addiert. Der erste Compilerlauf zeigte den bestehenden Object-Rückgabetyp von CommandEvidence.withReceipt; Rückgabe auf geprüfte Map-Form angepasst und danach erfolgreich neu kompiliert.

Node-Endstand: **25/25 PASS**. Tatsächliche unabhängige Dateihandle-Lesungen auf eigenen temporären Dateien mit ausdrücklich synthetischen Bytes, kein Dateiformat-PASS. Java-Modellreceipts werden als solche konsumiert. Unbekannter Save, unbekannter Getter nach bekanntem Save, Scopewechsel, Timeout, Abbruch, falscher Root, persönliche Tabs, Save As, falscher/zwischenzeitlich veränderter Dateipfad, fehlende Journale, fehlende Aktionsevidenz und falscher Sitzungskontext geprüft. Netzwerk-/Listener-/Subprozesswächter0Versuche. Frühere19Nodefälle nicht zusätzlich zählen.

## Was ausdrücklich nicht nachgewiesen ist

Aktiver Dateipfad über Controller-API, aktueller Datei-/Projekt-Zuordnungsbeweis allein durch dieses Modul, Verursachung der Dateischreibwirkung, vollständiger musikalischer Projektinhalt, tatsächlicher Reopen und vollständiger MCP-Save. Auch positive Ergebnisse setzen diese Flags false. Die Komponenten sind Vorarbeit für einen spezialisierten Abschluss; kein Umgehen der generischen Action-Quarantäne und keine Freigabe nativer Fortsetzung im gehaltenen Bereich.

Der tatsächliche GUI-Save der vorherigen Produktionswelle bleibt ein separater nativer Teilnachweis. Neue Offline-Fälle erklären oder reparieren weder den historischen Nachbardauerfehler noch die Arranger-Platzierung. Aktuelle native Matrix weiterhin19PARTIAL/172NOT_TESTED/0FULL bei191Tools und1228Varianten. Kern409Dateien, eingefrorene793Dateien,13a-Fallback, eigener a008-Savestand und historische Journale erneut gehasht und unverändert.

## Nächster konkreter Integrationsschritt

Unterstützten eigenen Dateiadmissionsweg mit aktuell beobachteter Datei/Scopebindung ausführen können; danach einen dedizierten Dispatcher- und MCP-Pfad samt Fehler-/Deadline-/Cancellationeinbindung implementieren und als eine gebündelte Änderung kompilieren/paketieren. Bestehenden generischen Actionvertrag und alle191Tools erhalten. Vollständige SDK-/HTTP-/Controllerintegration prüfen. Native Abnahme ausschließlich nach sicherer gesonderter Auflösung des gehaltenen Bereichs, in eindeutig eigener TEST-Umgebung und mit Datei-/Inhalts-/Reopen-Nachweisen. Kein blindes Wiederholen vorhandener Aufträge.

Quellen/Hashes/Klassen/Prüfbelege: PROJECT_SAVE_STAGED_COMPONENTS_OFFLINE_VERIFIED_20261019.json. Ausführlicher Komponentenvertrag: drafts/project-save-20261019/README.md.
`;
await write(reportPath,report);
const start='<!-- project-save-staged-current:start -->',end='<!-- project-save-staged-current:end -->';
const block=`${start}
## Aktuelle Offline-Entwicklung: spezialisierter Save-Baustein

19.10.: Java-Operation für genau eine Save-Action und einen stabilen dirty→clean-Übergang plus Host-Koordinator implementiert.42Java-Modellfälle/138Assertions und25Nodefälle mit tatsächlichen sicheren Datei-Handle-Lesungen PASS. Noch nicht im Java-Dispatcher/MCP-Katalog registriert, nicht paketiert/installiert. Aktueller cc53b7-Produktbaum409/Archiv793 unverändert; kein Vollbuild oder neues natives RPC. Dateipersistenz, tatsächlicher Reopen und MCP-Save bleiben ausdrücklich unbestätigt;19PARTIAL/172NOT_TESTED/0FULL unverändert. Reopen-UNKNOWN bleibt gehalten.

[Ergebnis und Integrationsgrenzen](${resolve(root,reportPath).replaceAll('\\','/')}); [gehashte Prüfbelege](${resolve(root,proofPath).replaceAll('\\','/')}). Historische drei Script-only-Metadatenfehler sind bereits seit97df korrigiert; keine doppelte Reparatur. Die frühere Persistenz-API-Analyse ist ein datierter Archivstand.
${end}`;
const checkpointPath='docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json',checkpoint=await json(checkpointPath);
const affected=['HANDOVER.md','PROGRESS.md','TEST_RESULTS.md','BUG_CLUSTER_BACKLOG.md','BITWIG_API_LIMITATIONS.md','docs/G2_G4_G5_GROUP_HANDOVER_20261018.md',...checkpoint.secondBrainPendingDocuments.map(x=>x.path)];
async function insert(path){let t=await read(path);const a=t.indexOf(start),b=t.indexOf(end);if(a>=0&&b>=a)t=t.slice(0,a)+t.slice(b+end.length);const n=t.indexOf('\n');await write(path,t.slice(0,n+1)+'\n'+block+'\n'+t.slice(n+1));}
for(const path of affected)await insert(path);
const historical='docs/PROJECT_PERSISTENCE_API_FINDINGS_20261018.md',archive='docs/documentation-history/PROJECT_PERSISTENCE_API_FINDINGS_PRE_STAGE_20261019.md';
const old=await read(historical);await mkdir(resolve(root,'docs/documentation-history'),{recursive:true});
if(!old.startsWith('> Historischer Bericht')){
 await writeFile(resolve(root,archive),old,{flag:'wx'});
 await write(historical,`> Historischer Bericht für38887 am18.10.2026. Die drei genannten Script-only-Metadatenfehler sind im späteren97df und aktuellencc53b7 bereits korrigiert. Offline-Sperre/Vaultzugriff und native Nachweise im Bericht sind damaliger Stand. Aktuell: eigene native Teilproduktion und GUI-Save bestätigt, Reopen gehalten; spezialisierte Save-Komponenten offline implementiert, noch nicht integriert. Siehe [aktuellen Save-Bericht](${resolve(root,reportPath).replaceAll('\\','/')}) und [unveränderte Originalfassung](${resolve(root,archive).replaceAll('\\','/')}).\n\n`+old);
}
const brainPath='C:/Users/JeXTCy-Razer/Documents/Obsidian Knowledge Hub/06_Musik/Bitwig API MCP - Native Produktion cc53b7 2026-10-19.md';
let synced=false,errorType=null;
try{let t=await readFile(brainPath,'utf8');const a=t.indexOf(start),b=t.indexOf(end);if(a>=0&&b>=a)t=t.slice(0,a)+t.slice(b+end.length);const n=t.indexOf('\n');t=t.slice(0,n+1)+'\n'+block+'\n'+t.slice(n+1);await writeFile(brainPath,t,'utf8');assert.equal(hash(await readFile(brainPath)),hash(Buffer.from(t)));synced=true;}catch(error){errorType=error?.constructor?.name??'Error';}
const brainProof='docs/PROJECT_SAVE_STAGED_SECOND_BRAIN_SYNC_20261019.json';await dump(brainProof,{timestamp:new Date().toISOString(),currentStagedSaveSummarySynced:synced,note:brainPath,sha256:synced?hash(await readFile(brainPath)):null,allHistoricalPendingExportsSynced:false,errorType,securityOrAclChanges:0});
// Prior dated synchronization receipts retain their original bytes. Their
// hashes describe the note at that time; the current checkpoint points here.
for(const path of [checkpointPath,'docs/NATIVE_CONDITIONAL_RELEASE_PREFLIGHT_20261018.json']){
 const c=await json(path);assert.equal(c.currentScopeHeld,true);assert.equal(c.nativeActionsAllowed,false);
 c.timestamp=new Date().toISOString();c.latestStagedSaveDevelopment={path:proofPath,sha256:await sha(proofPath),findings:reportPath,findingsSha256:await sha(reportPath),javaModelCases:42,javaAssertions:138,nodeCases:25,registered:false,packaged:false,nativeVerified:false};
 c.latestOfflineSecondBrain={path:brainProof,sha256:await sha(brainProof),currentPreparationSynced:synced};
 c.documents=await Promise.all(c.documents.map(async x=>({...x,sha256:await sha(x.path)})));c.secondBrainPendingDocuments=await Promise.all(c.secondBrainPendingDocuments.map(async x=>({...x,sha256:await sha(x.path)})));
 c.handoverSha256=await sha('docs/G2_G4_G5_GROUP_HANDOVER_20261018.md');await dump(path,c);
}
console.log(JSON.stringify({status:'STAGED_SAVE_COMPONENTS_DOCUMENTED_NO_NATIVE_ACTIONS',documentsUpdated:affected.length,secondBrainCurrentSummarySynced:synced,nativeCalls:0,fullGoalComplete:false}));
