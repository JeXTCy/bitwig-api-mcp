import {Client} from '@modelcontextprotocol/sdk/client/index.js';import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {readFile,writeFile} from 'node:fs/promises';import {equivalentContent} from '../src/tracks.mjs';
const file=new URL('../logs/track-copy-journal.json',import.meta.url);let journal=JSON.parse(await readFile(file,'utf8').catch(()=>'null'));
const client=new Client({name:'owned-track-copy',version:'0.1.0'}),save=()=>writeFile(file,JSON.stringify(journal,null,2)+'\n');
const call=async(name,args={})=>{const r=await client.callTool({name,arguments:args},undefined,{timeout:180000});return r.structuredContent||JSON.parse(r.content[0].text);},ok=r=>{if(!r.success)throw new Error(JSON.stringify(r));return r;};
async function recorded(name,args){const action={name,args,submittedAt:new Date().toISOString(),result:null};journal.actions.push(action);await save();action.result=await call(name,args);await save();return action.result;}
async function stage(name){if(journal.stages[name])throw new Error('Begonnene Stage nicht blind wiederholen: '+name);journal.stages[name]={startedAt:new Date().toISOString(),buildId:(await fetch('http://127.0.0.1:8875/health').then(r=>r.json())).state?.buildId};await save();}
async function remember(result){const t=result.track||result.createdTrack;if(t?.id&&!journal.before.tracks.some(b=>b.id===t.id)&&!journal.owned.some(o=>o.id===t.id)){journal.owned.push({id:t.id,name:t.name,type:t.type});await save();}}
async function load(track,name){
 if(process.argv[4]!=='resume-browser')ok(await call('bitwig_browser_open',{track}));
 let found;for(let i=0;i<5;i++){const r=ok(await call('bitwig_browser_search',{query:name,limit:128}));found=r.results.filter(d=>d.name===name);if(found.length===1)break;await new Promise(r=>setTimeout(r,150));}if(found?.length!==1)throw new Error('Browser-Gerät nicht eindeutig.');ok(await recorded('bitwig_browser_load',{index:found[0].index,resultName:name,expectedDeviceName:name,confirm:true}));
}
async function eq(track){const devices=ok(await call('bitwig_list_devices',{track})).devices.filter(d=>d.name==='EQ+');if(devices.length!==1)throw new Error('EQ+-Ziel nicht eindeutig.');return {index:devices[0].index,name:'EQ+'};}
const params=async track=>ok(await call('bitwig_list_device_parameters',{track,device:await eq(track)})).parameters.map(p=>({id:p.id,name:p.name,normalized:p.normalized})).sort((a,b)=>a.id.localeCompare(b.id));
const compact=t=>Object.fromEntries(['id','name','type','volume','pan','mute','solo','arm'].map(k=>[k,t[k]]));
async function deleteOwn(id){const t=ok(await call('bitwig_get_track',{track:{id}})).track;if(!journal.owned.some(o=>o.id===id)||journal.before.tracks.some(b=>b.id===id))throw new Error('Keine eigene Test-ID.');ok(await recorded('bitwig_delete_track',{trackId:id,expectedName:t.name,confirm:true}));}
try{
 await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp')));
 if((await call('bitwig_api_read',{path:'application.projectName'})).value!=='New 1'||(await call('bitwig_api_read',{path:'transport.isPlaying'})).value!==false)throw new Error('Nur New 1 bei gestopptem Transport freigegeben.');
 const phase=process.argv[2],label=process.argv[3]||phase;
 if(phase==='init'){
  if(journal)throw new Error('Vorhandenes Journal erst prüfen.');const before=ok(await call('bitwig_list_tracks'));if(before.tracks.some(t=>['Kick','Bass'].includes(t.name)))throw new Error('Testnamen belegt.');journal={timestamp:new Date().toISOString(),before,owned:[],actions:[],stages:{},checks:{},types:{}};await save();console.log(JSON.stringify({baseline:true}));
 }else if(['audio','instrument','effect'].includes(phase)){
  await stage(label);let created;
  if(process.argv[4]==='resume-pan'){
   const id=journal.types[phase]?.sourceId,actual=ok(await call('bitwig_get_track',{track:{id}})).track,last=journal.actions.at(-1);
   if(phase!=='instrument'||actual.name!=='Kick'||actual.type!=='Instrument'||actual.pan!==0.42||last.name!=='bitwig_set_track_property'||last.args.property!=='pan'||last.result?.executed!==true||last.result?.error?.code!=='READBACK_MISMATCH'||ok(await call('bitwig_list_devices',{track:{id}})).count!==0)throw new Error('Pan-Resume nicht unabhängig bestätigt.');
   journal.checks.delayedPanIndependent=actual.pan===last.args.value;journal.failedAttempts||=[];journal.failedAttempts.push('Instrument-Pan-Setter meldete nach 4 s noch 0.5 und READBACK_MISMATCH, executed=true. Direkter Codex-MCP-Read danach bestätigte 0.42/−16 %. Kein erneuter Pan-Setter oder Track-Create; dieselbe eigene ID nach separater Prüfung fortgesetzt.');created={track:actual};await save();
  }else if(process.argv[4]==='resume-browser'){
   const id=journal.types[phase]?.sourceId,actual=ok(await call('bitwig_get_track',{track:{id}})).track,last=journal.actions.at(-1);
   if(phase!=='instrument'||actual.name!=='Kick'||actual.type!=='Instrument'||actual.pan!==0.42||actual.volume!==0.6||last.name!=='bitwig_set_track_property'||last.args.property!=='volume'||last.result?.verified!==true||ok(await call('bitwig_list_devices',{track:{id}})).count!==0||(await call('bitwig_api_read',{path:'popupBrowser.exists'})).value!==true||(await call('bitwig_api_read',{path:'cursorTrack.channelId'})).value!==id)throw new Error('Browser-Resume nicht unabhängig bestätigt.');
   journal.failedAttempts.push('Instrument-Browser lieferte 36099 ungefilterte Inhalte, Devices-Index 0 mit leerem Content-Type-Namen; EQ+ lag außerhalb der ersten 128 Ergebnisse. Kein Load/Copy erfolgte. Native Tab-Auswahl und dieselbe eigene ID/Sitzung separat geprüft.');created={track:actual};await save();
  }else if(process.argv[4]==='resume-instrument-browser'){
   const id=journal.types[phase]?.sourceId,actual=ok(await call('bitwig_get_track',{track:{id}})).track;
   if(phase!=='instrument'||actual.name!=='Kick'||actual.type!=='Instrument'||actual.pan!==0.42||actual.volume!==0.6||ok(await call('bitwig_list_devices',{track:{id}})).count!==0||(await call('bitwig_api_read',{path:'popupBrowser.exists'})).value!==true||(await call('bitwig_api_read',{path:'cursorTrack.channelId'})).value!==id)throw new Error('Instrument-Browser-Resume nicht bestätigt.');
   const results=ok(await call('bitwig_browser_search',{query:'v0 Kick',limit:128})).results.filter(r=>r.name==='v0 Kick');if(results.length!==1)throw new Error('Native Kick nicht eindeutig.');
   ok(await recorded('bitwig_browser_load',{index:results[0].index,resultName:'v0 Kick',expectedDeviceName:'v0 Kick',confirm:true}));
   journal.failedAttempts.push('Leerer Instrument-Track: Browser-Result-Bank bot trotz Audioeffekt-Filter nur Instrumente an. Eigenes natives v0 Kick aus exakt gelesenem Ergebnis geladen; EQ+ anschließend hinter Instrument eingefügt. selectedContentTypeIndex meldete ohne tatsächliche Ergebnisänderung 0/leer; Tab-Aufrufe kein Erfolgsnachweis.');created={track:actual};await save();
  }else{
   if(ok(await call('bitwig_list_tracks')).tracks.some(t=>['Kick','Bass'].includes(t.name)))throw new Error('Vorherige Test-Tracks noch vorhanden.');
   created=await recorded('bitwig_create_track',{type:phase,name:'Kick',confirm:true});await remember(created);ok(created);journal.types[phase]={sourceId:created.track.id};await save();
  }
  const source={id:created.track.id};
  for(const [property,value]of [['mute',true],['arm',false],['pan',0.42],['volume',0.6]]){const current=ok(await call('bitwig_get_track',{track:source})).track;if(current[property]!==value)ok(await recorded('bitwig_set_track_property',{track:source,property,value}));}
  await load(source,'EQ+');ok(await recorded('bitwig_set_parameter',{track:source,device:await eq(source),parameter:{id:'CONTENTS/GAIN1'},value:0.68}));const sourceParams=await params(source);
  if(phase==='instrument'){
   const empty=ok(await recorded('bitwig_create_note_clip',{track:source,sceneIndex:0,lengthBeats:16,confirm:true}));const binding=ok(await call('bitwig_bind_note_clip',{track:source,sceneIndex:0}));
   ok(await recorded('bitwig_set_notes',{context:binding.context,confirm:true,notes:Array.from({length:64},(_,step)=>({channel:0,step,pitch:36,velocity:100,duration:0.2}))}));journal.types[phase].notesBefore=ok(await call('bitwig_get_notes')).data.notes;journal.checks.sourceNotes=journal.types[phase].notesBefore.length===64&&empty.verified;await save();
  }
  const beforeCopy=ok(await call('bitwig_list_tracks'));
  const dry=ok(await recorded('bitwig_duplicate_track',{track:source,expectedName:'Kick',name:'Bass',confirm:true,dryRun:true}));journal.checks[phase+'DryRun']=dry.executed===false&&ok(await call('bitwig_list_tracks')).count===beforeCopy.count;
  const stale=await recorded('bitwig_duplicate_track',{track:source,expectedName:'Wrong',confirm:true});journal.checks[phase+'Stale']=stale.executed===false&&stale.error?.code==='STALE_TARGET';
  const master=await recorded('bitwig_duplicate_track',{track:{id:beforeCopy.master.id},expectedName:beforeCopy.master.name,confirm:true});journal.checks[phase+'Master']=master.executed===false&&master.error?.code==='MASTER_DUPLICATE_FORBIDDEN';await save();
  const copied=await recorded('bitwig_duplicate_track',{track:source,expectedName:'Kick',name:'Bass',confirm:true});await remember(copied);ok(copied);const target={id:copied.track.id};journal.types[phase].copyId=target.id;
  const actual=ok(await call('bitwig_get_track',{track:target})).track;const afterCopy=ok(await call('bitwig_list_tracks'));journal.checks[phase+'Copy']=copied.verified&&actual.name==='Bass'&&actual.type===created.track.type&&actual.id!==source.id&&afterCopy.count===beforeCopy.count+1;
  journal.checks[phase+'Properties']=Math.abs(actual.volume-0.6)<1e-6&&Math.abs(actual.pan-0.42)<1e-6&&actual.mute===true&&actual.solo===false;
  const targetParams=await params(target);journal.checks[phase+'Parameters']=sourceParams.length===50&&targetParams.length===50&&equivalentContent(sourceParams,targetParams);journal.checks[phase+'SourceUnchanged']=equivalentContent(sourceParams,await params(source));await save();
  if(phase==='instrument'){
   ok(await call('bitwig_bind_note_clip',{track:target,sceneIndex:0}));const copiedNotes=ok(await call('bitwig_get_notes')).data.notes,normalize=ns=>ns.map(n=>Object.fromEntries(['channel','step','pitch','velocity','duration'].map(k=>[k,n[k]])));
   journal.checks.copiedNotes=copiedNotes.length===64&&equivalentContent(normalize(journal.types[phase].notesBefore),normalize(copiedNotes));journal.checks.copiedClipLength=(await call('bitwig_api_read',{path:'clip.getLoopLength'})).value===16;await save();
  }
  await deleteOwn(target.id);await deleteOwn(source.id);journal.checks[phase+'Cleanup']=!ok(await call('bitwig_list_tracks')).tracks.some(t=>[source.id,target.id].includes(t.id));journal.stages[label].completedAt=new Date().toISOString();journal.types[phase].completedStage=label;await save();console.log(JSON.stringify(Object.fromEntries(Object.entries(journal.checks).filter(([k])=>k.startsWith(phase)||['sourceNotes','copiedNotes','copiedClipLength'].includes(k))),null,2));
 }else if(phase==='cleanup'){
  await stage(label);const actual=ok(await call('bitwig_list_tracks'));for(const owned of journal.owned)if(actual.tracks.some(t=>t.id===owned.id))await deleteOwn(owned.id);
  for(const before of journal.before.tracks){const state=ok(await call('bitwig_get_track',{track:{id:before.id}})).track;if(state.arm!==before.arm){if(state.arm!==false||before.arm!==true)throw new Error('Unerwartete Arm-Differenz.');ok(await recorded('bitwig_set_track_property',{track:{id:before.id},property:'arm',value:true}));}}
  const after=ok(await call('bitwig_list_tracks'));journal.checks.cleanup=JSON.stringify(after.tracks.map(compact))===JSON.stringify(journal.before.tracks.map(compact))&&JSON.stringify(compact(after.master))===JSON.stringify(compact(journal.before.master));journal.stages[label].completedAt=new Date().toISOString();journal.finalBaseline=after;await save();console.log(JSON.stringify({cleanup:journal.checks.cleanup}));
 }else throw new Error('Unbekannte Phase.');
}finally{await client.close();}
