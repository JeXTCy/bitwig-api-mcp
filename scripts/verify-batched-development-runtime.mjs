import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,'')),m=await json('docs/CURRENT_RELEASE.json');
assert.equal(m.buildId,'1a4d49689c8d82fc9799c38a14d5a366eb01ea6599e9eaab343ece6ec10bcaa9');
const sha=async p=>createHash('sha256').update(await readFile(p)).digest('hex');assert.equal(await sha(m.extensionDestination),m.archiveSha256);
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{},c=new Client({name:'batched-development-readonly-identity',version:'1'}),t=new StreamableHTTPClientTransport(new URL(m.endpoint),{requestInit:{headers}});
const {ownedSession}=await import(pathToFileURL(m.releaseDirectory+'/scripts/owned-session.mjs')),owned=ownedSession(c,t);
const report={timestamp:new Date().toISOString(),status:'READONLY_IDENTITY_CHECK_STARTED',installedBuild:m.buildId,installedArchiveSha256:m.archiveSha256,mutations:0,originalUnknownSessionNotTouched:true,additionalUnknownTabNotTouched:true,fullGoalComplete:false};
async function health(){for(let i=0;i<21;i++){const r=await fetch('http://127.0.0.1:8875/health',{headers,signal:AbortSignal.timeout(5000)});assert.equal(r.status,200);const h=await r.json();assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,m.buildId);assert.equal(h.state.extensionInstanceId,m.extensionInstanceId);if(h.pendingCommands===0&&h.state.pendingCommands===0)return {build:h.state.buildId,instance:h.state.extensionInstanceId,pending:0,nativePending:0,bitwigVersion:h.state.bitwigVersion,apiVersion:h.state.apiVersion};await new Promise(r=>setTimeout(r,100));}throw Error('PENDING_NOT_IDLE');}
try{await c.connect(t);report.before=await health();report.tools=(await c.listTools()).tools.length;report.resources=(await c.listResources()).resources.length;assert.equal(report.tools,74);assert.equal(report.resources,2);report.reads={};
 for(const path of ['project.getRootTrackGroup.channelId','application.projectName','application.isProjectModified','transport.isPlaying']){await health();const r=(await owned.client.callTool({name:'bitwig_api_read',arguments:{path}},undefined,{timeout:30000})).structuredContent;assert.equal(r?.success,true,r?.error?.code);assert.equal(r.verified,true);report.reads[path]=r;}
 report.after=await health();assert.equal(report.reads['project.getRootTrackGroup.channelId'].value,'60b8eb28-cc11-4d1a-90c1-339ada202ab6');report.status='ACTIVE_PREDECESSOR_READONLY_IDENTITY_VERIFIED';
}finally{report.session=await owned.close();await writeFile('docs/BATCHED_DEVELOPMENT_RUNTIME_CHECK.json',JSON.stringify(report,null,2)+'\n',{flag:'wx'});}
assert.equal(report.session.unresolvedRequests,0);assert.equal(report.session.ownSessionTerminated,true);console.log(JSON.stringify({status:report.status,tools:report.tools,resources:report.resources,build:report.installedBuild,session:report.session}));
