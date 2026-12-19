// Preserve safe returned-call evidence before any dependent postcheck.
// Raw result is journaled only after the caller confirms its own scope.
const owned=new WeakMap();
export function a1ReceiptEvidence(error){return owned.has(error)?structuredClone(owned.get(error)):null;}
export function a1ToolUncertain(value){
 if(!value||typeof value!=='object')return false;
 return Object.hasOwn(value,'executed')&&typeof value.executed!=='boolean'||
  ['executionUnknown','guardExecutionUnknown','getterExecutionUnknown','executionUncertain','writesUncertainUntilReload'].some(k=>Object.hasOwn(value,k)&&value[k]!==false)||
  ['EXECUTION_UNKNOWN','GUARD_READ_UNKNOWN','READBACK_MISMATCH'].includes(value.state)||value.nativeCallEvidence?.untrackedMutationPossible===true||Object.values(value).some(a1ToolUncertain);
}
function summary(response,tool,semanticWrite){const r=response?.structuredContent;return{tool,semanticWrite,responseReceived:true,topLevelExecutionEvidenceProvided:typeof r?.executed==='boolean'||r?.executed===null,
 topLevelExecutedReported:typeof r?.executed==='boolean'?r.executed:null,topLevelExecutionUnknownReported:r?.executed===null||Object.hasOwn(r??{},'executionUnknown')&&r.executionUnknown!==false,
 guardExecutionUnknownReported:r?.guardExecutionUnknown===true,resultVerifiedReported:r?.verified===true,anyUncertaintyReported:a1ToolUncertain(r),postResponseScopeVerified:false};}
function fail(code,evidence){const e=new Error(code);owned.set(e,{code,...evidence});throw e;}
export async function observeA1ToolReceipt({tool,semanticWrite,invoke,verifyOwnScopeAfter,record}){
 let response;
 try{response=await invoke();}catch{fail('A1_NATIVE_REQUEST_UNKNOWN',{tool,semanticWrite,responseReceived:false,topLevelExecutedReported:null,topLevelExecutionUnknownReported:true,postResponseScopeVerified:false});}
 const evidence=summary(response,tool,semanticWrite),r=response?.structuredContent;
 try{await record({type:'response_returned_evidence',...evidence});}catch{fail('A1_RECEIPT_METADATA_JOURNAL_UNCONFIRMED',evidence);}
 if(response?.isError===true||!r||r.success!==true||evidence.anyUncertaintyReported)fail('A1_NATIVE_RESULT_UNCONFIRMED',evidence);
 try{await verifyOwnScopeAfter();}catch{fail('A1_POST_RESPONSE_SCOPE_UNCONFIRMED',{...evidence,scopeVerificationUnknown:true});}
 evidence.postResponseScopeVerified=true;
 try{await record({type:'response_received',postResponseScopeVerified:true,result:r});}catch{fail('A1_RESULT_JOURNAL_UNCONFIRMED',evidence);}
 return r;
}
