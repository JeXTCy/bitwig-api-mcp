import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {planNoteEdits} from '../release-candidates/note-preflight-evidence-20261010/src/musical-note-edits.mjs';
const b=JSON.parse(await readFile('docs/NATIVE_BB38_MUSICAL_SURVEY_BASELINE_20261016.json','utf8'));
assert.equal(b.freshNativePatternsVerified,true);assert.equal(b.unknown,false);
const properties=({selected,requestedCell,...n})=>n;
const notes=b.importedPattern.notes.data.cells.map(properties);
const args={expectedScope:b.expectedScope,cursor:'selection',context:b.importedPattern.binding.context,channel:0,confirm:true,dryRun:true,notes:notes.map(n=>({step:n.step,pitch:n.pitch,expectedCurrent:n})),acknowledgeRelativeGrid:true,stepSizeBeats:.25,voice:'channel',gapBeats:.0625,lastNoteLengthBeats:.375};
const plan=planNoteEdits('legato',args,notes);assert.equal(plan.length,9);
const expectedDurations=[.4375,.4375,.9375,.9375,.9375,.9375,.9375,.9375,.375];
assert.deepEqual(plan.map(n=>n.changes),expectedDurations.map(duration=>({duration})));
for(const n of plan){assert.equal(n.expectedCurrent.pressure,0);assert.ok(n.changes.duration>0);}
const r={timestamp:new Date().toISOString(),status:'LEGATO_PUBLIC_SCHEMA_AND_CHORD_AWARE_PLAN_OFFLINE_VERIFIED',nativeCalls:0,nativeLegatoVerified:false,plan,fullGoalComplete:false};
await writeFile('docs/BB38_LEGATO_DRIVER_PLAN_OFFLINE_20261016.json',JSON.stringify(r,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:r.status,noteCount:plan.length,nativeCalls:0,durations:expectedDurations}));
