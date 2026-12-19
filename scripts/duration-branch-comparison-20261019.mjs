// Pure evidence analysis. No provider, project writes, retries or permission.
// Equal outcomes are an observation, never proof of Bitwig's internal cause.
import {isDeepStrictEqual} from 'node:util';
const localFailures=new WeakSet();
const need=(v,c)=>{if(!v){const e=new Error(c);localFailures.add(e);throw e;}};
const finite=n=>typeof n==='number'&&Number.isFinite(n),int=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b;
const key=n=>`${n.channel}:${n.step}:${n.pitch}`;
const noteProperties=n=>Object.fromEntries(Object.entries(n).filter(([k])=>!['selected','requestedCell'].includes(k)).sort(([a],[b])=>a.localeCompare(b)));
const identityKeys=['project','projectRootId','buildId','extensionInstanceId','trackId','clipBindingToken','gridRevision'];
const projectIdentity=s=>Object.fromEntries(['project','projectRootId','buildId','extensionInstanceId'].map(k=>[k,s[k]]));
const sameNumber=(a,b)=>finite(a)&&finite(b)?Math.abs(a-b)<=1e-6:isDeepStrictEqual(a,b);
function validNote(n){
 need(n&&int(n.channel,0,15)&&int(n.step,0,127)&&int(n.pitch,0,127)&&n.state==='NoteOn','COMPARISON_NOTE_IDENTITY_INVALID');
 need(finite(n.duration)&&n.duration>0&&finite(n.velocity)&&n.velocity>=0&&n.velocity<=1&&finite(n.pressure),'COMPARISON_NOTE_VALUES_INVALID');
 for(const [k,v]of Object.entries(n))need(typeof v==='string'||typeof v==='boolean'||v===null||finite(v),'COMPARISON_NOTE_PROPERTY_INVALID');
 return noteProperties(n);
}
function normalize(snapshot){
 need(snapshot&&typeof snapshot==='object','COMPARISON_SNAPSHOT_REQUIRED');
 const s=snapshot.scope;need(s&&/^MCP TEST [^\r\n]{1,200}$/.test(s.project??'')&&identityKeys.filter(k=>!['project','gridRevision'].includes(k)).every(k=>typeof s[k]==='string'&&s[k].length>0&&s[k].length<=4096)&&/^[a-f0-9]{64}$/.test(s.buildId)&&int(s.gridRevision,1,Number.MAX_SAFE_INTEGER),'COMPARISON_SCOPE_INVALID');
 const c=snapshot.coverage;need(c?.coordinates==='current_cursor_grid'&&c.windowSteps===128&&c.matchingReadPasses>=2&&Array.isArray(c.pitches)&&c.pitches.length>0&&c.pitches.length<=128&&c.pitches.every(p=>int(p,0,127))&&new Set(c.pitches).size===c.pitches.length&&int(c.channel,0,15)&&c.allNoteOnCellsIncluded===true,'COMPARISON_COVERAGE_INCOMPLETE');
 need(Array.isArray(snapshot.notes)&&snapshot.notes.length<=16384,'COMPARISON_NOTES_REQUIRED');
 const notes=snapshot.notes.map(validNote).sort((a,b)=>key(a).localeCompare(key(b)));
 need(new Set(notes.map(key)).size===notes.length&&notes.every(n=>n.channel===c.channel&&c.pitches.includes(n.pitch)),'COMPARISON_NOTE_COVERAGE_MISMATCH');
 return{scope:Object.fromEntries(identityKeys.map(k=>[k,s[k]])),coverage:{...c,pitches:[...c.pitches].sort((a,b)=>a-b)},notes};
}
function pair(samples){need(Array.isArray(samples)&&samples.length===2,'COMPARISON_DOUBLE_SAMPLES_REQUIRED');const a=normalize(samples[0]),b=normalize(samples[1]);need(isDeepStrictEqual(a,b),'COMPARISON_DOUBLE_SAMPLES_DISAGREE');return a;}
function diff(before,after){const a=new Map(before.map(n=>[key(n),n])),b=new Map(after.map(n=>[key(n),n])),out=[];
 for(const id of [...new Set([...a.keys(),...b.keys()])].sort()){
  const x=a.get(id),y=b.get(id);if(!x||!y){out.push({note:id,property:'presence',before:!!x,after:!!y});continue;}
  for(const p of [...new Set([...Object.keys(x),...Object.keys(y)])].sort())if(!sameNumber(x[p],y[p]))out.push({note:id,property:p,before:x[p]??null,after:y[p]??null});
 }return out;
}
function measured(branch,before,after){
 const m=branch.exactMeasurements;if(!m)return{status:'NOT_MEASURABLE',exactOnsetsVerified:false};
 // Caller must supply actual numerical Inspector readings in explicit beats.
 // Never derive start from grid step*size, pixels, or an API duration value.
 need(m.source==='BITWIG_NOTE_INSPECTOR_NUMERIC'&&m.unit==='beats'&&m.derivedFromGrid!==true&&m.derivedFromPixels!==true&&m.derivedFromApiDuration!==true,'COMPARISON_EXACT_MEASUREMENT_SOURCE_INVALID');
 const normalizeMeasure=(rows,notes)=>{
  need(Array.isArray(rows)&&rows.length===notes.length,'COMPARISON_EXACT_MEASUREMENT_INCOMPLETE');
  const wanted=new Map(notes.map(n=>[key(n),n])),seen=new Set();
  return rows.map(r=>{const id=key(r);need(wanted.has(id)&&!seen.has(id),'COMPARISON_EXACT_MEASUREMENT_IDENTITY');seen.add(id);
   need(finite(r.startBeats)&&r.startBeats>=0&&finite(r.endBeats)&&r.endBeats>r.startBeats&&finite(r.durationBeats)&&r.durationBeats>0&&sameNumber(r.endBeats-r.startBeats,r.durationBeats)&&sameNumber(r.durationBeats,wanted.get(id).duration),'COMPARISON_EXACT_MEASUREMENT_VALUES');
   need(typeof r.observationRef==='string'&&r.observationRef.trim().length>0,'COMPARISON_EXACT_MEASUREMENT_REFERENCE_REQUIRED');
   return{note:id,startBeats:r.startBeats,endBeats:r.endBeats,durationBeats:r.durationBeats};
  }).sort((a,b)=>a.note.localeCompare(b.note));
 };
 return{status:'NUMERIC_INSPECTOR_MEASUREMENTS_SUPPLIED',exactOnsetsVerified:false,independentNativeMeasurementProvenanceVerified:false,before:normalizeMeasure(m.before,before.notes),after:normalizeMeasure(m.after,after.notes)};
}
function branchReport(branch,requested){
 need(branch&&['manual','mcp'].includes(branch.method),'COMPARISON_BRANCH_REQUIRED');
 if(branch.state!=='COMPLETE_KNOWN')return{method:branch.method,status:'INCOMPLETE_OR_HELD',nativeOutcomeKnown:false,noFollowupAuthorized:true};
 const before=pair(branch.before),after=pair(branch.after),sourceBefore=pair(branch.originalBefore),sourceAfter=pair(branch.originalAfter);
 need(isDeepStrictEqual(before.scope,after.scope)&&isDeepStrictEqual(before.coverage,after.coverage),'COMPARISON_BRANCH_SCOPE_CHANGED');
 need(isDeepStrictEqual(sourceBefore,sourceAfter),'COMPARISON_ORIGINAL_CHANGED');
 need(isDeepStrictEqual(projectIdentity(sourceBefore.scope),projectIdentity(before.scope)),'COMPARISON_ORIGINAL_SCOPE_MISMATCH');
 need(sourceBefore.scope.trackId!==before.scope.trackId||sourceBefore.scope.clipBindingToken!==before.scope.clipBindingToken,'COMPARISON_ORIGINAL_NOT_INDEPENDENT');
 const id=key(requested),targetBefore=before.notes.find(n=>key(n)===id),targetAfter=after.notes.find(n=>key(n)===id);
 need(targetBefore&&targetAfter&&sameNumber(targetBefore.duration,requested.beforeDuration),'COMPARISON_TARGET_BASELINE_MISMATCH');
 if(branch.method==='mcp'){
  const q=branch.commandEvidence;need(q?.requestedOp==='editNotes'&&q.requestedCursor==='selection'&&q.requestedNotes?.length===1&&key(q.requestedNotes[0])===id&&isDeepStrictEqual(Object.keys(q.requestedNotes[0].changes).sort(),['duration'])&&sameNumber(q.requestedNotes[0].changes.duration,requested.afterDuration),'COMPARISON_MCP_REQUEST_NOT_SINGLE_DURATION');
  // Do not turn untracked target mutation evidence into an exact setter count.
  need(q.executed===true&&q.executionUnknown===false,'COMPARISON_MCP_EXECUTION_UNCONFIRMED');
 }else{
  const e=branch.actionEvidence;need(e?.kind==='BITWIG_UI_DURATION_VALUE_COMMITTED'&&e.invocations===1&&sameNumber(e.requestedDurationBeats,requested.afterDuration)&&typeof e.observationRef==='string'&&e.observationRef.trim().length>0,'COMPARISON_MANUAL_ACTION_EVIDENCE_REQUIRED');
 }
 const changes=diff(before.notes,after.notes),unrequested=changes.filter(d=>d.note!==id||d.property!=='duration'),measurement=measured(branch,before,after);
 return{method:branch.method,status:'PAIRED_KNOWN_SAMPLES_ANALYZED',nativeOutcomeKnown:true,before,after,
  targetDurationReached:sameNumber(targetAfter.duration,requested.afterDuration),changes,unrequestedChanges:unrequested,sourcePreservedInSuppliedSamples:true,methodAttributionIndependentlyVerified:false,exactSetterEntryCountVerified:false,
  exactMeasurements:measurement,exactOnsetsVerified:false,fullClipVerified:false,atomic:false};
}
export function compareDurationBranches(input){
 const base={nativeComparisonVerified:false,internalCollisionCauseProven:false,mcpImplementationCauseProven:false,automaticCompensationAllowed:false,nativeFollowupAuthorized:false,noAutomaticRetry:true,fullClipVerified:false,exactOnsetsVerified:false};
 try{
  need(input?.formatVersion===1&&input.request&&int(input.request.channel,0,15)&&int(input.request.step,0,127)&&int(input.request.pitch,0,127)&&finite(input.request.beforeDuration)&&input.request.beforeDuration>0&&finite(input.request.afterDuration)&&input.request.afterDuration>0,'COMPARISON_REQUEST_INVALID');
  need(input.manual?.method==='manual'&&input.mcp?.method==='mcp','COMPARISON_BOTH_METHODS_REQUIRED');
  const manual=branchReport(input.manual,input.request),mcp=branchReport(input.mcp,input.request),branches={manual,mcp};
  if(!manual.nativeOutcomeKnown||!mcp.nativeOutcomeKnown)return{...base,status:'COMPARISON_INCOMPLETE',branches,explanation:'A missing or held branch cannot be replaced with inferred outcomes.'};
  need(isDeepStrictEqual(manual.before.notes,mcp.before.notes)&&isDeepStrictEqual(manual.before.coverage,mcp.before.coverage),'COMPARISON_BASELINES_DIFFER');
  need(isDeepStrictEqual(projectIdentity(manual.before.scope),projectIdentity(mcp.before.scope)),'COMPARISON_CROSS_METHOD_SCOPE_MISMATCH');
  need(manual.before.scope.trackId!==mcp.before.scope.trackId||manual.before.scope.clipBindingToken!==mcp.before.scope.clipBindingToken,'COMPARISON_BRANCHES_NOT_INDEPENDENT');
  const agree=isDeepStrictEqual(manual.changes,mcp.changes),hasUnrequested=manual.unrequestedChanges.length>0||mcp.unrequestedChanges.length>0;
  const exactSupplied=[manual,mcp].every(b=>b.exactMeasurements.status==='NUMERIC_INSPECTOR_MEASUREMENTS_SUPPLIED');
  if(exactSupplied)need(isDeepStrictEqual(manual.exactMeasurements.before,mcp.exactMeasurements.before),'COMPARISON_EXACT_BASELINES_DIFFER');
  return{...base,status:agree?'CROSS_METHOD_SUPPLIED_OUTCOMES_AGREE':'CROSS_METHOD_SUPPLIED_OUTCOMES_DIFFER',branches,
   suppliedBaselinesEquivalent:true,unrequestedChangesPresent:hasUnrequested,gridOutcomeAgreement:agree,
   exactMeasurementComparison:exactSupplied?(isDeepStrictEqual(manual.exactMeasurements.after,mcp.exactMeasurements.after)?'SUPPLIED_NUMERIC_OUTCOMES_AGREE':'SUPPLIED_NUMERIC_OUTCOMES_DIFFER'):'NOT_MEASURABLE',
   interpretation:agree?(hasUnrequested?'Same side effect in supplied manual and MCP samples; compatible with shared host behavior, not proof of an internal collision algorithm.':'Both supplied branches preserve unrequested visible notes; this does not explain historical growth failures.'):'Different supplied outcomes require receiver, coordinate and command tracing; MCP causation is not proved by difference alone.'};
 }catch(error){return{...base,status:'COMPARISON_EVIDENCE_REJECTED',error:{code:localFailures.has(error)?error.message:'COMPARISON_EVIDENCE_INVALID',message:'Evidence is incomplete or inconsistent. No new native action, retry or compensation is authorized.'}};}
}
