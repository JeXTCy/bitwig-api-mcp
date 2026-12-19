import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {stripTypeScriptTypes} from 'node:module';
import {createHash} from 'node:crypto';
const ref=new URL('../research/beat-twin/',import.meta.url),read=p=>readFile(new URL(p,ref),'utf8'),sha=s=>createHash('sha256').update(s).digest('hex');
const core=await read('bitwig-controller/BeatTwin/BeatTwin.control.ts'),midi=await read('bitwig-controller/BeatTwin/midi.ts'),creative=await read('bitwig-controller/BeatTwin/creative.ts');
const midiFixture=await read('tests/bitwig-controller-midi.test.ts'),creativeFixture=await read('tests/bitwig-controller-creative.test.ts');
function fixture(text,end,globals){const start=text.indexOf('function harness('),stop=text.indexOf(end,start);assert.ok(start>=0&&stop>start);const maintained=text.slice(start,stop),context={...globals};runInNewContext(stripTypeScriptTypes(maintained)+'\nglobalThis.reviewHarness=harness;',context,{timeout:2000});console.log(JSON.stringify({kind:'maintained-fixture-prefix',sourceSha256:sha(text),harnessPrefixSha256:sha(maintained)}));return context.reviewHarness;}
// Reuse the maintained synthetic host fixtures; execute the actual controller modules.
// No fixture test body or controller handler is copied or replaced.
const midiHarness=fixture(midiFixture,'\ntest(',{assert,runInNewContext,core,midi}),creativeHarness=fixture(creativeFixture,'\nconst coordinate',{assert,runInNewContext,source:creative});
test('review: exhausted MIDI release retries retain uncertainty but permit a different injected pitch',()=>{
 const h=midiHarness();assert.ok(h.rpc('note_input.play_note',[0,60,100,1]).result);
 h.input.sendRawMidiEvent=(status,a,b)=>{h.calls.push([status,a,b]);if(status===128)throw Error('synthetic release failure');};
 for(let i=0;i<4;i++){assert.ok(h.scheduled[i]);h.scheduled[i].fn();}assert.equal(h.scheduled.length,4);
 const before=h.rpc('note_input.get_status').result;assert.deepEqual(Array.from(before.trackedInjectedPitches),[60]);assert.match(before.cleanupError,/synthetic release failure/);
 const next=h.rpc('note_input.send_note_on',[0,61,90]);assert.equal(next.result.status,'dispatched');assert.equal(next.result.verified,false);assert.deepEqual(Array.from(h.rpc('note_input.get_status').result.trackedInjectedPitches),[60,61]);
});
test('review: note-grid callback can release expression barrier after local getter echo without coordinate attribution',()=>{
 const h=creativeHarness(),coordinate={step:0,pitch:36},before=h.rpc('clip.get_note_expressions',[0,0,[coordinate]]);
 const result=h.rpc('clip.set_note_expressions',[0,0,before.snapshotId,[{...coordinate,pressure:0.3}]]);assert.equal(result.verified,false);
 h.noteValues.pressure=0.3;h.settle();assert.notEqual(h.ctx.creativeState.pending,null);
 // The production note observer ignores its event coordinates; this is a whole-grid notification.
 h.noteNotify();h.settle();assert.equal(h.ctx.creativeState.pending,null);assert.equal(result.verified,false);
});
test('review: forward filter scroll barrier releases on observed movement in the opposite direction',()=>{
 const h=creativeHarness(),column=h.columns.category;column.bank.scrollPosition().emit(16);h.settle();
 const before=h.rpc('browser.get_filter_items',['category']);assert.equal(before.coverage.scrollPosition,16);
 const result=h.rpc('browser.scroll_filter_items',['category','forward',before.snapshotId]);assert.equal(result.status,'dispatched');assert.equal(result.verified,false);assert.deepEqual(Array.from(h.calls,row=>Array.from(row)),[['category.scrollPageForwards']]);
 column.bank.scrollPosition().emit(0);h.settle();assert.equal(h.ctx.creativeState.pending,null);assert.equal(h.rpc('browser.get_filter_items',['category']).coverage.scrollPosition,0);
});
test('review: creative partial dispatch count excludes a setter that takes effect and then throws',()=>{
 const h=creativeHarness(),before=h.rpc('transport.get_arranger_loop'),duration=h.transport.arrangerLoopDuration(),start=h.transport.arrangerLoopStart();
 start.set=next=>{h.calls.push(['start',next]);start.update(next);};duration.set=next=>{h.calls.push(['duration',next]);duration.update(next);throw Error('synthetic post-effect failure');};
 const result=h.rpc('transport.set_arranger_loop',[true,4,8,before.snapshotId]);assert.equal(result.status,'partial');assert.equal(result.dispatchedCount,1);assert.equal(result.totalCount,3);assert.equal(result.uncertain,true);assert.equal(result.verified,false);assert.equal(start.get(),4);assert.equal(duration.get(),8);assert.equal(h.calls.length,2);assert.equal(h.ctx.creativeState.pending.failed,true);
});
