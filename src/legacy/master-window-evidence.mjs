import {createHash} from 'node:crypto';import {isDeepStrictEqual as same} from 'node:util';import {DomainError} from './core.mjs';
const root='project.getRootTrackGroup.channelId',scopePaths=['application.projectName','project.exists',root,'project.getRootTrackGroup.exists'];
const keys={id:'channelId',index:'position',name:'name',type:'trackType',volume:'volume',volumeDisplay:'volume.displayedValue',pan:'pan',panDisplay:'pan.displayedValue',mute:'mute',solo:'solo',arm:'arm'};
const need=(ok,code='SNAPSHOT_INCOMPLETE',receipt)=>{if(!ok)throw new DomainError(code,'Master-Receiver, Projektscope oder spätere Master-Getter nicht vollständig bestätigt.',receipt?{result:receipt}:{});};
const parse=value=>{try{return JSON.parse(value);}catch{need(false);}};
function shape(s,{bridge,anchor}){
 need(s?.scope==='master'&&/^[a-f0-9]{64}$/.test(s.buildId)&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(s.extensionInstanceId)&&Number.isSafeInteger(s.sampleTick)&&s.sampleTick>=0);
 need(typeof s.frameContext==='string'&&createHash('sha256').update(s.frameContext).digest('hex')===s.context);
 const frame=parse(s.frameContext);need(Array.isArray(frame)&&(frame.length===4||frame.length===5)&&frame[0]===s.anchor&&same(frame[1],s.observed)&&same(frame[2],s.data)&&frame[3]==='master_track_properties');
 if(frame.length===5){const proof=s.rowFreshnessEvidence;need(proof&&proof.mode==='stableGetters'&&same(frame[4],proof));const paths=['master.exists',...Object.values(keys).map(k=>'master.'+k)];need(same(Object.keys(proof.fields??{}).sort(),paths.sort()));for(const [path,f]of Object.entries(proof.fields)){const observed=s.observed[path];need(f.source==='PUBLIC_GETTER_MATCHES_EXISTING_CALLBACK'&&observed&&f.callbackEpoch===observed.epoch&&f.callbackRevision===observed.revision&&Number.isSafeInteger(f.minimumCallbackEpoch)&&f.minimumCallbackEpoch>=0&&typeof f.callbackAfterFence==='boolean'&&f.callbackAfterFence===(f.callbackEpoch>f.minimumCallbackEpoch));}}else need(s.rowFreshnessEvidence===undefined||Object.keys(s.rowFreshnessEvidence).length===0);
 const binding=parse(s.anchor);need(Array.isArray(binding)&&binding.length===5&&binding[0]===s.buildId&&binding[1]===s.extensionInstanceId&&binding[2]==='master'&&same(binding[3],Object.fromEntries(scopePaths.map(p=>[p,s.observed[p]])))&&same(binding[4],{exists:s.observed['master.exists'],channelId:s.observed['master.channelId']}));
 for(const stamp of Object.values(s.observed))need(stamp&&Number.isSafeInteger(stamp.epoch)&&stamp.epoch>0&&Number.isSafeInteger(stamp.revision)&&stamp.revision>0);
 need(s.observed['project.exists']?.value===true&&s.observed['project.getRootTrackGroup.exists']?.value===true&&s.observed['master.exists']?.value===true);
 const data=s.data;need(data&&data.isMaster===true&&data.handle==='master'&&data.context===s.bindingContext&&typeof data.context==='string'&&typeof data.id==='string'&&data.id&&Number.isSafeInteger(data.index));
 for(const [key,path]of Object.entries(keys))need(same(data[key],s.observed['master.'+path]?.value));
 for(const key of ['name','type','volumeDisplay','panDisplay'])need(typeof data[key]==='string');for(const key of ['mute','solo','arm'])need(typeof data[key]==='boolean');for(const key of ['volume','pan'])need(Number.isFinite(data[key])&&data[key]>=0&&data[key]<=1);
 if(bridge?.state?.buildId!==undefined)need(s.buildId===bridge.state.buildId&&s.extensionInstanceId===bridge.state.extensionInstanceId,'STALE_TARGET');
 if(anchor){need(s.observed[root].value===anchor.projectRootId&&s.observed[root].revision===anchor.rootRevision&&s.observed['application.projectName'].value===anchor.project&&s.observed['application.projectName'].revision===anchor.nameRevision,'STALE_TARGET');if(anchor.extension)need(s.buildId===anchor.extension.build&&s.extensionInstanceId===anchor.extension.instance,'STALE_TARGET');}
 return s;
}
export function confirmedMasterState(r,options={}){
 need(r?.success===true&&r.verified===true,'READBACK_FAILED',r);need(r.executed===false&&r.executionUnknown!==true&&r.guardExecutionUnknown!==true&&r.bindingContextReadEvidence?.executionUnknown!==true,'GUARD_READ_UNKNOWN',r);
 need(r.scope==='master'&&r.masterPropertiesVerified===true&&r.legacyFieldsPreserved===true&&r.getterPasses===2&&r.samples?.length===2);
 const actual=shape(r.actual,options),before=shape(r.before,options);need(same(actual.data,r.data));
 need(r.samples[0].sampleTick>before.sampleTick&&r.samples[1].sampleTick>r.samples[0].sampleTick&&r.samples[1].sampleTick===actual.sampleTick);
 for(const sample of r.samples){shape(sample,options);need(sample.frameContext===actual.frameContext&&sample.anchor===before.anchor);}
 return actual;
}
