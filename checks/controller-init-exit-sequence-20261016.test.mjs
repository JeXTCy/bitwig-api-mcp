import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import {once} from 'node:events';
import {Bridge} from '../release-candidates/note-preflight-evidence-20261010/src/bridge.mjs';
import {createService} from '../release-candidates/note-preflight-evidence-20261010/src/server.mjs';

test('fixture init/exit/init/exit/init cannot rehabilitate one dispatched write or replay it',{timeout:10000},async()=>{
  const peers=[],commands=[],events=[],buildId='a'.repeat(64);
  const tcp=net.createServer(peer=>{
    peers.push(peer);peer.on('error',()=>{});
    const instance='00000000-0000-4000-8000-'+String(peers.length).padStart(12,'0');
    events.push({kind:'fixture_init',instance});
    peer.on('close',()=>events.push({kind:'fixture_exit',instance}));
    peer.write(JSON.stringify({event:'state',buildId,extensionInstanceId:instance,data:{buildId,extensionInstanceId:instance,projectName:'Isolated lifecycle fixture'}})+'\n');
    let buffer='';peer.on('data',chunk=>{buffer+=chunk;let at;while((at=buffer.indexOf('\n'))>=0){commands.push(JSON.parse(buffer.slice(0,at)));buffer=buffer.slice(at+1);}});
  });
  tcp.listen(0,'127.0.0.1');await once(tcp,'listening');
  const bridge=new Bridge(tcp.address().port);bridge.expectedBuildId=buildId;
  const service=createService(bridge),ready=once(bridge,'event');bridge.connect();await ready;
  try{
    const pending=service.call({op:'set',path:'fixture.value',value:1});
    const rejected=assert.rejects(pending,e=>e.code==='EXTENSION_NOT_CONNECTED');
    await new Promise(resolve=>setImmediate(resolve));await once(peers[0],'data');
    assert.equal(commands.length,1);const oldId=commands[0].id;
    for(let index=0;index<2;index++){
      const next=once(bridge,'event');peers[index].destroy();if(index===0)await rejected;await next;
      peers[index+1].write(JSON.stringify({id:oldId,result:{success:true,verified:true,executed:true}})+'\n');
      await assert.rejects(service.call({op:'read'}),e=>e.code==='NATIVE_SCOPE_QUARANTINED');
      assert.equal(service.nativeSafety.status.quarantined,true);assert.equal(bridge.pending.size,0);assert.equal(commands.length,1);
    }
    assert.equal(bridge.connectionGeneration,3);
    assert.deepEqual(events.map(e=>e.kind),['fixture_init','fixture_exit','fixture_init','fixture_exit','fixture_init']);
    assert.equal(new Set(events.filter(e=>e.kind==='fixture_init').map(e=>e.instance)).size,3);
    assert.equal(bridge.lifecycleStatus.events.filter(e=>e.reason==='REQUEST_DISPATCH').length,1);
  }finally{bridge.close();for(const peer of peers)peer.destroy();await new Promise(resolve=>tcp.close(resolve));}
});
