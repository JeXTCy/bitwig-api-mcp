import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash,randomUUID} from 'node:crypto';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import net from 'node:net';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {LATEST_PROTOCOL_VERSION} from '@modelcontextprotocol/sdk/types.js';
const root=resolve(import.meta.dirname,'..'),release=JSON.parse(await readFile(join(root,'docs/CURRENT_RELEASE.json'),'utf8')),sha=b=>createHash('sha256').update(b).digest('hex');
const sourcePath=join(release.releaseDirectory,'src/error-contract-logger.mjs'),source=await readFile(sourcePath,'utf8'),oldPattern='!/^bitwig_[a-z0-9_]+$|^unknown_tool$/.test(row.tool)',newPattern='!/^bitwig_[a-z0-9_]+$|^unknown_tool$|^mcp_protocol$/.test(row.tool)';assert.ok(source.includes(oldPattern));
const draft=join(root,'drafts/protocol-audit');await mkdir(draft,{recursive:true});const draftPath=join(draft,'logger.mjs');await writeFile(draftPath,source.replace(oldPattern,newPattern),{flag:'wx'});
const originalWriter=(await import(pathToFileURL(sourcePath))).createAuditWriter,fixedWriter=(await import(pathToFileURL(draftPath))).createAuditWriter;
const {createContractApp}=await import(pathToFileURL(join(release.releaseDirectory,'src/error-contract-protocol.mjs'))),{mountMcpSessions}=await import(pathToFileURL(join(release.releaseDirectory,'src/error-contract-sessions.mjs')));
async function fixture(label,createWriter){
 const directory=join(root,'checks/protocol-audit-'+label+'-'+randomUUID());await mkdir(directory,{recursive:true});
 const reservation=net.createServer();await new Promise(r=>reservation.listen(0,'127.0.0.1',r));const port=reservation.address().port;await new Promise(r=>reservation.close(r));
 const app=createContractApp({port,audit:createWriter(directory)});let instances=0;
 const sessions=mountMcpSessions(app,()=>{instances++;return new McpServer({name:'isolated-protocol-audit-fixture',version:'1'});},{maxSessions:1});
 const server=await new Promise(r=>{const s=app.listen(port,'127.0.0.1',()=>r(s));});
 const endpoint=new URL(`http://127.0.0.1:${port}/mcp`),client=new Client({name:'own-isolated-audit-fixture',version:'1'}),transport=new StreamableHTTPClientTransport(endpoint);
 let response,rows=[];
 try{await client.connect(transport);assert.ok(transport.sessionId);
  const r=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:99,method:'initialize',params:{protocolVersion:LATEST_PROTOCOL_VERSION,capabilities:{},clientInfo:{name:'private_fixture_client_name',version:'1'}}})});
  assert.equal(r.status,503);response=await r.json();assert.equal(response.error.data.error.code,'MCP_SESSION_LIMIT');assert.equal(response.error.data.executed,false);assert.equal(response.error.data.verified,false);assert.equal(instances,1);
  const bytes=await readFile(join(directory,'audit.jsonl'),'utf8').catch(e=>{if(e.code==='ENOENT')return '';throw e;});rows=bytes.trim()?bytes.trim().split('\n').map(s=>JSON.parse(s)):[];
  assert.ok(!bytes.includes('private_fixture_client_name'));assert.ok(!bytes.includes(transport.sessionId));
 }finally{try{if(transport.sessionId)await transport.terminateSession();}finally{await client.close();await sessions.close();await new Promise(r=>server.close(r));}}
 return {label,expectedSessionCap:1,httpStatus:503,errorCode:response.error.data.error.code,executed:response.error.data.executed,auditError:response.error.data.auditError??null,auditRows:rows.length,auditKinds:rows.map(r=>r.tool),auditCodes:rows.map(r=>r.error),fixtureDirectory:directory,privateClientMetadataAbsent:true,sessionCredentialsAbsent:true,serverClosed:true};
}
const before=await fixture('original',originalWriter),after=await fixture('fixed',fixedWriter);
assert.equal(before.auditError,'AUDIT_WRITE_FAILED');assert.equal(before.auditRows,0);assert.equal(after.auditError,null);assert.equal(after.auditRows,1);assert.deepEqual(after.auditKinds,['mcp_protocol']);assert.deepEqual(after.auditCodes,['MCP_SESSION_LIMIT']);
const fixed=fixedWriter(join(draft,'invalid-metadata-fixture'));
await assert.rejects(()=>fixed({tool:'arbitrary_tool',requestId:randomUUID()}));await assert.rejects(()=>fixed({tool:'mcp_protocol',requestId:'not-an-internal-uuid'}));await assert.rejects(()=>fixed({tool:'mcp_protocol',requestId:randomUUID(),actual:{nested:'forbidden'}}));
assert.equal(sha(await readFile(sourcePath)),sha(Buffer.from(source)));
const report={timestamp:new Date().toISOString(),status:'PROTOCOL_AUDIT_REJECTION_REPRODUCED_AND_ISOLATED_FIX_PASS',baseBuildId:release.buildId,sourcePath,sourceSha256:sha(Buffer.from(source)),draftPath,draftSha256:sha(await readFile(draftPath)),change:'Only the fixed internal mcp_protocol audit kind is admitted by the existing metadata guard; structural and arbitrary-tool rejection preserved.',actualLoopbackHttpFixtures:2,before,after,invalidMetadataChecks:3,productionFilesChanged:0,dawCalls:0,activeServerRestarted:false,fullGoalComplete:false,scope:'Actual production protocol/session middleware at isolated maxSessions1, original vs draft file writer, SDK initialization and real second-initialize503. Fixed safe audit line and redaction verified; no active deployment or native DAW calls.'};
await writeFile(join(root,'docs/PROTOCOL_AUDIT_DRAFT_VERIFICATION.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({status:report.status,actualHttpFixtures:2,originalAuditError:before.auditError,fixedAuditRows:after.auditRows,invalidMetadataChecks:3,productionFilesChanged:0,dawCalls:0}));
