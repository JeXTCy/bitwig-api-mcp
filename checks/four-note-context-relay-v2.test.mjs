import test from 'node:test';
import assert from 'node:assert/strict';
import {createReviewedContextRelay,contextAlias} from '../drafts/four-note-context-relay-20261021/context-relay-v2.mjs';
import {stageRequest} from '../drafts/launcher-four-note-review-20261021/review.mjs';

const context=JSON.stringify([['projectRoot','offline-root',2],'MCP TEST offline',[0,'']]);
const request=()=>stageRequest('notes',{context});
const rpc=r=>({jsonrpc:'2.0',id:1,method:'tools/call',params:structuredClone(r)});

test('model sees alias; exact local context restored before existing one-shot admission',()=>{
 const r=createReviewedContextRelay(request()),m=r.modelRequest();
 assert.equal(m.arguments.context,contextAlias);
 assert.equal(JSON.stringify(r.modelTool()).includes(context),false);
 const accepted=r.review(rpc(m));
 assert.equal(accepted.admitted,true);assert.equal(accepted.nativeDispatchAuthorized,false);
 assert.deepEqual(accepted.rpc.params,request());assert.equal(r.status().admitted.length,1);
 assert.equal(r.review(rpc(m)).reason,'ONE_SHOT_ALREADY_CONSUMED');
 assert.equal(r.status().held,true);
});
for(const [name,mutate] of [
 ['wrong alias',r=>r.arguments.context+=':'],
 ['original opaque context supplied by model',r=>r.arguments.context=context],
 ['changed pitch',r=>r.arguments.notes[0].pitch++],
 ['changed velocity',r=>r.arguments.notes[0].velocity++],
 ['missing duration',r=>delete r.arguments.notes[0].duration],
 ['extra note',r=>r.arguments.notes.push({...r.arguments.notes[0]})],
 ['reordered notes',r=>r.arguments.notes.reverse()],
 ['confirm false',r=>r.arguments.confirm=false],
 ['dry run true',r=>r.arguments.dryRun=true],
 ['extra field',r=>r.arguments.unreviewed=true],
 ['wrong tool',r=>r.name='bitwig_create_note_clip'],
 ['sparse note array',r=>delete r.arguments.notes[1]],
]) test(name+' terminally refuses before existing admission',()=>{
 const r=createReviewedContextRelay(request()),m=r.modelRequest();mutate(m);
 assert.equal(r.review(rpc(m)).admitted,false);
 assert.equal(r.status().consumed,false);assert.equal(r.status().admitted.length,0);
 assert.equal(r.review(rpc(r.modelRequest())).reason,'CONTEXT_RELAY_HELD');
});
test('mutating caller request and returned model request cannot change binding',()=>{
 const input=request(),r=createReviewedContextRelay(input);input.arguments.context='other';
 const m=r.modelRequest();m.arguments.notes[0].pitch=99;
 assert.deepEqual(r.review(rpc(r.modelRequest())).rpc.params,request());
});
test('edit operation retains all exact expectedCurrent and changes fields',()=>{
 const input={name:'bitwig_edit_notes',arguments:{cursor:'selection',context,confirm:true,dryRun:false,notes:[{channel:0,step:0,pitch:60,expectedCurrent:{velocity:96/127,duration:0.25,pressure:0},changes:{velocity:0.5}}]}};
 const r=createReviewedContextRelay(input);assert.deepEqual(r.review(rpc(r.modelRequest())).rpc.params,input);
 const s=createReviewedContextRelay(input),m=s.modelRequest();m.arguments.notes[0].expectedCurrent.pressure=0.000001;
 assert.equal(s.review(rpc(m)).admitted,false);
});
test('opaque bound context is preserved without JSON assumptions',()=>{
 const input=request();input.arguments.context='[["root"]:';
 const r=createReviewedContextRelay(input);assert.deepEqual(r.review(rpc(r.modelRequest())).rpc.params,input);
});
test('non-tool RPC cannot consume or bypass relay',()=>{
 const r=createReviewedContextRelay(request());assert.equal(r.review({method:'ping'}).admitted,false);
 assert.equal(r.status().consumed,false);assert.equal(r.status().held,true);
});
test('model schema pins every requested field including alias',()=>{
 const r=createReviewedContextRelay(request()),s=r.modelTool().inputSchema;
 assert.equal(s.additionalProperties,false);assert.equal(s.properties.context.const,contextAlias);
 assert.equal(s.properties.notes.minItems,4);assert.equal(s.properties.notes.maxItems,4);
 assert.equal(s.properties.notes.items.anyOf[0].properties.pitch.const,60);
 assert.equal(Object.hasOwn(s.properties.notes,'prefixItems'),false);
});
