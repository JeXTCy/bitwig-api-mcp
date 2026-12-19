import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';

// One journal, one native instance. Never retry a write with unknown outcome.
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const release=await json('docs/CURRENT_RELEASE.json');
const native=await json('docs/SUBSCRIPTION_QUERY_NATIVE_READBACK.json');
assert.equal(release.buildId,'85add6d1408a16b885e4e9d2ea5b52758ad473b87a2cc670820b770a3e7872d5');
const phase=process.argv[2]??'preflight',file='docs/MUSIC_85_NATIVE_ACCEPTANCE.json';
assert.ok(['preflight','run','resume-browser','cleanup','final-readback'].includes(phase));
let journal=phase==='preflight'?null:await json(file),unknown=journal?.failure?.unknownExecution===true;
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{};
const {ownedSession}=await import(pathToFileURL(release.releaseDirectory+'/scripts/owned-session.mjs'));
function session(name){const client=new Client({name,version:'1'}),transport=new StreamableHTTPClientTransport(new URL(release.endpoint),{requestInit:{headers}});return {client,transport,guard:ownedSession(client,transport)};}
const primary=session('owned-music-85-native-'+phase);
const save=()=>writeFile(file,JSON.stringify(journal,null,2)+'\n');
const ok=r=>{assert.equal(r?.success,true,r?.error?.code??r?.state);assert.equal(r.verified,true);return r;};
async function scope(){
 const r=await fetch('http://127.0.0.1:8875/health',{headers,signal:AbortSignal.timeout(5000)});assert.equal(r.status,200);const h=await r.json();
 assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,release.buildId);assert.equal(h.state.extensionInstanceId,native.extensionInstanceId);assert.equal(h.state.projectName,'New 1');return h;
}
async function call(name,args={},mutation=false,s=primary){
 await scope();let action;
 if(mutation){
  assert.equal(unknown,false,'Ungeklärte Wirkung: keine weitere Mutation');
  const root=ok((await s.guard.client.callTool({name:'bitwig_api_read',arguments:{path:'project.getRootTrackGroup.channelId'}})).structuredContent);assert.equal(root.value,journal.before.root);
  action={name,args,submittedAt:new Date().toISOString()};journal.actions.push(action);await save();
 }
 let r;try{r=(await s.guard.client.callTool({name,arguments:args},undefined,{timeout:120000})).structuredContent;}
 catch(error){unknown=true;if(action){action.responseLost=true;await save();}throw error;}
 if(r?.executed===null||r?.executionUnknown===true||r?.executionUncertain===true||r?.state==='EXECUTION_UNKNOWN')unknown=true;
 if(action){action.result=r;await save();}return r;
}
const read=async(path,s=primary)=>ok(await call('bitwig_api_read',{path},false,s)).value;
const tracks=async(s=primary)=>ok(await call('bitwig_list_tracks',{},false,s));
const compact=t=>Object.fromEntries(['id','name','type','volume','pan','mute','solo','arm'].map(k=>[k,t[k]]));
const selected=r=>Object.fromEntries(['primaryTrackId','editorTrackIds','mixerTrackIds'].map(k=>[k,r[k]]));
const flags=['isPlaying','isPlaybackQueued','isRecording','isRecordingQueued','isStopQueued'];
const inactive=r=>!r.playback.isPlaying&&Object.values(r.clips).flat().every(slot=>flags.every(k=>slot[k]===false));
const stableTransport=['transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled','transport.isArrangerLoopEnabled','transport.timeSignature.numerator','transport.timeSignature.denominator','transport.tempo','transport.arrangerLoopStart','transport.arrangerLoopDuration'];
async function baseline(s=primary){
 const list=await tracks(s),clips={};for(const t of list.tracks)clips[t.id]=ok(await call('bitwig_list_clips',{track:{id:t.id}},false,s));
 const positions={};for(const p of ['transport.getPosition','transport.playPosition','transport.playStartPosition','transport.isPlaying'])positions[p]=await read(p,s);
 const transport={};for(const p of stableTransport)transport[p]=await read(p,s);
 return {tracks:list,clips,positions,transport,selection:ok(await call('bitwig_get_track_selection',{},false,s)),scenes:ok(await call('bitwig_list_scenes',{},false,s)),launcher:ok(await call('bitwig_get_scene_playback',{},false,s)),root:await read('project.getRootTrackGroup.channelId',s),layout:await read('application.panelLayout',s),browser:await read('popupBrowser.exists',s)};
}
function matchBaseline(a,b){
 assert.deepEqual(a.tracks.tracks.map(compact),b.tracks.tracks.map(compact));assert.deepEqual(compact(a.tracks.master),compact(b.tracks.master));
 assert.deepEqual(selected(a.selection),selected(b.selection));assert.deepEqual(a.positions,b.positions);assert.deepEqual(a.transport,b.transport);assert.equal(a.root,b.root);assert.equal(a.layout,b.layout);assert.equal(a.browser,b.browser);
 assert.deepEqual(a.scenes.items,b.scenes.items);for(const id of Object.keys(b.clips))assert.deepEqual(a.clips[id].items,b.clips[id].items);
 assert.deepEqual(a.launcher.clips,b.launcher.clips);assert.deepEqual(a.launcher.scenes,b.launcher.scenes);assert.equal(inactive(a.launcher),true);
}
async function own(name){const list=await tracks(),saved=journal.owned.find(t=>t.name===name),t=list.tracks.find(t=>t.id===saved?.id);assert.ok(t,'Eigene Track-ID fehlt');assert.ok(!journal.before.tracks.tracks.some(b=>b.id===t.id));assert.equal(t.name,name);assert.equal(t.type,saved.type);return t;}
async function create(name,type){
 const before=await tracks(),result=await call('bitwig_create_track',{type,name,position:-1,confirm:true},true);
 const now=await tracks(),added=now.tracks.filter(t=>!before.tracks.some(b=>b.id===t.id));assert.equal(added.length,1);assert.equal(added[0].name,name);
 journal.owned.push({id:added[0].id,name,type:added[0].type});await save();ok(result);
 for(const [property,value] of [['mute',true],['arm',false]])ok(await call('bitwig_set_track_property',{track:{id:added[0].id},property,value,confirm:true},true));
 const safe=await own(name);assert.equal(safe.mute,true);assert.equal(safe.arm,false);console.log(JSON.stringify({stage:'created',name,muted:true,unarmed:true}));
}
async function load(wanted){
 const t=await own('Kick'),track={id:t.id};assert.equal(t.mute,true);assert.equal(await read('transport.isArrangerRecordEnabled'),false);
 // Other inventory reads may focus Bass. Restore the explicit owner before
 // continuing our already-open browser; never adopt an unrelated browser.
 if(await read('popupBrowser.exists')){assert.equal(journal.browser?.owned,true);assert.equal(journal.browser.trackId,t.id);ok(await call('bitwig_list_devices',{track},true));}
 if(await read('popupBrowser.exists')){
  assert.equal(journal.browser?.owned,true,'Fremden Browser nicht übernehmen');assert.equal(journal.browser.trackId,t.id);assert.equal(journal.browser.wanted,wanted);assert.equal(await read('cursorTrack.channelId'),t.id);
 }else{
  journal.browser={trackId:t.id,wanted,owned:false};await save();
  const opened=await call('bitwig_browser_open',{track},true);
  journal.browser.owned=await read('popupBrowser.exists');await save();ok(opened);assert.equal(journal.browser.owned,true);
 }
 const pages=[],exact=[];let offset=0,total;
 do{
  const found=ok(await call('bitwig_browser_search',{query:wanted,offset,limit:128}));assert.equal(found.unavailableEntries,0);assert.equal(found.inspectedRange.offset,offset);pages.push(found);journal.browser.pages=pages;await save();
  if(total!==undefined)assert.equal(found.totalEntries,total,'Browserkatalog während Paging verändert');total=found.totalEntries;assert.ok(Number.isInteger(total)&&total<10000);
  exact.push(...found.results.filter(e=>e.name===wanted));
  // A concrete observed index is revalidated by browser_load. This is not a
  // claim of catalogue-wide uniqueness; don't scan thousands of presets.
  if(exact.length){journal.browser.matchScope='observed_index_range_not_global_catalogue';break;}
  if(found.nextOffset===null){offset=total;break;}
  assert.ok(found.nextOffset>offset,'Browserpaging ohne Fortschritt');offset=found.nextOffset;
 }while(offset<total&&offset<1024);
 assert.equal(exact.length,1,'Kein eindeutiger Name im beobachteten Browserbereich');await save();
 const loaded=await call('bitwig_browser_load',{index:exact[0].index,resultName:wanted,expectedDeviceName:wanted,confirm:true},true);
 journal.browser.owned=await read('popupBrowser.exists');await save();ok(loaded);assert.equal(journal.browser.owned,false);
 const actual=ok(await call('bitwig_list_devices',{track}));assert.equal(actual.devices.filter(d=>d.name===wanted).length,1);
 journal.devices??=[];journal.devices.push({wanted,result:loaded,independentChain:actual});await save();console.log(JSON.stringify({stage:'loaded',device:wanted,pages:pages.length}));
}
async function parameter(device,id,s=primary){return ok(await call('bitwig_get_parameter',{track:{id:journal.owned.find(t=>t.name==='Kick').id},device:{name:device,nameMatch:'exact'},parameter:{id}},false,s)).parameter;}
async function setParameter(device,id,value,extra={}){return ok(await call('bitwig_set_parameter',{track:{id:journal.owned.find(t=>t.name==='Kick').id},device:{name:device,nameMatch:'exact'},parameter:{id},value,confirm:true,...extra},true));}
const number=display=>{const n=Number.parseFloat(String(display).replace(',','.'));assert.ok(Number.isFinite(n),'Kein numerischer Displaywert');return n;};
function validateParameters(p){
 assert.match(p.type.display,/low.?cut|high.?pass/i);assert.match(p.enabled.display,/^on$/i);assert.match(p.frequency.display,/Hz/i);assert.ok(Math.abs(number(p.frequency.display)-30)<=0.1);
 assert.match(p.threshold.display,/dB/i);assert.ok(Math.abs(number(p.threshold.display)+12)<=0.1);assert.match(p.ratio.display,/^\s*1(?:\.0+)?\s*:\s*4(?:\.0+)?\s*$/);
}
async function musicValues(){
 const beforeType=await parameter('EQ+','CONTENTS/TYPE1');if(!/low.?cut|high.?pass/i.test(beforeType.display))await setParameter('EQ+','CONTENTS/TYPE1',1/14);
 const enabled=await parameter('EQ+','CONTENTS/ENABLE1');if(!/^on$/i.test(enabled.display))await setParameter('EQ+','CONTENTS/ENABLE1',1);
 await setParameter('EQ+','CONTENTS/FREQ1','30 Hz',{resolveNatural:true});
 const thresholdBefore=await parameter('Compressor+','CONTENTS/THRESHOLD');
 if(Math.abs(number(thresholdBefore.display)+12)<0.1){await setParameter('Compressor+','CONTENTS/THRESHOLD','-18 dB',{resolveNatural:true});const middle=await parameter('Compressor+','CONTENTS/THRESHOLD');assert.ok(Math.abs(number(middle.display)+18)<=0.1);journal.thresholdIntermediate=middle;await save();}
 await setParameter('Compressor+','CONTENTS/THRESHOLD','-12 dB',{resolveNatural:true});
 await setParameter('Compressor+','CONTENTS/RATIO','4:1',{resolveNatural:true,ratioDisplayConvention:'output:input'});
 const t=await own('Kick');const set=ok(await call('bitwig_set_track_property',{track:{id:t.id},property:'volume',value:'-1 dB',relative:true,resolveNatural:true,confirm:true},true));
 const actual=ok(await call('bitwig_get_track',{track:{id:t.id}})).track;assert.ok(Math.abs(number(actual.volumeDisplay)-number(t.volumeDisplay)+1)<=0.1);
 journal.volume={before:t,set,actual,relativeDecibelsVerified:true};await save();console.log(JSON.stringify({stage:'parameters-written',relativeVolume:actual.volumeDisplay}));
}
const requestedNotes=Array.from({length:64},(_,step)=>({channel:0,step,pitch:36,velocity:100,duration:0.2}));
function validateNotes(r){
 const d=ok(r).data;assert.equal(d.coordinates,'current_cursor_grid');assert.ok(d.matchingReadPasses>=2);assert.equal(d.notes.length,64);assert.equal(d.grid.absoluteCoordinatesVerified,false);
 d.notes.forEach((n,i)=>{assert.equal(n.channel,0);assert.equal(n.step,i);assert.equal(n.pitch,36);assert.ok(Math.abs(n.velocity-100/127)<1e-5);assert.ok(Math.abs(n.duration-0.2)<1e-5);});
}
async function clip(){
 const t=await own('Bass');assert.equal(t.mute,true);assert.equal(await read('transport.isArrangerRecordEnabled'),false);const track={id:t.id};
 const slots=ok(await call('bitwig_list_clips',{track}));assert.equal(slots.items[0].hasContent,false);
 ok(await call('bitwig_create_note_clip',{track,sceneIndex:0,lengthBeats:16,confirm:true},true));
 const binding=ok(await call('bitwig_bind_note_clip',{track,sceneIndex:0,cursor:'track'},true));const before=ok(await call('bitwig_get_notes',{cursor:'track',channel:0}));assert.equal(before.data.notes.length,0);
 ok(await call('bitwig_set_notes',{cursor:'track',context:binding.context,notes:requestedNotes,confirm:true},true));
 const actual=await call('bitwig_get_notes',{cursor:'track',channel:0});validateNotes(actual);assert.equal(await read('clip.getLoopLength'),16);
 journal.clip={binding,before,actual,loopLength:16,localRasterPatternVerified:true,absolutePatternTimeVerified:false,absoluteSixteenthPatternVerified:false};await save();console.log(JSON.stringify({stage:'clip',localRasterNotes:64,loopBeats:16,absoluteSixteenthPatternVerified:false}));
}
async function restoreTransport(){
 const playing=await read('transport.isPlaying');if(playing){assert.equal(journal.transportOwned,true);ok(await call('bitwig_transport',{action:'stop'},true));}
 const p=journal.before.positions['transport.playPosition'];const now=await read('transport.playPosition'),start=await read('transport.playStartPosition'),get=await read('transport.getPosition');
 if(now!==p||start!==journal.before.positions['transport.playStartPosition']||get!==journal.before.positions['transport.getPosition']){assert.equal(journal.transportOwned,true);ok(await call('bitwig_transport',{action:'position',value:p},true));}
 const actual={};for(const path of Object.keys(journal.before.positions))actual[path]=await read(path);assert.deepEqual(actual,journal.before.positions);return actual;
}
async function playback(){
 // Selecting a channel can re-arm it under Bitwig's existing auto-arm mode.
 // Only our tracks may be disarmed; no global preference is changed.
 for(const t of journal.owned)ok(await call('bitwig_set_track_property',{track:{id:t.id},property:'arm',value:false,confirm:true},true));
 const safe=await tracks();for(const t of journal.owned){const a=safe.tracks.find(a=>a.id===t.id);assert.equal(a.mute,true);assert.equal(a.arm,false);}
 assert.equal(await read('transport.isArrangerRecordEnabled'),false);
 assert.equal(inactive(ok(await call('bitwig_get_scene_playback'))),true);journal.transportOwned=true;await save();
 ok(await call('bitwig_transport',{action:'position',value:128},true));assert.equal(await read('transport.playPosition'),128);
 ok(await call('bitwig_transport',{action:'play'},true));const playing=await read('transport.isPlaying'),position=await read('transport.playPosition');assert.equal(playing,true);assert.ok(position>=128);
 journal.arranger={bar:33,numerator:4,denominator:4,positionBeforePlay:128,actualPlaying:playing,actualPosition:position};await save();
 journal.arranger.restored=await restoreTransport();await save();
 const bass=await own('Bass'),track={id:bass.id},before=ok(await call('bitwig_get_scene_playback'));assert.equal(inactive(before),true);const slot=before.clips[bass.id][0];assert.equal(slot.hasContent,true);
 journal.launcher={trackId:bass.id,slotName:slot.name,before};await save();
 ok(await call('bitwig_launch_clip',{track,sceneIndex:0},true));const actual=ok(await call('bitwig_get_scene_playback'));journal.launcher.actual=actual;await save();assert.equal(actual.clips[bass.id][0].isPlaying,true);
 for(const original of journal.before.tracks.tracks)assert.ok(actual.clips[original.id].every(slot=>flags.every(k=>slot[k]===false)));
 ok(await call('bitwig_control_clip',{track,sceneIndex:0,action:'stop',expectedName:slot.name,confirm:true},true));
 journal.launcher.restored=await restoreTransport();journal.launcher.after=ok(await call('bitwig_get_scene_playback'));assert.equal(inactive(journal.launcher.after),true);journal.launcher.launchAndStopVerified=true;await save();console.log(JSON.stringify({stage:'playback',bar33Verified:true,ownClipLaunchStopVerified:true,positionsRestored:true}));
}
async function independentValues(){
 const s=session('independent-music-85-value-readback');await s.client.connect(s.transport);
 try{
  const values={};for(const [key,device,id] of [['type','EQ+','CONTENTS/TYPE1'],['enabled','EQ+','CONTENTS/ENABLE1'],['frequency','EQ+','CONTENTS/FREQ1'],['threshold','Compressor+','CONTENTS/THRESHOLD'],['ratio','Compressor+','CONTENTS/RATIO']])values[key]=await parameter(device,id,s);
  validateParameters(values);const track={id:journal.owned.find(t=>t.name==='Kick').id};values.chain=ok(await call('bitwig_list_devices',{track},false,s));assert.deepEqual(values.chain.devices.map(d=>d.name),['EQ+','Compressor+']);
  values.track=ok(await call('bitwig_get_track',{track},false,s)).track;assert.equal(values.track.volumeDisplay,journal.volume.actual.volumeDisplay);
  values.clipBinding=ok(await call('bitwig_bind_note_clip',{track:{id:journal.owned.find(t=>t.name==='Bass').id},sceneIndex:0,cursor:'track'},true,s));
  values.notes=await call('bitwig_get_notes',{cursor:'track',channel:0},false,s);validateNotes(values.notes);assert.equal(values.notes.data.context,values.clipBinding.context);values.loopLength=await read('clip.getLoopLength',s);assert.equal(values.loopLength,16);
  values.positions={};for(const p of Object.keys(journal.before.positions))values.positions[p]=await read(p,s);assert.deepEqual(values.positions,journal.before.positions);
  values.parameterDisplaysVerified=true;values.localRasterPatternVerified=true;values.absoluteSixteenthPatternVerified=false;values.audiblyEvaluated=false;journal.independentValues=values;await save();
 }finally{journal.independentValueSession=await s.guard.close();await save();}
}
async function cleanup(){
 assert.equal(unknown,false,'Ungeklärte Wirkung: Bereinigung benötigt neue Zustandsdiagnose');journal.cleanup={startedAt:new Date().toISOString()};await save();
 const active=ok(await call('bitwig_get_scene_playback'));
 for(const original of journal.before.tracks.tracks)assert.ok(active.clips[original.id].every(slot=>flags.every(k=>slot[k]===false)),'Fremder Launcher aktiv');
 if(journal.launcher){const ownSlots=active.clips[journal.launcher.trackId];if(ownSlots?.[0]&&flags.some(k=>ownSlots[0][k]))ok(await call('bitwig_control_clip',{track:{id:journal.launcher.trackId},sceneIndex:0,action:'stop',expectedName:journal.launcher.slotName,confirm:true},true));}
 journal.cleanup.positions=await restoreTransport();
 if(await read('popupBrowser.exists')){assert.equal(journal.browser?.owned,true);assert.ok(journal.owned.some(t=>t.id===journal.browser.trackId));ok(await call('bitwig_list_devices',{track:{id:journal.browser.trackId}},true));assert.equal(await read('cursorTrack.channelId'),journal.browser.trackId);ok(await call('bitwig_api_invoke',{path:'popupBrowser',method:'cancel',confirm:true,verifyPath:'popupBrowser.exists',expected:false},true));journal.browser.owned=false;await save();}
 for(const saved of [...journal.owned].reverse()){
  if(!(await tracks()).tracks.some(t=>t.id===saved.id))continue;let t=await own(saved.name);assert.equal(t.mute,true);
  if(t.arm){ok(await call('bitwig_set_track_property',{track:{id:t.id},property:'arm',value:false,confirm:true},true));t=await own(saved.name);assert.equal(t.arm,false);}
  ok(await call('bitwig_delete_track',{trackId:t.id,expectedName:t.name,confirm:true},true));assert.ok(!(await tracks()).tracks.some(t=>t.id===saved.id));
 }
 const now=await tracks();assert.deepEqual(now.tracks.map(t=>t.id),journal.before.tracks.tracks.map(t=>t.id));
 for(const t of journal.before.tracks.tracks){const actual=now.tracks.find(a=>a.id===t.id);if(actual.arm!==t.arm){assert.equal(actual.arm,false);assert.equal(t.arm,true);ok(await call('bitwig_set_track_property',{track:{id:t.id},property:'arm',value:t.arm,confirm:true},true));}}
 for(const mode of ['editor','mixer']){const selection=ok(await call('bitwig_get_track_selection')),key=mode==='editor'?'editorTrackIds':'mixerTrackIds';
  if(JSON.stringify(selection[key])!==JSON.stringify(journal.before.selection[key])||mode==='editor'&&selection.primaryTrackId!==journal.before.selection.primaryTrackId){assert.equal(journal.before.selection[key].length,1);assert.ok(selection[key].length<=1);const id=journal.before.selection[key][0],t=[...now.tracks,now.master].find(t=>t.id===id);assert.ok(t);ok(await call('bitwig_select_track',{track:{id},expectedName:t.name,mode,confirm:true},true));}
 }
 journal.after=await baseline();await save();matchBaseline(journal.after,journal.before);journal.cleanup.baselineRestored=true;journal.cleanup.ownTracksAbsent=true;journal.cleanup.completedAt=new Date().toISOString();await save();
}
try{
 await scope();assert.equal(createHash('sha256').update(await readFile(release.extensionDestination)).digest('hex'),release.archiveSha256);await primary.client.connect(primary.transport);
 if(phase==='preflight'){
  const before=await baseline();assert.equal(before.root,native.positionPasses[0]['project.getRootTrackGroup.channelId']);assert.equal(before.positions['transport.isPlaying'],false);assert.equal(before.positions['transport.playPosition'],0);assert.equal(before.browser,false);assert.equal(inactive(before.launcher),true);
  assert.equal(before.tracks.count,3);assert.ok(!before.tracks.tracks.some(t=>['Bass','Kick'].includes(t.name)));assert.deepEqual(before.tracks.tracks.map(compact),native.tracks.tracks.map(compact));
  for(const p of stableTransport.filter(p=>/RecordEnabled|AutomationWriteEnabled|LoopEnabled/.test(p)))assert.equal(before.transport[p],false);assert.equal(before.transport['transport.timeSignature.numerator'],4);assert.equal(before.transport['transport.timeSignature.denominator'],4);
  for(const key of ['editorTrackIds','mixerTrackIds'])assert.equal(before.selection[key].length,1);
  const inventory=(await primary.client.listTools()).tools;assert.equal(inventory.length,72);
  journal={timestamp:new Date().toISOString(),status:'MUSIC_85_NATIVE_PREFLIGHT_PASS',buildId:release.buildId,extensionInstanceId:native.extensionInstanceId,before,actions:[],owned:[],toolSchemaSha256:createHash('sha256').update(JSON.stringify(inventory)).digest('hex'),fullGoalComplete:false,absoluteSixteenthPatternVerified:false,audiblyEvaluated:false};
  await writeFile(file,JSON.stringify(journal,null,2)+'\n',{flag:'wx'});
 }else if(phase==='run'||phase==='resume-browser'){
  if(phase==='run'){
   assert.equal(journal.status,'MUSIC_85_NATIVE_PREFLIGHT_PASS');assert.equal(journal.actions.length,0);assert.equal(journal.ownSessionTerminated,true);matchBaseline(await baseline(),journal.before);journal.status='MUSIC_85_NATIVE_STARTED';await save();
  }else{
   assert.ok(['MUSIC_85_NATIVE_STARTED','MUSIC_85_NATIVE_ACCEPTANCE_FAILED'].includes(journal.status));if(journal.failure){assert.equal(journal.failure.unknownExecution,false);assert.equal(journal.failure.code,'ERR_ASSERTION');}
   assert.ok([7,8].includes(journal.actions.length));assert.equal(journal.actions[6].name,'bitwig_browser_open');if(journal.actions.length===8)assert.equal(journal.actions[7].name,'bitwig_get_track');assert.ok(journal.actions.every(a=>a.result?.success===true&&a.result.executed!==null&&!a.result.executionUnknown&&!a.result.executionUncertain));
   const h=await scope();assert.equal(h.pendingCommands,0);assert.equal(h.state.pendingCommands,0);const now=await baseline();assert.equal(now.root,journal.before.root);assert.deepEqual(now.positions,journal.before.positions);assert.deepEqual(now.transport,journal.before.transport);
   assert.deepEqual([...now.tracks.tracks.map(t=>t.id)].sort(),[...journal.before.tracks.tracks.map(t=>t.id),...journal.owned.map(t=>t.id)].sort());
   for(const old of journal.before.tracks.tracks){const t=now.tracks.tracks.find(t=>t.id===old.id);assert.deepEqual({...compact(t),arm:old.arm},compact(old));assert.deepEqual(now.clips[old.id].items,journal.before.clips[old.id].items);}
   for(const name of ['Kick','Bass']){const t=await own(name);assert.equal(t.mute,true);assert.equal(typeof t.arm,'boolean');assert.equal(ok(await call('bitwig_list_devices',{track:{id:t.id}})).devices.length,0);}
   journal.priorFailures??=[];if(journal.failure)journal.priorFailures.push({...journal.failure,runFailure:journal.runFailure,cleanupFailure:journal.cleanupFailure,diagnosis:'Confirmed known driver guards: own track can be armed after native cursor.selectChannel; device inventory can focus Bass while our browser belongs to Kick. No recording enabled; restore explicit browser owner before continuation.'});delete journal.failure;delete journal.runFailure;delete journal.cleanupFailure;journal.status='MUSIC_85_NATIVE_RESUMED';
   journal.catalogueInterruption={ownDriverPid:45272,utcCreation:'2026-10-09T23:22:52.1031290Z',reason:'Avoid unnecessary full9327-entry catalogue scan after exact EQ+ index21 was already observed',allSevenWritesAcknowledged:true,interruptedCall:'bitwig_browser_search',interruptedCallReadOnly:true,oldSessionTerminationVerified:false,pendingBeforeResume:0,nativePendingBeforeResume:0,oldBrowserPages:journal.browser.pages,resumedAt:new Date().toISOString()};await save();
  }
  let failure;
  try{if(phase==='run'){await create('Kick','audio');await create('Bass','instrument');}await load('EQ+');await load('Compressor+');await musicValues();await clip();await playback();await independentValues();journal.valuesVerified=true;await save();}
  catch(error){failure=error;journal.runFailure={code:error.code??error.name,message:String(error.message).slice(0,500),unknownExecution:unknown};await save();}
  try{await cleanup();}catch(error){journal.cleanupFailure={code:error.code??error.name,message:String(error.message).slice(0,500),unknownExecution:unknown};await save();failure??=error;}
  if(failure)throw failure;journal.status='MUSIC_85_NATIVE_VALUES_AND_BASELINE_PASS';
 }else if(phase==='cleanup'){await cleanup();journal.status='MUSIC_85_NATIVE_CLEANUP_PASS';}
 else{assert.equal(journal.cleanup.baselineRestored,true);journal.finalIndependentBaseline=await baseline();matchBaseline(journal.finalIndependentBaseline,journal.before);journal.finalIndependentBaselineVerified=true;}
}catch(error){if(journal){journal.failure={code:error.code??error.name,message:String(error.message).slice(0,500),unknownExecution:unknown};journal.status='MUSIC_85_NATIVE_ACCEPTANCE_FAILED';}process.exitCode=1;}
finally{const closed=await primary.guard.close();if(journal){journal.sessions??=[];journal.sessions.push({phase,...closed,at:new Date().toISOString()});Object.assign(journal,closed);await save();}}
console.log(JSON.stringify({status:journal?.status,valuesVerified:journal?.valuesVerified??false,baselineRestored:journal?.cleanup?.baselineRestored??false,finalIndependentBaselineVerified:journal?.finalIndependentBaselineVerified??false,ownSessionTerminated:journal?.ownSessionTerminated,unresolvedRequests:journal?.unresolvedRequests,failure:journal?.failure,fullGoalComplete:false}));
