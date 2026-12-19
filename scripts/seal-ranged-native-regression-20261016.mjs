import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const old=await json('docs/RANGED_REGRESSION_BLOCKED_CHECKPOINT_20261016.json');
const prep=await json('docs/RANGED_REGRESSION_OPENED_SCOPE_20261016.json');
const paths=['docs/NATIVE_RANGED_REGRESSION_BASELINE_20261016.json','docs/NATIVE_RANGED_REPAIRED_GROUP_20261016.json','docs/NATIVE_RANGED_INDEPENDENT_READ_SURVEY_20261016.json'];
const runs=[];
for(const path of paths){const b=await readFile(path),run=JSON.parse(b);assert.ok(run.finishedAt);assert.equal(run.buildId,prep.buildId);assert.equal(run.extensionInstanceId,prep.extensionInstanceId);runs.push({path,sha256:sha(b),run});}
const baseline=runs[0].run,group=runs[1].run,readSurvey=runs[2].run,held=runs.some(({run})=>run.unknown),terminal=runs.at(-1).run;
assert.equal(baseline.unknown,false);assert.equal(baseline.allNineImportedPublicFieldsVerified,true);assert.equal(baseline.loopMixerSignaturePositionVerified,true);
assert.equal(baseline.runtimeTools.length,191);assert.equal(baseline.runtimeResources.length,2);
const h=await fetch('http://127.0.0.1:8875/health').then(r=>r.json());
assert.equal(h.bitwigConnected,true);assert.equal(h.state.buildId,prep.buildId);assert.equal(h.state.extensionInstanceId,prep.extensionInstanceId);assert.equal(h.state.projectName,prep.expectedProject);
for(const f of [prep.file,prep.sourceBackup])assert.equal(sha(await readFile(f.path)),f.sha256);
const installed=await json('docs/RANGED_TAKEOVER_INSTALLED_HASH_READBACK_20261016.json');
for(const p of [installed.target,installed.source])assert.equal(sha(await readFile(p)),prep.archiveSha256);
const protection=await json('docs/LAUNCHER_SURVEY_CLUSTER_BUILD_PRESTART_20261016.json');for(const f of protection.protectedFiles)assert.equal(sha(await readFile(f.path)),f.sha256);
const source=await json('docs/RANGED_TAKEOVER_CLUSTER_SOURCE_REGISTRY_READBACK_20261016.json');for(const f of source.sourceFiles)assert.equal(sha(await readFile(f.path)),f.sha256);
const m=await json(old.matrix),contracts=new Map(baseline.runtimeTools.map(t=>[t.name,t]));
let variantRowsWithEvidence=0;
for(const e of m.entries){
 assert.equal(sha(JSON.stringify(contracts.get(e.tool).inputSchema)),e.schemaSha256);
 e.nativeEvidence=[];e.localEvidence=[];e.fullyAccepted=false;
 for(const {path,run}of runs)for(const [actionIndex,a]of run.actions.entries())if(a.name===e.tool){
  const confirmedWrite=!a.write||run.cases.some(c=>c.actionIndex===actionIndex&&c.status==='PASS_PARTIAL');
  const ok=a.result?.success===true&&(a.dryRun?a.result.executed===false:a.result.verified===true||a.nativeVerified===true)&&confirmedWrite;
  const status=ok?'PASS_PARTIAL':run.unknown?'UNKNOWN_PARTIAL_EFFECT':'BLOCKED_PREREQUISITE';
  e.nativeEvidence.push({receipt:path,actionIndex,arguments:a.args,status,expectedScope:run.expectedScope,buildId:run.buildId,extensionInstanceId:run.extensionInstanceId,writeRequest:a.write===true,dryRun:a.dryRun===true,navigation:a.navigation===true,claimScope:ok?'Exact recorded native read, declared binding navigation, guarded dry run, or independently verified own TEST write only.':'Stopped case; no successful target-state claim.'});
 }
 e.status=e.nativeEvidence.some(a=>a.status==='UNKNOWN_PARTIAL_EFFECT')?'UNKNOWN_PARTIAL_EFFECT':e.nativeEvidence.some(a=>a.status==='PASS_PARTIAL')?'PASS_PARTIAL':e.nativeEvidence.length?'BLOCKED_PREREQUISITE':'NOT_TESTED';
 for(const v of e.variants){v.fullyAccepted=false;v.nativeEvidence=e.nativeEvidence.filter(a=>Object.entries(v.selector??{}).every(([path,wanted])=>{let actual=path.split('.').reduce((x,k)=>x?.[k],a.arguments);if(actual===undefined){const defs=(e.argumentCoverage??[]).filter(x=>x.path===path&&Object.hasOwn(x,'default'));if(defs.length&&defs.every(x=>JSON.stringify(x.default)===JSON.stringify(defs[0].default)))actual=defs[0].default;}return JSON.stringify(actual)===JSON.stringify(wanted);}));v.lastNativeStatus=v.nativeEvidence.some(a=>a.status==='UNKNOWN_PARTIAL_EFFECT')?'UNKNOWN_PARTIAL_EFFECT':v.nativeEvidence.length?'PASS_PARTIAL':'NOT_TESTED';v.feasibilityStatus=v.nativeEvidence.length?v.lastNativeStatus:v.plannedFeasibilityStatus??'NOT_TESTED';if(v.nativeEvidence.length)variantRowsWithEvidence++;}
}
const counts={NOT_TESTED:0,PASS_PARTIAL:0,FAIL_CONFIRMED:0,UNKNOWN_PARTIAL_EFFECT:0,BLOCKED_PREREQUISITE:0};for(const e of m.entries)counts[e.status]=(counts[e.status]??0)+1;
const actions=runs.reduce((n,{run})=>n+run.actions.length,0);
const totals={toolActions:actions,nativeToolActions:actions,nativeBackedToolActions:actions,localOnlyToolActions:0,semanticWriteRequests:group.writesStarted,confirmedSemanticWriteRequests:group.confirmedSemanticWriteRequests,dryRunRequests:group.dryRuns,navigationRequests:baseline.navigationRequests,unknowns:held?1:0,passFull:0};
const status=held?'RANGED_NATIVE_REGRESSION_OR_FOLLOWUP_READ_SCOPE_HELD':group.allRangedValuesReturned?'RANGED_THREE_PATH_NATIVE_REGRESSION_AND_INDEPENDENT_READ_SURVEY_CAPTURED':'RANGED_NATIVE_REGRESSION_KNOWN_STOP';
Object.assign(m,{timestamp:new Date().toISOString(),status,...totals,counts,variantRowsWithEvidence,runtimeInventoryReceipt:paths[0],journalDigests:runs.map(({path,sha256})=>({path,sha256})),currentScopeHeld:held,fullGoalComplete:false});
const matrix='docs/RANGED_REPAIRED_NATIVE_RESULT_MATRIX_20261016.json';await writeFile(matrix,JSON.stringify(m,null,2)+'\n',{flag:'wx'});
const checkpoint='docs/RANGED_NATIVE_REGRESSION_CURRENT_CHECKPOINT_20261016.json';
const handover=old.handover;
const delta=`<!-- ranged-regression-loaded-current:start -->
## Aktuell: Eigene TEST-Kopie geöffnet, native Baseline und Ranged-Gruppenlauf

16.10.2026: Projekt **${prep.expectedProject}**, Build **${prep.buildId}**, Instanz **${prep.extensionInstanceId}**. Die frühere Dialogblockade ist überwunden. Tatsächlicher TEST-Pfad: **${prep.file.path}**, unverändert a82f/61038 Byte. Beim Öffnen wurde ein weiterer Projektunterordner angelegt; Originalvorbereitung bleibt erhalten, Treiber verwenden den unabhängig hashgeprüften neuen Pfad. Während der Navigation meldete Computer Use Benutzereingabe; der genaue Akteur der Ordnerentscheidung wird nicht behauptet. New 1 wurde vom Agenten weder gespeichert noch verworfen.

Baseline: **83 native Aktionen/4 Bindungsnavigationen**, vier Clipinhalte, neun importierte Noten einschließlich aller öffentlichen Felder, beide Mixertracks, Loop, Taktart und beide Positionsgetter bestätigt; Modified=false und Datei-/Sicherungshash bestätigt. Laufzeitinventar frisch **191 Verträge/2 Ressourcen**. Danach Gruppenlauf: **${group.actions.length} Aktionen, ${group.confirmedSemanticWriteRequests}/${group.writesStarted} bestätigte Schreibaufträge, ${group.dryRuns} Dry Runs**. Status **${status}**, UNKNOWN=${held}; genaue Fälle und eventueller Fehler in **${paths[1]}**. Anschließende unabhängige Lesewelle: **${readSurvey.actions.length} Aktionen/0 Writes**, Status **${readSurvey.status}**; Einzelbelege **${paths[2]}**. Gesamt **${actions} native Aktionen**, Matrix **${JSON.stringify(counts)}**, 0 PASS_FULL. Keine alten Pässe auf diese Instanz übertragen.

${held?'Betroffener TEST-Scope gesperrt. Keine Folge-RPCs, keine Session-DELETE, kein Retry/Undo/Save/Close. Nur passive unabhängige Diagnose; vorhandene Sicherung unverändert.':'Alle erreichten Setterfälle und geplanten Rücksetzungen sind durch die Einzelreceipts begrenzt bestätigt. Noch kein Save/Reopen des neuen mutierten Gruppenstands; bestehende TEST-Datei bleibt unverändert. Weitere sichere Gruppen benötigen frische Guard-/Zustandsprüfung.'}

Bitwig und eigener Host **exec36871** laufen; Health pending=${h.pendingCommands}, quarantine=${h.nativeSafety.quarantined}. Aktuelle Übergabe **${handover}**, Checkpoint **${checkpoint}**, Matrix **${matrix}**. Diese Fortsetzung: **0 Builds/0 Extensionwechsel/0 Bitwigstarts/0 Browser Use**, 17 Computer-Use-Aufrufe/29 Sky-Versuche; kumuliert 61/104 seit dokumentierter Fixphase. DEV-Produktquellen/393 Hashdateien und installiertes 85dc-Archiv unverändert. Offlinevollbuild weiterhin 3472 Tests/148 Java-Klassen. Audioengine unverändert inaktiv; kein Audio-/Arranger-/Export-/Gesamtbeleg. Bekannte PlayStop-/Enum-/Selection-/Monitoring-/Color-/Activity-/Meter-Grenzen bleiben offen. Original20 + 0–7 + Native8 + Reset8 erhalten und unerledigt. Second Brain nur lokal vorbereitet, **secondBrainSynced=false**. Nachfolgende Meilensteine sind historisch.
<!-- ranged-regression-loaded-current:end -->`;
const dir='builds/ranged-native-result-doc-backup-20261016';await mkdir(dir);
const documents=[];for(const d of [...old.documents,{path:handover,sha256:old.handoverSha256}]){const b=await readFile(d.path);assert.equal(sha(b),d.sha256,d.path);const backup=dir+'/'+d.path.replace(/[\\/:]/g,'_');await writeFile(backup,b,{flag:'wx'});let text=b.toString('utf8');const start='<!-- ranged-regression-loaded-current:start -->',end='<!-- ranged-regression-loaded-current:end -->';if(text.includes(start)){const from=text.indexOf(start),to=text.indexOf(end,from)+end.length;assert.ok(to>from);text=text.slice(0,from)+delta+text.slice(to);}else text=delta+'\n\n'+text;await writeFile(d.path,text);documents.push({path:d.path,sha256:sha(await readFile(d.path)),backup,previousSha256:sha(b)});}
const out={timestamp:new Date().toISOString(),status,...totals,counts,buildId:prep.buildId,extensionInstanceId:prep.extensionInstanceId,expectedScope:baseline.expectedScope,actualProject:h.state.projectName,ownTestOpened:true,ownTestFile:prep.file,sourceBackup:prep.sourceBackup,new1Protected:true,new1SavedOrDiscardedByAgent:false,previousQuestionAnswered:true,asyncUserQuestionPending:false,dialogBoundaryUnresolved:false,currentScopeHeld:held,unknown:held,pendingIndependentWriteCheck:group.pendingIndependentWriteCheck,error:terminal.error??group.error,cases:[...group.cases,...readSurvey.cases],readSurveyStatus:readSurvey.status,allRangedValuesReturned:group.allRangedValuesReturned??false,projectModifiedLastVerified:terminal.projectModifiedAfter??(held?'UNKNOWN_NOT_READ_AFTER_STOP':group.projectModifiedAfter),hostExecSessionId:36871,hostRunning:true,bitwigRunning:true,passiveHealth:h,nativeToolActions:actions,receipts:runs.map(({path,sha256})=>({path,sha256})),matrix,matrixSha256:sha(await readFile(matrix)),documents,handover,fullBuildAttemptsThisResume:0,extensionSwapsThisResume:0,appStartsThisResume:0,browserUse:0,guiCallsThisResume:17,skyAttemptsThisResume:29,fullGoalComplete:false,secondBrainSynced:false,nextStep:held?'Offline diagnose exact held receipt; no further native chain or automatic cleanup.':'Continue independent safe read survey in same scope after fresh guards; preserve all known risk exclusions.'};
await writeFile(checkpoint,JSON.stringify(out,null,2)+'\n',{flag:'wx'});
for(const d of documents)assert.equal(sha(await readFile(d.path)),d.sha256);
console.log(JSON.stringify({status,actions,counts,writes:group.writesStarted,confirmed:group.confirmedSemanticWriteRequests,unknown:held,documents:documents.length,matrix,checkpoint}));
