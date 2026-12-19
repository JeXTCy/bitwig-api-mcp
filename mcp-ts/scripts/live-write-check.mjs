#!/usr/bin/env node
// Live write sequence with independent readback. Runs only when the bridged project name starts with "MCP TEST".
// It creates one track, edits it, creates/launches/stops/deletes a clip, then deletes the track again.
// Usage (server running, test project tab active): node scripts/live-write-check.mjs
import {Client} from '@modelcontextprotocol/sdk/client/index.js';import {StreamableHTTPClientTransport} from '@modelcontextprotocol/sdk/client/streamableHttp.js';
const c=new Client({name:'live-write',version:'1'});await c.connect(new StreamableHTTPClientTransport(new URL('http://127.0.0.1:61169/mcp')));await c.listTools();
const out=[];const call=async(n,a={})=>{const r=await c.callTool({name:n,arguments:a});const b=r.structuredContent;out.push({tool:n,ok:b.ok,verified:b.readbackVerified??null,err:b.error?.code??null,detail:b.error?b.error.message:JSON.stringify(b.readback??b).slice(0,160)});return b;};
const proj=await call('bitwig_project_get');if(!/^MCP TEST/.test(proj.project.projectName)){console.log('ABORT wrong project',proj.project.projectName);process.exit(2);}
// eslint-disable-next-line
const t0=await call('bitwig_transport_get');const origTempo=t0.transport.tempoBpm;
await call('bitwig_tempo_set',{bpm:123.5});await call('bitwig_tempo_set',{bpm:origTempo});
await call('bitwig_transport_loop_set',{enabled:true,startBeats:4,durationBeats:8});
await call('bitwig_transport_position_set',{beats:8});
const before=await call('bitwig_track_list');
await call('bitwig_track_create',{type:'instrument',position:-1,confirm:true});
const after=await call('bitwig_track_list');const nt=after.tracks[after.tracks.length-1];const idx=nt.trackIndex,cid=nt.channelId;
await call('bitwig_track_name_set',{trackIndex:idx,channelId:cid,name:'MCP TS Live',confirm:true});
await call('bitwig_track_mute',{trackIndex:idx,channelId:cid,value:true});
await call('bitwig_track_solo',{trackIndex:idx,channelId:cid,value:true});
await call('bitwig_track_solo',{trackIndex:idx,channelId:cid,value:false});
await call('bitwig_track_arm',{trackIndex:idx,channelId:cid,value:false});
await call('bitwig_track_volume_set',{trackIndex:idx,channelId:cid,value:0.5});
await call('bitwig_track_pan_set',{trackIndex:idx,channelId:cid,value:0.25});
await call('bitwig_track_color_set',{trackIndex:idx,channelId:cid,color:{red:0.2,green:0.6,blue:1}});
await call('bitwig_track_get',{trackIndex:idx});
const sc=await call('bitwig_scene_list');
await call('bitwig_scene_create',{confirm:true});
await call('bitwig_clip_create',{trackIndex:idx,channelId:cid,slotIndex:0,lengthBeats:4,confirm:true});
await call('bitwig_transport_play');
await call('bitwig_clip_launch',{trackIndex:idx,channelId:cid,slotIndex:0});
await call('bitwig_clip_stop',{trackIndex:idx,channelId:cid});
await call('bitwig_transport_stop');
await call('bitwig_clip_delete',{trackIndex:idx,channelId:cid,slotIndex:0,confirm:true});
await call('bitwig_readback_verify',{target:'track',trackIndex:idx,expected:{name:'MCP TS Live',mute:true,volume:0.5,pan:0.25}});
await call('bitwig_track_delete',{trackIndex:idx,channelId:cid,confirm:true});
await call('bitwig_transport_loop_set',{enabled:false});
for(const r of out)console.log((r.ok?'OK  ':'ERR ')+r.tool.padEnd(30)+' verified='+r.verified+' '+(r.err??'')+' '+r.detail);
await c.close();
