import {readFile,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const root=join(import.meta.dirname,'..'),release=JSON.parse(await readFile(join(root,'docs/CURRENT_RELEASE.json'),'utf8')),creation=JSON.parse(await readFile(join(root,'docs/INFRASTRUCTURE_PROJECT_CREATION_20261011.json'),'utf8'));
const ownedRoot=creation.immediateValues.find(v=>v.path==='project.getRootTrackGroup.channelId').value;
assert.notEqual(ownedRoot,creation.previousRootId);assert.equal(creation.newProjectReceipt.executed,true);
const importRelease=p=>import(pathToFileURL(join(release.releaseDirectory,p)));
const {Client}=await importRelease('node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js');
const {ownedSession}=await importRelease('scripts/owned-session.mjs');const {longToolTransport}=await importRelease('scripts/long-tool-transport.mjs');
const connection=longToolTransport(release.endpoint),client=new Client({name:'infrastructure-owned-small-note-test',version:'1'}),owned=ownedSession(client,connection.transport);
const report={date:'2026-10-11',buildId:release.buildId,ownedRoot,status:'STARTED',receipts:[],tests:[],cleanupVerified:false,persistenceVerified:false,fullGoalComplete:false};
const file=join(root,'docs/INFRASTRUCTURE_NOTES_NATIVE_20261011.json'),save=()=>writeFile(file,JSON.stringify(report,null,2)+'\n');await writeFile(file,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
const call=async(name,args={})=>{report.inFlight={name};await save();const r=(await owned.client.callTool({name,arguments:args})).structuredContent;report.receipts.push({name,result:r});report.inFlight=null;await save();if(r?.executed===null||r?.executionUnknown)throw new Error('EXECUTION_UNKNOWN; keine weiteren Schritte');return r;};
const checked=r=>{assert.equal(r.success,true,JSON.stringify({state:r.state,error:r.error,executed:r.executed}));assert.equal(r.verified,true);return r;};
const read=async path=>checked(await call('bitwig_api_read',{path}));
const guard=async()=>{const h=await fetch('http://127.0.0.1:8875/health').then(r=>r.json());assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,release.buildId);assert.equal((await read('project.getRootTrackGroup.channelId')).value,ownedRoot);return h;};
try{
 await client.connect(connection.transport);const h=await guard(),project=(await read('application.projectName')).value;
 const expectedScope={project,projectRootId:ownedRoot,buildId:release.buildId,extensionInstanceId:h.state.extensionInstanceId};report.expectedScope=expectedScope;
 for(const path of ['transport.isPlaying','transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled'])assert.equal((await read(path)).value,false);
 report.baseline=checked(await call('bitwig_list_tracks'));report.baselineScene=checked(await call('bitwig_list_scenes'));
 await guard();const creation=checked(await call('bitwig_create_track',{type:'instrument',position:-1,name:'Infrastructure Notes Test 20261011',confirm:true}));
 const after=checked(await call('bitwig_list_tracks'));const ids=new Set(report.baseline.tracks.map(t=>t.id)),added=after.tracks.filter(t=>!ids.has(t.id));assert.equal(added.length,1);assert.equal(added[0].name,'Infrastructure Notes Test 20261011');report.ownedTrack=added[0];await save();
 const track={id:added[0].id};checked(await call('bitwig_set_track_property',{track,property:'mute',value:true}));checked(await call('bitwig_set_track_property',{track,property:'arm',value:false}));
 await guard();checked(await call('bitwig_create_note_clip',{track,sceneIndex:0,lengthBeats:4,confirm:true}));
 const binding=checked(await call('bitwig_bind_note_clip',{track,sceneIndex:0,cursor:'track'}));
 const navigation=await call('bitwig_get_notes',{cursor:'track',context:binding.context,navigate:{method:'setStepSize',args:[.25]},cells:[{step:0,pitch:60}]});assert.equal(navigation.executed,true);assert.equal(navigation.executionUnknown??false,false);assert.equal(navigation.data.grid.stepBeatsRequested,.25);report.requestedStepSizeVerifiedOnlyAsConfiguration=true;
 let sample=checked(await call('bitwig_get_notes',{cursor:'track',cells:[{step:0,pitch:60},{step:4,pitch:60},{step:8,pitch:60}]}));
 checked(await call('bitwig_set_notes',{cursor:'track',context:sample.data.context,confirm:true,notes:[0,4,8].map(step=>({step,pitch:60,channel:0,velocity:64,duration:.25}))}));
 const cells=[0,4,8].map(step=>({step,pitch:60}));
 const fresh=async()=>{const r=checked(await call('bitwig_get_notes',{cursor:'track',cells}));assert.equal(r.data.notes.length,3);return r;};
 const same=(actual,wanted)=>{for(const n of wanted){const other=actual.find(x=>x.channel===n.channel&&x.step===n.step&&x.pitch===n.pitch);assert.ok(other);for(const p of ['velocity','duration'])assert.ok(Math.abs(other[p]-n[p])<1e-5,p);}};
 for(const [name,options] of [['bitwig_humanize_notes',{seed:42,velocitySpread:.1,durationSpreadBeats:.01}],['bitwig_legato_notes',{voice:'channel',stepSizeBeats:.25,acknowledgeRelativeGrid:true,lastNoteLengthBeats:.5}],['bitwig_accent_notes',{pattern:[.8,.4,.6],mode:'replace'}]]){
  await guard();sample=await fresh();const base={expectedScope,cursor:'track',context:sample.data.context,channel:0,notes:sample.data.notes.map(n=>({step:n.step,pitch:n.pitch,expectedCurrent:n})),confirm:true,...options};
  const dry=await call(name,{...base,dryRun:true});assert.equal(dry.success,true);assert.equal(dry.executed,false);assert.equal(dry.verified,false);
  const result=checked(await call(name,base));const separate=await fresh();same(separate.data.notes,result.actual);
  // Rebind a separately initialized public selection cursor, with its own grid.
  const second=checked(await call('bitwig_bind_note_clip',{track,sceneIndex:0,cursor:'selection'}));
  const moved=await call('bitwig_get_notes',{cursor:'selection',context:second.context,navigate:{method:'setStepSize',args:[.25]},cells});assert.equal(moved.executed,true);assert.equal(moved.executionUnknown??false,false);
  const cross=checked(await call('bitwig_get_notes',{cursor:'selection',cells}));same(cross.data.notes,result.actual);
  report.tests.push({tool:name,nativeResultVerified:true,separateGetterVerified:true,independentCursorValuesVerified:true,pressure:0,persistenceVerified:false});await save();
  // Explicitly rebind the track cursor because UI selection may affect binding.
  checked(await call('bitwig_bind_note_clip',{track,sceneIndex:0,cursor:'track'}));
 }
 await guard();checked(await call('bitwig_delete_track',{trackId:track.id,expectedName:added[0].name,confirm:true}));
 const final=checked(await call('bitwig_list_tracks'));assert.deepEqual(final.tracks.map(t=>({id:t.id,name:t.name})),report.baseline.tracks.map(t=>({id:t.id,name:t.name})));
 const scenes=checked(await call('bitwig_list_scenes'));assert.deepEqual(scenes.items,report.baselineScene.items);
 report.finalTracks=final;report.cleanupVerified=true;report.status='THREE_MUSICAL_TOOLS_NATIVE_AND_INDEPENDENT_CURSOR_READBACK_PASS';
 console.log(JSON.stringify({status:report.status,tests:report.tests,cleanupVerified:report.cleanupVerified}));
}catch(e){report.status='NATIVE_TEST_STOPPED';report.error={code:e.code??null,message:e.message};process.exitCode=1;console.log(JSON.stringify({status:report.status,error:report.error,ownedTrack:report.ownedTrack?.id}));}
finally{report.session=await owned.close();await connection.closeFetch();await save();}
