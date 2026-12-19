import test from 'node:test';import assert from 'node:assert/strict';
import {normalizeDeviceInventory,matchPublicReadReceipts} from '../drafts/polysynth-insert-review-20261020/runtime/observations.mjs';
import {nativeBuildId,projectName,track} from '../drafts/polysynth-insert-review-20261020/runtime/policy.mjs';
function fixture(count=1){
 const scope={project:projectName,projectRootId:'synthetic-root',rootRevision:2,nameRevision:4,buildId:nativeBuildId,extensionInstanceId:'10000000-0000-4000-8000-000000000001',connectionGeneration:1,scopeGeneration:0};
 const projectScope={projectRootId:scope.projectRootId,rootRevision:2,project:projectName,nameRevision:4,extension:{instance:scope.extensionInstanceId,build:nativeBuildId}};
 const result={success:true,verified:true,trackId:track.id,count,devices:count?[{id:track.id+'/device/0',index:0,position:0,bankIndex:0,name:'Polysynth',type:'instrument'}]:[],projectScope,deviceAnchor:'synthetic-anchor'};
 return{scope,result};
}
test('empty and one-device public inventory normalize supplied values without claiming provenance',()=>{
 for(const count of[0,1]){const f=fixture(count),r=normalizeDeviceInventory(f.result,f.scope,{cursorTrackId:track.id});assert.equal(r.count,count);assert.equal(r.trackId,track.id);assert.equal(r.nativeProvenanceVerified,undefined);if(count)assert.equal(r.devices[0].type,'instrument');}
});
for(const[name,change]of Object.entries({owner:f=>f.result.trackId='other',cursor:f=>f.cursor='other',rootABA:f=>f.result.projectScope.rootRevision++,nameRevision:f=>f.result.projectScope.nameRevision++,sparse:f=>delete f.result.devices[0],position:f=>f.result.devices[0].position++,id:f=>f.result.devices[0].id='wrong/device/0',count:f=>f.result.count=2,uncertain:f=>f.result.executionUnknown=true}))test('device normalization rejects '+name,()=>{const f=fixture();change(f);assert.throws(()=>normalizeDeviceInventory(f.result,f.scope,{cursorTrackId:f.cursor??track.id}));});
test('aggregate public inventory cannot substitute for native metadata and row receipts',()=>{
 const f=fixture(),r={request:{op:'read',path:'application.projectName'},result:{success:true,verified:true,executed:false,value:projectName},ownScopeBefore:true,ownScopeAfter:true,sampledRootBound:true,resultReceived:true,extensionInstanceId:f.scope.extensionInstanceId,connectionGeneration:1,scopeGeneration:0};
 assert.throws(()=>matchPublicReadReceipts({request:{name:'bitwig_list_devices',arguments:{track:{id:track.id}}},result:f.result,receipts:[r],scope:f.scope}),/DEVICE_METADATA_RECEIPT_REQUIRED/);
});
