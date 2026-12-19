import {z} from 'zod';
import {DomainError} from './core.mjs';
import {batchScope} from './batch.mjs';
import {inventoryScope} from './inventory-scope.mjs';
import {navigationEvidence,navigationUnknown} from './navigation-evidence.mjs';
const binding=z.object({deviceHandle:z.string().regex(/^devices\.(?:[0-9]|1[0-5])$/),context:z.string().min(1),trackId:z.string().min(1),deviceName:z.string().min(1),devicePosition:z.number().int().nonnegative()}).strict();
const fields=['channelId','exists','name','position','pageNames','pageCount','selectedPageIndex'];
const revisions=z.object(Object.fromEntries(fields.map(f=>[f,z.number().int().positive().max(Number.MAX_SAFE_INTEGER)]))).strict();
const snapshot=z.object({expectedScope:batchScope,binding,pageNames:z.array(z.string()).max(1024),pageCount:z.number().int().min(0).max(1024),selectedPageIndex:z.number().int().min(-1).max(1023),indexContext:z.string().min(1),revisions}).strict();
export const remotePagesReadSchema={expectedScope:batchScope,binding};
export const remotePageSelectSchema={snapshot,index:z.number().int().min(0).max(1023),confirm:z.literal(true),dryRun:z.boolean().default(false)};
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fail=(code,message)=>{throw new DomainError(code,message);};
async function session(service,a,signal){
 const s=navigationEvidence(service),reads=[];
 const check=()=>{if(signal?.aborted)fail('REQUEST_CANCELLED','Remoteseiten-Abfrage abgebrochen.');if(!s.bridge.connected||s.bridge.compatible!==true||s.bridge.state?.buildId!==a.expectedScope.buildId||s.bridge.state?.extensionInstanceId!==a.expectedScope.extensionInstanceId)fail('STALE_TARGET','Extension-Build oder Instanz entspricht nicht dem Auftrag.');};
 const read=async path=>{check();const r=await s.read(path);check();if(r.success!==true||r.verified!==true||!Number.isSafeInteger(r.observedRevision)||r.observedRevision<=0||typeof r.context!=='string')fail('OBSERVATION_NOT_READY','Beobachteter Remoteseiten-/Ownerwert fehlt.');reads.push({path,value:r.value,context:r.context,observedRevision:r.observedRevision});return r;};
 const scope=await inventoryScope({read},s.bridge);if(scope.anchor.project!==a.expectedScope.project||scope.anchor.projectRootId!==a.expectedScope.projectRootId)fail('STALE_TARGET','Anderes Projekt als im Auftrag.');
 const owner=a.binding.deviceHandle,remote=owner+'.remote';
 const paths={channelId:'cursorTrack.channelId',exists:owner+'.exists',name:owner+'.name',position:owner+'.position',pageNames:remote+'.pageNames',pageCount:remote+'.pageCount',selectedPageIndex:remote+'.selectedPageIndex'};
 const pass=async()=>{
  await scope.check();check();const data={};for(const [key,path] of Object.entries(paths))data[key]=await read(path);
  if(data.channelId.value!==a.binding.trackId||data.exists.value!==true||data.name.value!==a.binding.deviceName||data.position.value!==a.binding.devicePosition||data.name.context!==a.binding.context)fail('STALE_TARGET','Vorab gebundener Devicebank-Owner wurde geändert.');
  const names=data.pageNames.value,count=data.pageCount.value,index=data.selectedPageIndex.value;
  if(!Array.isArray(names)||names.some(n=>typeof n!=='string')||!Number.isSafeInteger(count)||count<0||count>1024||names.length!==count||!Number.isSafeInteger(index)||index<(count===0?-1:0)||index>count-1)fail('REMOTE_PAGE_STATE_INCOMPLETE','Seitennamen, Anzahl und ausgewählter Index widersprechen einander.');
  await scope.check();check();return {expectedScope:a.expectedScope,binding:a.binding,pageNames:names,pageCount:count,selectedPageIndex:index,indexContext:data.selectedPageIndex.context,revisions:Object.fromEntries(fields.map(f=>[f,data[f].observedRevision]))};
 };
 const sample=async()=>{const first=await pass(),second=await pass();if(!equal(first,second))fail('CONCURRENT_CHANGE','Zwei spätere Remoteseiten-Getterpässe stimmen nicht überein.');return second;};
 return {s,read,scope,check,sample,reads,paths,remote};
}
const meta={atomic:false,noAutomaticRetry:true,navigationPerformed:false,completeDeviceTreeVerified:false,parameterMappingVerified:false,persistenceVerified:false};
export async function readRemoteControlPages(service,input,{signal}={}){
 const a=z.object(remotePagesReadSchema).strict().parse(input),s=navigationEvidence(service);
 try{const q=await session(s,a,signal),snapshot=await q.sample();return {...meta,success:true,verified:true,executed:false,executionUnknown:false,state:'REMOTE_CONTROL_PAGES_READ',snapshot,matchingReadPasses:2,verificationScope:'registered_device_bank_owner_and_sampled_remote_page_metadata'};}
 catch(e){const unknown=navigationUnknown(s);return {...meta,success:false,verified:false,executed:unknown?null:false,executionUnknown:unknown,state:unknown?'EXECUTION_UNKNOWN':'REMOTE_PAGE_READ_STOPPED',error:{code:unknown?'EXECUTION_UNKNOWN':e.code??'READBACK_FAILED',message:e instanceof DomainError?e.message:'Remoteseiten-Abfrage konnte nicht sicher abgeschlossen werden.'}};}
}
export async function selectRemoteControlPage(service,input,{signal}={}){
 const a=z.object(remotePageSelectSchema).strict().parse(input),s=navigationEvidence(service);let receipt=null,dispatching=false;
 try{
  const q=await session(s,a.snapshot,signal),before=await q.sample();if(!equal(before,a.snapshot))fail('CONCURRENT_CHANGE','Caller-Snapshot ist nicht mehr aktuell.');if(a.index>=before.pageCount)fail('VALUE_OUT_OF_RANGE','Seite existiert nicht in der beobachteten Liste.');
  const preconditions=Object.values(q.paths).map(path=>q.reads.findLast(r=>r.path===path));
  for(const path of ['project.getRootTrackGroup.channelId','application.projectName','transport.isPlaying','transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled']){const r=await q.read(path);if(path.startsWith('transport.')&&r.value!==false)fail('TRANSPORT_WRITE_ACTIVE','Seitenwechsel nur gestoppt ohne Aufnahme/Automationsschreiben.');preconditions.push({path,value:r.value,context:r.context,observedRevision:r.observedRevision});}
  await q.scope.check();q.check();dispatching=true;receipt=await q.s.call({op:'set',path:q.paths.selectedPageIndex,value:a.index,context:before.indexContext,expectedCurrent:before.selectedPageIndex,expectedExtensionInstanceId:a.snapshot.expectedScope.extensionInstanceId,preconditions,confirm:true,dryRun:a.dryRun,tolerance:0});dispatching=false;
  if(a.dryRun){if(receipt.executed!==false)fail('DRY_RUN_EXECUTION_EVIDENCE_INVALID','DryRun-Nichtausführung nicht bestätigt.');if(receipt.success!==true)fail(receipt.error?.code??'READBACK_FAILED','Native DryRun-Vorbedingungen wurden abgewiesen.');return {...meta,success:true,verified:false,executed:false,executionUnknown:false,state:'DRY_RUN',previous:before,requested:a.index,receipts:[receipt]};}
  if(receipt.success!==true||receipt.verified!==true)fail(receipt.error?.code??'READBACK_FAILED','Native Seitenänderung nicht bestätigt.');
  const after=await q.sample();if(after.selectedPageIndex!==a.index||!equal(after.pageNames,before.pageNames)||after.pageCount!==before.pageCount||!equal(after.binding,before.binding))fail('READBACK_MISMATCH','Separate Seitensamples bestätigen Auswahl oder erhaltenen Owner nicht.');
  return {...meta,success:true,verified:true,executed:receipt.executed,executionUnknown:false,state:'TARGET_STATE_VERIFIED',previous:before,actual:after,receipts:[receipt],matchingReadPasses:2,verificationScope:'native_observed_index_and_two_separate_page_metadata_samples',freshParameterReadsRequired:true};
 }catch(e){const unknown=dispatching||navigationUnknown(s)||receipt?.executionUnknown===true||receipt?.executed===null;return {...meta,success:false,verified:false,executed:unknown?null:receipt?.executed??false,executionUnknown:unknown,state:unknown?'EXECUTION_UNKNOWN':'REMOTE_PAGE_SELECT_STOPPED',receipts:receipt?[receipt]:[],error:{code:unknown?'EXECUTION_UNKNOWN':e.code??'READBACK_FAILED',message:e instanceof DomainError?e.message:'Remoteseiten-Wechsel konnte nicht sicher abgeschlossen werden.'}};}
}
