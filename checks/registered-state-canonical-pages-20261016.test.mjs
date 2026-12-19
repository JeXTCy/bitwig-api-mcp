import test from 'node:test';import assert from 'node:assert/strict';
import {canonicalRegisteredState,expandCanonicalRegisteredState} from '../drafts/registered-state-canonical-pages-20261016.mjs';
import {registeredState,arrangerState} from '../release-candidates/note-preflight-evidence-20261010/src/registered-state.mjs';
import {fixture} from '../release-candidates/note-preflight-evidence-20261010/test/helpers/registered-state-fixture.mjs';
for(const mode of ['success','partial','unknown'])test('lossless canonical pages preserve '+mode+' and native evidence',async()=>{
 const f=fixture({count:300,mutate(r,c){if(c.offset!==256)return;if(mode==='unknown')r.executionUnknown=true;if(mode==='partial'){const e=r.entries[0];delete r.data[e.target];delete e.sample;e.verified=false;e.state='VALUE_NOT_VERIFIED';e.error={code:'READBACK_FAILED'};r.coverage.failedValues=1;r.coverage.valuesRead--;r.success=false;r.verified=false;r.error={code:'SNAPSHOT_INCOMPLETE'};}}});
 const original=await arrangerState(f.s),before=structuredClone(original),compact=canonicalRegisteredState(original),wire=JSON.parse(JSON.stringify(compact));
 assert.deepEqual(original,before);assert.deepEqual(expandCanonicalRegisteredState(wire).pages,original.pages);assert.deepEqual(expandCanonicalRegisteredState(wire),JSON.parse(JSON.stringify(original)));assert.equal(wire.success,original.success);assert.equal(wire.executionUnknown,original.executionUnknown);assert.equal(wire.executed,original.executed);assert.equal(wire.coverage.allRequestedPagesRead,original.coverage.allRequestedPagesRead);
});
test('non-status results pass through without reinterpretation',()=>{const x={success:false,executionUnknown:true,error:{code:'EXECUTION_UNKNOWN'}};assert.equal(canonicalRegisteredState(x),x);assert.equal(expandCanonicalRegisteredState(x),x);});
test('cannot silently discard non-reconstructible section evidence',async()=>{const f=fixture(),r=await registeredState(f.s,{arranger:'arranger.'});r.sections.arranger.entries.push({target:'lost',error:{code:'READ_FAILED'}});assert.throws(()=>canonicalRegisteredState(r),/RECONSTRUCTED/);});
