import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';

// A bounded diagnostic, not a retry/recovery driver. Unknown execution blocks
// all subsequent mutations, including cleanup and session DELETE.
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const sha=async p=>createHash('sha256').update(await readFile(p)).digest('hex');
const release=await json('docs/CURRENT_RELEASE.json');
assert.equal(release.buildId,'1a4d49689c8d82fc9799c38a14d5a366eb01ea6599e9eaab343ece6ec10bcaa9');
const reference=await json('docs/SEND_VALUE_INSTALLED_FINAL_READBACK.json');
const preservation={projectFile:(await json('docs/NOTE_PRESSURE_SWITCH_PRESERVATION.json')).mainProject.file};
const phase=process.argv[2]??'cleanup',file='docs/NOTE_PRESSURE_NATIVE_CLEANUP_DIAGNOSIS_CORRECTED.json';
assert.ok(['preflight','run','cleanup','final'].includes(phase));
const original=await json('docs/NOTE_PRESSURE_NATIVE_ACCEPTANCE.json');
assert.equal(original.steps.length,9);assert.equal(original.staleContext.error.code,'STALE_TARGET');assert.equal(original.unknownExecution,true);
let journal;
if(phase==='cleanup'){
 journal={timestamp:new Date().toISOString(),status:'INDEPENDENT_DIAGNOSIS_BEFORE_OWN_FIXTURE_CLEANUP',buildId:release.buildId,before:original.before,ownedTrackId:original.ownedTrackId,context:original.context,projectFileSha256:original.projectFileSha256,actions:[],steps:[],sessions:[],originalEvidence:'docs/NOTE_PRESSURE_NATIVE_ACCEPTANCE.json',originalEvidenceSha256:await sha('docs/NOTE_PRESSURE_NATIVE_ACCEPTANCE.json'),originalUnknownExecutionRetained:true,originalSessionUnresolvedRequests:1,originalSessionDeleteAttempted:false,unknownExecution:false,executionScope:'new_independently_guarded_cleanup_only',fullGoalComplete:false};
 await writeFile(file,JSON.stringify(journal,null,2)+'\n',{flag:'wx'});
}else journal=await json(file);
let unknown=false;
assert.notEqual(journal?.unknownExecution,true,'Unbekannte Ausführung braucht unabhängige Diagnose.');
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{};
const {ownedSession}=await import(pathToFileURL(release.releaseDirectory+'/scripts/owned-session.mjs'));
const sessions=[];
const save=()=>writeFile(file,JSON.stringify(journal,null,2)+'\n');
const ok=r=>{assert.equal(r?.success,true,r?.error?.code??r?.state);assert.equal(r.verified,true);return r;};
async function health(){
 for(let attempt=0;attempt<21;attempt++){
  const response=await fetch('http://127.0.0.1:8875/health',{headers,signal:AbortSignal.timeout(5000)});
  assert.equal(response.status,200);const h=await response.json();
  assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);
  assert.equal(h.state.buildId,release.buildId);
  assert.equal(h.state.extensionInstanceId,'be932990-ee92-4b1b-b771-34ca79e4ffc1');
  assert.equal(h.state.projectName,'New 1');
  if(h.pendingCommands===0&&h.state.pendingCommands===0)return h;
  await new Promise(resolve=>setTimeout(resolve,100));
 }
 throw new Error('PENDING_COMMANDS_NOT_IDLE');
}
async function session(label){
 const client=new Client({name:'owned-note-pressure-native-'+label,version:'1'});
 const transport=new StreamableHTTPClientTransport(new URL(release.endpoint),{requestInit:{headers}});
 const owned=ownedSession(client,transport);sessions.push({label,owned});await client.connect(transport);
 return {client,...owned};
}
async function call(s,name,args={},mutation=false){
 await health();let action;
 if(mutation){
  assert.equal(unknown,false,'Unbekannte Wirkung: keine weitere Mutation.');
  const root=ok((await s.client.callTool({name:'bitwig_api_read',arguments:{path:'project.getRootTrackGroup.channelId'}})).structuredContent);
  assert.equal(root.value,journal.before.root);
  action={name,args,submittedAt:new Date().toISOString()};journal.actions.push(action);await save();
 }
 let result;
 try{result=(await s.client.callTool({name,arguments:args},undefined,{timeout:90000})).structuredContent;}
 catch(error){unknown=true;if(action){action.responseLost=true;await save();}throw error;}
 if(result?.executed===null||result?.executionUnknown||result?.executionUncertain||result?.state==='EXECUTION_UNKNOWN')unknown=true;
 if(action){action.result=result;await save();}return result;
}
const read=async(s,path)=>ok(await call(s,'bitwig_api_read',{path})).value;
const tracks=async s=>ok(await call(s,'bitwig_list_tracks'));
const compact=t=>Object.fromEntries(['id','name','type','volume','pan','mute','solo','arm'].map(k=>[k,t[k]]));
const selection=r=>Object.fromEntries(['primaryTrackId','editorTrackIds','mixerTrackIds'].map(k=>[k,r[k]]));
async function baseline(s){
 const list=await tracks(s),clips={};
 for(const t of list.tracks)clips[t.id]=ok(await call(s,'bitwig_list_clips',{track:{id:t.id}})).items;
 const transport={};for(const p of Object.keys(reference.transport))transport[p]=await read(s,p);
 return {tracks:list,clips,transport,selection:ok(await call(s,'bitwig_get_track_selection')),scenes:ok(await call(s,'bitwig_list_scenes')).items,
  root:await read(s,'project.getRootTrackGroup.channelId'),layout:await read(s,'application.panelLayout'),browser:await read(s,'popupBrowser.exists'),modified:await read(s,'project.isModified')};
}
function match(a,b){
 assert.deepEqual(a.tracks.tracks.map(compact),b.tracks.tracks.map(compact));assert.deepEqual(compact(a.tracks.master),compact(b.tracks.master));
 assert.deepEqual(selection(a.selection),selection(b.selection));assert.deepEqual(a.transport,b.transport);
 assert.deepEqual(a.clips,b.clips);assert.deepEqual(a.scenes,b.scenes);assert.equal(a.root,b.root);assert.equal(a.layout,b.layout);assert.equal(a.browser,b.browser);
}
async function own(s){
 const t=(await tracks(s)).tracks.find(t=>t.id===journal.ownedTrackId);
 assert.ok(t);assert.equal(t.name,'Bass');assert.equal(t.type,'Instrument');
 assert.ok(!journal.before.tracks.tracks.some(b=>b.id===t.id));return t;
}
async function note(s){
 assert.equal((await own(s)).mute,true);
 const r=ok(await call(s,'bitwig_get_notes',{cursor:'track',channel:0,cells:[{step:0,pitch:36}]}));
 assert.equal(r.data.context,journal.context);assert.equal(r.data.matchingReadPasses>=2,true);
 assert.equal(r.data.notes.length,1);return r;
}
// Cell metadata (selected/requestedCell) is not a Notes.read property and
// requestedCell is not an allowed expectedCurrent value in the wire schema.
const expectedFields=['velocity','releaseVelocity','velocitySpread','duration','pan','timbre','pressure','gain','transpose','muted','chance','chanceEnabled','occurrence','occurrenceEnabled','recurrenceLength','recurrenceMask','recurrenceEnabled','repeatCount','repeatCurve','repeatVelocityEnd','repeatVelocityCurve','repeatEnabled'];
const fields=n=>Object.fromEntries(expectedFields.map(k=>[k,n[k]]));
async function cleanup(s){
 assert.equal(unknown,false);journal.cleanupStartedAt=new Date().toISOString();await save();
 if(journal.ownedTrackId&&(await tracks(s)).tracks.some(t=>t.id===journal.ownedTrackId)){
  const t=await own(s);ok(await call(s,'bitwig_delete_track',{trackId:t.id,expectedName:t.name,confirm:true},true));
 }
 const current=await tracks(s);assert.deepEqual(current.tracks.map(t=>t.id),journal.before.tracks.tracks.map(t=>t.id));
 for(const t of journal.before.tracks.tracks){const a=current.tracks.find(a=>a.id===t.id);
  if(a.arm!==t.arm)ok(await call(s,'bitwig_set_track_property',{track:{id:t.id},property:'arm',value:t.arm,confirm:true},true));
 }
 for(const mode of ['editor','mixer']){
  const actual=ok(await call(s,'bitwig_get_track_selection')),key=mode==='editor'?'editorTrackIds':'mixerTrackIds';
  if(JSON.stringify(actual[key])!==JSON.stringify(journal.before.selection[key])||mode==='editor'&&actual.primaryTrackId!==journal.before.selection.primaryTrackId){
   assert.equal(journal.before.selection[key].length,1);const id=journal.before.selection[key][0];
   const t=[...current.tracks,current.master].find(t=>t.id===id);assert.ok(t);
   ok(await call(s,'bitwig_select_track',{track:{id},expectedName:t.name,mode,confirm:true},true));
  }
 }
 journal.after=await baseline(s);await save();match(journal.after,journal.before);
 assert.equal(await sha(preservation.projectFile),journal.projectFileSha256);
 journal.baselineRestored=true;journal.ownTrackAbsent=true;await save();
}
try{
 await health();assert.equal(await sha(release.extensionDestination),release.archiveSha256);
 const primary=await session(phase);
 if(phase==='preflight'){
  const before=await baseline(primary);
  assert.equal(before.root,'60b8eb28-cc11-4d1a-90c1-339ada202ab6');
  const prior=await json('docs/NOTE_EXPRESSIONS_A844_DIAGNOSIS_CORRECTED.json');
  assert.equal(prior.baselineRestored,true);assert.equal(prior.unknownExecution,false);match(before,prior.before);assert.equal(before.modified,false);
  assert.equal(before.browser,false);assert.equal(before.tracks.count,3);
  assert.deepEqual(before.tracks.tracks.map(compact),reference.tracks.tracks.map(compact));
  assert.deepEqual(before.transport,reference.transport);assert.ok(!before.tracks.tracks.some(t=>['Kick','Bass'].includes(t.name)));
  journal={timestamp:new Date().toISOString(),status:'NOTE_PRESSURE_NATIVE_PREFLIGHT_PASS',buildId:release.buildId,
   instanceId:'be932990-ee92-4b1b-b771-34ca79e4ffc1',before,projectFile:preservation.projectFile,
   projectFileSha256:await sha(preservation.projectFile),actions:[],steps:[],sessions:[],fullGoalComplete:false};
  await writeFile(file,JSON.stringify(journal,null,2)+'\n',{flag:'wx'});
 }else if(phase==='run'){
  assert.equal(journal.status,'NOTE_PRESSURE_NATIVE_PREFLIGHT_PASS');assert.equal(journal.actions.length,0);
  match(await baseline(primary),journal.before);journal.status='NOTE_PRESSURE_NATIVE_STARTED';await save();
  try{
   const created=await call(primary,'bitwig_create_track',{type:'instrument',name:'Bass',position:-1,confirm:true},true);
   const added=(await tracks(primary)).tracks.filter(t=>!journal.before.tracks.tracks.some(b=>b.id===t.id));
   assert.equal(added.length,1);assert.equal(added[0].name,'Bass');journal.ownedTrackId=added[0].id;await save();ok(created);
   for(const [property,value] of [['mute',true],['arm',false]])ok(await call(primary,'bitwig_set_track_property',{track:{id:journal.ownedTrackId},property,value,confirm:true},true));
   const t=await own(primary);assert.equal(t.mute,true);assert.equal(t.arm,false);
   ok(await call(primary,'bitwig_create_note_clip',{track:{id:t.id},sceneIndex:0,lengthBeats:4,confirm:true},true));
   const binding=ok(await call(primary,'bitwig_bind_note_clip',{track:{id:t.id},sceneIndex:0,cursor:'track'},true));
   journal.context=binding.context;await save();
   const empty=ok(await call(primary,'bitwig_get_notes',{cursor:'track',channel:0,cells:[{step:0,pitch:36}]}));
   assert.equal(empty.data.cells[0].state,'Empty');
   ok(await call(primary,'bitwig_set_notes',{cursor:'track',context:journal.context,notes:[{channel:0,step:0,pitch:36,velocity:100,duration:0.25}],confirm:true},true));
   const observer=await session('independent-note-reads');journal.initial=await note(observer);await save();
   // Predetermined distinct changes. A mismatch is observed, never retried.
   const plan=[['pressure-six-tenths',{pressure:0.6}],['pan-preserves-pressure',{pan:0.2}],['pressure-four-tenths',{pressure:0.4}],['timbre-preserves-pressure',{timbre:-0.2}],['gain-preserves-pressure',{gain:0.25}],['velocity-preserves-pressure',{velocity:0.6}],['duration-preserves-pressure',{duration:0.5}],['multi-expression-preserves-pressure',{pan:-0.1,timbre:0.3}],['explicit-pressure-overrides-preservation',{pan:0.1,pressure:0.2}]];
   for(const [label,changes] of plan){
    const before=await note(observer),n=before.data.notes[0];
    const result=await call(primary,'bitwig_edit_notes',{cursor:'track',context:journal.context,confirm:true,
     notes:[{channel:0,step:0,pitch:36,expectedCurrent:fields(n),changes}]},true);
    assert.equal(unknown,false);assert.equal(result.executed,true,'Nur bekannte ausgeführte Änderungen weiter untersuchen.');
    const independent=await note(observer),actual=independent.data.notes[0];
    ok(result);for(const [k,v] of Object.entries(changes))assert.ok(typeof v==='number'?Math.abs(actual[k]-v)<1e-5:actual[k]===v,'Requested field mismatch');
    const expectedPressure=changes.pressure??n.pressure;assert.ok(Math.abs(actual.pressure-expectedPressure)<1e-5);
    if(expectedPressure!==0)assert.equal(result.effectiveChanges[0].changes.pressure,expectedPressure);
    const changed=Object.keys(fields(n)).filter(k=>JSON.stringify(n[k])!==JSON.stringify(actual[k]));
    assert.deepEqual(changed.filter(k=>!Object.hasOwn(changes,k)),[],'Unrequested expression changed');
    journal.steps.push({label,changes,before:n,result,independent,changedFields:changed,unrequestedChangedFields:changed.filter(k=>!Object.hasOwn(changes,k))});await save();
    console.log(JSON.stringify({label,requested:changes,success:result.success,verified:result.verified,
     actual:{gain:actual.gain,gainNative:actual.gainNative,pressure:actual.pressure,pan:actual.pan,timbre:actual.timbre},unrequestedChangedFields:changed.filter(k=>!Object.hasOwn(changes,k))}));
   }
   const priorDry=await note(observer),dn=priorDry.data.notes[0];
   journal.dryRun=await call(primary,'bitwig_edit_notes',{cursor:'track',context:journal.context,confirm:true,dryRun:true,notes:[{channel:0,step:0,pitch:36,expectedCurrent:fields(dn),changes:{pan:0.8}}]},true);
   assert.equal(journal.dryRun.success,true);assert.equal(journal.dryRun.executed,false);assert.equal(journal.dryRun.effectiveChanges[0].changes.pressure,dn.pressure);
   journal.afterDry=await note(observer);assert.deepEqual(journal.afterDry.data.notes,priorDry.data.notes);
   journal.staleContext=await call(primary,'bitwig_edit_notes',{cursor:'track',context:'deliberately-stale-owned-pressure-test',confirm:true,notes:[{channel:0,step:0,pitch:36,expectedCurrent:fields(dn),changes:{pressure:0.8}}]},true);
   assert.equal(journal.staleContext.executed,false);assert.equal(journal.staleContext.error.code,'STALE_TARGET');
   journal.afterStale=await note(observer);assert.deepEqual(journal.afterStale.data.notes,priorDry.data.notes);
   journal.diagnosticSequenceCompleted=true;journal.pressurePreservationVerified=true;await save();
  }finally{if(!unknown&&journal.ownedTrackId)await cleanup(primary);}
  journal.status='NOTE_PRESSURE_NATIVE_DIAGNOSTIC_SEQUENCE_AND_BASELINE_RECORDED';
 }else if(phase==='cleanup'){
  const scopeSource=await readFile(release.releaseDirectory+'/extension/src/main/java/de/jextcy/bitwigmcp/NoteCursorScope.java','utf8');
  const extensionSource=await readFile(release.releaseDirectory+'/extension/src/main/java/de/jextcy/bitwigmcp/Extension.java','utf8');
  assert.ok(scopeSource.includes('if(write&&(!request.has("context")||!context.equals(Extension.str(request,"context",""))))throw new IllegalArgumentException("STALE_TARGET");'));
  assert.ok(extensionSource.includes('NoteCursorScope scope=NoteCursorScope.resolve(graph,r,this.clip,launcherSelection,true);Clip clip=scope.clip();String context=scope.context();'));
  journal.sourceChecks={noteScopeSha256:await sha(release.releaseDirectory+'/extension/src/main/java/de/jextcy/bitwigmcp/NoteCursorScope.java'),extensionSha256:await sha(release.releaseDirectory+'/extension/src/main/java/de/jextcy/bitwigmcp/Extension.java'),scopeChecksBeforeNoteSetters:true,originalReplyNotReclassified:true};
  journal.independentNoteReads=[];
  const other=await session('independent-pre-cleanup-state');
  for(const observer of [primary,other]){
   const root=await read(observer,'project.getRootTrackGroup.channelId');assert.equal(root,journal.before.root);
   const now=await note(observer);assert.deepEqual(now.data.notes,original.afterDry.data.notes);
   assert.notEqual(original.staleContext.context,journal.context);assert.notEqual(original.actions.at(-1).args.context,journal.context);
   const t=await own(observer);assert.equal(t.mute,true);
   assert.equal(await read(observer,'transport.isPlaying'),false);assert.equal(await read(observer,'transport.isArrangerRecordEnabled'),false);
   assert.equal(await read(observer,'transport.isArrangerAutomationWriteEnabled'),false);assert.equal(await read(observer,'transport.isClipLauncherAutomationWriteEnabled'),false);
   journal.independentNoteReads.push({notes:now,root,track:t,healthAfter:await health()});await save();
  }
  assert.equal(journal.independentNoteReads.length,2);
  journal.independentCurrentNoteUnchanged=true;await save();
  await cleanup(primary);journal.status='NOTE_PRESSURE_NATIVE_CLEANUP_PASS';
 }else{
  assert.equal(journal.baselineRestored,true);journal.final=await baseline(primary);match(journal.final,journal.before);
  assert.equal(await sha(preservation.projectFile),journal.projectFileSha256);
  journal.independentFinalBaselineVerified=true;journal.status='NOTE_PRESSURE_NATIVE_DIAGNOSED_AND_INDEPENDENT_BASELINE_VERIFIED';
 }
}catch(error){
 if(journal){journal.status='NOTE_PRESSURE_NATIVE_STOPPED';journal.failure={code:error.code??error.name,message:String(error.message).slice(0,240)};}
 process.exitCode=1;
}finally{
 for(const {label,owned} of sessions){const closed=await owned.close();if(journal)journal.sessions.push({phase,label,...closed});}
 if(journal){journal.unknownExecution=unknown;journal.updatedAt=new Date().toISOString();await save();}
}
console.log(JSON.stringify({status:journal?.status,steps:journal?.steps.length,baselineRestored:journal?.baselineRestored,modified:journal?.final?.modified??journal?.after?.modified,unknown,failure:journal?.failure,fullGoalComplete:false}));
