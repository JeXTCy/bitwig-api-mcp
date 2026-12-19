import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createQuietHealthReader} from '../release-candidates/send-bank-fb6ef7c5-ff97-4409-bd11-36de953f146e/scripts/quiet-health.mjs';
const healthy=(http=0,native=0)=>({bitwigConnected:true,buildMatches:true,pendingCommands:http,state:{pendingCommands:native,buildId:'unchanged'}});
function fixture(sequence,options={}){
 let clock=0,index=0;const pauses=[];
 const reader=createQuietHealthReader({read:async()=>sequence[Math.min(index++,sequence.length-1)],now:()=>clock,pause:async ms=>{pauses.push(ms);clock+=ms;},timeoutMs:30,intervalMs:10,...options});
 return {...reader,pauses};
}
test('already idle returns the same actual object without waiting',async()=>{const actual=healthy(),f=fixture([actual]);assert.equal(await f.health(),actual);assert.deepEqual(f.pauses,[]);assert.equal(f.evidence.reads,1);});
test('HTTP and native busy queues both settle with fresh responses',async()=>{const idle=healthy(),f=fixture([healthy(1,0),healthy(0,1),idle]);assert.equal(await f.health(),idle);assert.deepEqual(f.pauses,[10,10]);assert.equal(f.evidence.busyObservations,2);assert.equal(f.evidence.mutations,0);});
test('deadline returns unchanged busy response and never fabricates zero',async()=>{const actual=healthy(2,1),f=fixture([actual]);assert.equal(await f.health(),actual);assert.equal(f.evidence.timedOut,1);assert.equal(actual.pendingCommands,2);assert.deepEqual(f.pauses,[10,10,10]);});
for(const actual of [{...healthy(1),bitwigConnected:false},{...healthy(1),buildMatches:false},{...healthy(),pendingCommands:undefined},{...healthy(),pendingCommands:-1},{...healthy(),state:undefined}]){
 test('unready or invalid evidence is forwarded to the original guard',async()=>{const f=fixture([actual]);assert.equal(await f.health(),actual);assert.deepEqual(f.pauses,[]);});
}
test('read failure propagates without retries or altered evidence',async()=>{const error=new Error('READ_FAILED'),f=fixture([],{read:async()=>{throw error;}});await assert.rejects(f.health(),e=>e===error);assert.deepEqual(f.pauses,[]);});
test('connected to disconnected transition returns actual disconnected state',async()=>{const lost={...healthy(1),bitwigConnected:false},f=fixture([healthy(1),lost]);assert.equal(await f.health(),lost);assert.deepEqual(f.pauses,[10]);});
test('wait is capped by the remaining deadline',async()=>{const actual=healthy(1),f=fixture([actual],{timeoutMs:25});assert.equal(await f.health(),actual);assert.deepEqual(f.pauses,[10,10,5]);});
test('invalid waiting configuration is rejected',()=>{for(const timeoutMs of [0,10001,NaN])assert.throws(()=>createQuietHealthReader({read:async()=>healthy(),timeoutMs}));});
