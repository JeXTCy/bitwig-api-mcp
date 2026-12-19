import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { once } from 'node:events';
import { Bridge } from '../src/legacy/bridge.mjs';

test('TCP bridge preserves split UTF-8, proves build identity and clears pending calls on disconnect',async()=>{
  let peer;const server=net.createServer(socket=>{peer=socket;socket.on('error',()=>{});});server.listen(0,'127.0.0.1');await once(server,'listening');
  const connected=once(server,'connection');
  const instanceId='00000000-0000-4000-8000-000000000001',oldBuildId='a'.repeat(64),actualBuildId='b'.repeat(64);
  const bridge=new Bridge(server.address().port);bridge.expectedBuildId=actualBuildId;bridge.connect();
  try{
    await connected;
    const oldState={extensionInstanceId:instanceId,buildId:oldBuildId,projectName:'Bässe – Prüfprojekt'};
    const event=Buffer.from(JSON.stringify({event:'state',extensionInstanceId:instanceId,buildId:oldBuildId,data:oldState})+'\n');const split=event.indexOf(Buffer.from('ä'))+1;
    const firstEvent=once(bridge,'event');peer.write(event.subarray(0,split));await new Promise(resolve=>setImmediate(resolve));peer.write(event.subarray(split));await firstEvent;
    assert.equal(bridge.state.projectName,'Bässe – Prüfprojekt');assert.equal(bridge.compatible,false);
    await assert.rejects(bridge.call({op:'read',path:'x'}),e=>e.code==='EXTENSION_BUILD_MISMATCH');
    const nextEvent=once(bridge,'event'),actualState={extensionInstanceId:instanceId,buildId:actualBuildId};peer.write(JSON.stringify({event:'state',extensionInstanceId:instanceId,buildId:actualBuildId,data:actualState})+'\n');await nextEvent;assert.equal(bridge.compatible,true);
    const pending=bridge.call({op:'read',path:'x'});const failed=assert.rejects(pending,e=>e.code==='EXTENSION_NOT_CONNECTED');peer.destroy();await failed;assert.equal(bridge.pending.size,0);assert.equal(bridge.connected,false);
  }finally{bridge.close();peer?.destroy();await new Promise(resolve=>server.close(resolve));}
});
