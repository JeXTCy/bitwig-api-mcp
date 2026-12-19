import assert from 'node:assert/strict';
import {planNoteEdits} from '../release-candidates/note-preflight-evidence-20261010/src/musical-note-edits.mjs';
// Select a positive deterministic delta using a small valid spread first.
// A large trial spread could itself create a rejected negative duration.
// This plans a new diagnostic target; it never adjusts a failed readback.
export function durationGrowthProbeArguments(base,note,targetDuration=.625){
 assert.ok(targetDuration>note.duration);const probeSpread=Math.min(.01,note.duration/4);
 for(let seed=0;seed<100;seed++){
  const small={...base,seed,velocitySpread:0,durationSpreadBeats:probeSpread},trial=planNoteEdits('humanize',small,[note]),delta=(trial[0]?.changes.duration-note.duration)/probeSpread;
  if(!(delta>.05))continue;
  const durationSpreadBeats=(targetDuration-note.duration)/delta;if(durationSpreadBeats>32)continue;
  const args={...small,durationSpreadBeats},plan=planNoteEdits('humanize',args,[note]);
  assert.equal(plan.length,1);assert.deepEqual(Object.keys(plan[0].changes),['duration']);assert.ok(Math.abs(plan[0].changes.duration-targetDuration)<1e-10);
  return {args,plan};
 }
 throw Error('NO_VALID_BOUNDED_GROWTH_DIAGNOSTIC_PLAN');
}
