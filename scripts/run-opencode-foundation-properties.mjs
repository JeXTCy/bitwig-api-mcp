import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { ownedNativeSession } from './opencode-owned-native-session.mjs';
const root=resolve(import.meta.dirname,'..');
assert.deepEqual(process.argv.slice(2),['--run']);
const original=JSON.parse(await readFile(resolve(root,'docs/OPENCODE_NATIVE_FOUNDATION_VERIFIED_20261020.json'),'utf8'));
const rows=(await readFile(resolve(root,'docs/OPENCODE_NATIVE_FOUNDATION_ATTEMPT_20261020.jsonl'),'utf8')).trim().split('\n').map(JSON.parse);
const lastNotes=rows.filter(r=>r.type==='response_received'&&r.result?.data?.notes).at(-1).result.data;
let context=lastNotes.context;
const s=await ownedNativeSession({journal:'docs/OPENCODE_FOUNDATION_PROPERTIES_ATTEMPT_20261020.jsonl',label:'owned-foundation-properties',
  allowedTools:['bitwig_api_read','bitwig_get_track_bank_window','bitwig_get_notes','bitwig_set_track_property'],maxWrites:2});
const project=t=>Object.fromEntries(['id','name','mute','arm','solo','volume','pan','exists','color'].map(k=>[k,t[k]]));
const inventory=async()=>s.verified(await s.call('bitwig_get_track_bank_window',{scope:'tracks',includeItems:true,profile:'track',rowFreshness:'stableGetters'})).actual;
const getNotes=async()=>{const r=s.verified(await s.call('bitwig_get_notes',{cursor:'selection',context,channel:0}));context=r.data.context;return r.data.notes;};
try {
  await s.connect(); const before=await inventory();
  const own=before.items.find(t=>t.id===original.ownTrackId); assert.equal(own.name,original.trackName);assert.equal(own.mute,true);assert.equal(own.arm,false);
  assert.deepEqual(await getNotes(),original.notes);
  const name='MCP TEST Native Foundation A 20261020';
  const color=[64/255,128/255,192/255,1];
  await s.write('bitwig_set_track_property',{track:{id:own.id},property:'name',value:name,confirm:true});
  for(let i=0;i<2;i++) assert.equal((await inventory()).items.find(t=>t.id===own.id).name,name);
  const colorReceipt=await s.write('bitwig_set_track_property',{track:{id:own.id},property:'color',value:color,colorRepresentation:'publicRgb255',confirm:true});
  let after;
  for(let i=0;i<2;i++){
    after=await inventory();assert.equal(after.count,before.count);assert.equal(after.items.length,before.items.length);
    for(const t of before.items) if(t.id!==own.id)assert.deepEqual(project(after.items.find(x=>x.id===t.id)),project(t));
    const t=after.items.find(t=>t.id===own.id);assert.equal(t.name,name);assert.equal(t.mute,true);assert.equal(t.arm,false);
    assert.deepEqual(t.color.map((v,i)=>i<3?Math.round(v*255):v),[64,128,192,1]);
    assert.deepEqual(await getNotes(),original.notes);
  }
  const modified=await s.read('project.isModified');assert.equal(modified,true);
  const report={timestamp:new Date().toISOString(),status:'FOUNDATION_NAME_COLOR_DOUBLE_READBACK_VERIFIED',scope:s.scope,
    ownTrackId:own.id,name,requestedRgba:color,actualRgba:after.items.find(t=>t.id===own.id).color,
    rgb255Verified:true,exactRequestedRgbaVerified:colorReceipt.exactRequestedRgbaVerified??null,
    notesUnchanged:true,originalTracksUnchanged:true,projectModified:modified,tracks:after.items.map(project),notes:original.notes,context,
    ...s.counts};
  await s.complete(report);await writeFile(resolve(root,'docs/OPENCODE_FOUNDATION_PRESAVE_20261020.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
  console.log(JSON.stringify({status:report.status,...s.counts}));
}catch(e){await s.hold(e);throw e;}
