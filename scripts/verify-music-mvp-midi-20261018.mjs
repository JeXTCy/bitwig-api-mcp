import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {parseMidi} from '../release-candidates/note-preflight-evidence-20261010/node_modules/midi-file/index.js';
import {decodeMidiNotes} from '../release-candidates/note-preflight-evidence-20261010/src/midi-file-notes.mjs';
import {createMcp,createService} from '../release-candidates/note-preflight-evidence-20261010/src/server.mjs';
import {Client} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/client/index.js';
import {InMemoryTransport} from '../release-candidates/note-preflight-evidence-20261010/node_modules/@modelcontextprotocol/sdk/dist/esm/inMemory.js';
const json=async p=>JSON.parse((await readFile(p,'utf8')).replace(/^\uFEFF/,'')),sha=b=>createHash('sha256').update(b).digest('hex');
const created=await json('docs/MUSIC_MVP_EXCHANGE_CREATED_20261018.json'),template=await json(created.template),item=created.files.find(f=>f.path.endsWith('.mid'));
const bytes=await readFile(item.path);assert.equal(sha(bytes),item.sha256);
const decoded=decodeMidiNotes(bytes),events=parseMidi(bytes);
assert.equal(decoded.header.format,1);assert.equal(decoded.header.numTracks,5);assert.equal(decoded.header.ticksPerBeat,480);assert.equal(decoded.noteStarts,648);
assert.equal(decoded.tracks[0].notes.length,0);assert.equal(events.tracks[0].find(e=>e.type==='setTempo').microsecondsPerBeat,500000);
const meter=events.tracks[0].find(e=>e.type==='timeSignature');assert.equal(meter.numerator,4);assert.equal(meter.denominator,4);
const sections=[['intro',0,16],['build',16,16],['break',32,16],['drop',48,64],['outro',112,16]],sort=(a,b)=>a.startTick-b.startTick||a.channel-b.channel||a.pitch-b.pitch;
const summaries=[];
for(let index=0;index<template.tracks.length;index++){
 const source=template.tracks[index],actual=decoded.tracks[index+1],expected=[];
 assert.equal(events.tracks[index+1].find(e=>e.type==='trackName').text,source.name);
 for(const[key,start,length]of sections){const clip=source.clips.find(c=>c.section===key);for(let offset=0;offset<length;offset+=8)for(const n of clip.notes)expected.push({channel:n.channel,pitch:n.pitch,startTick:(start+offset+n.step/4)*480,endTick:(start+offset+n.step/4+n.duration)*480,durationTicks:n.duration*480,velocity:n.velocity,releaseVelocity:0});}
 assert.deepEqual(actual.notes,expected.sort(sort));assert.deepEqual(actual.anomalies,[]);assert.equal(actual.lastTick,61440);
 summaries.push({name:source.name,notes:actual.notes.length,channels:actual.channels,endTick:actual.lastTick});
}
let tick=0;const markers=[];for(const event of events.tracks[0]){tick+=event.deltaTime;if(event.type==='marker')markers.push({tick,text:event.text});}
assert.deepEqual(markers,[...sections.map(([key,start])=>({tick:start*480,text:template.sections.find(s=>s.key===key).name})),{tick:61440,text:'End'}]);
assert.equal(tick,61440);
for(const cut of [1,Math.floor(bytes.length/2),bytes.length-1])assert.throws(()=>decodeMidiNotes(bytes.subarray(0,cut)));
let nativeCalls=0;
const bridge={connected:false,state:null,async call(){nativeCalls++;throw Error('BITWIG_CALL_FORBIDDEN_FOR_OWN_FILE_INSPECTION');}};
const mcp=createMcp(createService(bridge)),client=new Client({name:'owned-mvp-smf1-file-proof',version:'20261018'}),[a,b]=InMemoryTransport.createLinkedPair();
let receipt;try{await Promise.all([mcp.connect(a),client.connect(b)]);receipt=(await client.callTool({name:'bitwig_inspect_midi_file',arguments:{filePath:item.path}})).structuredContent;}finally{await client.close();await mcp.close();}
assert.equal(nativeCalls,0);assert.equal(receipt.success,true);assert.equal(receipt.verified,true);assert.equal(receipt.state,'LOCAL_FILE_VERIFIED');assert.equal(receipt.decoded.noteStarts,648);assert.equal(receipt.decoded.header.format,1);assert.deepEqual(receipt.decoded,decoded);assert.equal(receipt.rawMetadataExposed??receipt.decoded.rawMetadataExposed,false);
assert.equal(sha(await readFile(item.path)),item.sha256);
const proof={timestamp:new Date().toISOString(),status:'SMF1_ALL_648_NOTES_AND_TIMELINE_METADATA_INDEPENDENTLY_PARSED_AND_MCP_HOST_INSPECTED',file:item,format:1,ppq:480,tracks:summaries,conductorTracks:1,expandedNotes:648,markers,endBeat:128,endTick:61440,hostTool:'bitwig_inspect_midi_file',hostSdkTransport:'InMemoryTransport',hostReceipt:receipt,truncatedFilesRejected:3,nativeCalls,bitwigImportVerified:false,bitwigArrangerTimelineVerified:false,bitwigSaveReopenVerified:false,audioVerified:false,fullGoalComplete:false};
await writeFile('docs/MUSIC_MVP_MIDI_CONTENT_VERIFIED_20261018.json',JSON.stringify(proof,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({status:proof.status,notes:648,noteTracks:4,markers:markers.length,hostVerified:receipt.verified,nativeCalls}));
