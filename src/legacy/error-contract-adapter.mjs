import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {CallToolRequestSchema,McpError,ErrorCode} from '@modelcontextprotocol/sdk/types.js';
import {DomainError} from './core.mjs';
import {errorResult,thrownResult,requestedTarget,safeAuditEntry,sanitized} from './error-contract-errors.mjs';
import {requestLifecycle} from './error-contract-protocol.mjs';
import {createBridgeDispatchScope} from './bridge-dispatch-scope.mjs';
import {withDryRunPreview} from './dry-run-preview.mjs';
import {registeredStateToolResult} from './registered-state-wire.mjs';

// Public SDK handler replacement: advertised schemas/resources still come from
// registerTool/registerResource. No SDK-private validation methods are patched.
export function installErrorContract(mcp,definitions,service,{audit=()=>{},lifecycle=requestLifecycle}={}){
 const tools=new Map(definitions.map(d=>[d.name,{...d,parser:d.strictInput?z.object(d.schema).strict():z.object(d.schema)}]));
 mcp.server.setRequestHandler(CallToolRequestSchema,async (request,extra)=>{
  const requestId=lifecycle?.requestId?.(extra?.requestId)||randomUUID(),start=Date.now(),definition=tools.get(request.params.name),raw=request.params.arguments??{};
  // Transaction preflight can reject before the user tool handler is invoked.
  let result,args,enteredHandler=false,handlerInvoked=false;
  const context={requestId,args:raw,target:requestedTarget(raw)};
  const dispatchScope=createBridgeDispatchScope();
  const convertError=error=>{
   result=dispatchScope.completedKnownFailure(error)?errorResult({success:false,verified:false,executed:true,executionUnknown:false,state:'TARGET_STATE_NOT_VERIFIED',error:{...sanitized(error.details),code:error.code,message:error.message},executionEvidenceScope:'complete_known_bridge_receipts_local_postcheck_failed'},context):thrownResult(error,{...context,beforeDispatch:!handlerInvoked||dispatchScope.notDispatched(error)});
   if(enteredHandler&&args?.transactionId){try{if(service.tx.get(args.transactionId).state==='OPEN')service.tx.record(args.transactionId,{tool:definition.name},result);}catch{}}
   return result;
  };
  // The SDK aborts this public signal on cancellation/transport closure.
  // Once a handler has entered, its native receipt remains authoritative.
  const beforeDispatch=()=>{if(extra?.signal?.aborted)throw new DomainError('REQUEST_CANCELLED','Die Anfrage wurde vor dem Handler-Eintritt abgebrochen.');};
  try{
   beforeDispatch();
   if(!definition)throw new DomainError('TOOL_NOT_FOUND','Angefordertes Tool ist nicht registriert.');
   if(request.params.task)throw new DomainError('TASK_AUGMENTATION_UNSUPPORTED','Task-Augmentierung wird für dieses Tool nicht angeboten.');
   const parsed=await definition.parser.safeParseAsync(raw);
   if(!parsed.success)throw new DomainError('INVALID_ARGUMENTS','Tool-Argumente entsprechen nicht dem veröffentlichten Schema.',{issues:parsed.error.issues.map(issue=>({path:issue.path,code:issue.code}))});
   args=parsed.data;
   beforeDispatch();
   const run=async()=>{
    const before=service.nativeSafety?.capture();
    try{
     const rawResult=await dispatchScope.run(async()=>{beforeDispatch();enteredHandler=true;lifecycle?.entered?.(extra?.requestId);const invokeHandler=()=>{handlerInvoked=true;return definition.handler(service,args,{signal:extra?.signal});};return args.transactionId?service.tx.withTransaction(args.transactionId,invokeHandler):invokeHandler();});
     if(!rawResult||typeof rawResult!=='object'||Array.isArray(rawResult)||typeof rawResult.success!=='boolean')throw new DomainError('INVALID_TOOL_RESULT','Handler lieferte kein strukturiertes Ergebnis mit ausdrücklichem Erfolgsstatus.');
     result=rawResult.success===false?errorResult(rawResult,context):{...rawResult,requestId};
    }catch(error){convertError(error);}
    // Quarantine before releasing the shared serial executor: background work
    // queued behind this result must not dispatch another native command.
    service.nativeSafety?.observeToolResult(result,{entered:enteredHandler,before,readOnly:definition.readOnly===true&&!args?.navigate});
    return result;
   };
   const execute=()=>service.nativeAdmission?service.nativeAdmission.runTool(definition.name,run):run();
   // This status tool reads only a stored local journal. It must remain readable
   // while the native serial executor is occupied by that same batch.
   result=await (definition.name==='bitwig_batch_status'&&definition.readOnly===true?execute():service.serial.run(execute));
  }catch(error){
   convertError(error);
  }
  if(definition&&args)result=withDryRunPreview(definition,args,result);
  try{await audit(safeAuditEntry(definition?.name||'unknown_tool',result,Date.now()-start,{...context,dispatchEvidence:dispatchScope.auditEvidence()}));}catch{result={...result,auditError:'AUDIT_WRITE_FAILED'};/* Logging cannot replay or reinterpret the command. */}
  lifecycle?.completed?.(extra?.requestId,result);
  // The SDK expects CreateTaskResult for task requests. Unsupported tasks must
  // therefore remain JSON-RPC errors with the same structured contract in data.
  if(request.params.task)throw new McpError(ErrorCode.InvalidParams,result.error.message,result);
  return registeredStateToolResult(result);
 });
 return mcp;
}
