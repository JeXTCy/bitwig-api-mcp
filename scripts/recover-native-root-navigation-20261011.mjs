import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {ownedSession} from '../release-candidates/note-preflight-evidence-20261010/scripts/owned-session.mjs';
import {longToolTransport} from '../release-candidates/note-preflight-evidence-20261010/scripts/long-tool-transport.mjs';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const release=await json('docs/CURRENT_RELEASE.json'),original=await json('docs/TRACK_GROUPS_NATIVE_BUNDLED_20261011.json'),known=await json('docs/TRACK_GROUPS_DEDICATED_CREATE_INDEPENDENT_STATE_20261011.json');
const groupId=known.added[0].id,file='docs/NATIVE_ROOT_NAVIGATION_RECOVERY_20261011.json';
const journal={timestamp:new Date().toISOString(),status:'GUARDED_ROOT_NAVIGATION_STARTED',expectedScope:original.expectedScope,groupId,actions:[],unknownExecution:false,originalUnknownReplayed:false,unknownReceiptsCleared:false,projectContentMutations:0};
const save=()=>writeFile(file,JSON.stringify(journal,null,2)+'\n');
await writeFile(file,JSON.stringify(journal,null,2)+'\n',{flag:'wx'});
const connection=longToolTransport(release.endpoint),client=new Client({name:'guarded-return-from-own-empty-group',version:'1'}),owned=ownedSession(client,connection.transport);
async function call(name,args={},requireVerified=true){
 assert.equal(journal.unknownExecution,false);const action={name,args};journal.actions.push(action);await save();let result;
 try{result=(await owned.client.callTool({name,arguments:args},undefined,{timeout:900000})).structuredContent;}catch(e){journal.unknownExecution=true;throw e;}
 action.result=result;journal.unknownExecution||=result?.executed===null||result?.executionUnknown===true;await save();assert.equal(journal.unknownExecution,false);
 if(requireVerified){assert.equal(result.success,true,result.error?.code);assert.equal(result.verified,true);}else assert.equal(result.executed,true,result.error?.code);
 return result;
}
const read=path=>call('bitwig_api_read',{path});
const flags=['isPlaying','isArrangerRecordEnabled','isArrangerAutomationWriteEnabled','isClipLauncherAutomationWriteEnabled'];
async function health(){const h=await fetch('http://127.0.0.1:8875/health',{signal:AbortSignal.timeout(8000)}).then(r=>r.json());assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,release.buildId);assert.equal(h.state.extensionInstanceId,original.expectedScope.extensionInstanceId);return h;}
try{
 await client.connect(connection.transport);journal.healthBefore=await health();
 const samples=[];for(const [path,value] of [['application.projectName',original.expectedScope.project],['project.getRootTrackGroup.channelId',original.expectedScope.projectRootId],['project.getShownTopLevelTrackGroup.channelId',groupId],...flags.map(k=>['transport.'+k,false])]){
  const r=await read(path);assert.equal(r.value,value);samples.push({path,value,observedRevision:r.observedRevision,context:r.context});
 }
 const inspected=await call('bitwig_api_inspect',{path:'application'});assert.ok(inspected.data.methods.some(m=>m.name==='navigateToParentTrackGroup'));
 await health();
 journal.navigation=await call('bitwig_api_invoke',{path:'application',method:'navigateToParentTrackGroup',args:[],context:inspected.data.context,preconditions:samples,confirm:true},false);
 const deadline=Date.now()+15000;do{journal.shown=await read('project.getShownTopLevelTrackGroup.channelId');if(journal.shown.value===original.expectedScope.projectRootId)break;await new Promise(r=>setTimeout(r,100));}while(Date.now()<deadline);
 assert.equal(journal.shown.value,original.expectedScope.projectRootId);journal.shownRootRestoredVerified=true;
 journal.tracks=await call('bitwig_list_tracks',{});assert.equal(new Set(journal.tracks.tracks.map(t=>t.id)).size,journal.tracks.tracks.length);assert.equal(journal.tracks.count,journal.tracks.tracks.length);
 assert.ok(original.beforeTracks.tracks.every(t=>journal.tracks.tracks.some(n=>n.id===t.id&&n.name===t.name)));
 journal.transport={};for(const k of flags){journal.transport[k]=(await read('transport.'+k)).value;assert.equal(journal.transport[k],false);}
 assert.equal((await read('application.projectName')).value,original.expectedScope.project);assert.equal((await read('project.getRootTrackGroup.channelId')).value,original.expectedScope.projectRootId);
 journal.healthAfter=await health();journal.status='ROOT_NAVIGATION_AND_FLAT_TRACK_INVENTORY_VERIFIED';
}catch(e){journal.failure={message:e.message,code:e.code};process.exitCode=1;}
finally{journal.session=await owned.close();await connection.closeFetch();await save();console.log(JSON.stringify({status:journal.status,shownRootRestoredVerified:journal.shownRootRestoredVerified,count:journal.tracks?.count,transport:journal.transport,unknownExecution:journal.unknownExecution,session:journal.session,failure:journal.failure}));}
