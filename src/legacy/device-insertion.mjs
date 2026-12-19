import {DomainError,failure} from './core.mjs';
import {navigationEvidence,navigationUnknown} from './navigation-evidence.mjs';
import {inventoryScope} from './inventory-scope.mjs';
import {stableLocalFileDigest} from './local-file-evidence.mjs';
import {isAbsolute,win32,extname} from 'node:path';
const ok=r=>{if(!r?.success)throw new DomainError(r?.error?.code||'READBACK_FAILED','Device-Einfügung nicht bestätigt.',{result:r});return r;};
const labels=devices=>devices.map(d=>[d.id,d.name,d.type]);
export async function inspectDeviceSourceFile(source,{signal}={}){
 const path=source.path;if(typeof path!=='string'||(!isAbsolute(path)&&!win32.isAbsolute(path))||/^(?:\\\\|\/\/)/.test(path)||!['.bwdevice','.bwpreset'].includes(extname(path).toLowerCase())||source.expectedSha256!==undefined&&!/^[a-f0-9]{64}$/.test(source.expectedSha256))throw new DomainError('INVALID_DEVICE_FILE','Absoluter lokaler .bwdevice- oder .bwpreset-Pfad und optional gültiger SHA256 erforderlich.');return stableLocalFileDigest(path,{expectedSha256:source.expectedSha256,maxBytes:64*1024*1024,signal});
}
export async function insertDevice(service,a,{now=Date.now,pause=ms=>new Promise(r=>setTimeout(r,ms)),signal}={}){
 const s=navigationEvidence(service);let command=null,submitted=false,device=null,sourceFile=null;
 try{
  if(a.source.kind==='file'){
   const path=a.source.path;
   if(typeof path!=='string'||(!isAbsolute(path)&&!win32.isAbsolute(path))||/^(?:\\\\|\/\/)/.test(path)||!['.bwdevice','.bwpreset'].includes(extname(path).toLowerCase()))throw new DomainError('INVALID_DEVICE_FILE','Absoluter lokaler .bwdevice- oder .bwpreset-Pfad erforderlich; keine URL/Netzwerkfreigabe.');
   sourceFile=await inspectDeviceSourceFile(a.source,{signal});
  }
  const scope=await inventoryScope(s,s.bridge),track=await s.focusTrack(a.track);
  if(track.isMaster)throw new DomainError('MASTER_INSERT_FORBIDDEN','Dieses Einfügewerkzeug verlangt einen regulären Zieltrack.');
  const before=await s.listDevices({id:track.id});await scope.check();
  const fresh=await s.focusTrack({id:track.id});if(fresh.name!==track.name)throw new DomainError('STALE_TARGET','Trackname während Vorbereitung geändert.');
  const path='cursorTrack.endOfDeviceChainInsertionPoint',inspected=ok(await s.call({op:'inspect',path}));
  const methods={bitwig:'insertBitwigDevice',vst2:'insertVST2Device',vst3:'insertVST3Device',clap:'insertCLAPDevice',file:'insertFile'};
  if(signal?.aborted)throw new DomainError('REQUEST_CANCELLED','Geräteeinfügung abgebrochen.');
  if(sourceFile)sourceFile=await stableLocalFileDigest(sourceFile.path,{expectedSha256:sourceFile.sha256,maxBytes:64*1024*1024,signal});
  submitted=!a.dryRun;
  command=await s.call({op:'invoke',path,method:methods[a.source.kind],args:[a.source.kind==='file'?sourceFile.path:a.source.id],context:inspected.data.context,confirm:true,dryRun:a.dryRun,preconditions:[
   {path:'application.projectName',value:scope.anchor.project},{path:'project.getRootTrackGroup.channelId',value:scope.anchor.projectRootId,observedRevision:scope.anchor.rootRevision},
   {path:'cursorTrack.channelId',value:track.id},{path:'cursorTrack.exists',value:true},{path:'cursorTrack.name',value:track.name},{path:'devices.itemCount',value:before.count}
  ]});submitted=false;
  if(a.dryRun||command.executed!==true||command.executionUnknown===true)return {...command,...(sourceFile?{sourceFile,sourceBytesConsumedByBitwigVerified:false}: {})};
  const deadline=now()+5000;let after,passes=0;
  do{
   await scope.check();after=await s.listDevices({id:track.id});await scope.check();
   const matched=after.count===before.count+1&&after.devices.at(-1)?.name===a.expectedDeviceName&&JSON.stringify(labels(after.devices.slice(0,-1)))===JSON.stringify(labels(before.devices));
   if(matched){device=after.devices.at(-1);passes++;}else passes=0;
   if(passes===2)return {success:true,verified:true,executed:true,state:'TARGET_STATE_VERIFIED',trackId:track.id,device,beforeCount:before.count,actualCount:after.count,verificationScope:'two_later_chain_inventories_exact_append_labels',pluginStateVerified:false,audioVerified:false,noAutomaticRetry:true,...(sourceFile?{sourceFile,sourceBytesConsumedByBitwigVerified:false}: {})};
   await pause(80);
  // A completed first matching inventory must get its independent second
  // sample even if slow paging consumed the soft start-more-reads budget.
  }while(now()<deadline||passes===1);
  throw new DomainError('READBACK_MISMATCH','Ausgeführter Insert ohne zwei bestätigte Ketteninventuren; nicht wiederholen.',{beforeCount:before.count,actualCount:after?.count});
 }catch(e){
  const uncertain=navigationUnknown(s)||submitted||e.details?.result?.executionUnknown===true;
  return {...failure(e),executed:command?.executed===true?true:uncertain?null:false,executionUnknown:uncertain,mainCommandExecutionKnown:command?.executed===true,dispatchReceipt:command,device,noAutomaticRetry:true,...(sourceFile?{sourceFile,sourceBytesConsumedByBitwigVerified:false}: {})};
 }
}
