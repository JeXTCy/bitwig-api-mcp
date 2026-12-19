import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {writeFile,readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
const root=resolve(import.meta.dirname,'..'),client=new Client({name:'mcp-schema-error-interpretation-probe',version:'1'}),assert=(v,m)=>{if(!v)throw Error(m);},sha=b=>createHash('sha256').update(b).digest('hex');
const h=await fetch('http://127.0.0.1:8875/health').then(r=>r.json());assert(h.bitwigConnected&&h.buildMatches&&h.state.projectName==='New 1'&&h.state.playing===false&&h.pendingCommands===0&&h.state.pendingCommands===0,'RUNTIME_NOT_READY');
let before,after,rejected,responseShape,serverErrorCode=null;
try{
 await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp')));
 async function read(path){const r=(await client.callTool({name:'bitwig_api_read',arguments:{path}})).structuredContent;assert(r?.success&&r.verified,'READ_UNVERIFIED');return r.value;}
 before={root:await read('project.getRootTrackGroup.channelId'),volume:await read('tracks.0.volume'),viewport:await read('scenes.scrollPosition')};
 try{const r=await client.callTool({name:'bitwig_api_set_value',arguments:{path:'tracks.0.volume',value:before.volume,mode:'invalid-audit-mode',dryRun:true}});rejected=r.isError===true;responseShape=r.structuredContent?'structured_tool_error':'unstructured_tool_error';serverErrorCode=r.structuredContent?.error?.code||null;}
 catch(e){assert(e.code===-32602,'UNEXPECTED_PROTOCOL_ERROR');rejected=true;responseShape='MCP_INVALID_PARAMS_EXCEPTION';serverErrorCode=e.code;}
 after={root:await read('project.getRootTrackGroup.channelId'),volume:await read('tracks.0.volume'),viewport:await read('scenes.scrollPosition')};
 assert(rejected&&JSON.stringify(before)===JSON.stringify(after),'SCHEMA_REJECTION_OR_BASELINE_UNVERIFIED');
}finally{await client.close();}
const report={timestamp:new Date().toISOString(),status:'LIVE_MCP_SCHEMA_REJECTION_SCOPED_PASS',buildId:h.state.buildId,responseShape,serverErrorCode,rejected:true,observedRootVolumeViewportUnchanged:true,nonDryRunWriteToolRequests:0,before,after,note:'One repeated schema probe after client assumed JSON text. Unstructured MCP tool errors are valid protocol responses; no raw error text is logged and no domain error code is invented.'};
await writeFile(join(root,'docs/RUNTIME_MCP_SCHEMA_ERROR_PROBE.json'),JSON.stringify(report,null,2)+'\n');
const originalRaw=await readFile(join(root,'docs/RUNTIME_DRY_RUN_GUARD_AUDIT.json')),original=JSON.parse(originalRaw);
assert(original.buildId===report.buildId&&original.observedImmediateBaselineUnchanged&&original.checks.length===10,'ORIGINAL_AUDIT_SCOPE_CHANGED');
const summary={timestamp:new Date().toISOString(),status:'LIVE_DRY_RUN_GUARD_AUDIT_INCOMPLETE',buildId:report.buildId,sourceAuditSha256:sha(originalRaw),schemaProbeSha256:sha(await readFile(join(root,'docs/RUNTIME_MCP_SCHEMA_ERROR_PROBE.json'))),checks:11,passed:original.checks.filter(c=>c.pass).length+1,failures:original.checks.filter(c=>!c.pass),originalClientParsingError:original.fatal,clientParsingFixed:true,originalObservedImmediateBaselineUnchanged:true,schemaProbeRootVolumeViewportUnchanged:true,nonDryRunWriteToolRequests:0,goalComplete:false};
await writeFile(join(root,'docs/RUNTIME_DRY_RUN_GUARD_AUDIT_SUMMARY.json'),JSON.stringify(summary,null,2)+'\n');console.log(JSON.stringify({status:summary.status,checks:11,passed:summary.passed,failed:summary.failures.length,schemaResponseShape:responseShape,nonDryRunWriteToolRequests:0,clientParsingFixed:true}));
