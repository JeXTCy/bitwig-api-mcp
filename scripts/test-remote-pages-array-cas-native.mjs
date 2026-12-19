import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';import {pathToFileURL} from 'node:url';import assert from 'node:assert/strict';
const root=join(import.meta.dirname,'..'),release=JSON.parse(await readFile(join(root,'docs/CURRENT_RELEASE.json'),'utf8')),runtime=JSON.parse(await readFile(join(root,'docs/REMOTE_PAGES_ARRAY_CAS_RUNTIME_20261011.json'),'utf8')),protection=JSON.parse(await readFile(join(root,'docs/REMOTE_PAGES_PROJECT_PROTECTION_20261011.json'),'utf8'));
assert.equal(release.buildId,'fc361b864f06297760234570b736550cdd7011192b0103732adaa5bc24688fbb','Korrigierter Kandidat noch nicht ausgewählt');
assert.equal(runtime.buildId,release.buildId,'Runtimebeleg gehört zu anderem Build');
assert.equal(runtime.status,'NATIVE_BUILD_AND_HTTP_DISCOVERY_READBACK_VERIFIED');
const load=p=>import(pathToFileURL(join(release.releaseDirectory,p)));
const {Client}=await load('node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js'),{ownedSession}=await load('scripts/owned-session.mjs'),{longToolTransport}=await load('scripts/long-tool-transport.mjs');
const connection=longToolTransport(release.endpoint),client=new Client({name:'remote-pages-owned-test',version:'1'}),owned=ownedSession(client,connection.transport);
const file=join(root,'docs/REMOTE_PAGES_ARRAY_CAS_NATIVE_20261011.json'),report={status:'STARTED',buildId:release.buildId,receipts:[],cleanupVerified:false,fullGoalComplete:false};
await writeFile(file,JSON.stringify(report,null,2)+'\n',{flag:'wx'});const save=()=>writeFile(file,JSON.stringify(report,null,2)+'\n');
const call=async(name,args={})=>{report.inFlight=name;await save();const r=(await owned.client.callTool({name,arguments:args})).structuredContent;report.receipts.push({name,result:r});report.inFlight=null;await save();if(r?.executed===null||r?.executionUnknown)throw Error('EXECUTION_UNKNOWN; keine weiteren Schritte');return r;};
const checked=r=>{assert.equal(r.success,true,JSON.stringify({state:r.state,error:r.error,executed:r.executed}));assert.equal(r.verified,true);return r;};
const read=async path=>checked(await call('bitwig_api_read',{path}));let ownRoot;
const guard=async()=>{const h=await fetch('http://127.0.0.1:8875/health').then(r=>r.json());assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,release.buildId);assert.equal((await read('project.getRootTrackGroup.channelId')).value,ownRoot);return h;};
try{
 await client.connect(connection.transport);
 const reopenedRoot=(await read('project.getRootTrackGroup.channelId')).value;assert.equal(reopenedRoot,protection.protectedProject.root);assert.equal((await read('application.projectName')).value,'Protected New 1 before remote release');assert.equal((await read('project.isModified')).value,false);
 const protectedTracks=checked(await call('bitwig_list_tracks')),protectedScenes=checked(await call('bitwig_list_scenes'));
 const ids=t=>t.tracks.map(x=>({id:x.id,name:x.name}));assert.deepEqual(ids(protectedTracks),ids(protection.receipts.bitwig_list_tracks));assert.deepEqual(protectedScenes.items,protection.receipts.bitwig_list_scenes.items);report.protectedProjectReopenAndMetadataVerified=true;
 const newReceipt=await call('bitwig_invoke_action',{actionId:'New',confirm:true,preconditions:[{path:'application.projectName',value:'Protected New 1 before remote release'},{path:'project.getRootTrackGroup.channelId',value:reopenedRoot},{path:'project.isModified',value:false},{path:'transport.isPlaying',value:false},{path:'transport.isArrangerRecordEnabled',value:false}]});assert.equal(newReceipt.executed,true);
 for(let i=0;i<12;i++){const r=(await read('project.getRootTrackGroup.channelId')).value;if(r!==reopenedRoot){ownRoot=r;break;}}
 assert.ok(ownRoot);assert.notEqual(ownRoot,protection.ownSavedProject.root);report.ownedRoot=ownRoot;
 const h=await guard();const project=(await read('application.projectName')).value;report.expectedScope={project,projectRootId:ownRoot,buildId:release.buildId,extensionInstanceId:h.state.extensionInstanceId};
 report.baseline=checked(await call('bitwig_list_tracks'));report.baselineScenes=checked(await call('bitwig_list_scenes'));
 await guard();checked(await call('bitwig_create_track',{type:'instrument',position:-1,name:'Remote Pages Test 20261011',confirm:true}));
 const tracks=checked(await call('bitwig_list_tracks')),added=tracks.tracks.filter(t=>!report.baseline.tracks.some(x=>x.id===t.id));assert.equal(added.length,1);assert.equal(added[0].name,'Remote Pages Test 20261011');report.ownedTrack=added[0];await save();const track={id:added[0].id};
 checked(await call('bitwig_set_track_property',{track,property:'mute',value:true}));checked(await call('bitwig_set_track_property',{track,property:'arm',value:false}));
 const files=checked(await call('bitwig_find_device_files',{query:'Polysynth',match:'exact',limit:1}));assert.equal(files.files.length,1);
 await guard();checked(await call('bitwig_insert_device',{track,source:files.files[0].source,expectedDeviceName:files.files[0].name,confirm:true}));
 const devices=checked(await call('bitwig_list_devices',{track}));assert.equal(devices.devices.length,1);assert.equal(devices.devices[0].name,files.files[0].name);
 const name=await read('devices.0.name'),position=await read('devices.0.position');assert.equal((await read('cursorTrack.channelId')).value,track.id);
 const binding={deviceHandle:'devices.0',context:name.context,trackId:track.id,deviceName:name.value,devicePosition:position.value};
 const pages=checked(await call('bitwig_get_remote_control_pages',{expectedScope:report.expectedScope,binding}));assert.ok(pages.snapshot.pageCount>=2,'Defaultdevice liefert keine zwei Seiten');report.pages=pages.snapshot;await save();
 const target=(pages.snapshot.selectedPageIndex+1)%pages.snapshot.pageCount;
 const parameterPath='devices.0.remote.0';const paramBefore=await read(parameterPath);report.parameterBefore=paramBefore;
 const dry=await call('bitwig_select_remote_control_page',{snapshot:pages.snapshot,index:target,confirm:true,dryRun:true});assert.equal(dry.success,true);assert.equal(dry.executed,false);assert.equal(dry.verified,false);
 await guard();const changed=checked(await call('bitwig_select_remote_control_page',{snapshot:pages.snapshot,index:target,confirm:true}));assert.equal(changed.executed,true);
 const separate=checked(await call('bitwig_get_remote_control_pages',{expectedScope:report.expectedScope,binding}));assert.equal(separate.snapshot.selectedPageIndex,target);assert.deepEqual(separate.snapshot.pageNames,pages.snapshot.pageNames);
 const paramAfter=await read(parameterPath);assert.notEqual(paramAfter.context,paramBefore.context);
 const restored=checked(await call('bitwig_select_remote_control_page',{snapshot:separate.snapshot,index:pages.snapshot.selectedPageIndex,confirm:true}));assert.equal(restored.executed,true);
 const paramBack=await read(parameterPath);assert.notEqual(paramBack.context,paramBefore.context,'Page ABA rehabilitiert veraltetes Parameterziel');report.nativePageChangeSeparateReadbackAndABAVerified=true;
 // A real stale write, deliberately requesting the current value, must fail before a setter.
 const stale=await call('bitwig_api_set_value',{path:parameterPath,value:paramBack.value,expectedCurrent:paramBack.value,preconditions:[{path:parameterPath,value:paramBack.value,context:paramBefore.context,observedRevision:paramBefore.observedRevision}],confirm:true});assert.equal(stale.success,false);assert.equal(stale.executed,false);report.staleParameterWriteRejectedBeforeSetter=true;
 await guard();checked(await call('bitwig_delete_track',{trackId:track.id,expectedName:added[0].name,confirm:true}));
 const final=checked(await call('bitwig_list_tracks')),scenes=checked(await call('bitwig_list_scenes'));assert.deepEqual(ids(final),ids(report.baseline));assert.deepEqual(scenes.items,report.baselineScenes.items);report.cleanupVerified=true;report.status='REMOTE_PAGES_NATIVE_METADATA_CHANGE_ABA_AND_CLEANUP_PASS';
 console.log(JSON.stringify({status:report.status,pages:report.pages.pageCount,cleanupVerified:true,protectedReopenVerified:true}));
}catch(e){report.status='NATIVE_TEST_STOPPED';report.error={code:e.code??null,message:e.message};process.exitCode=1;console.log(JSON.stringify({status:report.status,error:report.error,ownedRoot:ownRoot,ownedTrack:report.ownedTrack?.id}));}
finally{report.session=await owned.close();await connection.closeFetch();await save();}
