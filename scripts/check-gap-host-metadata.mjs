import assert from'node:assert/strict';import{readFile,writeFile}from'node:fs/promises';import{Client}from'@modelcontextprotocol/sdk/client/index.js';import{StreamableHTTPClientTransport}from'@modelcontextprotocol/sdk/client/streamableHttp.js';
import{isDeepStrictEqual}from'node:util';import{createHash}from'node:crypto';
const dir='drafts/opencode-gap-dispatch-20261020/native-harness',candidate=JSON.parse(await readFile('drafts/opencode-gap-dispatch-20261020/REVIEW_CANDIDATE.json','utf8'));
const before=await readFile('docs/GAP_CANDIDATE_NATIVE_BRIDGE_20261020.ndjson');
const version=await(await fetch('http://127.0.0.1:8875/version',{signal:AbortSignal.timeout(5000)})).json();assert.equal(version.buildId,candidate.buildId);
const health=await(await fetch('http://127.0.0.1:8875/health',{signal:AbortSignal.timeout(5000)})).json();assert.equal(health.bitwigConnected,false);assert.equal(health.pendingCommands,0);
const client=new Client({name:'new-candidate-metadata-only',version:'1'});const transport=new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp'),{reconnectionOptions:{maxRetries:0}});await client.connect(transport);let tools;
try{tools=(await client.listTools()).tools;}finally{await client.close();}
const expected=JSON.parse(await readFile(dir+'/contracts.json','utf8'));assert.equal(tools.length,191);assert.ok(isDeepStrictEqual(JSON.parse(JSON.stringify(tools)),expected));assert.equal(tools.find(t=>t.name==='bitwig_insert_device').inputSchema.properties.source.type,'object');
const after=await readFile('docs/GAP_CANDIDATE_NATIVE_BRIDGE_20261020.ndjson');assert.ok(before.equals(after));
const result={timestamp:new Date().toISOString(),status:'LIVE_NEW_CANDIDATE_HTTP_AND_191_CONTRACTS_VERIFIED_METADATA_ONLY',buildId:candidate.buildId,tools:191,explicitSourceObject:true,bitwigConnected:false,nativeCalls:0,nativeJournalUnchanged:true,contractSha256:createHash('sha256').update(JSON.stringify(expected)).digest('hex')};
await writeFile(dir+'/HTTP_METADATA_VERIFIED.json',JSON.stringify(result,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(result));
