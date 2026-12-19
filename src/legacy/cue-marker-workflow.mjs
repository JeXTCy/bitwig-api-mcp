import {DomainError} from './core.mjs';
import {inventoryScope} from './inventory-scope.mjs';
import {bridgeReceiptUncertainty,isBridgeGateRejection} from './bridge-dispatch-scope.mjs';

const need=(ok,code='MARKER_SAMPLE_INCOMPLETE')=>{if(!ok)throw new DomainError(code,'Markerfenster oder eigener Projektkontext nicht eindeutig bestätigt.');};
export const sortMarkerRows=rows=>rows.map(({name,positionBeats})=>({name,positionBeats})).sort((a,b)=>a.positionBeats-b.positionBeats||(a.name<b.name?-1:a.name>b.name?1:0));
// Complete public indexed metadata only: sorting does not invent stable IDs or
// identify clips, a timeline, persistence, or the source of external changes.
export function projectMarkerRows(snapshot){
 if(snapshot?.complete!==true)return null;
 const {capacity,totalCount,offset,items}=snapshot;
 need(Number.isSafeInteger(capacity)&&capacity>=1&&capacity<=256&&Number.isSafeInteger(totalCount)&&totalCount>=0&&totalCount<=capacity&&offset===0&&Array.isArray(items)&&items.length===capacity);
 const rows=[];
 for(let i=0;i<capacity;i++){
  const item=items[i];need(item&&item.index===i&&item.slot===i&&item.handle==='markers.'+i&&item.exists===(i<totalCount));
  if(item.exists){need(typeof item.name==='string'&&Number.isFinite(item.position));rows.push({name:item.name,positionBeats:item.position});}
 }
 return sortMarkerRows(rows);
}
export async function controlCueMarkers(service,args){
 const r=await service.call({op:'cueMarkers',...args.request});
 if(args.request.action!=='window'||r?.success!==true||r.verified!==true||bridgeReceiptUncertainty(r).executionUnknown||bridgeReceiptUncertainty(r).guardExecutionUnknown)return r;
 try{const rows=projectMarkerRows(r.actual);return rows?{...r,markerRows:rows,markerRowsVerified:true}:r;}
 catch{return{...r,success:false,verified:false,state:'MARKER_SAMPLE_INCOMPLETE',error:{code:'MARKER_SAMPLE_INCOMPLETE',message:'Vollständig gemeldetes Markerfenster ist nicht vollständig zugeordnet.'},noAutomaticRetry:true};}
}
const confirmed=r=>r?.success===true&&r.verified===true&&[true,false].includes(r.executed)&&!bridgeReceiptUncertainty(r).executionUnknown&&!bridgeReceiptUncertainty(r).guardExecutionUnknown;
const receipt=r=>r&&typeof r.success==='boolean'&&[true,false,null].includes(r.executed)?r:{success:false,verified:false,executed:null,executionUnknown:true,state:'EXECUTION_UNKNOWN',error:{code:'INVALID_TOOL_RESULT',message:'Native Teilantwort fehlt oder enthält keinen Ausführungsnachweis.'}};

/** Optional named creation composes existing native create and rename routes.
 * No name retains the legacy request/receipt exactly. Name requires the same
 * root/build/instance throughout and uses only the actually created row.
 */
export async function createCueMarker(service,args,{signal}={}){
 const {name,...native}=args;
 if(name===undefined)return service.call({op:'cueStructure',action:'create',...native});
 const receipts=[];let scope,reader,phase='scope',pending=false;
 const cancelled=()=>{if(signal?.aborted)throw new DomainError('REQUEST_CANCELLED','Benannte Marker-Erstellung abgebrochen; keine weitere Teilaktion.');};
 const connection=()=>{const b=service.bridge;need(b?.connected===true&&b.compatible===true&&b.state?.buildId===args.expectedScope.buildId&&b.state?.extensionInstanceId===args.expectedScope.extensionInstanceId,'STALE_TARGET');};
 const check=async()=>{phase='scope';cancelled();connection();await scope.check();for(const path of ['transport.isPlaying','transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled'])need((await reader.read(path)).value===false,'TRANSPORT_WRITE_ACTIVE');connection();cancelled();};
 const receiptFailure=(r,code)=>{
  const unknown=receipts.some(x=>bridgeReceiptUncertainty(x.result).executionUnknown),guard=receipts.some(x=>bridgeReceiptUncertainty(x.result).guardExecutionUnknown);
  return{...r,success:false,verified:false,executed:unknown?null:receipts.some(x=>x.result.executed===true),executionUnknown:unknown,...(guard?{guardExecutionUnknown:true}:{}),state:unknown?'EXECUTION_UNKNOWN':guard?'GUARD_READ_UNKNOWN':r?.state??'PARTIAL_EXECUTION',knownExecutedPhases:receipts.filter(x=>x.result.executed===true).map(x=>x.phase),phases:receipts,noAutomaticRetry:true,namedMarkerVerified:false,persistenceVerified:false,arrangementContentVerified:false,...(code?{error:{code,message:'Benannte Marker-Erstellung nicht vollständig bestätigt; kein Retry oder Cleanup.'}}:{})};
 };
 try{
  cancelled();connection();
  reader={read:async path=>{cancelled();connection();const r=await service.read(path);if(!confirmed(r))throw new DomainError('READBACK_FAILED','Eigener Projektleser nicht bestätigt.',{result:r});cancelled();connection();return r;}};
  scope=await inventoryScope(reader,service.bridge);
  need(scope.anchor.project===args.expectedScope.project&&scope.anchor.projectRootId===args.expectedScope.projectRootId,'STALE_TARGET');await check();
  phase='create';pending=true;const created=receipt(await service.call({op:'cueStructure',action:'create',...native}));pending=false;receipts.push({phase,result:created});
  if(args.dryRun){return{...created,namedMarkerPlan:{name,renameAfterConfirmedCreation:true},namedMarkerVerified:false,persistenceVerified:false};}
  if(!confirmed(created))return receiptFailure(created);
  need(created.executed===true&&created.action==='create'&&created.commandContextConsumed===true&&created.getterPasses>=2);
  await check();const snapshot=created.actual,rows=projectMarkerRows(snapshot);
  need(rows!==null&&snapshot.project===args.expectedScope.project&&snapshot.projectRootId===args.expectedScope.projectRootId,'STALE_TARGET');
  need(Number.isSafeInteger(created.index)&&created.index>=0&&created.index<snapshot.totalCount);
  const marker=snapshot.items[created.index];need(marker.position===args.expectedPositionBeats&&typeof snapshot.context==='string'&&snapshot.context.length>0&&snapshot.context.length<=131072);
  const before=projectMarkerRows(created.before);need(before!==null&&created.before.project===args.expectedScope.project&&created.before.projectRootId===args.expectedScope.projectRootId);
  need(!before.some(x=>x.positionBeats===args.expectedPositionBeats)&&snapshot.totalCount===created.before.totalCount+1);
  need(JSON.stringify(rows)===JSON.stringify(sortMarkerRows([...before,{name:marker.name,positionBeats:marker.position}])),'READBACK_MISMATCH');
  phase='rename';pending=true;
  const renamed=receipt(await service.call({op:'cueMarkers',action:'rename',index:created.index,context:snapshot.context,expectedName:marker.name,expectedCurrent:marker.name,value:name,confirm:true,dryRun:false}));
  pending=false;receipts.push({phase,result:renamed});if(!confirmed(renamed))return receiptFailure(renamed);
  need(renamed.getterPasses>=2&&(renamed.executed===true||marker.name===name));
  await check();const actual=renamed.actual,after=projectMarkerRows(actual);
  need(after!==null&&actual.project===args.expectedScope.project&&actual.projectRootId===args.expectedScope.projectRootId,'STALE_TARGET');
  const wanted=snapshot.items.filter(x=>x.exists).map(x=>({name:x.index===created.index?name:x.name,positionBeats:x.position}));
  need(JSON.stringify(after)===JSON.stringify(sortMarkerRows(wanted)),'READBACK_MISMATCH');
  return{success:true,verified:true,executed:receipts.some(x=>x.result.executed===true),executionUnknown:false,state:'TARGET_STATE_VERIFIED',index:created.index,actual,marker:{index:created.index,name,positionBeats:args.expectedPositionBeats},markerRows:after,markerRowsVerified:true,namedMarkerVerified:true,phases:receipts,
   verificationScope:'native_create_then_exact_created_row_rename_complete_indexed_metadata',transportGuards:'sampled_public_flags_before_and_after_phases_not_atomic',persistentMarkerIdentityVerified:false,persistenceVerified:false,arrangementContentVerified:false,audioVerified:false,atomic:false,automaticRollback:false,noAutomaticRetry:true};
 }catch(error){
  const uncertain=bridgeReceiptUncertainty(error.details?.result),targetUnknown=pending&&!isBridgeGateRejection(error),guardUnknown=phase==='scope'&&(uncertain.executionUnknown||uncertain.guardExecutionUnknown);
  if(targetUnknown)receipts.push({phase,result:{success:false,verified:false,executed:null,executionUnknown:true,error:{code:'EXECUTION_UNKNOWN'}}});
  if(guardUnknown)receipts.push({phase:'scope',result:{success:false,verified:false,executed:false,executionUnknown:false,guardExecutionUnknown:true,error:{code:'GUARD_READ_UNKNOWN'}}});
  return receiptFailure({state:targetUnknown?'EXECUTION_UNKNOWN':guardUnknown?'GUARD_READ_UNKNOWN':'PARTIAL_EXECUTION'},targetUnknown?'EXECUTION_UNKNOWN':guardUnknown?'GUARD_READ_UNKNOWN':error.code??'MARKER_WORKFLOW_FAILED');
 }
}
