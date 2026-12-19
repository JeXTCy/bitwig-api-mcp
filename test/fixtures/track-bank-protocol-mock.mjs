import {syntheticMasterReceipt} from './master-window-protocol.mjs';
import {createHash} from 'node:crypto';
// Protocol-only fixtures for cache/SSE/error tests. These are synthetic frames,
// never dispatcher or DAW proof. Real dispatcher ledgers are tested separately.
export function addTrackBankProtocolMock(bridge){
 const original=bridge.call.bind(bridge);let tick=0,offsetEpoch=1,before;
 const hash=s=>createHash('sha256').update(s).digest('hex');
 async function state(items=[]){
  const root=await original({op:'read',path:'project.getRootTrackGroup.channelId'}),name=await original({op:'read',path:'application.projectName'}),count=(await original({op:'read',path:'tracks.itemCount'})).value,offset=(await original({op:'read',path:'tracks.scrollPosition'})).value;
  const build=bridge.state?.buildId??'c'.repeat(64),instance=bridge.state?.extensionInstanceId??'00000000-0000-4000-8000-000000000001',scope='tracks',size=16,profile=items.length?'track':'identity',detailFields=profile==='track'?['isGroupExpanded','volume','pan','mute','solo','mutedBySolo','arm','isActivated','monitorMode','color','canHoldAudioData','canHoldNoteData','volumeDisplay','panDisplay']:[],stamps={};
  for(const [path,value,revision]of [['project.getRootTrackGroup.channelId',root.value,root.observedRevision],['application.projectName',name.value,name.observedRevision],['tracks.itemCount',count,1],['tracks.scrollPosition',offset,offsetEpoch],['tracks.exists',true,1]])stamps[path]={value,revision,epoch:revision};
  const stable={...stamps};delete stable['tracks.scrollPosition'];const anchor=JSON.stringify([build,instance,scope,size,size,stable]),scrollFrameContext=JSON.stringify([anchor,stamps]),frameContext=JSON.stringify([scrollFrameContext,items.length>0,stamps,items,profile]);
  return {scope,profile,detailFields,exists:true,count,offset,size,capacity:size,project:name.value,projectRootId:root.value,buildId:build,extensionInstanceId:instance,ownerTrackId:null,observed:stamps,scrollFrameContext,scrollContext:hash(scrollFrameContext),frameContext,context:hash(frameContext),itemsIncluded:items.length>0,items};
 }
 function receipt(a,initial=a,action='state',executed=false){const start=tick;tick+=3;const samples=[{...a,sampleTick:start+1},{...a,sampleTick:start+2}];return {success:true,verified:true,executed,executionUnknown:false,guardExecutionUnknown:false,action,scope:'tracks',before:{...initial,sampleTick:start},actual:samples[1],samples,getterPasses:2,writesUncertainUntilReload:false,newWindowItemsVerified:action==='state'&&a.itemsIncluded,requestedOffset:action==='scroll'?a.offset:null,nativeCallEvidence:{available:true,entered:executed?1:0,returned:executed?1:0,effects:[],untrackedMutationPossible:false}};}
 bridge.call=async command=>{
  if(command.op==='trackBankWindow'){
   if(command.action==='state'){before=await state();return receipt(before);}
   const r=await original({op:'set',path:'tracks.scrollPosition',value:command.targetOffset,context:'protocol-fixture'});if(r.success!==true||r.verified!==true)return {...r,writesUncertainUntilReload:true};offsetEpoch++;return receipt(await state(),before,'scroll',true);
  }
  const r=await original(command);if(command.op==='master'&&r.success===true){const root=await original({op:'read',path:'project.getRootTrackGroup.channelId'}),name=await original({op:'read',path:'application.projectName'});return syntheticMasterReceipt({project:name.value,projectRootId:root.value,rootRevision:root.observedRevision,nameRevision:name.observedRevision,...bridge.state},r.data);}
  if(command.op!=='tracks'||r.success!==true)return r;
  const offset=(await original({op:'read',path:'tracks.scrollPosition'})).value,data=r.data.map((t,i)=>({...t,position:t.position??t.index,bankIndex:offset+i,windowIndex:i,mute:t.mute??false,solo:t.solo??false,mutedBySolo:t.mutedBySolo??false}));const result=receipt(await state(data));return {...r,...result,data};
 };return bridge;
}
