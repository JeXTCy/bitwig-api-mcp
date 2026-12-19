import {readFile,writeFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const release=await json(join(root,'docs/CURRENT_RELEASE.json')),http=await json(join(root,'docs/CURRENT_RELEASE_REAL_HTTP_VERIFICATION.json')),deployment=await json(join(root,'docs/CURRENT_RELEASE_DEPLOYMENT_FINAL.json'));
assert.equal(http.status,'CURRENT_RELEASE_REAL_HTTP_MCP_VERIFIED');assert.equal(http.buildId,release.buildId);assert.equal(deployment.loopbackListenerVerified,true);assert.equal(http.toolSchemasRead,true);assert.equal(http.statusResourceRead,true);assert.equal(http.invalidWriteRejectedBeforeDispatch,true);
const attachment='C:/Users/JeXTCy-Razer/.codex/attachments/9a841329-6a9e-4e11-bd08-cefce7c1ebf6/pasted-text-1.txt',original=await readFile(attachment,'utf8');
assert.equal(sha(original),'5cb1f91519c10167114d608a38c99c454d1977a9f23e0d6a9d0c72e43c13984f');
const lines=original.split(/\r?\n/),start=lines.findIndex(s=>s==='# 1. MCP-TRANSPORT'),end=lines.findIndex(s=>s==='# 2. BITWIG-INTEGRATION');assert.ok(start>=0&&end>start);
const items=lines.slice(start+1,end).flatMap((text,i)=>/^\s*- /.test(text)?[{line:start+i+2,text:text.trim()}]:[]);assert.equal(items.length,8);
let source='';async function walk(path){for(const e of await readdir(path,{withFileTypes:true})){const p=join(path,e.name);if(e.isDirectory())await walk(p);else if(e.name.endsWith('.mjs'))source+=await readFile(p,'utf8');}}
await walk(join(release.releaseDirectory,'src'));assert.ok(!source.includes('StdioServerTransport')&&!source.includes('/server/stdio'));
const proofs=new Map([
 [30,['VERIFIED','Actual MCP SDK StreamableHTTPClientTransport session on running release; CURRENT_RELEASE_REAL_HTTP_VERIFICATION.json']],
 [31,['VERIFIED','Actual local endpoint http://127.0.0.1:8875/mcp']],
 [32,['VERIFIED_EQUIVALENT_EXAMPLE','8765 is introduced as an example, not a mandatory port.8875 is the established local endpoint; no port is reclaimed.']],
 [33,['VERIFIED','Independent native loopback listener readback at127.0.0.1:8875 belonging to recorded Node PID/creation/executable']],
 [34,['VERIFIED','Real SDK JSON tool requests and structured results, status resource parsed as JSON']],
 [35,['VERIFIED',`All ${release.tools} actual input schemas read as objects with properties; actual confirmation schema rejection before dispatch; current ${release.nodeTests} tests / ${release.examples} schema-valid examples retained`]],
 [36,['VERIFIED',`Two actual MCP resources listed; bitwig://status read and connected=${http.bitwigConnected} matches actual health`]],
 [37,['NOT_REQUIRED_OPTIONAL','Additional WebSocket/event streaming is optional in this section. Native realtime-event coverage remains a separate open requirement in section29.']]
]);
for(const item of items){const proof=proofs.get(item.line);assert.ok(proof,item.text);[item.completion,item.evidence]=proof;}
const report={timestamp:new Date().toISOString(),status:'SECTION_1_HTTP_TRANSPORT_SCOPE_VERIFIED',buildId:release.buildId,attachmentSha256:sha(original),sourceLineStart:start+1,sourceLineEnd:end,section:1,scope:'HTTP MCP transport, localhost default, structured JSON, registered tool schemas and meaningful status resource. Does not prove DAW connectivity or changes, mandatory realtime section29, all remaining sections or full goal.',noStdioTransportInActiveSource:true,items,bitwigConnectionProven:false,fullGoalComplete:false,evidence:['docs/CURRENT_RELEASE_REAL_HTTP_VERIFICATION.json','docs/CURRENT_RELEASE_DEPLOYMENT_FINAL.json','logs/current-release-root-tests.log']};
await writeFile(join(root,'docs/CURRENT_RELEASE_TRANSPORT_REQUIREMENTS.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify({status:report.status,verifiedItems:7,optionalItems:1,fullGoalComplete:false}));
