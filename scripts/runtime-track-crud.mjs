import {Client} from '@modelcontextprotocol/sdk/client/index.js';import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {readFile,writeFile} from 'node:fs/promises';
const client=new Client({name:'bitwig-owned-track-crud-test',version:'0.1.0'}),logPath=new URL('../logs/track-crud-journal.json',import.meta.url);
const call=async(name,args={})=>{const r=await client.callTool({name,arguments:args});return r.structuredContent||JSON.parse(r.content[0].text);};
const ok=r=>{if(!r.success)throw new Error(JSON.stringify(r));return r;};
const report={timestamp:new Date().toISOString(),status:'INCOMPLETE',checks:{},failures:[]};let before,created;
try{
 await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp')));
 if((await call('bitwig_api_read',{path:'application.projectName'})).value!=='New 1')throw new Error('Testprojekt stimmt nicht.');
 if((await call('bitwig_api_read',{path:'transport.isPlaying'})).value!==false)throw new Error('Transport muss stehen.');
 if(await readFile(logPath,'utf8').catch(()=>null))throw new Error('Vorhandenes Testjournal zuerst prüfen.');
 before=ok(await call('bitwig_list_tracks'));if(before.tracks.some(t=>t.name==='Kick'))throw new Error('Testname belegt.');
 created=await call('bitwig_create_track',{type:'audio',name:'Kick',confirm:true});
 await writeFile(logPath,JSON.stringify({before,created},null,2)+'\n');
 report.checks.createVerified=created.verified===true;report.checks.createIndependentId=created.track?.id&&!before.tracks.some(t=>t.id===created.track.id);ok(created);
 const id=created.track.id;for(const [property,value]of[['mute',true],['arm',false]])ok(await call('bitwig_set_track_property',{track:{id},property,value}));
 const actual=ok(await call('bitwig_get_track',{track:{id}})).track;report.checks.independentTrackRead=actual.id===id&&actual.name==='Kick'&&actual.type==='Audio'&&actual.mute&&actual.arm===false;
 const dry=await call('bitwig_delete_track',{trackId:id,expectedName:'Kick',confirm:true,dryRun:true});report.checks.deleteDryRun=dry.success&&dry.executed===false&&ok(await call('bitwig_list_tracks')).tracks.some(t=>t.id===id);
 const wrong=await call('bitwig_delete_track',{trackId:id,expectedName:'Changed',confirm:true});report.checks.staleNameRejected=wrong.error?.code==='STALE_TARGET';
 const master=await call('bitwig_delete_track',{trackId:before.master.id,expectedName:before.master.name,confirm:true});report.checks.masterRejected=master.error?.code==='MASTER_DELETE_FORBIDDEN';
}catch(e){report.failures.push(e.message);}
finally{
 if(created?.track?.id||created?.createdTrack?.id){
  try{
   const id=created.track?.id||created.createdTrack.id;
   const deleted=await call('bitwig_delete_track',{trackId:id,expectedName:'Kick',confirm:true});report.checks.deleteVerified=deleted.verified===true;
   for(const t of before.tracks){const actual=ok(await call('bitwig_get_track',{track:{id:t.id}})).track;if(actual.arm!==t.arm){if(actual.arm!==false||t.arm!==true)throw new Error('Unerwartete Arm-Änderung.');ok(await call('bitwig_set_track_property',{track:{id:t.id},property:'arm',value:t.arm}));}}
   const after=ok(await call('bitwig_list_tracks'));const props=['id','name','type','volume','pan','mute','solo','arm'];const compact=t=>Object.fromEntries(props.map(p=>[p,t[p]]));
   report.checks.cleanupAndBaseline=after.count===before.count&&!after.tracks.some(t=>t.id===id)&&JSON.stringify(after.tracks.map(compact))===JSON.stringify(before.tracks.map(compact))&&JSON.stringify(compact(after.master))===JSON.stringify(compact(before.master));
  }catch(e){report.failures.push('Bereinigung: '+e.message);}
 }
 await client.close();
 report.status=report.failures.length===0&&Object.values(report.checks).every(Boolean)?'LIVE_TRACK_CRUD_PASS':'INCOMPLETE';
 report.note='Eigener temporärer Kick-Track im freigegebenen Projekt New 1. ID-Differenz und Abwesenheit unabhängig gelesen; ursprüngliche Mixer-/Arm-Werte zurückgelesen. Keine zusätzliche Effect-/Instrument-/Group-Abnahme.';
 await writeFile(new URL('../docs/RUNTIME_TRACK_CRUD.json',import.meta.url),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report,null,2));if(report.status!=='LIVE_TRACK_CRUD_PASS')process.exitCode=1;
}
