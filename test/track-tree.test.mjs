import test from 'node:test';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';import {z} from 'zod';import {definitions} from '../src/server.mjs';import {listTrackTree} from '../src/legacy/track-tree.mjs';import {confirmedTrackBankState} from '../src/legacy/track-bank-paging.mjs';import {connectOfflineMcpClient} from './fixtures/offline-mcp-client.mjs';
const hash=value=>createHash('sha256').update(value).digest('hex');
const trackDetailFields=['isGroupExpanded','volume','pan','mute','solo','mutedBySolo','arm','isActivated','monitorMode','color','canHoldAudioData','canHoldNoteData','volumeDisplay','panDisplay'];
function bankReceipt(scope,entries,offset,ownerTrackId,itemsIncluded=false){
 const count=entries.length,size=16,buildId='c'.repeat(64),extensionInstanceId='00000000-0000-4000-8000-000000000001',project='Project',projectRootId='root-id';
 const rows=itemsIncluded?entries.slice(offset,offset+size).map((track,windowIndex)=>({...track,index:offset+windowIndex,bankIndex:offset+windowIndex,windowIndex,mute:track.mute??false,solo:track.solo??false,mutedBySolo:track.mutedBySolo??false})):[];
 const observed={
  'project.getRootTrackGroup.channelId':{value:projectRootId,revision:1,epoch:1},
  'application.projectName':{value:project,revision:1,epoch:1},
  [scope+'.itemCount']:{value:count,revision:1,epoch:1},
  [scope+'.scrollPosition']:{value:offset,revision:offset+1,epoch:offset+1},
  [scope+'.exists']:{value:count>0,revision:1,epoch:1}
 };
 const profile=itemsIncluded?'track':'identity',items=rows,detailFields=itemsIncluded?trackDetailFields:[],stableAnchor=JSON.stringify([buildId,extensionInstanceId,scope,size,count,projectRootId,ownerTrackId]),scrollFrameContext=JSON.stringify([stableAnchor,observed]),frameContext=JSON.stringify([scrollFrameContext,itemsIncluded,observed,items,profile]);
 const base={scope,profile,detailFields,exists:count>0,count,offset,size,capacity:size,project,projectRootId,buildId,extensionInstanceId,ownerTrackId,observed,scrollFrameContext,scrollContext:hash(scrollFrameContext),frameContext,context:hash(frameContext),itemsIncluded,items};
 const beforeTick=bankReceipt.tick??0;bankReceipt.tick=beforeTick+3;
 const first={...base,sampleTick:beforeTick+1},actual={...base,sampleTick:beforeTick+2};
 return {success:true,verified:true,executed:false,executionUnknown:false,guardExecutionUnknown:false,action:'state',scope,getterPasses:2,before:{sampleTick:beforeTick},actual,samples:[first,actual]};
}
bankReceipt.tick=0;
test('synthetic two-sample track-bank receipts satisfy the current paging contract',()=>{
 const anchor={project:'Project',projectRootId:'root-id',rootRevision:1,nameRevision:1,extension:null},roots=Array.from({length:19},(_,i)=>({id:'root'+i,name:'Root',type:'Audio',isGroup:false})),children=Array.from({length:20},(_,i)=>({id:'child'+i,name:'Child',type:'Audio',isGroup:false}));
 for(const [scope,entries,offset,owner]of [['trackRoots',roots,16,null],['trackChildren',children,0,'root0']])for(const items of [false,true])assert.doesNotThrow(()=>confirmedTrackBankState(bankReceipt(scope,entries,offset,owner,items),scope,{items,anchor}));
});
function service({roots=18,children=19,changedOwner=false,missing=false,wrongParent=false,bankMasterMismatch=false,concurrent=false,staleInventorySlot=false,wrongFocusName=false}={}){
 const item=(id,name,isGroup=false)=>({id,name,type:isGroup?'Group':'Audio',isGroup,isGroupExpanded:false,volume:0.5,pan:0.5,mute:false,solo:false,arm:false});
 const top=Array.from({length:roots},(_,i)=>item('root'+i,'Same name',i===0)),nested=Array.from({length:children},(_,i)=>item('child'+i,'Same name',i===0)),grand=[item('grand','Same name')],flat=top.flatMap(t=>t.isGroup?[t,...nested.flatMap(c=>c.isGroup?[c,...grand]:[c])]:[t]);
 const master={...item('master','Master'),type:'Master',isMaster:true},all=new Map([...flat,master].map(t=>[t.id,t])),parent=new Map([...top.map(t=>[t.id,null]),...nested.map(t=>[t.id,'root0']),['grand','child0']]);
 let cursor='root1',calls=0;const offsets={tracks:0,trackRoots:roots+1>16?16:0,trackChildren:0},pages=[],selections=[];
 const projectScope={projectRootId:'root-id',rootRevision:1,project:'Project',nameRevision:1,extension:null};
 const bankItems=[...flat,master].map((t,bankIndex)=>({...t,bankIndex}));
  const contents=()=>cursor==='root0'?[...nested,{...master,id:bankMasterMismatch?cursor+'wrong':cursor}]:cursor==='child0'?[...grand,{...master,id:bankMasterMismatch?cursor+'wrong':cursor}]:[],bankEntries=scope=>scope==='tracks'?bankItems:scope==='trackRoots'?[...top,master]:contents(),s={pages,selections,get inventoryReads(){return calls;},async listTracks(){calls++;return {success:true,verified:true,projectScope,tracks:flat.map((t,index)=>({...t,index,bankIndex:index,volume:concurrent&&calls>1?0.7:t.volume})),bankItems,bankWindow:{size:16,offset:0},master,count:flat.length,bankItemCount:bankItems.length};},async focusTrack(t){cursor=t.id;if(all.get(t.id)?.isGroup)offsets.trackChildren=0;return all.get(t.id);},async page(path,n){const key=path.split('.')[0];offsets[key]=n;pages.push({key,n});},async read(path){
  if(path==='project.getRootTrackGroup.channelId')return {value:'root-id',observedRevision:1};if(path==='project.getRootTrackGroup.exists')return {value:true,observedRevision:1};
  if(path==='application.projectName')return {value:'Project',observedRevision:1};if(path==='cursorTrack.exists')return {value:true};if(path==='cursorTrack.channelId')return {value:cursor};if(path==='cursorTrack.isGroup')return {value:all.get(cursor).isGroup};if(path==='trackParent.exists')return {value:all.get(cursor).isGroup||parent.get(cursor)!==null};if(path==='trackParent.channelId')return {value:wrongParent?'wrong':all.get(cursor).isGroup?cursor:parent.get(cursor)};
  const [key,property]=path.split('.');return {value:property==='scrollPosition'?offsets[key]:(key==='trackRoots'?top.length+1:contents().length),observedRevision:1};
 },async call(c){
  if(c.op==='targetTrack'){
   const requested=all.get(c.trackId),slot=flat.indexOf(requested)-offsets.tracks;
   const actualValue=path=>path==='application.projectName'?'Project':path==='tracks.itemCount'?flat.length+1:path==='tracks.scrollPosition'?offsets.tracks:path.endsWith('.channelId')?(staleInventorySlot?'foreign':flat[offsets.tracks+Number(path.split('.')[1])]?.id):path.endsWith('.name')?flat[offsets.tracks+Number(path.split('.')[1])]?.name:path.endsWith('.trackType')?flat[offsets.tracks+Number(path.split('.')[1])]?.type:path.endsWith('.isGroup')?flat[offsets.tracks+Number(path.split('.')[1])]?.isGroup:undefined;
   if(!c.inventoryGuard||slot<0||slot>=16||c.preconditions.some(p=>actualValue(p.path)!==p.value))return {success:false,verified:false,error:{code:'CONCURRENT_CHANGE'}};
   selections.push(c);cursor=c.trackId;if(requested.isGroup)offsets.trackChildren=0;return {success:true,verified:true,trackId:cursor,name:wrongFocusName?'changed':requested.name,type:requested.type,isGroup:requested.isGroup,observedParentTrackId:wrongParent?'wrong':requested.isGroup?cursor:parent.get(cursor)||master.id};
  }
   if(c.op==='trackBankWindow'&&c.action==='state'){const ownerTrackId=c.scope==='trackChildren'?cursor:null;return bankReceipt(c.scope,bankEntries(c.scope),offsets[c.scope],ownerTrackId);}
   if(c.op==='trackWindow'){const entries=bankEntries(c.scope),offset=offsets[c.scope],ownerTrackId=c.scope==='trackChildren'?cursor:null,receipt=bankReceipt(c.scope,entries,offset,ownerTrackId,true),items=receipt.actual.items.filter(t=>!missing||t.id!=='child1');return {...receipt,data:{items,count:entries.length,offset,parentTrackId:changedOwner&&c.scope==='trackChildren'?'foreign':c.parentTrackId,project:'Project'}};}
   return {success:false,verified:false,error:{code:'UNEXPECTED_COMMAND'}};
 },get cursor(){return cursor;}};return s;
}
test('hierarchy pages >16 roots and children, preserves equal names, parent IDs, closed groups, restores cursor',async()=>{
 const s=service(),r=await listTrackTree(s,{maxDepth:32,maxNodes:1000});assert.equal(r.complete,true,JSON.stringify({errors:r.errors,pages:s.pages,cursor:s.cursor}));assert.equal(r.verified,true);assert.equal(r.tree.length,18);assert.equal(r.visitedTracks,38);assert.equal(r.tree[0].children.length,19);assert.equal(r.tree[0].children[0].children[0].parentTrackId,'child0');assert.equal(r.tree[0].children[0].children[0].observedParentTrackId,'child0');assert.equal(r.tree[0].children[0].children[0].route.length,3);assert.equal(r.tree[0].isGroupExpanded,false);assert.equal(s.cursor,'root1');assert.ok(s.pages.some(p=>p.key==='trackChildren'&&p.n===16));assert.deepEqual(s.pages.at(-1),{key:'trackRoots',n:16});
});
test('node and depth limits explicitly refuse verified complete snapshots',async()=>{
 for(const a of [{maxDepth:0,maxNodes:1000},{maxDepth:32,maxNodes:2}]){const r=await listTrackTree(service(),a);assert.equal(r.success,true);assert.equal(r.verified,false);assert.equal(r.complete,false);assert.ok(r.limits.length>0);}
});
test('changed bank owner, missing items, independent parent mismatch and concurrent flat values cannot verify',async()=>{
 for(const args of [{changedOwner:true},{missing:true},{wrongParent:true},{bankMasterMismatch:true},{concurrent:true},{staleInventorySlot:true},{wrongFocusName:true}]){const r=await listTrackTree(service(args),{maxDepth:32,maxNodes:1000});assert.equal(r.success,false);assert.equal(r.verified,false);assert.equal(r.complete,false);assert.ok(r.errors.length>0);}
});
test('inventory focus pages to the global flat slot, guards identity, and needs only initial/final global inventories',async()=>{
 const s=service(),r=await listTrackTree(s,{maxDepth:32,maxNodes:1000});assert.equal(r.verified,true);assert.equal(s.inventoryReads,2);assert.equal(s.selections.length,38);const last=s.selections.find(t=>t.trackId==='root17');assert.ok(last.preconditions.some(p=>p.path==='tracks.scrollPosition'&&p.value===32));assert.ok(last.preconditions.some(p=>p.path==='tracks.5.channelId'&&p.value==='root17'));assert.ok(last.preconditions.some(p=>p.path==='tracks.itemCount'&&p.value===39));assert.equal(last.expectedParentTrackId,'master');assert.equal(s.selections.find(t=>t.trackId==='grand').expectedParentTrackId,'child0');
 const stale=service({staleInventorySlot:true}),failed=await listTrackTree(stale,{maxDepth:32,maxNodes:1000});assert.equal(failed.verified,false);assert.equal(stale.selections.length,0);
});
test('empty group is complete at depth limit, master is returned separately',async()=>{
 const s=service({roots:1,children:0}),r=await listTrackTree(s,{maxDepth:0,maxNodes:1});assert.equal(r.complete,true);assert.equal(r.visitedTracks,1);assert.equal(r.tree[0].childCount,0);assert.equal(r.master.id,'master');assert.ok(!r.tree.some(t=>t.id==='master'));
});

test('MCP bitwig_list_track_tree handler preserves verified paging, parent links, and cursor restoration',async()=>{
 const s=service(),tool=definitions.find(item=>item.name==='bitwig_list_track_tree');assert.ok(tool);
 const args=z.object(tool.schema).strict().parse({maxDepth:32,maxNodes:1000}),r=await tool.handler(s,args);
 assert.equal(r.complete,true);assert.equal(r.verified,true);assert.equal(r.visitedTracks,38);assert.equal(r.tree.length,18);
 assert.equal(r.tree[0].children[0].children[0].parentTrackId,'child0');assert.equal(s.cursor,'root1');
 assert.ok(s.pages.some(page=>page.key==='trackChildren'&&page.n===16));assert.deepEqual(s.pages.at(-1),{key:'trackRoots',n:16});
});

test('bitwig_list_track_tree passes through the registered MCP SDK client with verified paging',async()=>{
 const s=service(),tool=definitions.find(item=>item.name==='bitwig_list_track_tree');assert.ok(tool);
 const args=z.object(tool.schema).strict().parse({maxDepth:32,maxNodes:1000}),session=await connectOfflineMcpClient(s);
 try{
  const response=await session.client.callTool({name:'bitwig_list_track_tree',arguments:args});
  assert.notEqual(response.isError,true);
  const result=response.structuredContent;
  assert.equal(result.success,true);assert.equal(result.complete,true);assert.equal(result.verified,true);
  assert.equal(result.visitedTracks,38);assert.equal(result.tree.length,18);
  assert.equal(result.tree[0].children[0].children[0].parentTrackId,'child0');
  assert.equal(s.cursor,'root1');
  assert.ok(s.pages.some(page=>page.key==='trackChildren'&&page.n===16));
  assert.deepEqual(s.pages.at(-1),{key:'trackRoots',n:16});
 }finally{await session.close();}
});
