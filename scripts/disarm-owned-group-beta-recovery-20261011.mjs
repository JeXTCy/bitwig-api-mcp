import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {ownedSession} from '../release-candidates/note-preflight-evidence-20261010/scripts/owned-session.mjs';
import {longToolTransport} from '../release-candidates/note-preflight-evidence-20261010/scripts/long-tool-transport.mjs';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,''));
const release=await json('docs/CURRENT_RELEASE.json'),recovery=await json('docs/NATIVE_ROOT_NAVIGATION_SCHEMA_CORRECTED_20261011.json');
assert.equal(recovery.shownRootRestoredVerified,true);assert.equal(recovery.unknownExecution,false);
const ownId='f79ed46e-7948-41e4-bcaf-3eb1f00a4400',ownName='Group Beta 20261011',scope=recovery.expectedScope;
const file='docs/NATIVE_OWN_GROUP_BETA_DISARM_RECOVERY_20261011.json',j={timestamp:new Date().toISOString(),status:'OWN_TEST_TRACK_DISARM_STARTED',actions:[],unknownExecution:false,originalUnknownReplayed:false,unknownReceiptsCleared:false},save=()=>writeFile(file,JSON.stringify(j,null,2)+'\n');await writeFile(file,JSON.stringify(j,null,2)+'\n',{flag:'wx'});
const connection=longToolTransport(release.endpoint),client=new Client({name:'disarm-own-test-track-without-cursor-selection',version:'1'}),owned=ownedSession(client,connection.transport);
async function call(name,args={}){assert.equal(j.unknownExecution,false);const a={name,args};j.actions.push(a);await save();let r;try{r=(await owned.client.callTool({name,arguments:args},undefined,{timeout:900000})).structuredContent;}catch(e){j.unknownExecution=true;throw e;}a.result=r;j.unknownExecution||=r?.executed===null||r?.executionUnknown===true;await save();assert.equal(j.unknownExecution,false);assert.equal(r.success,true,r.error?.code);assert.equal(r.verified,true);return r;}
const read=path=>call('bitwig_api_read',{path});
const flags=['isPlaying','isArrangerRecordEnabled','isArrangerAutomationWriteEnabled','isClipLauncherAutomationWriteEnabled'];
async function guard(){const h=await fetch('http://127.0.0.1:8875/health',{signal:AbortSignal.timeout(8000)}).then(r=>r.json());assert.equal(h.bitwigConnected,true);assert.equal(h.state.buildId,scope.buildId);assert.equal(h.state.extensionInstanceId,scope.extensionInstanceId);const pre=[];for(const [path,value] of [['application.projectName',scope.project],['project.getRootTrackGroup.channelId',scope.projectRootId],['project.getShownTopLevelTrackGroup.channelId',scope.projectRootId],...flags.map(k=>['transport.'+k,false])]){const r=await read(path);assert.equal(r.value,value);pre.push({path,value,context:r.context,observedRevision:r.observedRevision});}return pre;}
async function set(path,value,before,extra=[]){return call('bitwig_api_set_value',{path,value,expectedCurrent:before.value,expectedExtensionInstanceId:scope.extensionInstanceId,tolerance:0,preconditions:[...await guard(),{path,value:before.value,context:before.context,observedRevision:before.observedRevision},...extra]});}
try{
 await client.connect(connection.transport);await guard();j.before=await call('bitwig_list_tracks');const target=j.before.tracks.find(t=>t.id===ownId);assert.equal(target.name,ownName);assert.equal(target.arm,true);assert.ok(j.before.tracks.filter(t=>t.id!==ownId).every(t=>t.arm===false));
 const oldOffset=await read('tracks.scrollPosition'),offset=Math.floor(target.index/16)*16,local=target.index%16;j.oldOffset=oldOffset.value;
 if(oldOffset.value!==offset)await set('tracks.scrollPosition',offset,oldOffset);
 const path='tracks.'+local,id=await read(path+'.channelId'),name=await read(path+'.name'),arm=await read(path+'.arm');assert.equal(id.value,ownId);assert.equal(name.value,ownName);assert.equal(arm.value,true);
 j.disarm=await set(path+'.arm',false,arm,[{path:path+'.channelId',value:ownId,context:id.context,observedRevision:id.observedRevision},{path:path+'.name',value:ownName,context:name.context,observedRevision:name.observedRevision}]);assert.equal((await read(path+'.arm')).value,false);
 const currentOffset=await read('tracks.scrollPosition');if(currentOffset.value!==oldOffset.value)await set('tracks.scrollPosition',oldOffset.value,currentOffset);j.bankOffsetRestoredVerified=(await read('tracks.scrollPosition')).value===oldOffset.value;assert.equal(j.bankOffsetRestoredVerified,true);
 j.after=await call('bitwig_list_tracks');assert.deepEqual(j.after.tracks.map(t=>t.id),j.before.tracks.map(t=>t.id));assert.ok(j.after.tracks.every(t=>t.arm===false));
 for(const previous of j.before.tracks){const actual=j.after.tracks.find(t=>t.id===previous.id);for(const key of ['name','type','volume','pan','mute','solo'])assert.deepEqual(actual[key],previous[key]);}
 await guard();j.allTracksDisarmedVerified=true;j.status='OWN_TEST_TRACK_DISARM_AND_ALL_TRACK_ARMS_VERIFIED';
}catch(e){j.failure={message:e.message,code:e.code};process.exitCode=1;}
finally{j.session=await owned.close();await connection.closeFetch();await save();console.log(JSON.stringify({status:j.status,count:j.after?.count,allTracksDisarmedVerified:j.allTracksDisarmedVerified,bankOffsetRestoredVerified:j.bankOffsetRestoredVerified,unknownExecution:j.unknownExecution,session:j.session,failure:j.failure}));}
