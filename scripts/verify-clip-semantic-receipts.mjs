import {readFile} from 'node:fs/promises';import {join} from 'node:path';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
export const clipSemanticFaults=['none','bindTrack','bindSelection','unknownWindow','unknownMutation','unknownBind','rootBefore','rootAfter','getterAfter','unknownRename','rootAfterRename','getterAfterRename','unknownStop','getterAfterStop'];
export async function verifyClipSemanticReceipts(dev){
 const rows=[];
 for(const mode of ['stateful','stateless'])for(const fault of clipSemanticFaults){
  const path=join(dev,'docs/clip-semantic-paging-http-'+mode+'-'+fault+'.json'),bytes=await readFile(path),r=JSON.parse(bytes);
  assert.equal(r.source,'actual_production_dispatcher_public_api_proxy_fixture');assert.equal(r.nativeBitwigVerified,false);assert.equal(r.fullProductionService,true);assert.equal(r.preBoundCursor,false);assert.equal(r.initial.owner,'root1');assert.equal(r.fixture.exitCode,0);assert.equal(r.fixture.pending,0);assert.equal(r.ownHttpServerClosed,true);assert.equal(r.evidence.length,r.commands.length);
  assert.ok(r.evidence.every(e=>e.fixtureExecution.nativeBitwigVerified===false&&/^[a-f0-9]{64}$/.test(e.receiptSha256)));
  const targets=r.commands.filter(c=>c.op==='targetTrack');assert.ok(targets.length>0);assert.ok(targets.every(c=>c.trackId==='root2'));
  assert.equal(r.evidence.at(-1).fixtureExecution.cursorSelections,targets.length);const targeting=r.evidence.filter(e=>e.op==='targetTrack');assert.ok(targeting.every(e=>e.verified&&e.nativeCallEvidence.entered===1&&e.nativeCallEvidence.returned===1));
  assert.ok(r.commands.filter(c=>c.op==='launcherItems').every(c=>c.offset===5&&c.limit===1));assert.ok(r.evidence.filter(e=>e.op==='launcherWindow'&&e.verified).every(e=>e.size===2));
  const out=r.results[0].result;
  if(fault==='none'){
   assert.equal(r.results.length,9);assert.ok(r.results.every(x=>x.result.success&&x.result.verified));assert.equal(out.lengthBeats,8);assert.equal(out.cursor,'selection');assert.equal(r.results[1].result.cursor,'track');assert.equal(r.results[2].result.independentSlotReadbackVerified,true);assert.deepEqual(r.final.rows.root1,r.initial.rows.root1);assert.equal(r.final.owner,'root2');assert.equal(r.final.pinned,true);
   assert.deepEqual(r.final.mutations,['createEmptyClip:root2:5','setName:root2:5','color:root2:5','launch:root2:5','Track.stop:root2:5','deleteObject:root2:5','record:root2:5','Track.stop:root2:5']);
   const invoked=r.commands.find(c=>c.op==='invoke'&&c.method==='setName'),latestBind=r.commands.slice(0,r.commands.indexOf(invoked)).filter(c=>c.op==='bindNoteCursor').at(-1);assert.ok(latestBind);assert.deepEqual(invoked.bankWindow,latestBind.bankWindow);assert.deepEqual(invoked.projectScope,latestBind.projectScope);assert.deepEqual(invoked.preconditions.slice(0,latestBind.preconditions.length-2),latestBind.preconditions.slice(0,-2));
   assert.equal(r.independentPublicReadbacks.length,3);for(const item of r.independentPublicReadbacks){assert.equal(item.receipt.verified,true);if(item.label!=='foreign-own-bank-page'){assert.equal(item.receipt.getterPasses,2);assert.equal(item.receipt.actual.size,2);assert.equal(item.receipt.actual.offset,4);assert.equal(item.receipt.data.items[0].sceneIndex,5);}}
   const [target,,foreign]=r.independentPublicReadbacks.map(x=>x.receipt.data?.items?.[0]);assert.equal(target.name,'Renamed');assert.deepEqual(target.color,[.75,.125,.5,1]);assert.equal(target.hasContent,true);assert.equal(target.isPlaying,false);assert.equal(target.isRecording,false);assert.equal(foreign.name,'Pattern root1 5');assert.deepEqual(foreign.color,[.25,.5,.75,1]);
  }else if(['bindTrack','bindSelection'].includes(fault)){
   assert.equal(out.verified,true);assert.equal(Object.hasOwn(out,'slotBinding'),false);assert.equal(out.cursor,fault==='bindTrack'?'track':'selection');assert.deepEqual(r.final.mutations,[]);assert.equal(r.final.selectionOwner,'root2');assert.equal(r.final.selectionScene,5);assert.equal(r.final.cursorSelections,1);if(fault==='bindTrack'){assert.equal(r.final.trackOwner,'root2');assert.equal(r.final.trackScene,5);assert.equal(r.final.pinned,true);assert.deepEqual(r.final.navigation,['pin:false','select:root2:5','show:root2:5','pin:true']);}else assert.deepEqual(r.final.navigation,['select:root2:5','show:root2:5']);
  }else{
   assert.equal(out.verified,false);assert.equal(out.noAutomaticRetry,true);
   if(fault==='unknownBind'){assert.equal(out.executed,false);assert.equal(out.nameMutationExecuted,false);assert.equal(out.navigationExecuted,null);assert.equal(out.executionUnknown,true);assert.equal(r.commands.at(-1).op,'bindNoteCursor');assert.ok(!r.commands.some(c=>c.op==='invoke'));}
   else if(['unknownMutation','unknownRename','unknownStop'].includes(fault)){assert.equal(out.executed,null);assert.equal(out.executionUnknown,true);assert.equal(r.commands.at(-1).op,'invoke');assert.equal(r.evidence.at(-1).fixtureExecution.clipMutationEntries,1);assert.equal(r.evidence.at(-1).nativeCallEvidence.entered,1);assert.equal(r.evidence.at(-1).nativeCallEvidence.returned,0);}
   else if(fault==='unknownWindow'){assert.equal(out.executionUnknown,true);assert.equal(r.commands.at(-1).op,'launcherItems');assert.equal(r.evidence.at(-1).fixtureExecution.clipMutationEntries,0);}
   else if(fault==='rootBefore'){assert.equal(out.error.code,'STALE_TARGET');assert.ok(!r.commands.some(c=>c.op==='invoke'||c.op==='bindNoteCursor'));const at=r.commands.findIndex(c=>c.op==='launcherItems');assert.ok(r.commands.slice(at+1).every(c=>c.op==='read'));}
   else{assert.equal(out.executed,true);assert.equal(out.dispatchReceipt.executed,true);assert.equal(out.executionUnknown,fault.startsWith('getterAfter'));assert.equal(r.evidence.at(-1).fixtureExecution.clipMutationEntries,1);assert.equal(r.commands.filter(c=>c.op==='invoke').length,1);const at=r.commands.findIndex(c=>c.op==='invoke');assert.ok(r.commands.slice(at+1).every(c=>c.op==='read'));}
   assert.equal(r.final,null);assert.deepEqual(r.independentPublicReadbacks,[]);
  }
  const known=['none','bindTrack','bindSelection','rootAfter','rootAfterRename'].includes(fault);assert.equal(r.lifecycle.unresolvedRequests,known?0:1);assert.equal(r.lifecycle.ownSessionTerminated,mode==='stateful'&&known);
  rows.push({mode,fault,path,commands:r.commands.length,receipts:r.evidence.length,sha256:createHash('sha256').update(bytes).digest('hex')});
 }
 return rows;
}
