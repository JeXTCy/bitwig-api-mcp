import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';

const sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const old=await json('docs/BB38_LOOP_MIXER_CURRENT_CHECKPOINT_20261016.json');
const install=await json('docs/BB38_INSTALLED_HASH_READBACK_20261016.json');
const protection=await json('docs/LAUNCHER_SURVEY_CLUSTER_BUILD_PRESTART_20261016.json');
const names=['G6_METER_POSITION_GROUP','TRANSPORT_SAVE_BEFORE','TRANSPORT_SAVE_AFTER','TRANSPORT_SAVED_REOPENED'];
const runs=[];
for(const name of names){
  const path='docs/NATIVE_BB38_LOOP_MIXER_'+name+'_20261016.json';
  const bytes=await readFile(path),run=JSON.parse(bytes);
  assert.equal(run.buildId,old.buildId);
  assert.equal(run.extensionInstanceId,old.extensionInstanceId);
  assert.equal(run.unknown,false);
  assert.ok(run.finishedAt);
  assert.equal(run.session.ownSessionTerminated,true);
  assert.equal(run.session.unresolvedRequests,0);
  assert.ok(!run.pendingIndependentWriteCheck);
  runs.push({path,sha256:sha(bytes),run});
}
const [transport,before,saved,reopened]=runs.map(r=>r.run);
assert.equal(transport.allSignatureAndPositionValuesReturned,true);
assert.equal(transport.allNineOriginalPublicFieldsReturned,true);
assert.equal(saved.projectUnmodifiedAndFileVerified,true);
assert.equal(reopened.timeSignatureAndPositionSavedReopenVerified,true);
assert.equal(reopened.loopAndBothMixerTracksSavedReopenVerified,true);
assert.equal(reopened.allNineImportedPublicFieldsSavedReopenVerified,true);
assert.equal(reopened.projectModifiedAfter,false);
assert.equal(before.file.sha256,old.savedFile.sha256);
assert.equal(sha(await readFile(saved.file.path)),saved.file.sha256);
assert.equal(sha(await readFile(saved.file.postCopy)),saved.file.sha256);
assert.equal(sha(await readFile(old.savedFile.postCopy)),old.savedFile.sha256);
assert.equal(sha(await readFile(old.originalSavedBackup.path)),old.originalSavedBackup.sha256);
for(const receipt of old.receipts)assert.equal(sha(await readFile(receipt.path)),receipt.sha256);
assert.equal(sha(await readFile(old.matrix)),old.matrixSha256);
assert.equal(sha(await readFile(old.handover)),old.handoverSha256);
for(const f of protection.protectedFiles)assert.equal(sha(await readFile(f.path)),f.sha256);
assert.equal(sha(await readFile(install.target)),install.archiveSha256);
assert.equal(sha(await readFile(install.source)),install.archiveSha256);
assert.equal(sha(await readFile(install.previousArchiveBackup)),install.previousArchiveSha256);
// Recompute the existing build digest; no compile, process restart or native call.
const dev=resolve('release-candidates/note-preflight-evidence-20261010');
const digest=createHash('sha256');let sourceFiles=0;
async function walk(folder){
  for(const item of(await readdir(folder,{withFileTypes:true})).sort((a,b)=>a.name.localeCompare(b.name))){
    const p=join(folder,item.name);
    if(item.isDirectory())await walk(p);
    else if(/\.(java|mjs|json)$/.test(item.name)){digest.update(p.slice(dev.length));digest.update(await readFile(p));sourceFiles++;}
  }
}
await walk(join(dev,'src'));await walk(join(dev,'extension'));
digest.update(await readFile(join(dev,'package-lock.json')));
assert.equal(digest.digest('hex'),old.buildId);
assert.equal(sourceFiles+1,old.sourceHashFilesPlusLock);
const health=await fetch('http://127.0.0.1:8875/health',{signal:AbortSignal.timeout(5000)}).then(r=>r.json());
assert.equal(health.bitwigConnected,true);
assert.equal(health.state.buildId,old.buildId);
assert.equal(health.state.extensionInstanceId,old.extensionInstanceId);
assert.equal(health.state.projectName,old.expectedScope.project);
assert.equal(health.pendingCommands,0);
assert.equal(health.nativeSafety.quarantined,false);

const matrix=await json(old.matrix);
const runtime=new Map(reopened.runtimeTools.map(t=>[t.name,t]));
assert.equal(runtime.size,191);assert.equal(reopened.runtimeResources.length,2);
let variantRowsWithEvidence=0;
for(const e of matrix.entries){
  assert.equal(sha(JSON.stringify(runtime.get(e.tool).inputSchema)),e.schemaSha256,e.tool);
  for(const {path,run}of runs)for(const [actionIndex,a]of run.actions.entries())if(a.name===e.tool){
    assert.equal(a.result.success,true);
    if(!a.dryRun)assert.equal(a.result.verified,true);
    if(a.write)assert.ok(run.cases.some(c=>c.actionIndex===actionIndex&&c.status==='PASS_PARTIAL'));
    e.nativeEvidence.push({receipt:path,actionIndex,arguments:a.args,status:'PASS_PARTIAL',expectedScope:run.expectedScope,buildId:old.buildId,extensionInstanceId:old.extensionInstanceId,writeRequest:a.write===true,dryRun:a.dryRun===true,navigation:a.navigation===true,nativeExecutionUnknown:false,claimScope:a.dryRun?'Native validated dry-run only; no setter.':a.write?'Exact requested own TEST value plus independent readback and neighbor checks.':'Exact public native read or declared binding navigation only.'});
  }
  e.status=e.nativeEvidence.length?'PASS_PARTIAL':'NOT_TESTED';e.fullyAccepted=false;
  for(const v of e.variants){
    v.fullyAccepted=false;
    v.nativeEvidence=e.nativeEvidence.filter(a=>Object.entries(v.selector??{}).every(([path,wanted])=>{
      let actual=path.split('.').reduce((x,k)=>x?.[k],a.arguments);
      if(actual===undefined){const defs=(e.argumentCoverage??[]).filter(x=>x.path===path&&Object.hasOwn(x,'default'));if(defs.length&&defs.every(x=>JSON.stringify(x.default)===JSON.stringify(defs[0].default)))actual=defs[0].default;}
      return JSON.stringify(actual)===JSON.stringify(wanted);
    }));
    v.lastNativeStatus=v.nativeEvidence.length?'PASS_PARTIAL':'NOT_TESTED';
    v.feasibilityStatus=v.nativeEvidence.length?'PASS_PARTIAL':v.plannedFeasibilityStatus??'NOT_TESTED';
    if(v.nativeEvidence.length)variantRowsWithEvidence++;
  }
}
const counts={NOT_TESTED:0,PASS_PARTIAL:0,FAIL_CONFIRMED:0,UNKNOWN_PARTIAL_EFFECT:0};
for(const e of matrix.entries)counts[e.status]++;
const actions=old.toolActions+runs.reduce((n,{run})=>n+run.actions.length,0);
const writes=old.confirmedSemanticWriteRequests+runs.reduce((n,{run})=>n+(run.confirmedSemanticWriteRequests??run.writesStarted??0),0);
const dry=old.dryRuns+runs.reduce((n,{run})=>n+(run.dryRuns??0),0);
const nav=old.navigationRequests+runs.reduce((n,{run})=>n+(run.navigationRequests??0),0);
assert.equal(actions,1827);assert.equal(writes,18);assert.equal(dry,16);assert.equal(nav,12);
const receipts=[...old.receipts,...runs.map(({path,sha256})=>({path,sha256}))];
const status='BB38_LOOP_MIXER_SIGNATURE_POSITION_AND_SECOND_SAVE_REOPEN_NATIVE_VERIFIED';
Object.assign(matrix,{timestamp:new Date().toISOString(),status,counts,toolActions:actions,nativeToolActions:actions,nativeBackedToolActions:actions,semanticWriteRequests:writes,confirmedSemanticWriteRequests:writes,dryRunRequests:dry,navigationRequests:nav,preparationDisarmSetters:2,variantRowsWithEvidence,journalDigests:receipts,fullGoalComplete:false});
const matrixPath='docs/BB38_LOOP_MIXER_TRANSPORT_NATIVE_MATRIX_20261016.json';
const handover='docs/LOOP_MIXER_TRANSPORT_SURVEY_HANDOVER_20261016.md';
const checkpointPath='docs/BB38_LOOP_MIXER_TRANSPORT_CURRENT_CHECKPOINT_20261016.json';
const report=`# Bitwig MCP – Loop, Mixer, Taktart und Position, 16.10.2026

## Ziel und Stand

Zusammengehörige native Funktionen in einer Bitwig-Sitzung prüfen, unabhängige Rücklesungen und Nachbarkontrollen vor jedem weiteren Schreibschritt. Original20 + Ergänzungen0–7 + Native8 + Reset8 bleiben vollständig offen; kein Gesamtabschluss.

DEVBuild **${old.buildId}**, Archiv **${install.archiveSha256}**, Instanz **${old.extensionInstanceId}**. Projekt **${old.expectedScope.project}**, Root **${old.expectedScope.projectRootId}**, Source **${reopened.sourceTrackId}**, Secondary **${reopened.secondaryTrackId}**. Eigener Host **exec39321**, HTTP8875/Bridge8876, Standard-Subscriber-Gate aktiv. Zuletzt verbunden/pending0/quarantine=false, projektbezogen Modified=false nach Wiederöffnen. Bitwig und Host laufen.

**${actions} native Toolaktionen, ${writes} bestätigte semantische Schreibaufträge, ${dry} DryRuns und ${nav} deklarierte Bindungsnavigationen.** 191 Runtimeverträge/2 Ressourcen quellenidentisch. **${counts.PASS_PARTIAL} PASS_PARTIAL / ${counts.NOT_TESTED} NOT_TESTED / 0 FAIL / 0 UNKNOWN / 0 PASS_FULL** in dieser Instanz. ${variantRowsWithEvidence} Variantenzeilen mit konkreter Evidenz; der vollständige Katalog enthält 1224 Varianten. Teilnachweise sind keine Vollabnahme. Frühere Instanzen bleiben getrennt.

## Durchgeführt und verifiziert

- G6 Loop: Start+2, Dauer+4 bei disabled, frisch geplante Rücksetzung; Enabled true im Stillstand und anschließend false. Zwei unabhängige Loopreads nach jedem Setter.
- G1 Mixer: Volume/Pan beider eigenen stummgeschalteten Tracks um .025 normalisiert verändert und gezielt zurückgesetzt; je zwei unabhängige Getter sowie alle anderen Mixerwerte kontrolliert. Raw und Display nur tatsächlich gelesen, keine abgeleitete dB-Zuordnung.
- G5 Leser: alle vier Parameter.hasAutomation, je vier Modulationssamples, beide Sendbanken, ProjectMix und PerformanceMix. Keine Automation geschrieben.
- Zusätzlich G6 Taktart: **4/4 → 3/4 → 4/4**, jedes Mal frische Vorbedingungen, DryRun, positiver Setter und unabhängige Rücklesungen einschließlich Text/Zähler/Nenner/Ticks. Ticks16 erhalten.
- Zusätzlich G6 relative Position: **0 → 1 → 0 Viertelnote** über öffentliches Transport.incPosition(double,false). **Transport.getPosition und Transport.playPosition** unabhängig zweimal bestätigt; keine Aussage über eine zusätzliche GUI-Markeridentität.
- Nach allen Writes neun öffentliche Notenfelder, Leerzelle, beide Slotinventuren, übrige Transport-/Loop-/Mixerwerte kontrolliert. Zwei explizite Secondary-Disarms zählen zu den18 bestätigten Schreibaufträgen.
- Zwei echte Saves ausschließlich am eigenen TEST-Tab, jeweils Modified=false plus Dateihash und neue exklusive Sicherung. Jeweils eigener TEST-Tab geschlossen und genaue Datei wiedergeöffnet. Abschließend vier Clipinhalte, alle neun öffentlichen Notenfelder, vier Mixerwerte einschließlich Raw/Display, Loop, Taktart und beide Positionsgetter erneut bestätigt.

## Dateien und Schutz

Aktuelle Main-Datei: **${saved.file.path}**. SHA256 **${saved.file.sha256}**, ${saved.file.bytes} Byte. Letzte geprüfte Sicherung **${saved.file.postCopy}**, gleicher Hash. Frühere Sicherungen **${old.savedFile.postCopy}** (${old.savedFile.sha256}) und **${old.originalSavedBackup.path}** (${old.originalSavedBackup.sha256}) bleiben unverändert.

392 Quell-/Lockdateien erneut auf den Builddigest geprüft; installiertes Archiv, DEV-Archiv, EC8-Fallback und sechs geschützte Dateien unverändert. Produktcode unverändert; neue Treiber und Dokumentation nur außerhalb DEV. Kein Vollbuild, Extensionwechsel oder Bitwig-Neustart nach dem erfolgreichen Start. Letzter vollständiger Build der vorigen Fixwelle: 3470 Node/SDK/HTTP-Tests und147 Java-Testklassen; hier nicht erneut ausgeführt.

Ein erfolgloser direkter App.exe-Start zuvor lieferte Portable6.0 und die Launcher-Fehlermeldung ohne Projekt-/MCP-Zugriff. Danach exakter **C:/Program Files/Bitwig Studio/Bitwig Studio.exe**6.1.0.22652 erfolgreich. Künftig diesen Launcher verwenden. Insgesamt ein erfolgreicher Start plus ein Fehlstart, drei Projektöffnungen, zwei TEST-Tab-Closes und zwei Saves. Kein BrowserUse. Startupdetails siehe BB38_LOOP_MIXER_STARTUP_20261016.json.

## Bekannte Fehler und Grenzen

Historischer Accent-Schreibfehler .625 angefordert/.5 zurückgelesen bleibt ungelöst; keine Wiederholung. DeviceBank-Enum, TrackMonitoring auto/AUTO, Farbmapping, Selectionobserver-Registrierung sowie Activity/Meter-Stale-Callbacks bleiben getrennte offene Cluster. Aus dieser sauberen Instanz folgt keine Reparatur dieser Fehler.

Audioengine sichtbar inaktiv; nicht aktiviert oder konfiguriert. Kein Playback-, hörbarer Audio-, Arrangementregion- oder Exportnachweis. Arrangerloop wurde gezielt geändert und zurückgesetzt. Keine neuen Plugins, Instrumente, Hardware-, Treiber- oder Sicherheitsänderungen.

Parallel offenes **New 1** war sichtbar verändert und bleibt geschützt. Frühere Verwerfungsfreigaben bezogen sich auf zuvor beendete Instanzen. Der aktuelle saubere TEST-Stand bleibt für weitere passende Gruppen offen. Vault laut Projektregel read-only; nur vier lokale Dateien unter docs/second-brain-pending/g5-observer-budget-20261015 aktualisiert, **secondBrainSynced=false**.

## Fortsetzung ohne Neustart

Zuerst passive Health-/Build-/Instanz-/Projektprüfung und frische Root-/Track-/Mute-/Arm-/Transportvorbedingungen. Letzter neuer Bindungskontext steht in **${runs[3].path}**, muss vor Writes frisch geprüft werden. Bindungsnavigation beim Wiederöffnen kann Secondary arm=true setzen, obwohl Modified=false; nicht aus Modified auf Arm schließen.

Als nächster unabhängiger G2-Block kommen Clip-LoopEnabled und PlayRange in Betracht, nachdem öffentliche Getter, Grenzen und Kontextänderungen offline geprüft sind. Vorbild scripts/native-b89-g2-playback-group-20261015.mjs. Kein blindes Cliplaunch bei ungeklärter Audioengine-Voraussetzung. Bekannte Accent-/DeviceBank-/Selection-/Color-/Monitoring-/Activity-/Meter-Pfade überspringen, gemeinsame Ursachen offline gebündelt untersuchen. Unbekannte Ausführung, stale Identity oder ungeklärte Schreibwirkung: sofort stoppen, kein Retry/Undo/Save/Close/SessionDELETE.

Host nur nach sicherem Bitwigende und passiven Guards beenden: BB38_LOOP_MIXER_HOST_CLOSE_REQUEST_20261016.json mit buildId, expectedExtensionInstanceId=null und expectedLastKnownInstanceId=${old.extensionInstanceId}; Close-Receipt und exec39321 bis EXIT0 prüfen. Keine automatischen Aktionen am geschützten New1.

## Belege und geänderte Dokumente

Aktueller Checkpoint **${checkpointPath}**, Matrix **${matrixPath}**, zwölf unveränderte Einzeljournale in der Receiptliste. Core-Checkpoint/Matrix bleiben als historische Meilensteine erhalten. 23 bestehende Markdown-Dateien erhalten einen eindeutigen aktuellen Verweis; genaue Liste und Hashes im Checkpoint. Vorherige Fassungen unter builds/bb38-loop-mixer-transport-doc-backup-20261016. GUI-Nachweise liegen in der Sitzung; native Einzelbelege wurden nicht nachträglich umgeschrieben.
`;
const delta=`<!-- bb38-loop-mixer-transport-current:start -->
## Aktuell: Loop, Mixer, Taktart und Position nativ bestätigt

16.10.2026, Instanz **${old.extensionInstanceId}**: **${actions} Toolaktionen/${writes} bestätigte Writes/${dry} DryRuns/${nav} Bindungsnavigationen**, ${counts.PASS_PARTIAL} PASS_PARTIAL/${counts.NOT_TESTED} NOT_TESTED/0FAIL/0UNKNOWN/0PASS_FULL. Zusätzlich Taktart4/4→3/4→4/4 und relativePosition0→1→0 unabhängig bestätigt. Zweites Save/Reopen prüft erneut neun Notenfelder, vier Clipinhalte, Loop und beide Mixertracks sowie Taktart/beide Positionsgetter. Aktuelle Sicherung **${saved.file.sha256}/${saved.file.bytes}Byte**. Keine neuen Builds/Extensionwechsel/Neustarts. Gesamtziel/Audio/Export und historische Fehlercluster bleiben offen.

Aktuelle Übergabe **${handover}**, Checkpoint **${checkpointPath}**, Matrix **${matrixPath}**. Bitwig/Host39321 laufen, zuletzt pending0/quarantine=false/Modifiedfalse. New1 geschützt; frische Scope-/Arm-/Kontextprüfung vor weiteren Writes. SecondBrain nur lokal vorgemerkt, secondBrainSynced=false. Nachfolgende Meilensteine sind historisch; ihre Fortsetzungshinweise werden durch die aktuelle Übergabe ersetzt.
<!-- bb38-loop-mixer-transport-current:end -->

`;
// All checks above precede document changes; immutable receipts stay untouched.
await writeFile(matrixPath,JSON.stringify(matrix,null,2)+'\n',{flag:'wx'});
await writeFile(handover,report,{flag:'wx'});
const dir='builds/bb38-loop-mixer-transport-doc-backup-20261016';
await mkdir(dir,{recursive:false});const documents=[];
for(const d of [...old.documents,{path:old.handover,sha256:old.handoverSha256}]){
  const bytes=await readFile(d.path);assert.equal(sha(bytes),d.sha256,d.path);
  const backup=dir+'/'+d.path.replace(/[\\/:]/g,'_');
  await writeFile(backup,bytes,{flag:'wx'});await writeFile(d.path,delta+bytes.toString('utf8'));
  const updated=await readFile(d.path);assert.ok(updated.toString('utf8').startsWith(delta));
  documents.push({path:d.path,sha256:sha(updated),backup,previousSha256:sha(bytes)});
}
const bridge=await readFile(old.bridgeLog.path);
const result={...old,timestamp:new Date().toISOString(),status,toolActions:actions,confirmedSemanticWriteRequests:writes,dryRuns:dry,navigationRequests:nav,counts,savedFile:saved.file,previousSavedFile:old.savedFile,timeSignatureAndPositionSavedReopenVerified:true,allSignatureAndPositionValuesReturned:true,projectOpenSubmissions:3,saveSubmissions:2,ownTestTabCloseSubmissions:2,passiveHealth:{bitwigConnected:health.bitwigConnected,state:{projectName:health.state.projectName,buildId:health.state.buildId,extensionInstanceId:health.state.extensionInstanceId},pendingCommands:health.pendingCommands,nativeSafety:health.nativeSafety},bridgeLog:{path:old.bridgeLog.path,snapshotSha256:sha(bridge),bytes:bridge.length,lines:bridge.toString('utf8').trim().split('\n').length,stillOpenForAppend:true},matrix:matrixPath,matrixSha256:sha(await readFile(matrixPath)),receipts,documents,handover,handoverSha256:sha(await readFile(handover)),historicalCoreCheckpoint:'docs/BB38_LOOP_MIXER_CURRENT_CHECKPOINT_20261016.json',arrangerRegionsEdited:false,arrangerLoopChangedAndReturned:true,resumeNextStep:'Reuse clean running8a TEST and ownedhost39321. Offline inspect G2 loopEnabled/playRange guards and context changes, then fresh scope/arm/binding reads before independent cases. No playback with unproven engine prerequisite; skip historical error clusters. No build/swap/restart needed.'};
delete result.arrangementEdited;
await writeFile(checkpointPath,JSON.stringify(result,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status,actions,writes,dryRuns:dry,navigation:nav,counts,variantRowsWithEvidence,documents:documents.length,savedSha256:saved.file.sha256,hostRunning:true,secondBrainSynced:false}));
