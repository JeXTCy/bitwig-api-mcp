import {z} from 'zod';
import {DomainError,matches} from './core.mjs';
import {inventoryScope} from './inventory-scope.mjs';
import {createBridgeDispatchScope,bridgeReceiptUncertainty} from './bridge-dispatch-scope.mjs';
import {errorResult,thrownResult} from './error-contract-errors.mjs';

export const batchScope=z.object({project:z.string().min(1).max(256),projectRootId:z.string().min(1).max(128),extensionInstanceId:z.string().uuid(),buildId:z.string().regex(/^[a-f0-9]{64}$/)}).strict();
const step=z.object({id:z.string().regex(/^[A-Za-z][A-Za-z0-9_-]{0,63}$/),tool:z.string().min(1).max(96),arguments:z.record(z.string(),z.unknown()).default({}),expect:z.array(z.object({path:z.string().min(1).max(1024),value:z.unknown()}).strict()).max(32).default([])}).strict();
export const batchSchema={executionId:z.string().uuid().optional(),expectedScope:batchScope,steps:z.array(step).min(1).max(512),confirm:z.literal(true),dryRun:z.boolean().default(false)};
// Generic invokes/actions, physical MIDI, playback, transactions and recursive
// orchestration deliberately require separate calls. Each admitted mutation
// keeps its existing target guards, confirm flags and native verification.
export const batchTools=new Set([
 'bitwig_list_tracks','bitwig_get_track','bitwig_get_track_selection','bitwig_list_track_tree',
 'bitwig_create_track','bitwig_move_track','bitwig_group_tracks','bitwig_set_track_property',
 'bitwig_list_devices','bitwig_list_device_tree','bitwig_list_device_parameters','bitwig_bind_device',
 'bitwig_select_device_route','bitwig_list_bound_parameters','bitwig_set_parameter','bitwig_set_bound_parameter','bitwig_increment_bound_parameter','bitwig_insert_device',
 'bitwig_list_scenes','bitwig_create_scene','bitwig_control_scene','bitwig_list_clips','bitwig_create_note_clip',
 'bitwig_cue_markers','bitwig_create_cue_marker','bitwig_nudge_transport',
 'bitwig_bind_note_clip','bitwig_control_clip','bitwig_copy_clip','bitwig_move_clip','bitwig_clip_play_range','bitwig_import_launcher_file',
 'bitwig_get_notes','bitwig_set_notes','bitwig_edit_notes','bitwig_delete_notes','bitwig_transform_notes',
 'bitwig_api_read','bitwig_api_inspect','bitwig_get_ranged_value','bitwig_get_send_bank','bitwig_set_send_value','bitwig_configure_send','bitwig_transport'
]);
const forbidden=new Set(['__proto__','prototype','constructor']);
function pointer(path){
 if(typeof path!=='string'||path.length>1024||!/^\/(?:[^~]|~[01])*$/.test(path))throw new DomainError('INVALID_BATCH_REFERENCE','JSON-Pointer muss mit / beginnen; nur ~0 und ~1 escapen.');
 const keys=path.slice(1).split('/').map(k=>k.replace(/~1/g,'/').replace(/~0/g,'~'));
 if(keys.some(k=>forbidden.has(k)))throw new DomainError('INVALID_BATCH_REFERENCE','Reservierter Objektpfad in Referenz.');return keys;
}
function visit(value,onReference,depth=0){
 if(depth>32)throw new DomainError('BATCH_TOO_COMPLEX','Batch-Argumente sind zu tief verschachtelt.');
 if(value===null||typeof value!=='object')return value;
 if(Object.hasOwn(value,'$ref')){
  if(Object.keys(value).length!==1||!value.$ref||typeof value.$ref!=='object'||Array.isArray(value.$ref)||Object.keys(value.$ref).sort().join(',')!=='path,step')throw new DomainError('INVALID_BATCH_REFERENCE','Referenz: {$ref:{step,path}} ohne Zusatzfelder.');
  pointer(value.$ref.path);return onReference(value.$ref);
 }
 if(Array.isArray(value))return value.map(v=>visit(v,onReference,depth+1));
 const entries=Object.entries(value);if(entries.some(([k])=>forbidden.has(k)))throw new DomainError('INVALID_ARGUMENTS','Reservierter Objektschlüssel.');
 return Object.fromEntries(entries.map(([k,v])=>[k,visit(v,onReference,depth+1)]));
}
export function resolveBatchArguments(value,results){
 return visit(value,ref=>{
  if(!results.has(ref.step))throw new DomainError('INVALID_BATCH_REFERENCE','Vorheriger erfolgreicher Schritt fehlt.');
  let result=results.get(ref.step);
  for(const key of pointer(ref.path)){if(result===null||typeof result!=='object'||!Object.hasOwn(result,key))throw new DomainError('BATCH_REFERENCE_UNAVAILABLE','Resultat enthält den angefragten eigenen Pfad nicht.');result=result[key];}
  if(result===undefined)throw new DomainError('BATCH_REFERENCE_UNAVAILABLE','Resultatpfad enthält keinen Wert.');
  return structuredClone(result);
 });
}
function restricted(tool,args){
 if(tool==='bitwig_cue_markers'&&args.request?.action!=='window'||tool==='bitwig_nudge_transport'&&args.request?.action!=='state')throw new DomainError('BATCH_OPERATION_FORBIDDEN','Im Batch nur vollständige Cue-Fenster und Transport-Navigationszustand lesen; Paging, Rename und Nudge separat.');
 if(tool==='bitwig_transport'&&!['get','tempo','timeSignature','loop','loopStart','loopLength','position','metronome'].includes(args.action))throw new DomainError('BATCH_OPERATION_FORBIDDEN','Playback/Record/Automation-Transportbefehle separat ausführen.');
 if(tool==='bitwig_control_clip'&&['delete','record','stop'].includes(args.action)||tool==='bitwig_control_scene'&&args.action==='delete')throw new DomainError('BATCH_OPERATION_FORBIDDEN','Löschen/Aufnahme/Stop separat ausführen.');
 if(args.transactionId!==undefined||args.dryRun===true||args.request?.dryRun===true)throw new DomainError('BATCH_OPERATION_FORBIDDEN','Kein verschachteltes Transaktionsjournal oder gemischter DryRun.');
}
export function validateBatch(steps,definitions){
 if(Buffer.byteLength(JSON.stringify(steps))>1048576)throw new DomainError('BATCH_TOO_COMPLEX','Batch überschreitet 1 MiB.');
 const seen=new Set(),plans=[];
 for(const s of steps){
  if(seen.has(s.id))throw new DomainError('INVALID_BATCH_REFERENCE','Schritt-IDs müssen eindeutig sein.');
  const definition=definitions.find(d=>d.name===s.tool);
  if(!batchTools.has(s.tool)||!definition)throw new DomainError('BATCH_TOOL_FORBIDDEN','Tool ist nicht für gebündelte Ausführung freigegeben.');
  let refs=0;visit(s.arguments,ref=>{if(!seen.has(ref.step))throw new DomainError('INVALID_BATCH_REFERENCE','Referenzen dürfen nur frühere Schritte nennen.');refs++;return null;});
  for(const assertion of s.expect||[]){pointer(assertion.path);visit(assertion.value,ref=>{if(!seen.has(ref.step))throw new DomainError('INVALID_BATCH_REFERENCE','Erwartungsreferenz muss einen früheren Schritt nennen.');return null;});}
  // Independent arguments are checked across the entire plan before any read
  // or mutation. Result-dependent schemas are checked immediately after resolve.
  if(!refs){const p=z.object(definition.schema).strict().safeParse(s.arguments);if(!p.success)throw new DomainError('INVALID_ARGUMENTS','Unabhängiger Batch-Schritt verletzt sein Tool-Schema.',{stepId:s.id});restricted(s.tool,p.data);}
  else restricted(s.tool,s.arguments);
  seen.add(s.id);plans.push({id:s.id,tool:s.tool,readOnly:definition.readOnly,destructive:definition.destructive,referenceCount:refs,validation:refs?'RESOLVE_THEN_VALIDATE':'SCHEMA_VALIDATED'});
 }
 return plans;
}
export function validateResolvedBatchStep(step,definition,results){
 const resolved=resolveBatchArguments(step.arguments,results),parsed=z.object(definition.schema).strict().safeParse(resolved);
 if(!parsed.success)throw new DomainError('INVALID_ARGUMENTS','Aufgelöster Schritt verletzt sein Tool-Schema.');
 restricted(step.tool,parsed.data);return parsed.data;
}
export async function executeBatch(service,args,definitions,{signal,guards=[],onReceipt}={}){
 let plans;
 try{plans=validateBatch(args.steps,definitions);}catch(e){return thrownResult(e,{beforeDispatch:true});}
 if(args.dryRun)return {success:true,verified:false,executed:false,executionUnknown:false,state:'BATCH_PLAN_VALIDATED',plan:plans,stepsPlanned:plans.length,scopeVerified:false,nativePreflightPerformed:false,dependentSchemasVerified:false,atomic:false,rollbackGuarantee:'NONE'};
 const receipts=[],results=new Map();let scope,currentStep,knownExecuted=false,executionUnknown=false,guardExecutionUnknown=false;
 const checkCancellation=()=>{if(signal?.aborted)throw new DomainError('REQUEST_CANCELLED','Batch abgebrochen; keine weiteren Schritte.');};
 const checkConnection=()=>{
  const b=service.bridge,expected=args.expectedScope;
  if(!b.connected||b.compatible!==true)throw new DomainError('EXTENSION_NOT_CONNECTED','Batch benötigt verbundene passende Extension.');
  if(b.state?.buildId!==expected.buildId||b.state?.extensionInstanceId!==expected.extensionInstanceId)throw new DomainError('STALE_TARGET','Batch-Build oder Extension-Instanz stimmt nicht.');
 };
 const checkGuards=async()=>{for(const guard of guards){const read=await service.read(guard.path);if(!matches(read.value,guard.value))throw new DomainError('BATCH_PRECONDITION_FAILED','Laufende Wiedergabe, Aufnahme oder Automation; keine nächste Produktionsmutation.');}};
 try{
  checkCancellation();checkConnection();scope=await inventoryScope(service,service.bridge);
  if(scope.anchor.project!==args.expectedScope.project||scope.anchor.projectRootId!==args.expectedScope.projectRootId)throw new DomainError('STALE_TARGET','Batch-Projektidentität stimmt nicht.');
  for(const step of args.steps){
   currentStep=step.id;checkCancellation();checkConnection();await scope.check();await checkGuards();
   const definition=definitions.find(d=>d.name===step.tool),parsed=validateResolvedBatchStep(step,definition,results);
   const dispatch=createBridgeDispatchScope();let result;
   try{result=await dispatch.run(()=>scope.run(()=>definition.handler(service,parsed,{signal})));}
   catch(e){
    const evidence=dispatch.auditEvidence(),nested=e.details?.result,uncertainty=bridgeReceiptUncertainty(nested);
    result=thrownResult(e,{beforeDispatch:dispatch.notDispatched(e)||evidence.bridgeAttempts===0});
    if(uncertainty.guardExecutionUnknown){
     // Preserve a received target nonexecution fact, even though its separate
     // preflight/getter effect cannot be established. No successful inference.
     result={...result,guardExecutionUnknown:true,...([true,false,null].includes(nested?.executed)?{executed:nested.executed,executionUnknown:uncertainty.executionUnknown}:{})};
    }
   }
   const evidence=dispatch.auditEvidence();
   if(!result||typeof result.success!=='boolean')result=thrownResult(new DomainError('INVALID_TOOL_RESULT','Teilhandler lieferte kein gültiges Receipt.'));
   if(evidence.bridgeUnknownResults>0)result={...result,success:false,verified:false,executionUnknown:true,noAutomaticRetry:true};
   if(evidence.bridgeGuardUnknownResults>0||bridgeReceiptUncertainty(result).guardExecutionUnknown)result={...result,success:false,verified:false,guardExecutionUnknown:true,noAutomaticRetry:true};
   if(result.success===false)result=errorResult(result);
   receipts.push({id:step.id,tool:step.tool,result});
   if(result.executed===true||result.binding?.executed===true)knownExecuted=true;
   const uncertainty=bridgeReceiptUncertainty(result);executionUnknown=executionUnknown||uncertainty.executionUnknown;guardExecutionUnknown=guardExecutionUnknown||uncertainty.guardExecutionUnknown;
   if(onReceipt)await onReceipt(receipts);
   if(result.success!==true||result.verified!==true||executionUnknown||guardExecutionUnknown)throw new DomainError(result.error?.code||'BATCH_STEP_UNVERIFIED','Teiloperation fehlgeschlagen oder nicht verifiziert; Batch beendet.');
   for(const assertion of step.expect||[]){
    const actual=resolveBatchArguments({$ref:{step:step.id,path:assertion.path}},new Map([[step.id,result]])),expected=resolveBatchArguments(assertion.value,results);
    if(!matches(actual,expected))throw new DomainError('BATCH_EXPECTATION_MISMATCH','Verifiziertes Teilreceipt erfüllt die zusätzliche angeforderte Erwartung nicht.');
   }
   checkCancellation();checkConnection();await scope.check();results.set(step.id,result);
  }
  checkCancellation();checkConnection();await scope.check();
  return {success:true,verified:true,executed:knownExecuted,executionUnknown:false,state:'BATCH_TARGETS_VERIFIED',receipts,completedSteps:receipts.length,unstartedSteps:[],scope:scope.anchor,verificationScope:'individual_tool_receipts_with_project_instance_checks',atomic:false,persistenceVerified:false,rollbackGuarantee:'NONE',noAutomaticRetry:true};
 }catch(e){
  const uncertainty=bridgeReceiptUncertainty(e.details?.result);executionUnknown=executionUnknown||uncertainty.executionUnknown||['EXECUTION_UNKNOWN','TIMEOUT','BRIDGE_TIMEOUT','BRIDGE_OPERATION_FAILED','EXTENSION_DISCONNECTED'].includes(e.code);guardExecutionUnknown=guardExecutionUnknown||uncertainty.guardExecutionUnknown;
  return {success:false,verified:false,executed:executionUnknown?null:knownExecuted,knownExecutedSteps:receipts.filter(r=>r.result.executed===true||r.result.binding?.executed===true).map(r=>r.id),executionUnknown,...(guardExecutionUnknown?{guardExecutionUnknown:true}:{}),state:executionUnknown?'EXECUTION_UNKNOWN':guardExecutionUnknown?'GUARD_READ_UNKNOWN':'BATCH_STOPPED',failedStep:currentStep??null,receipts,completedSteps:receipts.filter(r=>r.result.success===true&&r.result.verified===true).length,unstartedSteps:args.steps.slice(receipts.length).map(s=>s.id),scope:scope?.anchor??null,atomic:false,persistenceVerified:false,rollbackGuarantee:'NONE',noAutomaticRetry:true,error:{code:e.code||'BATCH_FAILED',message:e.code?e.message:'Interner Batchfehler; Teilreceipts unabhängig prüfen.'}};
 }
}
