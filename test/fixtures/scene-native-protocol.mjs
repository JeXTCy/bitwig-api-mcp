import {createHash} from 'node:crypto';
import {syntheticLauncherReceipt} from './launcher-inventory-protocol.mjs';

export const sceneBridge={};
export const sceneAnchor={project:'New 1',projectRootId:'root',rootRevision:1,nameRevision:1,extension:null};
const buildId='c'.repeat(64),extensionInstanceId='00000000-0000-4000-8000-000000000001';
const trackDetailFields=['isGroupExpanded','volume','pan','mute','solo','mutedBySolo','arm','isActivated','monitorMode','color','canHoldAudioData','canHoldNoteData','volumeDisplay','panDisplay'];
const hash=value=>createHash('sha256').update(value).digest('hex');
const stamp=value=>({value,revision:1,epoch:1});

export function syntheticSceneTrackBankReceipt({count,offset=0,size=16,capacity=32,items=[],itemsIncluded=false}={}){
 const profile=itemsIncluded?'track':'identity',rows=itemsIncluded?items.map(row=>({mute:false,solo:false,mutedBySolo:false,...row})):[],observed=Object.fromEntries([
  ['project.getRootTrackGroup.channelId',sceneAnchor.projectRootId],['application.projectName',sceneAnchor.project],['tracks.itemCount',count],['tracks.scrollPosition',offset],['tracks.exists',true]
 ].map(([path,value])=>[path,stamp(value)]));
 const scrollFrameContext=JSON.stringify({buildId,extensionInstanceId,scope:'tracks',count,offset,size,capacity});
 const frameContext=JSON.stringify([scrollFrameContext,itemsIncluded,observed,rows,profile]);
 const actual={scope:'tracks',profile,detailFields:profile==='track'?trackDetailFields:[],exists:true,count,offset,size,capacity,ownerTrackId:null,project:sceneAnchor.project,projectRootId:sceneAnchor.projectRootId,buildId,extensionInstanceId,itemsIncluded,items:rows,observed,scrollFrameContext,scrollContext:hash(scrollFrameContext),frameContext,context:hash(frameContext)};
 const samples=[{...actual,sampleTick:1},{...actual,sampleTick:2}];
 return{success:true,verified:true,executed:false,executionUnknown:false,guardExecutionUnknown:false,action:'state',scope:'tracks',before:{...actual,sampleTick:0},actual:samples[1],samples,getterPasses:2,writesUncertainUntilReload:false,newWindowItemsVerified:itemsIncluded,nativeCallEvidence:{available:true,entered:0,returned:0,effects:[],untrackedMutationPossible:false}};
}

export function syntheticSceneLauncherWindow(request,{count,offset=0,items=[],itemsIncluded=false,trackCount=0,trackOffset=0}={}){
 return syntheticLauncherReceipt(sceneAnchor,{kind:request.kind,trackPath:request.trackPath,trackId:request.trackId,size:16,count,offset,items,itemsIncluded,trackCount,trackOffset,valueFreshness:'stableGetters'});
}
