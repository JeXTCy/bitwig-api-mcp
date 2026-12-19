import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startLifecycleControl, lifecycleRequest, stopLifecycle } from '../src/legacy/server-lifecycle.mjs';

test('local control binds one runtime, rejects stale identity, and acknowledges stop only after drain', async () => {
  const root = await mkdtemp(join(tmpdir(), 'full192-control-'));
  await mkdir(join(root, 'logs'));
  let drained = false, releaseDrain, stopped;
  const stoppedPromise = new Promise(resolve => { stopped = resolve; });
  const control = await startLifecycleControl({root,buildId:'test-build',closeRuntime:async()=>{
    await new Promise(resolve => { releaseDrain=resolve; }); drained=true;
  },onStopped:stopped});
  try {
    const owner = await lifecycleRequest(root,{action:'status'});
    assert.equal(owner.state,'RUNNING');
    assert.equal(owner.pid,process.pid);
    await assert.rejects(startLifecycleControl({root,buildId:'second',closeRuntime:async()=>{}}),{code:'EADDRINUSE'});
    const rejected = await lifecycleRequest(root,{action:'stop',expectedPid:owner.pid,expectedInstanceId:'stale',expectedBuildId:owner.buildId});
    assert.equal(rejected.state,'REJECTED');
    assert.equal(releaseDrain,undefined);
    const result = stopLifecycle(root);
    while (!releaseDrain) await new Promise(resolve=>setTimeout(resolve,5));
    assert.equal((await lifecycleRequest(root,{action:'status'})).state,'STOPPING');
    assert.equal(drained,false);
    releaseDrain();
    const receipt = await result;
    assert.equal(drained,true);
    assert.equal(receipt.state,'STOPPED');
    await stoppedPromise;
    await assert.rejects(lifecycleRequest(root,{action:'status'}));
    const next = await startLifecycleControl({root,buildId:'next',closeRuntime:async()=>{},onStopped:()=>{}});
    assert.notEqual(next.owner.instanceId,owner.instanceId);
    await next.close();
  } finally { await control.close(); await rm(root,{recursive:true,force:true}); }
});

test('failed runtime close cannot produce a STOPPED receipt or allow retry',async()=>{
  const root=await mkdtemp(join(tmpdir(),'full192-control-failure-'));
  await mkdir(join(root,'logs'));
  let attempts=0;
  const control=await startLifecycleControl({root,buildId:'test',closeRuntime:async()=>{attempts++;throw new Error('fixture');},onStopped:()=>assert.fail('must not exit')});
  try{
    await assert.rejects(stopLifecycle(root),/LIFECYCLE_STOP_UNVERIFIED/);
    await assert.rejects(stopLifecycle(root),/LIFECYCLE_OWNER_UNVERIFIED/);
    assert.equal(attempts,1);
  }finally{await control.close();await rm(root,{recursive:true,force:true});}
});

test('immediate repeated stop/rebind tolerates the Windows pipe teardown race after a verified receipt',async()=>{
  const root=await mkdtemp(join(tmpdir(),'full192-control-race-'));
  await mkdir(join(root,'logs'));
  try{
    for(let cycle=0;cycle<20;cycle++){
      let resolveStopped;
      const stopped=new Promise(resolve=>{resolveStopped=resolve;});
      const control=await startLifecycleControl({root,buildId:'race-test',closeRuntime:async()=>{},onStopped:resolveStopped});
      try{
        assert.equal((await stopLifecycle(root)).state,'STOPPED');
        await stopped;
      }finally{await control.close();}
    }
  }finally{await rm(root,{recursive:true,force:true});}
});
