import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const sha=async p=>createHash('sha256').update(await readFile(p)).digest('hex');
const m=await json('docs/CURRENT_RELEASE.json'),a=await json('docs/FULL_GOAL_AUDIT.json'),d=await json('docs/NOTE_PRESSURE_INSTALLATION_DOCUMENTATION.json'),baseline=await json('docs/NOTE_PRESSURE_SAVED_FINAL_READBACK.json');
const oldAudit=await json(d.history+'/docs_FULL_GOAL_AUDIT.json');
assert.deepEqual(a.sections,oldAudit.sections);assert.equal(a.preamble,oldAudit.preamble);assert.equal(a.totalSections,51);assert.equal(a.totalExtractedItems,729);assert.equal(a.fullGoalComplete,false);
assert.equal(await sha('docs/CURRENT_RELEASE.json'),d.manifestSha256);assert.equal(await sha('docs/FULL_GOAL_AUDIT.json'),d.auditSha256);
for(const pin of a.currentEvidence)assert.equal(await sha(pin.path),pin.sha256,pin.path);
assert.equal(await sha(a.attachment),a.attachmentSha256);assert.equal(await sha(d.secondBrain),d.secondBrainSha256);assert.equal(await sha(d.handover),d.handoverSha256);
assert.equal(await sha(m.extensionDestination),m.archiveSha256);assert.equal(await sha(baseline.savedProjectBackup),baseline.projectFileSha256);
const summary=await json('docs/NOTE_PRESSURE_NATIVE_SUMMARY.json');assert.equal(await sha(summary.projectFile),summary.projectFileSha256);
const report={timestamp:new Date().toISOString(),status:'FINAL_CHECK_STARTED',buildId:m.buildId,sections:51,items:729,evidencePinsVerified:a.currentEvidence.length,originalScopeUnchanged:true,process:await json('docs/NOTE_PRESSURE_FINAL_PROCESS.json'),originalUnknownStaleReplyRetained:true,originalSessionDeleteAttempted:false,fullGoalComplete:false};
const file='docs/NOTE_PRESSURE_FINAL_VERIFICATION.json';await writeFile(file,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{};
const c=new Client({name:'owned-pressure-final-independent-verification',version:'1'}),t=new StreamableHTTPClientTransport(new URL(m.endpoint),{requestInit:{headers}});
const {ownedSession}=await import(pathToFileURL(m.releaseDirectory+'/scripts/owned-session.mjs')),g=ownedSession(c,t);
const ok=r=>{assert.equal(r?.success,true,r?.error?.code);assert.equal(r.verified,true);return r;};
async function health(){for(let i=0;i<21;i++){
 const response=await fetch('http://127.0.0.1:8875/health',{headers,signal:AbortSignal.timeout(5000)});assert.equal(response.status,200);const h=await response.json();
 assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,m.buildId);assert.equal(h.state.extensionInstanceId,m.extensionInstanceId);
 if(h.pendingCommands===0&&h.state.pendingCommands===0)return h;await new Promise(r=>setTimeout(r,100));
}throw Error('PENDING_NOT_IDLE');}
async function call(name,args={}){await health();return ok((await g.client.callTool({name,arguments:args},undefined,{timeout:30000})).structuredContent);}
const read=async path=>(await call('bitwig_api_read',{path})).value;
const compact=t=>Object.fromEntries(['id','name','type','volume','pan','mute','solo','arm'].map(k=>[k,t[k]]));
try{
 await c.connect(t);report.healthBefore=await health();report.tools=(await c.listTools()).tools.length;report.resources=(await c.listResources()).resources.length;assert.equal(report.tools,74);assert.equal(report.resources,2);
 report.rootBefore=await call('bitwig_api_read',{path:'project.getRootTrackGroup.channelId'});assert.equal(report.rootBefore.value,baseline.before.root);
 report.tracks=await call('bitwig_list_tracks');assert.deepEqual(report.tracks.tracks.map(compact),baseline.before.tracks.tracks.map(compact));assert.deepEqual(compact(report.tracks.master),compact(baseline.before.tracks.master));
 report.selection=await call('bitwig_get_track_selection');for(const k of ['primaryTrackId','editorTrackIds','mixerTrackIds'])assert.deepEqual(report.selection[k],baseline.before.selection[k]);
 report.transport={};for(const path of Object.keys(baseline.before.transport))report.transport[path]=await read(path);assert.deepEqual(report.transport,baseline.before.transport);
 report.scenes=(await call('bitwig_list_scenes')).items;assert.deepEqual(report.scenes,baseline.before.scenes);report.clips={};for(const id of Object.keys(baseline.before.clips)){report.clips[id]=(await call('bitwig_list_clips',{track:{id}})).items;assert.deepEqual(report.clips[id],baseline.before.clips[id]);}
 report.modified=await read('project.isModified');assert.equal(report.modified,false);report.rootAfter=await call('bitwig_api_read',{path:'project.getRootTrackGroup.channelId'});assert.equal(report.rootAfter.value,report.rootBefore.value);assert.equal(report.rootAfter.observedRevision,report.rootBefore.observedRevision);
 assert.equal(await sha(summary.projectFile),summary.projectFileSha256);report.healthAfter=await health();report.status='INSTALLED_PRESSURE_SCOPED_NATIVE_SAVED_BASELINE_DOCS_SECOND_BRAIN_SCOPE_FINAL_PASS';
}catch(error){report.status='FINAL_CHECK_STOPPED';report.failure={code:error.code??error.name,message:String(error.message).slice(0,160)};process.exitCode=1;}
finally{report.ownSession=await g.close();await writeFile(file,JSON.stringify(report,null,2)+'\n');}
console.log(JSON.stringify({status:report.status,buildId:report.buildId,evidencePins:report.evidencePinsVerified,modified:report.modified,ownSession:report.ownSession,originalUnknownStaleReplyRetained:true,fullGoalComplete:false,failure:report.failure}));
