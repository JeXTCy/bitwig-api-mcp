// Read back an explicitly issued UI Save; this cannot prove an MCP Save.
import assert from 'node:assert/strict';
import {readFile,writeFile,stat} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {ownedNativeSession} from './opencode-owned-native-session.mjs';
const root=resolve(import.meta.dirname,'..'),hash=b=>createHash('sha256').update(b).digest('hex');
assert.deepEqual(process.argv.slice(2),['--verify-ui-save']);
const before=JSON.parse(await readFile(resolve(root,'docs/OPENCODE_FOUNDATION_PRESAVE_20261020.json'),'utf8'));
const plan=JSON.parse(await readFile(resolve(root,'docs/OPENCODE_NATIVE_E2E_PLAN_20261020.json'),'utf8'));
const file=plan.controlledHostStartTarget.file;
const s=await ownedNativeSession({journal:'docs/OPENCODE_FOUNDATION_SAVE_READBACK_20261020.jsonl',label:'foundation-ui-save-readback',
  allowedTools:['bitwig_api_read','bitwig_get_track_bank_window','bitwig_get_notes'],maxWrites:0});
try{
 await s.connect();let context=before.context;const hashes=[];
 for(let i=0;i<2;i++){
  assert.equal(await s.read('project.isModified'),false);
  const w=s.verified(await s.call('bitwig_get_track_bank_window',{scope:'tracks',includeItems:true,profile:'track',rowFreshness:'stableGetters'})).actual;
  assert.equal(w.items.length,before.tracks.length);
  for(const t of before.tracks) for(const [key,value] of Object.entries(t))assert.deepEqual(w.items.find(x=>x.id===t.id)[key],value);
  const n=s.verified(await s.call('bitwig_get_notes',{cursor:'selection',context,channel:0}));context=n.data.context;assert.deepEqual(n.data.notes,before.notes);
  hashes.push(hash(await readFile(file)));
 }
 assert.equal(hashes[0],hashes[1]);assert.notEqual(hashes[0],plan.controlledHostStartTarget.sha256);
 assert.equal(hash(await readFile(plan.personalPreservation.file)),plan.personalPreservation.sha256);
 const report={timestamp:new Date().toISOString(),status:'OWN_FOUNDATION_UI_SAVE_NATIVE_MODIFIED_FALSE_AND_FILE_VERIFIED',
  file,sha256:hashes[0],bytes:(await stat(file)).size,scope:s.scope,uiSaveRequests:1,mcpSaveVerified:false,
  nativeModifiedFalseReads:2,tracksUnchanged:true,notesUnchanged:true,personalPreservationUnchanged:true,
  fileBytesStable:true,reopenVerified:false,completeProjectContentVerified:false,...s.counts};
 await s.complete(report);await writeFile(resolve(root,'docs/OPENCODE_FOUNDATION_SAVED_20261020.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(report));
}catch(e){await s.hold(e);throw e;}
