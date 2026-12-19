import {createHash} from 'node:crypto';
import {isDeepStrictEqual as same} from 'node:util';
import {DomainError} from './core.mjs';
const root='project.getRootTrackGroup.channelId',integer=n=>Number.isSafeInteger(n)&&n>=0&&n<=2147483647;
const need=(ok,code='SNAPSHOT_INCOMPLETE')=>{if(!ok)throw new DomainError(code,'Launcherfenster oder seine Projekt-/Ownerbindung ist nicht vollständig bestätigt.');};
const parse=text=>{try{return JSON.parse(text);}catch{need(false);}};
const clipFields=['exists','sceneIndex','name','color','hasContent','isSelected','isPlaying','isPlaybackQueued','isRecording','isRecordingQueued','isStopQueued'],sceneFields=['exists','sceneIndex','name','color','clipCount'];
function freshness(s,kind,owner){
 const proof=s.valueFreshnessEvidence;need(proof?.mode==='stableGetters'&&proof.fields&&typeof proof.fields==='object');
 const prefix=kind==='scenes'?'scenes.':owner.trackPath+'.clips.',expected=owner?[owner.trackPath+'.exists',owner.trackPath+'.channelId']:[];
 for(const row of s.items){const slot=row.sceneIndex-s.offset;need(integer(slot)&&slot<s.size);for(const field of kind==='clips'?clipFields:sceneFields){const path=prefix+slot+'.'+field;
  if(field==='color'&&kind==='clips'&&row.hasContent===false){need(row.color===null&&row.colorState==='NO_CLIP_CONTENT'&&!Object.hasOwn(s.observed,path));continue;}
  expected.push(path);const value=s.observed[path]?.value;need(field==='exists'?value===true:same(value,row[field]));
  if(field==='name')need(typeof value==='string');else if(['sceneIndex','clipCount'].includes(field))need(integer(value));else if(field==='color')need(Array.isArray(value)&&value.length===4&&value.every(Number.isFinite));else need(typeof value==='boolean');
 }}
 need(same(Object.keys(proof.fields).sort(),expected.sort()));need(same(Object.keys(s.observed).filter(p=>p.startsWith(prefix)&&/^\d+\./.test(p.slice(prefix.length))||owner&&[owner.trackPath+'.exists',owner.trackPath+'.channelId'].includes(p)).sort(),expected.sort()));
 for(const path of expected){const e=proof.fields[path],o=s.observed[path];need(e&&o&&e.source===(path.endsWith('.color')?'PUBLIC_RGB_GETTERS_MATCH_EXISTING_RGB_CALLBACK_ALPHA_GETTER_ONLY':'PUBLIC_GETTER_MATCHES_EXISTING_CALLBACK')&&e.callbackEpoch===o.epoch&&e.callbackRevision===o.revision&&Number.isSafeInteger(e.callbackChangeEpoch)&&e.callbackChangeEpoch>=0&&Number.isSafeInteger(e.minimumCallbackEpoch)&&e.minimumCallbackEpoch>=0&&e.callbackAfterFence===(o.epoch>e.minimumCallbackEpoch));}
}
function shape(s,{kind,bank,items,anchor,bridge,owner,trackWindow,valueFreshness}){
 need(s&&s.kind===kind&&s.bank===bank&&s.itemsIncluded===items&&integer(s.size)&&integer(s.capacity)&&s.size<=s.capacity&&s.size<=16&&s.capacity<=256&&integer(s.offset)&&integer(s.totalItems));
 need(s.totalItems===0?s.offset===0:s.size>0&&s.offset<s.totalItems);
 need(typeof s.frameContext==='string'&&createHash('sha256').update(s.frameContext).digest('hex')===s.context);
 const frame=parse(s.frameContext),stable=s.valueFreshnessEvidence?.mode==='stableGetters';need(Array.isArray(frame)&&frame.length===(stable?4:3)&&same(frame[1],s.observed)&&same(frame[2],s.items)&&Array.isArray(s.items));if(valueFreshness!==undefined)need(valueFreshness==='stableGetters'&&stable);if(stable){need(same(frame[3],s.valueFreshnessEvidence));freshness(s,kind,owner);}
 const binding=parse(frame[0]);need(Array.isArray(binding)&&binding.length===7&&binding[2]===bank&&binding[3]===s.size&&binding[4]===s.capacity&&binding[6]===items);
 const [build,instance]=binding,bound=binding[5],rowPrefix=kind==='scenes'?'scenes.':owner.trackPath+'.clips.';need(/^[a-f0-9]{64}$/.test(build)&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(instance));
 need(same(bound,Object.fromEntries(Object.entries(s.observed).filter(([p])=>!p.startsWith('transport.')&&!(p.startsWith(rowPrefix)&&/^\d+\./.test(p.slice(rowPrefix.length)))))));
 for(const stamp of Object.values(s.observed))need(stamp&&Number.isSafeInteger(stamp.epoch)&&stamp.epoch>0&&Number.isSafeInteger(stamp.revision)&&stamp.revision>0);
 const value=p=>s.observed[p]?.value;
 need(value('project.exists')===true&&value('project.getRootTrackGroup.exists')===true&&value('transport.exists')===true&&value(bank+'.exists')===true&&value(bank+'.itemCount')===s.totalItems&&value(bank+'.scrollPosition')===s.offset);
 need(value(root)===anchor.projectRootId&&s.observed[root].revision===anchor.rootRevision&&value('application.projectName')===anchor.project&&s.observed['application.projectName'].revision===anchor.nameRevision,'STALE_TARGET');
 if(anchor.extension)need(build===anchor.extension.build&&instance===anchor.extension.instance,'STALE_TARGET');
 if(bridge?.state?.buildId!==undefined)need(build===bridge.state.buildId&&instance===bridge.state.extensionInstanceId,'STALE_TARGET');
 if(owner){need(value(owner.trackPath+'.exists')===true&&value(owner.trackPath+'.channelId')===owner.trackId,'STALE_TARGET');if(owner.trackPath.startsWith('tracks.')){
   need(trackWindow&&value('tracks.exists')===true&&value('tracks.itemCount')===trackWindow.count&&value('tracks.scrollPosition')===trackWindow.offset,'STALE_TARGET');
   const slot=Number(owner.trackPath.slice(7));need(integer(slot)&&slot<trackWindow.size&&trackWindow.offset+slot<trackWindow.count,'STALE_TARGET');
 }}
 if(!items)need(s.items.length===0);
 return s;
}
export function confirmedLauncherWindow(result,options){
 need(result?.success===true&&result.verified===true,'READBACK_FAILED');need(result.executed===false&&result.executionUnknown!==true&&result.guardExecutionUnknown!==true,'GUARD_READ_UNKNOWN');
 need(result.launcherWindowMetadataVerified===true&&result.getterPasses===2&&result.samples?.length===2);
 const stable=options.valueFreshness==='stableGetters'||result.valueFreshnessMode==='stableGetters'||result.actual?.valueFreshnessEvidence?.mode==='stableGetters';if(stable){need(result.valueFreshnessMode==='stableGetters'&&result.getterFreshnessVerified===true&&result.postRetargetCallbackFreshnessRequired===false);const calls=result.guardCallEvidence;need(calls?.available===true&&calls.coverage==='instrumented_public_api_calls_only'&&Number.isSafeInteger(calls.entered)&&calls.entered>0&&calls.returned===calls.entered);}
 const actual=shape(result.actual,options);need(integer(result.before?.sampleTick)&&integer(actual.sampleTick)&&result.samples.every(s=>integer(s.sampleTick)));
 if(stable){const before=shape(result.before,options);need(parse(before.frameContext)[0]===parse(actual.frameContext)[0],'STALE_TARGET');for(const path of Object.keys(actual.valueFreshnessEvidence.fields))need(before.valueFreshnessEvidence.fields[path]?.callbackChangeEpoch===actual.valueFreshnessEvidence.fields[path].callbackChangeEpoch&&same(before.observed[path]?.value,actual.observed[path].value),'STALE_TARGET');}
 need(result.samples[0].sampleTick>result.before.sampleTick&&result.samples[1].sampleTick>result.samples[0].sampleTick&&result.samples[1].sampleTick===actual.sampleTick);
 for(const sample of result.samples){shape(sample,options);need(sample.frameContext===actual.frameContext);for(const key of ['kind','bank','size','capacity','offset','totalItems','itemsIncluded'])need(sample[key]===actual[key]);}
 need(result.data?.totalItems===actual.totalItems&&same(result.data.items,actual.items));
 if(options.items){need(actual.offset===(options.windowOffset??options.offset)&&options.offset>=actual.offset&&options.offset+options.limit<=Math.min(actual.offset+actual.size,actual.totalItems)&&actual.items.length===options.limit&&actual.items.every((row,i)=>row.sceneIndex===options.offset+i));need(options.kind==='clips'?result.launcherClipDataVerified===true:result.sceneMetadataVerified===true);}
 return actual;
}
