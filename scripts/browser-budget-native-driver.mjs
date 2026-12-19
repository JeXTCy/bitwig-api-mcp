import assert from 'node:assert/strict';
import {requireNativeCandidate,requireBrowserAcceptance} from './browser-budget-verification-core.mjs';

const fields=['id','name','type','volume','pan','mute','solo','arm'];
const plain=t=>Object.fromEntries(fields.map(k=>[k,t[k]]));
const selection=s=>Object.fromEntries(['primaryTrackId','editorTrackIds','mixerTrackIds'].map(k=>[k,s[k]]));
const good=r=>{assert.equal(r?.success,true,'Nativer Readback nicht erfolgreich');assert.equal(r.verified,true,'Nativer Readback nicht bestätigt');return r;};
const uncertain=r=>!r||r.executed===null||r.executionUnknown===true||r.executionUncertain===true||r.state==='EXECUTION_UNKNOWN';

// Each invocation performs one explicit stage. persist must durably finish
// BEFORE dispatch: a pending write is never replayed or silently reconciled.
export async function browserBudgetStage({stage,journal,release,candidate,health,call,persist,now=performance.now.bind(performance)}){
 const native=requireNativeCandidate(release,candidate,await health());
 assert.ok(['init','create','protect','open','search','names','cancel','delete','arms','selection','finish','diagnose'].includes(stage),'Unbekannte Abnahmestufe');
 const read=async path=>good(await call('bitwig_api_read',{path}));
 const list=async()=>good(await call('bitwig_list_tracks'));
 const selected=async()=>good(await call('bitwig_get_track_selection'));
 const get=async id=>{const r=good(await call('bitwig_get_track',{track:{id}}));assert.equal(r.track.id,id);return r.track;};
 const inspect=async path=>good(await call('bitwig_api_inspect',{path})).data;
 const transportPaths=['transport.isPlaying','transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled'];
 const assertTransport=async()=>{for(const path of transportPaths)assert.equal((await read(path)).value,false,'Transport/Aufnahme/Automation muss inaktiv bleiben');};
 const rootGuards=()=>[{path:'application.projectName',value:'New 1'},{path:'project.getRootTrackGroup.channelId',value:journal.projectRootId}];
 const save=async()=>{await persist(journal);};
 const write=async(key,name,args)=>{
  assert.ok(!Object.values(journal.writes).some(w=>w.status==='PENDING'||w.status==='UNKNOWN'),'Unbekannte Änderung: keine weitere Mutation');
  const old=journal.writes[key];if(old){assert.equal(old.status,'RECEIVED');return old.result;}
  const checkpoint={key,name,args,status:'PENDING'};journal.writes[key]=checkpoint;await save();
  let result;try{result=await call(name,args);}catch{checkpoint.status='UNKNOWN';await save();throw Error('UNKNOWN_WRITE_OUTCOME');}
  checkpoint.result=result;checkpoint.status=uncertain(result)?'UNKNOWN':'RECEIVED';await save();
  assert.equal(checkpoint.status,'RECEIVED','Ausführung unbekannt: nicht wiederholen');return result;
 };
 const invoke=async(key,path,method,args=[],guards=[],verify={})=>{
  const info=await inspect(path);assert.ok(info.methods.some(m=>m.name===method&&m.callable===true&&m.parameters.length===args.length),'Öffentliche Methode nicht verfügbar');
  const result=await write(key,'bitwig_api_invoke',{path,method,args,context:info.context,confirm:true,preconditions:[...rootGuards(),...guards],...verify});
  assert.equal(result.executed,true,'Befehl nicht nachweislich ausgeführt');return result;
 };
 const set=async(key,id,property,value,expected)=>{
  const track=await get(id),path=track.handle+'.'+property,current=await read(path);
  if(expected){assert.equal(current.value,expected.value,'Vorwert inzwischen geändert');assert.equal(current.observedRevision,expected.observedRevision,'Beobachtung inzwischen geändert');}
  if(current.value===value){if(journal.writes[key])assert.equal(journal.writes[key].status,'RECEIVED');return;}
  const result=await write(key,'bitwig_api_set_value',{path,value,expectedCurrent:current.value,expectedExtensionInstanceId:native.extensionInstanceId,preconditions:[...rootGuards(),{path:track.handle+'.channelId',value:id},{path:track.handle+'.exists',value:true},{path:track.handle+'.name',value:track.name},{path,value:current.value,observedRevision:current.observedRevision}]});
  good(result);assert.equal((await read(path)).value,value);assert.equal((await get(id))[property],value);
 };
 if(stage==='init'){
  assert.equal(journal,null,'Vorhandenes Journal nicht überschreiben');assert.equal((await read('application.projectName')).value,'New 1');await assertTransport();assert.equal((await read('popupBrowser.exists')).value,false,'Vorhandenen Browser nicht übernehmen');
  const baseline=await list(),baselineSelection=await selected();assert.ok(!baseline.tracks.some(t=>['Kick','Bass'].includes(t.name)),'Testnamen bereits vorhanden');
  assert.equal(baselineSelection.editorTrackIds.length,1);assert.equal(baselineSelection.mixerTrackIds.length,1);assert.ok(baseline.tracks.some(t=>t.id===baselineSelection.primaryTrackId));
  journal={schemaVersion:1,buildId:native.buildId,extensionInstanceId:native.extensionInstanceId,project:'New 1',projectRootId:(await read('project.getRootTrackGroup.channelId')).value,baseline,baselineSelection,baselineTransport:{playing:false,position:(await read('transport.playPosition')).value},writes:{},searches:[],independentNameChecks:[],sessions:[],phase:'INITIALIZED'};await save();return journal;
 }
 assert.ok(journal,'Journal fehlt');assert.equal(journal.buildId,native.buildId);assert.equal(journal.extensionInstanceId,native.extensionInstanceId,'Native Instanz geändert');assert.equal((await read('project.getRootTrackGroup.channelId')).value,journal.projectRootId,'Projektwurzel geändert');assert.equal((await read('application.projectName')).value,journal.project);await assertTransport();
 if(stage==='diagnose')return {journal,tracks:await list(),selection:await selected(),browser:await read('popupBrowser.exists')};
 assert.ok(journal.sessions.every(s=>s.unresolvedRequests===0&&s.ownSessionTerminated===true),'Frühere Sitzung ungeklärt: nur Diagnose erlaubt');
 assert.ok(!Object.values(journal.writes).some(w=>['PENDING','UNKNOWN'].includes(w.status)),'Unbekannte Änderung: nur Diagnose erlaubt');assert.notEqual(journal.phase,'COMPLETE','Abnahme bereits geschlossen');
 if(stage==='create'){
  assert.equal(journal.phase,'INITIALIZED');const before=await list();if(!journal.writes.create)assert.deepEqual(before.tracks.map(plain),journal.baseline.tracks.map(plain));
  await invoke('create','application','createAudioTrack',[-1],[{path:'tracks.itemCount',value:journal.baseline.bankItemCount}]);
  const after=await list(),added=after.tracks.filter(t=>!journal.baseline.tracks.some(b=>b.id===t.id));assert.equal(added.length,1,'Neue Track-ID nicht eindeutig');assert.equal(after.count,journal.baseline.count+1);assert.equal(added[0].type,'Audio');
  journal.ownedTrackId=added[0].id;journal.postCreateArms=[];
  for(const old of journal.baseline.tracks){const actual=after.tracks.find(t=>t.id===old.id);assert.ok(actual);assert.deepEqual({...plain(actual),arm:old.arm},plain(old));assert.ok(actual.arm===old.arm||old.arm===true&&actual.arm===false,'Nicht erklärbare Arm-Änderung');const t=await get(old.id),arm=await read(t.handle+'.arm');assert.equal(arm.value,actual.arm);journal.postCreateArms.push({id:old.id,desired:old.arm,...arm});}
  assert.deepEqual(plain(after.master),plain(journal.baseline.master));journal.phase='CREATED';await save();
 }else if(stage==='protect'){
  assert.equal(journal.phase,'CREATED');for(const [key,value]of [['name','Kick'],['mute',true],['arm',false]])await set('protect-'+key,journal.ownedTrackId,key,value);
  const t=await get(journal.ownedTrackId);assert.equal(t.name,'Kick');assert.equal(t.mute,true);assert.equal(t.arm,false);journal.phase='PROTECTED';await save();
 }else if(stage==='open'){
  assert.equal(journal.phase,'PROTECTED');if(!journal.writes.open)assert.equal((await read('popupBrowser.exists')).value,false);
  good(await write('open','bitwig_browser_open',{track:{id:journal.ownedTrackId}}));const browser=await read('popupBrowser.exists');assert.equal(browser.value,true);assert.equal((await read('cursorTrack.channelId')).value,journal.ownedTrackId);
  journal.browserRevision=browser.observedRevision;journal.phase='BROWSER_OPEN';await save();
 }else if(stage==='search'||stage==='names'){
  assert.ok(['BROWSER_OPEN','SEARCHING','SEARCHED'].includes(journal.phase));await requireOwnedBrowser();
  if(stage==='search'){
   assert.notEqual(journal.phase,'SEARCHED');const offset=journal.searches.length?journal.searches.at(-1).result.inspectedRange.endExclusive:0,args={query:'',offset,limit:1024-offset};assert.ok(args.limit>0);
   const started=now(),result=good(await call('bitwig_browser_search',args)),duration=now()-started;
   // Store even malformed replies for diagnosis; no fake completion or retry.
   journal.searches.push({arguments:args,clientDurationMs:duration,result});await save();
   assert.equal(result.requestedRange.offset,offset);assert.equal(result.requestedRange.limit,args.limit);assert.equal(result.inspectedRange.offset,offset);assert.equal(result.inspectedRange.endExclusive,offset+result.scannedEntries);assert.ok(result.scannedEntries>0);assert.equal(result.unavailableEntries,0);assert.equal(result.namesRead,result.scannedEntries);assert.equal(result.results.length,result.scannedEntries);
   if(journal.searches.length>1)assert.equal(result.totalEntries,journal.searches[0].result.totalEntries);assert.ok(Number.isSafeInteger(result.totalEntries)&&result.totalEntries>=0);assert.ok(result.inspectedRange.endExclusive<=Math.min(1024,result.totalEntries));
   result.results.forEach((r,i)=>{assert.equal(r.index,offset+i);assert.equal(typeof r.name,'string');});assert.equal(result.nextOffset,result.inspectedRange.endExclusive<result.totalEntries?result.inspectedRange.endExclusive:null);
   journal.phase=result.inspectedRange.endExclusive===Math.min(1024,result.totalEntries)?'SEARCHED':'SEARCHING';await save();
  }else{
   assert.equal(journal.phase,'SEARCHED');const names=journal.searches.flatMap(s=>s.result.results);assert.ok(names.length>=2);
   for(const entry of [names[0],names.at(-1)]){if(journal.independentNameChecks.some(c=>c.index===entry.index))continue;const result=good(await call('bitwig_browser_search',{query:'',offset:entry.index,limit:1}));journal.independentNameChecks.push({...entry,result});await save();assert.deepEqual(result.results,[entry]);assert.equal(result.totalEntries,journal.searches[0].result.totalEntries);}
   journal.namesChecked=true;await save();
  }
 }else if(stage==='cancel'){
  assert.ok(['BROWSER_OPEN','SEARCHING','SEARCHED'].includes(journal.phase),'Kein eigener Browser zu schließen');if(!journal.writes.cancel)await requireOwnedBrowser();
  await invoke('cancel','popupBrowser','cancel',[],[{path:'cursorTrack.channelId',value:journal.ownedTrackId},{path:'popupBrowser.exists',value:true}],{verifyPath:'popupBrowser.exists',expected:false});assert.equal((await read('popupBrowser.exists')).value,false);journal.browserClosed=true;journal.phase='BROWSER_CLOSED';await save();
 }else if(stage==='delete'){
  assert.equal(journal.phase,'BROWSER_CLOSED');assert.equal((await read('popupBrowser.exists')).value,false);
  if(!journal.writes.delete){
   const t=await get(journal.ownedTrackId);assert.equal(t.name,'Kick');assert.equal(t.type,'Audio');assert.equal(t.mute,true);assert.equal(t.arm,false);
   const devices=good(await call('bitwig_list_devices',{track:{id:t.id}}));assert.equal(devices.count,0);assert.equal(devices.devices.length,0);
   let offset=0,total;const pages=[];do{const p=good(await call('bitwig_list_clips',{track:{id:t.id},offset,limit:128}));assert.equal(p.trackId,t.id);assert.equal(p.offset,offset);if(total===undefined)total=p.totalItems;assert.equal(p.totalItems,total);assert.ok(Number.isSafeInteger(total)&&total>=0&&total<=4096,'Abnahme-Sicherheitslimit; keine globale API-Grenze');assert.equal(p.returned,p.items.length);assert.equal(p.items.length,Math.min(128,total-offset));
    p.items.forEach((slot,i)=>{assert.equal(slot.sceneIndex,offset+i);for(const flag of ['hasContent','isPlaying','isRecording','isPlaybackQueued','isRecordingQueued','isStopQueued'])assert.equal(slot[flag],false,'Fremder Inhalt oder aktiver Slot: nicht löschen');});pages.push(p);offset+=p.returned;
   }while(offset<total);journal.cleanupSlotPages=pages;await save();
   // The invoke schema allows at most32 guards. Refuse larger native cleanup
   // scopes instead of claiming an atomic cross-page empty-content proof.
   assert.ok(total<=16,'Mehr als16 Slots: Bereinigung gesondert prüfen');
   const fresh=await get(t.id),slotGuards=pages.flatMap(p=>p.items.map(slot=>({path:fresh.handle+'.clipLauncherSlotBank.'+slot.sceneIndex+'.hasContent',value:false})));
   await invoke('delete',fresh.handle,'deleteObject',[],[{path:fresh.handle+'.channelId',value:t.id},{path:fresh.handle+'.name',value:'Kick'},{path:fresh.handle+'.exists',value:true},{path:fresh.handle+'.mute',value:true},{path:fresh.handle+'.arm',value:false},{path:'cursorTrack.channelId',value:t.id},{path:'devices.itemCount',value:0},{path:fresh.handle+'.clipLauncherSlotBank.itemCount',value:total},...transportPaths.map(path=>({path,value:false})),...slotGuards]);
  }
  const after=await list();assert.ok(!after.tracks.some(t=>t.id===journal.ownedTrackId));assert.equal(after.count,journal.baseline.count);assert.deepEqual(after.tracks.map(t=>t.id),journal.baseline.tracks.map(t=>t.id));journal.ownedTrackRemoved=true;journal.postDeleteSelection=await selected();journal.phase='DELETED';await save();
 }else if(stage==='arms'){
  assert.equal(journal.phase,'DELETED');for(const p of journal.postCreateArms){const t=await get(p.id);if(t.arm===p.desired)continue;await set('restore-arm-'+p.id,p.id,'arm',p.desired,p);}journal.phase='ARMS_RESTORED';await save();
 }else if(stage==='selection'){
  assert.equal(journal.phase,'ARMS_RESTORED');let expected=journal.restoreSelection??journal.postDeleteSelection;
  for(const mode of ['mixer','editor']){
   const actual=await selected();assert.deepEqual(selection(actual),selection(expected),'Auswahl inzwischen fremd geändert');const wanted=journal.baselineSelection[mode+'TrackIds'][0];
   if(actual[mode+'TrackIds'].length===1&&actual[mode+'TrackIds'][0]===wanted)continue;
   assert.ok(actual.editorTrackIds.length<=1&&actual.mixerTrackIds.length<=1,'Mehrfachauswahl nicht überschreiben');const t=await get(wanted),primary=await read('selectedTrack.channelId');assert.equal(primary.value,actual.primaryTrackId);
   await invoke('restore-selection-'+mode,t.handle,mode==='editor'?'selectInEditor':'selectInMixer',[],[{path:t.handle+'.channelId',value:wanted},{path:t.handle+'.name',value:t.name},{path:'selectedTrack.channelId',value:actual.primaryTrackId}]);
   expected=await selected();assert.deepEqual(expected[mode+'TrackIds'],[wanted]);journal.restoreSelection=expected;await save();
  }assert.deepEqual(selection(await selected()),selection(journal.baselineSelection));journal.phase='SELECTION_RESTORED';await save();
 }else if(stage==='finish'){
  assert.equal(journal.phase,'SELECTION_RESTORED');const actual=await list();assert.deepEqual(actual.tracks.map(plain),journal.baseline.tracks.map(plain));assert.deepEqual(plain(actual.master),plain(journal.baseline.master));assert.deepEqual(selection(await selected()),selection(journal.baselineSelection));assert.equal((await read('transport.playPosition')).value,journal.baselineTransport.position);assert.equal((await read('popupBrowser.exists')).value,false);assert.ok(!actual.tracks.some(t=>t.id===journal.ownedTrackId));
  journal.baselineRestored=true;const proof={...journal,status:'BROWSER_BUDGET_CURRENT_NATIVE_BROWSER_BUDGET_SCOPE_PASS'};requireBrowserAcceptance(proof,journal.buildId,journal.extensionInstanceId);journal.phase='COMPLETE';await save();
 }
 return journal;
 async function requireOwnedBrowser(){const browser=await read('popupBrowser.exists');assert.equal(browser.value,true);assert.equal(browser.observedRevision,journal.browserRevision,'Browser inzwischen geschlossen/neu geöffnet');assert.equal((await read('cursorTrack.channelId')).value,journal.ownedTrackId,'Browserfokus fremd geändert');}
}
