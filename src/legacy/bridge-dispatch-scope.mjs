import {AsyncLocalStorage} from 'node:async_hooks';
import {createHash} from 'node:crypto';
import {DomainError} from './core.mjs';

// Evidence is private and request-local. A code or caller-provided details
// cannot prove that an entire multi-command operation was never dispatched.
const storage=new AsyncLocalStorage(),gateRejections=new WeakSet(),knownSequenceFailures=new WeakMap();
// Only a known local postcheck can obtain this private marker. It does not
// itself prove execution: the request scope still requires every receipt.
export function bridgeKnownSequenceFailure(code,message,details={}){
 const error=new DomainError(code,message,details);knownSequenceFailures.set(error,storage.getStore());return error;
}
export function bridgeGateRejection(code,message){
 const error=new DomainError(code,message);Object.defineProperties(error,{code:{writable:false,configurable:false},message:{writable:false,configurable:false}});gateRejections.add(error);return error;
}
export const isBridgeGateRejection=error=>gateRejections.has(error);
export function recordBridgeSend(){for(let scope=storage.getStore();scope;scope=scope.parent)scope.sends++;}
// Bind all commands in one public request, including nested batch scopes.
// The heartbeat has no authoritative root ID; native root guards remain required.
export function bridgeRequestBindingChange(bridge,identity){
 let changed=false,attempted=false;
 for(let scope=storage.getStore();scope;scope=scope.parent){
  scope.bindings??=new WeakMap();
  if(scope.bindings.has(bridge)&&scope.bindings.get(bridge)!==identity){changed=true;attempted||=scope.attempts>0;}
  else if(!scope.bindings.has(bridge))scope.bindings.set(bridge,identity);
 }
 return {changed,attempted};
}
const MAX_TRACE=128,MAX_EFFECTS=16;
const digest=value=>typeof value==='string'?createHash('sha256').update(value.slice(0,4096)).digest('hex'):null;
const count=value=>Number.isSafeInteger(value)&&value>=0?value:null;
export const bridgeAuditCountKeys=Object.freeze(['bridgeAttempts','bridgeSends','bridgeReceipts','bridgeExceptions','bridgeUnknownResults','bridgeGuardUnknownResults','nativeEvidenceReceipts','nativeEvidenceMissing']);
// A guard/getter can be uncertain while the requested target demonstrably did
// not start. Keep those facts separate in both the trace and batch summary.
export function bridgeReceiptUncertainty(result){return{
 executionUnknown:result?.executed===null||result?.executionUnknown===true||result?.executionUncertain===true||result?.state==='EXECUTION_UNKNOWN'||result?.success===false&&result.executed!==true&&result.executed!==false,
 guardExecutionUnknown:result?.guardExecutionUnknown===true||result?.bindingContextReadEvidence?.executionUnknown===true||result?.state==='GUARD_READ_UNKNOWN'
};}
export function safeBridgeAuditFields(value){
 const result={};for(const key of bridgeAuditCountKeys)if(count(value?.[key])!==null)result[key]=value[key];
 if(typeof value?.bridgeTraceTruncated==='boolean')result.bridgeTraceTruncated=value.bridgeTraceTruncated;
 if(typeof value?.bridgeTraceHash==='string'&&/^[a-f0-9]{64}$/.test(value.bridgeTraceHash))result.bridgeTraceHash=value.bridgeTraceHash;
 if(Object.keys(result).length)result.apiTraceCoverage='INSTRUMENTED_PUBLIC_API_CALLS_ONLY';return result;
}
export function recordBridgeAttempt(command){
 return attemptForScope(storage.getStore(),command);
}
function attemptForScope(scope,command){
 if(!scope)return null;const parentTicket=attemptForScope(scope.parent,command);
 scope.attempts++;if(scope.attempts>MAX_TRACE){scope.traceTruncated=true;return {scope,sequence:scope.attempts,retained:false,parentTicket};}
 const safe={sequence:scope.attempts,opHash:digest(command?.op),targetHash:digest(command?.path),methodHash:digest(command?.signature??command?.method)};
 if([command?.op,command?.path,command?.signature,command?.method].some(x=>typeof x==='string'&&x.length>4096))scope.traceTruncated=true;
 scope.trace.update(JSON.stringify({phase:'attempt',...safe}));return {scope,sequence:scope.attempts,retained:true,parentTicket};
}
export function recordBridgeReceipt(ticket,result){
 if(!ticket)return;recordBridgeReceipt(ticket.parentTicket,result);const {scope,sequence,retained}=ticket;scope.receipts++;
 const {executionUnknown:unknown,guardExecutionUnknown:guardUnknown}=bridgeReceiptUncertainty(result);
 if(unknown)scope.unknownResults++;
 if(guardUnknown)scope.guardUnknownResults++;
 const evidence=result?.nativeCallEvidence,available=evidence?.available===true&&count(evidence.entered)!==null&&count(evidence.returned)!==null&&evidence.returned<=evidence.entered&&Array.isArray(evidence.effects);
 if(available)scope.nativeEvidenceReceipts++;else scope.nativeEvidenceMissing++;
 if(retained){
  const effects=available?evidence.effects.slice(0,MAX_EFFECTS).map(e=>({targetHash:digest(e?.target),apiCallHash:digest(e?.apiCall),returned:typeof e?.returned==='boolean'?e.returned:null})):[];
  if(available&&(evidence.effects.length>MAX_EFFECTS||evidence.effectsTruncated===true||evidence.effects.some(e=>[e?.target,e?.apiCall].some(v=>typeof v==='string'&&v.length>4096))))scope.traceTruncated=true;
  scope.trace.update(JSON.stringify({phase:'receipt',sequence,success:result?.success===true,verified:result?.verified===true,executed:[true,false,null].includes(result?.executed)?result.executed:null,unknown,guardUnknown,nativeAvailable:available,entered:available?evidence.entered:null,returned:available?evidence.returned:null,untrackedMutationPossible:available?evidence.untrackedMutationPossible===true:null,effects}));
 }
}
export function recordBridgeException(ticket){if(!ticket)return;recordBridgeException(ticket.parentTicket);ticket.scope.exceptions++;if(ticket.retained)ticket.scope.trace.update(JSON.stringify({phase:'exception',sequence:ticket.sequence}));}
export function createBridgeDispatchScope(){
 const scope={sends:0,rejection:null,attempts:0,receipts:0,exceptions:0,unknownResults:0,guardUnknownResults:0,nativeEvidenceReceipts:0,nativeEvidenceMissing:0,traceTruncated:false,trace:createHash('sha256')};
 return {
  run:operation=>{scope.parent=storage.getStore();return storage.run(scope,async()=>{
   try{return await operation();}
   catch(error){scope.rejection=gateRejections.has(error)&&scope.sends===0?error:null;throw error;}
  });},
  notDispatched:error=>scope.rejection===error&&scope.sends===0,
  completedKnownFailure:error=>knownSequenceFailures.get(error)===scope&&scope.attempts>0&&scope.attempts===scope.receipts&&scope.sends===scope.attempts&&scope.exceptions===0&&scope.unknownResults===0&&scope.guardUnknownResults===0&&!scope.traceTruncated,
  auditEvidence:()=>({bridgeAttempts:scope.attempts,bridgeSends:scope.sends,bridgeReceipts:scope.receipts,bridgeExceptions:scope.exceptions,bridgeUnknownResults:scope.unknownResults,bridgeGuardUnknownResults:scope.guardUnknownResults,nativeEvidenceReceipts:scope.nativeEvidenceReceipts,nativeEvidenceMissing:scope.nativeEvidenceMissing,bridgeTraceTruncated:scope.traceTruncated,bridgeTraceHash:scope.trace.copy().digest('hex')})
 };
}
