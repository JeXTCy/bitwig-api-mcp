import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const sha=b=>createHash('sha256').update(b).digest('hex');
const prior=await json('docs/B89_G2_G3_CURRENT_CHECKPOINT_20261015.json');
const boundary=await json('docs/B89_G1_HUMAN_BOUNDARY_PRESERVATION_20261016.json');
const host=await json('docs/B89_ISOLATED_MIDI_HOST_CLOSED_20261015.json');
const offline=await json('docs/B89_OBSERVED_COLOR_OFFLINE_CLASS_READBACK_20261015.json');
const stop=await json('docs/B89_G1_COLOR_TARGET_UNKNOWN_STOP_20261015.json');
const jp=stop.receiptSource,j=await json(jp);
assert.equal(sha(await readFile(jp)),stop.receiptSourceSha256);
assert.equal(j.unknown,true);assert.equal(j.actions.length,98);
assert.equal(j.writesStarted,5);assert.equal(j.confirmedSemanticWriteRequests,4);
assert.equal(j.actions.at(-1).result.executed,true);
assert.equal(j.actions.at(-1).result.executionUnknown,false);
assert.equal(j.session.ownSessionTerminated,false);
assert.equal(host.before.pending,0);assert.equal(host.before.connected,false);
assert.equal(host.metrics.closed,true);assert.equal(host.metrics.receiptsWritten,7939);
assert.equal(host.lastKnownInstance,j.extensionInstanceId);
assert.equal(sha(await readFile(boundary.preservedCopy.path)),boundary.currentMain.sha256);
assert.equal(sha(await readFile(boundary.lastVerifiedSavedBackup.path)),prior.project.sha256);
assert.equal(sha(await readFile(offline.report)),offline.reportSha256);
assert.equal(sha(await readFile(prior.matrix)),prior.matrixSha256);
for(const d of prior.documents)assert.equal(sha(await readFile(d.path)),d.sha256,d.path);
const matrix=await json(prior.matrix),byName=new Map(matrix.entries.map(e=>[e.tool,e]));
for(const [i,a] of j.actions.entries()){
 const v=a.result,e=byName.get(a.name);assert.ok(e&&v);
 const failed=i===97;
 if(!failed){assert.equal(v.success,true);assert.notEqual(v.executionUnknown,true);if(a.dryRun){assert.ok(['DRY_RUN','DRY_RUN_VALIDATED'].includes(v.state));assert.equal(v.executed,false);}else assert.equal(v.verified,true);}
 const status=failed?'UNKNOWN_PARTIAL_EFFECT':'PASS_PARTIAL';
 const evidence={receipt:jp,actionIndex:i,arguments:a.args,status,expectedScope:j.expectedScope,buildId:j.buildId,extensionInstanceId:j.extensionInstanceId,writeRequest:a.write===true,dryRun:a.dryRun===true,navigation:false,claimScope:failed?'Known one public setter execution; requested color target unverified. No native followup.':a.write?'Only recorded own empty fixture creation or mute/arm/name and independent checks before color stop; no cleanup or post-stop music proof.':'Only this recorded read or native guarded dry-run; no full tool acceptance.'};
 e.nativeEvidence.push(evidence);e.status=status;e.fullyAccepted=false;
 for(const variant of e.variants){
  if(Object.entries(variant.selector??{}).every(([k,value])=>Object.hasOwn(a.args??{},k)&&JSON.stringify(a.args[k])===JSON.stringify(value))){variant.nativeEvidence.push(evidence);variant.lastNativeStatus=status;variant.feasibilityStatus=status;variant.fullyAccepted=false;}
 }
}
matrix.timestamp=new Date().toISOString();matrix.status='G1_COLOR_TARGET_UNKNOWN_OLD_SCOPE_HELD_AFTER_HUMAN_PROCESS_BOUNDARY';
matrix.previousMatrix=prior.matrix;matrix.previousMatrixSha256=prior.matrixSha256;
for(const key of ['toolActions','nativeToolActions','nativeBackedToolActions'])matrix[key]+=j.actions.length;
matrix.semanticWriteRequests+=j.writesStarted;matrix.confirmedSemanticWriteRequests+=j.confirmedSemanticWriteRequests;matrix.dryRunRequests+=j.dryRuns;
matrix.unknowns=1;matrix.nativeApiExecutionUnknowns=0;matrix.targetEffectUnknowns=1;matrix.passFull=0;
matrix.knownUnfixedHistoricalClusters.push('COLOR_TARGET_MISMATCH requested RGB32/64/128 vs public readback40/77/151; exact cause UNKNOWN; strict validator rejects correctly offline.');
matrix.journalDigests.push({path:jp,sha256:sha(await readFile(jp)),status:j.status,actions:j.actions.length,elapsedMs:j.elapsedMs});
matrix.counts={};for(const e of matrix.entries)matrix.counts[e.status]=(matrix.counts[e.status]??0)+1;
assert.deepEqual(matrix.counts,{NOT_TESTED:170,PASS_PARTIAL:20,UNKNOWN_PARTIAL_EFFECT:1});
assert.equal(matrix.toolActions,997);assert.equal(matrix.nativeBackedToolActions,996);assert.equal(matrix.semanticWriteRequests,18);assert.equal(matrix.confirmedSemanticWriteRequests,17);assert.equal(matrix.dryRunRequests,9);
const matrixPath='docs/B89_G1_COLOR_BOUNDARY_NATIVE_MATRIX_20261016.json';
await writeFile(matrixPath,JSON.stringify(matrix,null,2)+'\n',{flag:'wx'});
const delta=`<!-- b89-g1-color-boundary-current:start -->
## Aktuell: Farbziel ungeklärt, Bitwig beendet, Dateistände getrennt gesichert

Stand 16.10.2026. Diese Sektion ersetzt die älteren Fortsetzungsanweisungen zum laufenden Host. DEV B89 **${j.buildId}**, unveränderte Installation **${prior.archiveSha256}**. Letzte Instanz **${j.extensionInstanceId}** beendet. Bitwig-Prozessabwesenheit geprüft; eigener Host 51986/637024 anschließend kontrolliert beendet, EXIT0, pending0, Bridgejournal geschlossen. Kein neuer Build, Extensionwechsel, Appstart, GUI-/Browser-Aufruf oder natives RPC nach dem Farb-Stopp.

**G1 in derselben vorherigen Sitzung:** 98 Toolaktionen, 5 Schreibaufträge, 4 bestätigt, 1 DryRun. Eigene leere Instrumentspur erzeugt und unabhängig inventarisiert, mute=true, arm=false und neuer Name bestätigt. Anschließender Farbsetter einmal ausgeführt: angefordert RGB **32/64/128**, öffentlich zurückgelesen **40/77/151**. Ergebnis READBACK_MISMATCH, executed=true, executionUnknown=false, verified=false. Zielwirkung bleibt **UNKNOWN_PARTIAL_EFFECT**. Kein Retry, Undo, korrigierender Setter, Cleanup, Session-DELETE oder Save/Close durch den Agenten. Fixture **1c068deb-859f-44e4-9c5d-ae1a3a87850f** wurde nicht nachweislich gelöscht. Volume/Pan/Solo/Selection/Delete und abschließender Musikvergleich wurden nicht erreicht.

**Prozess-/Dateigrenze:** Nutzer kündigte Schließen ohne Speichern und Beenden an; Prozessabwesenheit bestätigt. Die bisherige Main-Datei änderte sich trotzdem auf **47b391dd82124c8ce93af4cd61e821dbad0d11f6f357a3c3e98f7293ea021235 / 63424 Byte**. Ursache und Inhalt bleiben ungeklärt; Verwerfen ist nicht bestätigt. Exklusive, hashgeprüfte Kopie: **${boundary.preservedCopy.path}**. Diesen 47b-Stand und den alten Farb-Scope nicht als Baseline öffnen oder weiterverwenden. Letzte unabhängig gespeicherte und wiedergeöffnete Sicherung unverändert: **${boundary.lastVerifiedSavedBackup.path}**, **${prior.project.sha256} / 61041 Byte**. Frühere e145/c04/7ff/82f-Sicherungen, Releases und fremde Extensions erhalten und erneut geprüft.

**Offline-Diagnose:** 28 Regressionprüfungen bestanden mit gegen B89-Archiv gehashten Produktionsklassen. Aufgezeichnete Farbabweichung wird für default/exact/publicRgb255 strikt abgewiesen; genau ein Setter, keine Zielumschreibung, keine Toleranzlockerung. Öffentlicher Color-Konstruktor liefert weiterhin #204080. Ursache im Host unbekannt; keine Palette-/Gamma-/Farbraumbehauptung und kein Produktfix daraus. Testtreiber-Archivpfad korrigiert; vorheriger Versuch scheiterte vor Kompilierung. Nur eine zusätzliche externe Testklasse kompiliert, kein vollständiger Build.

**Aktuelle historische Instanzmatrix:** **191 Tools / 1224 Varianten / 997 Toolaktionen = 996 nativ belegt + 1 lokaler Dateileser; 18 Schreibaufträge / 17 bestätigt / 1 ungeklärte Zielwirkung; 9 DryRuns / 10 Bindungsnavigationen; 20 PASS_PARTIAL / 1 UNKNOWN_PARTIAL_EFFECT / 170 NOT_TESTED / 0 PASS_FULL.** Ältere erfolgreiche G2/G3/MIDI-Persistenz und frühere 645e-Instanz bleiben getrennt belegt. Der neue Stop hebt keine früheren Nachweise auf; nach dem Stop gibt es keinen neuen Musik-/Persistenznachweis.

**Fortsetzung:** ausschließlich neue exklusive eigene TEST-Kopie aus unveränderter 9dc-Sicherung, neuer Host/Bridgejournal und neue Extension-Instanz; zunächst Projekt/Root/Tracks/alle vier musikalischen Inhalte frisch belegen. Alte Pässe nicht übertragen. Für den folgenden Gruppensurvey Farbe zurückstellen und nützliche unabhängige G4/G5- bzw. Spuren-/Mixerfunktionen priorisieren. Bekannten DeviceBank-Enum-Pfad nicht wiederholen; kein Alias für Monitoring, keine globalen MIDI/Panic/Reset-Aktionen. UNKNOWN-Regeln gelten unverändert. Kein Extensiontausch erforderlich, solange Produktquellen unverändert sind.

Autoritativ: **docs/B89_G1_COLOR_TARGET_UNKNOWN_STOP_20261015.json**, **docs/B89_G1_HUMAN_BOUNDARY_PRESERVATION_20261016.json**, **${matrixPath}**, **docs/B89_OBSERVED_COLOR_OFFLINE_CLASS_READBACK_20261015.json**. 7939 lückenlose RPC-Receipts, kein neues RPC nach Stopp. Lokale Second-Brain-Pendingdateien aktualisiert; Vault wegen bestehender Policy nicht beschrieben, **secondBrainSynced=false**. Vollständiges Hauptziel weiter unvollständig.
<!-- b89-g1-color-boundary-current:end -->

`;
const dir='builds/b89-g1-color-boundary-doc-backup-20261016';await mkdir(dir,{recursive:false});
const documents=[];
for(const d of prior.documents){const bytes=await readFile(d.path),backup=dir+'/'+d.path.replace(/[\\/:]/g,'_');await writeFile(backup,bytes,{flag:'wx'});await writeFile(d.path,delta+bytes.toString('utf8'));documents.push({path:d.path,sha256:sha(await readFile(d.path)),backup,previousSha256:sha(bytes)});}
const checkpoint={timestamp:new Date().toISOString(),status:matrix.status,buildId:j.buildId,archiveSha256:prior.archiveSha256,lastExtensionInstanceId:j.extensionInstanceId,hostRunning:false,bitwigRunning:false,buildRunning:false,oldScopeHeld:true,newNativeRpcAfterStop:0,boundary,matrix:matrixPath,matrixSha256:sha(await readFile(matrixPath)),counts:matrix.counts,toolActions:997,nativeBackedToolActions:996,localOnlyToolActions:1,semanticWriteRequests:18,confirmedSemanticWriteRequests:17,dryRunRequests:9,project:boundary.lastVerifiedSavedBackup,currentChangedMainAccepted:false,offlineRegression:'docs/B89_OBSERVED_COLOR_OFFLINE_CLASS_READBACK_20261015.json',documents,bridgeLog:{...stop.bridgeLog,stillOpenForAppend:false},guiMetrics:prior.guiMetrics,fullGoalComplete:false,secondBrainSynced:false};
await writeFile('docs/B89_G1_COLOR_BOUNDARY_CURRENT_CHECKPOINT_20261016.json',JSON.stringify(checkpoint,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:checkpoint.status,documents:documents.length,counts:matrix.counts,actions:997,confirmedWrites:17,hostClosed:true,oldScopeHeld:true,secondBrainSynced:false}));
