// New lifecycle, current public reads. The historical UNKNOWN stays untouched.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {ownedNativeSession} from './bounded2-candidate-owned-session.mjs';
const root=resolve(import.meta.dirname,'..'),hash=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse(await readFile(resolve(root,p),'utf8'));
const before=await json('docs/OPENCODE_FOUNDATION_PRESAVE_20261020.json'),saved=await json('docs/OPENCODE_FOUNDATION_SAVED_20261020.json');
const s=await ownedNativeSession({journal:'docs/BOUNDED_QUEUE_BASELINE_READBACK_20261020.jsonl',label:'known-saved-foundation-reopen',
 allowedTools:['bitwig_api_read','bitwig_get_track_bank_window','bitwig_list_clips','bitwig_list_devices','bitwig_get_notes'],maxWrites:0});
try{
 await s.connect();assert.notEqual(s.scope.extensionInstanceId,saved.scope.extensionInstanceId);
 let context,device,notes,clips;
 for(let i=0;i<2;i++){
  assert.equal(await s.read('project.isModified'),false);
  const w=s.verified(await s.call('bitwig_get_track_bank_window',{scope:'tracks',includeItems:true,profile:'track',rowFreshness:'stableGetters'})).actual;
  assert.equal(w.offset,0);assert.equal(w.items.length,before.tracks.length);assert.equal(w.count,before.tracks.length);
  for(const t of before.tracks)for(const [k,v]of Object.entries(t))assert.deepEqual(w.items.find(x=>x.id===t.id)[k],v);
  const n=s.verified(await s.call('bitwig_get_notes',{cursor:'selection',channel:0,...(context?{context}:{})}));context=n.data.context;notes=n.data.notes;
  const binding=JSON.parse(context);assert.equal(binding[3],before.ownTrackId);assert.equal(binding[4],0);assert.deepEqual(notes,before.notes);
  const d=s.verified(await s.call('bitwig_list_devices',{track:{id:before.ownTrackId}}));assert.equal(d.count,1);device=d.devices[0];assert.equal(device.name,'Polysynth');assert.equal(device.type,'instrument');
  const c=s.verified(await s.call('bitwig_list_clips',{track:{id:before.ownTrackId},offset:0,limit:16}));assert.equal(c.complete,true);clips=c.items;
  assert.equal(clips[0].hasContent,true);assert.ok(clips.slice(1).every(x=>!x.hasContent));
  assert.equal(hash(await readFile(saved.file)),saved.sha256);
 }
 await s.guards();assert.equal(await s.read('project.isModified'),false);
 const report={timestamp:new Date().toISOString(),status:'SAVED_FOUNDATION_REOPEN_BOUNDED_CONTENT_DOUBLE_READBACK_VERIFIED',
  scope:s.scope,previousInstance:saved.scope.extensionInstanceId,saveSource:'UI_SAVE_NOT_MCP_SAVE',file:(await json('drafts/bounded-observation-queue-review-20261020/native-harness/NATIVE2_PLAN.json')).controlledHostStartTarget.file,sha256:saved.sha256,
  ownTrackId:before.ownTrackId,trackName:before.name,publicRgb255:[64,128,192],tracks:before.tracks,device,sceneIndex:0,notes,context,
  persistedTracksVerified:true,persistedPolysynthVerified:true,persistedLauncherNotesVerified:true,persistedVelocityAndDurationVerified:true,
  completeProjectContentVerified:false,historicalUnknownResolved:false,...s.counts};
 await s.complete(report);await writeFile(resolve(root,'docs/BOUNDED_QUEUE_BASELINE_VERIFIED_20261020.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
 console.log(JSON.stringify({status:report.status,notes:notes.length,persistedTrackCount:before.tracks.length,...s.counts}));
}catch(e){await s.hold(e);throw e;}
