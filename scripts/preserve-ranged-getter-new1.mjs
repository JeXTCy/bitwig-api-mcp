import assert from 'node:assert/strict';
import {readFile,writeFile,cp,mkdir,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';import {pathToFileURL} from 'node:url';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,'')),sha=b=>createHash('sha256').update(b).digest('hex');
const release=await json('docs/CURRENT_RELEASE.json'),baseline=await json('docs/RANGED_GETTER_PREDECESSOR_NATIVE_RECHECK.json'),prior=await json('docs/MUSIC_85_FINAL_RUNTIME_VERIFICATION.json');
assert.equal(baseline.baselinePreserved,true);assert.equal(release.buildId,baseline.buildId);assert.equal(sha(await readFile(release.extensionDestination)),release.archiveSha256);
const file='docs/RANGED_GETTER_NEW1_PRESERVATION.json',backup='logs/preserved-projects/ranged-getter-20261010-before-save/New 1.bwproject';
assert.equal(sha(await readFile(prior.savedProject)),prior.savedProjectSha256);await mkdir('logs/preserved-projects/ranged-getter-20261010-before-save',{recursive:false});await cp(prior.savedProject,backup,{errorOnExist:true,force:false});assert.equal(sha(await readFile(backup)),prior.savedProjectSha256);
const report={timestamp:new Date().toISOString(),status:'PREPARED_BEFORE_SAVE_ACTION',buildId:release.buildId,extensionInstanceId:baseline.extensionInstanceId,projectRootId:baseline.rootAfter.value,projectFile:prior.savedProject,beforeSha256:prior.savedProjectSha256,backup,backupVerified:true,saveAttempted:false,saveVerified:false,bitwigClosed:false,fullGoalComplete:false};
const save=()=>writeFile(file,JSON.stringify(report,null,2)+'\n');await writeFile(file,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{},client=new Client({name:'ranged-getter-new1-preservation',version:'1'}),transport=new StreamableHTTPClientTransport(new URL(release.endpoint),{requestInit:{headers}}),{ownedSession}=await import(pathToFileURL(release.releaseDirectory+'/scripts/owned-session.mjs')),guard=ownedSession(client,transport);
async function scope(){const response=await fetch('http://127.0.0.1:8875/health',{headers,signal:AbortSignal.timeout(5000)});assert.equal(response.status,200);const h=await response.json();assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,release.buildId);assert.equal(h.state.extensionInstanceId,baseline.extensionInstanceId);assert.equal(h.state.projectName,'New 1');assert.equal(h.state.playing,false);assert.equal(h.pendingCommands,0);assert.equal(h.state.pendingCommands,0);}
async function call(name,args={}){await scope();const result=(await guard.client.callTool({name,arguments:args},undefined,{timeout:30000})).structuredContent;assert.ok(result);return result;}
function ok(result){assert.equal(result.success,true);assert.equal(result.verified,true);return result;}
try{
 await scope();await client.connect(transport);report.rootBefore=ok(await call('bitwig_api_read',{path:'project.getRootTrackGroup.channelId'}));assert.equal(report.rootBefore.value,report.projectRootId);
 report.modifiedBefore=ok(await call('bitwig_api_read',{path:'project.isModified'}));assert.equal(report.modifiedBefore.value,true);
 report.actions=ok(await call('bitwig_list_actions'));assert.ok(report.actions.data.some(a=>a.id==='Save'));report.actions={data:report.actions.data.filter(a=>a.id==='Save'),success:true,verified:true};
 report.saveAttempted=true;report.status='BEFORE_SINGLE_SAVE_DISPATCH';await save();
 report.saveReceipt=await call('bitwig_invoke_action',{actionId:'Save',confirm:true,preconditions:[{path:'project.getRootTrackGroup.channelId',value:report.projectRootId},{path:'project.isModified',value:true},{path:'transport.isPlaying',value:false}]});await save();
 assert.equal(report.saveReceipt.executed,true);assert.notEqual(report.saveReceipt.executionUnknown,true);
 report.modifiedAfter=[];for(let n=0;n<2;n++)report.modifiedAfter.push(ok(await call('bitwig_api_read',{path:'project.isModified'})));assert.ok(report.modifiedAfter.every(r=>r.value===false));
 report.rootAfter=ok(await call('bitwig_api_read',{path:'project.getRootTrackGroup.channelId'}));assert.equal(report.rootAfter.value,report.projectRootId);assert.equal(report.rootAfter.observedRevision,report.rootBefore.observedRevision);
 report.afterSha256=sha(await readFile(prior.savedProject));report.afterBytes=(await stat(prior.savedProject)).size;report.afterModifiedAt=(await stat(prior.savedProject)).mtime.toISOString();
 assert.notEqual(report.afterSha256,report.beforeSha256);report.fileChanged=true;report.saveVerified=true;report.scope='Single public Save action accepted/executed, same observed root, actual isModified false in two subsequent SDK reads and documented on-disk file changed; no full serialized semantic equality claim.';report.status='NEW1_PUBLIC_SAVE_AND_CHANGED_FILE_READBACK_PASS';
}catch(error){report.status='PRESERVATION_STOPPED_NO_AUTOMATIC_RETRY';report.failureCode=error.code??error.name;process.exitCode=1;}
finally{Object.assign(report,await guard.close());await save();}
console.log(JSON.stringify({status:report.status,saveAttempted:report.saveAttempted,saveVerified:report.saveVerified,ownSessionTerminated:report.ownSessionTerminated,unresolvedRequests:report.unresolvedRequests,fullGoalComplete:false}));
