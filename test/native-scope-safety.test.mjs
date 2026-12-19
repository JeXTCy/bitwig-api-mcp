import test from 'node:test';
import assert from 'node:assert/strict';
import {nativeScopeSafety} from '../src/legacy/native-scope-safety.mjs';

function safety() {
  return nativeScopeSafety({state:{buildId:'build',extensionInstanceId:'instance'}});
}

test('known invalid meter read does not quarantine the native scope',()=>{
  const guard=safety();
  const before=guard.capture();
  guard.observeReceipt({
    success:false,
    verified:false,
    executed:true,
    executionUnknown:false,
    error:{code:'METER_CALLBACK_INVALID'},
  },before,{op:'meters'});

  assert.equal(guard.status.quarantined,false);
  assert.equal(guard.status.blockedScopeCount,0);
});

test('unknown meter execution still quarantines the native scope',()=>{
  const guard=safety();
  const before=guard.capture();
  guard.observeReceipt({
    success:false,
    verified:false,
    executed:null,
    executionUnknown:true,
  },before,{op:'meters'});

  assert.equal(guard.status.quarantined,true);
  assert.equal(guard.status.blockedScopeCount,1);
});

test('known unverified write still quarantines the native scope',()=>{
  const guard=safety();
  const before=guard.capture();
  guard.observeReceipt({
    success:false,
    verified:false,
    executed:true,
    executionUnknown:false,
  },before,{op:'set'});

  assert.equal(guard.status.quarantined,true);
  assert.equal(guard.status.blockedScopeCount,1);
});
