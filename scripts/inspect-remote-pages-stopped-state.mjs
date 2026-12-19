import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..');
const release=JSON.parse(await readFile(join(root,'docs/CURRENT_RELEASE.json'),'utf8'));
const load=p=>import(pathToFileURL(join(release.releaseDirectory,p)));
const {Client}=await load('node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js');
const {ownedSession}=await load('scripts/owned-session.mjs');
const {longToolTransport}=await load('scripts/long-tool-transport.mjs');
const connection=longToolTransport(release.endpoint),client=new Client({name:'remote-pages-read-only-checkpoint',version:'1'}),owned=ownedSession(client,connection.transport);
const file=join(root,'docs/REMOTE_PAGES_STOPPED_STATE_FINAL_20261011.json');
const report={date:new Date().toISOString(),status:'STARTED',buildId:release.buildId,readOnly:true,computerUseStoppedByUser:true,computerUseResumed:false,receipts:[],installationAttempted:false,fullGoalComplete:false};
const save=()=>writeFile(file,JSON.stringify(report,null,2)+'\n');
await writeFile(file,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
try{
 const health=await fetch('http://127.0.0.1:8875/health').then(r=>r.json());
 report.health={connected:health.bitwigConnected,buildMatches:health.buildMatches,buildId:health.state?.buildId,extensionInstanceId:health.state?.extensionInstanceId,pendingCommands:health.pendingCommands};
 assert.equal(health.bitwigConnected,true);assert.equal(health.buildMatches,true);assert.equal(health.state.buildId,release.buildId);
 report.installedSha256=createHash('sha256').update(await readFile(release.extensionDestination)).digest('hex');assert.equal(report.installedSha256,release.archiveSha256);
 await client.connect(connection.transport);report.tools=(await client.listTools()).tools.map(t=>t.name);assert.equal(report.tools.length,93);
 report.resources=(await client.listResources()).resources.map(r=>r.uri);assert.equal(report.resources.length,2);
 for(const path of ['application.projectName','project.getRootTrackGroup.channelId','project.isModified','transport.isPlaying','transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled']){
  report.inFlight=path;await save();const r=(await owned.client.callTool({name:'bitwig_api_read',arguments:{path}})).structuredContent;report.receipts.push({path,result:r});report.inFlight=null;await save();assert.equal(r?.executionUnknown,false);assert.equal(r?.verified,true);assert.equal(r?.success,true);
 }
 report.status='CURRENT_INSTALLATION_NATIVE_IDENTITY_AND_PROJECT_READBACK_PASS';
 console.log(JSON.stringify({status:report.status,buildId:release.buildId,tools:report.tools.length,project:report.receipts[0].result.value,isModified:report.receipts[2].result.value,computerUseResumed:false}));
}catch(e){report.status='READ_ONLY_INSPECTION_STOPPED';report.error={message:e.message};process.exitCode=1;console.log(JSON.stringify({status:report.status,error:report.error}));}
finally{report.session=await owned.close();await connection.closeFetch();await save();}
