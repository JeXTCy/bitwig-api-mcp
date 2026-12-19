import test from 'node:test';
import assert from 'node:assert/strict';
import { normalize, parseNatural, validateDisplay, resolveTarget, matches, Transactions, SerialExecutor } from '../src/legacy/core.mjs';

test('target resolution rejects duplicate names and mismatched identities', () => {
  const tracks = [{ id: 'a', index: 0, name: 'Kick' }, { id: 'b', index: 1, name: 'Kick' }];
  assert.throws(() => resolveTarget(tracks, { name: 'Kick' }, 'TRACK'), e => e.code === 'AMBIGUOUS_TRACK');
  assert.equal(resolveTarget(tracks, { id: 'b' }, 'TRACK').index, 1);
  assert.throws(() => resolveTarget(tracks, { id: 'b', index: 0 }, 'TRACK'), e => e.code === 'TRACK_NOT_FOUND');
  assert.throws(() => resolveTarget(tracks, {}, 'TRACK'), e => e.code === 'INVALID_TARGET');
});
test('normalization never fabricates a natural-unit mapping', () => {
  assert.throws(() => normalize('30 Hz'), e => e.code === 'UNIT_CONVERSION_UNAVAILABLE');
  assert.throws(() => normalize(1.1), e => e.code === 'VALUE_OUT_OF_RANGE');
  assert.equal(normalize('50 %').normalized, 0.5);
  assert.equal(normalize('100 Hz', { unit: 'hz', min: 10, max: 1000, scale: 'log' }).normalized, 0.5);
  assert.equal(normalize('-6 dB', { unit: 'db', min: -12, max: 0, scale: 'linear' }).normalized, 0.5);
  assert.throws(() => normalize('12 ms', { unit: 'hz', min: 1, max: 100, scale: 'log' }));
});
test('normalized parameter names accept case/punctuation but preserve ambiguity and ID constraints',()=>{
  const values=[{id:'a',name:'Low-Cut Frequency'},{id:'b',name:'Low Cut Frequency'}];
  assert.throws(()=>resolveTarget(values,{name:'low_cut frequency',nameMatch:'normalized'},'PARAMETER'),e=>e.code==='AMBIGUOUS_PARAMETER');
  assert.equal(resolveTarget(values,{id:'b',name:'LOW-CUT Frequency',nameMatch:'normalized'},'PARAMETER').id,'b');
  assert.throws(()=>resolveTarget(values,{nameMatch:'normalized'},'PARAMETER'),e=>e.code==='INVALID_TARGET');
  assert.throws(()=>resolveTarget(values,{name:'---',nameMatch:'normalized'},'PARAMETER'),e=>e.code==='INVALID_TARGET');
});
test('display readback compares converted units and rejects mismatches', () => {
  assert.equal(validateDisplay('2.50 kHz', parseNatural('2500 Hz')), true);
  assert.equal(validateDisplay('20.0 Hz', parseNatural('30 Hz')), false);
  assert.equal(validateDisplay('30.1 Hz', parseNatural('30 Hz')), false);
  assert.equal(validateDisplay('4:1', parseNatural('4:1')), true);
  assert.equal(validateDisplay('unknown', parseNatural('30 Hz')), false);
  assert.equal(matches(NaN, NaN), false);
  assert.equal(matches([0.699999988,0.5],[0.7,0.5]),true);
});
test('transaction commit re-reads targets and detects intervening manual change', async () => {
  const calls = []; const tx = new Transactions(async cmd => { calls.push(cmd); return { success: true, value: 0.4 }; });
  tx.begin('t'); tx.record('t', { mode: 'raw' }, { verified: true, target: 'track.volume', previous: 0.1, actual: 0.5, executed: true });
  const result = await tx.commit('t');
  assert.equal(result.verified, false); assert.equal(result.state, 'FAILED'); assert.equal(calls[0].mode, 'raw');
});
test('rollback uses reverse order and compare-and-set; failed restore is not success', async () => {
  const calls = []; const tx = new Transactions(async cmd => { calls.push(cmd); return { verified: calls.length !== 2 }; });
  tx.begin('t');
  tx.record('t', {}, { verified: true, target: 'a', previous: 0.1, actual: 0.5, executed: true });
  tx.record('t', {}, { verified: true, target: 'b', previous: 0.2, actual: 0.6, executed: true });
  const result = await tx.rollback('t');
  assert.deepEqual(calls.map(c => c.path), ['b', 'a']); assert.equal(calls[0].expectedCurrent, 0.6); assert.equal(result.verified, false); assert.equal(result.state, 'ROLLBACK_FAILED');
});
test('operations remain serialized after rejection', async () => {
  const queue = new SerialExecutor(); const order = [];
  const first = queue.run(async () => { order.push(1); throw new Error('fail'); });
  const second = queue.run(async () => { order.push(2); return 42; });
  await assert.rejects(first); assert.equal(await second, 42); assert.deepEqual(order, [1, 2]);
});
test('transaction cannot verify the wrong track after bank rebinding; rollback keeps context', async () => {
  const calls=[]; const tx = new Transactions(async command => {calls.push(command);return command.op==='read'?{success:true,value:0.5,context:'track-B'}:{verified:false};});
  tx.begin('t');tx.record('t',{}, {verified:true,executed:true,target:'tracks.0.volume',previous:0.3,actual:0.5,context:'track-A'});
  assert.equal((await tx.commit('t')).verified,false);
  await tx.rollback('t');assert.equal(calls[1].context,'track-A');
});
test('commit verifies final write per target and preserves failure state after disconnect',async()=>{
  let reads=0;const tx=new Transactions(async()=>{reads++;return{success:true,verified:true,value:0.7,context:'same'};});tx.begin('t');
  tx.record('t',{}, {verified:true,executed:true,target:'a',previous:0.1,actual:0.5,context:'same'});tx.record('t',{}, {verified:true,executed:true,target:'a',previous:0.5,actual:0.7,context:'same'});
  assert.equal((await tx.commit('t')).verified,true);assert.equal(reads,1);
  const disconnected=new Transactions(async()=>{const e=new Error('private internal data');e.code='EXTENSION_NOT_CONNECTED';throw e;});disconnected.begin('x');disconnected.record('x',{}, {verified:true,executed:true,target:'a',previous:0.1,actual:0.5});
  assert.equal((await disconnected.commit('x')).state,'FAILED');assert.equal((await disconnected.rollback('x')).state,'ROLLBACK_FAILED');
});
test('rollback cannot claim restoration for an operation with unknown execution',async()=>{
  const tx=new Transactions(async()=>({verified:true}));tx.begin('x');tx.record('x',{}, {verified:false,executed:null,executionUncertain:true});
  const result=await tx.rollback('x');assert.equal(result.verified,false);assert.equal(result.state,'ROLLBACK_FAILED');assert.equal(result.results[0].error.code,'EXECUTION_UNCERTAIN');
});
