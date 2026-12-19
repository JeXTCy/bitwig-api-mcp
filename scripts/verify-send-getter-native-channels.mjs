import {readFile,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const root=resolve(import.meta.dirname,'..'),release=JSON.parse(await readFile(join(root,'docs/CURRENT_RELEASE.json'),'utf8'));
const h=await fetch(new URL('/health',release.endpoint)).then(r=>r.json());assert.equal(h.bitwigConnected,true);assert.equal(h.buildMatches,true);assert.equal(h.state.buildId,release.buildId);
const client=new Client({name:'all-bound-native-send-window-readback',version:'1'}),receipts=[];
const call=async(name,args={})=>{const r=await client.callTool({name,arguments:args});receipts.push({name,args,result:r.structuredContent,isError:r.isError===true});return r.structuredContent;};
let before,after;const channels=[],boundaries=[];
try{await client.connect(new StreamableHTTPClientTransport(new URL(release.endpoint)));
 before=await call('bitwig_list_tracks');assert.equal(before.success,true);
 const count=await call('bitwig_api_read',{path:'tracks.itemCount'});assert.equal(count.success,true);
 const available=[...before.tracks,before.master];assert.ok(count.value>=before.tracks.length&&count.value<=available.length);
 const offset=await call('bitwig_api_read',{path:'tracks.scrollPosition'});assert.equal(offset.success,true);assert.equal(offset.value,0);
 for(let i=0;i<count.value;i++){
  const path='tracks.'+i,idRead=await call('bitwig_api_read',{path:path+'.channelId'});assert.equal(idRead.success,true);
  const track=available.find(t=>t.id===idRead.value);assert.ok(track);
  const args={request:{path,expectedChannelId:idRead.value}},first=await call('bitwig_get_send_bank',args),second=await call('bitwig_get_send_bank',args);
  if(!first.verified){assert.equal(second.verified,false);assert.equal(second.executed,false);assert.equal(second.error?.code,first.error?.code);boundaries.push({path,id:idRead,sendReadIssued:true,read:second,meaning:'Native bank includes this channel; unavailable SendBank remains explicitly unverified.'});continue;}
  assert.equal(first.verified,true);assert.equal(second.verified,true);assert.equal(second.executed,false);assert.deepEqual(first.data,second.data);
  assert.equal(second.data.channelId,idRead.value);assert.equal(second.data.routingMatrixComplete,false);assert.equal(second.data.selectionChanged,false);assert.equal(second.data.bankPagingChanged,false);
  channels.push({path,id:track.id,name:track.name,type:track.type,first,second});
 }
 for(const [path,idPath] of [['master','master.channelId'],['layers.0','layers.0.channelId'],['drumPads.0','drumPads.0.channelId']]){
  const id=await call('bitwig_api_read',{path:idPath});
  if(!id.success||!id.value){boundaries.push({path,id,sendReadIssued:false});continue;}
  const read=await call('bitwig_get_send_bank',{request:{path,expectedChannelId:id.value}});
  assert.equal(read.verified,false);assert.equal(read.executed,false);assert.ok(['BINDING_NOT_CONFIGURED','TARGET_NOT_FOUND'].includes(read.error?.code));
  boundaries.push({path,id,sendReadIssued:true,read,meaning:'This initialized object lacks configured SendBank binding; not a claim of global public API absence.'});
 }
 after=await call('bitwig_list_tracks');assert.equal(after.success,true);assert.deepEqual(after.tracks,before.tracks);assert.deepEqual(after.master,before.master);
 const actualOffset=await call('bitwig_api_read',{path:'tracks.scrollPosition'});assert.equal(actualOffset.value,offset.value);
}finally{await client.close();}
const report={timestamp:new Date().toISOString(),status:'CURRENT_NATIVE_BOUND_CHANNEL_SEND_WINDOWS_READBACK_PASS',buildId:release.buildId,extensionInstanceId:h.state.extensionInstanceId,channelCount:channels.length,channelTypes:[...new Set(channels.map(c=>c.type))],channels,boundaries,before,after,receipts,independentReadsPerChannel:2,trackInventoryAndMixerUnchanged:true,bankOffsetUnchanged:true,daWMutations:0,fullRoutingMatrixVerified:false,fullGoalComplete:false,scope:'All existing tracks in the actual initial ALL_CHANNELS window, each resolved by fresh public channelId and independently read twice. No send writes or paging. Missing Master/Layer/Pad binding is an implementation boundary, not unsupported public API.'};
await writeFile(join(root,'docs/SEND_GETTER_NATIVE_CHANNELS.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify({status:report.status,channels:channels.map(c=>({path:c.path,name:c.name,type:c.type,count:c.second.data.totalCount,items:c.second.data.items.map(i=>({name:i.name,normalized:i.normalized,exists:i.exists}))})),boundaries:boundaries.map(b=>({path:b.path,error:b.read?.error?.code??b.id?.error?.code,issued:b.sendReadIssued})),daWMutations:0}));
