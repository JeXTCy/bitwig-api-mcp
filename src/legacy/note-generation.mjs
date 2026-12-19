import {DomainError,matches} from './core.mjs';
import {inventoryScope} from './inventory-scope.mjs';
import {navigationEvidence,navigationUnknown} from './navigation-evidence.mjs';
const fail=(code,message)=>{throw new DomainError(code,message);};

/** A complete bounded plan, one native write request, then a separate read. */
export async function executeNoteGenerationPlan(service,plan,{signal,operation='generateEuclideanNotes',pagedCoverage=false}={}){
 const a=plan.arguments,s=navigationEvidence(service);
 const pages=[];for(let i=0;i<plan.cells.length;i+=256)pages.push(plan.cells.slice(i,i+256));
 const coverage={requestedCells:plan.cells.length,requestedNotes:plan.notes.length,pageSize:256,plannedPages:pages.length,preReadPages:0,postReadPages:0};
 let receipt=null,writeAttempted=false,dispatching=false;
 const flags=['transport.isPlaying','transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled'];
 const metadata=()=>({operation,plan:{...plan.metadata,cells:plan.cells,notes:plan.notes},...(pagedCoverage?{coverage:{...coverage,completeBefore:coverage.preReadPages===pages.length,completeAfter:coverage.postReadPages===pages.length}}:{}),receipts:receipt?[receipt]:[],noAutomaticRetry:true,automaticRollback:false,atomic:false,fullClipVerified:false,persistenceVerified:false,audioVerified:false,absoluteCoordinatesVerified:false,stepSizeObserved:false,independentCursorVerified:false,verificationScope:'requested_current_cursor_cells_and_basic_note_values_only'});
 try{
  const check=()=>{
   if(signal?.aborted)fail('REQUEST_CANCELLED','Pattern-Erzeugung abgebrochen.');
   if(!s.bridge.connected||s.bridge.compatible!==true)fail('EXTENSION_NOT_CONNECTED','Passende Extension fehlt.');
   if(s.bridge.state?.buildId!==a.expectedScope.buildId||s.bridge.state?.extensionInstanceId!==a.expectedScope.extensionInstanceId)fail('STALE_TARGET','Extension-Build oder Instanz geändert.');
  };
  const checked=r=>{if(!r||r.success!==true||r.verified!==true||r.executed!==false)throw new DomainError(r?.error?.code??'READBACK_FAILED','Native Leseabfrage nicht bestätigt.',{result:r});return r;};
  const read=async path=>{check();dispatching=true;const r=await s.read(path);dispatching=false;check();
   // A public getter is EXECUTED without being a note mutation. Accept that
   // receipt only with instrumented, complete getter entry/return evidence.
   if(r?.executed===true){const e=r.nativeCallEvidence;if(r.success!==true||r.verified!==true||r.executionUnknown!==false||r.executionScope!=='requested_public_getter_only'||e?.available!==true||e.untrackedMutationPossible!==false||e.effectsTruncated!==false||!Number.isSafeInteger(e.entered)||e.entered<1||e.entered!==e.returned||r.enteredApiCalls!==e.entered||r.returnedApiCalls!==e.returned)fail('READBACK_FAILED','Ausgeführter Getter ohne vollständigen reinen Lesebeleg.');return r;}
   return checked(r);};
  check();const scope=await inventoryScope({read},s.bridge);
  if(scope.anchor.project!==a.expectedScope.project||scope.anchor.projectRootId!==a.expectedScope.projectRootId)fail('STALE_TARGET','Anderes Projekt als im Auftrag.');
  const preconditions=[];
  for(const path of ['project.getRootTrackGroup.channelId','application.projectName','project.getRootTrackGroup.exists',...flags]){
   const r=await read(path);
   if(flags.includes(path)&&r.value!==false)fail('TRANSPORT_WRITE_ACTIVE','Pattern-Erzeugung nur gestoppt ohne Aufnahme/Automationsschreiben.');
   if(!Number.isSafeInteger(r.observedRevision)||r.observedRevision<=0||typeof r.context!=='string'||!r.context)fail('OBSERVATION_NOT_READY','Positive Beobachtung und Kontext für jede Vorbedingung erforderlich.');
   preconditions.push({path,value:r.value,context:r.context,observedRevision:r.observedRevision});
  }
  const sample=async phase=>{const all=[],globalSeen=new Set();for(const cells of pages){
   check();dispatching=true;const r=await s.call({op:'notes',cursor:a.cursor,context:a.context,channel:a.channel,cells});dispatching=false;check();checked(r);
   const d=r.data;
   if(d?.context!==a.context||d.cursor!==a.cursor||d.notesReadbackVerified!==true||d.contextUnchanged!==true||!Number.isSafeInteger(d.matchingReadPasses)||d.matchingReadPasses<2||d.grid?.scopeVerified!==true||d.grid.navigationExecutionUnknown!==false||!Array.isArray(d.cells)||d.cells.length!==cells.length)fail('NOTE_SAMPLE_INCOMPLETE','Zwei passende vollständige Zellsamples fehlen.');
   const expected=new Set(cells.map(c=>c.step+':'+c.pitch));
   for(const n of d.cells){const key=n.step+':'+n.pitch;
    if(n.channel!==a.channel||!expected.has(key)||globalSeen.has(key)||!['Empty','NoteOn','NoteSustain'].includes(n.state))fail('NOTE_SAMPLE_INCOMPLETE','Zellkoordinaten, Kanal oder Status sind ungültig.');globalSeen.add(key);
   }
   coverage[phase==='before'?'preReadPages':'postReadPages']++;all.push(...d.cells);await scope.check();check();
  }return all;};
  const before=await sample('before');if(before.some(n=>n.state!=='Empty'))fail('NOTE_OVERWRITE_REQUIRES_CLEAR','Alle Pattern-Zellen einschließlich Pausen müssen leer sein.');
  await scope.check();check();
  writeAttempted=true;dispatching=true;
  receipt=await s.call({op:'writeNotes',cursor:a.cursor,context:a.context,confirm:true,dryRun:a.dryRun,notes:plan.notes,requireGenerationGuards:true,expectedExtensionInstanceId:a.expectedScope.extensionInstanceId,preconditions});
  dispatching=false;
  check();
  if(a.dryRun){if(receipt?.executed!==false)fail('DRY_RUN_EXECUTION_EVIDENCE_INVALID','DryRun besitzt keinen eindeutigen Nichtausführungsbeleg.');return {...metadata(),success:receipt.success===true,verified:false,executed:false,executionUnknown:false,state:receipt.success?'DRY_RUN':receipt.state,error:receipt.error};}
  if(receipt?.success!==true||receipt?.verified!==true||receipt?.executed!==true||receipt.context!==a.context||receipt.contextUnchanged!==true||!Number.isSafeInteger(receipt.matchingReadTicks)||receipt.matchingReadTicks<2)throw new DomainError(receipt?.error?.code??'READBACK_FAILED','Native Pattern-Schreibprüfung nicht bestätigt.',{result:receipt});
  await scope.check();check();const actual=await sample('after');
  for(const n of actual){const wanted=plan.notes.find(v=>v.step===n.step&&v.pitch===n.pitch);
   if(wanted? n.state!=='NoteOn'||!matches(n.velocity,wanted.velocity/127,1e-5)||!matches(n.duration,wanted.duration,1e-5):n.state==='NoteOn')fail('READBACK_MISMATCH','Geplante Note oder Pause stimmt nicht mit separatem Rücklesen überein.');
  }
  await scope.check();check();
  for(const condition of preconditions){const r=await read(condition.path);if(!matches(r.value,condition.value,0)||r.context!==condition.context||r.observedRevision!==condition.observedRevision)fail('CONCURRENT_CHANGE','Projekt- oder Transportvorbedingung während der Pattern-Erzeugung geändert.');}
  check();
  return {...metadata(),success:true,verified:true,executed:true,executionUnknown:false,state:'TARGET_STATE_VERIFIED',actual};
 }catch(error){
  const unknown=navigationUnknown(s)||receipt?.executionUnknown===true||receipt?.executed===null||dispatching;
  const knownMutation=receipt?.executed===true&&receipt?.executionUnknown!==true;
  return {...metadata(),success:false,verified:false,executed:knownMutation?true:unknown?null:receipt?.executed??false,executionUnknown:unknown&&!knownMutation,...(unknown&&knownMutation?{guardExecutionUnknown:true}:{}),partialChangesPossible:writeAttempted&&(unknown||receipt?.executed===true),state:unknown?(knownMutation?'GUARD_READ_UNKNOWN':'EXECUTION_UNKNOWN'):error.code??'READBACK_FAILED',error:{code:unknown?(knownMutation?'GUARD_READ_UNKNOWN':'EXECUTION_UNKNOWN'):error.code??'READBACK_FAILED',message:unknown?'Ausführung eines Zugriffs unbekannt; bekannten Write-Beleg erhalten, keine weiteren Zugriffe oder Wiederholung.':error.code?error.message:'Pattern-Erzeugung nicht bestätigt.'}};
 }
}

