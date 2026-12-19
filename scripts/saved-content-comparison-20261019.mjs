// Pure comparison of supplied, already recorded own TEST observations.
// No file/provider access, native action, permission or persistence attestation.
import {isDeepStrictEqual} from 'node:util';
import {a1ToolUncertain} from './a1-native-tool-receipt-20261019.mjs';
const local=new WeakSet();
function need(value,code){if(!value){const e=new Error(code);local.add(e);throw e;}}
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const int=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const number=x=>typeof x==='number'&&Number.isFinite(x);
const text=x=>typeof x==='string'&&x.length<=4096;
const sha=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
function scope(s){
 need(object(s)&&/^MCP TEST [^\r\n]{1,200}$/.test(s.project??'')&&sha(s.buildId),'SAVED_CONTENT_EXPECTED_SCOPE_INVALID');
 for(const key of ['projectRootId','extensionInstanceId'])need(typeof s[key]==='string'&&/^[a-f0-9-]{36}$/.test(s[key]),'SAVED_CONTENT_EXPECTED_SCOPE_INVALID');
 return Object.fromEntries(['project','projectRootId','buildId','extensionInstanceId'].map(k=>[k,s[k]]));
}
function notes(rows){
 need(Array.isArray(rows)&&rows.length<=16384,'SAVED_CONTENT_NOTES_INVALID');
 const seen=new Set();
 return Array.from(rows,n=>{
  need(object(n)&&int(n.channel,0,15)&&int(n.step,0,127)&&int(n.pitch,0,127),'SAVED_CONTENT_NOTE_IDENTITY_INVALID');
  const id=`${n.channel}:${n.step}:${n.pitch}`;need(!seen.has(id),'SAVED_CONTENT_DUPLICATE_NOTE');seen.add(id);
  need(number(n.velocity)&&n.velocity>=0&&n.velocity<=1&&number(n.duration)&&n.duration>0,'SAVED_CONTENT_NOTE_VALUES_INVALID');
  // Compare every supplied property; do not silently drop expression values.
  for(const v of Object.values(n))need(v===null||typeof v==='boolean'||text(v)||number(v),'SAVED_CONTENT_NOTE_PROPERTY_INVALID');
  return Object.fromEntries(Object.entries(n).sort(([a],[b])=>a.localeCompare(b)));
 }).sort((a,b)=>a.channel-b.channel||a.step-b.step||a.pitch-b.pitch);
}
function markers(rows){
 need(Array.isArray(rows)&&rows.length<=4096,'SAVED_CONTENT_MARKERS_INVALID');
 return Array.from(rows,m=>{
  need(object(m)&&Object.keys(m).length===2&&text(m.name)&&number(m.positionBeats)&&m.positionBeats>=0,'SAVED_CONTENT_MARKER_INVALID');
  return {name:m.name,positionBeats:m.positionBeats};
 }).sort((a,b)=>a.positionBeats-b.positionBeats||a.name.localeCompare(b.name));
}
function normalize(sample,expected){
 need(object(sample)&&!a1ToolUncertain(sample),'SAVED_CONTENT_UNCERTAIN_SAMPLE');
 need(sample.ownMute===true&&sample.ownArm===false&&sample.modified===false,'SAVED_CONTENT_UNSAFE_SAMPLE');
 need(typeof sample.ownTrackId==='string'&&/^[a-f0-9-]{36}$/.test(sample.ownTrackId),'SAVED_CONTENT_TRACK_INVALID');
 need(sha(sample.fileSha256)&&int(sample.fileBytes,1,Number.MAX_SAFE_INTEGER),'SAVED_CONTENT_FILE_INVALID');
 const c=sample.clipInventory,p=c?.projectScope;
 need(c?.success===true&&c.verified===true&&c.trackId===sample.ownTrackId,'SAVED_CONTENT_CLIP_RECEIPT_INVALID');
 need(object(p)&&isDeepStrictEqual({project:p.project,projectRootId:p.projectRootId,buildId:p.extension?.build,extensionInstanceId:p.extension?.instance},expected),'SAVED_CONTENT_SCOPE_MISMATCH');
 need(c.complete===true&&c.offset===0&&Array.isArray(c.items)&&int(c.totalItems,1,4096)&&c.items.length===c.totalItems&&c.returned===c.totalItems,'SAVED_CONTENT_INVENTORY_INCOMPLETE');
 const items=Array.from(c.items,(r,index)=>{
  need(object(r)&&r.sceneIndex===index&&text(r.name)&&typeof r.hasContent==='boolean','SAVED_CONTENT_SLOT_INVALID');
  for(const k of ['isPlaying','isPlaybackQueued','isRecording','isRecordingQueued','isStopQueued'])need(r[k]===false,'SAVED_CONTENT_SLOT_ACTIVE_OR_UNKNOWN');
  need(r.hasContent?Array.isArray(r.color)&&r.color.length===4&&r.color.every(x=>number(x)&&x>=0&&x<=1):r.color===null,'SAVED_CONTENT_SLOT_COLOR_INVALID');
  // Selection, request IDs, revisions and sample ticks are transient evidence,
  // not persisted clip content. Their provenance must be checked by a collector.
  return {sceneIndex:r.sceneIndex,name:r.name,hasContent:r.hasContent,color:r.color===null?null:[...r.color]};
 });
 return {ownTrackId:sample.ownTrackId,ownMute:true,ownArm:false,modified:false,fileSha256:sample.fileSha256,fileBytes:sample.fileBytes,clips:items,notes:notes(sample.notes),markers:markers(sample.markerRows)};
}
function pair(samples,expected){
 need(Array.isArray(samples)&&samples.length===2,'SAVED_CONTENT_DOUBLE_SAMPLES_REQUIRED');
 const a=normalize(samples[0],expected),b=normalize(samples[1],expected);
 need(isDeepStrictEqual(a,b),'SAVED_CONTENT_DOUBLE_SAMPLES_DISAGREE');return a;
}
export function compareSavedContentSamples(input){
 const base={nativeActionsAllowed:false,nativeCalls:0,nativeEvidenceProvenanceVerified:false,independentReadbacksVerified:false,completeProjectContentVerified:false,noteWindowCoverageVerified:false,mcpSaveVerified:false,saveCausationVerified:false,persistenceVerified:false,reopenVerified:false,atomicSnapshot:false};
 try{
  const beforeScope=scope(input?.expectedBeforeScope),afterScope=scope(input?.expectedAfterScope);
  need(beforeScope.project===afterScope.project&&beforeScope.buildId===afterScope.buildId,'SAVED_CONTENT_CROSS_PHASE_SCOPE_MISMATCH');
  // Fresh roots/instances are validated against each phase's supplied scope;
  // equality of root/instance across reopen is deliberately not assumed.
  const before=pair(input.before,beforeScope),after=pair(input.after,afterScope);
  const changedSections=Object.keys(before).filter(k=>!isDeepStrictEqual(before[k],after[k]));
  return {...base,status:changedSections.length?'SUPPLIED_SAVED_CONTENT_DIFFERS':'SUPPLIED_SAVED_CONTENT_EQUIVALENT',contentComparisonPassed:changedSections.length===0,changedSections,noteCount:before.notes.length,markerCount:before.markers.length,clipSlotCount:before.clips.length,comparedNoteProperties:[...new Set(before.notes.flatMap(Object.keys))].sort(),scopeBindingSource:'CALLER_SUPPLIED_EXPECTATIONS_ONLY',limitation:'Only supplied note cells, one track slot inventory, marker rows and file values compared. No native origin, fresh lifecycle, file path or complete note/project coverage attested.'};
 }catch(e){return {...base,status:'SAVED_CONTENT_EVIDENCE_REJECTED',contentComparisonPassed:false,error:{code:local.has(e)?e.message:'SAVED_CONTENT_EVIDENCE_INVALID'}};}
}
