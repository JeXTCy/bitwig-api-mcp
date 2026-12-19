import assert from'node:assert/strict';import{readFile,writeFile}from'node:fs/promises';import{DatabaseSync}from'node:sqlite';
import{resolve}from'node:path';import{isDeepStrictEqual}from'node:util';
import{completedSemanticToolProof}from'./opencode-semantic-tool-proof.mjs';import{ownedNativeSession}from'./focus-safe-owned-session.mjs';
const root=resolve(import.meta.dirname,'..'),json=async p=>JSON.parse(await readFile(resolve(root,p),'utf8'));
const first=await json('docs/OPENCODE_STEPWISE_PRODUCTION_RESULT_20261020.json'),second=await json('docs/OPENCODE_STEPWISE_9B_PRODUCTION_RESULT_20261020.json');
assert.equal(second.status,'OPENCODE_SEMANTIC_MUSIC_STEPS_VERIFIED_INDEPENDENT_AUDIT_REQUIRED');assert.equal(second.nativeOwnScopeVerified,true);
assert.equal(first.ownTrackId,second.ownTrackId);assert.equal(first.stages[3].admission.consumed,false);
const stageSets=[{stages:first.stages.slice(0,3),db:'logs/opencode-stepwise-production-20261020/data/opencode/opencode.db'},
 {stages:second.stages,db:'logs/opencode-stepwise-production-9b-20261020/data/opencode/opencode.db'}];
const events=[];
for(const entry of stageSets){
 const d=new DatabaseSync(resolve(root,entry.db),{readOnly:true});let parts;try{parts=d.prepare('select data from part order by time_created').all().map(r=>JSON.parse(r.data)).filter(p=>p.type==='tool');}finally{d.close();}
 for(const stage of entry.stages){
  assert.equal(stage.status,'ACTUAL_MODEL_TOOL_RESULT_VERIFIED');assert.equal(stage.admission.admitted.length,1);
  const matches=parts.filter(p=>isDeepStrictEqual(p.state?.input,stage.args)&&completedSemanticToolProof(p,stage.tool).confirmed);
  assert.equal(matches.length,1,'EXACT_COMPLETED_REAL_CLIENT_TOOL_EVENT_REQUIRED');
  const r=completedSemanticToolProof(matches[0],stage.tool).result;assert.equal(r.success,true);assert.equal(r.verified,true);
  events.push({label:stage.label,tool:stage.tool,actualCompletedToolEventVerified:true,argumentsMatchedReviewedStage:true});
 }
}
assert.equal(events.length,9);
const before=await json('docs/FOCUS_SAFE_REOPEN_VERIFIED_20261020.json');
const s=await ownedNativeSession({journal:'docs/OPENCODE_MUSIC_INDEPENDENT_READBACK_20261020.jsonl',label:'independent-opencode-music-audit',
 allowedTools:['bitwig_api_read','bitwig_get_track_bank_window','bitwig_list_devices','bitwig_list_clips','bitwig_get_notes'],maxWrites:0});
try{
 await s.connect();let context=second.context,notes,device,own;
 for(let i=0;i<2;i++){
  const w=s.verified(await s.call('bitwig_get_track_bank_window',{scope:'tracks',includeItems:true,profile:'track',rowFreshness:'stableGetters'})).actual;
  assert.equal(w.offset,0);assert.equal(w.count,before.tracks.length+1);assert.equal(w.items.length,w.count);
  for(const t of before.tracks)for(const[k,v]of Object.entries(t))assert.deepEqual(w.items.find(x=>x.id===t.id)[k],v,'BASELINE_TRACK_CHANGED');
  const added=w.items.filter(t=>!before.tracks.some(b=>b.id===t.id));assert.equal(added.length,1);own=added[0];assert.equal(own.id,second.ownTrackId);assert.equal(own.name,'OPENCODE MCP TEST');assert.equal(own.mute,true);assert.equal(own.arm,false);
  const d=s.verified(await s.call('bitwig_list_devices',{track:{id:own.id}}));assert.equal(d.count,1);device=d.devices[0];assert.equal(device.name,'Polysynth');assert.equal(device.type,'instrument');
  const c=s.verified(await s.call('bitwig_list_clips',{track:{id:own.id},offset:0,limit:16}));assert.equal(c.complete,true);assert.equal(c.items[0].hasContent,true);assert.ok(c.items.slice(1).every(x=>!x.hasContent));
  const n=s.verified(await s.call('bitwig_get_notes',{cursor:'selection',context,channel:0}));context=n.data.context;notes=n.data.notes;
  const binding=JSON.parse(context);assert.equal(binding[3],own.id);assert.equal(binding[4],0);assert.equal(notes.length,4);
  for(const wanted of second.requestedNotes){const a=notes.find(n=>n.channel===wanted.channel&&n.step===wanted.step&&n.pitch===wanted.pitch);assert.ok(a);assert.equal(a.duration,wanted.duration);assert.ok(Math.abs(a.velocity-wanted.velocity/127)<1e-6);}
 }
 const last=s.verified(await s.call('bitwig_get_track_bank_window',{scope:'tracks',includeItems:true,profile:'track',rowFreshness:'stableGetters'})).actual;
 assert.equal(last.items.find(t=>t.id===own.id).arm,false);await s.guards();
 const report={timestamp:new Date().toISOString(),status:'OPENCODE_REAL_MODEL_MUSIC_E2E_DOUBLE_INDEPENDENT_READBACK_VERIFIED',scope:s.scope,
  ownTrackId:own.id,name:own.name,mute:own.mute,arm:own.arm,device,sceneIndex:0,launcherClip:true,notes,context,
  nineActualClientToolEvents:events,modelProviders:['local Ollama qwen3:4b derived16k','local Ollama qwen3.5:9b derived16k'],
  modelHandoffAfterKnownZeroDispatchInsert:true,existingTrackMetadataPreserved:true,independentPasses:2,
  unrestrictedModelAutonomyVerified:false,arrangerPlacementVerified:false,persistenceVerified:false,audioVerified:false,
  noteInstrumentationGapDocumented:true,...s.counts};
 await s.complete(report);await writeFile(resolve(root,'docs/OPENCODE_MUSIC_E2E_VERIFIED_20261020.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
 console.log(JSON.stringify({status:report.status,actualModelToolEvents:9,notes:notes.length,trackId:own.id,...s.counts}));
}catch(e){await s.hold(e);throw e;}
