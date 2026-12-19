import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const file='docs/BATCHED_NATIVE_ACCEPTANCE.json',phase=process.argv[2]??'preflight';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const release=await json('docs/CURRENT_RELEASE.json');
assert.equal(release.buildId,'e5d2490875f79dcc1d36a629ae495b2cda83c8b8cdd17be9cac5adcd5ef3f705');
const {ownedSession}=await import(pathToFileURL(release.releaseDirectory+'/scripts/owned-session.mjs'));
const {createQuietHealthReader}=await import(pathToFileURL(release.releaseDirectory+'/scripts/quiet-health.mjs'));
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{};
let j=phase==='preflight'?{timestamp:new Date().toISOString(),buildId:release.buildId,actions:[],owned:[],phases:{},unknownExecution:false,fullGoalComplete:false}:await json(file);
if(phase==='preflight')await writeFile(file,JSON.stringify(j,null,2)+'\n',{flag:'wx'});
const save=()=>writeFile(file,JSON.stringify(j,null,2)+'\n');
const client=new Client({name:'owned-batched-native-'+phase,version:'1'}),transport=new StreamableHTTPClientTransport(new URL(release.endpoint),{requestInit:{headers}}),owned=ownedSession(client,transport);
const ok=r=>{assert.equal(r?.success,true,r?.error?.code??r?.state);assert.equal(r.verified,true);return r;};
const quiet=createQuietHealthReader({read:async()=>{const response=await fetch('http://127.0.0.1:8875/health',{headers,signal:AbortSignal.timeout(5000)});assert.equal(response.status,200);return response.json();}});
async function health(){const h=await quiet.health();assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,release.buildId);assert.equal(h.state.projectName,'Bitwig API MCP Integration');if(j.instance&&!phase.startsWith('rebind-native'))assert.equal(h.state.extensionInstanceId,j.instance);return h;}
async function call(name,args={},mutation=false){
 await health();
 if(mutation){assert.equal(j.unknownExecution,false,'UNKNOWN blocks writes');const root=ok((await owned.client.callTool({name:'bitwig_api_read',arguments:{path:'project.getRootTrackGroup.channelId'}})).structuredContent);assert.equal(root.value,j.before.root);}
 const action={name,args,mutation,submittedAt:new Date().toISOString()};j.actions.push(action);await save();
 let r;try{const raw=await owned.client.callTool({name,arguments:args},undefined,{timeout:120000});r=raw.structuredContent??JSON.parse(raw.content.find(c=>c.type==='text').text);}
 catch{action.responseLost=true;j.unknownExecution=true;await save();throw new Error('MCP_RESPONSE_LOST');}
 action.result=r;action.completedAt=new Date().toISOString();if(r?.executed===null||r?.executionUnknown===true||r?.executionUncertain===true||r?.state==='EXECUTION_UNKNOWN')j.unknownExecution=true;await save();return r;
}
const read=async path=>ok(await call('bitwig_api_read',{path})).value;
const tracks=async()=>ok(await call('bitwig_list_tracks'));
async function baseline(){const list=await tracks(),values={};for(const path of ['transport.isPlaying','transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled','transport.isMetronomeEnabled','transport.getPosition','transport.tempo','application.panelLayout','popupBrowser.exists'])values[path]=await read(path);return {root:await read('project.getRootTrackGroup.channelId'),project:await read('application.projectName'),tracks:list,selection:ok(await call('bitwig_get_track_selection')),scenes:ok(await call('bitwig_list_scenes')),values};}
async function own(name){const saved=j.owned.find(t=>t.name===name);assert.ok(saved);const t=(await tracks()).tracks.find(t=>t.id===saved.id);assert.ok(t);assert.equal(t.name,name);assert.ok(!j.before.tracks.tracks.some(b=>b.id===t.id));return t;}
try{
 await client.connect(transport);const h=await health();
 assert.ok(!j.phases[phase],'Phase already started: inspect journal instead of repeating');j.phases[phase]={startedAt:new Date().toISOString()};await save();
 if(phase.startsWith('rebind-native')){
  if(j.unknownExecution){const unknown=j.actions.filter(a=>a.result?.executionUnknown===true);assert.ok(unknown.every(a=>!a.mutation&&['bitwig_browser_control','bitwig_get_scene_playback'].includes(a.name)));assert.equal(h.pendingCommands,0);assert.equal(h.state.pendingCommands,0);j.readOnlyUnknownResolutions??=[];j.readOnlyUnknownResolutions.push({at:new Date().toISOString(),requestIds:unknown.map(a=>a.result.requestId),meaning:'Content writes absent in these state/inventory handlers; read/paging scope remains unverified and receipts/sessions preserved. New instance scope independently established.'});j.unknownExecution=false;}
  const previous=j.instance;j.instance=h.state.extensionInstanceId;j.instances??=[previous];j.instances.push(j.instance);j.rebind={previous,current:j.instance,at:new Date().toISOString(),readOnly:true};await save();
  assert.equal(await read('project.getRootTrackGroup.channelId'),j.before.root);assert.equal(await read('transport.isPlaying'),false);const list=await tracks();for(const t of [...j.before.tracks.tracks,...j.owned]){const current=list.tracks.find(c=>c.id===t.id);assert.ok(current);assert.equal(current.name,t.name);}j.rebind.browserOpen=await read('popupBrowser.exists');j.rebind.cursorTrackId=await read('cursorTrack.channelId');
 }else if(phase==='preflight'){
  j.instance=h.state.extensionInstanceId;j.tools=(await client.listTools()).tools;j.resources=(await client.listResources()).resources;assert.equal(j.tools.length,76);assert.equal(j.resources.length,2);
  j.before=await baseline();assert.equal(j.before.values['transport.isPlaying'],false);assert.equal(j.before.values['transport.isArrangerRecordEnabled'],false);assert.equal(j.before.values['popupBrowser.exists'],false);
  j.capabilities=await call('bitwig_get_capabilities',{limit:1,bindings:{prefix:'transport',limit:2}});assert.equal(j.capabilities.success,true);assert.equal(j.capabilities.bitwigConnected,true);assert.equal(j.capabilities.inventoryVerifiedFromLocalDocumentation,true);
 }else if(phase==='confirm-preflight'){
  assert.ok(j.before);const c=j.actions.findLast(a=>a.name==='bitwig_get_capabilities').result;assert.equal(c.success,true);assert.equal(c.bitwigConnected,true);assert.equal(c.inventoryVerifiedFromLocalDocumentation,true);j.capabilities=c;
  assert.equal(await read('project.getRootTrackGroup.channelId'),j.before.root);assert.equal(await read('transport.isPlaying'),false);assert.equal(await read('popupBrowser.exists'),false);
  j.phases.preflight.status='PASS_AFTER_HARNESS_CORRECTION';
 }else if(phase==='create'){
  assert.equal(j.before.values['transport.isPlaying'],false);const initial=await tracks();assert.deepEqual(initial.tracks.map(t=>t.id),j.before.tracks.tracks.map(t=>t.id));
  for(const [name,type] of [['MCP Integration Kick','instrument'],['MCP Integration Bass','instrument']]){
   assert.ok(!j.owned.some(t=>t.name===name));const before=await tracks();const r=await call('bitwig_create_track',{type,name,position:-1,confirm:true},true);const after=await tracks();const added=after.tracks.filter(t=>!before.tracks.some(b=>b.id===t.id));assert.equal(added.length,1);assert.equal(added[0].name,name);j.owned.push({id:added[0].id,name,type:added[0].type});await save();ok(r);
   for(const [property,value] of [['mute',true],['arm',false]])ok(await call('bitwig_set_track_property',{track:{id:added[0].id},property,value,confirm:true},true));const t=await own(name);assert.equal(t.mute,true);assert.equal(t.arm,false);
  }
 }else if(phase==='effects'){
  const t=await own('MCP Integration FX'),track={id:t.id};assert.equal(t.mute,true);assert.equal(await read('transport.isArrangerAutomationWriteEnabled'),false);assert.equal(await read('transport.isClipLauncherAutomationWriteEnabled'),false);j.effects=[];
  for(const [device,id,value,extra] of [['EQ+','CONTENTS/TYPE1',1/14,{}],['EQ+','CONTENTS/FREQ1','30 Hz',{resolveNatural:true}],['Compressor','CONTENTS/THRESHOLD','-12 dB',{resolveNatural:true}],['Compressor','CONTENTS/RATIO','4:1',{resolveNatural:true}]]){
   const args={track,device:{name:device,nameMatch:'exact'},parameter:{id}},before=ok(await call('bitwig_get_parameter',args));const result=await call('bitwig_set_parameter',{...args,value,confirm:true,...extra},true);const after=ok(await call('bitwig_get_parameter',args));j.effects.push({device,id,value,before,result,after});await save();ok(result);const display=after.parameter.display;
   if(id==='CONTENTS/TYPE1')assert.match(display,/low.?cut|high.?pass/i);else if(id==='CONTENTS/FREQ1')assert.match(display,/^30(?:[.,]0+)?\s*Hz$/i);else if(id==='CONTENTS/THRESHOLD')assert.match(display,/^-12(?:[.,]0+)?\s*dB$/i);else assert.match(display,/^4(?:[.,]0+)?\s*:\s*1$/);
   console.log(JSON.stringify({device,id,display,status:'PASS'}));
  }
 }else if(phase==='notes-create'){
  const t=await own('MCP Integration Bass'),track={id:t.id};assert.equal(t.mute,true);assert.equal(await read('popupBrowser.exists'),false);
  const slots=ok(await call('bitwig_list_clips',{track}));assert.equal(slots.items.find(s=>s.sceneIndex===0)?.hasContent,false);
  ok(await call('bitwig_create_note_clip',{track,sceneIndex:0,lengthBeats:4,confirm:true},true));const b=ok(await call('bitwig_bind_note_clip',{track,sceneIndex:0,cursor:'track'},true));
  const notes=[0,4,8,12].map((step,i)=>({channel:0,step,pitch:48+i,velocity:100,duration:0.2})),cells=notes.map(({step,pitch})=>({step,pitch}));const before=ok(await call('bitwig_get_notes',{cursor:'track',cells}));assert.equal(before.data.notes.length,0);
  ok(await call('bitwig_set_notes',{cursor:'track',context:b.context,notes,confirm:true},true));const after=ok(await call('bitwig_get_notes',{cursor:'track',cells}));assert.equal(after.data.notes.length,4);for(const n of notes){const a=after.data.notes.find(x=>x.step===n.step&&x.pitch===n.pitch);assert.ok(a);assert.ok(Math.abs(a.velocity-100/127)<1e-5);assert.ok(Math.abs(a.duration-0.2)<1e-5);}j.notes={trackId:t.id,cells,created:after,context:after.context??b.context,steps:[]};
 }else if(phase==='launcher-own-slot'){
  const t=await own('MCP Integration Bass'),track={id:t.id};assert.equal(t.mute,true);for(const path of ['transport.isPlaying','transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled'])assert.equal(await read(path),false);
  for(const ownTrack of j.owned)ok(await call('bitwig_set_track_property',{track:{id:ownTrack.id},property:'arm',value:false,confirm:true},true));
  const before=ok(await call('bitwig_list_clips',{track})),slot=before.items.find(x=>x.sceneIndex===0);assert.equal(slot.hasContent,true);assert.equal(slot.isPlaying,false);j.launcherOwn={before};await save();
  const result=await call('bitwig_launch_clip',{track,sceneIndex:0},true);const actual=ok(await call('bitwig_list_clips',{track}));j.launcherOwn.result=result;j.launcherOwn.actual=actual;await save();ok(result);assert.equal(actual.items.find(x=>x.sceneIndex===0).isPlaying,true);
  ok(await call('bitwig_control_clip',{track,sceneIndex:0,action:'stop',expectedName:slot.name,confirm:true},true));const stopped=ok(await call('bitwig_list_clips',{track}));assert.equal(stopped.items.find(x=>x.sceneIndex===0).isPlaying,false);j.launcherOwn.stopped=stopped;
  if(await read('transport.isPlaying'))ok(await call('bitwig_transport',{action:'stop'},true));ok(await call('bitwig_transport',{action:'position',value:0},true));assert.equal(await read('transport.playPosition'),0);assert.equal(await read('transport.isPlaying'),false);j.launcherOwn.restored=true;
 }else if(phase==='quit-own-app-for-common-switch'){
  assert.equal(await read('project.isModified'),false);assert.equal(await read('transport.isPlaying'),false);assert.equal(await read('popupBrowser.exists'),false);assert.equal(await read('application.projectName'),j.before.project);
  const protection=await json('docs/BATCHED_UNSAVED_PROJECT_PRESERVATION.json');assert.equal(protection.stage,'OTHER_TAB_HANDLED_BY_USER_NO_AGENT_SAVE_FILE_VERIFIED');const actions=await call('bitwig_list_actions');assert.ok(actions.data.some(a=>a.id==='Quit'));
  j.commonSwitchQuit=await call('bitwig_invoke_action',{actionId:'Quit',confirm:true,preconditions:[{path:'project.getRootTrackGroup.channelId',value:j.before.root},{path:'application.projectName',value:j.before.project},{path:'project.isModified',value:false},{path:'transport.isPlaying',value:false},{path:'popupBrowser.exists',value:false}]},true);assert.equal(j.commonSwitchQuit.executed,true);
 }else if(phase==='restore-after-app-restart'){
  assert.equal(await read('transport.isPlaying'),false);assert.equal(await read('popupBrowser.exists'),false);j.restartRestore={positionBefore:await read('transport.playPosition')};
  ok(await call('bitwig_transport',{action:'position',value:0},true));assert.equal(await read('transport.playPosition'),0);j.restartRestore.positionAfter=0;
 }else if(phase==='groove-reset'){
  assert.equal(await read('transport.isPlaying'),false);assert.equal(await read('transport.isArrangerAutomationWriteEnabled'),false);assert.equal(await read('transport.isClipLauncherAutomationWriteEnabled'),false);
  const path='groove.getShuffleAmount';let state=ok(await call('bitwig_parameter_reset',{request:{action:'state',path}})).data;assert.equal(state.hasAutomation,false);assert.equal(state.resetSupportedInBinding,true);const initial=state.normalized;j.grooveReset={before:state};await save();
  const changed=initial>0.5?0.25:0.75;const getter=ok(await call('bitwig_api_read',{path}));j.grooveReset.write=ok(await call('bitwig_api_set_value',{path,value:changed,expectedCurrent:initial,context:getter.context,expectedExtensionInstanceId:j.instance,preconditions:[{path:'project.getRootTrackGroup.channelId',value:j.before.root},{path:'transport.isPlaying',value:false}]},true));assert.ok(Math.abs(await read(path)-changed)<1e-5);
  state=ok(await call('bitwig_parameter_reset',{request:{action:'state',path}})).data;const result=await call('bitwig_parameter_reset',{request:{action:'reset',path,context:state.context,expectedName:state.parameterName,expectedCurrent:state.normalized,expectedRevision:state.observedRevision,confirm:true}},true);j.grooveReset.withoutDefaultExpectation=result;await save();assert.equal(result.executed,true);assert.equal(result.valueReadbackVerified,true);assert.equal(result.success,false);assert.equal(result.verified,false);assert.equal(result.defaultKnown,false);assert.equal(result.defaultIdentityVerified,false);
  const actual=await read(path);j.grooveReset.observedResetValue=actual;if(Math.abs(actual-initial)>1e-5){const restore=ok(await call('bitwig_api_read',{path}));j.grooveReset.restore=ok(await call('bitwig_api_set_value',{path,value:initial,expectedCurrent:actual,context:restore.context,expectedExtensionInstanceId:j.instance,preconditions:[{path:'project.getRootTrackGroup.channelId',value:j.before.root},{path:'transport.isPlaying',value:false}]},true));}
  assert.ok(Math.abs(await read(path)-initial)<1e-5);j.grooveReset.restored=true;console.log(JSON.stringify({before:initial,changed,resetActual:actual,defaultIdentityVerified:false,restored:true}));
 }else if(phase==='pressure-independent-cursor-diagnosis'){
  assert.equal(await read('transport.isPlaying'),false);const t=await own('MCP Integration Bass');assert.equal(t.mute,true);const cells=[j.notes.cells[0]];
  const b=ok(await call('bitwig_bind_note_clip',{track:{id:t.id},sceneIndex:0,cursor:'track'},true));const before=ok(await call('bitwig_get_notes',{cursor:'track',cells})).data.notes[0];assert.equal(before.pressure,0);
  const expectedCurrent=Object.fromEntries(Object.entries(before).filter(([k,v])=>!['requestedCell','gainNative','channel','step','pitch','state','selected'].includes(k)&&['number','boolean','string'].includes(typeof v)));
  j.pressureIndependent={before,requested:0.45,result:await call('bitwig_edit_notes',{cursor:'track',context:b.context,confirm:true,notes:[{channel:0,step:before.step,pitch:before.pitch,expectedCurrent,changes:{pressure:0.45}}]},true)};await save();ok(j.pressureIndependent.result);
  j.pressureIndependent.trackBefore=ok(await call('bitwig_get_notes',{cursor:'track',cells})).data.notes[0];
  j.pressureIndependent.selectionBinding=ok(await call('bitwig_bind_note_clip',{track:{id:t.id},sceneIndex:0,cursor:'selection'},true));j.pressureIndependent.selection=ok(await call('bitwig_get_notes',{cursor:'selection',cells})).data.notes[0];j.pressureIndependent.trackAfter=ok(await call('bitwig_get_notes',{cursor:'track',cells})).data.notes[0];await save();
  j.pressureIndependent.independentCursorValueMatches=Math.abs(j.pressureIndependent.selection.pressure-0.45)<1e-5;j.pressureIndependent.absoluteClipIdentityVerified=false;console.log(JSON.stringify({requested:0.45,trackBefore:j.pressureIndependent.trackBefore.pressure,selection:j.pressureIndependent.selection.pressure,trackAfter:j.pressureIndependent.trackAfter.pressure,independentCursorValueMatches:j.pressureIndependent.independentCursorValueMatches}));
 }else if(phase==='pressure-rebind-diagnosis'){
  assert.equal(await read('transport.isPlaying'),false);const t=await own('MCP Integration Bass');assert.equal(t.mute,true);
  const b=ok(await call('bitwig_bind_note_clip',{track:{id:t.id},sceneIndex:0,cursor:'track'},true));const cells=[j.notes.cells[0]],before=ok(await call('bitwig_get_notes',{cursor:'track',cells})).data.notes[0];assert.equal(before.pressure,0);
  const expectedCurrent=Object.fromEntries(Object.entries(before).filter(([k,v])=>!['requestedCell','gainNative','channel','step','pitch','state','selected'].includes(k)&&['number','boolean','string'].includes(typeof v)));
  j.pressureRebind={before,requested:0.6,result:await call('bitwig_edit_notes',{cursor:'track',context:b.context,confirm:true,notes:[{channel:0,step:before.step,pitch:before.pitch,expectedCurrent,changes:{pressure:0.6}}]},true)};await save();ok(j.pressureRebind.result);
  j.pressureRebind.immediate=ok(await call('bitwig_get_notes',{cursor:'track',cells})).data.notes[0];await save();await new Promise(resolve=>setTimeout(resolve,1500));j.pressureRebind.delayed=ok(await call('bitwig_get_notes',{cursor:'track',cells})).data.notes[0];await save();
  ok(await call('bitwig_list_devices',{track:{id:j.owned.find(t=>t.name==='MCP Integration FX').id}},true));j.pressureRebind.rebinding=ok(await call('bitwig_bind_note_clip',{track:{id:t.id},sceneIndex:0,cursor:'track'},true));j.pressureRebind.afterNavigation=ok(await call('bitwig_get_notes',{cursor:'track',cells})).data.notes[0];await save();
  j.pressureRebind.persistenceVerified=Math.abs(j.pressureRebind.afterNavigation.pressure-0.6)<1e-5;
  for(const key of Object.keys(expectedCurrent))if(key!=='pressure')assert.ok(typeof before[key]==='number'?Math.abs(j.pressureRebind.afterNavigation[key]-before[key])<1e-5:j.pressureRebind.afterNavigation[key]===before[key],`Navigation changed note field ${key}`);
  console.log(JSON.stringify({pressureBefore:before.pressure,immediate:j.pressureRebind.immediate.pressure,delayed:j.pressureRebind.delayed.pressure,afterNavigation:j.pressureRebind.afterNavigation.pressure,persistenceVerified:j.pressureRebind.persistenceVerified}));
 }else if(phase==='persist-before-close'){
  assert.equal(await read('project.isModified'),false);assert.equal(await read('transport.isPlaying'),false);assert.equal(await read('popupBrowser.exists'),false);
  const t=await own('MCP Integration Bass');const binding=ok(await call('bitwig_bind_note_clip',{track:{id:t.id},sceneIndex:0,cursor:'track'},true));j.persistence={before:{binding,notes:ok(await call('bitwig_get_notes',{cursor:'track',cells:j.notes.cells})),devices:{}}};
  for(const device of ['EQ+','Compressor'])j.persistence.before.devices[device]=ok(await call('bitwig_list_device_parameters',{track:{id:j.owned.find(t=>t.name==='MCP Integration FX').id},device:{name:device,nameMatch:'exact'}}));
  assert.equal(await read('project.isModified'),false);
 }else if(phase==='persist-after-reopen'||phase==='persist-after-reopen-after-restart'){
  assert.equal(j.phases['close-own-project']?.status,'PASS');assert.ok(j.persistence.before);assert.equal(await read('project.isModified'),false);assert.equal(await read('transport.isPlaying'),false);assert.equal(await read('popupBrowser.exists'),false);
  const t=await own('MCP Integration Bass');const binding=ok(await call('bitwig_bind_note_clip',{track:{id:t.id},sceneIndex:0,cursor:'track'},true));
  j.persistence.after={binding,notes:ok(await call('bitwig_get_notes',{cursor:'track',cells:j.notes.cells})),devices:{}};await save();
  const fields=['channel','step','pitch','state','velocity','releaseVelocity','velocitySpread','duration','pan','timbre','pressure','gain','transpose','muted','chance','chanceEnabled','occurrence','occurrenceEnabled','recurrenceLength','recurrenceMask','recurrenceEnabled','repeatCount','repeatCurve','repeatVelocityEnd','repeatVelocityCurve','repeatEnabled'];
  const previous=j.persistence.before.notes.data.notes,actual=j.persistence.after.notes.data.notes;assert.equal(actual.length,previous.length);
  for(const n of previous){const a=actual.find(x=>x.channel===n.channel&&x.step===n.step&&x.pitch===n.pitch);assert.ok(a);for(const key of fields)assert.ok(typeof n[key]==='number'?Math.abs(a[key]-n[key])<1e-5:a[key]===n[key],`Persisted note field differs: ${key}`);}
  for(const device of ['EQ+','Compressor']){const after=ok(await call('bitwig_list_device_parameters',{track:{id:j.owned.find(t=>t.name==='MCP Integration FX').id},device:{name:device,nameMatch:'exact'}}));j.persistence.after.devices[device]=after;await save();const before=j.persistence.before.devices[device];assert.equal(after.parameters.length,before.parameters.length);for(const p of before.parameters){const a=after.parameters.find(x=>x.id===p.id);assert.ok(a);assert.equal(a.name,p.name);assert.equal(a.display,p.display);assert.ok(Math.abs(a.normalized-p.normalized)<1e-5);}}
  j.persistence.comparison={notes:actual.length,noteFields:fields,devices:2,parameters:Object.values(j.persistence.after.devices).reduce((sum,d)=>sum+d.parameters.length,0),nonzeroPressurePersistenceVerified:false,reference:'actual immediately before closing; earlier pressure writes are not the persistence baseline',otherUnsavedTabPreservedVisually:true,screenshot:'logs/batched-persistence-reopened.png'};assert.equal(await read('project.isModified'),false);console.log(JSON.stringify(j.persistence.comparison));
 }else if(phase==='close-own-project'){
  assert.ok(j.persistence?.before);assert.equal(await read('project.isModified'),false);assert.equal(await read('transport.isPlaying'),false);assert.equal(await read('popupBrowser.exists'),false);const actions=await call('bitwig_list_actions');assert.equal(actions.success,true);assert.ok(actions.data.some(a=>a.id==='Close'));
  j.persistence.close=await call('bitwig_invoke_action',{actionId:'Close',confirm:true,preconditions:[{path:'project.getRootTrackGroup.channelId',value:j.before.root},{path:'application.projectName',value:j.before.project},{path:'project.isModified',value:false},{path:'transport.isPlaying',value:false}]},true);assert.equal(j.persistence.close.executed,true);
 }else if(phase==='save-integration-project'||phase==='save-own-after-diagnosis'||phase==='save-own-before-common-switch'){
  assert.equal(await read('transport.isPlaying'),false);assert.equal(await read('popupBrowser.exists'),false);const actions=await call('bitwig_list_actions');assert.equal(actions.success,true);assert.ok(actions.data.some(a=>a.id==='Save'));
  j.projectBeforeSave=await read('project.isModified');j.projectSave=await call('bitwig_invoke_action',{actionId:'Save',confirm:true,preconditions:[{path:'project.getRootTrackGroup.channelId',value:j.before.root},{path:'application.projectName',value:j.before.project},{path:'transport.isPlaying',value:false}]},true);
  assert.equal(j.projectSave.executed,true);assert.equal(await read('project.isModified'),false);j.projectSaveReadback={modified:false,project:await read('application.projectName')};
 }else if(phase==='diagnose-playback-tracks'){
  const list=await tracks();j.playbackTrackDiagnosis=[];
  for(const t of list.tracks){const result=ok(await call('bitwig_get_track',{track:{id:t.id}}));j.playbackTrackDiagnosis.push({listed:t,resolved:result.track??result.data??result});await save();}
  const reads={};for(const p of ['transport.isPlaying','transport.playPosition','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled','popupBrowser.exists'])reads[p]=await read(p);j.playbackTrackDiagnosisFinal={tracks:await tracks(),reads};
  console.log(JSON.stringify(j.playbackTrackDiagnosis.map(r=>({listed:r.listed,resolvedKeys:Object.keys(r.resolved)}))));
 }else if(phase==='playback'){
  assert.equal(await read('transport.isPlaying'),false);for(const path of ['transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled'])assert.equal(await read(path),false);
  for(const t of j.owned){const a=await own(t.name);assert.equal(a.mute,true);if(a.arm)ok(await call('bitwig_set_track_property',{track:{id:a.id},property:'arm',value:false,confirm:true},true));}
  const initial=await read('transport.playPosition');assert.equal(initial,0);j.playback={initial};await save();
  ok(await call('bitwig_transport',{action:'position',value:128},true));assert.equal(await read('transport.playPosition'),128);ok(await call('bitwig_transport',{action:'play'},true));assert.equal(await read('transport.isPlaying'),true);j.playback.arrangerPosition=await read('transport.playPosition');assert.ok(j.playback.arrangerPosition>=128);await save();
  ok(await call('bitwig_transport',{action:'stop'},true));assert.equal(await read('transport.isPlaying'),false);ok(await call('bitwig_transport',{action:'position',value:initial},true));assert.equal(await read('transport.playPosition'),initial);
  const t=await own('MCP Integration Bass'),track={id:t.id},before=ok(await call('bitwig_get_scene_playback'));const slot=before.clips[t.id][0];assert.equal(slot.hasContent,true);j.playback.launcherBefore=before;await save();
  ok(await call('bitwig_launch_clip',{track,sceneIndex:0},true));const actual=ok(await call('bitwig_get_scene_playback'));j.playback.launcherActual=actual;await save();assert.equal(actual.clips[t.id][0].isPlaying,true);
  ok(await call('bitwig_control_clip',{track,sceneIndex:0,action:'stop',expectedName:slot.name,confirm:true},true));const after=ok(await call('bitwig_get_scene_playback'));assert.equal(after.clips[t.id][0].isPlaying,false);if(await read('transport.isPlaying'))ok(await call('bitwig_transport',{action:'stop'},true));ok(await call('bitwig_transport',{action:'position',value:initial},true));assert.equal(await read('transport.playPosition'),initial);assert.equal(await read('transport.isPlaying'),false);j.playback.restored=true;
 }else if(phase==='sends-dynamic'||phase==='sends-dynamic-getter'){
  const t=await own('MCP Integration FX');assert.equal(t.mute,true);ok(await call('bitwig_list_devices',{track:{id:t.id}},true));j.sendChanges=[];
  let before=ok(await call('bitwig_get_send_bank',{request:{path:'cursorTrack',expectedChannelId:t.id}})).data;const initial=before.items[0].normalized;
  for(const value of [0.1,0.2,initial]){before=ok(await call('bitwig_get_send_bank',{request:{path:'cursorTrack',expectedChannelId:t.id}})).data;const item=before.items[0];assert.equal(item.exists,true);assert.equal(item.name,'FX 1');const getter=phase==='sends-dynamic-getter'?ok(await call('bitwig_get_ranged_value',{path:item.handle})):null;const result=await call('bitwig_set_send_value',{request:{path:'cursorTrack',expectedChannelId:t.id,expectedProjectRootId:j.before.root,expectedExtensionInstanceId:j.instance,sendIndex:item.index,expectedSendName:item.name,context:getter?.context??before.context,expectedCurrent:getter?.data.normalized??item.normalized,value,confirm:true}},true);const after=ok(await call('bitwig_get_send_bank',{request:{path:'cursorTrack',expectedChannelId:t.id}})).data;j.sendChanges.push({value,before,getter,result,after});await save();ok(result);assert.ok(Math.abs(after.items[0].normalized-value)<1e-5);console.log(JSON.stringify({value,actual:after.items[0].normalized,display:after.items[0].display,destinationIdentityVerified:false,status:'PASS'}));}
 }else if(phase==='sends-state'){
  const t=await own('MCP Integration FX');assert.equal(t.mute,true);ok(await call('bitwig_list_devices',{track:{id:t.id}},true));assert.equal(await read('cursorTrack.channelId'),t.id);
  j.sends=ok(await call('bitwig_get_send_bank',{request:{path:'cursorTrack',expectedChannelId:t.id}}));console.log(JSON.stringify({keys:Object.keys(j.sends),data:j.sends.data}));
 }else if(phase==='gain-pressure-collisions'){
  const t=await own('MCP Integration Bass');assert.equal(t.mute,true);const b=ok(await call('bitwig_bind_note_clip',{track:{id:t.id},sceneIndex:0,cursor:'track'},true));j.gainPressureCases=[];
  async function edit(changes,label){const before=ok(await call('bitwig_get_notes',{cursor:'track',cells:[j.notes.cells[0]]})).data.notes[0];const expectedCurrent=Object.fromEntries(Object.entries(before).filter(([k,v])=>!['requestedCell','gainNative','channel','step','pitch','state','selected'].includes(k)&&['number','boolean','string'].includes(typeof v)));const result=await call('bitwig_edit_notes',{cursor:'track',context:b.context,confirm:true,notes:[{channel:0,step:before.step,pitch:before.pitch,expectedCurrent,changes}]},true);const after=ok(await call('bitwig_get_notes',{cursor:'track',cells:[j.notes.cells[0]]})).data.notes[0];j.gainPressureCases.push({label,changes,before,result,after});await save();ok(result);for(const[k,v]of Object.entries({...expectedCurrent,...changes}))assert.ok(typeof v==='number'?Math.abs(after[k]-v)<1e-5:after[k]===v);return result;}
  await edit({pressure:0.6},'initialize-pressure');
  for(const previous of [0.25,0.3,0.4]){await edit({gain:previous},'seed-'+previous);const r=await edit({gain:previous*2},'collision-'+previous);assert.equal(r.gainTransitions.length,1);console.log(JSON.stringify({previous,gain:previous*2,pressure:0.6,status:'PASS'}));}
 }else if(phase==='gain-collisions'){
  const t=await own('MCP Integration Bass');assert.equal(t.mute,true);const b=ok(await call('bitwig_bind_note_clip',{track:{id:t.id},sceneIndex:0,cursor:'track'},true));j.gainCases=[];
  for(const previous of [0.25,0.3,0.4]){
   for(const [label,value,collision] of [['seed',previous,false],['collision',previous*2,true]]){
    const before=ok(await call('bitwig_get_notes',{cursor:'track',cells:[j.notes.cells[0]]})).data.notes[0];if(label==='seed'&&Math.abs(before.gain-value)<1e-5)continue;
    const expectedCurrent=Object.fromEntries(Object.entries(before).filter(([k,v])=>!['requestedCell','gainNative','channel','step','pitch','state','selected'].includes(k)&&['number','boolean','string'].includes(typeof v)));
    const result=await call('bitwig_edit_notes',{cursor:'track',context:b.context,confirm:true,notes:[{channel:0,step:before.step,pitch:before.pitch,expectedCurrent,changes:{gain:value}}]},true);const after=ok(await call('bitwig_get_notes',{cursor:'track',cells:[j.notes.cells[0]]})).data.notes[0];j.gainCases.push({previous,label,value,before,result,after});await save();ok(result);
    assert.ok(Math.abs(after.gain-value)<1e-5);assert.ok(Math.abs(after.pressure-before.pressure)<1e-5);if(collision)assert.equal(result.gainTransitions.length,1);
    for(const [k,v]of Object.entries(expectedCurrent))if(k!=='gain')assert.ok(typeof v==='number'?Math.abs(after[k]-v)<1e-5:after[k]===v);
    console.log(JSON.stringify({label,previous,value,actual:after.gain,pressure:after.pressure,intermediateStages:result.gainTransitions.length,status:'PASS'}));
   }
  }
 }else if(phase==='automation'){
  assert.equal(await read('transport.isPlaying'),false);assert.equal(await read('transport.isArrangerRecordEnabled'),false);j.automation=[];
  for(const [action,key] of [['arrangerWrite','isArrangerAutomationWriteEnabled'],['launcherWrite','isClipLauncherAutomationWriteEnabled']]){
   const before=ok(await call('bitwig_transport_automation',{request:{action:'state'}})).actual;assert.equal(before[key],false);
   for(const value of [true,false]){const current=ok(await call('bitwig_transport_automation',{request:{action:'state'}})).actual;const result=await call('bitwig_transport_automation',{request:{action,value,expectedCurrent:current[key],context:current.context,confirm:true}},true);const actual=ok(await call('bitwig_transport_automation',{request:{action:'state'}})).actual;j.automation.push({action,value,result,actual});await save();ok(result);assert.equal(actual[key],value);assert.equal(result.automationContentVerified,false);}
  }
 }else if(phase==='note-expressions'){
  const t=await own('MCP Integration Bass');assert.equal(t.id,j.notes.trackId);assert.equal(t.mute,true);const binding=ok(await call('bitwig_bind_note_clip',{track:{id:t.id},sceneIndex:0,cursor:'track'},true));
  const fields=['velocity','releaseVelocity','velocitySpread','duration','pan','timbre','pressure','gain','transpose','muted','chance','chanceEnabled','occurrence','occurrenceEnabled','recurrenceLength','recurrenceMask','recurrenceEnabled','repeatCount','repeatCurve','repeatVelocityEnd','repeatVelocityCurve','repeatEnabled'];
  const plan=[['pressure',{pressure:0.6}],['pan',{pan:0.2}],['timbre',{timbre:-0.2}],['gain',{gain:0.25}],['velocity',{velocity:0.6}],['duration',{duration:0.3}],['multi',{pan:-0.1,timbre:0.3}],['explicit-pressure',{pan:0.1,pressure:0.2}]];
  for(const [label,changes] of plan){const before=ok(await call('bitwig_get_notes',{cursor:'track',cells:[j.notes.cells[0]]})),n=before.data.notes[0];assert.ok(n);const expectedCurrent=Object.fromEntries(fields.filter(k=>Object.hasOwn(n,k)).map(k=>[k,n[k]]));
   const result=await call('bitwig_edit_notes',{cursor:'track',context:binding.context,confirm:true,notes:[{channel:0,step:n.step,pitch:n.pitch,expectedCurrent,changes}]},true);const after=ok(await call('bitwig_get_notes',{cursor:'track',cells:[j.notes.cells[0]]})),a=after.data.notes[0];j.notes.steps.push({label,changes,before:n,result,after:a});await save();ok(result);
   for(const k of fields){const value=Object.hasOwn(changes,k)?changes[k]:n[k];assert.ok(typeof value==='number'?Math.abs(a[k]-value)<1e-5:JSON.stringify(a[k])===JSON.stringify(value),'Expression or preserved value mismatch');}
   console.log(JSON.stringify({label,status:'PASS',pressure:a.pressure,gain:a.gain}));
  }
 }else if(phase==='create-fx-fixture'){
  assert.equal(j.browser.owned,true);assert.equal(await read('cursorTrack.channelId'),j.browser.trackId);assert.equal(await read('popupBrowser.exists'),true);
  ok(await call('bitwig_api_invoke',{path:'popupBrowser',method:'cancel',confirm:true,verifyPath:'popupBrowser.exists',expected:false,preconditions:[{path:'project.getRootTrackGroup.channelId',value:j.before.root},{path:'popupBrowser.exists',value:true},{path:'cursorTrack.channelId',value:j.browser.trackId}]},true));assert.equal(await read('popupBrowser.exists'),false);j.browser.owned=false;
  const name='MCP Integration FX',before=await tracks();const r=await call('bitwig_create_track',{type:'audio',name,position:-1,confirm:true},true);const after=await tracks(),added=after.tracks.filter(t=>!before.tracks.some(b=>b.id===t.id));assert.equal(added.length,1);assert.equal(added[0].name,name);j.owned.push({id:added[0].id,name,type:added[0].type});await save();ok(r);
  for(const [property,value] of [['mute',true],['arm',false]])ok(await call('bitwig_set_track_property',{track:{id:added[0].id},property,value,confirm:true},true));
 }else if(phase==='diagnose-browser-values'){
  j.browserDiagnosis={};for(const p of ['popupBrowser.exists','popupBrowser.contentTypeNames','popupBrowser.selectedContentTypeIndex','popupBrowser.selectedContentTypeName','popupBrowser.shouldAudition','browserResults.itemCount'])j.browserDiagnosis[p]=ok(await call('bitwig_api_read',{path:p}));
  const uncertain=j.actions.filter(a=>a.result?.executionUnknown===true);assert.equal(uncertain.length,1);assert.equal(uncertain[0].mutation,false);assert.equal(uncertain[0].name,'bitwig_browser_control');assert.equal(uncertain[0].args.request.action,'state');
  j.readOnlyUnknownResolution={at:new Date().toISOString(),requestId:uncertain[0].result.requestId,operation:'browserControl state',reason:'BrowserControls.Operation state branch calls header getters only; BROWSER_TYPE_NOT_READY thrown by header before any setter. Receipt remains unchanged; original read session remains unresolved and was not DELETEd.'};j.unknownExecution=false;
 }else if(phase==='probe-browser-index'||phase==='probe-browser-index-safe'){
  assert.equal(j.browser.owned,true);assert.equal(await read('popupBrowser.exists'),true);assert.equal(await read('cursorTrack.channelId'),j.browser.trackId);
  if(phase==='probe-browser-index-safe'&&await read('popupBrowser.shouldAudition'))ok(await call('bitwig_api_set_value',{path:'popupBrowser.shouldAudition',value:false,expectedCurrent:true,expectedExtensionInstanceId:j.instance,preconditions:[{path:'project.getRootTrackGroup.channelId',value:j.before.root},{path:'popupBrowser.exists',value:true},{path:'cursorTrack.channelId',value:j.browser.trackId}]},true));
  assert.equal(await read('popupBrowser.shouldAudition'),false);
  const before=ok(await call('bitwig_api_read',{path:'popupBrowser.selectedContentTypeIndex'}));assert.equal(before.value,0);
  ok(await call('bitwig_api_set_value',{path:'popupBrowser.selectedContentTypeIndex',value:1,expectedCurrent:0,expectedExtensionInstanceId:j.instance,context:before.context,preconditions:[{path:'project.getRootTrackGroup.channelId',value:j.before.root},{path:'popupBrowser.exists',value:true},{path:'cursorTrack.channelId',value:j.browser.trackId}]},true));
  j.browserIndexProbe={index:await read('popupBrowser.selectedContentTypeIndex'),name:await read('popupBrowser.selectedContentTypeName'),count:await read('browserResults.itemCount')};console.log(JSON.stringify(j.browserIndexProbe));
 }else if(phase==='filter-audio-effect'){
  assert.equal(j.browser.owned,true);assert.equal(await read('popupBrowser.exists'),true);assert.equal(await read('cursorTrack.channelId'),j.browser.trackId);assert.equal(await read('popupBrowser.shouldAudition'),false);
  const path='browserFilters.deviceType.1';assert.equal(await read(path+'.exists'),true);assert.equal(await read(path+'.name'),'Audioeffekt');const current=await read(path+'.isSelected');assert.equal(current,false);
  ok(await call('bitwig_api_set_value',{path:path+'.isSelected',value:true,expectedCurrent:false,expectedExtensionInstanceId:j.instance,preconditions:[{path:'project.getRootTrackGroup.channelId',value:j.before.root},{path:'popupBrowser.exists',value:true},{path:path+'.name',value:'Audioeffekt'},{path:'cursorTrack.channelId',value:j.browser.trackId}]},true));j.audioFilterReadback={selected:await read(path+'.isSelected'),count:await read('browserResults.itemCount')};console.log(JSON.stringify(j.audioFilterReadback));
 }else if(phase==='browser-state'){
  j.browserState=ok(await call('bitwig_browser_control',{request:{action:'state'}}));console.log(JSON.stringify(j.browserState.actual));
 }else if(phase.startsWith('load-')){
  const wanted=['load-eq','load-eq-filtered','load-eq-ui-search','load-eq-audio-ui-search','load-eq-fx'].includes(phase)?'EQ+':['load-compressor','load-compressor-ui-search','load-compressor-fx'].includes(phase)?'Compressor':null;assert.ok(wanted);const t=await own(phase.endsWith('-fx')?'MCP Integration FX':'MCP Integration Kick'),track={id:t.id};assert.equal(t.mute,true);
  if(t.arm)ok(await call('bitwig_set_track_property',{track,property:'arm',value:false,confirm:true},true));
  if(phase==='load-eq-filtered'||phase.endsWith('-ui-search')){assert.equal(j.browser.owned,true);assert.equal(j.browser.trackId,t.id);assert.equal(j.browser.wanted,wanted);assert.equal(await read('popupBrowser.exists'),true);assert.equal(await read('cursorTrack.channelId'),t.id);}
  else{assert.equal(await read('popupBrowser.exists'),false);ok(await call('bitwig_browser_open',{track},true));assert.equal(await read('popupBrowser.exists'),true);j.browser={owned:true,trackId:t.id,wanted};await save();}
  if(phase!=='load-eq'&&!phase.endsWith('-ui-search')&&!phase.endsWith('-fx')){
   let b=ok(await call('bitwig_browser_control',{request:{action:'state'}})).actual;
   if(b.shouldAudition){ok(await call('bitwig_browser_control',{request:{action:'audition',value:false,expectedCurrent:true,context:b.context,confirm:true}},true));b=ok(await call('bitwig_browser_control',{request:{action:'state'}})).actual;}
   const index=b.contentTypes.findIndex(n=>/^(devices|geräte)$/i.test(n));assert.ok(index>=0,'Observed device content type unavailable');
   if(b.contentTypeIndex!==index)ok(await call('bitwig_browser_control',{request:{action:'contentType',index,expectedName:b.contentTypes[index],expectedCurrent:b.contentTypeIndex,context:b.context,confirm:true}},true));
  }
  let found;
  for(let offset=0;offset<1024;){const r=ok(await call('bitwig_browser_search',{query:wanted,offset,limit:128}));const exact=r.results.filter(e=>e.name===wanted);if(exact.length){assert.equal(exact.length,1);found=exact[0];break;}if(r.nextOffset===null)break;assert.ok(r.nextOffset>offset);offset=r.nextOffset;}
  assert.ok(found,'Exact browser result not observed');ok(await call('bitwig_browser_load',{index:found.index,resultName:wanted,expectedDeviceName:wanted,confirm:true},true));assert.equal(await read('popupBrowser.exists'),false);j.browser.owned=false;
  const chain=ok(await call('bitwig_list_devices',{track}));assert.equal(chain.devices.filter(d=>d.name===wanted).length,1);j.devices??={};j.devices[wanted]={chain,parameters:ok(await call('bitwig_list_device_parameters',{track,device:{name:wanted,nameMatch:'exact'}}))};
 }else throw new Error('UNKNOWN_PHASE');
 j.phases[phase].completedAt=new Date().toISOString();j.phases[phase].status='PASS';await save();console.log(JSON.stringify({phase,status:'PASS',buildId:j.buildId,instance:j.instance,owned:j.owned,unknownExecution:j.unknownExecution,report:file}));
}catch(error){j.failure={phase,at:new Date().toISOString(),code:/^[A-Z_]{1,100}$/.test(error.message)?error.message:'ASSERTION_OR_NATIVE_FAILURE',assertion:error.code??null};await save();console.log(JSON.stringify({phase,status:'FAIL',failure:j.failure,lastTool:j.actions.at(-1)?.name,lastError:j.actions.at(-1)?.result?.error?.code,unknownExecution:j.unknownExecution,report:file}));process.exitCode=1;}
finally{j.sessions??=[];try{j.sessions.push({phase,...await owned.close()});}catch{j.sessions.push({phase,closeFailed:true});process.exitCode=1;}await save();}
