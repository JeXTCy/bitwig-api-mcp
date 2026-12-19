import test from 'node:test';
import assert from 'node:assert/strict';
import {compareDurationBranches} from '../scripts/duration-branch-comparison-20261019.mjs';
const clone=structuredClone;
function fixture(){
 const notes=[{channel:0,step:0,pitch:60,state:'NoteOn',duration:.25,velocity:.5,pressure:0},{channel:0,step:2,pitch:60,state:'NoteOn',duration:.25,velocity:.6,pressure:0}];
 const scope=token=>({project:'MCP TEST Comparison Synthetic',projectRootId:'root-own',buildId:'a'.repeat(64),extensionInstanceId:'instance-fixture',trackId:'own-track',clipBindingToken:token,gridRevision:1});
 const snap=token=>({scope:scope(token),coverage:{coordinates:'current_cursor_grid',windowSteps:128,matchingReadPasses:2,pitches:[60],channel:0,allNoteOnCellsIncluded:true},notes:clone(notes)});
 const branch=method=>{const before=snap(method),after=clone(before);after.notes[0].duration=.625;return{method,state:'COMPLETE_KNOWN',before:[before,clone(before)],after:[after,clone(after)],originalBefore:[snap('original'),snap('original')],originalAfter:[snap('original'),snap('original')],
  ...(method==='mcp'?{commandEvidence:{requestedOp:'editNotes',requestedCursor:'selection',requestedNotes:[{channel:0,step:0,pitch:60,changes:{duration:.625}}],executed:true,executionUnknown:false}}:{actionEvidence:{kind:'BITWIG_UI_DURATION_VALUE_COMMITTED',invocations:1,requestedDurationBeats:.625,observationRef:'synthetic-ui-single-write'}})};};
 return{formatVersion:1,request:{channel:0,step:0,pitch:60,beforeDuration:.25,afterDuration:.625},manual:branch('manual'),mcp:branch('mcp')};
}
function neighbor(branch,duration){for(const s of branch.after)s.notes[1].duration=duration;}
function exact(branch,{shift=0}={}){const rows=s=>s.notes.map((n,i)=>({channel:n.channel,step:n.step,pitch:n.pitch,startBeats:i*.5+shift,endBeats:i*.5+shift+n.duration,durationBeats:n.duration,observationRef:'synthetic-inspector-'+i}));branch.exactMeasurements={source:'BITWIG_NOTE_INSPECTOR_NUMERIC',unit:'beats',derivedFromGrid:false,before:rows(branch.before[0]),after:rows(branch.after[0])};}
function neverClaimCause(r){for(const k of ['nativeComparisonVerified','internalCollisionCauseProven','mcpImplementationCauseProven','automaticCompensationAllowed','nativeFollowupAuthorized','fullClipVerified','exactOnsetsVerified'])assert.equal(r[k],false,k);}
test('matching clean outcomes do not erase historical growth effects or invent native cause',()=>{const input=fixture(),before=clone(input),r=compareDurationBranches(input);assert.equal(r.status,'CROSS_METHOD_SUPPLIED_OUTCOMES_AGREE');assert.equal(r.unrequestedChangesPresent,false);assert.equal(r.exactMeasurementComparison,'NOT_MEASURABLE');neverClaimCause(r);assert.deepEqual(input,before);});
test('same .25 -> .125 neighbor effect on both methods is shared observation, not collision proof',()=>{const f=fixture();neighbor(f.manual,.125);neighbor(f.mcp,.125);const r=compareDurationBranches(f);assert.equal(r.status,'CROSS_METHOD_SUPPLIED_OUTCOMES_AGREE');assert.equal(r.unrequestedChangesPresent,true);assert.equal(r.branches.mcp.unrequestedChanges[0].before,.25);assert.equal(r.branches.mcp.unrequestedChanges[0].after,.125);assert.match(r.interpretation,/not proof/);neverClaimCause(r);});
test('MCP-only effect triggers command/receiver investigation, not an implementation-cause claim',()=>{const f=fixture();neighbor(f.mcp,.125);const r=compareDurationBranches(f);assert.equal(r.status,'CROSS_METHOD_SUPPLIED_OUTCOMES_DIFFER');assert.equal(r.branches.manual.unrequestedChanges.length,0);assert.equal(r.branches.mcp.unrequestedChanges.length,1);neverClaimCause(r);});
test('requested target failure remains visible despite matching outcomes',()=>{const f=fixture();for(const b of [f.manual,f.mcp])for(const s of b.after)s.notes[0].duration=.5;const r=compareDurationBranches(f);assert.equal(r.status,'CROSS_METHOD_SUPPLIED_OUTCOMES_AGREE');assert.equal(r.branches.mcp.targetDurationReached,false);neverClaimCause(r);});
for(const state of ['UNKNOWN','NOT_EXECUTED','HELD'])test('incomplete '+state+' branch cannot be replaced with inferred samples',()=>{const f=fixture();f.manual={method:'manual',state};const r=compareDurationBranches(f);assert.equal(r.status,'COMPARISON_INCOMPLETE');assert.equal(r.branches.manual.nativeOutcomeKnown,false);neverClaimCause(r);});
for(const [label,mutate,code]of[
 ['different twin baseline',f=>{for(const s of f.manual.before)s.notes[1].velocity=.7;},'COMPARISON_BASELINES_DIFFER'],
 ['same target reused',f=>{for(const s of [...f.manual.before,...f.manual.after])s.scope.clipBindingToken='mcp';},'COMPARISON_BRANCHES_NOT_INDEPENDENT'],
 ['same original reused',f=>{for(const s of [...f.mcp.originalBefore,...f.mcp.originalAfter])s.scope.clipBindingToken='mcp';},'COMPARISON_ORIGINAL_NOT_INDEPENDENT'],
 ['unstable double read',f=>{f.mcp.after[1].notes[1].duration=.125;},'COMPARISON_DOUBLE_SAMPLES_DISAGREE'],
 ['root changed',f=>{for(const s of f.mcp.after)s.scope.projectRootId='other';},'COMPARISON_BRANCH_SCOPE_CHANGED'],
 ['original changed',f=>{for(const s of f.mcp.originalAfter)s.notes[1].velocity=.3;},'COMPARISON_ORIGINAL_CHANGED'],
 ['duplicate note',f=>{for(const s of f.mcp.before)s.notes.push(clone(s.notes[0]));},'COMPARISON_NOTE_COVERAGE_MISMATCH'],
 ['incomplete window',f=>{for(const s of f.mcp.before)s.coverage.allNoteOnCellsIncluded=false;},'COMPARISON_COVERAGE_INCOMPLETE'],
 ['extra property setter',f=>{f.mcp.commandEvidence.requestedNotes[0].changes.velocity=.9;},'COMPARISON_MCP_REQUEST_NOT_SINGLE_DURATION'],
 ['wrong requested note',f=>{f.mcp.commandEvidence.requestedNotes[0].step=2;},'COMPARISON_MCP_REQUEST_NOT_SINGLE_DURATION'],
 ['unknown API execution',f=>{f.mcp.commandEvidence.executed=null;f.mcp.commandEvidence.executionUnknown=true;},'COMPARISON_MCP_EXECUTION_UNCONFIRMED'],
 ['manual action missing',f=>{delete f.manual.actionEvidence;},'COMPARISON_MANUAL_ACTION_EVIDENCE_REQUIRED'],
 ['manual action repeated',f=>{f.manual.actionEvidence.invocations=2;},'COMPARISON_MANUAL_ACTION_EVIDENCE_REQUIRED'],
 ['original wrong project root',f=>{for(const s of [...f.mcp.originalBefore,...f.mcp.originalAfter])s.scope.projectRootId='other';},'COMPARISON_ORIGINAL_SCOPE_MISMATCH'],
 ['different extension instance',f=>{for(const s of [...f.manual.before,...f.manual.after,...f.manual.originalBefore,...f.manual.originalAfter])s.scope.extensionInstanceId='different-instance';},'COMPARISON_CROSS_METHOD_SCOPE_MISMATCH'],
 ['personal project',f=>{f.manual.before[0].scope.project='New 1';},'COMPARISON_SCOPE_INVALID']
])test('reject '+label+' without authorizing retry',()=>{const f=fixture();mutate(f);const r=compareDurationBranches(f);assert.equal(r.status,'COMPARISON_EVIDENCE_REJECTED');assert.equal(r.error.code,code);neverClaimCause(r);});
test('numerical Inspector rows allow exact supplied-outcome comparison, not independent provenance',()=>{const f=fixture();exact(f.manual);exact(f.mcp);const r=compareDurationBranches(f);assert.equal(r.exactMeasurementComparison,'SUPPLIED_NUMERIC_OUTCOMES_AGREE');assert.equal(r.branches.manual.exactMeasurements.exactOnsetsVerified,false);neverClaimCause(r);});
test('identical grid fields can hide different precise onsets, which the numeric comparison exposes',()=>{const f=fixture();exact(f.manual);exact(f.mcp);for(const row of f.mcp.exactMeasurements.after){row.startBeats+=.125;row.endBeats+=.125;}const r=compareDurationBranches(f);assert.equal(r.gridOutcomeAgreement,true);assert.equal(r.exactMeasurementComparison,'SUPPLIED_NUMERIC_OUTCOMES_DIFFER');neverClaimCause(r);});
for(const [label,mutate,code]of[
 ['grid-derived start',f=>{f.mcp.exactMeasurements.derivedFromGrid=true;},'COMPARISON_EXACT_MEASUREMENT_SOURCE_INVALID'],
 ['pixels',f=>{f.mcp.exactMeasurements.derivedFromPixels=true;},'COMPARISON_EXACT_MEASUREMENT_SOURCE_INVALID'],
 ['API duration inferred start',f=>{f.mcp.exactMeasurements.derivedFromApiDuration=true;},'COMPARISON_EXACT_MEASUREMENT_SOURCE_INVALID'],
 ['wrong units',f=>{f.mcp.exactMeasurements.unit='bars';},'COMPARISON_EXACT_MEASUREMENT_SOURCE_INVALID'],
 ['missing neighbor measurement',f=>{f.mcp.exactMeasurements.after.pop();},'COMPARISON_EXACT_MEASUREMENT_INCOMPLETE'],
 ['impossible end',f=>{f.mcp.exactMeasurements.after[0].endBeats=3;},'COMPARISON_EXACT_MEASUREMENT_VALUES'],
 ['no observation reference',f=>{f.mcp.exactMeasurements.after[0].observationRef='';},'COMPARISON_EXACT_MEASUREMENT_REFERENCE_REQUIRED'],
 ['different precise baseline',f=>{for(const r of f.mcp.exactMeasurements.before){r.startBeats+=.125;r.endBeats+=.125;}},'COMPARISON_EXACT_BASELINES_DIFFER']
])test('reject '+label,()=>{const f=fixture();exact(f.manual);exact(f.mcp);mutate(f);const r=compareDurationBranches(f);assert.equal(r.status,'COMPARISON_EVIDENCE_REJECTED');assert.equal(r.error.code,code);neverClaimCause(r);});
test('unrequested note disappearance and velocity change are included',()=>{const f=fixture();for(const s of f.mcp.after){s.notes.pop();s.notes[0].velocity=.9;}const r=compareDurationBranches(f);assert.equal(r.status,'CROSS_METHOD_SUPPLIED_OUTCOMES_DIFFER');assert.deepEqual(r.branches.mcp.unrequestedChanges.map(x=>x.property).sort(),['presence','velocity']);neverClaimCause(r);});
test('foreign getter exception is not promoted to a trusted failure code or leaked',()=>{const f=fixture();Object.defineProperty(f.manual,'state',{get(){throw Error('COMPARISON_PRIVATE_SECRET');}});const r=compareDurationBranches(f);assert.equal(r.error.code,'COMPARISON_EVIDENCE_INVALID');assert.equal(JSON.stringify(r).includes('PRIVATE_SECRET'),false);neverClaimCause(r);});
