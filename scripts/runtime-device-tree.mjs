import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import {readFile,writeFile} from 'node:fs/promises';
const client=new Client({name:'owned-device-tree-test',version:'0.1.0'});
const path=new URL('../logs/device-tree-journal.json',import.meta.url);
const call=async(name,arguments_={})=>{const r=await client.callTool({name,arguments:arguments_});return r.structuredContent||JSON.parse(r.content[0].text);};
const ok=r=>{if(!r.success)throw new Error(JSON.stringify(r));return r;};
let journal=JSON.parse(await readFile(path,'utf8').catch(()=> 'null'));
const save=()=>writeFile(path,JSON.stringify(journal,null,2)+'\n');
try{
 await client.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp')));
 if((await call('bitwig_api_read',{path:'application.projectName'})).value!=='New 1'||(await call('bitwig_api_read',{path:'transport.isPlaying'})).value!==false)throw new Error('Freigegebenes Testprojekt muss New 1 mit stehendem Transport sein.');
 if(process.argv[2]==='create'){
  if(journal)throw new Error('Vorhandenes Journal zuerst prüfen.');
  const before=ok(await call('bitwig_list_tracks'));if(before.tracks.some(t=>t.name==='Kick'))throw new Error('Name belegt.');
  const empty=await call('bitwig_list_device_tree',{track:{id:before.tracks[0].id}});ok(empty);if(!empty.complete||empty.visitedDevices!==0)throw new Error('Leere Inventur unbestätigt.');
  journal={timestamp:new Date().toISOString(),before,empty,created:null};await save();
  journal.created=await call('bitwig_create_track',{type:'audio',name:'Kick',confirm:true});await save();ok(journal.created);
  for(const [property,value]of [['mute',true],['arm',false]])ok(await call('bitwig_set_track_property',{track:{id:journal.created.track.id},property,value}));
  console.log(JSON.stringify({created:journal.created.track.id,emptyVerified:true}));
 }else if(['load-root','load-top'].includes(process.argv[2])){
  const id=journal.created.track.id;ok(await call('bitwig_browser_open',{track:{id}}));
  const wanted=process.argv[2]==='load-top'?'Reverb':'FX Layer';
  let results;for(let i=0;i<5;i++){results=ok(await call('bitwig_browser_search',{query:wanted,limit:128}));if(results.results.length)break;await new Promise(r=>setTimeout(r,150));}
  const match=results.results.filter(r=>r.name===wanted);if(match.length!==1)throw new Error('Gerät nicht eindeutig.');
  journal.loaded=await call('bitwig_browser_load',{index:match[0].index,resultName:match[0].name,expectedDeviceName:wanted,confirm:true});await save();ok(journal.loaded);console.log(JSON.stringify({loaded:journal.loaded.verified,wanted}));
 }else if(['load-child','resume-child','load-grandchild'].includes(process.argv[2])){
  const id=journal.created.track.id;
  ok(await call('bitwig_list_device_tree',{track:{id}}));
  if(process.argv[2]==='load-grandchild')ok(await call('bitwig_select_device_route',{track:{id},route:journal.tree.tree[0].children[0].route}));
  const owner=ok(await call('bitwig_api_read',{path:'cursorDevice.name'}));
  if(owner.value!=='FX Layer')throw new Error('Container nicht gebunden.');
  const channel=ok(await call('bitwig_api_read',{path:'layers.0.channelId'}));
  if(process.argv[2]==='load-grandchild'&&channel.value!==journal.tree.tree[0].children[0].containers[0].channelId)throw new Error('Innere Layer-ID nicht gebunden.');
  const previous=ok(await call('bitwig_api_read',{path:'layers.0.devices.itemCount'})).value;
  const opened=process.argv[2]==='resume-child'?{success:true}:await call('bitwig_api_invoke',{path:'layers.0.endOfDeviceChainInsertionPoint',method:'browse',confirm:true,verifyPath:'popupBrowser.exists',expected:true,preconditions:[{path:'cursorDevice.name',value:owner.value,context:owner.context},{path:'layers.0.channelId',value:channel.value,context:channel.context}]});ok(opened);
  const wanted=process.argv[2]==='load-grandchild'?'EQ+':'FX Layer';
  let results;for(let i=0;i<5;i++){results=ok(await call('bitwig_browser_search',{query:wanted,limit:128}));if(results.results.length)break;await new Promise(r=>setTimeout(r,150));}
  const matches=results.results.filter(r=>r.name===wanted);if(matches.length!==1)throw new Error('Ergebnis nicht eindeutig.');const chosen=matches[0];
  ok(await call('bitwig_api_set_value',{path:'browserResults.scrollPosition',value:Math.floor(chosen.index/32)*32}));
  const resultPath=`browserResults.${chosen.index%32}`;
  ok(await call('bitwig_api_set_value',{path:resultPath+'.isSelected',value:true,preconditions:[{path:resultPath+'.name',value:chosen.name}]}));
  journal.childCommand=await call('bitwig_api_invoke',{path:'popupBrowser',method:'commit',confirm:true});await save();if(!journal.childCommand.executed)throw new Error('Commit nicht ausgeführt.');
  journal.tree=await call('bitwig_list_device_tree',{track:{id},includeParameters:true});journal.childBefore=previous;await save();console.log(JSON.stringify(journal.tree,null,2));ok(journal.tree);
 }else if(process.argv[2]==='tree'){
  journal.tree=await call('bitwig_list_device_tree',{track:{id:journal.created.track.id},includeParameters:true});await save();console.log(JSON.stringify({success:journal.tree.success,complete:journal.tree.complete,visitedDevices:journal.tree.visitedDevices,errors:journal.tree.errors,roots:journal.tree.tree.map(t=>({name:t.name,containers:t.containers,children:t.children.map(c=>({name:c.name,children:c.children.map(d=>({name:d.name,parameters:d.parameters?.length}))}))}))},null,2));
 }else if(process.argv[2]==='load-slot'){
  const track={id:journal.created.track.id};ok(await call('bitwig_select_device_route',{track,route:[{index:1,name:'Reverb',type:'audio-effect'}]}));ok(await call('bitwig_list_device_tree',{track}));
  const owner=ok(await call('bitwig_api_read',{path:'cursorDevice.name'}));if(owner.value!=='Reverb')throw new Error('Reverb-Cursor fehlt.');
  ok(await call('bitwig_api_invoke',{path:'deviceSlot',method:'selectSlot',args:['Wet FX'],confirm:true,verifyPath:'deviceSlot.name',expected:'Wet FX',preconditions:[{path:'cursorDevice.name',value:owner.value,context:owner.context}]}));
  const slot=ok(await call('bitwig_api_read',{path:'deviceSlot.name'}));
  ok(await call('bitwig_api_invoke',{path:'deviceSlot.endOfDeviceChainInsertionPoint',method:'browse',confirm:true,verifyPath:'popupBrowser.exists',expected:true,preconditions:[{path:'deviceSlot.name',value:'Wet FX',context:slot.context}]}));
  let results;for(let i=0;i<5;i++){results=ok(await call('bitwig_browser_search',{query:'EQ+',limit:128}));if(results.results.length)break;await new Promise(r=>setTimeout(r,150));}
  const chosen=results.results.filter(r=>r.name==='EQ+');if(chosen.length!==1)throw new Error('EQ+ nicht eindeutig.');
  ok(await call('bitwig_api_set_value',{path:'browserResults.scrollPosition',value:Math.floor(chosen[0].index/32)*32}));ok(await call('bitwig_api_set_value',{path:`browserResults.${chosen[0].index%32}.isSelected`,value:true}));
  journal.slotCommand=await call('bitwig_api_invoke',{path:'popupBrowser',method:'commit',confirm:true});await save();if(!journal.slotCommand.executed)throw new Error('Commit nicht ausgeführt.');
  const tree=ok(await call('bitwig_list_device_tree',{track,includeParameters:true}));journal.tree=tree;
  journal.verification.wetSlotEq=tree.complete&&tree.tree[1].children.some(c=>c.name==='EQ+'&&c.route.at(-1).container.kind==='slot'&&c.route.at(-1).container.name==='Wet FX'&&c.parameters.length===50);await save();console.log(JSON.stringify({complete:tree.complete,visitedDevices:tree.visitedDevices,wetSlotEq:journal.verification.wetSlotEq,errors:tree.errors},null,2));
 }else if(process.argv[2]==='bass-drums'){
  if(journal.bassCreated)throw new Error('Bass-Testtrack schon angelegt.');
  if(ok(await call('bitwig_list_tracks')).tracks.some(t=>t.name==='Bass'))throw new Error('Name Bass belegt.');
  journal.bassCreated=await call('bitwig_create_track',{type:'instrument',name:'Bass',confirm:true});await save();ok(journal.bassCreated);
  const track={id:journal.bassCreated.track.id};for(const [property,value]of [['mute',true],['arm',false]])ok(await call('bitwig_set_track_property',{track,property,value}));
  ok(await call('bitwig_browser_open',{track}));let results;
  for(let i=0;i<5;i++){results=ok(await call('bitwig_browser_search',{query:'Drum Machine',limit:128}));if(results.results.length)break;await new Promise(r=>setTimeout(r,150));}
  const found=results.results.filter(r=>r.name==='Drum Machine');if(found.length!==1)throw new Error('Drum Machine nicht eindeutig.');
  ok(await call('bitwig_browser_load',{index:found[0].index,resultName:found[0].name,expectedDeviceName:'Drum Machine',confirm:true}));
  journal.drums=ok(await call('bitwig_list_device_tree',{track,includeParameters:true}));
  const pads=journal.drums.tree[0].containers.filter(c=>c.kind==='pad');journal.verification.emptyDrumPadPaging=journal.drums.complete&&journal.drums.tree[0].hasDrumPads===true&&pads.length>16&&pads.every(p=>p.exists===false);await save();
  console.log(JSON.stringify({complete:journal.drums.complete,padCount:pads.length,emptyDrumPadPaging:journal.verification.emptyDrumPadPaging,errors:journal.drums.errors},null,2));
 }else if(process.argv[2]==='inspect-slot'){
  const track={id:journal.created.track.id};ok(await call('bitwig_select_device_route',{track,route:[{index:1,name:'Reverb',type:'audio-effect'}]}));
  const inspect=ok(await call('bitwig_api_inspect',{path:'deviceSlot'}));const names=ok(await call('bitwig_api_read',{path:'cursorDevice.slotNames'}));console.log(JSON.stringify({names:names.value,methods:inspect.data.methods.filter(m=>m.name==='selectSlot'),exists:await call('bitwig_api_read',{path:'deviceSlot.exists'})},null,2));
 }else if(process.argv[2]==='verify'){
  const id=journal.created.track.id,track={id};const tree=ok(await call('bitwig_list_device_tree',{track,includeParameters:true}));journal.tree=tree;await save();
  const eq=tree.tree[0].children[0].children[0];if(!tree.complete||eq.name!=='EQ+'||eq.depth!==2||eq.parameters.length!==50)throw new Error('Verschachtelter EQ unbestätigt.');
  journal.selected=ok(await call('bitwig_select_device_route',{track,route:eq.route}));await save();
  const enabled=ok(await call('bitwig_api_read',{path:'cursorDevice.isEnabled'}));
  try{ok(await call('bitwig_api_set_value',{path:'cursorDevice.isEnabled',value:!enabled.value,expectedCurrent:enabled.value}));if(ok(await call('bitwig_api_read',{path:'cursorDevice.isEnabled'})).value!==!enabled.value)throw new Error('Device-Enable-Readback fehlt.');}
  finally{ok(await call('bitwig_api_set_value',{path:'cursorDevice.isEnabled',value:enabled.value,expectedCurrent:!enabled.value}));if(ok(await call('bitwig_api_read',{path:'cursorDevice.isEnabled'})).value!==enabled.value)throw new Error('Device-Enable-Restore fehlt.');}
  const stale=structuredClone(eq.route);stale[1].container.channelId='stale-channel-id';const rejected=await call('bitwig_select_device_route',{track,route:stale});
  const depth=ok(await call('bitwig_list_device_tree',{track,maxDepth:0})),nodes=ok(await call('bitwig_list_device_tree',{track,maxNodes:1}));
  journal.verification={completeTree:tree.complete,nestedEqParameters:eq.parameters.length,selected:journal.selected.verified,enableReadbackRestore:true,staleLayerRejected:rejected.error?.code==='STALE_TARGET',depthLimitHonest:!depth.complete&&depth.limits.some(l=>l.reason==='DEPTH_LIMIT'),nodeLimitHonest:!nodes.complete&&nodes.limits.some(l=>l.reason==='NODE_LIMIT')};await save();console.log(JSON.stringify(journal.verification,null,2));
 }else if(process.argv[2]==='cleanup'){
  for(const path of ['cursorDevice.isPinned','deviceProbe.isPinned'])ok(await call('bitwig_api_set_value',{path,value:false}));
  const removed=[];for(const [id,name]of [[journal.bassCreated?.track?.id,'Bass'],[journal.created.track.id,'Kick']])if(id)removed.push(ok(await call('bitwig_delete_track',{trackId:id,expectedName:name,confirm:true})));
  for(const t of journal.before.tracks){const actual=ok(await call('bitwig_get_track',{track:{id:t.id}})).track;if(actual.arm!==t.arm){if(actual.arm!==false||t.arm!==true)throw new Error('Unerwartete Arm-Änderung.');ok(await call('bitwig_set_track_property',{track:{id:t.id},property:'arm',value:true}));}}
  const after=ok(await call('bitwig_list_tracks'));const compact=t=>Object.fromEntries(['id','name','type','volume','pan','mute','solo','arm'].map(p=>[p,t[p]]));
  journal.cleanup={removed:removed.every(r=>r.verified),baseline:JSON.stringify(after.tracks.map(compact))===JSON.stringify(journal.before.tracks.map(compact))&&JSON.stringify(compact(after.master))===JSON.stringify(compact(journal.before.master)),after};await save();console.log(JSON.stringify({removed:journal.cleanup.removed,baseline:journal.cleanup.baseline,trackCount:after.count},null,2));
 }else throw new Error('create/load-root/tree/cleanup erforderlich.');
}finally{await client.close();}
