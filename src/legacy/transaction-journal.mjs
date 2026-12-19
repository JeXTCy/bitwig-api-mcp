import {AsyncLocalStorage} from 'node:async_hooks';
import {DomainError,matches,validateDisplay} from './core.mjs';
import {navigationEvidence,navigationUnknown} from './navigation-evidence.mjs';
const ROOT='project.getRootTrackGroup.channelId';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const clone=value=>structuredClone(value),revision=r=>r.observedRevision??r.revision;
const validRevision=n=>Number.isSafeInteger(n)&&n>=0;
const key=c=>JSON.stringify([c.operation.direct?c.operation.path:c.result.target,c.operation.parameterId,c.result.context]);
const failed=code=>({success:false,verified:false,state:'FAILED',error:{code,message:'Transaktionszustand oder Wiederherstellung konnte nicht bestätigt werden.'}});
const safeCode=e=>typeof e?.code==='string'&&/^[A-Z_]{1,80}$/.test(e.code)?e.code:'TRANSACTION_OPERATION_FAILED';
export class TransactionJournal {
 #journals=new Map();#active=new AsyncLocalStorage();
 constructor(call,readScope){if(typeof readScope!=='function')throw new DomainError('TRANSACTION_SCOPE_REQUIRED','Beobachtete Scope-Prüfung erforderlich.');this.call=call;this.readScope=readScope;}
 #journal(id){const tx=this.#journals.get(id);if(!tx)throw new DomainError('TRANSACTION_NOT_FOUND','Transaktion nicht gefunden.');return tx;}
 async #current(reader=this.readScope){const s=await reader();if(!s||!UUID.test(s.rootId||'')||!UUID.test(s.extensionInstanceId||'')||!validRevision(s.rootRevision)||typeof s.buildId!=='string'||!s.buildId||typeof s.projectName!=='string'||!s.projectName)throw new DomainError('TRANSACTION_SCOPE_UNKNOWN','Projekt-/Build-/Instanzbeobachtung fehlt.');return clone(s);}
 async #scope(tx,reader=this.readScope){const s=await this.#current(reader);if(JSON.stringify(s)!==JSON.stringify(tx.scope))throw new DomainError('STALE_TRANSACTION_SCOPE','Projekt oder Extension-Instanz wurde gewechselt.');return s;}
 #snapshot(tx){return {success:true,verified:false,id:tx.id,state:tx.state,scope:clone(tx.scope),createdAt:tx.createdAt,changes:clone(tx.changes),errors:clone(tx.errors),...(tx.executionUnknown?{executionUnknown:true,noAutomaticRetry:true}:{}),atomic:false,persistence:'PROCESS_MEMORY_ONLY'};}
 #operation(tx){
  if(tx.executionUnknown)throw new DomainError('EXECUTION_UNKNOWN','Unklarer Transaktionsaufruf; keine weitere automatische Verifikation oder Wiederherstellung dieses Journals.',{executionUnknown:true,noAutomaticRetry:true});
  const scopeRead=Symbol('transactionScope'),nav=navigationEvidence({call:command=>command===scopeRead?this.readScope():this.call(command)});
  return {call:nav.call,scope:()=>this.#scope(tx,()=>nav.call(scopeRead)),unknown:()=>navigationUnknown(nav)};
 }
 async begin(id){
  if(this.#journals.has(id))throw new DomainError('TRANSACTION_EXISTS','Transaktions-ID bereits vorhanden.');
  if(this.#journals.size>=64){const closed=[...this.#journals.values()].find(t=>['COMMITTED','ROLLED_BACK','ROLLBACK_FAILED'].includes(t.state));if(!closed)throw new DomainError('BACKPRESSURE','64 aktive Transaktionsjournale erreicht.');this.#journals.delete(closed.id);}
  const scope=await this.#current(),tx={id,state:'OPEN',scope,createdAt:new Date().toISOString(),changes:[],errors:[]};this.#journals.set(id,tx);return this.#snapshot(tx);
 }
 get(id){return this.#snapshot(this.#journal(id));}
 async withTransaction(id,fn){
  if(!id)return fn();const tx=this.#journal(id);if(tx.state!=='OPEN')throw new DomainError('TRANSACTION_CLOSED','Transaktion nicht offen.');
  if(tx.changes.length>=1024)throw new DomainError('BACKPRESSURE','Maximal 1024 Changes je Journal; neue Transaktion verwenden.');
  try{await this.#scope(tx);}catch(e){tx.state='FAILED';tx.errors.push({phase:'preflight',code:safeCode(e)});throw e;}
  return this.#active.run(id,fn);
 }
 async guardCommand(command){
  const id=this.#active.getStore();if(!id||!['set','setDirect','increment'].includes(command.op))return command;
  const tx=this.#journal(id);await this.#scope(tx);
  return {...command,...this.#guards(tx),preconditions:[...(command.preconditions||[]),...this.#guards(tx).preconditions]};
 }
 #guards(tx){return {expectedExtensionInstanceId:tx.scope.extensionInstanceId,preconditions:[{path:ROOT,value:tx.scope.rootId,observedRevision:tx.scope.rootRevision},{path:'application.projectName',value:tx.scope.projectName}]};}
 record(id,operation,result){
  const tx=this.#journal(id);if(tx.state!=='OPEN')throw new DomainError('TRANSACTION_CLOSED','Transaktion nicht offen.');
  tx.changes.push({index:tx.changes.length,operation:clone(operation),result:clone(result),commitReadbacks:[],rollback:null});
  if(result.success!==true||result.verified!==true){tx.state='FAILED';tx.errors.push({phase:'change',index:tx.changes.length-1,code:result.error?.code||'CHANGE_NOT_VERIFIED'});}
 }
 #targets(tx){const targets=new Map();for(const c of tx.changes){if(c.result.executed===false&&c.result.success!==true)continue;const k=key(c),prior=targets.get(k);targets.set(k,{first:prior?.first||c,last:c,changes:[...(prior?.changes||[]),c]});}return [...targets.values()];}
 #readCommand(c){return c.operation.direct?{op:'readDirect',path:c.operation.path,parameterId:c.operation.parameterId,context:c.result.context}:{op:'read',path:c.result.target,mode:c.operation.mode||'normalized'};}
 #receipt(c){return typeof(c.operation.direct?c.operation.path:c.result.target)==='string'&&typeof c.result.context==='string'&&Object.hasOwn(c.result,'actual')&&Object.hasOwn(c.result,'previous');}
 #matches(c,r,wanted=c.result.actual){return r?.success===true&&r.verified===true&&Object.hasOwn(r,'value')&&r.context===c.result.context&&matches(r.value,wanted,c.operation.tolerance??1e-6);}
 async commit(id){
  const tx=this.#journal(id);if(tx.state!=='OPEN')return {...this.#snapshot(tx),success:false,verified:false,error:{code:'TRANSACTION_NOT_OPEN',message:'Nicht alle Changes sind verifiziert oder Transaktion geschlossen.'}};
  const operation=this.#operation(tx);
  try{
   await operation.scope();const targets=this.#targets(tx);
   for(let pass=0;pass<2;pass++){
    await operation.scope();
    for(const {last:c} of targets){
     if(!this.#receipt(c)||c.result.success!==true||c.result.verified!==true)throw new DomainError('CHANGE_RECEIPT_INCOMPLETE','Change-Beleg unvollständig.');
     const read=await operation.call(this.#readCommand(c));c.commitReadbacks.push(clone(read));
     if(!this.#matches(c,read)||c.operation.natural&&!validateDisplay(read.display,c.operation.natural))throw new DomainError('READBACK_MISMATCH','Commit-Readback stimmt nicht mit letztem Sollwert überein.');
    }
    await operation.scope();
   }
   tx.state='COMMITTED';return {...this.#snapshot(tx),success:true,verified:true,verificationScope:'two_independent_reads_of_final_values_on_recorded_bound_targets',verifiedTargets:targets.length,empty:targets.length===0};
  }catch(e){tx.state='FAILED';if(operation.unknown())tx.executionUnknown=true;tx.errors.push({phase:'commit',code:safeCode(e)});return {...this.#snapshot(tx),success:false,verified:false,error:failed(safeCode(e)).error};}
 }
 async rollback(id){
  const tx=this.#journal(id);if(!['OPEN','FAILED'].includes(tx.state))throw new DomainError('TRANSACTION_CLOSED','Rollback wurde bereits beendet oder Commit abgeschlossen.');
  const results=[],targets=this.#targets(tx).sort((a,b)=>b.last.index-a.last.index);
  const operation=this.#operation(tx);
  // Never infer an unrecorded or uncertain setter's effect from a matching value.
  let uncertain=tx.changes.some(c=>c.result.executed===null||c.result.executionUncertain||c.result.executionUnknown||c.result.executed===undefined&&c.result.verified!==true);
  try{
   await operation.scope();
   for(const group of targets){
    const c=group.last,first=group.first,known=group.changes.every(x=>x.result.executed===true||x.result.executed===false);
    if(!known||!this.#receipt(c)||!this.#receipt(first)){const r=failed('EXECUTION_UNCERTAIN');results.push(r);c.rollback=r;continue;}
    try{
     await operation.scope();const before=await operation.call(this.#readCommand(c)),previous=first.result.previous;
     if(!this.#matches(c,before,previous)){
      if(uncertain)throw new DomainError('EXECUTION_UNCERTAIN','Unbekannter Change; keine automatische Wiederherstellung.');
      if(!this.#matches(c,before)||!validRevision(revision(c.result))||revision(before)!==revision(c.result))throw new DomainError('CONCURRENT_CHANGE','Wert oder Observer-Revision zwischenzeitlich geändert.');
      const command={...this.#guards(tx),op:c.operation.direct?'setDirect':'set',path:c.operation.direct?c.operation.path:c.result.target,context:c.result.context,value:previous,expectedCurrent:c.result.actual,tolerance:c.operation.tolerance??1e-6};
      if(c.operation.direct){command.parameterId=c.operation.parameterId;command.expectedParameterRevision=revision(before);}else{command.mode=c.operation.mode||'normalized';command.preconditions.push({path:command.path,value:c.result.actual,context:c.result.context,mode:command.mode,observedRevision:revision(before)});}
      c.rollback={status:'SENT',executed:null};let receipt;
      try{receipt=await operation.call(command);}catch(error){
       const known=error?.details?.result?.executed;
       if(known===true||known===false)c.rollback={status:'RECEIPT',receipt:{success:false,verified:false,executed:known,executionUnknown:true}};
       throw error;
      }
      c.rollback={status:'RECEIPT',receipt:clone(receipt)};
      if(receipt.executed===null||receipt.executionUnknown||receipt.executionUncertain)uncertain=true;
      if(receipt.success!==true||receipt.verified!==true)throw new DomainError('RESTORE_NOT_VERIFIED','Restore-Beleg bestätigt Wirkung nicht.');
     }
     const readbacks=[];for(let pass=0;pass<2;pass++){await operation.scope();const read=await operation.call(this.#readCommand(c));readbacks.push(clone(read));if(!this.#matches(c,read,previous))throw new DomainError('RESTORE_READBACK_MISMATCH','Originalwert nicht unabhängig bestätigt.');}
     await operation.scope();const result={success:true,verified:true,target:this.#readCommand(c).path,parameterId:c.operation.parameterId,original:clone(previous),operation:c.rollback?.status==='RECEIPT'?'GUARDED_RESTORE':'ORIGINAL_ALREADY_OBSERVED',readbacks};c.rollback={...c.rollback,result};results.push(result);
    }catch(e){if(c.rollback?.status==='SENT'||operation.unknown())uncertain=true;if(operation.unknown())tx.executionUnknown=true;const result=failed(safeCode(e));c.rollback={...c.rollback,result};results.push(result);if(operation.unknown())break;}
   }
   if(!operation.unknown())await operation.scope();
  }catch(e){if(operation.unknown()){uncertain=true;tx.executionUnknown=true;}tx.errors.push({phase:'rollback_scope',code:safeCode(e)});results.push(failed(safeCode(e)));}
  const verified=!uncertain&&results.every(r=>r.success===true&&r.verified===true)&&results.length===targets.length;
  tx.state=verified?'ROLLED_BACK':'ROLLBACK_FAILED';return {...this.#snapshot(tx),success:verified,verified,results,empty:targets.length===0,verificationScope:'original_values_of_recorded_bound_targets_only',error:verified?undefined:failed(uncertain?'EXECUTION_UNCERTAIN':'ROLLBACK_NOT_VERIFIED').error};
 }
}
