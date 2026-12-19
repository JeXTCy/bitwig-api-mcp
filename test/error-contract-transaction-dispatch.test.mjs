import test from 'node:test';
import assert from 'node:assert/strict';
import {z} from 'zod';
import {installErrorContract} from '../src/legacy/error-contract-adapter.mjs';
import {nativeScopeSafety} from '../src/legacy/native-scope-safety.mjs';
import {bridgeKnownSequenceFailure,recordBridgeAttempt,recordBridgeReceipt,recordBridgeSend} from '../src/legacy/bridge-dispatch-scope.mjs';
import {DomainError} from '../src/legacy/core.mjs';
import {TransactionJournal} from '../src/legacy/transaction-journal.mjs';

const observedScope={
  rootId:'11111111-1111-4111-8111-111111111111',
  rootRevision:1,
  extensionInstanceId:'22222222-2222-4222-8222-222222222222',
  buildId:'test-build',
  projectName:'TEST',
};

function harness(handler,{readOnly=false}={}){
  let rpcHandler;
  const auditRows=[];
  let scopeReads=0;
  const bridgeCalls=[];
  const bridge={state:{buildId:observedScope.buildId,extensionInstanceId:observedScope.extensionInstanceId}};
  const nativeSafety=nativeScopeSafety(bridge);
  const tx=new TransactionJournal(async command=>{bridgeCalls.push(command);throw new Error('unexpected bridge call');},async()=>{scopeReads++;return structuredClone(observedScope);});
  const service={tx,nativeSafety,serial:{run:operation=>operation()}};
  const definition={
    name:'bitwig_set_parameter',
    schema:{transactionId:z.string().uuid().optional()},
    strictInput:true,
    readOnly,
    handler,
  };
  installErrorContract({server:{setRequestHandler(_schema,operation){rpcHandler=operation;}}},[definition],service,{audit:row=>auditRows.push(row),lifecycle:{}});
  return {
    auditRows,bridgeCalls,nativeSafety,scopeReads:()=>scopeReads,tx,
    invoke:async transactionId=>rpcHandler({params:{name:definition.name,arguments:{transactionId}}},{requestId:'test-request'}),
    invokeWithoutTransaction:async()=>rpcHandler({params:{name:definition.name,arguments:{}}},{requestId:'test-request-without-transaction'}),
  };
}

test('unknown transaction id is rejected before the native tool handler and does not quarantine',async()=>{
  let handlerCalls=0;
  const h=harness(async()=>{handlerCalls++;return{success:true,verified:true,executed:true};});
  const result=await h.invoke('33333333-3333-4333-8333-333333333333');
  const payload=result.structuredContent;

  assert.equal(payload.error.code,'TRANSACTION_NOT_FOUND');
  assert.equal(payload.executed,false);
  assert.equal(payload.executionUnknown,false);
  assert.equal(handlerCalls,0);
  assert.equal(h.scopeReads(),0);
  assert.equal(h.bridgeCalls.length,0);
  assert.equal(h.auditRows[0].bridgeAttempts,0);
  assert.equal(h.nativeSafety.status.quarantined,false);
});

test('optional transaction id omission dispatches the parameter handler once without native evidence',async()=>{
  let handlerCalls=0;
  const h=harness(async(_service,args)=>{
    handlerCalls++;
    assert.equal(args.transactionId,undefined);
    return{success:true,verified:true,executed:true};
  });
  const result=await h.invokeWithoutTransaction();
  const payload=result.structuredContent;

  assert.equal(payload.success,true);
  assert.equal(payload.verified,true);
  assert.equal(payload.executed,true);
  assert.notEqual(payload.executionUnknown,true);
  assert.equal(handlerCalls,1);
  assert.equal(h.scopeReads(),0);
  assert.equal(h.bridgeCalls.length,0);
  assert.equal(h.auditRows[0].bridgeAttempts,0);
  assert.equal(h.nativeSafety.status.quarantined,false);
});

test('unknown failure after the native tool handler starts still quarantines',async()=>{
  const h=harness(async()=>{
    recordBridgeAttempt({op:'setDirect',path:'device.parameter'});
    throw new DomainError('TIMEOUT','Unknown native dispatch outcome.');
  });
  const transaction=await h.tx.begin('44444444-4444-4444-8444-444444444444');
  const result=await h.invoke(transaction.id);
  const payload=result.structuredContent;

  assert.equal(payload.error.code,'TIMEOUT');
  assert.equal(payload.executed,null);
  assert.equal(payload.executionUnknown,true);
  assert.equal(h.auditRows[0].bridgeAttempts,1);
  assert.equal(h.nativeSafety.status.quarantined,true);
});

test('cursor selection precondition after complete known reads is not mislabeled execution-unknown',async()=>{
  const h=harness(async()=>{
    const ticket=recordBridgeAttempt({op:'cursorTrack.channelId'});
    recordBridgeSend();
    recordBridgeReceipt(ticket,{success:true,verified:true,executed:false});
    throw bridgeKnownSequenceFailure('CURSOR_SELECTION_REQUIRED','Cursor bindet einen anderen Track.');
  },{readOnly:true});
  const result=await h.invokeWithoutTransaction();
  const payload=result.structuredContent;

  assert.equal(payload.error.code,'CURSOR_SELECTION_REQUIRED');
  assert.equal(payload.state,'TARGET_STATE_NOT_VERIFIED');
  assert.equal(payload.executed,true);
  assert.equal(payload.executionUnknown,false);
  assert.equal(h.auditRows[0].bridgeAttempts,1);
  assert.equal(h.auditRows[0].bridgeSends,1);
  assert.equal(h.auditRows[0].bridgeReceipts,1);
  assert.equal(h.nativeSafety.status.quarantined,false);
});

test('cursor selection precondition marker does not suppress quarantine when a receipt is missing',async()=>{
  const h=harness(async()=>{
    recordBridgeAttempt({op:'cursorTrack.channelId'});
    recordBridgeSend();
    throw bridgeKnownSequenceFailure('CURSOR_SELECTION_REQUIRED','Cursor bindet einen anderen Track.');
  },{readOnly:true});
  const result=await h.invokeWithoutTransaction();
  const payload=result.structuredContent;

  assert.equal(payload.error.code,'CURSOR_SELECTION_REQUIRED');
  assert.equal(payload.executed,null);
  assert.equal(payload.executionUnknown,true);
  assert.equal(h.auditRows[0].bridgeReceipts,0);
  assert.equal(h.nativeSafety.status.quarantined,true);
});

test('cursor selection precondition marker does not suppress quarantine when a read receipt is unknown',async()=>{
  const h=harness(async()=>{
    const ticket=recordBridgeAttempt({op:'cursorTrack.channelId'});
    recordBridgeSend();
    recordBridgeReceipt(ticket,{success:false,verified:false,executed:null,executionUnknown:true});
    throw bridgeKnownSequenceFailure('CURSOR_SELECTION_REQUIRED','Cursor bindet einen anderen Track.');
  },{readOnly:true});
  const result=await h.invokeWithoutTransaction();
  const payload=result.structuredContent;

  assert.equal(payload.error.code,'CURSOR_SELECTION_REQUIRED');
  assert.equal(payload.executed,null);
  assert.equal(payload.executionUnknown,true);
  assert.equal(h.auditRows[0].bridgeGuardUnknownResults,0);
  assert.equal(h.nativeSafety.status.quarantined,true);
});
