import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { verifySourceIdentity } from '../scripts/full192-source-identity.mjs';
import { FULL192_TEST_WORKFLOW_TOOLS } from '../src/legacy/native-scope-admission-runtime.mjs';

// One SDK tool call per explicit invocation. No native Bridge access, admission
// override, retry, rollback, cleanup, playback or background workflow.
const root=fileURLToPath(new URL('../',import.meta.url));
const [name,argsFile,reportFile]=process.argv.slice(2);
assert.ok(FULL192_TEST_WORKFLOW_TOOLS.includes(name),'Tool outside the existing TEST admission allowlist');
assert.ok(argsFile&&reportFile,'Usage: node checks/full192-live-test-call-20261101.mjs tool args.json report.json');
const identity=await verifySourceIdentity(root);
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:`Bearer ${process.env.BITWIG_MCP_TOKEN}`} : {};
const base='http://127.0.0.1:8875';
const readHealth=async()=>{const r=await fetch(base+'/health',{headers});assert.equal(r.status,200);return r.json();};
const before=await readHealth();
assert.equal(before.bitwigConnected,true);
assert.equal(before.buildMatches,true);
assert.equal(before.state.buildId,identity.buildId);
assert.equal(before.state.apiVersion,25);
assert.equal(before.state.bitwigVersion,'6.1');
assert.equal(before.state.projectName,'MCP TEST Full192 a1be Recovery 2026-11-01 2231');
assert.equal(before.state.playing,false);
assert.equal(before.pendingCommands,0);
assert.equal(before.nativeScopeQuarantine.globalUnknown,false);
assert.equal(before.nativeScopeQuarantine.unresolvedIntentCount,0);
assert.equal(before.nativeScopeQuarantine.quarantinedScopeCount,0);
assert.equal(before.nativeScopeQuarantine.activeTestAdmissionCount,1);
const args=JSON.parse(await readFile(resolve(argsFile),'utf8'));
const client=new Client({name:'full192-isolated-test-single-call',version:'1'});
let response;
const startedAtUtc=new Date().toISOString();
try{
  await client.connect(new StreamableHTTPClientTransport(new URL(base+'/mcp'),{requestInit:{headers}}));
  response=await client.callTool({name,arguments:args},undefined,{timeout:120000});
}finally{await client.close();}
const after=await readHealth();
const text=response.content.find(item=>item.type==='text')?.text;
const result=text?JSON.parse(text):response.structuredContent;
await writeFile(resolve(reportFile),JSON.stringify({startedAtUtc,finishedAtUtc:new Date().toISOString(),buildId:identity.buildId,
  tool:name,arguments:args,response,result,before,after},null,2)+'\n');
console.log(JSON.stringify({tool:name,success:result?.success,verified:result?.verified,executed:result?.executed,
  executionUnknown:result?.executionUnknown,state:result?.state,error:result?.error,quarantine:after.nativeScopeQuarantine,report:resolve(reportFile)}));
if(result?.success!==true||result?.verified!==true||result?.executionUnknown===true||after.nativeScopeQuarantine.globalUnknown||after.nativeScopeQuarantine.quarantinedScopeCount>0){
  console.error('STOP: unverified, failed or quarantined result; inspect the saved receipt before any further native action.');
  process.exitCode=2;
}
