import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { verifySourceIdentity } from '../scripts/full192-source-identity.mjs';
import { definitions } from '../src/server.mjs';

const root=fileURLToPath(new URL('../',import.meta.url));
const identity=await verifySourceIdentity(root);
const base='http://127.0.0.1:8875';
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:`Bearer ${process.env.BITWIG_MCP_TOKEN}`} : {};
const read=async path=>{const response=await fetch(base+path,{headers});assert.equal(response.status,200,path);return response.json();};
const health=await read('/health');
const version=await read('/version');
const safety=await read('/safety/status');
assert.equal(version.buildId,identity.buildId);
assert.equal(version.nodeSourceSha256,identity.nodeSourceSha256);
assert.equal(version.nativeExtensionBuildId,identity.buildId);
assert.equal(health.nativeScopeQuarantine.legacyProcessHoldPresent,true);
assert.equal(health.nativeScopeQuarantine.legacyBlockedScopeCount,1);
assert.equal(health.nativeScopeQuarantine.globalUnknown,false);
assert.equal(health.nativeScopeQuarantine.unresolvedIntentCount,0);
assert.equal(health.nativeScopeQuarantine.sequence,2);
assert.equal(health.nativeScopeQuarantine.persistentAcrossRestart,true);
const client=new Client({name:'full192-recovery-readback',version:'1'});
let tools;
try{
  await client.connect(new StreamableHTTPClientTransport(new URL(base+'/mcp'),{requestInit:{headers}}));
  ({tools}=await client.listTools());
  assert.equal(tools.length,192);
  assert.equal(new Set(tools.map(tool=>tool.name)).size,192);
  assert.deepEqual(tools.map(tool=>tool.name).sort(),definitions.map(tool=>tool.name).sort());
  assert.ok(tools.some(tool=>tool.name==='bitwig_set_absolute_midi_note'));
  assert.equal(tools.find(tool=>tool.name==='bitwig_get_notes').annotations.readOnlyHint,false);
}finally{await client.close();}
const before=JSON.parse(await readFile(resolve(root,'builds/full192-recovery-lead-20261101/before-recovery.json'),'utf8'));
const hashes=[];
for(const item of before.files.filter(item=>!item.path.endsWith('.lock'))){
  const sha256=createHash('sha256').update(await readFile(item.path)).digest('hex');
  assert.equal(sha256,item.sha256);
  hashes.push({path:item.path,sha256,unchanged:true});
}
const report={capturedAtUtc:new Date().toISOString(),sourceSealVerified:true,buildId:identity.buildId,nodeSourceSha256:identity.nodeSourceSha256,
  health,version,safety,mcp:{initialized:true,uniqueTools:tools.length,absoluteMidiPresent:true,getNotesReadOnlyHint:false,toolsCallCount:0},
  originalLedgerAndMarker:hashes,nativeActionsSent:0,nativeAcceptancePassed:false};
const output=resolve(process.argv[2]??resolve(root,'builds/full192-recovery-lead-20261101/runtime-readback.json'));
await writeFile(output,JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({result:'FULL192_ORIGINAL_LEDGER_RUNTIME_READBACK_PASS',buildId:identity.buildId,uniqueTools:tools.length,
  bitwigConnected:health.bitwigConnected,buildMatches:health.buildMatches,legacyBlockedScopeCount:health.nativeScopeQuarantine.legacyBlockedScopeCount,
  ledgerAndMarkerUnchanged:true,nativeActionsSent:0,report:output}));
