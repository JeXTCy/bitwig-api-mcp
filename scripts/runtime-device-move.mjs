import {Client} from '@modelcontextprotocol/sdk/client/index.js';import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {readFile,writeFile} from 'node:fs/promises';
const file=new URL('../logs/device-move-journal.json',import.meta.url);let journal=JSON.parse(await readFile(file,'utf8').catch(()=> 'null'));
const client=new Client({name:'owned-device-move',version:'0.1.0'}),save=()=>writeFile(file,JSON.stringify(journal,null,2)+'\n');
const call=async(name,args={})=>{const r=await client.callTool({name,arguments:args});return r.structuredContent||JSON.parse(r.content[0].text);},ok=r=>{if(!r.success)throw new Error(JSON.stringify(r));return r;};
async function recorded(name,args){const action={name,args,submittedAt:new Date().toISOString(),result:null};journal.actions.push(action);await save();action.result=await call(name,args);await save();return action.result;}
async function stage(name){if(journal.stages[name])throw new Error('Gestartete Stage nicht blind wiederholen: '+name);journal.stages[name]={startedAt:new Date().toISOString(),buildId:(await fetch('http://127.0.0.1:8875/health').then(r=>r.json())).state?.buildId};await save();}
const rootDestination=(track,index)=>({track,parentRoute:[],index}),rootRoute=d=>[{index:d.index,name:d.name,type:d.type}],names=r=>r.devices.map(d=>d.name).join('|');
const list=async track=>ok(await call('bitwig_list_devices',{track})),tree=async track=>ok(await call('bitwig_list_device_tree',{track,includeParameters:true}));
const values=ps=>ps.map(p=>[p.id,p.normalized]).sort((a,b)=>a[0].localeCompare(b[0]));
async function params(track,index){return ok(await call('bitwig_list_device_parameters',{track,device:{index,name:'EQ+'}})).parameters;}
async function load(track,name){ok(await call('bitwig_browser_open',{track}));let found;for(let i=0;i<5;i++){const results=ok(await call('bitwig_browser_search',{query:name,limit:128}));found=results.results.filter(r=>r.name===name);if(found.length===1)break;await new Promise(r=>setTimeout(r,150));}if(found?.length!==1)throw new Error('Browser-Ziel uneindeutig.');return ok(await recorded('bitwig_browser_load',{index:found[0].index,resultName:name,expectedDeviceName:name,confirm:true}));}
async function move(track,route,destination,extra={}){return recorded('bitwig_move_device',{track,route,destination,confirm:true,...extra});}
try{
 await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp')));
 if((await call('bitwig_api_read',{path:'application.projectName'})).value!=='New 1'||(await call('bitwig_api_read',{path:'transport.isPlaying'})).value!==false)throw new Error('Nur freigegebenes New 1, Transport gestoppt.');
 const name=process.argv[2],stageLabel=process.argv[3]||name;
 if(name==='state'){
  const kick={id:journal.created[0].id};const current=await tree(kick);console.log(JSON.stringify({root:await list(kick),tree:current.tree.map(d=>({name:d.name,route:d.route,containers:d.containers,children:d.children.map(c=>({name:c.name,route:c.route,gain:c.parameters?.find(p=>p.id==='CONTENTS/GAIN1')?.normalized}))}))},null,2));
  for(const path of ['moveReference.name','moveReference.exists','moveReference.isPinned','moveReference.channel.channelId','moveOrigin.devices.itemCount','moveTarget.owner.name','moveTarget.owner.position','moveTarget.owner.isPinned','moveTarget.owner.channel.channelId','moveTarget.layers.0.channelId','moveTarget.layers.0.devices.itemCount','moveReference.equals.moveTarget.layers.0.devices.0'])console.log(JSON.stringify({path,result:await call('bitwig_api_read',{path})}));
 }else if(name==='restore-layer-root'){
  await stage(stageLabel);const kick={id:journal.created[0].id},current=await tree(kick),fx=current.tree.find(d=>d.name==='FX Layer');
  if(current.rootCount!==3||fx.children.length!==1||fx.children[0].name!=='EQ+')throw new Error('Gelesene Layer-Quelle nicht exakt bestätigt.');
  ok(await move(kick,fx.children[0].route,rootDestination(kick,0)));if(names(await list(kick))!=='EQ+|Tool|FX Layer|Reverb')throw new Error('Root-Restore nicht bestätigt.');console.log(JSON.stringify({restored:true}));
 }else if(name==='diagnose-nested'){
  const kick={id:journal.created[0].id},current=await tree(kick),fx=current.tree.find(d=>d.name==='FX Layer');
  console.log(JSON.stringify(await move(kick,current.tree[0].route,{track:kick,parentRoute:fx.route,container:fx.containers.find(c=>c.kind==='layer'),index:0},{dryRun:true}),null,2));
 }else
 if(name==='create'){
  if(journal)throw new Error('Vorhandenes Journal zuerst prüfen.');const before=ok(await call('bitwig_list_tracks'));if(before.tracks.some(t=>['Kick','Bass'].includes(t.name)))throw new Error('Testnamen belegt.');journal={timestamp:new Date().toISOString(),before,created:[],actions:[],stages:{},checks:{}};await save();await stage(name);
  for(const trackName of ['Kick','Bass']){const created=ok(await recorded('bitwig_create_track',{type:'audio',name:trackName,confirm:true}));journal.created.push(created.track);await save();for(const [property,value]of [['mute',true],['arm',false]])ok(await call('bitwig_set_track_property',{track:{id:created.track.id},property,value}));}
  const kick={id:journal.created[0].id},bass={id:journal.created[1].id};for(const device of ['EQ+','Tool','FX Layer','Reverb'])await load(kick,device);await load(bass,'Tool');
  ok(await call('bitwig_set_parameter',{track:kick,device:{index:0,name:'EQ+'},parameter:{id:'CONTENTS/GAIN1'},value:0.68}));journal.eqBefore=await params(kick,0);journal.checks.fixtures=names(await list(kick))==='EQ+|Tool|FX Layer|Reverb'&&names(await list(bass))==='Tool';await save();console.log(JSON.stringify({fixtures:journal.checks.fixtures}));
 }else if(['root','root-retry'].includes(name)){
  await stage(stageLabel);const kick={id:journal.created[0].id},route=[{index:0,name:'EQ+',type:'audio-effect'}];
  if(names(await list(kick))!=='EQ+|Tool|FX Layer|Reverb')throw new Error('Root-Ausgangsfolge nicht bestätigt.');journal.eqBefore=await params(kick,0);await save();
  const dry=ok(await move(kick,route,rootDestination(kick,4),{dryRun:true}));journal.checks.dryRun=dry.executed===false&&names(await list(kick))==='EQ+|Tool|FX Layer|Reverb';
  const stale=await move(kick,[{index:0,name:'Wrong',type:'audio-effect'}],rootDestination(kick,4));journal.checks.staleSource=stale.executed===false&&stale.error?.code==='STALE_TARGET';
  const fx= (await tree(kick)).tree.find(d=>d.name==='FX Layer'),container=fx.containers.find(c=>c.kind==='layer');const cycle=await move(kick,fx.route,{track:kick,parentRoute:fx.route,container,index:0});journal.checks.cycle=cycle.executed===false&&cycle.error?.code==='CYCLIC_DEVICE_MOVE';await save();
  const moved=ok(await move(kick,route,rootDestination(kick,4)));journal.checks.rootRight=moved.verified&&moved.resultIndex===3&&names(await list(kick))==='Tool|FX Layer|Reverb|EQ+';journal.checks.rootParameterPreserved=JSON.stringify(values(journal.eqBefore))===JSON.stringify(values(await params(kick,3)));await save();
  const restored=ok(await move(kick,[{index:3,name:'EQ+',type:'audio-effect'}],rootDestination(kick,0)));journal.checks.rootLeft=restored.verified&&names(await list(kick))==='EQ+|Tool|FX Layer|Reverb';
  const noOp=ok(await move(kick,route,rootDestination(kick,1)));journal.checks.noOp=noOp.executed===false&&noOp.verified===true&&names(await list(kick))==='EQ+|Tool|FX Layer|Reverb';await save();console.log(JSON.stringify(journal.checks,null,2));
 }else if(name==='identical'){
  await stage(stageLabel);const kick={id:journal.created[0].id};ok(await recorded('bitwig_duplicate_device',{track:kick,route:[{index:0,name:'EQ+',type:'audio-effect'}],confirm:true}));
  ok(await call('bitwig_set_parameter',{track:kick,device:{index:1,name:'EQ+'},parameter:{id:'CONTENTS/GAIN1'},value:0.75}));
  const moved=ok(await move(kick,[{index:0,name:'EQ+',type:'audio-effect'}],rootDestination(kick,2)));const first=await params(kick,0),second=await params(kick,1);journal.checks.identicalObjectMove=moved.verified&&moved.resultIndex===1&&first.find(p=>p.id==='CONTENTS/GAIN1').normalized===0.75&&second.find(p=>p.id==='CONTENTS/GAIN1').normalized===0.68;await save();
  ok(await move(kick,[{index:1,name:'EQ+',type:'audio-effect'}],rootDestination(kick,0)));ok(await recorded('bitwig_delete_device',{track:kick,route:[{index:1,name:'EQ+',type:'audio-effect'}],confirm:true}));journal.checks.identicalCleanup=names(await list(kick))==='EQ+|Tool|FX Layer|Reverb';await save();console.log(JSON.stringify({identicalObjectMove:journal.checks.identicalObjectMove,identicalCleanup:journal.checks.identicalCleanup}));
 }else if(name==='nested'){
  await stage(stageLabel);const kick={id:journal.created[0].id};let current=await tree(kick),fx=current.tree.find(d=>d.name==='FX Layer'),container=fx.containers.find(c=>c.kind==='layer');
  const moved=ok(await move(kick,current.tree[0].route,{track:kick,parentRoute:fx.route,container,index:0}));current=await tree(kick);fx=current.tree.find(d=>d.name==='FX Layer');journal.checks.rootToLayer=moved.verified&&current.rootCount===3&&fx.children.length===1&&fx.children[0].name==='EQ+';journal.checks.layerParams=JSON.stringify(values(journal.eqBefore))===JSON.stringify(values(fx.children[0].parameters));await save();
  const reverb=current.tree.find(d=>d.name==='Reverb');ok(await move(kick,fx.children[0].route,{track:kick,parentRoute:reverb.route,container:{kind:'slot',name:'Wet FX'},index:0}));current=await tree(kick);const wet=current.tree.find(d=>d.name==='Reverb');journal.checks.layerToSlot=current.tree.find(d=>d.name==='FX Layer').children.length===0&&wet.children.length===1&&wet.children[0].route.at(-1).container.name==='Wet FX';journal.checks.slotParams=JSON.stringify(values(journal.eqBefore))===JSON.stringify(values(wet.children[0].parameters));await save();
  ok(await move(kick,wet.children[0].route,rootDestination(kick,0)));current=await tree(kick);journal.checks.slotToRoot=current.rootCount===4&&current.tree[0].name==='EQ+'&&current.tree.find(d=>d.name==='Reverb').children.length===0;await save();console.log(JSON.stringify(journal.checks,null,2));
 }else if(name==='cross'){
  await stage(stageLabel);const kick={id:journal.created[0].id},bass={id:journal.created[1].id};
  const outward=ok(await move(kick,[{index:0,name:'EQ+',type:'audio-effect'}],rootDestination(bass,1)));journal.checks.crossTrack=outward.verified&&!outward.sameChain&&names(await list(kick))==='Tool|FX Layer|Reverb'&&names(await list(bass))==='Tool|EQ+';journal.checks.crossParams=JSON.stringify(values(journal.eqBefore))===JSON.stringify(values(await params(bass,1)));await save();
  ok(await move(bass,[{index:1,name:'EQ+',type:'audio-effect'}],rootDestination(kick,0)));journal.checks.crossRestore=names(await list(kick))==='EQ+|Tool|FX Layer|Reverb'&&names(await list(bass))==='Tool';await save();
  ok(await move(bass,[{index:0,name:'Tool',type:'audio-effect'}],rootDestination(kick,4)));journal.checks.emptySource=names(await list(bass))===''&&names(await list(kick))==='EQ+|Tool|FX Layer|Reverb|Tool';await save();
  ok(await move(kick,[{index:4,name:'Tool',type:'audio-effect'}],rootDestination(bass,0)));journal.checks.emptyDestination=names(await list(bass))==='Tool'&&names(await list(kick))==='EQ+|Tool|FX Layer|Reverb';await save();console.log(JSON.stringify(journal.checks,null,2));
 }else if(name==='paging'){
  await stage(stageLabel);const kick={id:journal.created[0].id};let actual=await list(kick);while(actual.count<18){ok(await recorded('bitwig_duplicate_device',{track:kick,route:[{index:1,name:'Tool',type:'audio-effect'}],confirm:true}));actual=await list(kick);}
  const last=actual.devices.at(-1);ok(await move(kick,rootRoute(last),rootDestination(kick,0)));const after=await list(kick);journal.checks.pagingLeft=after.count===18&&after.devices[0].name===last.name&&after.devices.slice(1).map(d=>d.name).join('|')===actual.devices.slice(0,-1).map(d=>d.name).join('|');await save();
  ok(await move(kick,rootRoute(after.devices[0]),rootDestination(kick,18)));journal.checks.pagingRight=names(await list(kick))===names(actual);await save();console.log(JSON.stringify({pagingLeft:journal.checks.pagingLeft,pagingRight:journal.checks.pagingRight}));
 }else if(name==='cleanup'){
  await stage(stageLabel);for(const created of journal.created)ok(await recorded('bitwig_delete_track',{trackId:created.id,expectedName:created.name,confirm:true}));
  for(const before of journal.before.tracks){const actual=ok(await call('bitwig_get_track',{track:{id:before.id}})).track;if(actual.arm!==before.arm){if(actual.arm!==false||before.arm!==true)throw new Error('Unerwartete Arm-Differenz.');ok(await call('bitwig_set_track_property',{track:{id:before.id},property:'arm',value:true}));}}
  const after=ok(await call('bitwig_list_tracks')),compact=t=>Object.fromEntries(['id','name','type','volume','pan','mute','solo','arm'].map(k=>[k,t[k]]));journal.checks.cleanup=!after.tracks.some(t=>journal.created.some(c=>c.id===t.id))&&JSON.stringify(after.tracks.map(compact))===JSON.stringify(journal.before.tracks.map(compact))&&JSON.stringify(compact(after.master))===JSON.stringify(compact(journal.before.master));await save();console.log(JSON.stringify({cleanup:journal.checks.cleanup}));
 }else throw new Error('Unbekannte Stage.');
 if(!['diagnose-nested','state'].includes(name)){journal.stages[stageLabel].completedAt=new Date().toISOString();journal.verifiedStages||={};journal.verifiedStages[name]=stageLabel;await save();}
}finally{await client.close();}
