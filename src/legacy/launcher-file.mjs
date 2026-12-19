import {z} from 'zod';
import {lstat,realpath,open} from 'node:fs/promises';
import {resolve,extname,isAbsolute,win32} from 'node:path';
import {createHash} from 'node:crypto';
import {batchScope} from './batch.mjs';
import {DomainError} from './core.mjs';
import {inventoryScope} from './inventory-scope.mjs';
import {navigationEvidence,navigationUnknown} from './navigation-evidence.mjs';
import {equivalentContent} from './tracks.mjs';

export const launcherFileSchema={expectedScope:batchScope,trackId:z.string().min(1),expectedTrackName:z.string().min(1),sceneIndex:z.number().int().nonnegative().max(2147483647),source:z.object({path:z.string().min(1).max(1024),sha256:z.string().regex(/^[a-f0-9]{64}$/)}).strict(),expectedClipName:z.string().min(1).max(256),disarmTarget:z.boolean().optional(),confirm:z.literal(true),dryRun:z.boolean().default(false)};
const maxBytes=8*1024*1024,active=['isPlaying','isRecording','isPlaybackQueued','isRecordingQueued','isStopQueued'];
const transport=['transport.isPlaying','transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled'];
const fail=(code,message,result)=>{throw new DomainError(code,message,result?{result}:{});};
const checked=r=>{if(r?.success!==true)fail(r?.error?.code||'READBACK_FAILED','Launcher-Dateiimport nicht bestätigt.',r);return r;};
const local=p=>typeof p==='string'&&(isAbsolute(p)||win32.isAbsolute(p))&&!/^(?:\\\\|\/\/)/.test(p)&&!/[\0\r\n]/.test(p)&&!(process.platform==='win32'&&p.slice(2).includes(':'));
const samePath=(a,b)=>process.platform==='win32'?a.toLowerCase()===b.toLowerCase():a===b;

// Bounded container validation only. Neither this nor the digest proves that
// Bitwig can import the format, or that the resulting clip has these contents.
export function fileContainer(bytes,extension){
 if(['.mid','.midi'].includes(extension)){
  if(bytes.length<22||bytes.toString('ascii',0,4)!=='MThd'||bytes.readUInt32BE(4)!==6||bytes.readUInt16BE(8)!==0||bytes.readUInt16BE(10)!==1||bytes.readUInt16BE(12)===0||(bytes.readUInt16BE(12)&0x8000)!==0||bytes.toString('ascii',14,18)!=='MTrk'||bytes.readUInt32BE(18)!==bytes.length-22||bytes.length===22)fail('INVALID_IMPORT_FILE','Nur einspuriger SMF-0-Container mit PPQ und genau einem MTrk erlaubt.');
  return {kind:'midi',format:0,tracks:1,ppq:bytes.readUInt16BE(12),eventStreamDecoded:false};
 }
 if(extension!=='.wav'||bytes.length<44||bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WAVE'||bytes.readUInt32LE(4)!==bytes.length-8)fail('INVALID_IMPORT_FILE','Nur SMF0 oder RIFF/WAVE-PCM-Dateien erlaubt.');
 let position=12,fmt,data;
 while(position<bytes.length){if(position+8>bytes.length)fail('INVALID_IMPORT_FILE','Abgeschnittener WAV-Chunk.');const tag=bytes.toString('ascii',position,position+4),size=bytes.readUInt32LE(position+4),start=position+8,end=start+size;if(end>bytes.length)fail('INVALID_IMPORT_FILE','Ungültige WAV-Chunkgröße.');if(tag==='fmt '){if(fmt||size!==16)fail('INVALID_IMPORT_FILE','Ein einfacher PCM-fmt-Chunk erforderlich.');fmt={encoding:bytes.readUInt16LE(start),channels:bytes.readUInt16LE(start+2),sampleRate:bytes.readUInt32LE(start+4),byteRate:bytes.readUInt32LE(start+8),blockAlign:bytes.readUInt16LE(start+12),bits:bytes.readUInt16LE(start+14)};}if(tag==='data'){if(data!==undefined)fail('INVALID_IMPORT_FILE','Nur ein WAV-data-Chunk erlaubt.');data=size;}position=end+(size%2);}
 if(position!==bytes.length||!fmt||fmt.encoding!==1||![1,2].includes(fmt.channels)||![16,24].includes(fmt.bits)||fmt.sampleRate<8000||fmt.sampleRate>192000||fmt.blockAlign!==fmt.channels*fmt.bits/8||fmt.byteRate!==fmt.sampleRate*fmt.blockAlign||!data||data%fmt.blockAlign)fail('INVALID_IMPORT_FILE','WAV muss mono/stereo PCM16/24 mit konsistenten Größen sein.');
 return {kind:'audio',container:'RIFF/WAVE',...fmt,frames:data/fmt.blockAlign,audioDecoded:false};
}
export async function inspectLauncherFile(source){
 if(!local(source.path)||!['.mid','.midi','.wav'].includes(extname(source.path).toLowerCase()))fail('INVALID_IMPORT_FILE','Absoluter lokaler .mid/.midi/.wav-Pfad erforderlich.');
 let handle;
 try{
  const canonical=await realpath(source.path),entry=await lstat(source.path);
  if(entry.isSymbolicLink()||!entry.isFile()||!samePath(canonical,resolve(source.path))||!local(canonical))fail('INVALID_IMPORT_FILE','Nur reguläre lokale Dateien ohne Symlink-/Junction-Umleitung erlaubt.');
  handle=await open(canonical,'r');const before=await handle.stat({bigint:true});
  if(!before.isFile()||before.size<1n||before.size>BigInt(maxBytes))fail('INVALID_IMPORT_FILE','Dateigröße muss zwischen1Byte und8MiB liegen.');
  const bytes=Buffer.alloc(Number(before.size));let offset=0;while(offset<bytes.length){const n=(await handle.read(bytes,offset,bytes.length-offset,offset)).bytesRead;if(!n)fail('IMPORT_FILE_CHANGED','Datei während des Lesens gekürzt.');offset+=n;}
  const after=await handle.stat({bigint:true}),current=await lstat(canonical,{bigint:true});
  if(['dev','ino','size','mtimeNs','ctimeNs'].some(k=>before[k]!==after[k]||after[k]!==current[k])||!samePath(await realpath(source.path),canonical))fail('IMPORT_FILE_CHANGED','Quelldatei während Prüfung geändert.');
  const sha256=createHash('sha256').update(bytes).digest('hex');if(sha256!==source.sha256)fail('IMPORT_FILE_CHANGED','SHA256 entspricht nicht der ausdrücklich erwarteten Quelldatei.');
  return {path:canonical,sha256,bytes:bytes.length,container:fileContainer(bytes,extname(canonical).toLowerCase()),bitwigFormatAcceptanceVerified:false};
 }catch(e){if(e instanceof DomainError)throw e;fail('IMPORT_FILE_UNREADABLE','Lokale Importdatei nicht sicher lesbar.');}finally{await handle?.close();}
}
const preserved=n=>{const {isSelected,...rest}=n;return rest;};
export async function importLauncherFile(service,input,inventory,{signal}={}){
 const parsed=z.object(launcherFileSchema).strict().safeParse(input);
 if(!parsed.success)return {success:false,verified:false,executed:false,executionUnknown:false,error:{code:'INVALID_ARGUMENTS',message:'Dateiimportauftrag entspricht nicht dem Schema.'}};
 const a=parsed.data,s=navigationEvidence(service);let receipt,attempted=false,scope,file,before,disarmAttempted=false,trackDisarmVerified=false;const preparationEffects=[];
 const check=()=>{if(signal?.aborted)fail('REQUEST_CANCELLED','Import abgebrochen.');if(!s.bridge?.connected||s.bridge.compatible!==true)fail('BITWIG_NOT_CONNECTED','Passende Bitwig-Verbindung erforderlich.');if(s.bridge.state?.buildId!==a.expectedScope.buildId||s.bridge.state?.extensionInstanceId!==a.expectedScope.extensionInstanceId)fail('STALE_EXTENSION_INSTANCE','Build/Instanz geändert.');if(s.bridge.state?.launcherFileImportVersion!==1)fail('BITWIG_API_UNSUPPORTED','Geladene Extension unterstützt den Dateiimportschutz noch nicht.');};
 const stopped=async()=>{for(const path of transport){check();if(checked(await s.read(path)).value!==false)fail('TRANSPORT_ACTIVE','Import nur gestoppt ohne Aufnahme oder Automationsschreiben.');}};
 const snapshot=async()=>{check();const r=await inventory(s,{id:a.trackId});if(!r.complete||!Array.isArray(r.items)||r.items.length!==r.totalItems)fail('SNAPSHOT_INCOMPLETE','Vollständige Slot-Inventur erforderlich.');await scope.check();return r;};
 const base=()=>({source:file??null,target:{trackId:a.trackId,sceneIndex:a.sceneIndex},nativeResult:receipt??null,preparationEffects,trackDisarmVerified,noAutomaticRetry:true,atomic:false,contentVerified:false,sourceBytesConsumedByBitwigVerified:false,persistenceVerified:false,audioVerified:false});
 try{
  check();file=await inspectLauncherFile(a.source);scope=await inventoryScope(s,s.bridge);if(scope.anchor.project!==a.expectedScope.project||scope.anchor.projectRootId!==a.expectedScope.projectRootId)fail('STALE_TARGET','Erwartetes Projekt nicht geöffnet.');await stopped();
  const track=await s.track({id:a.trackId});if(track.isMaster||track.id!==a.trackId||track.name!==a.expectedTrackName)fail('STALE_TARGET','Regulärer Zieltrack nicht bestätigt.');
  before=await snapshot();const target=before.items.find(x=>x.sceneIndex===a.sceneIndex);
  // launcherItems enumerates in-range slots but exposes no exists field.
  // The separate pinned native launcherSlotState below verifies exists=true.
  if(!target)fail('CLIP_NOT_FOUND','Zielslot fehlt.');if(target.hasContent!==false)fail('CLIP_OVERWRITE_FORBIDDEN','Dateiimport überschreibt keine vorhandenen Clips.');if(active.some(k=>target[k]!==false))fail('CLIP_ACTIVE','Zielslot aktiv oder nicht vollständig beobachtet.');
  if(a.dryRun)return {...base(),success:true,verified:false,executed:false,executionUnknown:false,state:'DRY_RUN',expectedClipName:a.expectedClipName,preparationNavigationPerformed:true,nativeImportDispatched:false};
  // Re-selecting even the same channel can trigger Bitwig's automatic arm.
  // Keep an already correct cursor binding; fresh reads and the native scope
  // preconditions below still guard every identity before the file call.
  if(checked(await s.read('cursorTrack.channelId')).value!==a.trackId)await s.focusTrack({id:a.trackId});
  const targetExists=checked(await s.read('launcherTarget.track.exists')).value;
  if(targetExists!==true||checked(await s.read('launcherTarget.track.channelId')).value!==a.trackId)checked(await s.call({op:'launcherBindTrack',scope:'launcherTarget',trackId:a.trackId}));
  checked(await s.set('launcherTarget.track.isPinned',true));await s.page('launcherTarget.bank.scrollPosition',a.sceneIndex);
  const bound=checked(await s.call({op:'launcherSlotState',scope:'launcherTarget'})).data;
  if(bound.trackId!==a.trackId||bound.trackPinned!==true||bound.sceneIndex!==a.sceneIndex||bound.offset!==a.sceneIndex||bound.slotCount!==before.totalItems||bound.project!==scope.anchor.project||bound.exists!==true||bound.hasContent!==false||active.some(k=>bound[k]!==false)||bound.name!==target.name)fail('STALE_TARGET','Gepinnter Zielslot passt nicht zur unabhängigen Inventur.');
  // Explicit opt-in only. Do this after all cursor navigation, which can
  // auto-arm a channel. Never re-arm or hide a completed preparation setter.
  if(a.disarmTarget===true){
   await stopped();await scope.check();check();const arm=checked(await s.read('launcherTarget.track.arm'));
   if(typeof arm.value!=='boolean')fail('OBSERVATION_NOT_READY','Arm-Status nicht beobachtet.');
   if(arm.value){
    const guards=[];
    for(const [path,value] of [['application.projectName',scope.anchor.project],['project.getRootTrackGroup.channelId',scope.anchor.projectRootId],['launcherTarget.track.exists',true],['launcherTarget.track.channelId',a.trackId],['launcherTarget.track.name',a.expectedTrackName],['launcherTarget.track.isPinned',true],['launcherTarget.bank.itemCount',before.totalItems],['launcherTarget.bank.scrollPosition',a.sceneIndex],['launcherTarget.slot.exists',true],['launcherTarget.slot.sceneIndex',a.sceneIndex],...transport.map(path=>[path,false])]){
     const sample=checked(await s.read(path));if(!equivalentContent(sample.value,value))fail('STALE_TARGET','Importziel vor Entschärfen geändert.');if(!Number.isSafeInteger(sample.observedRevision)||sample.observedRevision<1)fail('OBSERVATION_NOT_READY','Entschärfungs-Scope nicht beobachtet.');guards.push({path,value,observedRevision:sample.observedRevision,...(sample.context?{context:sample.context}:{})});
    }
    check();disarmAttempted=true;let disarm;
    try{disarm=await s.set('launcherTarget.track.arm',false,{expectedCurrent:true,expectedExtensionInstanceId:a.expectedScope.extensionInstanceId,preconditions:guards,tolerance:0});}
    catch(e){if(e.details?.result){preparationEffects.push({property:'arm',result:e.details.result});disarmAttempted=false;}throw e;}
    preparationEffects.push({property:'arm',result:disarm});disarmAttempted=false;checked(disarm);
    if(disarm.verified!==true||disarm.executed!==true||!Number.isInteger(disarm.getterPasses)||disarm.getterPasses<2||disarm.actual!==false)fail('READBACK_MISMATCH','Entschärfen nicht durch spätere Getter bestätigt.',disarm);
   }
   if(checked(await s.read('launcherTarget.track.arm')).value!==false)fail('TRACK_ARMED','Zieltrack weiterhin scharfgeschaltet.');trackDisarmVerified=true;
   await stopped();await scope.check();check();
  }
  const paths=['application.projectName','project.getRootTrackGroup.channelId','launcherTarget.track.exists','launcherTarget.track.channelId','launcherTarget.track.name','launcherTarget.track.isPinned','launcherTarget.track.arm','launcherTarget.bank.itemCount','launcherTarget.bank.scrollPosition','launcherTarget.slot.exists','launcherTarget.slot.sceneIndex',...transport],preconditions=[];
  for(const path of paths){check();const v=checked(await s.read(path));if(!Number.isSafeInteger(v.observedRevision)||v.observedRevision<1)fail('OBSERVATION_NOT_READY','Import-Scope noch nicht beobachtet.');preconditions.push({path,value:v.value,observedRevision:v.observedRevision});}
  if(preconditions.find(x=>x.path==='launcherTarget.track.name').value!==a.expectedTrackName||preconditions.find(x=>x.path==='launcherTarget.track.arm').value!==false)fail('TRACK_ARMED','Trackname geändert oder Zieltrack scharfgeschaltet; kein Import.');
  await stopped();await scope.check();check();await inspectLauncherFile(a.source);
  attempted=true;receipt=await s.call({op:'importLauncherFile',filePath:file.path,sha256:file.sha256,fileBytes:file.bytes,expectedClipName:a.expectedClipName,beforeTarget:bound,project:scope.anchor.project,projectRootId:scope.anchor.projectRootId,preconditions,expectedExtensionInstanceId:a.expectedScope.extensionInstanceId,confirm:true});attempted=false;
  checked(receipt);if(receipt.verified!==true||receipt.executed!==true||!Number.isInteger(receipt.getterPasses)||receipt.getterPasses<2)fail('READBACK_MISMATCH','Native Inhaltsbeobachtungen nicht bestätigt.',receipt);
  const first=await snapshot(),last=await snapshot();
  const matches=after=>{const dst=after.items.find(n=>n.sceneIndex===a.sceneIndex);return after.totalItems===before.totalItems&&dst?.hasContent===true&&dst.name===a.expectedClipName&&active.every(k=>dst[k]===false)&&equivalentContent(after.items.filter(n=>n.sceneIndex!==a.sceneIndex).map(preserved),before.items.filter(n=>n.sceneIndex!==a.sceneIndex).map(preserved));};
  if(!matches(first)||!matches(last)||!equivalentContent(first.items.map(preserved),last.items.map(preserved)))fail('READBACK_MISMATCH','Zielinhalt/Name oder Erhalt anderer Slots nicht zweimal bestätigt.');
  await stopped();await scope.check();check();
  return {...base(),success:true,verified:true,executed:true,executionUnknown:false,state:'TARGET_STATE_VERIFIED',verificationScope:'empty_slot_to_content_presence_expected_name_and_other_slot_metadata',actualTarget:last.items.find(n=>n.sceneIndex===a.sceneIndex),otherSlotsPreserved:true,inventoryPasses:2};
 }catch(e){receipt??=attempted?e.details?.result:undefined;const unknown=navigationUnknown(s)||attempted&&!receipt||disarmAttempted||preparationEffects.some(x=>x.result?.executionUnknown===true||x.result?.executed===null)||receipt?.executionUnknown===true||receipt?.executed===null;return {...base(),success:false,verified:false,executed:receipt?.executed===true||preparationEffects.some(x=>x.result?.executed===true)?true:unknown?null:false,executionUnknown:unknown,state:unknown?'EXECUTION_UNKNOWN':'IMPORT_STOPPED',mainCommandExecutionKnown:receipt?.executed===true,error:{code:unknown?'EXECUTION_UNKNOWN':e.code||'IMPORT_FAILED',message:e instanceof DomainError?e.message:'Dateiimport konnte nicht sicher abgeschlossen werden.'}};}
}
