import test from 'node:test';
import assert from 'node:assert/strict';
import {observedPage} from '../src/legacy/paging.mjs';
function fixture({changedContext=false,noNewRevision=false,neverArrives=false,rejected=false}={}){
 let reads=0,time=0;const commands=[],before={success:true,verified:true,value:0,context:'project-root',observedRevision:7};
 return {commands,read:async()=>{reads++;return reads<=2?before:{...before,value:neverArrives?0:16,context:changedContext?'different-project':'project-root',observedRevision:noNewRevision?7:8};},call:async c=>{commands.push(c);return {...before,target:c.path,requested:16,actual:0,executed:!rejected,success:false,verified:false,error:{code:rejected?'CONCURRENT_CHANGE':'READBACK_MISMATCH'}};},options:{timeoutMs:240,now:()=>time,wait:async ms=>{time+=ms;}}};
}
test('late native page observation is read without redispatch and requires a new revision',async()=>{
 const s=fixture();await observedPage(s.read,s.call,'tracks.scrollPosition',16,s.options);assert.equal(s.commands.length,1);assert.deepEqual(s.commands[0],{op:'set',path:'tracks.scrollPosition',value:16,context:'project-root',expectedCurrent:0});
 for(const args of [{noNewRevision:true},{neverArrives:true}]){const f=fixture(args);await assert.rejects(observedPage(f.read,f.call,'tracks.scrollPosition',16,f.options),e=>e.code==='READBACK_MISMATCH');assert.equal(f.commands.length,1);}
});
test('page recovery refuses changed context and commands rejected before execution',async()=>{
 for(const args of [{changedContext:true},{rejected:true}]){const s=fixture(args);await assert.rejects(observedPage(s.read,s.call,'tracks.scrollPosition',16,s.options),e=>e.code===(args.changedContext?'STALE_TARGET':'CONCURRENT_CHANGE'));assert.equal(s.commands.length,1);}
});
test('already observed page needs no setter and normal verified setter needs no extra reads',async()=>{
 let reads=0,calls=0;const read=async()=>{reads++;return {value:16,verified:true};};await observedPage(read,async()=>{calls++;},'tracks.scrollPosition',16);assert.equal(calls,0);assert.equal(reads,1);
 await observedPage(async()=>({value:0,context:'root',observedRevision:1}),async()=>{calls++;return {success:true,verified:true};},'tracks.scrollPosition',16);assert.equal(calls,1);
});
