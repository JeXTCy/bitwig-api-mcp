import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const release=JSON.parse(await readFile('docs/CURRENT_RELEASE.json','utf8'));
const {ownedSession}=await import(pathToFileURL(release.releaseDirectory+'/scripts/owned-session.mjs'));
const file='docs/BATCHED_UNSAVED_PROJECT_PRESERVATION.json';
const j={timestamp:new Date().toISOString(),stage:'BEFORE_ANY_ACTION',fullGoalComplete:false,actions:[],targetDirectory:'C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/logs/protected-open-projects/20261010',intendedName:'MCP Preserved New 1 20261010',originalRoot:'3eab7537-a70f-4edd-b200-a305d7df1c06',originalName:'New 1'};
await writeFile(file,JSON.stringify(j,null,2)+'\n',{flag:'wx'});
const save=()=>writeFile(file,JSON.stringify(j,null,2)+'\n');
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{};
const client=new Client({name:'preserve-unsaved-own-workflow',version:'1'}),transport=new StreamableHTTPClientTransport(new URL(release.endpoint),{requestInit:{headers}}),owned=ownedSession(client,transport);
async function call(name,args){const a={name,args,submittedAt:new Date().toISOString()};j.actions.push(a);await save();try{const raw=await owned.client.callTool({name,arguments:args},undefined,{timeout:30000});a.result=raw.structuredContent??JSON.parse(raw.content.find(c=>c.type==='text').text);await save();return a.result;}catch{a.responseLost=true;j.stage='EXECUTION_UNKNOWN';await save();throw Error('RESPONSE_LOST_NO_RETRY');}}
try{
 await client.connect(transport);const h=await(await fetch('http://127.0.0.1:8875/health',{headers})).json();assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,release.buildId);assert.equal(h.state.projectName,j.originalName);j.health={buildId:h.state.buildId,instance:h.state.extensionInstanceId};
 for(const [path,value]of [['application.projectName',j.originalName],['project.getRootTrackGroup.channelId',j.originalRoot],['project.isModified',true],['transport.isPlaying',false],['popupBrowser.exists',false]]){const r=await call('bitwig_api_read',{path});assert.equal(r.verified,true);assert.equal(r.value,value);}
 j.beforeTracks=await call('bitwig_list_tracks',{});assert.equal(j.beforeTracks.success,true);const actions=await call('bitwig_list_actions',{});assert.ok(actions.data.some(a=>a.id==='Save as'));
 j.stage='SAVE_AS_DIALOG_REQUESTED';await save();j.saveAs=await call('bitwig_invoke_action',{actionId:'Save as',confirm:true,preconditions:[{path:'project.getRootTrackGroup.channelId',value:j.originalRoot},{path:'application.projectName',value:j.originalName},{path:'project.isModified',value:true},{path:'transport.isPlaying',value:false}]});assert.equal(j.saveAs.executed,true);j.stage='SAVE_AS_COMMAND_EXECUTED_FILE_NOT_YET_VERIFIED';await save();console.log(JSON.stringify({stage:j.stage,report:file}));
}catch(e){j.failure={code:e.code??'PRESERVATION_FAILED',at:new Date().toISOString()};await save();process.exitCode=1;}
finally{j.session=await owned.close();await save();}
