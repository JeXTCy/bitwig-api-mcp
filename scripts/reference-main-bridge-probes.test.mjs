import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {stripTypeScriptTypes} from 'node:module';
import {EventEmitter} from 'node:events';
import {BitwigProtocolClient,handleToolCall} from '../research/beat-twin/index.ts';
const controller=await readFile(new URL('../research/beat-twin/bitwig-controller/BeatTwin/BeatTwin.control.ts',import.meta.url),'utf8');
test('review: legacy tempo tool forwards a string while new bounded loop tool rejects it',async()=>{
 const calls=[],call=async(...args)=>{calls.push(args);return 'OK';},env={BITWIG_MCP_WRITE_POLICY:'transport'};
 const legacy=await handleToolCall({params:{name:'transport_set_tempo',arguments:{bpm:'synthetic-invalid-number'}}},{call,env});
 assert.notEqual(legacy.isError,true);assert.equal(calls.length,1);assert.equal(calls[0][0],'transport.setTempo');assert.deepEqual(calls[0][1],['synthetic-invalid-number']);assert.equal(calls[0][2].requiresAuthentication,true);
 const strict=await handleToolCall({params:{name:'transport_set_arranger_loop',arguments:{enabled:false,startBeats:'synthetic-invalid-number',durationBeats:4,snapshotId:'synthetic-snapshot'}}},{call,env});assert.equal(strict.isError,true);assert.equal(JSON.parse(strict.content[0].text).error,'invalid_arguments');assert.equal(calls.length,1);
});
test('review: protocol client corrupts a UTF8 character split between response chunks',async()=>{
 const client=new BitwigProtocolClient({responseTimeoutMs:1000,logger:{error(){}}});client.socket={destroyed:false,write(){},destroy(){this.destroyed=true;}};
 try{const pending=client.sendConnected('ping'),wire=Buffer.from(JSON.stringify({jsonrpc:'2.0',id:0,result:'ä'})+'\n','utf8'),split=wire.indexOf(Buffer.from('ä'))+1;assert.ok(split>0);client.handleData(wire.subarray(0,split));client.handleData(wire.subarray(split));assert.equal(await pending,'��');}finally{client.destroy();}
});
test('review: controller sendJSON emits UTF16 code units rather than UTF8 bytes',()=>{
 const ctx={loadAPI(){},println(){},host:{defineController(){}}};runInNewContext(stripTypeScriptTypes(controller),ctx,{timeout:2000});let outgoing;ctx.sendJSON({send(bytes){outgoing=Array.from(bytes);}},{result:'漢ä'});assert.ok(outgoing.some(n=>n>255));assert.notDeepEqual(Buffer.from(outgoing),Buffer.from(JSON.stringify({result:'漢ä'})+'\n','utf8'));assert.throws(()=>JSON.parse(Buffer.from(outgoing).toString('utf8')));
});
test('review: protocol connect promise remains pending when socket closes before connecting',async()=>{
 class ClosedSocket extends EventEmitter{destroyed=false;connect(){this.destroyed=true;this.emit('close');}destroy(){this.destroyed=true;}}
 const client=new BitwigProtocolClient({createSocket:()=>new ClosedSocket(),connectDelayMs:0,logger:{error(){}}});const attempt=client.connect();let settled=false;attempt.then(()=>{settled=true;},()=>{settled=true;});await new Promise(resolve=>setTimeout(resolve,25));assert.equal(settled,false);assert.equal(client.socket,null);assert.notEqual(client.connectPromise,null);client.destroy();
});
