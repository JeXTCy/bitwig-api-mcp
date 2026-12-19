import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const journal=JSON.parse(await readFile(new URL('../logs/acceptance-current-bed8-20261007.json',import.meta.url),'utf8'));
const health=await fetch('http://127.0.0.1:8875/health').then(r=>r.json());assert.equal(health.state.buildId,journal.buildId);assert.equal(health.state.extensionInstanceId,journal.extensionInstanceId);
const client=new Client({name:'bed8-owned-device-inventory',version:'1'}),transport=new StreamableHTTPClientTransport(new URL('http://127.0.0.1:8875/mcp')),receipts=[];
const call=async(name,args={})=>{const r=(await client.callTool({name,arguments:args})).structuredContent;assert.equal(r.success,true);assert.equal(r.verified,true);receipts.push({name,args,result:r});return r;};
let tracks,devices,eq,compressor;
try{await client.connect(transport);
 assert.equal((await call('bitwig_api_read',{path:'project.getRootTrackGroup.channelId'})).value,journal.projectRootId);
 tracks=await call('bitwig_list_tracks');assert.equal(tracks.count,journal.baseline.count+journal.owned.length);
 const track={id:journal.owned.find(t=>t.name==='Kick').id};assert.equal(tracks.tracks.find(t=>t.id===track.id)?.mute,true);
 devices=await call('bitwig_list_devices',{track});assert.deepEqual(devices.devices.map(d=>d.name),['EQ+','Compressor+']);
 eq=await call('bitwig_list_device_parameters',{track,device:{name:'EQ+'}});compressor=await call('bitwig_list_device_parameters',{track,device:{name:'Compressor+'}});
 for(const r of [eq,compressor]){assert.ok(r.parameters.length>8);assert.ok(r.parameters.every(p=>typeof p.name==='string'&&Number.isFinite(p.normalized)));}
 assert.equal((await call('bitwig_api_read',{path:'project.getRootTrackGroup.channelId'})).value,journal.projectRootId);
}finally{try{if(transport.sessionId)await transport.terminateSession();}finally{await client.close();}}
const report={timestamp:new Date().toISOString(),status:'SNAPSHOT_CURRENT_ACCEPTANCE_TRACK_DEVICE_PARAMETER_INVENTORY_PASS',buildId:journal.buildId,extensionInstanceId:journal.extensionInstanceId,projectRootId:journal.projectRootId,regularTrackCount:tracks.count,ownedTrackCount:journal.owned.length,deviceNames:devices.devices.map(d=>d.name),eqParameterCount:eq.parameters.length,compressorParameterCount:compressor.parameters.length,dawWriteCommands:0,receipts,fullGoalComplete:false,scope:'Actual current track list, owned Kick device chain and all device-reported direct parameter IDs with observed values; no global native-device/VST parameter coverage.'};
await writeFile(new URL('../docs/BED8_ACCEPTANCE_INVENTORY.json',import.meta.url),JSON.stringify(report,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({status:report.status,eqParameters:report.eqParameterCount,compressorParameters:report.compressorParameterCount,tracks:report.regularTrackCount}));
