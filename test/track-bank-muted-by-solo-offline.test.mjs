import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import test from 'node:test';
import {confirmedTrackBankState} from '../src/legacy/track-bank-paging.mjs';

const hash=value=>createHash('sha256').update(value).digest('hex');
const scope='tracks';
const details=['isGroupExpanded','volume','pan','mute','solo','mutedBySolo','arm','isActivated','monitorMode','color','canHoldAudioData','canHoldNoteData','volumeDisplay','panDisplay'];

function receipt({omitItemMutedBySolo=false,omitFreshnessPath=false}={}) {
  const item={windowIndex:0,bankIndex:0,exists:true,id:'track-1',name:'Track',position:0,type:'Audio',isGroup:false,
    isGroupExpanded:false,volume:0.5,pan:0.5,mute:false,solo:false,mutedBySolo:true,arm:false,isActivated:true,
    monitorMode:'AUTO',color:[0.1,0.2,0.3,1],canHoldAudioData:true,canHoldNoteData:true,volumeDisplay:'0 dB',panDisplay:'0'};
  if(omitItemMutedBySolo)delete item.mutedBySolo;

  const observed={
    'project.getRootTrackGroup.channelId':{value:'root-1',revision:1,epoch:1},
    'application.projectName':{value:'Offline Test',revision:1,epoch:1},
    'tracks.itemCount':{value:1,revision:1,epoch:1},
    'tracks.scrollPosition':{value:0,revision:1,epoch:1},
    'tracks.exists':{value:true,revision:1,epoch:1}
  };
  const values={exists:true,channelId:'track-1',name:'Track',position:0,trackType:'Audio',isGroup:false,
    isGroupExpanded:false,volume:0.5,pan:0.5,mute:false,solo:false,mutedBySolo:true,arm:false,isActivated:true,
    monitorMode:'AUTO',color:[0.1,0.2,0.3,1],canHoldAudioData:true,canHoldNoteData:true,volumeDisplay:'0 dB',panDisplay:'0'};
  const toPath=field=>field==='mutedBySolo'?'isMutedBySolo':field==='volumeDisplay'?'volume.displayedValue':field==='panDisplay'?'pan.displayedValue':field;
  const rowFields=['exists','channelId','name','position','trackType','isGroup',...details];
  const fields={};
  for(const field of rowFields){
    if(omitFreshnessPath&&field==='mutedBySolo')continue;
    const path=`${scope}.0.${toPath(field)}`;
    const value=values[field];
    observed[path]={value,revision:1,epoch:1};
    fields[path]={source:'PUBLIC_GETTER_MATCHES_EXISTING_CALLBACK',callbackEpoch:1,callbackRevision:1,minimumCallbackEpoch:0,callbackAfterFence:true};
  }
  const rowFreshnessEvidence={mode:'stableGetters',fields};
  const scrollFrameContext=JSON.stringify(['build','instance',scope]);
  const actual={scope,profile:'track',detailFields:details,exists:true,count:1,offset:0,size:1,capacity:1,sampleTick:3,
    project:'Offline Test',projectRootId:'root-1',buildId:'a'.repeat(64),extensionInstanceId:'00000000-0000-4000-8000-000000000001',ownerTrackId:null,
    observed,itemsIncluded:true,items:[item],rowFreshnessEvidence,scrollFrameContext,scrollContext:hash(scrollFrameContext)};
  actual.frameContext=JSON.stringify([scrollFrameContext,true,observed,actual.items,'track',rowFreshnessEvidence]);
  actual.context=hash(actual.frameContext);
  const sample=(sampleTick)=>({...actual,sampleTick});
  return {success:true,verified:true,executed:false,executionUnknown:false,guardExecutionUnknown:false,action:'state',scope,
    getterPasses:2,before:{sampleTick:1},actual,samples:[sample(2),sample(3)]};
}

test('track profile preserves the API muted-by-solo value independently from mute and solo',()=>{
  const result=confirmedTrackBankState(receipt(),scope,{items:true,profile:'track'});
  assert.equal(result.items[0].mute,false);
  assert.equal(result.items[0].solo,false);
  assert.equal(result.items[0].mutedBySolo,true);
  assert.ok(Object.hasOwn(result.observed,'tracks.0.isMutedBySolo'));
});

test('track profile rejects a missing mutedBySolo item or a freshness receipt on the wrong API path',()=>{
  assert.throws(()=>confirmedTrackBankState(receipt({omitItemMutedBySolo:true}),scope,{items:true,profile:'track'}));
  assert.throws(()=>confirmedTrackBankState(receipt({omitFreshnessPath:true}),scope,{items:true,profile:'track'}));
});
