// Real HTTP/SDK/error normalization; backend and authority are explicit mocks.
import test from 'node:test';import assert from 'node:assert/strict';import express from 'express';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {mountMcpSessions} from '../release-candidates/note-preflight-evidence-20261010/src/error-contract-sessions.mjs';
import {fixture,clip} from './opencode-context-adapter-fixture.mjs';

for(const phase of ['before','after'])test('outer HTTP failure '+phase+' handoff preserves execution uncertainty honestly',async()=>{
 const f=fixture(phase==='before'?{admit:()=>false}:{beforeReturn:()=>{throw Error('SYNTHETIC_PRIVATE_BACKEND_FAILURE');}}),app=express();app.use(express.json());const sessions=mountMcpSessions(app,()=>f.frontend),client=new Client({name:'OFFLINE_HTTP_FAILURE_PROOF',version:'1'});let http;
 try{
  http=await new Promise((done,reject)=>{const s=app.listen(0,'127.0.0.1',()=>done(s));s.once('error',reject);});const port=http.address().port;assert.ok(port!==8875&&port!==8876);
  await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${port}/mcp`),{reconnectionOptions:{initialReconnectionDelay:1000,maxReconnectionDelay:1000,reconnectionDelayGrowFactor:1,maxRetries:0}}));
  await assert.rejects(client.callTool(clip),error=>{assert.equal(error.data.executionUnknown,phase==='after');assert.equal(error.data.executed,phase==='after'?null:false);if(phase==='after')assert.equal(error.data.noAutomaticRetry,true);assert.equal(JSON.stringify(error).includes('PRIVATE'),false);return true;});
  assert.equal(f.requests.length,phase==='after'?1:0);assert.equal(f.adapter.status().held,true);assert.equal(f.adapter.status().context.tokens,0);await assert.rejects(client.callTool(clip));assert.equal(f.requests.length,phase==='after'?1:0);
 }finally{await client.close();await f.close();await sessions.close();if(http){http.closeAllConnections();await new Promise(done=>http.close(done));}}
});
