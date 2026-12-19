import test from 'node:test';import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js';
import {withOfflineHostImportGuards} from '../scripts/check-controlled-host-entry-20261019.mjs';
test('new runtime parts and actual current 191-tool MCP catalog import without provider effects',async()=>{
 const expected=JSON.parse(await readFile(new URL('../drafts/bounded-observation-queue-review-20261020/native-harness/contracts.json',import.meta.url)));
 const guarded=await withOfflineHostImportGuards(async()=>{
  await Promise.all([import('../drafts/polysynth-insert-review-20261020/runtime/policy.mjs'),import('../drafts/polysynth-insert-review-20261020/runtime/native-boundary.mjs'),import('../drafts/polysynth-insert-review-20261020/runtime/observations.mjs'),import('../drafts/polysynth-insert-review-20261020/runtime/public-read-session.mjs')]);
  const{createMcp,createService}=await import('../drafts/track-structure-settle-20261020/server.mjs');let calls=0;
  const mcp=createMcp(createService({connected:false,state:{},async call(){calls++;throw Error('NO_NATIVE_CALL_ALLOWED');}})),client=new Client({name:'offline-polysynth-catalog',version:'1'}),[a,b]=InMemoryTransport.createLinkedPair();
  await mcp.connect(a);await client.connect(b);
  try{const catalog=(await client.listTools()).tools;assert.equal(catalog.length,191);assert.deepEqual(JSON.parse(JSON.stringify(catalog)),expected);assert.equal(calls,0);}finally{await client.close();await mcp.close();}
 });assert.deepEqual(guarded.attempts,[]);
});
