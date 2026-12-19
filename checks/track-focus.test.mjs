import test from 'node:test';import assert from 'node:assert/strict';
import {focusResolvedTrack} from '../src/main-source/track-focus.mjs';
function fixture({id='wanted',exists=true,readResult,dispatchResult}={}){
 const calls=[];let arm=false;
 const service={makeError:(code,message,details)=>Object.assign(Error(message),{code,details}),
 async read(path){calls.push({read:path});if(path==='cursorTrack.channelId'&&!exists)throw Object.assign(Error('cursor has no target'),{code:'TARGET_NOT_FOUND'});return readResult?.(path)??{success:true,verified:true,executed:false,value:path.endsWith('exists')?exists:id};},
 async call(c){calls.push(c);arm=true;return dispatchResult??{success:true,verified:true,executed:true,trackId:'wanted'};}};
 return{service,calls,arm:()=>arm,item:{id:'wanted',name:'Own'}};
}
test('already focused instrument stays disarmed even when native reselection would auto-arm',async()=>{
 const f=fixture();assert.equal(await focusResolvedTrack(f.service,f.item),f.item);assert.equal(f.arm(),false);assert.equal(f.calls.length,2);assert.ok(f.calls.every(c=>c.read));
});
test('device reader with a different cursor refuses selection before any native target command',async()=>{
 const f=fixture({id:'other'});await assert.rejects(focusResolvedTrack(f.service,f.item,{allowSelection:false}),{code:'CURSOR_SELECTION_REQUIRED'});assert.equal(f.arm(),false);assert.equal(f.calls.length,2);
});
test('device reader accepts matching cursor without fake target receipt',async()=>{
 const f=fixture();assert.equal(await focusResolvedTrack(f.service,f.item,{allowSelection:false}),f.item);assert.equal(f.calls.filter(c=>c.op).length,0);
});
test('absent cursor cannot be selected implicitly by device inventory',async()=>{
 const f=fixture({exists:false});await assert.rejects(focusResolvedTrack(f.service,f.item,{allowSelection:false}),{code:'CURSOR_SELECTION_REQUIRED'});assert.equal(f.arm(),false);assert.deepEqual(f.calls,[{read:'cursorTrack.exists'}]);
});
test('explicit focus selects a track when the cursor has no target without reading its inaccessible channelId',async()=>{
 const f=fixture({exists:false});assert.equal(await focusResolvedTrack(f.service,f.item),f.item);assert.deepEqual(f.calls.map(c=>c.read??c.op),['cursorTrack.exists','targetTrack']);assert.equal(f.calls.filter(c=>c.op==='targetTrack').length,1);
});
test('explicit focus still executes a required different-track selection once',async()=>{
 const f=fixture({id:'other'});assert.equal(await focusResolvedTrack(f.service,f.item),f.item);assert.equal(f.calls.filter(c=>c.op==='targetTrack').length,1);
});
for(const result of [{success:true,verified:false,executed:false},{success:true,verified:true,executed:false,value:null}])test('unconfirmed cursor does not dispatch selection '+JSON.stringify(result),async()=>{
 const f=fixture({readResult:()=>result});await assert.rejects(focusResolvedTrack(f.service,f.item),{code:'READBACK_FAILED'});assert.equal(f.calls.length,1);assert.equal(f.arm(),false);
});
test('unknown first getter preserves uncertainty and never reads cursor id',async()=>{
 const result={success:false,verified:false,executed:null,executionUnknown:true};const f=fixture({readResult:()=>result});await assert.rejects(focusResolvedTrack(f.service,f.item),e=>e.code==='EXECUTION_UNKNOWN'&&e.details.result===result);assert.equal(f.calls.length,1);
});
test('unknown selection remains terminal evidence without subsequent getter or retry',async()=>{
 const result={success:false,verified:false,executed:null,executionUnknown:true};const f=fixture({id:'other',dispatchResult:result});await assert.rejects(focusResolvedTrack(f.service,f.item),e=>e.code==='EXECUTION_UNKNOWN'&&e.details.result===result);assert.equal(f.calls.length,3);
});
