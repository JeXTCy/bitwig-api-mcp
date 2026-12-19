import{bridgeGateRejection,bridgeRequestBindingChange}from'./bridge-dispatch-scope.mjs';
import{DomainError}from'./core.mjs';
const controllers=new WeakMap();
const uncertain=(r,command)=>r?.executed===null||r?.executionUnknown===true||r?.guardExecutionUnknown===true||r?.bindingContextReadEvidence?.executionUnknown===true||r?.executionUncertain===true||r?.state==='EXECUTION_UNKNOWN'||r?.success===false&&r.executed!==true&&r.executed!==false||command?.op==='inspect'&&r?.success===true&&typeof r.executed!=='boolean';
// Meter reads consume cached public observer callbacks and perform getter-only
// binding checks. A known invalid cache is still a read failure, not a write
// whose unverified target mutation requires process quarantine.
const pureReadOps=new Set(['read','query','inspect','handles','capabilities','sessionSnapshot','actions','readDirect','listDirect','meters']);
// Some public commands deliberately return only their known execution ACK.
// Their semantic handler must perform the planned independent verification;
// an unverified final tool result still quarantines before serial release.
const verificationPending=r=>r?.state==='COMMAND_EXECUTED'&&r?.executed===true&&!r.error;
/** Process-local shared dispatch quarantine. Reconnect is never recovery. */
export function nativeScopeSafety(bridge){
 if(controllers.has(bridge))return controllers.get(bridge);
 const blocked=new Set();let unidentifiedFailure=false,overflow=false,processQuarantined=false;
 const scope=()=>{const s=bridge.state;return typeof s?.buildId==='string'&&s.buildId.length<=256&&typeof s?.extensionInstanceId==='string'&&s.extensionInstanceId.length<=256?JSON.stringify([s.buildId,s.extensionInstanceId]):null;};
 const latch=key=>{processQuarantined=true;if(key===null){unidentifiedFailure=true;return;}if(blocked.size>=256&&!blocked.has(key)){overflow=true;return;}blocked.add(key);};
 const isBlocked=()=>processQuarantined||unidentifiedFailure||overflow||blocked.has(scope());
 const assertDispatch=()=>{
  if(isBlocked())throw bridgeGateRejection('NATIVE_SCOPE_QUARANTINED','Ungeklärte native Ausführung sperrt weitere RPCs im Bridge-Prozess; kein Retry, Restore oder Session-Recovery.');
  const binding=bridgeRequestBindingChange(bridge,JSON.stringify([scope(),bridge.state?.projectName??null,bridge.connectionGeneration??null,bridge.scopeGeneration??null]));
  if(binding.changed){
   if(binding.attempted){latch(scope());throw new DomainError('EXTENSION_SCOPE_CHANGED','Requestbindung zwischen zusammengehörigen RPCs geändert; keine Folgeaktion oder Wiederholung.');}
   throw bridgeGateRejection('EXTENSION_SCOPE_CHANGED','Requestbindung vor dem ersten Bridge-Auftrag geändert; nichts dispatcht.');
  }
 };
 const controller={capture:scope,isBlocked,assertDispatch,observeReceipt(result,before,command){if(uncertain(result,command)||result?.executed===true&&result?.verified!==true&&!pureReadOps.has(command?.op)&&!verificationPending(result)){latch(before);latch(scope());}},observeException(before){latch(before);latch(scope());},observeToolResult(result,{entered=false,before=null,readOnly=false}={}){if(entered&&(uncertain(result)||!readOnly&&result?.executed===true&&result?.verified!==true)){latch(before);latch(scope());}},get status(){return{quarantined:isBlocked(),blockedScopeCount:blocked.size,unidentifiedFailure,capacityExceeded:overflow,automaticRecoveryAllowed:false,scope:'bridge_process_local',persistentAcrossServerRestart:false};}};
 controllers.set(bridge,controller);return controller;
}
