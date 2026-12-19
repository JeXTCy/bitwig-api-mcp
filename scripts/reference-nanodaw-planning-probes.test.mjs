import test from 'node:test';
import assert from 'node:assert/strict';
import {createLiteRtProvider} from '@beat-twin/litert-provider';

// Diagnostic evidence for the pinned reference only; no provider or DAW contact.
const patch={schemaVersion:2,tempoBpm:118,track:{kind:'instrument',name:'Probe',instrumentId:'bass',clip:{name:'Probe',lengthBeats:4,notes:[{pitch:36,velocity:100,startBeat:0,lengthBeats:1}]}}};
const call=(id,name,args={})=>({id,type:'function',function:{name,arguments:JSON.stringify(args)}});
const completion=calls=>({id:'probe',object:'chat.completion',created:1,model:'offline-model',choices:[{index:0,message:{role:'assistant',content:null,tool_calls:calls},finish_reason:'tool_calls'}]});
const fake=responses=>async()=>{assert.ok(responses.length);return Response.json(responses.shift());};
const models={object:'list',data:[{id:'offline-model'}]};

test('reference provider accepts two read calls in one response despite its one-tool prompt',async()=>{
  const invoked=[];
  const provider=createLiteRtProvider({baseUrl:'http://offline.invalid/',songPatchVersion:2,fetch:fake([models,completion([call('list','list_daw_targets'),call('inspect','inspect_session',{dawId:'nanodaw'})]),completion([call('proposal','propose_song_patch',patch)])])});
  const result=await provider.runAgent({request:'Create bass at 118 BPM',handlers:{list_daw_targets:()=>{invoked.push('list');return ['nanodaw'];},inspect_session:()=>{invoked.push('inspect');return {revision:0};},propose_song_patch:()=>({prepared:true})}});
  assert.deepEqual(invoked,['list','inspect']);assert.equal(result.steps,2);assert.equal(result.toolCalls.length,3);
});

test('reference provider body may complete after its timeout when injected body ignores abort',async()=>{
  let aborted=false;
  const provider=createLiteRtProvider({baseUrl:'http://offline.invalid/',timeoutMs:5,fetch:async(_url,init)=>({ok:true,status:200,text:()=>new Promise(resolve=>{const finish=()=>{aborted=true;resolve(JSON.stringify(models));};if(init.signal.aborted)finish();else init.signal.addEventListener('abort',finish,{once:true});})})});
  const result=await provider.listModels();assert.equal(aborted,true);assert.deepEqual(result,[{id:'offline-model'}]);
});

test('reference V2 target validation can reject a later read after invoking an earlier read',async()=>{
  let lists=0,inspections=0,proposals=0;
  const provider=createLiteRtProvider({baseUrl:'http://offline.invalid/',songPatchVersion:2,fetch:fake([models,completion([call('list','list_daw_targets'),call('bitwig','inspect_session',{dawId:'bitwig'})])])});
  await assert.rejects(provider.runAgent({request:'Create bass',handlers:{list_daw_targets:()=>{lists++;return ['nanodaw'];},inspect_session:()=>{inspections++;},propose_song_patch:()=>{proposals++;}}}),e=>e.code==='invalid_tool_arguments');
  assert.equal(lists,1);assert.equal(inspections,0);assert.equal(proposals,0);
});
