import {DomainError,failure} from './core.mjs';import {equivalentContent} from './tracks.mjs';
import {navigationEvidence,navigationUnknown} from './navigation-evidence.mjs';
import {inventoryScope} from './inventory-scope.mjs';
import {confirmedTrackBankState,trackBankMetadata} from './track-bank-paging.mjs';
import {isDeepStrictEqual} from 'node:util';
const ok=r=>{if(!r?.success)throw new DomainError(r.error?.code||'READBACK_FAILED',r.error?.message||'Track-Inventur nicht bestätigt.',{result:r});return r;};
const stableComparable=t=>Object.fromEntries(['id','name','type','volume','pan','mute','solo'].map(k=>[k,t[k]]));
export async function listTrackTree(s,a){
 s=navigationEvidence(s);
 const scope=await inventoryScope(s,s.bridge),project=scope.anchor.project,before=await s.listTracks(),nodes=[],tree=[],limits=[],errors=[],seen=new Set();
 if(before.success!==true||before.verified!==true||!isDeepStrictEqual(before.projectScope,scope.anchor)||!Number.isSafeInteger(before.bankWindow?.size)||before.bankWindow.size<1&&before.bankItemCount>0||!Array.isArray(before.bankItems)||before.bankItems.length!==before.bankItemCount||before.bankItems.some((t,i)=>t.bankIndex!==i)||new Set(before.bankItems.map(t=>t.id)).size!==before.bankItemCount||before.tracks.some(t=>!before.bankItems.some(r=>r.id===t.id&&r.bankIndex===t.bankIndex)))throw new DomainError('SNAPSHOT_INCOMPLETE','Bestätigte Mainbankgröße, Projektbindung oder Bankindizes fehlen.');
 const {actual:rootBefore}=await trackBankMetadata(s.call,s.bridge,'trackRoots',{anchor:scope.anchor}),originalRootOffset=rootBefore.offset,originalCursor=(await s.read('cursorTrack.exists')).value?(await s.read('cursorTrack.channelId')).value:null;
 const expected=new Map(before.tracks.map(t=>[t.id,t]));let armAfter=null,scopeLost=false,restoreStopped=false;
 const projectScope=scope;
 async function focus(item,parent){
  const flat=expected.get(item.id);if(!flat||!Number.isSafeInteger(flat.bankIndex)||flat.bankIndex<0||flat.bankIndex>=before.bankItemCount)throw new DomainError('SNAPSHOT_INCOMPLETE','Bestätigter flacher Bankindex fehlt.');
  const offset=Math.floor(flat.bankIndex/before.bankWindow.size)*before.bankWindow.size,path='tracks.'+(flat.bankIndex-offset);
  await scope.check();await s.page('tracks.scrollPosition',offset,{anchor:scope.anchor});
  const observed=ok(await s.call({op:'targetTrack',trackId:item.id,inventoryGuard:true,expectedName:flat.name,expectedType:flat.type,expectedParentTrackId:item.isGroup?item.id:parent||before.master.id,expectedIsGroup:item.isGroup,preconditions:[
   {path:'application.projectName',value:project},{path:'tracks.itemCount',value:before.bankItemCount},{path:'tracks.scrollPosition',value:offset},
   {path:path+'.channelId',value:flat.id},{path:path+'.name',value:flat.name},{path:path+'.trackType',value:flat.type},{path:path+'.isGroup',value:item.isGroup}
  ]}));
  if(observed.verified!==true||observed.trackId!==item.id||observed.isGroup!==item.isGroup||observed.name!==flat.name||observed.type!==flat.type||observed.observedParentTrackId!==(item.isGroup?item.id:parent||before.master.id))throw new DomainError('STALE_TARGET','Gebündelter Track-/Parent-Readback bestätigt Ziel nicht.');
  await scope.check();
  return observed;
 }
 async function bank(scope,parentTrackId=null){
  await projectScope.check();
  if(parentTrackId&&((await s.read('cursorTrack.channelId')).value!==parentTrackId||(await s.read('cursorTrack.isGroup')).value!==true))throw new DomainError('STALE_TARGET','Group-Owner wurde geändert.');
  const {actual:metadata}=await trackBankMetadata(s.call,s.bridge,scope,{anchor:before.projectScope}),count=metadata.count,size=metadata.size,items=[];
  if(metadata.ownerTrackId!==parentTrackId)throw new DomainError('STALE_TARGET','Metadaten bestätigen Group-Owner nicht.');
  for(let offset=0;offset<count;offset+=size){
   await projectScope.check();
   await s.page(scope+'.scrollPosition',offset,{anchor:before.projectScope,...(parentTrackId?{ownerTrackId:parentTrackId}:{})});
   const receipt=ok(await s.call({op:'trackWindow',scope,parentTrackId,project,expectedCount:count,expectedOffset:offset})),actual=confirmedTrackBankState(receipt,scope,{items:true,bridge:s.bridge,anchor:before.projectScope}),page=receipt.data;
   if(actual.count!==count||actual.offset!==offset||actual.size!==size||actual.capacity!==metadata.capacity||actual.ownerTrackId!==parentTrackId||page.count!==count||page.offset!==offset||page.parentTrackId!==parentTrackId||page.project!==project||!Array.isArray(page.items)||page.items.length!==Math.min(size,count-offset)||actual.items.length!==page.items.length)throw new DomainError('SNAPSHOT_INCOMPLETE','Track-Fenster/Owner unvollständig oder geändert.');
   for(const [i,item]of page.items.entries()){if(item.index!==items.length||item.bankIndex!==offset+i||item.windowIndex!==i||items.some(t=>t.id===item.id)||Object.entries(actual.items[i]).some(([key,value])=>!isDeepStrictEqual(item[key],value)))throw new DomainError('SNAPSHOT_INCOMPLETE','Trackwerte, IDs oder Bankindizes nicht eindeutig bestätigt.');items.push(item);}
  }
  await projectScope.check();const {actual:end}=await trackBankMetadata(s.call,s.bridge,scope,{anchor:before.projectScope});if(end.count!==count||end.size!==size||end.capacity!==metadata.capacity||end.ownerTrackId!==parentTrackId)throw new DomainError('SNAPSHOT_INCOMPLETE','Track-Bank/Owner während Inventur geändert.');
  if(parentTrackId&&(await s.read('cursorTrack.channelId')).value!==parentTrackId)throw new DomainError('STALE_TARGET','Group-Owner während Inventur geändert.');
  const ownerId=parentTrackId||before.master.id,masters=items.filter(t=>t.type==='Master');
  if(masters.length!==1||masters[0].id!==ownerId)throw new DomainError('STALE_TARGET','Tatsächlicher Bank-Master bestätigt Root-/Group-Owner nicht.');
  return items.filter(t=>t.id!==ownerId);
 }
 async function walk(item,parent,depth,route){
  if(nodes.length>=a.maxNodes){limits.push({reason:'NODE_LIMIT',trackId:item.id});return;}
  if(item.id===before.master.id)throw new DomainError('SNAPSHOT_INCOMPLETE','Master erscheint als Group-Kind.');
  if(seen.has(item.id)||!expected.has(item.id)||!equivalentContent(stableComparable(item),stableComparable(expected.get(item.id))))throw new DomainError('SNAPSHOT_INCOMPLETE','Track-Hierarchie enthält doppelte, fremde oder geänderte Track-IDs/Werte.');
  const actualParent=(await focus(item,parent)).observedParentTrackId;
  if(item.isGroup?actualParent!==item.id:(parent!==null?actualParent!==parent:actualParent!==null&&actualParent!==before.master.id))throw new DomainError('SNAPSHOT_INCOMPLETE','Unabhängige Parent-/Group-Master-Referenz bestätigt Hierarchie nicht.');
  seen.add(item.id);const {handle,context,...values}=item,node={...values,parentTrackId:parent,observedParentTrackId:actualParent,depth,route:[...route,{id:item.id,name:item.name,type:item.type,index:item.index}],children:[]};nodes.push(node);
  if(item.isGroup){
   const children=await bank('trackChildren',item.id);node.childCount=children.length;
   if(depth>=a.maxDepth&&children.length){limits.push({reason:'DEPTH_LIMIT',trackId:item.id,unvisitedChildren:children.length});return node;}
   for(const child of children){const nested=await walk(child,item.id,depth+1,node.route);if(nested)node.children.push(nested);}
  }
  return node;
 }
 try{
  const roots=(await bank('trackRoots')).filter(t=>t.id!==before.master.id);
  for(const root of roots){const node=await walk(root,null,0,[]);if(node)tree.push(node);}
  const after=await s.listTracks();await scope.check();if(!isDeepStrictEqual(after.projectScope,before.projectScope)){scopeLost=true;throw new DomainError('STALE_TARGET','Projektbindung während Hierarchie-Inventur geändert.');}armAfter=after.tracks.map(t=>({id:t.id,arm:t.arm}));if(after.master.id!==before.master.id||!isDeepStrictEqual(after.bankItems,before.bankItems)||!isDeepStrictEqual(after.bankWindow,before.bankWindow)||!equivalentContent(after.tracks.map(stableComparable),before.tracks.map(stableComparable)))throw new DomainError('CONCURRENT_CHANGE','Projekt/Track-IDs, Bankreihenfolge, Namen, Typen oder Volume/Pan/Mute/Solo während Hierarchie-Inventur geändert.');
  if(!limits.length&&(seen.size!==expected.size||[...expected.keys()].some(id=>!seen.has(id))))throw new DomainError('SNAPSHOT_INCOMPLETE','Hierarchie deckt die vollständige flache Track-Inventur nicht ab.');
 }catch(e){if(['STALE_TARGET','GUARD_READ_UNKNOWN'].includes(e.code))scopeLost=true;errors.push(failure(e).error);}
 finally{
  if(!navigationUnknown(s)&&!scopeLost&&!scope.lost)try{await scope.check();await s.page('trackRoots.scrollPosition',originalRootOffset,{anchor:scope.anchor});}catch(e){restoreStopped=true;errors.push({code:'VIEWPORT_RESTORE_FAILED',details:failure(e).error});}
  if(!navigationUnknown(s)&&!scopeLost&&!scope.lost&&!restoreStopped&&originalCursor)try{await scope.check();await s.focusTrack({id:originalCursor});await scope.check();}catch(e){errors.push({code:'CURSOR_RESTORE_FAILED',details:failure(e).error});}
 }
 const uncertain=navigationUnknown(s);
 const armBefore=before.tracks.map(t=>({id:t.id,arm:t.arm})),observedArmChanges=armAfter===null?null:armBefore.flatMap(t=>{const actual=armAfter.find(a=>a.id===t.id);return actual&&actual.arm!==t.arm?[{id:t.id,previous:t.arm,actual:actual.arm}]:[];});
 return {success:errors.length===0&&!uncertain,verified:errors.length===0&&limits.length===0&&!uncertain,complete:errors.length===0&&limits.length===0&&!uncertain,...(uncertain?{executed:null,executionUnknown:true,noAutomaticRetry:true,state:'EXECUTION_UNKNOWN',cursorRestore:{state:'RESTORE_SKIPPED_UNKNOWN_EXECUTION',verified:false,executed:false}}:{executed:false,executionUnknown:false,executionScope:'explicit_hierarchy_content_writes_only'}),...(errors.length?{error:errors[0]}:{}),tree:uncertain?[]:tree,master:before.master,visitedTracks:nodes.length,flatTrackCount:before.count,limits,errors,project,armBefore,armAfter,observedArmChanges,armStabilityVerified:false,armRestorationVerified:false,verifiedScope:'track_ids_names_types_parent_hierarchy_and_volume_pan_mute_solo_only',identity:'Live Channel-IDs; route indices belong to immediate parent, not global flat track position.',note:'Begrenzte init-Fenster mit Paging und Cursornavigation. Arm-Werte sind getrennte zeitliche Beobachtungen vor/nach der Traversierung; keine stabile Arm-Inventur oder Arm-Rückstellung und keine Ursache der Änderungen bestätigt. Keine atomare Gesamtprojektaufnahme, Inhalts-/Routing-/Audio-/UI-Abnahme.'};
}
