import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {a1NativeSession} from './a1-native-session-20261019.mjs';
assert.deepEqual(process.argv.slice(2),['--run']);const s=await a1NativeSession({journal:'marker-attempt.jsonl',allowedTools:['bitwig_api_read','bitwig_cue_markers','bitwig_nudge_transport','bitwig_create_cue_marker'],maxWrites:1});
try{
 await s.connect();const markers=async()=>{const r=s.verified(await s.call('bitwig_cue_markers',{request:{action:'window'}}));assert.equal(r.markerRowsVerified,true);assert.equal(r.actual.complete,true);return r;};
 const m0=await markers(),m=await markers();assert.deepEqual(m.markerRows,m0.markerRows);assert.equal(m.markerRows.length,0,'Fresh untainted marker baseline must be empty; do not move transport to work around this gate.');
 const t=s.verified(await s.call('bitwig_nudge_transport',{request:{action:'state'}}));const position=t.actual['transport.playPosition'];assert.equal(position,t.actual['transport.getPosition']);assert.ok(Number.isFinite(position)&&position>=0);await s.guards();
 const result=s.verified(await s.call('bitwig_create_cue_marker',{expectedScope:s.scope,markerContext:m.actual.context,transportContext:t.actual.context,expectedPositionBeats:position,name:s.plan.markerName,confirm:true,acknowledgeNoAutomaticRollback:true,acknowledgeUnverifiedMarkerIdentity:true},true));assert.equal(result.namedMarkerVerified,true);
 const a=await markers(),b=await markers(),wanted=[{name:s.plan.markerName,positionBeats:position}];assert.deepEqual(a.markerRows,wanted);assert.deepEqual(b.markerRows,wanted);await s.guards();
 const report={status:'A1_SINGLE_MARKER_DOUBLE_READBACK_VERIFIED',expectedScope:s.scope,markerReadbacks:{beforeRows:[],afterSamples:[a.markerRows,b.markerRows]},semanticWrites:1,nativeCreateAndRename:true,saveExecuted:false};
 await writeFile(resolve(import.meta.dirname,'..',s.plan.run.directory,'marker-readback.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});await s.complete(report);console.log(JSON.stringify(report));
}catch(error){await s.record({type:'local_or_native_failure',kind:error?.constructor?.name,evidence:s.failureEvidence(error)});await s.hold();process.exitCode=1;}
