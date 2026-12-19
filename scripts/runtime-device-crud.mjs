import {Client} from '@modelcontextprotocol/sdk/client/index.js';import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {readFile,writeFile} from 'node:fs/promises';
const journalPath=new URL('../logs/device-crud-journal.json',import.meta.url);let journal=JSON.parse(await readFile(journalPath,'utf8').catch(()=> 'null'));
const client=new Client({name:'owned-device-crud',version:'0.1.0'}),save=()=>writeFile(journalPath,JSON.stringify(journal,null,2)+'\n');
const call=async(name,arguments_={})=>{const r=await client.callTool({name,arguments:arguments_});if(r.structuredContent)return r.structuredContent;try{return JSON.parse(r.content[0].text);}catch{throw new Error('MCP-Protokollfehler bei '+name);}};
const ok=r=>{if(!r.success)throw new Error(JSON.stringify(r));return r;};
async function loadNative(track,name){
 ok(await call('bitwig_browser_open',{track}));let results;
 for(let i=0;i<5;i++){results=ok(await call('bitwig_browser_search',{query:name,limit:128}));if(results.results.some(r=>r.name===name))break;await new Promise(r=>setTimeout(r,150));}
 const matches=results.results.filter(r=>r.name===name);if(matches.length!==1)throw new Error('Browser-Ziel nicht eindeutig: '+name);
 return ok(await call('bitwig_browser_load',{index:matches[0].index,resultName:name,expectedDeviceName:name,confirm:true}));
}
async function recorded(name,args){journal.actions.push({name,args,submittedAt:new Date().toISOString(),result:null});await save();const entry=journal.actions.at(-1);entry.result=await call(name,args);await save();return entry.result;}
async function loadContainerChild(track,parent,kind){
 ok(await call('bitwig_select_device_route',{track,route:parent.route}));
 let path,guard;
 if(kind==='layer'){path='layers.0.endOfDeviceChainInsertionPoint';const channel=ok(await call('bitwig_api_read',{path:'layers.0.channelId'}));guard={path:'layers.0.channelId',value:channel.value,context:channel.context};}
 else{ok(await call('bitwig_api_invoke',{path:'deviceSlot',method:'selectSlot',args:['Wet FX'],confirm:true,verifyPath:'deviceSlot.name',expected:'Wet FX'}));path='deviceSlot.endOfDeviceChainInsertionPoint';const slot=ok(await call('bitwig_api_read',{path:'deviceSlot.name'}));guard={path:'deviceSlot.name',value:slot.value,context:slot.context};}
 ok(await call('bitwig_api_invoke',{path,method:'browse',confirm:true,verifyPath:'popupBrowser.exists',expected:true,preconditions:[guard]}));let results;
 for(let i=0;i<5;i++){results=ok(await call('bitwig_browser_search',{query:'EQ+',limit:128}));if(results.results.length)break;await new Promise(r=>setTimeout(r,150));}
 const match=results.results.filter(r=>r.name==='EQ+');if(match.length!==1)throw new Error('EQ+ nicht eindeutig.');
 ok(await call('bitwig_api_set_value',{path:'browserResults.scrollPosition',value:Math.floor(match[0].index/32)*32}));ok(await call('bitwig_api_set_value',{path:`browserResults.${match[0].index%32}.isSelected`,value:true}));
 const command=await recorded('bitwig_api_invoke',{path:'popupBrowser',method:'commit',confirm:true});if(!command.executed)throw new Error('Commit nicht ausgeführt.');
}
try{
 await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp')));
 if((await call('bitwig_api_read',{path:'application.projectName'})).value!=='New 1'||(await call('bitwig_api_read',{path:'transport.isPlaying'})).value!==false)throw new Error('Nur freigegebenes New 1 mit stehendem Transport.');
 const stage=process.argv[2];
 if(stage==='create'){
  if(journal)throw new Error('Vorhandenes Journal zuerst prüfen.');const before=ok(await call('bitwig_list_tracks'));if(before.tracks.some(t=>t.name==='Kick'))throw new Error('Kick belegt.');
  journal={timestamp:new Date().toISOString(),before,created:null,actions:[],checks:{}};await save();journal.created=await call('bitwig_create_track',{type:'audio',name:'Kick',confirm:true});await save();ok(journal.created);
  const track={id:journal.created.track.id};for(const [property,value]of[['mute',true],['arm',false]])ok(await call('bitwig_set_track_property',{track,property,value}));
  journal.loadedEq=await loadNative(track,'EQ+');await save();journal.loadedTool=await loadNative(track,'Tool');await save();console.log(JSON.stringify({created:true,rootDeviceCount:2}));
 }else if(stage==='inspect-cursors'){
  const states={};for(const prefix of ['cursorDevice','deviceProbe'])for(const key of ['exists','isPinned'])states[prefix+'.'+key]=await call('bitwig_api_read',{path:prefix+'.'+key});console.log(JSON.stringify(states,null,2));
 }else if(stage==='probe'){
  const actual=ok(await call('bitwig_list_devices',{track:{id:journal.created.track.id}}));journal.actualRootAfterLoad=actual;await save();console.log(JSON.stringify({count:actual.count,names:actual.devices.map(d=>d.name)}));
 }else if(['root','root-final'].includes(stage)){
  const initial=ok(await call('bitwig_list_devices',{track:{id:journal.created.track.id}}));if(initial.count!==2||initial.devices.map(d=>d.name).join('|')!=='EQ+|Tool')throw new Error('Ausgangs-Chain noch nicht bestätigt.');
  const flag=stage==='root'?'rootStarted':'rootFinalStarted';if(journal[flag])throw new Error('Gestarteten Test nicht wiederholen. Zustände/Journal zuerst prüfen.');journal[flag]=true;journal.rootTestBuildId=(await fetch('http://127.0.0.1:8875/health').then(r=>r.json())).state?.buildId;await save();
  const track={id:journal.created.track.id},route=[{index:0,name:'EQ+',type:'audio-effect'}];
  ok(await call('bitwig_set_parameter',{track,device:{index:0,name:'EQ+'},parameter:{id:'CONTENTS/GAIN1'},value:0.7}));
  const before=ok(await call('bitwig_list_device_parameters',{track,device:{index:0,name:'EQ+'}}));
  const dry=ok(await recorded('bitwig_duplicate_device',{track,route,confirm:true,dryRun:true}));journal.checks.duplicateDryRun=dry.executed===false&&ok(await call('bitwig_list_devices',{track})).count===2;
  const copied=ok(await recorded('bitwig_duplicate_device',{track,route,confirm:true}));journal.checks.rootCopy=copied.verified&&copied.actualCount===3;
  const actual=ok(await call('bitwig_list_devices',{track}));journal.checks.rootCopyIndependentChain=actual.count===3&&actual.devices.map(d=>d.name).join('|')==='EQ+|EQ+|Tool';
  const clone=ok(await call('bitwig_list_device_parameters',{track,device:{index:1,name:'EQ+'}}));const values=r=>r.parameters.map(p=>[p.id,p.normalized]).sort((a,b)=>a[0].localeCompare(b[0]));
  journal.checks.rootParameterCopy=before.parameters.length===50&&JSON.stringify(values(before))===JSON.stringify(values(clone));await save();
  const stale=await recorded('bitwig_delete_device',{track,route:[{index:1,name:'Wrong',type:'audio-effect'}],confirm:true});journal.checks.staleDeleteRejected=stale.error?.code==='STALE_TARGET'&&stale.executed===false;
  const planned=ok(await recorded('bitwig_delete_device',{track,route:copied.resultRoute,confirm:true,dryRun:true}));journal.checks.deleteDryRun=planned.executed===false&&ok(await call('bitwig_list_devices',{track})).count===3;
  const removed=ok(await recorded('bitwig_delete_device',{track,route:copied.resultRoute,confirm:true}));journal.checks.rootDelete=removed.verified&&removed.actualCount===2;
  const after=ok(await call('bitwig_list_devices',{track}));journal.checks.rootDeleteIndependentChain=after.count===2&&after.devices.map(d=>d.name).join('|')==='EQ+|Tool';await save();console.log(JSON.stringify(journal.checks,null,2));
 }else if(['final-regression','regression-v2','parked-regression'].includes(stage)){
  const flag=stage==='final-regression'?'finalRegressionStarted':stage==='regression-v2'?'regressionV2Started':'parkedRegressionStarted';if(journal[flag])throw new Error('Abnahme bereits gestartet.');journal[flag]=true;journal.finalRegressionBuildId=(await fetch('http://127.0.0.1:8875/health').then(r=>r.json())).state?.buildId;await save();
  const track={id:journal.created.track.id},route=[{index:0,name:'EQ+',type:'audio-effect'}];
  const initial=ok(await call('bitwig_list_devices',{track}));if(initial.devices.map(d=>d.name).join('|')!=='EQ+|FX Layer|Tool')throw new Error('Ausgangs-Chain unerwartet.');
  ok(await call('bitwig_select_device_route',{track,route}));ok(await call('bitwig_api_set_value',{path:'deviceProbe.isPinned',value:true}));
  const params=ok(await call('bitwig_list_device_parameters',{track,device:{index:0,name:'EQ+'}}));
  const dry=ok(await recorded('bitwig_duplicate_device',{track,route,confirm:true,dryRun:true}));journal.checks.duplicateDryRun=dry.executed===false&&ok(await call('bitwig_list_devices',{track})).count===3;
  const copy=ok(await recorded('bitwig_duplicate_device',{track,route,confirm:true}));journal.checks.rootCopy=copy.verified&&copy.actualCount===4;
  const copied=ok(await call('bitwig_list_devices',{track}));journal.checks.rootCopyIndependentChain=copied.devices.map(d=>d.name).join('|')==='EQ+|EQ+|FX Layer|Tool';
  const clone=ok(await call('bitwig_list_device_parameters',{track,device:{index:1,name:'EQ+'}})),values=r=>r.parameters.map(p=>[p.id,p.normalized]).sort((a,b)=>a[0].localeCompare(b[0]));journal.checks.rootParameterCopy=params.parameters.length===50&&JSON.stringify(values(params))===JSON.stringify(values(clone));
  const stale=await recorded('bitwig_delete_device',{track,route:[{index:1,name:'Wrong',type:'audio-effect'}],confirm:true});journal.checks.staleDeleteRejected=stale.error?.code==='STALE_TARGET'&&stale.executed===false;
  const planned=ok(await recorded('bitwig_delete_device',{track,route:copy.resultRoute,confirm:true,dryRun:true}));journal.checks.deleteDryRun=planned.executed===false&&ok(await call('bitwig_list_devices',{track})).count===4;
  const removed=ok(await recorded('bitwig_delete_device',{track,route:copy.resultRoute,confirm:true}));journal.checks.rootDelete=removed.verified&&removed.actualCount===3;journal.checks.rootDeleteIndependentChain=ok(await call('bitwig_list_devices',{track})).devices.map(d=>d.name).join('|')==='EQ+|FX Layer|Tool';
  if(stage==='parked-regression')journal.checks.probeParkedBeforeDelete=ok(await call('bitwig_api_read',{path:'deviceProbe.exists'})).value===true;
  else {journal.checks.emptyProbeObserved=ok(await call('bitwig_api_read',{path:'deviceProbe.exists'})).value===false;const missing=await call('bitwig_api_invoke',{path:'deviceProbe',method:'deleteObject',confirm:true,dryRun:true});journal.checks.emptyProbeDeleteRejected=missing.success===false&&missing.error?.code==='TARGET_NOT_FOUND';}await save();
  const recovered=ok(await call('bitwig_list_device_tree',{track}));journal.checks.emptyProbeNavigation=recovered.complete&&recovered.rootCount===3;await save();
  const tool=recovered.tree.find(d=>d.name==='Tool');ok(await call('bitwig_select_device_route',{track,route:tool.route}));ok(await recorded('bitwig_delete_device',{track,route:tool.route,confirm:true}));
  if(stage==='parked-regression')journal.checks.primaryParkedBeforeDelete=ok(await call('bitwig_api_read',{path:'cursorDevice.exists'})).value===true;
  else {journal.checks.emptyPrimaryObserved=ok(await call('bitwig_api_read',{path:'cursorDevice.exists'})).value===false;const absent=await call('bitwig_api_invoke',{path:'cursorDevice',method:'deleteObject',confirm:true,dryRun:true});journal.checks.emptyPrimaryDeleteRejected=absent.success===false&&absent.error?.code==='TARGET_NOT_FOUND';}await save();
  const rebound=ok(await call('bitwig_list_device_tree',{track}));journal.checks.emptyPrimaryNavigation=rebound.complete&&rebound.rootCount===2;await save();journal.reloadedTool=await loadNative(track,'Tool');journal.checks.browserDelayedReadback=journal.reloadedTool.verified===true;await save();console.log(JSON.stringify(journal.checks,null,2));
 }else if(stage==='primary-recover'){
  if(journal.primaryRecoveryStarted)throw new Error('Primary-Recovery bereits gestartet.');journal.primaryRecoveryStarted=true;journal.rebindTestBuildId=(await fetch('http://127.0.0.1:8875/health').then(r=>r.json())).state?.buildId;await save();
  const track={id:journal.created.track.id};const initial=ok(await call('bitwig_list_devices',{track}));if(initial.devices.map(d=>d.name).join('|')!=='EQ+|FX Layer')throw new Error('Recovery-Zustand nicht eindeutig.');
  const recovered=ok(await call('bitwig_list_device_tree',{track}));journal.checks.emptyPrimaryNavigation=recovered.complete&&recovered.rootCount===2;await save();
  journal.reloadedTool=await loadNative(track,'Tool');journal.checks.browserDelayedReadback=journal.reloadedTool.verified===true;await save();console.log(JSON.stringify(journal.checks,null,2));
 }else if(['root-rebind','resume-root-rebind'].includes(stage)){
  if(stage==='root-rebind'){if(journal.rootRebindStarted)throw new Error('Rebind-Test bereits gestartet. Journal prüfen.');journal.rootRebindStarted=true;}else{if(journal.rebindRecoveryStarted)throw new Error('Recovery bereits gestartet.');journal.rebindRecoveryStarted=true;}
  journal.rebindTestBuildId=(await fetch('http://127.0.0.1:8875/health').then(r=>r.json())).state?.buildId;await save();
  const track={id:journal.created.track.id},initial=ok(await call('bitwig_list_devices',{track}));if(initial.devices.map(d=>d.name).join('|')!=='EQ+|Tool|FX Layer')throw new Error('Eigene Ausgangs-Chain unerwartet.');
  if(stage==='root-rebind'){const copied=ok(await recorded('bitwig_duplicate_device',{track,route:[{index:0,name:'EQ+',type:'audio-effect'}],confirm:true}));ok(await recorded('bitwig_delete_device',{track,route:copied.resultRoute,confirm:true}));}
  journal.checks.emptyProbeObserved=ok(await call('bitwig_api_read',{path:'deviceProbe.exists'})).value===false;
  const missingProbe=await call('bitwig_api_invoke',{path:'deviceProbe',method:'deleteObject',confirm:true,dryRun:true});journal.checks.emptyProbeDeleteRejected=missingProbe.success===false&&missingProbe.error?.code==='TARGET_NOT_FOUND';
  const recovered=ok(await call('bitwig_list_device_tree',{track}));journal.checks.emptyProbeNavigation=recovered.complete&&recovered.rootCount===3;await save();
  const tool=recovered.tree.find(d=>d.name==='Tool');ok(await call('bitwig_select_device_route',{track,route:tool.route}));ok(await recorded('bitwig_delete_device',{track,route:tool.route,confirm:true}));
  journal.checks.emptyPrimaryObserved=ok(await call('bitwig_api_read',{path:'cursorDevice.exists'})).value===false;
  const missingPrimary=await call('bitwig_api_invoke',{path:'cursorDevice',method:'deleteObject',confirm:true,dryRun:true});journal.checks.emptyPrimaryDeleteRejected=missingPrimary.success===false&&missingPrimary.error?.code==='TARGET_NOT_FOUND';
  const rebound=ok(await call('bitwig_list_device_tree',{track}));journal.checks.emptyPrimaryNavigation=rebound.complete&&rebound.rootCount===2;await save();
  journal.reloadedTool=await loadNative(track,'Tool');await save();journal.checks.browserDelayedReadback=journal.reloadedTool.verified===true;console.log(JSON.stringify(journal.checks,null,2));
 }else if(['nested-fixture','resume-nested-fixture'].includes(stage)){
  if(stage==='resume-nested-fixture'){
   if(journal.fixtureRecoveryStarted||!journal.loadedLayer?.success)throw new Error('Fixture-Recovery nicht eindeutig.');journal.fixtureRecoveryStarted=true;await save();
  }else{
  if(journal.nestedFixtureStarted)throw new Error('Fixture schon gestartet.');journal.nestedFixtureStarted=true;await save();const track={id:journal.created.track.id};
  journal.loadedLayer=await loadNative(track,'FX Layer');await save();
  }
  const track={id:journal.created.track.id};let tree=ok(await call('bitwig_list_device_tree',{track}));const parent=tree.tree.find(t=>t.name==='FX Layer');if(!parent||parent.children.length!==0)throw new Error('Eigene Layer-Fixture nicht leer.');await loadContainerChild(track,parent,'layer');
  tree=ok(await call('bitwig_list_device_tree',{track,includeParameters:true}));journal.layerTree=tree;await save();
  journal.loadedReverb=await loadNative(track,'Reverb');await save();tree=ok(await call('bitwig_list_device_tree',{track}));await loadContainerChild(track,tree.tree.find(t=>t.name==='Reverb'),'slot');
  journal.fixtureTree=ok(await call('bitwig_list_device_tree',{track,includeParameters:true}));await save();console.log(JSON.stringify({complete:journal.fixtureTree.complete,visitedDevices:journal.fixtureTree.visitedDevices,roots:journal.fixtureTree.rootCount}));
 }else if(stage==='nested'){
  if(journal.nestedStarted)throw new Error('Verschachtelten Test nicht wiederholen.');journal.nestedStarted=true;journal.nestedTestBuildId=(await fetch('http://127.0.0.1:8875/health').then(r=>r.json())).state?.buildId;await save();
  const track={id:journal.created.track.id};
  for(const [kind,parentName]of[['layer','FX Layer'],['slot','Reverb']]){
   const tree=ok(await call('bitwig_list_device_tree',{track,includeParameters:true})),parent=tree.tree.find(t=>t.name===parentName),source=parent.children[0];if(source?.name!=='EQ+')throw new Error('Eigener Kind-EQ fehlt.');
   const bound=ok(await call('bitwig_select_device_route',{track,route:source.route}));ok(await call('bitwig_set_bound_parameter',{path:'cursorDevice',parameterId:'CONTENTS/GAIN1',context:bound.context,value:0.65}));
   const params=ok(await call('bitwig_list_bound_parameters',{path:'cursorDevice'})).data.parameters;
   const copied=ok(await recorded('bitwig_duplicate_device',{track,route:source.route,confirm:true}));journal.checks[kind+'Copy']=copied.verified&&copied.actualCount===2;
   const after=ok(await call('bitwig_list_device_tree',{track,includeParameters:true})),actualParent=after.tree.find(t=>t.name===parentName);journal.checks[kind+'CopyIndependent']=after.complete&&actualParent.children.length===2&&actualParent.children.every(c=>c.name==='EQ+');
   const values=ps=>ps.map(p=>[p.id,p.normalized]).sort((a,b)=>a[0].localeCompare(b[0]));journal.checks[kind+'ParameterCopy']=params.length===50&&JSON.stringify(values(params))===JSON.stringify(values(actualParent.children[1].parameters));await save();
   ok(await recorded('bitwig_delete_device',{track,route:actualParent.children[1].route,confirm:true}));
   const single=ok(await call('bitwig_list_device_tree',{track})),remaining=single.tree.find(t=>t.name===parentName);journal.checks[kind+'DeleteIndependent']=single.complete&&remaining.children.length===1&&remaining.children[0].name==='EQ+';
   ok(await recorded('bitwig_delete_device',{track,route:remaining.children[0].route,confirm:true}));
   const empty=ok(await call('bitwig_list_device_tree',{track}));journal.checks[kind+'DeleteLastIndependent']=empty.complete&&empty.tree.find(t=>t.name===parentName).children.length===0&&empty.rootCount===4;await save();
  }
  console.log(JSON.stringify(journal.checks,null,2));
 }else if(stage==='paging'){
  if(journal.pagingStarted)throw new Error('Paging-Test nicht wiederholen.');journal.pagingStarted=true;journal.pagingTestBuildId=(await fetch('http://127.0.0.1:8875/health').then(r=>r.json())).state?.buildId;await save();
  const track={id:journal.created.track.id};let actual=ok(await call('bitwig_list_devices',{track}));
  while(actual.count<17){ok(await recorded('bitwig_duplicate_device',{track,route:[{index:0,name:'EQ+',type:'audio-effect'}],confirm:true}));actual=ok(await call('bitwig_list_devices',{track}));}
  journal.checks.over16Devices=actual.count===17;const last=actual.devices.at(-1),route=[{index:last.index,name:last.name,type:last.type}];
  const copied=ok(await recorded('bitwig_duplicate_device',{track,route,confirm:true}));journal.checks.lastWindowCopy=copied.actualCount===18;
  ok(await recorded('bitwig_delete_device',{track,route:copied.resultRoute,confirm:true}));journal.checks.lastWindowDelete=ok(await call('bitwig_list_devices',{track})).count===17;
  ok(await recorded('bitwig_delete_device',{track,route,confirm:true}));const after=ok(await call('bitwig_list_devices',{track}));journal.checks.lastWindowShrink=after.count===16&&after.devices.map(d=>d.name).join('|')===actual.devices.slice(0,-1).map(d=>d.name).join('|');await save();console.log(JSON.stringify({over16Devices:journal.checks.over16Devices,lastWindowCopy:journal.checks.lastWindowCopy,lastWindowDelete:journal.checks.lastWindowDelete,lastWindowShrink:journal.checks.lastWindowShrink}));
 }else if(stage==='last-root'){
  if(journal.lastRootStarted)throw new Error('Last-Root-Test bereits gestartet.');journal.lastRootStarted=true;journal.lastRootBuildId=(await fetch('http://127.0.0.1:8875/health').then(r=>r.json())).state?.buildId;await save();
  const track={id:journal.created.track.id};let actual=ok(await call('bitwig_list_devices',{track}));
  while(actual.count>1){const last=actual.devices.at(-1);ok(await recorded('bitwig_delete_device',{track,route:[{index:last.index,name:last.name,type:last.type}],confirm:true}));actual=ok(await call('bitwig_list_devices',{track}));}
  const last=actual.devices[0];ok(await call('bitwig_select_device_route',{track,route:[{index:0,name:last.name,type:last.type}]}));ok(await call('bitwig_api_set_value',{path:'deviceProbe.isPinned',value:true}));
  const removed=ok(await recorded('bitwig_delete_device',{track,route:[{index:0,name:last.name,type:last.type}],confirm:true}));journal.checks.lastRootDelete=removed.verified&&removed.actualCount===0;const empty=ok(await call('bitwig_list_device_tree',{track}));journal.checks.lastRootIndependent=empty.complete&&empty.rootCount===0;
  journal.checks.emptyChainUnpinned=ok(await call('bitwig_api_read',{path:'cursorDevice.isPinned'})).value===false&&ok(await call('bitwig_api_read',{path:'deviceProbe.isPinned'})).value===false;await save();
  journal.loadedAfterEmpty=await loadNative(track,'EQ+');await save();const rebound=ok(await call('bitwig_list_device_tree',{track,includeParameters:true}));journal.checks.newDeviceAfterEmpty=rebound.complete&&rebound.rootCount===1&&rebound.tree[0].parameters.length===50;await save();console.log(JSON.stringify({lastRootDelete:journal.checks.lastRootDelete,lastRootIndependent:journal.checks.lastRootIndependent,emptyChainUnpinned:journal.checks.emptyChainUnpinned,newDeviceAfterEmpty:journal.checks.newDeviceAfterEmpty}));
 }else if(stage==='cleanup'){
  const removed=ok(await recorded('bitwig_delete_track',{trackId:journal.created.track.id,expectedName:'Kick',confirm:true}));
  for(const t of journal.before.tracks){const actual=ok(await call('bitwig_get_track',{track:{id:t.id}})).track;if(actual.arm!==t.arm){if(actual.arm!==false||t.arm!==true)throw new Error('Unerwartete Arm-Änderung.');ok(await call('bitwig_set_track_property',{track:{id:t.id},property:'arm',value:true}));}}
  const after=ok(await call('bitwig_list_tracks')),compact=t=>Object.fromEntries(['id','name','type','volume','pan','mute','solo','arm'].map(p=>[p,t[p]]));
  journal.checks.cleanup=removed.verified&&!after.tracks.some(t=>t.id===journal.created.track.id)&&JSON.stringify(after.tracks.map(compact))===JSON.stringify(journal.before.tracks.map(compact))&&JSON.stringify(compact(after.master))===JSON.stringify(compact(journal.before.master));await save();console.log(JSON.stringify({cleanup:journal.checks.cleanup,trackCount:after.count}));
 }else throw new Error('create/root/cleanup erforderlich.');
}finally{await client.close();}
