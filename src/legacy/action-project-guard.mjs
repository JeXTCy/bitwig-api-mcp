import {z} from 'zod';
import {batchScope} from './batch.mjs';
import {DomainError} from './core.mjs';
import {inventoryScope} from './inventory-scope.mjs';
import {bridgeReceiptUncertainty,isBridgeGateRejection} from './bridge-dispatch-scope.mjs';

export const actionProjectGuardSchema=z.object({expectedScope:batchScope,expectedAction:z.object({name:z.string().min(1).max(4096),menu:z.string().max(4096)}).strict(),requireStopped:z.literal(true),expectedModified:z.boolean().optional()}).strict();
const root='project.getRootTrackGroup',flags=['transport.isPlaying','transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled'];
const need=(ok,code)=>{if(!ok)throw new DomainError(code,'Action-Vorprüfung für erwartetes Projekt, Metadaten oder beobachtete Vorwerte nicht bestätigt.');};
const uncertain=r=>{const u=bridgeReceiptUncertainty(r);return !r||typeof r.success!=='boolean'||![true,false,null].includes(r.executed)||u.executionUnknown||u.guardExecutionUnknown;};

/** A guarded one-shot Action dispatch, not save/Arranger completion.
 * Existing native checkPreconditions supports revision/context CAS immediately
 * before Action.invoke. Build/instance are sampled bridge identity checks;
 * this wrapper never invents a native runtime-identity precondition.
 */
export async function invokeProjectGuardedAction(service,args,{signal}={}){
 const {projectGuard,...native}=args;
 if(projectGuard===undefined)return service.call({op:'action',...native});
 const expected=projectGuard.expectedScope,observed=new Map();let phase='guard',pending=false,guardUnknown=false;
 const connection=()=>{const b=service.bridge;need(b?.connected===true&&b.compatible===true&&b.state?.buildId===expected.buildId&&b.state?.extensionInstanceId===expected.extensionInstanceId,'STALE_TARGET');};
 const boundary=()=>{if(signal?.aborted)throw new DomainError('REQUEST_CANCELLED','Action vor Dispatch abgebrochen.');connection();};
 const read=async path=>{
  phase='guard';boundary();pending=true;let r;
  try{r=await service.read(path);}catch(error){pending=false;guardUnknown=!isBridgeGateRejection(error);throw error;}
  pending=false;guardUnknown=uncertain(r);need(!guardUnknown&&r?.success===true&&r.verified===true&&[true,false].includes(r.executed),'ACTION_GUARD_READ_FAILED');
  need(Number.isSafeInteger(r.observedRevision)&&r.observedRevision>0&&typeof r.context==='string'&&r.context.length>0,'OBSERVATION_NOT_READY');
  observed.set(path,r);boundary();return r;
 };
 try{
  boundary();need(typeof args.actionId==='string'&&args.actionId.length>0&&args.actionId.length<=4096,'INVALID_ARGUMENTS');
  const paths=[root+'.channelId','application.projectName',root+'.exists',...flags,...(projectGuard.expectedModified===undefined?[]:['project.isModified'])];
  need((native.preconditions?.length??0)+paths.length<=32,'INVALID_PRECONDITIONS');
  const scope=await inventoryScope({read},service.bridge);
  need(scope.anchor.project===expected.project&&scope.anchor.projectRootId===expected.projectRootId,'STALE_TARGET');
  const check=async()=>{boundary();await scope.check();for(const path of flags)need((await read(path)).value===false,'TRANSPORT_WRITE_ACTIVE');if(projectGuard.expectedModified!==undefined)need((await read('project.isModified')).value===projectGuard.expectedModified,'CONCURRENT_CHANGE');boundary();};
  await check();phase='catalog';pending=true;const catalog=await service.call({op:'actions'});pending=false;
  guardUnknown=uncertain(catalog);need(!guardUnknown&&catalog?.success===true&&catalog.verified===true&&[true,false].includes(catalog.executed)&&Array.isArray(catalog.data)&&catalog.data.length<=16384,'ACTION_CATALOG_UNVERIFIED');
  const matches=catalog.data.filter(row=>row?.id===args.actionId);
  need(matches.length===1,'ACTION_METADATA_AMBIGUOUS');const action=matches[0];
  need(action.name===projectGuard.expectedAction.name&&action.menu===projectGuard.expectedAction.menu,'ACTION_METADATA_MISMATCH');
  await check();
  const conditions=paths.map(path=>{const r=observed.get(path);need(!!r,'ACTION_GUARD_READ_FAILED');return{path,value:r.value,mode:'normalized',context:r.context,observedRevision:r.observedRevision};});
  // Preserve every explicit caller condition and editorSelectionGuard. Adding
  // conditions never drops, replaces or weakens those existing requirements.
  phase='action';boundary();pending=true;
  const result=await service.call({op:'action',...native,preconditions:[...(native.preconditions??[]),...conditions]});pending=false;
  if(!result||typeof result.success!=='boolean'||![true,false,null].includes(result.executed))return{success:false,verified:false,executed:null,executionUnknown:true,state:'EXECUTION_UNKNOWN',noAutomaticRetry:true,actionEffectVerified:false,projectFilePathVerified:false,persistenceVerified:false,arrangerPlacementVerified:false,error:{code:'INVALID_TOOL_RESULT',message:'Action-Teilantwort ohne eindeutigen Ausführungsnachweis.'}};
  // No post-dispatch reader: unverified Actions may open dialogs, change project
  // or queue effects. Their receipt and process quarantine remain authoritative.
  return{...result,...(!args.dryRun?{success:false,verified:false}:{}),projectGuardEvidence:{project:expected.project,projectRootId:expected.projectRootId,buildId:expected.buildId,extensionInstanceId:expected.extensionInstanceId,action:{id:args.actionId,name:action.name,menu:action.menu},nativePreconditionCount:conditions.length,expectedModified:projectGuard.expectedModified??null,identityVerificationScope:'sampled_bridge_identity_and_native_project_value_revision_context_preconditions',catalogMetadataFreshlyMatched:true,catalogAndInvocationAtomic:false},
   actionEffectVerified:false,projectFilePathVerified:false,persistenceVerified:false,arrangerPlacementVerified:false,noAutomaticRetry:true};
 }catch(error){
  const actionUnknown=pending&&phase==='action'&&!isBridgeGateRejection(error);
  guardUnknown||=pending&&phase!=='action'&&!isBridgeGateRejection(error);
  const code=actionUnknown?'EXECUTION_UNKNOWN':guardUnknown?'GUARD_READ_UNKNOWN':error instanceof DomainError?error.code:'ACTION_GUARD_FAILED';
  return{success:false,verified:false,executed:actionUnknown?null:false,executionUnknown:actionUnknown,...(guardUnknown?{guardExecutionUnknown:true}:{}),state:code,noAutomaticRetry:true,actionEffectVerified:false,projectFilePathVerified:false,persistenceVerified:false,arrangerPlacementVerified:false,error:{code,message:'Action nicht vollständig bestätigt; keine weitere Abfrage, Wiederholung oder Rückstellung.'}};
 }
}
