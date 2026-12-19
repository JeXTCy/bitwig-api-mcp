import test from 'node:test';import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';import {once} from 'node:events';
import {createService} from '../scripts/staged-cc53b7-focus-safe-server.mjs';
const runtime=JSON.parse(await readFile(new URL('../release-candidates/note-preflight-evidence-20261010/docs/device-bank-window-runtime.json',import.meta.url),'utf8'));
async function fixture(){
 assert.equal(runtime.mainClass,'de.jextcy.bitwigmcp.DeviceBankWindowTest');
 const child=spawn(runtime.java,['-cp',runtime.classpath,runtime.mainClass,'--stdio'],{windowsHide:true,stdio:['pipe','pipe','pipe']});
 const closed=once(child,'exit'),lines=createInterface({input:child.stdout}),queue=[],commands=[];
 child.stderr.on('data',()=>{});lines.on('line',line=>{const q=queue.shift();if(q)try{q.resolve(JSON.parse(line));}catch(e){q.reject(e);}});
 child.on('error',e=>{for(const q of queue.splice(0))q.reject(e);});
 const send=c=>new Promise((resolve,reject)=>{commands.push(structuredClone(c));queue.push({resolve,reject});child.stdin.write(JSON.stringify(c)+'\n');});
 const first=await send({op:'trackBankWindow',scope:'tracks',action:'state',includeItems:false});assert.equal(first.verified,true);
 const bridge={connected:true,compatible:true,state:{buildId:first.actual.buildId,extensionInstanceId:first.actual.extensionInstanceId},call:send};
 return {service:createService(bridge),commands,async close(){child.stdin.end();const[code]=await closed;lines.close();assert.equal(code,0);assert.equal(queue.length,0);}};
}
test('full current service inventories matching cursor without targetTrack through actual Java dispatcher',async()=>{
 const f=await fixture();try{
  const before=await f.service.read('cursorTrack.channelId');assert.equal(before.value,'root1');
  const result=await f.service.listDevices({id:'root1'});assert.equal(result.verified,true);assert.equal(result.count,5);
  assert.deepEqual(result.devices.map(x=>x.index),[0,7,14,21,28]);
  assert.equal(f.commands.filter(c=>c.op==='targetTrack').length,0);
  assert.equal((await f.service.read('cursorTrack.channelId')).value,'root1');
 }finally{await f.close();}
});
test('full current service refuses inventory of another track before target/device dispatch',async()=>{
 const f=await fixture();try{
  await assert.rejects(f.service.listDevices({id:'root2'}),{code:'CURSOR_SELECTION_REQUIRED'});
  assert.equal(f.commands.filter(c=>['targetTrack','devices','deviceBankWindow'].includes(c.op)).length,0);
  assert.equal((await f.service.read('cursorTrack.channelId')).value,'root1');
 }finally{await f.close();}
});
