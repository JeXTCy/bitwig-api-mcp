import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const current='docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json';
const reportPath='docs/STATUS_WIRE_AUTHORIZED_TEST_CLOSE_20261016.json';
const checkpoint=await json(current),seal=await json('docs/STATUS_WIRE_NATIVE_DISCONNECT_HOLD_20261016.json');
const bridge=await readFile(seal.bridgePath);
assert.equal(sha(bridge),seal.bridgeSha256,'No native RPC may follow the held terminal request');
for(const f of [checkpoint.ownTestFile,checkpoint.sourceBackup]){
 const b=await readFile(f.path);assert.equal(sha(b),f.sha256);assert.equal(b.length,f.bytes);
}
assert.equal(sha(await readFile(checkpoint.installed)),checkpoint.archiveSha256);
for(const d of checkpoint.documents)assert.equal(sha(await readFile(d.path)),d.sha256,d.path);
if(process.argv[2]==='prepare'){
 const health=await fetch('http://127.0.0.1:8875/health',{signal:AbortSignal.timeout(5000)}).then(r=>r.json());
 assert.equal(health.state.projectName,'New 1');assert.equal(health.state.buildId,checkpoint.candidateBuildId);
 assert.equal(health.pendingCommands,0);assert.equal(health.nativeSafety.quarantined,true);
 const report={timestamp:new Date().toISOString(),status:'AUTHORIZED_HELD_TEST_CLOSED_NEW1_LEFT_OPEN',authorization:{source:'direct_human_async_reply',questionItemId:'["request_user_input_async","call_b0a843bd879b44cab9e8464fd494ae41",0]',answer:'TEST ohne Speichern schließen; New 1 offen lassen',scope:'Only current held TEST close without Save; no New 1 Save/Discard/Close or Bitwig Quit'},guiObservation:{app:'process:C:\\Program Files\\Bitwig Studio\\bin\\BitwigStudioApp.exe',windowId:3804780,beforeTitle:'Bitwig Studio - MCP TEST Context Regression 20261016',afterTitle:'Bitwig Studio - New 1',testCloseButtonClicked:true,testTabAbsent:true,onlyRemainingTab:'New 1 *',savePromptObserved:false,saveInvoked:false,new1CloseInvoked:false,bitwigQuitInvoked:false},passiveHealthAfterClose:health,testFile:checkpoint.ownTestFile,sourceBackup:checkpoint.sourceBackup,archiveSha256:checkpoint.archiveSha256,bridgeSha256:sha(bridge),nativeCallsAfterTerminal:0,semanticWritesAfterTerminal:0,sessionDeleteAfterTerminal:false,previousUnknownResolvedAsSuccess:false,unknownCauseStillOpen:true,testScopeClosedByAuthorization:true,new1Open:true,new1Protected:true,bitwigRunning:true,hostShutdownRequested:true,fullGoalComplete:false,secondBrainSynced:false};
 await writeFile(reportPath,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
 await writeFile('docs/STATUS_WIRE_RESUMED_HOST_CLOSE_REQUEST_20261016.json',JSON.stringify({buildId:checkpoint.candidateBuildId,expectedExtensionInstanceId:health.state.extensionInstanceId,expectedLastKnownInstanceId:health.state.extensionInstanceId,reason:'Human-authorized held TEST closed without Save; leave New 1 and Bitwig open. Gracefully close only quarantined owned test host without native calls.'},null,2)+'\n',{flag:'wx'});
 console.log(JSON.stringify({status:report.status,project:health.state.projectName,instance:health.state.extensionInstanceId,testFileHashVerified:true,backupHashVerified:true,noFollowupRpcVerified:true,ownHostCloseRequested:true}));
}else if(process.argv[2]==='finalize'){
 const report=await json(reportPath),closed=await json('docs/STATUS_WIRE_RESUMED_HOST_CLOSED_20261016.json');
 assert.equal(closed.status,'OWN_GROUP_SURVEY_HOST_GRACEFULLY_CLOSED');assert.equal(closed.before.pending,0);
 assert.equal(closed.buildId,checkpoint.candidateBuildId);assert.equal(closed.extensionInstanceId,report.passiveHealthAfterClose.state.extensionInstanceId);
 let listening=false;try{await fetch('http://127.0.0.1:8875/health',{signal:AbortSignal.timeout(1200)});listening=true;}catch{}
 assert.equal(listening,false,'Owned HTTP host must no longer listen');
 const dir='builds/status-wire-authorized-test-close-20261016';await mkdir(dir);
 const start='<!-- status-wire-cluster-current:start -->',end='<!-- status-wire-cluster-current:end -->';
 const outcome=`\n\n**Aktuelle ausdrückliche Auflösung:** Nutzerantwort „TEST ohne Speichern schließen; New 1 offen lassen“. Nur die eigene gesperrte TEST-Kopie am Tab geschlossen; kein Speicherdialog erschienen, kein Save ausgelöst. Anschließend frische GUI: nur „New 1 *“, Fenstertitel „Bitwig Studio - New 1“; unabhängiger passiver Health bestätigt New 1 und pending0. New1 weder gespeichert noch verworfen/geschlossen, Bitwig bleibt laufen. TEST und Sicherung weiterhin ${checkpoint.ownTestFile.sha256}/${checkpoint.ownTestFile.bytes}Byte; installierter Archivhash unverändert. Hostquarantäne blieb aktiv, keine automatische Recovery. Eigener quarantänisierter Host exec21366 danach kontrolliert geschlossen, Abschlussreceipt vorhanden und HTTP8875 nicht mehr erreichbar; keine native FolgeRPC/SessionDELETE. Beleg ${reportPath}.\n\nDer historische Abbruch mit unbekannter Ausführung bleibt **UNKNOWN**; die genehmigte Tab-Auflösung ist kein erfolgreicher Retest. Aktuell kein gehaltener offener TEST-Tab mehr, kein neuer Testscope freigegeben und kein Testhost läuft. Keine weiteren Builds/Extensionwechsel/Bitwig-Neustarts. Nächste Arbeit: Abbruchursache anhand vorhandener lokaler Logs offline untersuchen; spätere native Gruppen nur mit unabhängig geprüftem frischem eigenem TEST und neu dokumentiertem Scope, niemals New1. Gesamtziel und breite Abnahme weiterhin offen, Second Brain nur lokal vorgemerkt (secondBrainSynced=false).\n`;
 const documents=[];
 for(const d of checkpoint.documents){
  const b=await readFile(d.path),s=b.toString('utf8'),from=s.indexOf(start),to=s.indexOf(end,from);assert.ok(from>=0&&to>=from);
  const backup=dir+'/'+d.path.replace(/[\\/:]/g,'_');await writeFile(backup,b,{flag:'wx'});
  const oldBlock=s.slice(from,to),historical=oldBlock.replace('## Aktuell:','## Historischer Testlauf:').replace('Ausdrückliche Scope-Auflösung beim Nutzer angefragt; bis zur Antwort kein GUI-/Native-Cleanup.','Die damals angefragte Scope-Auflösung ist inzwischen ausdrücklich genehmigt und wie unten beschrieben ausgeführt.');
  const newBlock=start+'\n## Aktuell: TEST genehmigt geschlossen; New1 bleibt offen\n'+outcome+'\n'+historical.slice(start.length);
  await writeFile(d.path,s.slice(0,from)+newBlock+s.slice(to));documents.push({path:d.path,sha256:sha(await readFile(d.path)),backup,previousSha256:sha(b)});
 }
 const extra='docs/REGISTERED_STATE_RESPONSE_CLUSTER_HANDOVER_20261016.md',extraBytes=await readFile(extra),extraText=extraBytes.toString('utf8'),extraEnd='<!-- status-wire-current-outcome-20261016:end -->';
 assert.ok(extraText.includes(extraEnd));await writeFile(dir+'/REGISTERED_STATE_RESPONSE_CLUSTER_HANDOVER_20261016.md',extraBytes,{flag:'wx'});
 await writeFile(extra,extraText.replace(extraEnd,outcome+'\n'+extraEnd));
 await writeFile(dir+'/previous-checkpoint.json',await readFile(current),{flag:'wx'});
 Object.assign(checkpoint,{timestamp:new Date().toISOString(),phase:'authorized-test-closed',status:'STATUS_WIRE_HELD_TEST_AUTHORIZED_CLOSED_NEW1_OPEN',currentScopeHeld:false,historicalUnknownPreserved:true,testScopeClosedByAuthorization:true,heldScopeResolutionRequested:false,heldScopeResolution:reportPath,hostRunning:false,hostClosedReceipt:'docs/STATUS_WIRE_RESUMED_HOST_CLOSED_20261016.json',bitwigRunning:true,new1Open:true,new1Protected:true,passiveHealth:report.passiveHealthAfterClose,loadedInstanceId:report.passiveHealthAfterClose.state.extensionInstanceId,activeProject:'New 1',activeTestScope:null,documents,handoverSha256:sha(await readFile(checkpoint.handover)),nextStep:'Diagnose the recorded extension disconnect offline; preserve historical UNKNOWN, no native calls in New 1 or former held TEST. Continue grouped native acceptance only in independently verified fresh owned TEST scope.'});
 await writeFile(current,JSON.stringify(checkpoint,null,2)+'\n');
 const final={timestamp:new Date().toISOString(),status:checkpoint.status,authorization:report.authorization,testClosedWithoutSave:true,new1LeftOpen:true,bitwigLeftRunning:true,ownHostClosedReceipt:checkpoint.hostClosedReceipt,ownHostPortClosed:true,nativeCallsAfterTerminal:0,bridgeSha256:sha(bridge),archiveSha256:checkpoint.archiveSha256,testFileSha256:checkpoint.ownTestFile.sha256,documentsVerified:documents.length,extraHandoverSha256:sha(await readFile(extra)),historicalUnknownPreserved:true,candidateWholeGroupVerified:false,currentScopeHeld:false,fullGoalComplete:false,secondBrainSynced:false};
 for(const d of documents)assert.equal(sha(await readFile(d.path)),d.sha256);
 await writeFile('docs/STATUS_WIRE_AUTHORIZED_TEST_CLOSE_FINAL_READBACK_20261016.json',JSON.stringify(final,null,2)+'\n',{flag:'wx'});
 console.log(JSON.stringify(final));
}else throw Error('Expected prepare or finalize');
