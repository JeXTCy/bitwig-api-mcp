import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {readFile,writeFile} from 'node:fs/promises';
const journalPath=new URL('../logs/acceptance-current-bed8-20261007.json',import.meta.url);
const release=JSON.parse(await readFile(new URL('../docs/CURRENT_RELEASE.json',import.meta.url),'utf8'));
const headers=process.env.BITWIG_MCP_TOKEN?{Authorization:'Bearer '+process.env.BITWIG_MCP_TOKEN}:{};
const host=await fetch('http://127.0.0.1:8875/health',{headers}).then(r=>r.json());
if(!host.bitwigConnected||!host.buildMatches||host.state.buildId!==release.buildId||host.state.projectName!=='New 1')throw new Error('Aktuelles freigegebenes Projekt/Host-Build nicht bestätigt.');
const client=new Client({name:'bitwig-acceptance-stage',version:'0.1.0'});
const transport=new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp'),{requestInit:{headers}});
let ownCallPending=false;
const transientInventoryReads=[];
const call=async(name,args={})=>{
 const scopeCheck=await fetch('http://127.0.0.1:8875/health',{headers,signal:AbortSignal.timeout(5000)}).then(r=>r.json());
 if(!scopeCheck.bitwigConnected||!scopeCheck.buildMatches||scopeCheck.state?.buildId!==host.state.buildId||scopeCheck.state?.extensionInstanceId!==host.state.extensionInstanceId||scopeCheck.state?.projectName!=='New 1')throw Error('Aktuelle Instanz vor Tool-Aufruf verändert.');
 if(journal?.projectRootId){const rootCheck=(await client.callTool({name:'bitwig_api_read',arguments:{path:'project.getRootTrackGroup.channelId'}})).structuredContent;if(!rootCheck?.verified||rootCheck.value!==journal.projectRootId)throw Error('Projekt-Root vor Tool-Aufruf verändert.');}
 for(let attempt=0;attempt<10;attempt++){
  ownCallPending=true;
  const r=await client.callTool({name,arguments:args});
  ownCallPending=false;
  const result=r.structuredContent||JSON.parse(r.content[0].text);
  if(name!=='bitwig_list_tracks'||result.error?.code!=='SNAPSHOT_INCOMPLETE'||attempt===9)return result;
  transientInventoryReads.push({timestamp:new Date().toISOString(),code:result.error.code,requestId:result.requestId,readOnly:true});
  await new Promise(resolve=>setTimeout(resolve,100));
 }
};
const ok=r=>{if(!r.success)throw new Error('MCP '+(r.error?.code||'UNVERIFIED_RESULT'));return r;};
let journal;
const save=()=>{journal.transientInventoryReads=[...(journal.transientInventoryReads||[]),...transientInventoryReads.splice(0)];return writeFile(journalPath,JSON.stringify(journal,null,2)+'\n');};
try{
 await client.connect(transport);
 const mode=process.argv[2];
 const rootRead=ok(await call('bitwig_api_read',{path:'project.getRootTrackGroup.channelId'}));
 if(release.buildId!=='bed8f2faf3eb83465ecfc5c27efe7b1dbf8cb62de36f31bd56f815d875b4126a')throw Error('Dieser konkrete Prüflauf gehört ausschließlich zum bed8-Build.');
 if(mode==='create'||mode==='resume-create'){
 if(mode==='create'){
  if(await readFile(journalPath,'utf8').catch(()=>null))throw new Error('Vorhandenes Journal zuerst prüfen.');
  const project=ok(await call('bitwig_api_read',{path:'application.projectName'}));if(project.value!=='New 1')throw new Error('Falsches Testprojekt.');
  const tracks=ok(await call('bitwig_list_tracks'));if(tracks.tracks.some(t=>['Kick','Bass'].includes(t.name)))throw new Error('Testnamen bereits vorhanden.');
  const transport=ok(await call('bitwig_transport',{action:'get'}));if(transport.data['transport.isPlaying'].value||transport.data['transport.isArrangerRecordEnabled'].value||transport.data['transport.isArrangerAutomationWriteEnabled'].value||ok(await call('bitwig_api_read',{path:'transport.isClipLauncherAutomationWriteEnabled'})).value)throw new Error('Transportzustand ungeeignet.');
  journal={timestamp:new Date().toISOString(),project:project.value,buildId:host.state.buildId,extensionInstanceId:host.state.extensionInstanceId,baseline:tracks,transport:transport.data,projectRootId:rootRead.value,selection:ok(await call('bitwig_get_track_selection')),owned:[],checks:[]};await save();
 }else journal=JSON.parse(await readFile(journalPath,'utf8'));
 if(host.state.buildId!==journal.buildId||host.state.extensionInstanceId!==journal.extensionInstanceId)throw new Error('Host-Instanz seit Baseline verändert.');
  for(const [name,method,type]of[['Kick','createAudioTrack','Audio'],['Bass','createInstrumentTrack','Instrument']]){
   if(journal.owned.some(t=>t.name===name))continue;
   const pending=journal.checks.find(c=>c.name===name&&c.command.executed);
   const before=ok(await call('bitwig_list_tracks'));const inspect=ok(await call('bitwig_api_inspect',{path:'application'}));
   let command;
   if(pending)command=pending.command;
   else{
   command=await call('bitwig_api_invoke',{path:'application',method,args:[-1],context:inspect.data.context,confirm:true,preconditions:[{path:'application.projectName',value:'New 1'},{path:'tracks.itemCount',value:before.bankItemCount}]});
   journal.checks.push({name,command});await save();if(!command.executed)throw new Error(JSON.stringify(command));
   }
   const previous=pending?{tracks:[...journal.baseline.tracks,...journal.owned],count:journal.baseline.count+journal.owned.length}:before;
   let after,added;
   for(let attempt=0;attempt<30;attempt++){after=ok(await call('bitwig_list_tracks'));added=after.tracks.filter(t=>!previous.tracks.some(b=>b.id===t.id));if(added.length===1&&added[0].type===type&&after.count===previous.count+1)break;await new Promise(r=>setTimeout(r,100));}
   if(added.length!==1||added[0].type!==type||after.count!==previous.count+1)throw new Error('Neuanlage nicht eindeutig verifiziert.');
   const owned={id:added[0].id,name,type};journal.owned.push(owned);await save();
   for(const [property,value]of[['name',name],['mute',true],['arm',false]])ok(await call('bitwig_set_track_property',{track:{id:owned.id},property,value}));
   const actual=ok(await call('bitwig_get_track',{track:{id:owned.id}}));if(actual.track.name!==name||actual.track.mute!==true||actual.track.arm!==false)throw new Error('Track-Schutz nicht bestätigt.');
   console.log(JSON.stringify({name,id:owned.id,created:true,muted:true,unarmed:true}));
  }
 } else {
  journal=JSON.parse(await readFile(journalPath,'utf8'));
  if(host.state.buildId!==journal.buildId||host.state.extensionInstanceId!==journal.extensionInstanceId)throw new Error('Host-Instanz seit Baseline verändert.');
  if(ok(await call('bitwig_api_read',{path:'application.projectName'})).value!==journal.project)throw new Error('Projekt gewechselt.');
  if(rootRead.value!==journal.projectRootId)throw Error('Projekt-Root seit Baseline verändert.');
  if(mode==='load-eq'||mode==='load-compressor'){
   const track={id:journal.owned.find(t=>t.name==='Kick').id},wanted=mode==='load-eq'?'EQ+':'Compressor+';
   const chain=ok(await call('bitwig_list_devices',{track}));
   if(chain.devices.some(d=>d.name===wanted))throw Error('Bereits geladenes Device nicht erneut einfügen.');
   if(ok(await call('bitwig_api_read',{path:'popupBrowser.exists'})).value){
    if(!journal.browserOwned||journal.browserOpen?.wanted!==wanted||journal.browserOpen?.trackId!==track.id||ok(await call('bitwig_api_read',{path:'cursorTrack.channelId'})).value!==track.id)throw Error('Vorhandenen fremden Browser nicht übernehmen.');
   }else{const opened=await call('bitwig_browser_open',{track});journal.browserOpen={wanted,trackId:track.id,result:opened};await save();ok(opened);journal.browserOwned=true;await save();}
   const exact=[];journal.browserSearchPages=[];
   for(let offset=0;offset<1024;offset+=128){const found=ok(await call('bitwig_browser_search',{query:wanted,offset,limit:128}));journal.browserSearchPages.push({offset,totalEntries:found.totalEntries,results:found.results});await save();exact.push(...found.results.filter(e=>e.name===wanted));if(offset+128>=found.totalEntries)break;}
   if(exact.length!==1)throw Error('Browser-Ergebnis nicht eindeutig.');
   const loaded=await call('bitwig_browser_load',{index:exact[0].index,resultName:exact[0].name,expectedDeviceName:wanted,confirm:true});
   journal.deviceLoads=[...(journal.deviceLoads||[]),{wanted,found:exact[0],loaded}];journal.browserOwned=ok(await call('bitwig_api_read',{path:'popupBrowser.exists'})).value;await save();ok(loaded);
   const actual=ok(await call('bitwig_list_devices',{track}));if(actual.devices.filter(d=>d.name===wanted).length!==1)throw Error('Device-Name nicht unabhängig bestätigt.');
   console.log(JSON.stringify({device:wanted,success:loaded.success,verified:loaded.verified,independentChainRead:true}));
  } else if(mode==='probe'){
   const kick={id:journal.owned.find(t=>t.name==='Kick').id};
   for(const [name,args]of[['bitwig_get_track',{track:kick}],['bitwig_list_devices',{track:kick}],['bitwig_browser_open',{track:kick}],['bitwig_browser_search',{query:'EQ',limit:1024}]])console.log(JSON.stringify({tool:name,result:await call(name,args)},null,2));
  } else if(mode==='eq'){
   const track={id:journal.owned.find(t=>t.name==='Kick').id},device={name:'EQ+'};
   const read=async id=>ok(await call('bitwig_get_parameter',{track,device,parameter:{id}})).parameter;
   const before=await read('CONTENTS/TYPE1');let type=before;const probes=[];
   if(!/low.?cut|high.?pass/i.test(type.display)){
    const set=await call('bitwig_set_parameter',{track,device,parameter:{id:'CONTENTS/TYPE1'},value:1/14});
    type=await read('CONTENTS/TYPE1');probes.push({set,normalized:type.normalized,display:type.display});journal.eqType={before,probes,actual:type};await save();ok(set);
   }
   const enableBefore=await read('CONTENTS/ENABLE1');
   if(!/^on$/i.test(enableBefore.display))ok(await call('bitwig_set_parameter',{track,device,parameter:{id:'CONTENTS/ENABLE1'},value:1}));
   if(!/^on$/i.test((await read('CONTENTS/ENABLE1')).display))throw Error('EQ-Band nicht aktiv bestätigt.');
   journal.eqType={before,probes,actual:type};await save();console.log(JSON.stringify(journal.eqType,null,2));
   if(!/low.?cut|high.?pass/i.test(type.display))throw new Error('Kein belegter Low-Cut-Typ gefunden.');
   const prior=await read('CONTENTS/FREQ1');const set=await call('bitwig_set_parameter',{track,device,parameter:{id:'CONTENTS/FREQ1'},value:'30 Hz',resolveNatural:true,confirm:true});const actual=await read('CONTENTS/FREQ1');
   journal.eq={prior,set,actual,type,enabled:await read('CONTENTS/ENABLE1')};await save();console.log(JSON.stringify(journal.eq,null,2));ok(set);
   const volumeBefore=ok(await call('bitwig_get_track',{track})).track;
   const volumeSet=await call('bitwig_set_track_property',{track,property:'volume',value:'-1 dB',relative:true,resolveNatural:true,confirm:true});const volumeActual=ok(await call('bitwig_get_track',{track})).track;
   journal.volume={before:volumeBefore.volumeDisplay,set:volumeSet,actual:volumeActual.volumeDisplay};await save();console.log(JSON.stringify(journal.volume,null,2));ok(volumeSet);
  } else if(mode==='compressor'){
   const track={id:journal.owned.find(t=>t.name==='Kick').id},device={name:'Compressor+'};journal.compressor=[];
   for(const [id,value]of[['CONTENTS/THRESHOLD','-12 dB'],['CONTENTS/RATIO','4:1']]){
    const parameter={id},prior=ok(await call('bitwig_get_parameter',{track,device,parameter})).parameter;
    if(id==='CONTENTS/THRESHOLD')ok(await call('bitwig_set_parameter',{track,device,parameter,value:'-18 dB',resolveNatural:true,confirm:true}));
    const set=await call('bitwig_set_parameter',{track,device,parameter,value,resolveNatural:true,confirm:true,ratioDisplayConvention:'output:input'});
    const actual=ok(await call('bitwig_get_parameter',{track,device,parameter})).parameter;journal.compressor.push({id,prior,set,actual});await save();console.log(JSON.stringify(journal.compressor.at(-1),null,2));ok(set);
   }
  } else if(mode==='clip'){
   const track={id:journal.owned.find(t=>t.name==='Bass').id};
   if(journal.transport['transport.timeSignature.numerator'].value!==4||journal.transport['transport.timeSignature.denominator'].value!==4)throw new Error('4/4 erforderlich.');
   const slots=ok(await call('bitwig_list_clips',{track}));if(slots.items[0].hasContent&&!journal.clip)throw new Error('Unerwarteter Inhalt im Testslot.');
   if(!slots.items[0].hasContent){journal.clip={create:await call('bitwig_create_note_clip',{track,sceneIndex:0,lengthBeats:16,confirm:true})};await save();console.log(JSON.stringify(journal.clip,null,2));ok(journal.clip.create);}
   const binding=ok(await call('bitwig_bind_note_clip',{track,sceneIndex:0}));
   const before=ok(await call('bitwig_get_notes'));
   if(before.data.notes.length===0){const notes=Array.from({length:64},(_,step)=>({channel:0,step,pitch:36,velocity:100,duration:0.2}));journal.clip.write=await call('bitwig_set_notes',{context:binding.context,confirm:true,notes});await save();console.log(JSON.stringify({write:journal.clip.write.success,verified:journal.clip.write.verified,notes:journal.clip.write.notes?.length,error:journal.clip.write.error}));ok(journal.clip.write);}
   journal.clip.read=ok(await call('bitwig_get_notes'));journal.clip.loopLength=ok(await call('bitwig_api_read',{path:'clip.getLoopLength'}));await save();console.log(JSON.stringify({read:journal.clip.read.success,data:journal.clip.read.data,loopLength:journal.clip.loopLength.value}));
  } else if(mode==='transport'){
   const position=journal.transport['transport.playPosition'].value;
   const playing=ok(await call('bitwig_api_read',{path:'transport.isPlaying'}));if(playing.value)throw new Error('Transport unerwartet aktiv.');
   journal.playback={before:position};await save();
   try{
    journal.playback.set=await call('bitwig_transport',{action:'position',value:128});await save();ok(journal.playback.set);
    journal.playback.position=ok(await call('bitwig_api_read',{path:'transport.playPosition'}));if(journal.playback.position.value!==128)throw new Error('Takt 33 nicht bestätigt.');
    journal.playback.play=await call('bitwig_transport',{action:'play'});await save();ok(journal.playback.play);
    journal.playback.actualPlaying=ok(await call('bitwig_api_read',{path:'transport.isPlaying'}));
    journal.playback.actualPosition=ok(await call('bitwig_api_read',{path:'transport.playPosition'}));
    if(!journal.playback.actualPlaying.value||journal.playback.actualPosition.value<128)throw new Error('Start nicht unabhängig bestätigt.');
   }finally{
    journal.playback.stop=await call('bitwig_transport',{action:'stop'});await save();ok(journal.playback.stop);
    journal.playback.restore=await call('bitwig_transport',{action:'position',value:position});await save();ok(journal.playback.restore);
    journal.playback.restoredPosition=ok(await call('bitwig_api_read',{path:'transport.playPosition'}));journal.playback.restoredPlaying=ok(await call('bitwig_api_read',{path:'transport.isPlaying'}));await save();
   }
   console.log(JSON.stringify(journal.playback,null,2));
  } else if(mode==='launcher'){
   const track={id:journal.owned.find(t=>t.name==='Bass').id};
   const flags=['isPlaying','isPlaybackQueued','isRecording','isRecordingQueued','isStopQueued'];
   const before=ok(await call('bitwig_get_scene_playback'));
   if(before.playback.isPlaying||Object.values(before.clips).flat().some(slot=>flags.some(key=>slot[key])))throw Error('Launcherbaseline nicht vollständig inaktiv.');
   const slot=before.clips[track.id]?.[0];if(!slot?.hasContent)throw Error('Eigenes Bass-Testclip fehlt.');
   const position=ok(await call('bitwig_api_read',{path:'transport.playPosition'})).value;
   journal.launcher={before,position};await save();
   try{
    journal.launcher.launch=await call('bitwig_launch_clip',{track,sceneIndex:0});await save();ok(journal.launcher.launch);
    journal.launcher.actual=ok(await call('bitwig_get_scene_playback'));await save();
    if(!journal.launcher.actual.clips[track.id][0].isPlaying)throw Error('Eigenes Clip nicht unabhängig als spielend bestätigt.');
    for(const original of journal.baseline.tracks)if(journal.launcher.actual.clips[original.id].some(s=>flags.some(key=>s[key])))throw Error('Ursprünglicher Launchertrack unerwartet aktiv.');
   }finally{
    const actual=ok(await call('bitwig_get_scene_playback'));
    if(actual.clips[track.id]?.[0].isPlaying){journal.launcher.stop=await call('bitwig_control_clip',{track,sceneIndex:0,action:'stop',expectedName:slot.name,confirm:true});await save();ok(journal.launcher.stop);}
    if(ok(await call('bitwig_api_read',{path:'transport.isPlaying'})).value){journal.launcher.transportStop=await call('bitwig_transport',{action:'stop'});await save();ok(journal.launcher.transportStop);}
    journal.launcher.restore=await call('bitwig_transport',{action:'position',value:position});await save();ok(journal.launcher.restore);
    journal.launcher.final=ok(await call('bitwig_get_scene_playback'));journal.launcher.finalPosition=ok(await call('bitwig_api_read',{path:'transport.playPosition'})).value;await save();
   }
   if(journal.launcher.finalPosition!==position||journal.launcher.final.playback.isPlaying||Object.values(journal.launcher.final.clips).flat().some(s=>flags.some(key=>s[key])))throw Error('Launcher-/Transportbaseline nicht bestätigt.');
   console.log(JSON.stringify({ownClipLaunchVerified:true,ownClipStopVerified:true,transportStopped:true,positionRestored:position}));
  } else if(mode==='validate'){
   const track={id:journal.owned.find(t=>t.name==='Kick').id};journal.finalRead={};
   const health=await fetch('http://127.0.0.1:8875/health').then(r=>r.json());
   if(!health.bitwigConnected||!health.buildMatches)throw new Error('Host-Build nicht bestätigt.');
   journal.finalRead.buildId=health.state.buildId;
   for(const [key,device,id]of[['eqFrequency','EQ+','CONTENTS/FREQ1'],['eqType','EQ+','CONTENTS/TYPE1'],['eqEnable','EQ+','CONTENTS/ENABLE1'],['threshold','Compressor+','CONTENTS/THRESHOLD'],['ratio','Compressor+','CONTENTS/RATIO']])journal.finalRead[key]=ok(await call('bitwig_get_parameter',{track,device:{name:device},parameter:{id}})).parameter;
   journal.finalRead.devices=ok(await call('bitwig_list_devices',{track})).devices;
   journal.finalRead.volume=ok(await call('bitwig_get_track',{track})).track.volumeDisplay;
   const bass={id:journal.owned.find(t=>t.name==='Bass').id};ok(await call('bitwig_bind_note_clip',{track:bass,sceneIndex:0}));
   journal.finalRead.notes=ok(await call('bitwig_get_notes')).data;
   journal.finalRead.length=ok(await call('bitwig_api_read',{path:'clip.getLoopLength'})).value;
   journal.finalRead.localRasterPatternVerified=journal.finalRead.notes.coordinates==='current_cursor_grid'&&journal.finalRead.notes.matchingReadPasses===2&&journal.finalRead.notes.notes.length===64&&journal.finalRead.notes.notes.every((n,i)=>n.channel===0&&n.step===i&&n.pitch===36&&Math.abs(n.duration-0.2)<1e-6&&Math.abs(n.velocity-100/127)<1e-6);
   journal.finalRead.absolutePatternTimeVerified=false;
   journal.finalRead.patternVerified=false; // API25 has no actual step-size/absolute-grid-offset getter.
   await save();console.log(JSON.stringify({...journal.finalRead,notes:{count:journal.finalRead.notes.notes.length,stepBeats:journal.finalRead.notes.stepBeats}},null,2));
  } else if(mode==='cleanup'){
   if(ok(await call('bitwig_api_read',{path:'transport.isPlaying'})).value)throw new Error('Transport muss stehen.');
   const browser=ok(await call('bitwig_api_read',{path:'popupBrowser.exists'}));if(browser.value){if(!journal.browserOwned)throw Error('Fremden Browser nicht schließen.');ok(await call('bitwig_api_invoke',{path:'popupBrowser',method:'cancel',confirm:true,verifyPath:'popupBrowser.exists',expected:false}));journal.browserOwned=false;await save();}
   journal.cleanup=[];
   for(const own of [...journal.owned].reverse()){
    const current=ok(await call('bitwig_list_tracks'));if(!current.tracks.some(t=>t.id===own.id)){journal.cleanup.push({name:own.name,absent:true});continue;}
    const target=ok(await call('bitwig_get_track',{track:{id:own.id}})).track;if(target.name!==own.name||target.type!==own.type||!target.mute)throw new Error('Eigenes Bereinigungsziel verändert.');
    const inspect=ok(await call('bitwig_api_inspect',{path:target.handle}));
    const command=await call('bitwig_api_invoke',{path:target.handle,method:'deleteObject',confirm:true,context:inspect.data.context,preconditions:[{path:'application.projectName',value:journal.project},{path:target.handle+'.channelId',value:own.id},{path:target.handle+'.name',value:own.name},{path:target.handle+'.exists',value:true}]});
    journal.cleanup.push({name:own.name,command});await save();if(!command.executed)throw new Error(JSON.stringify(command));
    let read;for(let attempt=0;attempt<30;attempt++){read=ok(await call('bitwig_list_tracks'));if(!read.tracks.some(t=>t.id===own.id))break;await new Promise(r=>setTimeout(r,100));}
    journal.cleanup.at(-1).absent=!read.tracks.some(t=>t.id===own.id);await save();if(!journal.cleanup.at(-1).absent)throw new Error('Löschung nicht bestätigt.');
   }
   for(const original of journal.baseline.tracks){const current=ok(await call('bitwig_get_track',{track:{id:original.id}})).track;if(current.arm!==original.arm){if(current.arm!==false||original.arm!==true)throw new Error('Unerwartete Aufnahmebereitschaft; nicht überschreiben.');ok(await call('bitwig_set_track_property',{track:{id:original.id},property:'arm',value:original.arm}));}}
   let selected=ok(await call('bitwig_get_track_selection'));
   for(const [mode,key]of[['editor','editorTrackIds'],['mixer','mixerTrackIds']]){
    const expected=journal.selection[key];if(JSON.stringify(selected[key])===JSON.stringify(expected))continue;
    if(expected.length!==1||selected[key].length>1)throw Error('Mehrfachauswahl nicht blind überschreiben.');
    const original=[...journal.baseline.tracks,journal.baseline.master].find(t=>t.id===expected[0]);if(!original)throw Error('Ursprüngliches Auswahlziel unbekannt.');
    journal.selectionRestore=[...(journal.selectionRestore||[]),await call('bitwig_select_track',{track:{id:original.id},expectedName:original.name,mode,confirm:true})];await save();ok(journal.selectionRestore.at(-1));selected=ok(await call('bitwig_get_track_selection'));
   }
   journal.selectionRestored=selected.primaryTrackId===journal.selection.primaryTrackId&&JSON.stringify(selected.editorTrackIds)===JSON.stringify(journal.selection.editorTrackIds)&&JSON.stringify(selected.mixerTrackIds)===JSON.stringify(journal.selection.mixerTrackIds);
   if(!journal.selectionRestored)throw Error('Auswahlbaseline nicht bestätigt.');
   const final=ok(await call('bitwig_list_tracks'));
   const props=['id','name','type','volume','pan','mute','solo','arm'];const simplify=t=>Object.fromEntries(props.map(p=>[p,t[p]]));
   journal.restored=final.count===journal.baseline.count&&JSON.stringify(final.tracks.map(simplify))===JSON.stringify(journal.baseline.tracks.map(simplify))&&JSON.stringify(simplify(final.master))===JSON.stringify(simplify(journal.baseline.master));await save();console.log(JSON.stringify({cleanup:journal.cleanup,originalTracksRestored:journal.restored},null,2));if(!journal.restored)throw new Error('Baseline-Vergleich abweichend.');
  } else throw new Error('Unbekannte Stage.');
 }
 if(journal){journal.completedStages=[...(journal.completedStages||[]),mode];await save();}
}catch(error){if(journal){journal.stageError={timestamp:new Date().toISOString(),stage:process.argv[2],type:error.constructor.name,detail:error.message.slice(0,1200)};await save();}throw error;}finally{try{if(!ownCallPending&&transport.sessionId)await transport.terminateSession();}finally{await client.close();}}

