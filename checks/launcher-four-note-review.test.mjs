import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {reviewNoteReadbacks,reviewClipAppend,stageRequest,createOfflineProposalReview,targetTrack,requestedNotes} from '../drafts/launcher-four-note-review-20261021/review.mjs';
import {withOfflineHostImportGuards} from '../scripts/check-controlled-host-entry-20261019.mjs';
// Historical stored shapes and explicit synthetic mutations; never live evidence.
const historical=(await readFile(new URL('../docs/OPENCODE_NATIVE_FOUNDATION_ATTEMPT_20261020.jsonl',import.meta.url),'utf8')).trim().split('\n').map(JSON.parse).filter(r=>r.type==='response_received').map(r=>r.result);
const pairs=n=>historical.filter(r=>r?.data?.notes?.length===n&&r.data.readScope==='complete_cursor_window').slice(0,2).map(r=>structuredClone(r));
const recordedFour=pairs(4),recordedEmpty=pairs(0);assert.equal(recordedFour.length,2);assert.equal(recordedEmpty.length,2);
const context=recordedFour[0].data.context,baseNotes=structuredClone(recordedFour[0].data.notes);
const beforeSlots=historical.find(r=>r.items?.length&&r.totalItems!==undefined&&r.items.every(s=>!s.hasContent));
const afterSlots=historical.find(r=>r.items?.length&&r.totalItems!==undefined&&r.items[0].hasContent);
assert.ok(beforeSlots&&afterSlots);
function four(stage='notes'){
 const a=structuredClone(recordedFour);for(const [i,r]of a.entries()){r.requestId='EXPLICIT_OFFLINE_FIXTURE_'+stage+'_'+i;if(stage!=='notes')r.data.notes[0].velocity=0.5;if(stage==='duration')r.data.notes[0].duration=0.125;}
 return{context,stage,before:stage==='notes'?[]:stage==='velocity'?structuredClone(baseNotes):four('velocity').after[0].data.notes,after:a};
}
function clip(){
 const before=structuredClone(beforeSlots),after=[structuredClone(afterSlots),structuredClone(afterSlots)];
 // Explicit owner rebase for proposal tests. Source bytes remain historical.
 for(const r of [before,...after])r.trackId=targetTrack.id;
 const p=before.projectScope,scope={project:p.project,projectRootId:p.projectRootId,rootRevision:p.rootRevision,nameRevision:p.nameRevision,buildId:p.extension.build,extensionInstanceId:p.extension.instance};
 return{scope,before,after};
}
function empty(){const after=structuredClone(recordedEmpty);for(const[i,r]of after.entries()){r.data.context=context;r.requestId='EXPLICIT_OFFLINE_EMPTY_'+i;}return{context,stage:'clip',after};}
for(const stage of ['notes','velocity','duration'])test('complete stored/synthetic '+stage+' double readback compares every field without native proof',()=>{const r=reviewNoteReadbacks(four(stage));assert.equal(r.notes.length,4);assert.equal(r.nativeProvenanceVerified,false);assert.equal(r.coverage.fullClipVerified,false);assert.equal(r.nativeWriteAuthorized,false);});
test('complete empty grid and one-slot append accept bounded supplied evidence only',()=>{assert.equal(reviewNoteReadbacks(empty()).notes.length,0);assert.equal(reviewClipAppend(clip()).suppliedClipAppendComparisonPassed,true);});
const noteChanges={
 unknown:f=>f.after[0].executionUnknown=true,guardUnknown:f=>f.after[1].guardExecutionUnknown=true,getterUnknown:f=>f.after[0].getterReadEvidence={executionUnknown:true},
 wrongContext:f=>f.after[0].data.context+='x',wrongCursor:f=>f.after[0].data.cursor='track',arranger:f=>f.after[0].data.cursor='arranger',
 oneRead:f=>f.after.pop(),sameId:f=>f.after[1].requestId=f.after[0].requestId,missingId:f=>delete f.after[0].requestId,
 oneNativePass:f=>f.after[0].data.matchingReadPasses=1,partial:f=>f.after[0].data.completeCursorWindow=false,wrongCoverage:f=>f.after[0].data.cellsPerPass=4,
 requestedCells:f=>f.after[0].data.readScope='requested_cells',wrongGrid:f=>f.after[0].data.grid.revision++,gridUnknown:f=>f.after[0].data.grid.navigationExecutionUnknown=true,
 navigation:f=>f.after[0].data.grid.lastNavigationMethod='scrollToStep',wrongStepSize:f=>f.after[0].data.grid.stepBeatsRequested=0.5,
 sparse:f=>delete f.after[0].data.notes[1],duplicate:f=>f.after[0].data.notes[1]=structuredClone(f.after[0].data.notes[0]),
 extra:f=>f.after[0].data.notes.push({...f.after[0].data.notes[0],step:3}),wrongPitch:f=>f.after[0].data.notes[0].pitch++,wrongChannel:f=>f.after[0].data.notes[0].channel=1,
 nonFinite:f=>f.after[0].data.notes[0].duration=NaN,missingAfter:f=>f.after=new Array(2),changedExpression:f=>f.after[0].data.notes[0].pan=0.1,
 missingFullField:f=>{delete f.after[0].data.notes[0].pressure;delete f.after[1].data.notes[0].pressure;},
 hiddenUnknown:f=>f.after[0].hidden={writesUncertainUntilReload:true},unknownState:f=>f.after[0].state='EXECUTION_UNKNOWN',gapState:f=>f.after[1].state='OBSERVATION_GAP',untracked:f=>f.after[0].nativeCallEvidence={untrackedMutationPossible:true},executedNull:f=>f.after[0].hidden={executed:null},numericString:f=>{for(const r of f.after)r.data.notes[0].releaseVelocity='0.5';},wrongVelocity:f=>{for(const r of f.after)r.data.notes[0].velocity=0.4;},
 changedNeighbor:f=>{for(const r of f.after)r.data.notes[1].duration=0.125;}
};
for(const[name,change]of Object.entries(noteChanges))test('note comparison rejects '+name,()=>{const f=four('velocity');change(f);assert.throws(()=>reviewNoteReadbacks(f));});
for(const field of Object.keys(baseNotes[0]).filter(k=>!['channel','step','pitch','state','velocity','duration'].includes(k)))test('velocity/duration preserve public expression '+field,()=>{for(const stage of ['velocity','duration']){const f=four(stage);for(const r of f.after){const v=r.data.notes[0][field];r.data.notes[0][field]=typeof v==='number'?v+0.01:typeof v==='boolean'?!v:'changed';}assert.throws(()=>reviewNoteReadbacks(f));}});
const slotChanges={partial:f=>f.after[0].complete=false,sparse:f=>delete f.after[0].items[1],wrongTrack:f=>f.after[0].trackId='other',wrongRoot:f=>f.after[0].projectScope.rootRevision++,alreadyOccupied:f=>f.before.items[0].hasContent=true,secondClip:f=>{for(const r of f.after){r.items[1]=structuredClone(r.items[0]);r.items[1].sceneIndex=1;}},neighborSelection:f=>{for(const r of f.after)r.items[1].isSelected=true;},active:f=>f.after[0].items[0].isPlaying=true,missingRow:f=>f.after[0].items.pop(),reorder:f=>f.after[0].items.reverse(),unknown:f=>f.after[0].executionUnknown=true};
for(const[name,change]of Object.entries(slotChanges))test('slot comparison rejects '+name,()=>{const f=clip();change(f);assert.throws(()=>reviewClipAppend(f));});
test('four exact proposals require independent supplied readbacks between stages and authorize nothing',()=>{const review=createOfflineProposalReview();let before=[],currentContext;for(const stage of ['clip','notes','velocity','duration']){const input=stage==='clip'?{}:{context:currentContext,before};assert.equal(review.review(stageRequest(stage,input),input).nativeDispatchAuthorized,false);const evidence=stage==='clip'?{...empty(),clipAppend:clip(),loopLengthBeats:4}:four(stage);const r=review.acceptSuppliedReadbacks(evidence);before=r.notes;currentContext=r.context;}assert.equal(review.status().stagesCompared,4);assert.equal(review.status().nextStage,null);assert.equal(review.status().nativeDispatchAuthorized,false);assert.throws(()=>review.review(stageRequest('clip'),{}));});
test('duplicate proposal is terminal before a second supplied command',()=>{const r=createOfflineProposalReview();r.review(stageRequest('clip'),{});assert.throws(()=>r.review(stageRequest('clip'),{}));assert.equal(r.status().held,true);assert.throws(()=>r.acceptSuppliedReadbacks({...empty(),clipAppend:clip(),loopLengthBeats:4}));});
test('wrong command cannot be repaired within the same proposal scope',()=>{for(const field of ['track','sceneIndex','lengthBeats']){const r=createOfflineProposalReview(),request=stageRequest('clip');request.arguments[field]=field==='track'?{id:'other'}:2;assert.throws(()=>r.review(request,{}));assert.throws(()=>r.review(stageRequest('clip'),{}));}});
test('readback failure prevents any next proposal and mismatched contexts cannot replace prior evidence',()=>{for(const contextChange of [false,true]){const r=createOfflineProposalReview();r.review(stageRequest('clip'),{});if(!contextChange){assert.throws(()=>r.acceptSuppliedReadbacks({...empty(),clipAppend:clip(),loopLengthBeats:3}));}else{const b=r.acceptSuppliedReadbacks({...empty(),clipAppend:clip(),loopLengthBeats:4});assert.throws(()=>r.review(stageRequest('notes',{context:context+'other'}),{context:context+'other',before:b.notes}));}assert.equal(r.status().held,true);}});
test('supplied readbacks cannot replace the prior admitted context or notes',()=>{for(const change of [e=>e.context+='other',e=>e.before=[...baseNotes]]){const r=createOfflineProposalReview();r.review(stageRequest('clip'),{});const previous=r.acceptSuppliedReadbacks({...empty(),clipAppend:clip(),loopLengthBeats:4});const input={context,before:previous.notes};r.review(stageRequest('notes',input),input);const e=four();change(e);assert.throws(()=>r.acceptSuppliedReadbacks(e));assert.equal(r.status().held,true);}});
test('actual existing service handler uses exactly one simulated notes command and the real 191 contracts match schemas',async()=>{
 const guarded=await withOfflineHostImportGuards(async()=>{
  const{definitions,createService}=await import('../drafts/track-structure-settle-20261020/server.mjs');assert.equal(definitions.length,191);
  const{AjvJsonSchemaValidator}=await import('@modelcontextprotocol/sdk/validation/ajv');const ajv=new AjvJsonSchemaValidator();
  const catalog=JSON.parse(await readFile(new URL('../drafts/bounded-observation-queue-review-20261020/native-harness/contracts.json',import.meta.url),'utf8'));
  for(const stage of ['clip','notes','velocity','duration']){const request=stageRequest(stage,{context,before:stage==='duration'?four('velocity').after[0].data.notes:baseNotes});assert.equal(ajv.getValidator(catalog.find(t=>t.name===request.name).inputSchema)(request.arguments).valid,true);}
  const commands=[],frame=four().after[0],bridge={connected:true,compatible:true,state:{buildId:'a'.repeat(64),extensionInstanceId:'00000000-0000-4000-8000-000000000001'},async call(c){commands.push(structuredClone(c));assert.equal(c.op,'notes');return structuredClone(frame);}};
  const s=createService(bridge),r=await definitions.find(d=>d.name==='bitwig_get_notes').handler(s,{cursor:'selection',context,channel:0});assert.deepEqual(r,frame);assert.equal(commands.length,1);assert.deepEqual(commands[0],{op:'notes',cursor:'selection',context,channel:0});
 });assert.deepEqual(guarded.attempts,[]);
});
