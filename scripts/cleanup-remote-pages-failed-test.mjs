import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const root=join(import.meta.dirname,'..');
const release=JSON.parse(await readFile(join(root,'docs/CURRENT_RELEASE.json'),'utf8'));
const prior=JSON.parse(await readFile(join(root,'docs/REMOTE_PAGES_NATIVE_20261011.json'),'utf8'));
assert.equal(prior.inFlight,null);assert.equal(prior.session.unresolvedRequests,0);assert.equal(prior.pages.pageCount,9);
assert.equal(prior.receipts.at(-1).result.executed,false);assert.equal(prior.receipts.at(-1).result.receipts[0].error.code,'CONCURRENT_CHANGE');
const load=p=>import(pathToFileURL(join(release.releaseDirectory,p)));
const {Client}=await load('node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js');
const {ownedSession}=await load('scripts/owned-session.mjs');const {longToolTransport}=await load('scripts/long-tool-transport.mjs');
const connection=longToolTransport(release.endpoint),client=new Client({name:'infrastructure-owned-track-cleanup',version:'1'}),owned=ownedSession(client,connection.transport);
const report={receipts:[],status:'STARTED',cleanupVerified:false};const file=join(root,'docs/REMOTE_PAGES_FAILED_TEST_CLEANUP_20261011.json');
await writeFile(file,JSON.stringify(report,null,2)+'\n',{flag:'wx'});const save=()=>writeFile(file,JSON.stringify(report,null,2)+'\n');
const call=async(name,args={})=>{report.inFlight=name;await save();const r=(await owned.client.callTool({name,arguments:args})).structuredContent;report.receipts.push({name,result:r});report.inFlight=null;await save();assert.equal(r.success,true,JSON.stringify(r.error));assert.equal(r.verified,true);return r;};
try{
 await client.connect(connection.transport);
 const h=await fetch('http://127.0.0.1:8875/health').then(r=>r.json());assert.equal(h.state.buildId,prior.buildId);assert.equal(h.buildMatches,true);
 assert.equal((await call('bitwig_api_read',{path:'project.getRootTrackGroup.channelId'})).value,prior.ownedRoot);
 for(const path of ['transport.isPlaying','transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled'])assert.equal((await call('bitwig_api_read',{path})).value,false);
 const before=await call('bitwig_list_tracks');const target=before.tracks.find(t=>t.id===prior.ownedTrack.id);assert.equal(target?.name,prior.ownedTrack.name);assert.equal(target.mute,true);assert.equal(target.arm,false);
 await call('bitwig_delete_track',{trackId:target.id,expectedName:target.name,confirm:true});
 const after=await call('bitwig_list_tracks');assert.deepEqual(after.tracks.map(t=>({id:t.id,name:t.name})),prior.baseline.tracks.map(t=>({id:t.id,name:t.name})));
 const scenes=await call('bitwig_list_scenes');assert.deepEqual(scenes.items,prior.baselineScenes.items);
 report.cleanupVerified=true;report.status='OWN_TRACK_REMOVAL_AND_BASELINE_READBACK_PASS';console.log(JSON.stringify({status:report.status,cleanupVerified:true}));
}catch(e){report.status='STOPPED';report.error={code:e.code??null,message:e.message};process.exitCode=1;console.log(JSON.stringify({status:report.status,error:report.error}));}
finally{report.session=await owned.close();await connection.closeFetch();await save();}
