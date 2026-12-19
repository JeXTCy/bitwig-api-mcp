import {readFile} from 'node:fs/promises';import {join} from 'node:path';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
export async function verifyBankRegistrationReceipts(dev){
 const bytes=await readFile(join(dev,'docs/bank-registration-fixtures.json')),f=JSON.parse(bytes);assert.equal(f.checks,83);assert.equal(f.nativeBitwigVerified,false);assert.equal(f.receipts.length,18);assert.equal(f.source,'actual_production_Graph_register_public_api_proxy_fixture');
 assert.deepEqual([...new Set(f.receipts.map(x=>x.type))].sort(),['BrowserFilterItemBank','ClipLauncherSlotBank','DeviceBank','DeviceLayerBank','DrumPadBank','SceneBank']);for(const r of f.receipts){assert.equal(r.capacity,16);assert.deepEqual(r.indices,Array.from({length:r.size},(_,i)=>i));assert.equal(r.nativeBitwigVerified,false);}
 const rows=[];for(const mode of ['stateful','stateless']){
  const path=join(dev,'docs/scene-stop-paging-http-'+mode+'-guardUnknown.json'),raw=await readFile(path),r=JSON.parse(raw);
  assert.equal(r.nativeBitwigVerified,false);assert.equal(r.source,'actual_production_dispatcher_public_api_proxy_fixture');assert.equal(r.fixture.exitCode,0);assert.equal(r.fixture.pending,0);assert.equal(r.ownHttpServerClosed,true);assert.equal(r.evidence.length,r.commands.length);assert.equal(r.result.executed,null);assert.equal(r.result.executionUnknown,true);assert.equal(r.result.verified,false);assert.equal(r.result.noAutomaticRetry,true);assert.equal(r.commands.at(-1).op,'sceneStopTrack');assert.equal(r.commands.filter(c=>c.op==='sceneStopTrack').length,1);assert.deepEqual(r.evidence.at(-1).fixtureTrackStops,[]);assert.equal(r.evidence.at(-1).guardExecutionUnknown,true);assert.equal(r.evidence.at(-1).nativeCallEvidence.entered,0);assert.equal(r.evidence.at(-1).nativeCallEvidence.returned,0);assert.equal(r.lifecycle.unresolvedRequests,1);assert.equal(r.lifecycle.ownSessionTerminated,false);
  const command=r.commands.at(-1);assert.equal(command.beforeBank.size,2);assert.equal(command.beforeBank.capacity,16);assert.equal(command.beforeWindow.length,2);
  rows.push({mode,path,commands:r.commands.length,receipts:r.evidence.length,sha256:createHash('sha256').update(raw).digest('hex')});
 }
 return {checks:f.checks,fixtureSha256:createHash('sha256').update(bytes).digest('hex'),bankTypes:6,receipts:rows};
}
