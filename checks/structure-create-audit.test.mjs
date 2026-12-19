import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {compareCreateWindows} from '../drafts/track-structure-settle-20261020/native-harness/audit-create.mjs';
import {withOfflineHostImportGuards} from '../scripts/check-controlled-host-entry-20261019.mjs';
function fixture(){
 const scope={project:'MCP TEST Structure Settle 20261020',projectRootId:'FIXTURE_ROOT',buildId:'FIXTURE_BUILD',extensionInstanceId:'FIXTURE_INSTANCE'};
 const item=(id,name)=>({id,name,exists:true,arm:false,mute:true});
 const window=items=>({success:true,verified:true,newWindowItemsVerified:true,trackDetailValuesVerified:true,getterPasses:2,rowFreshnessMode:'stableGetters',rowGetterFreshnessVerified:true,actual:{project:scope.project,projectRootId:scope.projectRootId,buildId:scope.buildId,extensionInstanceId:scope.extensionInstanceId,scope:'tracks',profile:'track',exists:true,itemsIncluded:true,offset:0,size:16,count:items.length,items:items.map((r,i)=>({...r,bankIndex:i,windowIndex:i}))}});
 const existing=[item('old1','Existing 1'),item('master','Master')],created={id:'new','name':'OPENCODE MCP TEST'};
 const before=window(existing),first=window([...existing,item(created.id,created.name)]),second=structuredClone(first);
 return{scope,created,before,first,second};
}
test('supplied complete windows compare exact new ID/name without claiming independent native verification',()=>{const r=compareCreateWindows(fixture());assert.equal(r.suppliedWindowComparisonPassed,true);assert.equal(r.independentCreateReadbackVerified,false);assert.equal(r.beforeCount,2);assert.equal(r.actualCount,3);assert.equal(r.completeProjectContentVerified,false);assert.equal(r.mcpSaveVerified,false);});
test('independent create comparator rejects sparse, duplicate, partial and non-array rows',()=>{for(const mutate of[f=>delete f.first.actual.items[1],f=>f.first.actual.items[2].id='old1',f=>f.first.actual.count=4,f=>f.first.actual.items={...f.first.actual.items,length:3},f=>f.first.getterPasses='2',f=>f.first.rowGetterFreshnessVerified=false]){const f=fixture();mutate(f);assert.throws(()=>compareCreateWindows(f));}});
test('different snapshots, changed old arm, wrong scope and missing exact created ID never verify',()=>{for(const mutate of[f=>f.second.actual.items[2].name='Other',f=>{f.first.actual.items[0].arm=true;f.second.actual.items[0].arm=true;},f=>f.first.actual.projectRootId='Other',f=>f.created.id='not-returned']){const f=fixture();mutate(f);assert.throws(()=>compareCreateWindows(f));}});
test('reordered previous tracks cannot pass through ID-set preservation alone',()=>{const f=fixture();for(const w of[f.first,f.second]){[w.actual.items[0],w.actual.items[1]]=[w.actual.items[1],w.actual.items[0]];w.actual.items.forEach((r,i)=>{r.bankIndex=i;r.windowIndex=i;});}assert.throws(()=>compareCreateWindows(f),/^AssertionError \[ERR_ASSERTION\]: PREVIOUS_TRACK_ORDER_CHANGED/);});
test('real one-step model runner and independent reader reject missing consent before network or subprocess',async()=>{const bytes=await readFile(new URL('../drafts/track-structure-settle-20261020/native-harness/RUNTIME_BINDING.json',import.meta.url)),sha=createHash('sha256').update(bytes).digest('hex');const r=await withOfflineHostImportGuards(async()=>{const[{runOneCreate},{auditCreatedTrack}]=await Promise.all([import('../drafts/track-structure-settle-20261020/native-harness/run-one-create.mjs'),import('../drafts/track-structure-settle-20261020/native-harness/audit-create.mjs')]);await assert.rejects(runOneCreate(sha),{message:'FRESH_NATIVE_DECISION_REQUIRED'});await assert.rejects(auditCreatedTrack(sha),{message:'FRESH_NATIVE_DECISION_REQUIRED'});});assert.deepEqual(r.attempts,[]);});
