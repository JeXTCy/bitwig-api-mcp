import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const release=await json('docs/CURRENT_RELEASE.json'),native=await json('docs/SNAPSHOT_ALIAS_NATIVE_READBACK.json');
assert.equal(release.buildId,'222ff46bdabffa64456d55fde852bfad78f229037b7ba684b44c0d4b0660db89');
const file='docs/NOTE_CELLS_NATIVE_ACCEPTANCE.json',phase=process.argv[2]??'preflight';
assert.ok(['preflight','run','cleanup'].includes(phase));
let journal=phase==='preflight'?null:await json(file),unknown=false;
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{};
const client=new Client({name:'owned-note-cells-native-acceptance',version:'1'}),transport=new StreamableHTTPClientTransport(new URL(release.endpoint),{requestInit:{headers}});
const {ownedSession}=await import(pathToFileURL(release.releaseDirectory+'/scripts/owned-session.mjs')),guard=ownedSession(client,transport);
const save=()=>writeFile(file,JSON.stringify(journal,null,2)+'\n');
async function scope(){const r=await fetch('http://127.0.0.1:8875/health',{headers,signal:AbortSignal.timeout(5000)});assert.equal(r.status,200);const h=await r.json();assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,release.buildId);assert.equal(h.state.extensionInstanceId,native.extensionInstanceId);assert.equal(h.state.projectName,'New 1');}
async function call(name,args={},mutation=false){
 await scope();let action;
 if(mutation){assert.equal(unknown,false,'Ungeklärte Wirkung: keine weitere Mutation');action={name,args,submittedAt:new Date().toISOString()};journal.actions.push(action);await save();}
 let r;try{r=(await guard.client.callTool({name,arguments:args},undefined,{timeout:120000})).structuredContent;}
 catch(error){unknown=true;if(action){action.responseLost=true;await save();}throw error;}
 if(r?.executed===null||r?.executionUnknown===true||r?.executionUncertain===true)unknown=true;
 if(action){action.result=r;await save();}return r;
}
const ok=r=>{assert.equal(r?.success,true,r?.error?.code??r?.state);assert.equal(r.verified,true);return r;};
const read=async path=>ok(await call('bitwig_api_read',{path})).value;
const tracks=async()=>ok(await call('bitwig_list_tracks'));
const compact=t=>Object.fromEntries(['id','name','type','volume','pan','mute','solo','arm'].map(k=>[k,t[k]]));
const selected=r=>Object.fromEntries(['primaryTrackId','editorTrackIds','mixerTrackIds'].map(k=>[k,r[k]]));
async function baseline(){
 const list=await tracks(),clips={};for(const t of list.tracks)clips[t.id]=ok(await call('bitwig_list_clips',{track:{id:t.id}}));
 const positions={};for(const p of ['transport.getPosition','transport.playPosition','transport.playStartPosition','transport.isPlaying'])positions[p]=await read(p);
 return {tracks:list,clips,selection:ok(await call('bitwig_get_track_selection')),scenes:ok(await call('bitwig_list_scenes')),positions,root:await read('project.getRootTrackGroup.channelId'),layout:await read('application.panelLayout')};
}
function matchBaseline(after,before){
 assert.deepEqual(after.tracks.tracks.map(compact),before.tracks.tracks.map(compact));assert.deepEqual(compact(after.tracks.master),compact(before.tracks.master));
 assert.deepEqual(selected(after.selection),selected(before.selection));assert.deepEqual(after.positions,before.positions);assert.equal(after.root,before.root);assert.equal(after.layout,before.layout);
 assert.deepEqual(after.scenes.items,before.scenes.items);for(const id of Object.keys(before.clips))assert.deepEqual(after.clips[id].items,before.clips[id].items);
}
async function own(){const list=await tracks(),t=list.tracks.find(t=>t.id===journal.ownedTrackId);assert.ok(t,'Eigene Track-ID fehlt');assert.ok(!journal.before.tracks.tracks.some(b=>b.id===t.id));assert.equal(t.name,'Bass');return t;}
async function bind(cursor){await own();return ok(await call('bitwig_bind_note_clip',{track:{id:journal.ownedTrackId},sceneIndex:0,cursor},true));}
const requested={0:[{step:0,pitch:36},{step:1,pitch:36},{step:16,pitch:36},{step:127,pitch:127}],15:[{step:4,pitch:48},{step:5,pitch:48},{step:16,pitch:48},{step:127,pitch:127}]};
const notes=[{channel:0,step:0,pitch:36,velocity:100,duration:2},{channel:15,step:4,pitch:48,velocity:80,duration:1}];
async function cleanup(){
 assert.equal(unknown,false,'Ungeklärte Wirkung: Bereinigung braucht neue Zustandsdiagnose');
 journal.cleanup={startedAt:new Date().toISOString()};await save();
 const current=await tracks();if(journal.ownedTrackId&&current.tracks.some(t=>t.id===journal.ownedTrackId)){
  const t=await own();ok(await call('bitwig_delete_track',{trackId:t.id,expectedName:t.name,confirm:true},true));
 }
 const now=await tracks();assert.deepEqual(now.tracks.map(t=>t.id),journal.before.tracks.tracks.map(t=>t.id));
 for(const t of journal.before.tracks.tracks){const actual=now.tracks.find(a=>a.id===t.id);if(actual.arm!==t.arm)ok(await call('bitwig_set_track_property',{track:{id:t.id},property:'arm',value:t.arm},true));}
 for(const mode of ['editor','mixer']){const selection=ok(await call('bitwig_get_track_selection')),key=mode==='editor'?'editorTrackIds':'mixerTrackIds';
  if(JSON.stringify(selection[key])!==JSON.stringify(journal.before.selection[key])||mode==='editor'&&selection.primaryTrackId!==journal.before.selection.primaryTrackId){
   assert.equal(journal.before.selection[key].length,1);const id=journal.before.selection[key][0],t=[...now.tracks,now.master].find(t=>t.id===id);assert.ok(t);ok(await call('bitwig_select_track',{track:{id},expectedName:t.name,mode,confirm:true},true));
  }
 }
 journal.after=await baseline();await save();matchBaseline(journal.after,journal.before);journal.cleanup.baselineRestored=true;journal.cleanup.ownTrackAbsent=!journal.after.tracks.tracks.some(t=>t.id===journal.ownedTrackId);journal.cleanup.completedAt=new Date().toISOString();await save();
}
try{
 await scope();assert.equal(createHash('sha256').update(await readFile(release.extensionDestination)).digest('hex'),release.archiveSha256);
 await client.connect(transport);
 if(phase==='preflight'){
  const before=await baseline();assert.equal(before.root,native.projectRootId);assert.equal(before.positions['transport.isPlaying'],false);assert.equal(before.positions['transport.getPosition'],0);
  assert.equal(before.tracks.count,3);assert.ok(!before.tracks.tracks.some(t=>['Bass','Kick'].includes(t.name)));
  assert.deepEqual(before.tracks.tracks.map(compact),native.tracks.tracks.map(compact));
  for(const mode of ['editorTrackIds','mixerTrackIds'])assert.equal(before.selection[mode].length,1);
  const inventory=(await client.listTools()).tools;const schema=inventory.find(t=>t.name==='bitwig_get_notes')?.inputSchema;assert.ok(schema.properties.cells);
  journal={timestamp:new Date().toISOString(),status:'NATIVE_NOTE_CELLS_PREFLIGHT_PASS',buildId:release.buildId,extensionInstanceId:native.extensionInstanceId,before,actions:[],reads:[],fullGoalComplete:false,absoluteCoordinatesVerified:false,positiveSelectedStateVerified:false};
  await writeFile(file,JSON.stringify(journal,null,2)+'\n',{flag:'wx'});
 }else if(phase==='run'){
  assert.equal(journal.status,'NATIVE_NOTE_CELLS_PREFLIGHT_PASS');assert.equal(journal.actions.length,0);assert.equal(journal.ownSessionTerminated,true);
  matchBaseline(await baseline(),journal.before);journal.status='NATIVE_NOTE_CELLS_STARTED';await save();
  try{
   const result=await call('bitwig_create_track',{type:'instrument',name:'Bass',position:-1,confirm:true},true);
   const now=await tracks(),added=now.tracks.filter(t=>!journal.before.tracks.tracks.some(b=>b.id===t.id));assert.equal(added.length,1);assert.equal(added[0].name,'Bass');journal.ownedTrackId=added[0].id;await save();ok(result);
   for(const [property,value] of [['mute',true],['arm',false]])ok(await call('bitwig_set_track_property',{track:{id:journal.ownedTrackId},property,value},true));
   const safe=await own();assert.equal(safe.mute,true);assert.equal(safe.arm,false);
   ok(await call('bitwig_create_note_clip',{track:{id:safe.id},sceneIndex:0,lengthBeats:16,confirm:true},true));
   const initial=await bind('track');for(const channel of [0,15]){const r=ok(await call('bitwig_get_notes',{cursor:'track',channel,cells:requested[channel]}));assert.ok(r.data.cells.every(c=>c.state==='Empty'));journal.reads.push({stage:'empty',channel,result:r});await save();}
   ok(await call('bitwig_set_notes',{cursor:'track',context:initial.context,notes,confirm:true},true));
   for(const cursor of ['track','selection']){
    const binding=await bind(cursor);let previous=new Map();
    for(let pass=0;pass<2;pass++)for(const channel of [0,15]){
     const r=ok(await call('bitwig_get_notes',{cursor,channel,cells:requested[channel]})),d=r.data;assert.equal(d.context,binding.context);assert.equal(d.matchingReadPasses>=2,true);assert.equal(d.readScope,'requested_cells');assert.equal(d.completeCursorWindow,false);assert.equal(d.atomic,false);assert.equal(d.grid.absoluteStepOffset,null);assert.equal(d.grid.absoluteKeyOffset,null);assert.equal(d.grid.absoluteCoordinatesVerified,false);assert.equal(d.grid.stepBeatsObserved,false);assert.equal(d.noteIdAvailable,false);
     assert.deepEqual(d.cells.map(c=>c.requestedCell),requested[channel]);assert.deepEqual(d.cells.map(c=>c.state),['NoteOn','NoteSustain','Empty','Empty']);assert.ok(d.cells.every(c=>typeof c.selected==='boolean'));assert.equal(d.notes.length,1);
     const expected=notes.find(n=>n.channel===channel),actual=d.notes[0];assert.equal(actual.channel,channel);assert.equal(actual.step,expected.step);assert.equal(actual.pitch,expected.pitch);assert.ok(Math.abs(actual.velocity-expected.velocity/127)<1e-5);assert.ok(Math.abs(actual.duration-expected.duration)<1e-5);
     if(previous.has(channel))assert.deepEqual(d.cells,previous.get(channel));previous.set(channel,d.cells);journal.reads.push({stage:'written',cursor,channel,pass,result:r});await save();
    }
   }
   const bound=await bind('track');const full=ok(await call('bitwig_get_notes',{cursor:'track',channel:0}));assert.equal(full.data.context,bound.context);assert.equal(full.data.completeCursorWindow,true);assert.equal(full.data.notes.length,1);journal.defaultWindowRead=full;
   journal.noteCellsNativeMutationVerified=true;journal.status='NATIVE_NOTE_CELLS_VALUES_VERIFIED';await save();
  }finally{await cleanup();}
  journal.status='NATIVE_NOTE_CELLS_AND_BASELINE_PASS';
 }else{assert.ok(journal.ownedTrackId);await cleanup();journal.status='NATIVE_NOTE_CELLS_CLEANUP_PASS';}
}catch(error){
 if(journal){journal.failure={code:error.code??error.name,message:String(error.message).slice(0,500),unknownExecution:unknown};journal.status='NATIVE_NOTE_CELLS_ACCEPTANCE_FAILED';}
 process.exitCode=1;
}finally{
 const closed=await guard.close();if(journal){journal.sessions??=[];journal.sessions.push({phase,...closed,at:new Date().toISOString()});Object.assign(journal,closed);await save();}
}
console.log(JSON.stringify({status:journal?.status,ownedTrackId:journal?.ownedTrackId,nativeCellsVerified:journal?.noteCellsNativeMutationVerified??false,baselineRestored:journal?.cleanup?.baselineRestored??false,ownSessionTerminated:journal?.ownSessionTerminated,unresolvedRequests:journal?.unresolvedRequests,failure:journal?.failure,fullGoalComplete:false}));
