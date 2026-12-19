import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {DomainError} from './core.mjs';
const banks=new Set(['tracks','trackRoots','trackChildren']),root='project.getRootTrackGroup.channelId';
const trackDetailFields=['isGroupExpanded','volume','pan','mute','solo','mutedBySolo','arm','isActivated','monitorMode','color','canHoldAudioData','canHoldNoteData','volumeDisplay','panDisplay'];
const observationField=field=>field==='mutedBySolo'?'isMutedBySolo':field==='volumeDisplay'?'volume.displayedValue':field==='panDisplay'?'pan.displayedValue':field;
const hash=s=>createHash('sha256').update(s).digest('hex'),integer=n=>Number.isSafeInteger(n)&&n>=0&&n<=2147483647,counter=n=>Number.isSafeInteger(n)&&n>0;
export const trackBankOffsetScope=path=>typeof path==='string'&&banks.has(path.replace(/\.scrollPosition$/,''))&&path.endsWith('.scrollPosition')?path.slice(0,-15):null;
function need(ok,code='SNAPSHOT_INCOMPLETE',result){if(!ok)throw new DomainError(code,'Trackbank-Paging oder dessen Scope ist nicht vollständig bestätigt.',result?{result}:{});}
function stateShape(s,scope){
 need(s&&s.scope===scope&&integer(s.count)&&integer(s.offset)&&integer(s.size)&&integer(s.capacity)&&s.size<=s.capacity&&s.capacity<=256);
 need(s.count===0?s.offset===0:s.offset<s.count);need(s.count===0||s.size>0);need(typeof s.exists==='boolean'&&(s.exists||s.count===0));
 need(typeof s.project==='string'&&s.project.length>0&&typeof s.projectRootId==='string'&&s.projectRootId.length>0&&/^[a-f0-9]{64}$/.test(s.buildId)&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(s.extensionInstanceId));
 need(scope==='trackChildren'?typeof s.ownerTrackId==='string'&&s.ownerTrackId.length>0:s.ownerTrackId===null);
 need(typeof s.frameContext==='string'&&hash(s.frameContext)===s.context&&typeof s.scrollFrameContext==='string'&&hash(s.scrollFrameContext)===s.scrollContext);
 let frame;try{frame=JSON.parse(s.frameContext);}catch{need(false);}need(Array.isArray(frame)&&(frame.length===5||frame.length===6)&&frame[0]===s.scrollFrameContext&&frame[1]===s.itemsIncluded&&isDeepStrictEqual(frame[2],s.observed)&&isDeepStrictEqual(frame[3],s.items)&&frame[4]===s.profile);
 need(Array.isArray(s.detailFields)&&isDeepStrictEqual(s.detailFields,s.profile==='track'?trackDetailFields:[]));
 if(s.profile==='track'&&s.itemsIncluded)for(const row of s.items)need(typeof row.mute==='boolean'&&typeof row.solo==='boolean'&&typeof row.mutedBySolo==='boolean');
 if(frame.length===6){need(s.itemsIncluded===true&&s.rowFreshnessEvidence&&isDeepStrictEqual(frame[5],s.rowFreshnessEvidence)&&s.rowFreshnessEvidence.mode==='stableGetters');const fields=s.rowFreshnessEvidence.fields;need(fields&&typeof fields==='object'&&!Array.isArray(fields));const expected=s.items.flatMap(row=>['exists','channelId','name','position','trackType','isGroup',...(s.profile==='track'?trackDetailFields:[])].map(field=>scope+'.'+row.windowIndex+'.'+observationField(field)));need(isDeepStrictEqual(Object.keys(fields).sort(),expected.sort()));for(const [path,f]of Object.entries(fields)){const observed=s.observed[path];need(observed&&['PUBLIC_GETTER_MATCHES_EXISTING_CALLBACK','PUBLIC_ENUM_DEFINITION_CALLBACK_ID_MATCH'].includes(f.source)&&counter(f.callbackEpoch)&&counter(f.callbackRevision)&&integer(f.minimumCallbackEpoch)&&f.callbackEpoch===observed.epoch&&f.callbackRevision===observed.revision&&typeof f.callbackAfterFence==='boolean'&&f.callbackAfterFence===(f.callbackEpoch>f.minimumCallbackEpoch));if(f.source==='PUBLIC_ENUM_DEFINITION_CALLBACK_ID_MATCH'){const e=f.enumComparison,validId=x=>typeof x==='string'&&/^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(x);need(s.profile==='track'&&path.endsWith('.monitorMode')&&e?.mode==='unique_public_enum_id_case_match'&&validId(e.getterId)&&validId(e.callbackId)&&validId(e.canonicalId)&&e.getterId===observed.value&&e.getterId!==e.callbackId&&Array.isArray(e.declaredIds)&&e.declaredIds.length>0&&e.declaredIds.length<=32&&e.declaredIds.every(validId)&&new Set(e.declaredIds.map(x=>x.toUpperCase())).size===e.declaredIds.length&&e.declaredIds.includes(e.canonicalId)&&e.canonicalId.toUpperCase()===e.getterId.toUpperCase()&&e.canonicalId.toUpperCase()===e.callbackId.toUpperCase());}else need(f.enumComparison===undefined);}}else need(s.rowFreshnessEvidence===undefined);
 for(const p of [root,'application.projectName',`${scope}.itemCount`,`${scope}.scrollPosition`,`${scope}.exists`]){const o=s.observed?.[p];need(o&&counter(o.revision)&&counter(o.epoch));}
 need(s.observed[root].value===s.projectRootId&&s.observed['application.projectName'].value===s.project&&s.observed[`${scope}.itemCount`].value===s.count&&s.observed[`${scope}.scrollPosition`].value===s.offset&&s.observed[`${scope}.exists`].value===s.exists);
 return s;
}
export function confirmedTrackBankState(r,scope,{items=false,profile=items?'track':'identity',bridge,anchor}={}){
 need(r?.success===true&&r.verified===true,'READBACK_FAILED',r);need(r.executionUnknown!==true&&r.guardExecutionUnknown!==true&&r.executed===false,'GUARD_READ_UNKNOWN',r);
 need(r.action==='state'&&r.scope===scope&&r.getterPasses===2&&Array.isArray(r.samples)&&r.samples.length===2,'SNAPSHOT_INCOMPLETE',r);
 const a=stateShape(r.actual,scope);need(a.itemsIncluded===items&&a.profile===profile);need(r.before&&Number.isSafeInteger(r.before.sampleTick)&&Number.isSafeInteger(a.sampleTick)&&r.samples.every(s=>Number.isSafeInteger(s.sampleTick)));need(r.samples[0].sampleTick>r.before.sampleTick&&r.samples[1].sampleTick>r.samples[0].sampleTick&&r.samples[1].sampleTick===a.sampleTick);
 for(const s of r.samples){stateShape(s,scope);need(s.frameContext===a.frameContext&&s.context===a.context);for(const key of ['scope','count','offset','size','capacity','project','projectRootId','buildId','extensionInstanceId','ownerTrackId','profile','itemsIncluded'])need(isDeepStrictEqual(s[key],a[key]));}
 if(bridge?.state?.buildId!==undefined)need(a.buildId===bridge.state.buildId&&a.extensionInstanceId===bridge.state.extensionInstanceId,'STALE_TARGET');
 if(anchor){need(a.project===anchor.project&&a.projectRootId===anchor.projectRootId&&a.observed[root].revision===anchor.rootRevision&&a.observed['application.projectName'].revision===anchor.nameRevision,'STALE_TARGET');if(anchor.extension)need(a.buildId===anchor.extension.build&&a.extensionInstanceId===anchor.extension.instance,'STALE_TARGET');}
 return a;
}
export async function trackBankMetadata(call,bridge,scope,options={}){
 const result=await call({op:'trackBankWindow',action:'state',scope,includeItems:false,profile:'identity'});
 return {result,actual:confirmedTrackBankState(result,scope,{bridge,...options})};
}
export async function pageTrackBank(call,bridge,scope,index,{anchor,ownerTrackId}={}){
 need(banks.has(scope)&&integer(index),'INVALID_ARGUMENTS');const {result:read,actual:before}=await trackBankMetadata(call,bridge,scope,{anchor});
 need(scope==='trackChildren'?ownerTrackId===undefined||ownerTrackId===before.ownerTrackId:ownerTrackId===undefined,'STALE_TARGET');need(before.count===0?index===0:index<before.count,'TRACK_BANK_WINDOW_INVALID');
 if(read.writesUncertainUntilReload===true)throw new DomainError('TRACK_BANK_WRITES_UNCERTAIN','Unbestätigte Trackbank-Schreibausführung bleibt bis Reload gesperrt.',{result:read,navigationUnconfirmed:true});
 // An already matching viewport needs no navigation, including during playback.
 // Its complete two-later-tick metadata receipt remains explicit; no setter or generic fallback.
 if(index===before.offset)return {...read,noOp:true,noNavigationPerformed:true};
 const expectedScope={project:before.project,projectRootId:before.projectRootId,buildId:before.buildId,extensionInstanceId:before.extensionInstanceId,...(scope==='trackChildren'?{ownerTrackId:before.ownerTrackId}:{})};
 const result=await call({op:'trackBankWindow',action:'scroll',scope,expectedScope,context:before.scrollContext,expectedCurrentOffset:before.offset,expectedCount:before.count,targetOffset:index,confirm:true,acknowledgeBankRetarget:true,dryRun:false});
 if(result?.success!==true||result.verified!==true)throw new DomainError(result?.error?.code||'READBACK_FAILED','Absoluter Trackbank-Scroll nicht bestätigt; nicht automatisch wiederholen.',{result,...(result?.writesUncertainUntilReload===true?{navigationUnconfirmed:true}:{})});
 need(result.executionUnknown!==true&&result.guardExecutionUnknown!==true&&result.executed===true,'EXECUTION_UNKNOWN',result);
 try{
 const after=stateShape(result.actual,scope);need(result.action==='scroll'&&result.scope===scope&&result.requestedOffset===index&&after.offset===index&&result.before?.scrollContext===before.scrollContext&&result.getterPasses===2&&result.samples?.length===2,'READBACK_MISMATCH',result);
 for(const key of ['scope','count','size','capacity','project','projectRootId','buildId','extensionInstanceId','ownerTrackId'])need(after[key]===before[key],'STALE_TARGET',result);
 need(result.samples[0].sampleTick>result.before.sampleTick&&result.samples[1].sampleTick>result.samples[0].sampleTick&&result.samples[1].frameContext===after.frameContext&&result.samples[0].frameContext===after.frameContext,'READBACK_MISMATCH',result);
 need(result.writesUncertainUntilReload===false&&result.newWindowItemsVerified===false&&after.observed[`${scope}.scrollPosition`].revision>before.observed[`${scope}.scrollPosition`].revision&&after.observed[`${scope}.scrollPosition`].epoch>before.observed[`${scope}.scrollPosition`].epoch,'READBACK_MISMATCH',result);
 return result;
 }catch(error){if(error instanceof DomainError)error.details={...error.details,result,navigationUnconfirmed:true};throw error;}
}
