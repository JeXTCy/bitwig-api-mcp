import {z} from 'zod';
import {batchScope} from './batch.mjs';
import {DomainError} from './core.mjs';
import {inventoryScope} from './inventory-scope.mjs';
import {navigationEvidence,navigationUnknown} from './navigation-evidence.mjs';

const beat=z.number().finite(),requestedBeat=beat.min(0);
const region=z.object({playStart:beat,playStop:beat,loopStart:beat,loopLength:beat,loopEnabled:z.boolean()}).strict();
const changes=z.object({playStart:requestedBeat.optional(),playStop:requestedBeat.optional(),loopStart:requestedBeat.optional(),loopLength:requestedBeat.positive().optional(),loopEnabled:z.boolean().optional()}).strict().refine(a=>Object.keys(a).length>0,'Mindestens ein Clip-Wert erforderlich.');
const bound={cursor:z.enum(['track','selection']).default('track'),context:z.string().min(1).max(65536)};
export const clipPlayRangeSchema={expectedScope:batchScope,request:z.discriminatedUnion('action',[
 z.object({...bound,action:z.literal('read')}).strict(),
 z.object({...bound,action:z.literal('update'),expectedCurrent:region,changes,confirm:z.literal(true),dryRun:z.boolean().default(false)}).strict()
])};
const fields={playStart:'getPlayStart',playStop:'getPlayStop',loopStart:'getLoopStart',loopLength:'getLoopLength',loopEnabled:'isLoopEnabled'};
const transport=['transport.isPlaying','transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled'];
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fail=(code,message,result)=>{throw new DomainError(code,message,result?{result}:{});};
const checked=r=>{if(r?.success!==true||r.verified!==true)fail(r?.error?.code||'READBACK_FAILED','Clip-Wert oder Scope ist nicht verifiziert.',r);return r;};
// Preserve a bounded diagnostic cause without filling in missing execution
// fields. In particular, a legacy stale guard remains UNKNOWN until it has
// actual getter-entry/return evidence; this is not a recovery mechanism.
function underlyingNativeFailure(error){
 const result=error?.details?.result;
 if(!result||typeof result!=='object'||!(/^[A-Z_]{1,80}$/).test(result.error?.code??''))return {};
 const validExecuted=Object.hasOwn(result,'executed')&&(result.executed===null||typeof result.executed==='boolean');
 const validUnknown=typeof result.executionUnknown==='boolean';
 return {underlyingNativeFailure:{code:result.error.code,...((/^[A-Z_]{1,80}$/).test(result.state??'')?{state:result.state}:{}),executedReported:validExecuted,executionUnknownReported:validUnknown,...(validExecuted?{executed:result.executed}:{}),...(validUnknown?{executionUnknown:result.executionUnknown}:{}),nativeCallEvidenceAvailable:typeof result.nativeCallEvidence?.available==='boolean'?result.nativeCallEvidence.available:null}};
}

export async function clipPlayRange(service,input,{signal}={}){
 const parsed=z.object(clipPlayRangeSchema).strict().safeParse(input);
 if(!parsed.success)return {success:false,verified:false,executed:false,executionUnknown:false,error:{code:'INVALID_ARGUMENTS',message:'Clip-Wiedergabeauftrag entspricht nicht dem veröffentlichten Schema.'}};
 const a=parsed.data,r=a.request,receipts=[];let attempted=null,knownExecuted=false,scope,before;
 const s=navigationEvidence(service),root=r.cursor==='selection'?'launcherSelection':'clip',slot=r.cursor==='selection'?root+'.slot':root+'.clipLauncherSlot';
 const identityPaths=[root+'.exists',root+'.track.channelId',slot+'.exists',slot+'.sceneIndex',slot+'.name',slot+'.hasContent',...(r.cursor==='track'?[root+'.isPinned']:[])];
 const checkCancellation=()=>{if(signal?.aborted)fail('REQUEST_CANCELLED','Clip-Auftrag wurde abgebrochen; keine weiteren Zugriffe.');};
 const checkVersion=()=>{if(s.bridge?.state?.clipPlaybackGuardVersion!==1)fail('BITWIG_API_UNSUPPORTED','Geladene Extension stellt den erforderlichen Clip-Wiedergabeschutz noch nicht bereit.');};
 const checkBridge=()=>{if(!s.bridge?.connected||s.bridge.compatible!==true)fail('BITWIG_NOT_CONNECTED','Verbundenen passenden Bitwig-Build zuerst prüfen.');if(s.bridge.state?.buildId!==a.expectedScope.buildId||s.bridge.state?.extensionInstanceId!==a.expectedScope.extensionInstanceId)fail('STALE_EXTENSION_INSTANCE','Build oder Extension-Instanz passt nicht zum erwarteten Scope.');};
 const sample=async()=>{
  checkCancellation();checkBridge();checkVersion();
  const binding=checked(await s.call({op:'clipPlayRangeBinding',cursor:r.cursor,context:r.context,expectedExtensionInstanceId:a.expectedScope.extensionInstanceId}));
  if(binding.context!==r.context||binding.bindingRoot!==root||binding.bindingGuardVersion!==1)fail('STALE_TARGET','Native Clip-Cursorbindung ist nicht bestätigt.');
  checkBridge();await scope.check();const identity={},revisions={},values={},contexts={};
  for(const path of identityPaths){checkCancellation();const v=checked(await s.read(path));identity[path]=v.value;revisions[path]=v.observedRevision;if(!Number.isSafeInteger(v.observedRevision)||v.observedRevision<1)fail('OBSERVATION_NOT_READY','Clip-Identität ist noch nicht beobachtet.');}
  if(identity[root+'.exists']!==true||identity[slot+'.exists']!==true||identity[slot+'.hasContent']!==true||typeof identity[root+'.track.channelId']!=='string'||!identity[root+'.track.channelId']||!Number.isSafeInteger(identity[slot+'.sceneIndex'])||identity[slot+'.sceneIndex']<0||typeof identity[slot+'.name']!=='string'||r.cursor==='track'&&identity[root+'.isPinned']!==true)fail('CLIP_NOT_BOUND','Vorhandenen Launcher-Clip zuerst explizit binden.');
  for(const [field,getter]of Object.entries(fields)){checkCancellation();const path=root+'.'+getter,v=checked(await s.read(path));if(v.context!==r.context)fail('STALE_TARGET','Clip-Cursorbindung oder Rasterkontext wurde geändert.');values[field]=v.value;revisions[path]=v.observedRevision;contexts[field]=v.context;if(!Number.isSafeInteger(v.observedRevision)||v.observedRevision<1)fail('OBSERVATION_NOT_READY','Clip-Wiedergabewert ist noch nicht beobachtet.');}
  if(!region.safeParse(values).success)fail('READBACK_FAILED','Öffentliche Clip-Wiedergabewerte sind nicht vollständig lesbar.');
  await scope.check();checkBridge();return {identity,revisions,values,contexts};
 };
 const sameIdentity=(first,last)=>{
  if(!equal(first.identity,last.identity)||identityPaths.some(p=>first.revisions[p]!==last.revisions[p]))fail('STALE_TARGET','Clip-Identität oder ihre Beobachtungsrevision wurde geändert.');
 };
 const stable=async()=>{const first=await sample(),last=await sample();sameIdentity(first,last);if(!equal(first.values,last.values)||Object.keys(fields).some(f=>first.revisions[root+'.'+fields[f]]!==last.revisions[root+'.'+fields[f]]))fail('CONCURRENT_CHANGE','Clip-Wiedergabewerte wurden während des Lesens geändert.');return last;};
 const stopped=async()=>{for(const path of transport){checkCancellation();const v=checked(await s.read(path));if(v.value!==false)fail('TRANSPORT_ACTIVE','Clip-Grenzen nur bei gestopptem Transport ohne Aufnahme oder Automationsschreiben ändern.');}};
 const base=()=>({cursor:r.cursor,bindingRoot:root,context:r.context,scope:scope?.anchor??null,receipts,knownExecutedFields:receipts.filter(x=>x.result.executed===true).map(x=>x.field),atomic:false,noAutomaticRetry:true,verificationScope:'public_clip_playback_values_in_bound_launcher_cursor',unit:'beats',playStopInterpretation:'public_Clip_getPlayStop_value_no_absolute_timeline_inference',clipContentVerifiedUnchanged:false,arrangerTimelineVerified:false,persistenceVerified:false});
 try{
  checkCancellation();checkBridge();checkVersion();scope=await inventoryScope(s,s.bridge);
  if(scope.anchor.project!==a.expectedScope.project||scope.anchor.projectRootId!==a.expectedScope.projectRootId)fail('STALE_TARGET','Erwartetes Projekt passt nicht zur Clip-Bindung.');
  before=await stable();
  if(r.action==='read')return {...base(),success:true,verified:true,executed:false,executionUnknown:false,state:'TARGET_STATE_VERIFIED',values:before.values,identity:before.identity,valueRevisions:before.revisions,samples:2};
  if(!equal(before.values,r.expectedCurrent))fail('CONCURRENT_CHANGE','Vollständige frische Clip-Vorwerte stimmen nicht überein.');
  await stopped();
  const plan=Object.keys(fields).filter(f=>Object.hasOwn(r.changes,f)).map(field=>({field,path:root+'.'+fields[field],previous:before.values[field],requested:r.changes[field]}));
  if(r.dryRun)return {...base(),success:true,verified:false,executed:false,executionUnknown:false,state:'DRY_RUN',values:before.values,plan,preparationNavigationPerformed:false};
  let current=before;
  for(const step of plan){
   await stopped();const fresh=await stable();sameIdentity(before,fresh);
   if(!equal(current.values,fresh.values)||!equal(current.revisions,fresh.revisions))fail('CONCURRENT_CHANGE','Clip-Vorwerte oder Revisionen vor dem nächsten Setter geändert.');
   const preconditions=[{path:'project.getRootTrackGroup.channelId',value:scope.anchor.projectRootId},{path:'application.projectName',value:scope.anchor.project},...identityPaths.map(path=>({path,value:fresh.identity[path]})),...Object.keys(fields).map(field=>({path:root+'.'+fields[field],value:fresh.values[field]})),...transport.map(path=>({path,value:false}))];
   checkCancellation();
   attempted=step;
   const result=await s.call({op:'set',path:step.path,mode:'normalized',value:step.requested,context:r.context,expectedCurrent:fresh.values[step.field],tolerance:1e-6,expectedExtensionInstanceId:a.expectedScope.extensionInstanceId,clipPlaybackGuard:{cursor:r.cursor,context:r.context},preconditions});
   receipts.push({field:step.field,previous:step.previous,requested:step.requested,result});attempted=null;knownExecuted||=result.executed===true;
   checked(result);if(!Number.isInteger(result.getterPasses)||result.getterPasses<2||result.clipPlaybackGuardVerified!==true)fail('READBACK_FAILED','Zwei spätere native Getterpässe mit Clip-Bindungsschutz sind nicht belegt.');
   const after=await stable();sameIdentity(before,after);const desired={...fresh.values,[step.field]:step.requested};
   if(Object.keys(fields).some(f=>typeof desired[f]==='number'?Math.abs(after.values[f]-desired[f])>1e-6:after.values[f]!==desired[f]))fail('READBACK_MISMATCH','Clip-Zielwert oder unveränderte übrige Wiedergabewerte nicht bestätigt.');
   if(Object.keys(fields).some(f=>f!==step.field&&fresh.revisions[root+'.'+fields[f]]!==after.revisions[root+'.'+fields[f]]))fail('CONCURRENT_CHANGE','Ein anderer Clip-Wert wurde während des Setters geändert.');
   current=after;
  }
  await stopped();await scope.check();checkBridge();
  return {...base(),success:true,verified:true,executed:knownExecuted,executionUnknown:false,state:'TARGET_STATE_VERIFIED',previous:before.values,values:current.values,valueRevisions:current.revisions,fieldsVerified:plan.map(p=>p.field)};
 }catch(e){
  if(attempted){const result=e.details?.result??{success:false,verified:false,executed:null,executionUnknown:true,state:'EXECUTION_UNKNOWN'};receipts.push({field:attempted.field,previous:attempted.previous,requested:attempted.requested,result});knownExecuted||=result.executed===true;}
  const unknown=navigationUnknown(s)||receipts.some(x=>x.result.executed===null||x.result.executionUnknown===true);
  return {...base(),success:false,verified:false,executed:knownExecuted?true:unknown?null:false,mainCommandExecutionKnown:knownExecuted,executionUnknown:unknown,state:unknown?'EXECUTION_UNKNOWN':'CLIP_PLAY_RANGE_STOPPED',...(before?{previous:before.values}:{}),error:{code:unknown?'EXECUTION_UNKNOWN':e.code||'CLIP_PLAY_RANGE_FAILED',message:e instanceof DomainError?e.message:'Clip-Auftrag konnte nicht sicher abgeschlossen werden.',...underlyingNativeFailure(e)}};
 }
}
