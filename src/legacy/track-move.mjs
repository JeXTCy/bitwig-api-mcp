import {DomainError,failure} from './core.mjs';
import {navigationEvidence,navigationUnknown} from './navigation-evidence.mjs';
import {inventoryScope} from './inventory-scope.mjs';
import {listTrackTree} from './track-tree.mjs';
import {equivalentContent,copyComparable} from './tracks.mjs';
const ok=r=>{if(r?.success!==true)throw new DomainError(r?.error?.code||'READBACK_FAILED','Track-Hierarchie nicht bestätigt.',{result:r});return r;};
const flatten=nodes=>nodes.flatMap(n=>[n,...flatten(n.children)]);
export function planTrackMove(before,tree,sourceId,destinationId,position){
 const nodes=flatten(tree),source=nodes.find(n=>n.id===sourceId),destination=nodes.find(n=>n.id===destinationId);
 if(!source||!destination)throw new DomainError('TARGET_NOT_FOUND','Quelle oder Ziel fehlt in der vollständigen Track-Hierarchie.');
 if(destination.isGroup)throw new DomainError('DESTINATION_GROUP_AMBIGUOUS','Ziel muss ein konkreter vorhandener Kind- oder Root-Track sein; Group-Grenzen sind kein eindeutiger Einfügeplatz.');
 const block=flatten([source]).map(n=>n.id),original=before.tracks.map(t=>t.id),start=original.indexOf(source.id);
 if(!equivalentContent(original.slice(start,start+block.length),block))throw new DomainError('SNAPSHOT_INCOMPLETE','Source-Unterbaum und flache Reihenfolge stimmen nicht überein.');
 if(block.includes(destination.id))throw new DomainError('TRACK_MOVE_CYCLE','Ziel darf weder Quelle noch ihr eigener Nachfahre sein.');
 const expected=original.filter(id=>!block.includes(id)),at=expected.indexOf(destination.id)+(position==='after'?1:0);
 expected.splice(at,0,...block);
 const parents=Object.fromEntries(nodes.map(n=>[n.id,n.parentTrackId]));parents[source.id]=destination.parentTrackId;
 return {block,expected,parents,source,destination};
}
export async function moveTrack(s,a,capture,readTree=listTrackTree){
 s=navigationEvidence(s);let executed=false,submitted=false,plan;
 try{
  const scope=await inventoryScope(s,s.bridge),before=await s.listTracks(),project=scope.anchor.project;
  const source=await s.track(a.track),destination=await s.track(a.destination.track);
  if(source.isMaster||destination.isMaster)throw new DomainError('MASTER_MOVE_FORBIDDEN','Master ist weder Quelle noch Ziel einer Track-Verschiebung.');
  if(source.name!==a.expectedName||destination.name!==a.destination.expectedName)throw new DomainError('STALE_TARGET','Quell-/Zielname stimmt nicht mit dem gelesenen Vorwert überein.');
  const tree=ok(await readTree(s,{maxDepth:32,maxNodes:4096}));
  if(tree.complete!==true||tree.verified!==true)throw new DomainError('SOURCE_CONTENT_INCOMPLETE','Vollständige Hierarchie vor Track-Move erforderlich.');
  plan=planTrackMove(before,tree.tree,source.id,destination.id,a.destination.position);
  if(plan.destination.parentTrackId!==a.destination.expectedParentTrackId)throw new DomainError('STALE_TARGET','Ziel-Gruppenmitgliedschaft wurde geändert.');
  const expectedContent=await capture(s,{id:source.id});
  await scope.check();
  if(equivalentContent(plan.expected,before.tracks.map(t=>t.id))&&plan.source.parentTrackId===plan.destination.parentTrackId){
   const freshList=await s.listTracks(),freshTree=ok(await readTree(s,{maxDepth:32,maxNodes:4096}));
   await scope.check();
   if(freshList.count!==before.count||freshList.master.id!==before.master.id||!equivalentContent(freshList.tracks.map(t=>t.id),plan.expected)||freshTree.complete!==true||freshTree.verified!==true||!equivalentContent(Object.fromEntries(flatten(freshTree.tree).map(n=>[n.id,n.parentTrackId])),plan.parents))throw new DomainError('CONCURRENT_CHANGE','Track-Reihenfolge oder Parent-Zuordnung während No-op-Prüfung geändert.');
   return {success:true,verified:true,executed:false,state:'TARGET_STATE_VERIFIED',alreadyInPosition:true,trackId:source.id,parentTrackId:plan.source.parentTrackId};
  }
  await s.focusTrack({id:source.id});
  const fresh=await s.track({id:destination.id});
  if(fresh.name!==destination.name||fresh.type!==destination.type)throw new DomainError('STALE_TARGET','Ziel vor Verschiebung geändert.');
  const path=fresh.handle+'.'+(a.destination.position==='before'?'beforeTrackInsertionPoint':'afterTrackInsertionPoint'),context=ok(await s.call({op:'inspect',path})).data.context;
  await scope.check();
  const preconditions=[{path:'application.projectName',value:project},{path:'project.getRootTrackGroup.channelId',value:scope.anchor.projectRootId,observedRevision:scope.anchor.rootRevision},{path:'tracks.itemCount',value:before.bankItemCount},
   {path:'cursorTrack.channelId',value:source.id},{path:'cursorTrack.exists',value:true},{path:'cursorTrack.name',value:a.expectedName},{path:'cursorTrack.trackType',value:source.type},
   {path:fresh.handle+'.channelId',value:destination.id},{path:fresh.handle+'.exists',value:true},{path:fresh.handle+'.name',value:a.destination.expectedName},{path:fresh.handle+'.trackType',value:destination.type}];
  submitted=!a.dryRun;const command=await s.call({op:'invoke',path,method:'moveTracks',args:[[{handle:'cursorTrack'}]],context,preconditions,confirm:true,dryRun:a.dryRun});submitted=false;
  if(a.dryRun||command.executed!==true)return command;executed=true;
  const deadline=Date.now()+4000;let after;
  do{
   await scope.check();
   after=await s.listTracks();
   if(after.count===before.count&&after.master.id===before.master.id&&equivalentContent(after.tracks.map(t=>t.id),plan.expected))break;
   await new Promise(r=>setTimeout(r,80));
  }while(Date.now()<deadline);
  if(after.count!==before.count||after.master.id!==before.master.id||!equivalentContent(after.tracks.map(t=>t.id),plan.expected))throw new DomainError('READBACK_MISMATCH','Neue Track-Reihenfolge nicht bestätigt. Move-Befehl nicht wiederholen.');
  for(const old of before.tracks){const actual=after.tracks.find(t=>t.id===old.id);for(const key of ['name','type','volume','pan','mute','solo'])if(!equivalentContent(old[key],actual[key]))throw new DomainError('CONCURRENT_CHANGE','Bestehende Track-Eigenschaft während Verschiebung geändert.');}
  const actualTree=ok(await readTree(s,{maxDepth:32,maxNodes:4096}));
  if(actualTree.complete!==true||actualTree.verified!==true||!equivalentContent(Object.fromEntries(flatten(actualTree.tree).map(n=>[n.id,n.parentTrackId])),plan.parents))throw new DomainError('READBACK_MISMATCH','Unabhängige Hierarchie bestätigt Gruppenmitgliedschaft nicht.');
  const actualContent=await capture(s,{id:source.id});
  if(!equivalentContent(copyComparable(expectedContent),copyComparable(actualContent)))throw new DomainError('READBACK_MISMATCH','Beobachteter Quell-/Child-Inhalt nach Move geändert.');
  await scope.check();
  const final=await s.listTracks();
  await scope.check();
  if(final.master.id!==before.master.id||!equivalentContent(final.tracks.map(t=>t.id),plan.expected))throw new DomainError('CONCURRENT_CHANGE','Track-Reihenfolge nach Inhaltsprüfung geändert.');
  return {success:true,verified:true,executed:true,state:'TARGET_STATE_VERIFIED',trackId:source.id,movedTrackIds:plan.block,parentTrackId:plan.destination.parentTrackId,actualTrackOrder:plan.expected,existingArmChanges:before.tracks.flatMap(t=>{const value=final.tracks.find(f=>f.id===t.id).arm;return value===t.arm?[]:[{id:t.id,previous:t.arm,actual:value}];}),verification:'independent_id_order_parent_hierarchy_and_observed_content',verifiedScope:{hierarchy:true,observedPropertiesDevicesParametersLauncher:true,completePluginNoteAutomationRoutingState:false},projectScope:scope.anchor,atomic:false};
 }catch(e){if(submitted&&e.details?.result?.executed===true)executed=true;const uncertain=submitted||navigationUnknown(s);return {...failure(e),executed:uncertain&&!executed?null:executed,mainCommandExecutionKnown:executed,executionUnknown:uncertain,noAutomaticRetry:uncertain,state:uncertain?'EXECUTION_UNKNOWN':'FAILED',...(plan?{requestedTrackOrder:plan.expected}: {})};}
}
