import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {explicitDeviceCatalog,explicitDeviceDiscoveryBody} from '../scripts/explicit-device-catalog.mjs';
const catalog=JSON.parse(await readFile(new URL('../docs/SCOPE_TERMINAL_20261019_CONTRACTS.json',import.meta.url),'utf8'));
const payload={jsonrpc:'2.0',id:7,result:{tools:catalog.tools}};
test('only insertion source discovery is decorated; full original catalog retained',()=>{
 const actual=explicitDeviceCatalog(payload);assert.equal(actual.result.tools.length,191);assert.equal(actual.id,7);
 const index=actual.result.tools.findIndex(t=>t.name==='bitwig_insert_device');
 assert.equal(actual.result.tools[index].inputSchema.properties.source.type,'object');
 actual.result.tools[index]=payload.result.tools[index];assert.deepEqual(actual,payload);
 assert.equal(payload.result.tools[index].inputSchema.properties.source.type,undefined);
});
test('real JSON and SSE transport envelopes preserve identity',()=>{
 for(const type of ['application/json','text/event-stream']){
  const body=type==='application/json'?JSON.stringify(payload):'event: message\nid: 99\ndata: '+JSON.stringify(payload)+'\n\n';
  const actual=explicitDeviceDiscoveryBody(body,type);assert.ok(actual.includes('"type":"object"'));
  if(type==='text/event-stream')assert.ok(actual.startsWith('event: message\nid: 99\n'));
 }
});
test('execution responses and unrecognized envelopes cannot be rewritten',()=>{
 assert.throws(()=>explicitDeviceDiscoveryBody('{"result":{"content":[]}}','application/json'));
 assert.throws(()=>explicitDeviceDiscoveryBody('','text/plain'));
});
