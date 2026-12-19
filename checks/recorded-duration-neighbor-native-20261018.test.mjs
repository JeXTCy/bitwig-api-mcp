import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createHash} from 'node:crypto';
import {readNativeReceiptLog} from '../scripts/native-receipt-sink.mjs';import {sameNotes,fields} from '../scripts/bounded-dual-cursor-g2-g3-20261016.mjs';
const read=p=>JSON.parse(readFileSync(p)),p=read('docs/DURATION_NEIGHBOR_NATIVE_PLAN_20261018.json'),positive=read(p.report),negative=read('docs/DURATION_GROWTH_NATIVE_20261018.json'),seal=read('docs/DURATION_NEIGHBOR_NATIVE_VERIFIED_20261018.json'),raw=await readNativeReceiptLog(p.rawJournal);
test('three actual native duration variants preserve original and visible neighbors through independent reads',()=>{
 for(const id of ['humanize_shorter_neighbor_preserved','duration_quantize_shorter_neighbor_preserved','legato_isolated_last_neighbor_preserved'])assert.ok(positive.cases.some(c=>c.id===id&&c.independentOriginalAndCopyReads===2&&c.fullVisibleNoteWindow));
 const original=positive.actions.find(a=>a.name==='bitwig_get_notes'&&a.args.cursor==='track').result.data.notes.map(fields);
 for(const a of positive.actions.filter(a=>a.name==='bitwig_get_notes'&&a.args.cursor==='track'))sameNotes(a.result.data.notes.map(fields),original);
 const expected=[['bitwig_humanize_notes',.45715808868408203],['bitwig_quantize_note_durations',.25],['bitwig_legato_notes',.25]];for(const [name,duration]of expected){const a=positive.actions.find(a=>a.name===name);assert.equal(a.result.neighborReadbackVerified,true);assert.equal(a.result.executed,true);assert.equal(a.result.actual[0].duration,duration);}
});
test('new real duration-only probe changes neighbor and is truthfully rejected before followup',()=>{
 const writes=raw.receipts.filter(n=>n.request.op==='editNotes'),last=writes.at(-1);assert.deepEqual(last.request.notes.map(n=>({step:n.step,pitch:n.pitch,changes:Object.keys(n.changes)})),[{step:0,pitch:60,changes:['duration']}]);assert.equal(negative.result.executed,true);assert.equal(negative.result.executionUnknown,false);assert.equal(negative.result.error.code,'NOTE_NEIGHBOR_CHANGED');assert.equal(negative.result.neighborDifferences[0].actual,.125);assert.equal(negative.finalPassiveHealth.quarantined,true);assert.equal(negative.actions.at(-1).name,'bitwig_humanize_notes');assert.equal(raw.receipts.at(-1).request.op,'notes');assert.ok(raw.receipts.every(n=>Date.parse(n.at)<=Date.parse(negative.finishedAt)));
});
test('local planner failure is separately evidenced and never reclassified as a native unknown write',()=>{
 assert.equal(positive.error.code,'INVALID_NOTE_DURATION');assert.equal(positive.held,true);assert.equal(positive.finalPassiveHealth.quarantined,false);assert.equal(positive.actions.filter(a=>a.name==='bitwig_humanize_notes').length,1);assert.ok(positive.actions.every(a=>a.result.success&&a.result.verified&&a.result.executed!==null&&!a.result.executionUnknown&&!a.result.guardExecutionUnknown));assert.equal(negative.knownDriverPlanningErrorNotNativeUnknown,true);assert.equal(negative.preflightFullWindowAndSlotsDoubleReadVerified,true);
});
test('frozen native evidence and baseline hashes remain unchanged after authorized own TEST discard',()=>{
 for(const f of seal.files)assert.equal(createHash('sha256').update(readFileSync(f.path)).digest('hex'),f.sha256);
 const c=read('docs/DURATION_NEIGHBOR_TEST_CLOSED_20261018.json');assert.equal(c.currentOwnTestOpen,false);assert.equal(c.gui.new1ModifiedAsteriskVisible,true);assert.equal(c.gui.choice,'Nein');assert.equal(c.nativeReportAndRawJournalUnchanged,true);assert.equal(seal.negativeIndependentOriginalAfterWriteNotReadDueImmediateStop,true);
});
