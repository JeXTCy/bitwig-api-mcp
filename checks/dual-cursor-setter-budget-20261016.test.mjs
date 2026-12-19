import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {COPY_CURSOR_SETTER_REQUEST_RESERVATION,dualCursorBudgetPlan,requireDualCursorBudgetFits,reserveSetterCost} from '../scripts/dual-cursor-setter-budget-20261016.mjs';
const base={maximumTotalSetterRequests:7,currentObservedOwnArm:true};
test('exact frozen cost model refuses the seven-request plan before execution',()=>{
 const c=dualCursorBudgetPlan(base);assert.equal(c.minimumRequired,11);assert.equal(c.maximumRequired,13);assert.equal(c.fullGroupFits,false);assert.equal(c.parts.copyCursorSetRequests,4);assert.throws(()=>requireDualCursorBudgetFits(base),{code:'KNOWN_BUDGET_STOP'});
});
test('budget boundaries are explicit and do not silently enlarge authorization',()=>{
 for(let cap=0;cap<11;cap++)assert.equal(dualCursorBudgetPlan({...base,maximumTotalSetterRequests:cap}).fullGroupFits,false);
 assert.equal(requireDualCursorBudgetFits({...base,maximumTotalSetterRequests:11}).minimumRequired,11);assert.equal(base.maximumTotalSetterRequests,7);
 for(const cap of [-1,NaN,Infinity,7.5,Number.MAX_SAFE_INTEGER+1])assert.throws(()=>dualCursorBudgetPlan({...base,maximumTotalSetterRequests:cap}));
 assert.equal(dualCursorBudgetPlan({...base,currentObservedOwnArm:false}).minimumRequired,11);
 assert.throws(()=>dualCursorBudgetPlan({...base,currentObservedOwnArm:undefined}));
});
test('recorded raw Copy preparation has four set requests, including two NOOPs',async()=>{
 const bytes=await readFile('docs/DUAL_CURSOR_NATIVE_BRIDGE_20261016.ndjson','utf8'),rows=bytes.trim().split('\n').map(JSON.parse),set=rows.filter(r=>r.recordType==='native_receipt'&&r.receipt.request.op==='set'&&/^launcher(Source|Target)\./.test(r.receipt.request.path)).map(r=>r.receipt);
 assert.equal(set.length,COPY_CURSOR_SETTER_REQUEST_RESERVATION);assert.deepEqual(set.map(r=>r.request.path),['launcherSource.track.isPinned','launcherSource.bank.scrollPosition','launcherTarget.track.isPinned','launcherTarget.bank.scrollPosition']);assert.equal(set.filter(r=>r.result.executed===false).length,2);assert.ok(set.every(r=>r.result.success===true&&r.result.verified===true));
});
test('reservation charges Copy and all four preparations before dispatch, without NOOP discounts',()=>{
 assert.equal(reserveSetterCost({charged:2,cap:7,reservation:1+COPY_CURSOR_SETTER_REQUEST_RESERVATION,pending:null}),7);
 assert.throws(()=>reserveSetterCost({charged:3,cap:7,reservation:5,pending:null}),{code:'KNOWN_BUDGET_STOP'});
 assert.throws(()=>reserveSetterCost({charged:7,cap:7,reservation:1,pending:null}),{code:'KNOWN_BUDGET_STOP'});
});
test('unknown pending request prevents further reservation or accidental budget refund',()=>{
 assert.throws(()=>reserveSetterCost({charged:7,cap:7,reservation:0,pending:{name:'copy',executionUnknown:true}}),/NO_BUDGET_RESERVATION_WHILE_WRITE_PENDING/);
 assert.throws(()=>reserveSetterCost({charged:2,cap:7,reservation:-1,pending:null}));
});
test('fixed cost source hash matches actual current frozen launcher implementation',async()=>{
 const c=dualCursorBudgetPlan(base),source=await readFile(c.copySource);assert.equal(createHash('sha256').update(source).digest('hex'),c.copySourceSha256);
});

test('an already exceeded budget is an invariant failure, never relabeled a safe budget stop',()=>{assert.throws(()=>reserveSetterCost({charged:8,cap:7,reservation:0,pending:null}),/EXISTING_CHARGE_ALREADY_EXCEEDS_CAP/);});
