import {z} from 'zod';
import {batchScope} from './batch.mjs';
import {DomainError} from './core.mjs';
import {navigationEvidence,navigationUnknown} from './navigation-evidence.mjs';

const mode=z.enum(['AUTO','PRE','POST']),values=z.object({sendMode:mode,enabled:z.boolean()}).strict();
const target={path:z.string().regex(/^(?:tracks\.\d+|cursorTrack)$/).max(1024),expectedChannelId:z.string().min(1).max(256),sendIndex:z.number().int().min(0).max(2147483647),expectedSendName:z.string().min(1).max(1024)};
export const sendControlsSchema={expectedScope:batchScope,request:z.discriminatedUnion('action',[
 z.object({...target,action:z.literal('read')}).strict(),
 z.object({...target,action:z.literal('update'),expectedCurrent:values,changes:z.object({sendMode:mode.optional(),enabled:z.boolean().optional()}).strict().refine(c=>Object.keys(c).length>0),confirm:z.literal(true),dryRun:z.boolean().default(false)}).strict()
])};
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b)),close=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&Math.abs(a-b)<=1e-6;
const fail=(code,message,result)=>{throw new DomainError(code,message,result?{result}:{});};
const checked=r=>{if(r?.success!==true||r.verified!==true)fail(r?.error?.code||'READBACK_FAILED','Send-Steuerung oder gebundener Scope ist nicht bestätigt.',r);return r;};
export async function configureSend(service,input,{signal}={}){
 const parsed=z.object(sendControlsSchema).strict().safeParse(input);
 if(!parsed.success)return{success:false,verified:false,executed:false,executionUnknown:false,error:{code:'INVALID_ARGUMENTS',message:'Send-Steuerungsauftrag verletzt sein Schema.'}};
 const a=parsed.data,r=a.request,s=navigationEvidence(service),receipts=[];let before,current,attempted;
 const guard=()=>{
  if(signal?.aborted)fail('REQUEST_CANCELLED','Send-Auftrag wurde abgebrochen.');
  if(!s.bridge?.connected||s.bridge.compatible!==true)fail('BITWIG_NOT_CONNECTED','Passende native Extension zuerst verbinden.');
  if(s.bridge.state?.buildId!==a.expectedScope.buildId||s.bridge.state?.extensionInstanceId!==a.expectedScope.extensionInstanceId)fail('STALE_EXTENSION_INSTANCE','Erwarteter Build oder Instanz stimmt nicht.');
  if(s.bridge.state?.sendControlsVersion!==1)fail('BITWIG_API_UNSUPPORTED','Geladener Build stellt geschützte Send-Steuerung noch nicht bereit.');
 };
 const sample=async()=>{
  guard();const result=checked(await s.call({op:'sendControlsState',path:r.path,expectedChannelId:r.expectedChannelId,sendIndex:r.sendIndex,expectedSendName:r.expectedSendName,expectedProjectRootId:a.expectedScope.projectRootId,expectedProjectName:a.expectedScope.project,expectedExtensionInstanceId:a.expectedScope.extensionInstanceId}));guard();
  const d=result.data;
  if(result.sendControlsVersion!==1||result.getterPasses!==2||result.destinationIdentityVerified!==false||!d||d.project!==a.expectedScope.project||d.projectRootId!==a.expectedScope.projectRootId||d.path!==r.path||d.channelId!==r.expectedChannelId||d.sendIndex!==r.sendIndex||d.sendName!==r.expectedSendName||!new RegExp('^'+r.path.replaceAll('.','\\.')+'\\.sends\\.\\d+$').test(d.sendPath)||!values.safeParse(d.values).success||!d.identity||!d.contexts||typeof d.contexts.sendMode!=='string'||typeof d.contexts.enabled!=='string'||!close(d.level,d.level)||d.level<0||d.level>1||!Array.isArray(d.preconditions)||d.preconditions.length!==18||!d.activity||Object.keys(d.activity).length!==5)fail('READBACK_FAILED','Native Send-Bindung oder CAS-Vorbedingungen fehlen.');
  const paths=d.preconditions.map(c=>c.path);
  if(new Set(paths).size!==paths.length||d.preconditions.some(c=>typeof c.path!=='string'||!Object.hasOwn(c,'value')||!Number.isSafeInteger(c.observedRevision)||c.observedRevision<1))fail('READBACK_FAILED','Send-Vorbedingungen sind nicht vollständig beobachtet.');
  const required=['project.getRootTrackGroup.channelId','application.projectName','project.getRootTrackGroup.exists',r.path+'.exists',r.path+'.channelId',r.path+'.name',r.path+'.sendBank.exists',r.path+'.sendBank.scrollPosition',r.path+'.sendBank.itemCount',d.sendPath+'.exists',d.sendPath+'.name',d.sendPath+'.hasAutomation',d.sendPath+'.sendMode',d.sendPath+'.isEnabled','transport.isPlaying','transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled'];
  if(!same([...paths].sort(),required.sort()))fail('READBACK_FAILED','Native Send-Vorbedingungen adressieren andere Felder.');
  return d;
 };
 const inactive=d=>{if(Object.values(d.activity).some(v=>v!==false))fail('ACTIVE_TRANSPORT_OR_AUTOMATION','Send-Modus/Aktivierung nur gestoppt ohne Aufnahme, Automationsschreiben und vorhandene Send-Automation ändern.');};
 const bound=d=>{if(!same(d.identity,before.identity)||!same(d.contexts,before.contexts)||!close(d.level,before.level))fail('STALE_TARGET','Send-Bindung, beobachtete Metadaten oder Pegel änderten sich.');};
 const base=()=>({scope:a.expectedScope,path:r.path,channelId:r.expectedChannelId,sendIndex:r.sendIndex,sendName:r.expectedSendName,receipts,noAutomaticRetry:true,atomic:false,destinationIdentityVerified:false,audioVerified:false,persistenceVerified:false});
 try{
  before=await sample();current=before;
  if(r.action==='read')return{...base(),success:true,verified:true,executed:false,executionUnknown:false,state:'TARGET_STATE_VERIFIED',values:before.values,level:before.level,isPreFader:before.isPreFader,sendPath:before.sendPath,verificationScope:'two_same_thread_native_send_control_and_owner_samples'};
  if(!same(before.values,r.expectedCurrent))fail('CONCURRENT_CHANGE','Send-Vorwerte stimmen nicht mit expectedCurrent überein.');inactive(before);
  const fields=[...(r.changes.enabled===false?['enabled']:[]),...(r.changes.sendMode!==undefined?['sendMode']:[]),...(r.changes.enabled===true?['enabled']:[])];
  if(r.dryRun)return{...base(),success:true,verified:false,executed:false,executionUnknown:false,state:'DRY_RUN',previous:before.values,requested:{...before.values,...r.changes},fieldOrder:fields};
  for(const field of fields){
   const fresh=await sample();bound(fresh);inactive(fresh);if(!same(fresh.values,current.values))fail('CONCURRENT_CHANGE','Send-Steuerung wurde vor dem nächsten Setter manuell geändert.');
   guard();attempted=field;const path=fresh.sendPath+'.'+(field==='enabled'?'isEnabled':'sendMode');
   const result=await s.call({op:'set',path,value:r.changes[field],context:fresh.contexts[field],expectedCurrent:fresh.values[field],expectedExtensionInstanceId:a.expectedScope.extensionInstanceId,preconditions:fresh.preconditions,tolerance:0});
   receipts.push({field,result});attempted=null;checked(result);
   if(!Number.isInteger(result.getterPasses)||result.getterPasses<2||result.target!==path||result.context!==fresh.contexts[field]||result.actual!==r.changes[field]||result.executed!==(fresh.values[field]!==r.changes[field]))fail('READBACK_FAILED','Spätere native Setter-Beobachtungen bestätigen den angefragten Send-Wert nicht.');
   const after=await sample();bound(after);inactive(after);const desired={...fresh.values,[field]:r.changes[field]};if(!same(after.values,desired))fail('READBACK_MISMATCH','Unabhängiger Send-Readback bestätigt Ziel oder unveränderten Nachbarwert nicht.');current=after;
  }
  return{...base(),success:true,verified:true,executed:receipts.some(x=>x.result.executed===true),executionUnknown:false,state:'TARGET_STATE_VERIFIED',previous:before.values,values:current.values,level:current.level,isPreFader:current.isPreFader,levelObservedUnchanged:true,verificationScope:'native_later_setter_observations_and_independent_bound_send_control_readbacks'};
 }catch(e){
  if(attempted)receipts.push({field:attempted,result:e.details?.result??{success:false,verified:false,executed:null,executionUnknown:true}});
  const unknown=navigationUnknown(s)||receipts.some(x=>x.result.executionUnknown===true||x.result.executed===null),known=receipts.some(x=>x.result.executed===true);
  return{...base(),success:false,verified:false,executed:known?true:unknown?null:false,executionUnknown:unknown,state:unknown?'EXECUTION_UNKNOWN':'SEND_CONTROLS_STOPPED',...(before?{previous:before.values}:{}),error:{code:unknown?'EXECUTION_UNKNOWN':e.code||'SEND_CONTROLS_FAILED',message:e instanceof DomainError?e.message:'Send-Auftrag konnte nicht sicher abgeschlossen werden.'}};
 }
}
