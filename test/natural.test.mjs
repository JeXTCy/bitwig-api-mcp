import test from 'node:test';import assert from 'node:assert/strict';
import { resolveNaturalValue } from '../src/legacy/natural.mjs';
function backend(curve){let value=0.4;const writes=[];return{writes,get value(){return value;},read:async()=>({success:true,verified:true,value,display:curve(value),context:'device-A'}),write:async(next,expected)=>{assert.ok(Math.abs(value-expected)<1e-6);const old=value;value=next;writes.push(next);return{success:true,verified:true,executed:old!==next,value,context:'device-A'};},guard:async()=>{}};}
test('natural solver finds actual logarithmic display without a guessed Hz curve',async()=>{
  const b=backend(n=>(10*1000**n).toFixed(1)+' Hz');const result=await resolveNaturalValue({...b,read:b.read,write:b.write,guard:b.guard,requested:'30 Hz'});assert.equal(result.verified,true);assert.equal(result.display,'30.0 Hz');assert.ok(result.probes.length<=24);assert.equal(result.previous,0.4);
});
test('unreachable quantized target is refused and original parameter is independently restored',async()=>{
  const b=backend(n=>Math.round(n*10)*10+' Hz');const result=await resolveNaturalValue({read:b.read,write:b.write,guard:b.guard,requested:'35 Hz'});assert.equal(result.success,false);assert.equal(result.restore.verified,true);assert.equal(b.value,0.4);
});
test('relative-volume target can use an observed -infinity endpoint',async()=>{
  const b=backend(n=>n===0?'-∞ dB':(20*Math.log10(n)).toFixed(1)+' dB');const result=await resolveNaturalValue({read:b.read,write:b.write,guard:b.guard,requested:'-9 dB'});assert.equal(result.verified,true);assert.equal(result.display,'-9.0 dB');
});
test('dry run does not probe and mute/automation guard can prevent all writes',async()=>{
  const b=backend(n=>(100*n)+' Hz');const plan=await resolveNaturalValue({read:b.read,write:b.write,guard:async()=>{throw new Error('unsafe');},requested:'30 Hz',dryRun:true});assert.equal(plan.executed,false);assert.equal(b.writes.length,0);
  await assert.rejects(resolveNaturalValue({read:b.read,write:b.write,guard:async()=>{throw new Error('unsafe');},requested:'30 Hz'}));assert.equal(b.writes.length,0);
});
test('interrupted probe is execution-unknown and cannot claim restoration',async()=>{
  const b=backend(n=>(100*n)+' Hz');const result=await resolveNaturalValue({read:b.read,guard:b.guard,requested:'30 Hz',write:async(n,expected)=>{await b.write(n,expected);const e=new Error('disconnected');e.code='EXTENSION_NOT_CONNECTED';throw e;}});
  assert.equal(result.executed,null);assert.equal(result.executionUncertain,true);assert.equal(result.restore.verified,false);assert.equal(result.success,false);
});
test('already requested display is read without any probe or probe precondition',async()=>{
  const b=backend(n=>(100*n)+' Hz');const result=await resolveNaturalValue({read:b.read,write:b.write,guard:async phase=>assert.equal(phase,'inspect'),requested:'40 Hz'});assert.equal(result.verified,true);assert.equal(result.executed,false);assert.equal(b.writes.length,0);
});
test('output:input ratio needs explicit display convention and preserves native display',async()=>{
 const b=backend(n=>n===1?'1:Infinity':'1:'+(1+7*n).toFixed(2));
 const result=await resolveNaturalValue({read:b.read,write:b.write,guard:b.guard,requested:'4:1',displayConvention:'output:input'});
 assert.equal(result.verified,true);assert.equal(result.display,'1:4.00');
 const wrong=backend(n=>'1:'+(1+7*n).toFixed(2));
 const failed=await resolveNaturalValue({read:wrong.read,write:wrong.write,guard:wrong.guard,requested:'4:1'});
 assert.equal(failed.success,false);assert.equal(failed.restore.verified,true);
});
