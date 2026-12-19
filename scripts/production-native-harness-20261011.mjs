import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {ownedSession} from '../release-candidates/note-preflight-evidence-20261010/scripts/owned-session.mjs';
import {longToolTransport} from '../release-candidates/note-preflight-evidence-20261010/scripts/long-tool-transport.mjs';
export const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
export const ok=r=>{assert.equal(r.success,true,r.error?.code??r.state);assert.equal(r.verified,true);return r;};
export const pause=ms=>new Promise(r=>setTimeout(r,ms));
export async function harness(name){
 const previous=await json('docs/PRODUCTION_NATIVE_OUTRO_AND_JOURNAL_20261011.json'),release=await json('docs/CURRENT_RELEASE.json');
 assert.equal(previous.status,'NATIVE_PRODUCTION_FILE_SCHEMA_TAKTART_LIVE_JOURNAL_AND_16_TRACK_STRUCTURE_VERIFIED');assert.equal(previous.session.unresolvedRequests,0);
 const file=`docs/${name}.json`,j={timestamp:new Date().toISOString(),status:'PREFLIGHT',expectedScope:previous.expectedScope,actions:[],unknownExecution:false,fullGoalComplete:false};
 assert.equal(release.buildId,j.expectedScope.buildId);await writeFile(file,JSON.stringify(j,null,2)+'\n',{flag:'wx'});
 const save=()=>writeFile(file,JSON.stringify(j,null,2)+'\n'),connection=longToolTransport(release.endpoint),client=new Client({name:name.toLowerCase(),version:'1'}),owned=ownedSession(client,connection.transport);
 await client.connect(connection.transport);
 const health=async()=>{const h=await fetch('http://127.0.0.1:8875/health',{signal:AbortSignal.timeout(5000)}).then(r=>r.json());assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,j.expectedScope.buildId);assert.equal(h.state.extensionInstanceId,j.expectedScope.extensionInstanceId);assert.equal(h.state.projectName,j.expectedScope.project);return h;};
 const call=async(name,args={})=>{assert.equal(j.unknownExecution,false);await health();const a={name,args,at:new Date().toISOString()};j.actions.push(a);await save();try{const r=(await owned.client.callTool({name,arguments:args},undefined,{timeout:900000})).structuredContent;a.result=r;if(r.executed===null||r.executionUnknown===true)j.unknownExecution=true;await save();return r;}catch(e){j.unknownExecution=true;a.responseLost=true;await save();throw e;}};
 const read=async path=>ok(await call('bitwig_api_read',{path})).value;
 await health();assert.equal(await read('project.getRootTrackGroup.channelId'),j.expectedScope.projectRootId);
 const guard=async({stopped=true}={})=>{await health();assert.equal(await read('project.getRootTrackGroup.channelId'),j.expectedScope.projectRootId);if(stopped)assert.equal(await read('transport.isPlaying'),false);for(const p of ['isArrangerRecordEnabled','isArrangerAutomationWriteEnabled','isClipLauncherAutomationWriteEnabled'])assert.equal(await read('transport.'+p),false);};
 const close=async()=>{j.session=await owned.close();await connection.closeFetch();await save();};
 return {j,save,call,read,health,guard,close,client,trackedClient:owned.client,release};
}
