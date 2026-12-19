import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const root=join(import.meta.dirname,'..'),release=JSON.parse(await readFile(join(root,'docs/CURRENT_RELEASE.json'),'utf8'));
assert.equal(release.buildId,'fc361b864f06297760234570b736550cdd7011192b0103732adaa5bc24688fbb','Korrigierter Kandidat noch nicht als aktueller Release ausgewählt');
const importRelease=p=>import(pathToFileURL(join(release.releaseDirectory,p)));
const {Client}=await importRelease('node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js');
const {ownedSession}=await importRelease('scripts/owned-session.mjs');
const {longToolTransport}=await importRelease('scripts/long-tool-transport.mjs');
const connection=longToolTransport(release.endpoint),client=new Client({name:'infrastructure-runtime-verification',version:'1'}),owned=ownedSession(client,connection.transport);
const file=join(root,'docs/REMOTE_PAGES_ARRAY_CAS_RUNTIME_20261011.json'),report={date:'2026-10-11',buildId:release.buildId,status:'STARTED',fullGoalComplete:false,receipts:[]};
await writeFile(file,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
const call=async(name,args={})=>{const r=(await owned.client.callTool({name,arguments:args})).structuredContent;report.receipts.push({name,result:r});if(r?.executionUnknown||r?.executed===null)throw new Error('EXECUTION_UNKNOWN: keine weiteren Aufträge');return r;};
try{
 const health=await fetch('http://127.0.0.1:8875/health').then(r=>r.json());report.health={connected:health.bitwigConnected,buildMatches:health.buildMatches,buildId:health.state?.buildId,extensionInstanceId:health.state?.extensionInstanceId};assert.equal(health.state?.buildId,release.buildId);assert.equal(health.buildMatches,true);
 assert.equal(createHash('sha256').update(await readFile(release.extensionDestination)).digest('hex'),release.archiveSha256);
 await client.connect(connection.transport);const tools=(await client.listTools()).tools;report.tools=tools.length;assert.equal(tools.length,93);
 for(const name of ['bitwig_get_remote_control_pages','bitwig_select_remote_control_page','bitwig_search_tools','bitwig_humanize_notes','bitwig_legato_notes','bitwig_accent_notes'])assert.ok(tools.some(t=>t.name===name));
 const resources=(await client.listResources()).resources;report.resources=resources.length;for(const r of resources)assert.ok((await client.readResource({uri:r.uri})).contents.length);
 report.search=await call('bitwig_search_tools',{query:'bitwig_humanize_notes'});assert.equal(report.search.total,1);assert.equal(report.search.verificationScope,'local_registered_tool_metadata_only');
 const p=await call('bitwig_api_read',{path:'application.projectName'}),r=await call('bitwig_api_read',{path:'project.getRootTrackGroup.channelId'});assert.equal(p.verified,true);assert.equal(r.verified,true);report.project={name:p.value,root:r.value};
 report.tracks=await call('bitwig_list_tracks',{});report.scenes=await call('bitwig_list_scenes',{});report.status='NATIVE_BUILD_AND_HTTP_DISCOVERY_READBACK_VERIFIED';
 console.log(JSON.stringify({status:report.status,tools:report.tools,project:report.project,tracks:report.tracks.items?.length??report.tracks.tracks?.length,trackResultKeys:Object.keys(report.tracks),sceneResultKeys:Object.keys(report.scenes)}));
}catch(e){report.status='VERIFICATION_STOPPED';report.error={code:e.code??null,message:e.message};process.exitCode=1;console.log(JSON.stringify({status:report.status,error:report.error}));}
finally{report.session=await owned.close();await connection.closeFetch();await writeFile(file,JSON.stringify(report,null,2)+'\n');}
