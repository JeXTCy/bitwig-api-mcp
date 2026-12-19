import {z} from 'zod';
import {randomUUID} from 'node:crypto';
import {batchScope} from './batch.mjs';
import {DomainError,failure,matches} from './core.mjs';
import {navigationEvidence,navigationUnknown} from './navigation-evidence.mjs';
import {inventoryScope} from './inventory-scope.mjs';
import {listTrackTree} from './track-tree.mjs';
import {getTrackSelection,selectTrack} from './selection.mjs';
import {equivalentContent,copyComparable} from './tracks.mjs';
const label=z.string().min(1).max(256),normalized=z.number().finite().min(0).max(1);
export const trackGroupSchema={executionId:z.string().uuid().optional(),expectedScope:batchScope,expectedTrackCount:z.number().int().min(1).max(126),tracks:z.array(z.object({id:z.string().min(1),expectedName:label}).strict()).min(1).max(32),expectedParentTrackId:z.string().min(1).nullable(),name:label,mute:z.boolean().default(true),volume:normalized.optional(),pan:normalized.optional(),color:z.array(normalized).length(4).optional(),colorTolerance:z.number().finite().min(0).max(.01).default(1e-6),confirm:z.literal(true),dryRun:z.boolean().default(false)};
const flatten=nodes=>nodes.flatMap(n=>[n,...flatten(n.children??[])]),transport=['isPlaying','isArrangerRecordEnabled','isArrangerAutomationWriteEnabled','isClipLauncherAutomationWriteEnabled'];
const requireResult=r=>{if(r?.success!==true||r.verified!==true)throw new DomainError(r?.error?.code||'READBACK_FAILED','Gruppen-Schritt nicht unabhängig bestätigt.',{result:r});return r;};
const metadata=t=>Object.fromEntries(['id','name','type','volume','pan','mute','solo'].map(k=>[k,t[k]]));
export function groupPlan(args){
 const a=z.object(trackGroupSchema).strict().parse(args);
 if(new Set(a.tracks.map(t=>t.id)).size!==a.tracks.length)throw new DomainError('INVALID_ARGUMENTS','Gruppenmitglieder müssen eindeutige Channel-IDs besitzen.');
 if(a.tracks.length>a.expectedTrackCount)throw new DomainError('INVALID_ARGUMENTS','Mehr Mitglieder als erwartete vorhandene Tracks.');
 return {args:a,memberIds:a.tracks.map(t=>t.id),anchor:a.tracks[0],moves:a.tracks.slice(1),resultTrackCount:a.expectedTrackCount+1};
}
export async function groupTracks(service,input,{readTree=listTrackTree,selection=getTrackSelection,select=selectTrack,move,capture,create,remove,onReceipt,signal,now=Date.now,pause=ms=>new Promise(r=>setTimeout(r,ms))}={}){
 let plan;try{plan=groupPlan(input);}catch(e){return {...failure(e),executed:false,executionUnknown:false};}
 const a=plan.args;
 if(a.dryRun)return {success:true,verified:false,executed:false,executionUnknown:false,state:'TRACK_GROUP_PLAN_VALIDATED',anchor:plan.anchor,memberIds:plan.memberIds,movesPlanned:plan.moves.length,resultTrackCount:plan.resultTrackCount,nativePreflightPerformed:false,atomic:false,rollbackGuarantee:'NONE'};
 if(a.expectedParentTrackId!==null)return {...failure(new DomainError('BITWIG_API_UNSUPPORTED','Neue Gruppen derzeit nur im Root; Erzeugung in verschachtelten Parents ist noch nicht verifiziert.')),executed:false,executionUnknown:false};
 const s=navigationEvidence(service),receipts=[];let scope,before,knownExecuted=false,unknown=false,group=null,placeholder=null,shownGroupId=null;
 const check=()=>{if(signal?.aborted)throw new DomainError('REQUEST_CANCELLED','Gruppenauftrag abgebrochen.');if(!s.bridge?.connected||s.bridge.compatible!==true||s.bridge.state?.buildId!==a.expectedScope.buildId||s.bridge.state?.extensionInstanceId!==a.expectedScope.extensionInstanceId)throw new DomainError('STALE_TARGET','Passende Projekt-/Build-/Instanz-Verbindung erforderlich.');if(s.bridge.state.editorSelectionGuardVersion!==2||!Number.isSafeInteger(s.bridge.state.editorSelectionGuardCapacity)||s.bridge.state.editorSelectionGuardCapacity<128)throw new DomainError('BITWIG_API_UNSUPPORTED','Vollständiger fester Auswahlguard Version2 erforderlich.');if(unknown||navigationUnknown(s))throw new DomainError('EXECUTION_UNKNOWN','Keine Folgezugriffe nach Unknown.');};
 async function receipt(id,tool,result,mutation=false){receipts.push({id,tool,result});knownExecuted||=mutation&&result?.executed===true;unknown||=result?.executionUnknown===true||result?.executed===null;if(onReceipt)await onReceipt(receipts);check();return result;}
 async function operation(id,tool,run,mutation=false){let result;try{result=await run();}catch(e){const received=e.details?.result;if(received||navigationUnknown(s)){result=received??{...failure(e),executed:null,executionUnknown:true};receipts.push({id,tool,result});knownExecuted||=mutation&&result.executed===true;unknown||=result.executed===null||result.executionUnknown===true;if(onReceipt)await onReceipt(receipts);}throw e;}return receipt(id,tool,result,mutation);}
 async function stopped(){check();for(const k of transport){if(requireResult(await s.read('transport.'+k)).value!==false)throw new DomainError('TRANSPORT_ACTIVE','Gruppenänderung nur gestoppt ohne Aufnahme/Automationsschreiben.');}await scope.check();check();}
 async function tree(){const r=requireResult(await readTree(s,{maxDepth:32,maxNodes:4096}));if(!r.complete)throw new DomainError('SNAPSHOT_INCOMPLETE','Vollständige Hierarchie erforderlich.');await scope.check();check();return r;}
 async function shown(wanted){const deadline=now()+15000;do{await scope.check();check();shownGroupId=requireResult(await s.read('project.getShownTopLevelTrackGroup.channelId')).value;if(shownGroupId===wanted)return;await pause(80);}while(now()<deadline);throw new DomainError('READBACK_MISMATCH','Angezeigte Gruppe nach einmaliger Navigation nicht bestätigt; nicht erneut navigieren.');}
 const conditions=()=>[{path:'application.projectName',value:scope.anchor.project},{path:'project.getRootTrackGroup.channelId',value:scope.anchor.projectRootId,observedRevision:scope.anchor.rootRevision},...transport.map(k=>({path:'transport.'+k,value:false}))];
 const base=()=>({receipts,group,placeholder,shownGroupId,memberTrackIds:plan.memberIds,atomic:false,rollbackGuarantee:'NONE',noAutomaticRetry:true,fullPluginNoteAutomationRoutingStateVerified:false,audioVerified:false,persistenceVerified:false});
 try{
  check();if([move,capture,create,remove].some(f=>typeof f!=='function'))throw new DomainError('BINDING_NOT_CONFIGURED','Vorhandene Move-/Inhalts-/Create-/Delete-Adapter fehlen.');scope=await inventoryScope(s,s.bridge);if(scope.anchor.project!==a.expectedScope.project||scope.anchor.projectRootId!==a.expectedScope.projectRootId)throw new DomainError('STALE_TARGET','Erwartetes Projekt nicht geöffnet.');await stopped();shownGroupId=requireResult(await s.read('project.getShownTopLevelTrackGroup.channelId')).value;const parentShown=a.expectedParentTrackId??scope.anchor.projectRootId;if(shownGroupId!==parentShown)throw new DomainError('STALE_TARGET','Angezeigte Gruppe muss dem ausdrücklich erwarteten Parent entsprechen.');before=await s.listTracks();if(before.count!==a.expectedTrackCount||before.bankItemCount>127)throw new DomainError('CONCURRENT_CHANGE','Trackanzahl passt nicht zum begrenzten Auswahlguard.');if(before.tracks.some(t=>t.name===a.name))throw new DomainError('TRACK_NAME_ALREADY_USED','Neuer Gruppenname bereits vorhanden.');
  const beforeTree=await tree(),nodes=flatten(beforeTree.tree),parents=Object.fromEntries(nodes.map(n=>[n.id,n.parentTrackId])),content=new Map();
  for(const t of a.tracks){const n=nodes.find(n=>n.id===t.id);if(!n||n.name!==t.expectedName||n.parentTrackId!==a.expectedParentTrackId||n.isGroup||['Master','Effect','Effect Track'].includes(n.type))throw new DomainError('STALE_TARGET','Mitglied muss ein eindeutiger Nicht-Master-/Nicht-FX-Blatttrack im erwarteten Parent sein.');content.set(t.id,await capture(s,{id:t.id}));check();}
  await stopped();const selected=await operation('select-anchor','bitwig_select_track',()=>select(s,{track:{id:plan.anchor.id},expectedName:plan.anchor.expectedName,mode:'editor',confirm:true,dryRun:false}));requireResult(selected);
  const actualSelection=requireResult(await selection(s));if(!equivalentContent(actualSelection.editorTrackIds,[plan.anchor.id])||actualSelection.primaryTrackId!==plan.anchor.id)throw new DomainError('SELECTION_CHANGED','Action darf ausschließlich den einen gewählten Anker gruppieren.');
  const fresh=await s.listTracks();if(!equivalentContent(fresh.tracks.map(t=>t.id),before.tracks.map(t=>t.id)))throw new DomainError('CONCURRENT_CHANGE','Trackstruktur vor Gruppenaction geändert.');await stopped();
  const command=await operation('group-action','bitwig_invoke_action',()=>s.call({op:'action',actionId:'Create Group Track',confirm:true,dryRun:false,editorSelectionGuard:{projectName:a.expectedScope.project,expectedCount:before.bankItemCount,primaryTrackId:plan.anchor.id,trackIds:[plan.anchor.id]},preconditions:[{path:'application.projectName',value:scope.anchor.project},{path:'project.getRootTrackGroup.channelId',value:scope.anchor.projectRootId,observedRevision:scope.anchor.rootRevision},{path:'tracks.itemCount',value:before.bankItemCount},{path:'selectedTrack.exists',value:true},{path:'selectedTrack.channelId',value:plan.anchor.id},{path:'selectedTrack.name',value:plan.anchor.expectedName},...transport.map(k=>({path:'transport.'+k,value:false}))]}),true);
  if(command.executed!==true)throw new DomainError(command.error?.code||'GROUP_NOT_EXECUTED','Gruppenaction nicht ausgeführt.',{result:command});
  // The dedicated action creates an empty group. Confirm IDs and parents twice
  // before any navigation or membership mutation; the generic Group action did
  // not group the native single anchor and must not be treated as sufficient.
  let passes=0;const deadline=now()+15000;
  do{
   await stopped();let after;
   try{after=await s.listTracks();}catch(e){if(e.code!=='SNAPSHOT_INCOMPLETE')throw e;await pause(80);continue;}
   const added=after.tracks.filter(t=>!before.tracks.some(b=>b.id===t.id)),afterTree=await tree(),ns=flatten(afterTree.tree),created=added.length===1?ns.find(n=>n.id===added[0].id):null;
   const matches=after.count===before.count+1&&created?.isGroup===true&&created.parentTrackId===a.expectedParentTrackId&&created.children.length===0&&before.tracks.every(t=>ns.some(n=>n.id===t.id&&n.parentTrackId===parents[t.id]))&&equivalentContent(after.tracks.filter(t=>t.id!==created.id).map(metadata),before.tracks.map(metadata));
   if(matches){group=added[0];passes++;}else passes=0;
   if(passes===2)break;await pause(80);
  }while(now()<deadline||passes===1);
  if(passes!==2)throw new DomainError('READBACK_MISMATCH','Neue leere Gruppe und Erhalt bestehender Parent-IDs nicht zweimal bestätigt; Erstellungsaction nicht wiederholen.');
  for(const property of ['mute','name','volume','pan','color']){
   const value=property==='mute'?true:property==='name'?a.name:a[property];if(value===undefined)continue;await stopped();const target=await s.track({id:group.id}),path=target.handle+'.'+property,old=requireResult(await s.read(path));
   requireResult(await operation('group-'+property,'bitwig_set_track_property',()=>s.set(path,value,{expectedCurrent:old.value,expectedExtensionInstanceId:a.expectedScope.extensionInstanceId,...(property==='color'?{tolerance:a.colorTolerance}:{}),preconditions:[{path:target.handle+'.channelId',value:group.id},...conditions()],confirm:true}),true));
  }
  // A concrete child is needed by the existing, independently verified Move
  // workflow. The group's master insertion points are outer boundaries.
  await stopped();const target=await s.track({id:group.id}),app=requireResult(await s.call({op:'inspect',path:'application'}));
  const enter=await operation('enter-group','bitwig_api_invoke',()=>s.call({op:'invoke',path:'application',method:'navigateIntoTrackGroup',args:[{handle:target.handle}],context:app.data.context,preconditions:[...conditions(),{path:'project.getShownTopLevelTrackGroup.channelId',value:parentShown},{path:target.handle+'.channelId',value:group.id},{path:target.handle+'.isGroup',value:true}],confirm:true}));
  if(enter.executed!==true)throw new DomainError(enter.error?.code||'GROUP_NAVIGATION_NOT_EXECUTED','Gruppen-Navigation nicht ausgeführt.',{result:enter});await shown(group.id);
  await stopped();const seedName='MCP Group Seed '+randomUUID();
  const seed=requireResult(await operation('create-seed','bitwig_create_track',()=>create(s,{type:'audio',position:-1,name:seedName,confirm:true,dryRun:false},group.id),true));placeholder=seed.track;
  if(!placeholder?.id||placeholder.type!=='Audio'||placeholder.name!==seedName||placeholder.id===group.id||before.tracks.some(t=>t.id===placeholder.id))throw new DomainError('READBACK_MISMATCH','Eigene neue Audio-Anker-ID nicht bestätigt.');
  // Root-wide target cursors can fail while the UI is inside a group. Restore
  // the known parent before full hierarchy or source-content traversal.
  await stopped();const leave=await operation('leave-group','bitwig_api_invoke',()=>s.call({op:'invoke',path:'application',method:'navigateToParentTrackGroup',args:[],preconditions:[...conditions(),{path:'project.getShownTopLevelTrackGroup.channelId',value:group.id}],confirm:true}));
  if(leave.executed!==true)throw new DomainError(leave.error?.code||'GROUP_NAVIGATION_NOT_EXECUTED','Parent-Navigation nicht ausgeführt.',{result:leave});await shown(parentShown);
  const seeded=flatten((await tree()).tree),seedGroup=seeded.find(n=>n.id===group.id);
  if(!equivalentContent(seedGroup?.children.map(n=>n.id),[placeholder.id])||seeded.find(n=>n.id===placeholder.id)?.parentTrackId!==group.id||!before.tracks.every(t=>seeded.some(n=>n.id===t.id&&n.parentTrackId===parents[t.id])))throw new DomainError('READBACK_MISMATCH','Anker nicht ausschließlich in eigener Gruppe oder bestehende Parents geändert.');
  for(let i=0;i<a.tracks.length;i++){
   await stopped();const source=a.tracks[i],destination=i?a.tracks[i-1]:{id:placeholder.id,expectedName:placeholder.name};
   requireResult(await operation('member-'+i,'bitwig_move_track',()=>move(s,{track:{id:source.id},expectedName:source.expectedName,destination:{track:{id:destination.id},expectedName:destination.expectedName,position:i?'after':'before',expectedParentTrackId:group.id},confirm:true,dryRun:false}),true));
  }
  const beforeRemoval=flatten((await tree()).tree),seedContent=await capture(s,{id:placeholder.id});check();
  if(!equivalentContent(beforeRemoval.find(n=>n.id===group.id)?.children.map(n=>n.id),[...plan.memberIds,placeholder.id])||seedContent.properties.isGroup!==false||seedContent.devices.length!==0||seedContent.clips.some(c=>c.hasContent!==false))throw new DomainError('CONCURRENT_CHANGE','Eigener Anker vor Löschung nicht leer oder geordnete Mitgliedschaft geändert.');
  await stopped();requireResult(await operation('delete-seed','bitwig_delete_track',()=>remove(s,{trackId:placeholder.id,expectedName:placeholder.name,confirm:true,dryRun:false}),true));placeholder={...placeholder,removedVerified:true};

  await stopped();const finalTree=await tree(),finalNodes=flatten(finalTree.tree),actualGroup=finalNodes.find(n=>n.id===group.id);if(actualGroup?.name!==a.name||actualGroup.parentTrackId!==a.expectedParentTrackId||!equivalentContent(actualGroup.children.map(n=>n.id),plan.memberIds))throw new DomainError('READBACK_MISMATCH','Endgültige geordnete Gruppenmitglieder nicht bestätigt.');
  const final=await s.listTracks(),expectedOrder=before.tracks.map(t=>t.id).filter(id=>!plan.memberIds.includes(id)),anchorAt=before.tracks.findIndex(t=>t.id===plan.anchor.id),beforeAnchor=before.tracks.slice(0,anchorAt).filter(t=>!plan.memberIds.includes(t.id)).length;expectedOrder.splice(beforeAnchor,0,group.id,...plan.memberIds);
  if(final.count!==before.count+1||!equivalentContent(final.tracks.map(t=>t.id),expectedOrder))throw new DomainError('READBACK_MISMATCH','Gruppen-/Trackreihenfolge nicht bestätigt.');
  for(const old of before.tracks){const actual=final.tracks.find(t=>t.id===old.id),node=finalNodes.find(n=>n.id===old.id);if(!equivalentContent(metadata(actual),metadata(old))||node?.parentTrackId!==(plan.memberIds.includes(old.id)?group.id:parents[old.id]))throw new DomainError('READBACK_MISMATCH','Bestehender Mixer-/Parentzustand unerwartet geändert.');}
  for(const t of a.tracks){const after=await capture(s,{id:t.id});check();if(!equivalentContent(copyComparable(content.get(t.id)),copyComparable(after)))throw new DomainError('READBACK_MISMATCH','Beobachteter Mitgliedsinhalt geändert.');}
  // Capturing content navigates editors and can auto-arm. Sample the final
  // mixer again afterwards; never report earlier flags as the final state.
  await stopped();const last=await s.listTracks();if(!equivalentContent(last.tracks.map(t=>t.id),expectedOrder))throw new DomainError('CONCURRENT_CHANGE','Trackstruktur während abschließendem Inhaltsvergleich geändert.');
  group=last.tracks.find(t=>t.id===group.id);
  for(const property of ['mute','name','volume','pan','color']){const wanted=property==='mute'?true:property==='name'?a.name:a[property];if(wanted===undefined)continue;const value=requireResult(await s.read((await s.track({id:group.id})).handle+'.'+property)).value;if(!matches(value,wanted,property==='color'?a.colorTolerance:1e-6))throw new DomainError('READBACK_MISMATCH','Angeforderter Gruppen-Mixerwert im letzten Readback geändert.');}
  for(const old of before.tracks)if(!equivalentContent(metadata(last.tracks.find(t=>t.id===old.id)),metadata(old)))throw new DomainError('READBACK_MISMATCH','Bestehender Mixer während Inhaltsvergleich geändert.');
  if(a.mute===false){await stopped();const target=await s.track({id:group.id}),old=requireResult(await s.read(target.handle+'.mute'));requireResult(await operation('group-final-mute','bitwig_set_track_property',()=>s.set(target.handle+'.mute',false,{expectedCurrent:old.value,expectedExtensionInstanceId:a.expectedScope.extensionInstanceId,preconditions:[{path:target.handle+'.channelId',value:group.id},...conditions()],confirm:true}),true));group={...group,mute:false};}
  await scope.check();check();return {...base(),success:true,verified:true,executed:true,executionUnknown:false,state:'TARGET_STATE_VERIFIED',actualTrackOrder:expectedOrder,existingArmChanges:before.tracks.flatMap(t=>{const arm=last.tracks.find(f=>f.id===t.id).arm;return arm===t.arm?[]:[{id:t.id,previous:t.arm,actual:arm}];}),verificationScope:'new_group_id_exact_parent_order_members_preserved_mixer_and_observed_device_parameter_launcher_metadata'};
 }catch(e){const uncertain=unknown||navigationUnknown(s)||e.details?.result?.executionUnknown===true||e.details?.result?.executed===null;return {...base(),...failure(e),executed:knownExecuted?true:uncertain?null:false,executionUnknown:uncertain,mainCommandExecutionKnown:knownExecuted,state:uncertain?'EXECUTION_UNKNOWN':'GROUP_STOPPED'};}
}
