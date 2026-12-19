import {readFile} from 'node:fs/promises';import {join} from 'node:path';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
export async function verifyClipSlotReceipts(dev){
 const rows=[];
 for(const mode of ['stateful','stateless'])for(const fault of ['none','unknown','rootABA']){
  const path=join(dev,'docs/clip-slot-paging-http-'+mode+'-'+fault+'.json'),bytes=await readFile(path),r=JSON.parse(bytes);
  assert.equal(r.source,'actual_production_dispatcher_public_api_proxy_fixture');assert.equal(r.nativeBitwigVerified,false);assert.equal(r.preBoundCursor,true);assert.equal(r.fullTrackRetargetVerified,false);assert.equal(r.fixture.exitCode,0);assert.equal(r.fixture.pending,0);assert.equal(r.ownHttpServerClosed,true);assert.equal(r.evidence.length,r.commands.length);
  assert.ok(r.evidence.every(e=>e.fixtureExecution.nativeBitwigVerified===false&&e.fixtureExecution.cursorSelections===0&&/^[a-f0-9]{64}$/.test(e.receiptSha256)));
  const out=r.results[0].result;
  if(fault==='none'){
   assert.equal(out.success,true);assert.equal(out.executed,false);assert.equal(out.state,'DRY_RUN');assert.equal(r.results.length,2);assert.equal(r.results[1].result.state,'DRY_RUN');const command=r.commands.find(c=>c.op==='invoke');assert.equal(command.path,'cursorTrack.clips.1');assert.deepEqual(command.bankWindow,{size:2,capacity:16,totalItems:7,offset:4});assert.ok(command.preconditions.some(p=>p.path==='project.getRootTrackGroup.channelId'&&p.observedRevision>0));assert.ok(r.evidence.filter(e=>e.op==='launcherItems').every(e=>e.size===2&&e.offset===4&&e.getterPasses===2));
  }else{
   assert.equal(out.verified,false);assert.ok(!r.commands.some(c=>c.op==='invoke'||c.op==='bindNoteCursor'));if(fault==='unknown'){assert.equal(out.executionUnknown,true);assert.equal(r.commands.at(-1).op,'launcherItems');}else{assert.equal(out.error.code,'STALE_TARGET');const at=r.commands.findIndex(c=>c.op==='launcherItems');assert.ok(r.commands.slice(at+1).every(c=>c.op==='read'));}
  }
  assert.equal(r.lifecycle.unresolvedRequests,fault==='none'?0:1);
  rows.push({mode,fault,path,commands:r.commands.length,receipts:r.evidence.length,sha256:createHash('sha256').update(bytes).digest('hex')});
 }
 return rows;
}
