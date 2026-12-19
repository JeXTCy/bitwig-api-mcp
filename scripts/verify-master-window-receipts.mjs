import {readFile} from 'node:fs/promises';import {join} from 'node:path';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
export async function verifyMasterWindowReceipts(dev){
 const rows=[];
 for(const mode of ['stateful','stateless'])for(const fault of ['none','unknown','rootBefore','rootAfter','mainABA','cursorABA','masterRebound']){
  const path=join(dev,'docs/master-window-http-'+mode+'-'+fault+'.json'),bytes=await readFile(path),r=JSON.parse(bytes);
  assert.equal(r.source,'actual_production_dispatcher_public_api_proxy_fixture');assert.equal(r.fullProductionService,true);assert.equal(r.nativeBitwigVerified,false);assert.equal(r.ownHttpServerClosed,true);assert.equal(r.fixture.exitCode,0);assert.equal(r.fixture.pending,0);assert.equal(r.evidence.length,r.commands.length);assert.ok(r.evidence.every(e=>e.fixtureExecution.nativeBitwigVerified===false&&e.fixtureExecution.cursorSelections===0&&/^[a-f0-9]{64}$/.test(e.receiptSha256)));assert.ok(!r.commands.some(c=>c.op==='targetTrack'));
  assert.equal(r.commands.filter(c=>c.op==='master').length,1);const master=r.evidence.find(e=>e.op==='master').master;
  assert.equal(master.executed,false);assert.equal(master.nativeCallEvidence.entered,0);assert.equal(master.nativeCallEvidence.returned,0);
  const success=['none','mainABA','cursorABA'].includes(fault);
  if(success){assert.equal(r.result.verified,true);assert.equal(r.result.count,16);assert.equal(r.result.master.id,'master');assert.equal(r.result.master.index,-1);assert.equal(master.masterPropertiesVerified,true);assert.equal(master.getterPasses,2);assert.equal(master.samples.length,2);assert.deepEqual(master.data,r.result.master);assert.equal(Object.keys(master.data).length,14);for(const sample of master.samples){assert.equal(sample.scope,'master');assert.equal(createHash('sha256').update(sample.frameContext).digest('hex'),sample.context);assert.ok(Object.values(sample.observed).every(x=>x.epoch>0&&x.revision>0));assert.deepEqual(JSON.parse(sample.frameContext)[2],master.data);}}
  else{assert.equal(r.result.verified,false);if(fault==='unknown'){assert.equal(r.result.executionUnknown,true);assert.equal(master.guardExecutionUnknown,true);assert.equal(master.getterReadEvidence.executionUnknown,true);assert.equal(master.data,null);assert.equal(r.commands.at(-1).op,'master');}else if(fault==='rootAfter'){assert.equal(r.result.error.code,'STALE_TARGET');const at=r.commands.findIndex(c=>c.op==='master');assert.ok(r.commands.slice(at+1).every(c=>c.op==='read'));}else{assert.equal(master.verified,false);assert.equal(master.data,null);assert.ok(['MASTER_CALLBACK_NOT_FRESH','STALE_TARGET'].includes(master.error.code));assert.equal(r.commands.at(-1).op,'master');}}
  assert.equal(r.lifecycle.unresolvedRequests,success?0:1);assert.equal(r.lifecycle.ownSessionTerminated,mode==='stateful'&&success);
  rows.push({mode,fault,path,commands:r.commands.length,receipts:r.evidence.length,sha256:createHash('sha256').update(bytes).digest('hex')});
 }
 const tests=JSON.parse(await readFile(join(dev,'docs/master-window-fixtures.json')));assert.equal(tests.checks,42);assert.equal(tests.nativeBitwigVerified,false);assert.equal(tests.receipts.length,2);
 return rows;
}
