import {z} from 'zod';
import {batchScope} from './batch.mjs';
import {DomainError} from './core.mjs';
import {inventoryScope} from './inventory-scope.mjs';
import {navigationEvidence,navigationUnknown} from './navigation-evidence.mjs';

export const directParameterIncrementSchema={
 expectedScope:batchScope,path:z.string().min(1).max(1024),parameterId:z.string().min(1).max(4096),
 context:z.string().min(1).max(65536),expectedCurrent:z.number().finite().min(0).max(1),
 delta:z.number().finite().min(-1).max(1),expectedParameterName:z.string().min(1).max(4096).optional(),
 confirm:z.literal(true),dryRun:z.boolean().default(false)
};
const tolerance=1e-6;
const close=(a,b)=>typeof a==='number'&&Number.isFinite(a)&&Math.abs(a-b)<=tolerance;
const fail=(code,message,result)=>{throw new DomainError(code,message,result?{result}:{});};
const checked=r=>{if(r?.success!==true||r.verified!==true)fail(r?.error?.code||'READBACK_FAILED','Direkter Parameter oder Scope ist nicht verifiziert.',r);return r;};

export async function incrementDirectParameter(service,input,{signal}={}){
 const parsed=z.object(directParameterIncrementSchema).strict().safeParse(input);
 if(!parsed.success)return {success:false,verified:false,executed:false,executionUnknown:false,error:{code:'INVALID_ARGUMENTS',message:'Relativer Parameterauftrag verletzt sein Schema.'}};
 const a=parsed.data,s=navigationEvidence(service);let scope,before,receipt,attempted=false;
 const guard=()=>{
  if(signal?.aborted)fail('REQUEST_CANCELLED','Parameterauftrag wurde abgebrochen.');
  if(!s.bridge?.connected||s.bridge.compatible!==true)fail('BITWIG_NOT_CONNECTED','Passende native Extension zuerst verbinden.');
  if(s.bridge.state?.buildId!==a.expectedScope.buildId||s.bridge.state?.extensionInstanceId!==a.expectedScope.extensionInstanceId)fail('STALE_EXTENSION_INSTANCE','Erwarteter Build oder native Instanz stimmt nicht.');
  if(s.bridge.state?.directParameterIncrementVersion!==1)fail('BITWIG_API_UNSUPPORTED','Geladene Extension unterstützt den geschützten direkten Increment-Auftrag noch nicht.');
 };
 const sample=async()=>{
  guard();await scope.check();
  const p=checked(await s.call({op:'readDirect',path:a.path,parameterId:a.parameterId,context:a.context}));
  if(p.context!==a.context||!Number.isFinite(p.normalized)||p.normalized<0||p.normalized>1||!Number.isSafeInteger(p.revision)||p.revision<1)fail('OBSERVATION_NOT_READY','Gerätekontext oder Parameterbeobachtung fehlt.');
  if(a.expectedParameterName!==undefined&&p.name!==a.expectedParameterName)fail('STALE_TARGET','Parametername passt nicht zur angefragten ID.');
  guard();await scope.check();return p;
 };
 const base=()=>({scope:scope?.anchor??null,target:a.path+'/'+a.parameterId,context:a.context,delta:a.delta,unit:'normalized',tolerance,receipt:receipt??null,noAutomaticRetry:true,atomic:false,persistenceVerified:false});
 try{
  guard();scope=await inventoryScope(s,s.bridge);
  if(scope.anchor.project!==a.expectedScope.project||scope.anchor.projectRootId!==a.expectedScope.projectRootId)fail('STALE_TARGET','Erwartetes Projekt passt nicht zum gebundenen Gerät.');
  const first=await sample();before=await sample();
  if(first.revision!==before.revision||first.normalized!==before.normalized||first.name!==before.name)fail('CONCURRENT_CHANGE','Parameter änderte sich zwischen den beiden Vorabbeobachtungen.');
  if(!close(before.normalized,a.expectedCurrent))fail('CONCURRENT_CHANGE','Frischer Parameter-Vorwert stimmt nicht mit expectedCurrent überein.');
  const requested=before.normalized+a.delta;
  if(!Number.isFinite(requested)||requested<0||requested>1)fail('VALUE_OUT_OF_RANGE','Relatives Ziel liegt außerhalb0..1; keine automatische Begrenzung.');
  if(a.dryRun)return {...base(),success:true,verified:false,executed:false,executionUnknown:false,state:'DRY_RUN',previous:before.normalized,requested};
  guard();await scope.check();guard();
  const preconditions=[{path:'project.getRootTrackGroup.channelId',value:scope.anchor.projectRootId,observedRevision:scope.anchor.rootRevision},{path:'application.projectName',value:scope.anchor.project,observedRevision:scope.anchor.nameRevision}];
  attempted=true;
  receipt=await s.call({op:'incrementDirect',path:a.path,parameterId:a.parameterId,context:a.context,delta:a.delta,expectedCurrent:before.normalized,expectedParameterRevision:before.revision,...(a.expectedParameterName!==undefined?{expectedParameterName:a.expectedParameterName}:{}),expectedExtensionInstanceId:a.expectedScope.extensionInstanceId,preconditions,confirm:true,tolerance});
  checked(receipt);
  if(receipt.executed!==(a.delta!==0)||!Number.isInteger(receipt.getterPasses)||receipt.getterPasses<2||receipt.target!==a.path+'/'+a.parameterId||receipt.context!==a.context||!close(receipt.actual,requested))fail('READBACK_FAILED','Zwei spätere native Beobachtungen und das richtige Ziel sind nicht bestätigt.');
  const after=await sample();
  if(!close(after.normalized,requested)||a.delta!==0&&after.revision<=before.revision||a.delta===0&&after.revision!==before.revision||after.name!==before.name)fail('READBACK_MISMATCH','Unabhängiger Parameter-Readback bestätigt das relative Ziel nicht.');
  return {...base(),success:true,verified:true,executed:receipt.executed===true,executionUnknown:false,state:'TARGET_STATE_VERIFIED',previous:before.normalized,requested,actual:after.normalized,parameterRevision:after.revision,verificationScope:'bound_direct_parameter_native_later_observations_and_independent_readback'};
 }catch(e){
  if(attempted&&!receipt)receipt=e.details?.result??{success:false,verified:false,executed:null,executionUnknown:true,state:'EXECUTION_UNKNOWN'};
  const unknown=navigationUnknown(s)||receipt?.executionUnknown===true||receipt?.executed===null;
  return {...base(),success:false,verified:false,executed:receipt?.executed===true?true:unknown?null:false,executionUnknown:unknown,state:unknown?'EXECUTION_UNKNOWN':'DIRECT_PARAMETER_INCREMENT_STOPPED',...(before?{previous:before.normalized}:{}),error:{code:unknown?'EXECUTION_UNKNOWN':e.code||'DIRECT_PARAMETER_INCREMENT_FAILED',message:e instanceof DomainError?e.message:'Parameterauftrag konnte nicht sicher abgeschlossen werden.'}};
 }
}
