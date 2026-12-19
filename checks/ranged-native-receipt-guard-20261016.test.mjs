import test from 'node:test';import assert from 'node:assert/strict';
import {classifyNativeReceipt,verifySingleImmediateRangedSetter} from '../scripts/ranged-native-receipt-guard-20261016.mjs';
const verified=()=>({success:true,verified:true,executed:true,executionUnknown:false,guardExecutionUnknown:false,getterPasses:2,nativeCallEvidence:{entered:1,returned:1,untrackedMutationPossible:false,effects:[{apiCall:'SettableRangedValue.setImmediately(double)',returned:true}]}});

test('new native group requires exactly one immediate API and two later getter frames',()=>{
  const r=verified();assert.deepEqual(classifyNativeReceipt(r,{write:true}),{stop:false,unknown:false});assert.equal(verifySingleImmediateRangedSetter(r),true);
  for(const patch of [{getterPasses:1},{nativeCallEvidence:{...r.nativeCallEvidence,entered:2}},{nativeCallEvidence:{...r.nativeCallEvidence,effects:[{apiCall:'SettableRangedValue.set(double)',returned:true}]}},{nativeCallEvidence:{...r.nativeCallEvidence,untrackedMutationPossible:true}}])assert.equal(verifySingleImmediateRangedSetter({...r,...patch}),false);
});

for(const patch of [{executed:null},{executionUnknown:true},{guardExecutionUnknown:true},{getterReadEvidence:{executionUnknown:true}},{clipSettingsWritesUncertain:true},{writesUncertainUntilReload:true},{verified:false},{success:false,error:{code:'STALE_TARGET'}},{success:false,error:{code:'READBACK_MISMATCH'},verified:false}])test('uncertain or stale receipt prevents any driver followup '+JSON.stringify(patch),()=>{
  const r={...verified(),...patch};let next=0;const decision=classifyNativeReceipt(r,{write:true});if(!decision.stop)next++;assert.equal(decision.unknown,true);assert.equal(decision.stop,true);assert.equal(next,0);
});

test('dry runs and no-op can never count as positive setter evidence',()=>{
  const dry={success:true,verified:false,executed:false,executionUnknown:false,state:'DRY_RUN'};
  assert.equal(classifyNativeReceipt(dry,{dryRun:true}).stop,false);
  assert.equal(classifyNativeReceipt({...dry,executed:true},{dryRun:true}).unknown,true);
  const noop={success:true,verified:true,executed:false,executionUnknown:false};assert.equal(classifyNativeReceipt(noop,{write:true}).reason,'NOOP_NOT_A_WRITE');assert.equal(verifySingleImmediateRangedSetter(noop),false);
});

test('only explicit zero-entry evidence clears pending write; caller still stops',()=>{
  const rejected={success:false,verified:false,executed:false,executionUnknown:false,guardExecutionUnknown:false,error:{code:'VALUE_OUT_OF_RANGE'},nativeCallEvidence:{entered:0,untrackedMutationPossible:false}};
  assert.deepEqual(classifyNativeReceipt(rejected,{write:true}),{stop:true,unknown:false,zeroEffect:true,reason:'VALUE_OUT_OF_RANGE'});
  assert.notEqual(classifyNativeReceipt({...rejected,nativeCallEvidence:null},{write:true}).zeroEffect,true);
  assert.equal(classifyNativeReceipt({...rejected,error:{code:'STALE_TARGET'}},{write:true}).unknown,true);
});
