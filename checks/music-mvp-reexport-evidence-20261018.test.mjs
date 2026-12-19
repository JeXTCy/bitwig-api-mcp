import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {fileURLToPath} from 'node:url';
import {parseMidi,writeMidi} from '../release-candidates/note-preflight-evidence-20261010/node_modules/midi-file/index.js';
import {compareMvpArrangerMidi,inspectOwnedMvpReexport} from '../scripts/music-mvp-reexport-evidence-20261018.mjs';
const template=JSON.parse(await readFile(new URL('../docs/MUSIC_MVP_20261025_OFFLINE_TEMPLATE.json',import.meta.url),'utf8'));
const path=new URL('../logs/music-mvp-20261025/MCP MVP 32 Bars.mid',import.meta.url),bytes=await readFile(path);
const altered=fn=>{const m=parseMidi(bytes);fn(m);return Buffer.from(writeMidi(m,{running:false}));};
const first=m=>m.tracks[1].find(e=>e.type==='noteOn');
test('actual owned source file matches all notes without claiming Bitwig roundtrip',()=>{
 const r=compareMvpArrangerMidi(bytes,template);assert.equal(r.noteCount,648);assert.equal(r.allFileBasicNotesMatched,true);for(const k of ['nativeReexportOriginVerified','bitwigImportVerified','bitwigSaveReopenVerified','persistenceVerified','clipBoundariesVerified','markersVerified','tempoVerified','noteExpressionsVerified'])assert.equal(r[k],false);
});
test('different PPQ with exactly scaled ticks and shuffled tracks preserves musical positions',()=>{
 const actual=altered(m=>{m.header.ticksPerBeat=960;for(const t of m.tracks)for(const e of t)e.deltaTime*=2;m.tracks=[m.tracks[3],m.tracks[1],m.tracks[4],m.tracks[0],m.tracks[2]];});
 const r=compareMvpArrangerMidi(actual,template);assert.equal(r.ppq,960);assert.equal(r.noteCount,648);
});
for(const[field,value]of [['noteNumber',99],['velocity',1],['channel',1]])test('changed '+field+' rejected',()=>{
 assert.throws(()=>compareMvpArrangerMidi(altered(m=>{first(m)[field]=value;}),template));
});
test('unrequested note duration change rejected',()=>{
 assert.throws(()=>compareMvpArrangerMidi(altered(m=>{m.tracks[1].find(e=>e.type==='noteOff').deltaTime++;}),template),/NOTE_CONTENT/);
});
test('absolute track shift rejected even when all durations remain the same',()=>{
 assert.throws(()=>compareMvpArrangerMidi(altered(m=>{first(m).deltaTime+=480;}),template),/NOTE_CONTENT/);
});
test('missing note track rejected',()=>{
 assert.throws(()=>compareMvpArrangerMidi(altered(m=>{m.tracks.pop();}),template),/MISSING_NOTE_TRACK/);
});
test('duplicated named note track rejected',()=>{
 assert.throws(()=>compareMvpArrangerMidi(altered(m=>{m.tracks.push(m.tracks[1]);}),template),/DUPLICATE_NOTE_TRACK/);
});
test('wrong or missing track name rejected instead of guessing from index',()=>{
 for(const rename of ['Wrong',''])assert.throws(()=>compareMvpArrangerMidi(altered(m=>{m.tracks[1].find(e=>e.type==='trackName').text=rename;}),template),/UNKNOWN_NOTE_TRACK/);
});
test('merged format0 cannot prove four-track identity',()=>{
 assert.throws(()=>compareMvpArrangerMidi(altered(m=>{m.header.format=0;m.tracks=[m.tracks[1]];}),template),/PPQ_MULTITRACK_REQUIRED/);
});
test('unpaired added note is not silently dropped',()=>{
 assert.throws(()=>compareMvpArrangerMidi(altered(m=>{m.tracks[1].splice(2,0,{deltaTime:0,type:'noteOn',channel:0,noteNumber:99,velocity:100});}),template),/NOTE_PAIRING_AMBIGUOUS/);
});
test('MIDI tempo and controllers remain explicitly outside basic-note proof',()=>{
 const r=compareMvpArrangerMidi(altered(m=>{m.tracks[0].find(e=>e.type==='setTempo').microsecondsPerBeat=600000;m.tracks[1].splice(1,0,{deltaTime:0,type:'controller',channel:0,controllerType:1,value:3});}),template);
 assert.equal(r.tempoVerified,false);assert.equal(r.noteExpressionsVerified,false);assert.ok(r.omittedEventTypes.some(t=>t.eventTypes.controller===1));
});
test('owned stable byte reader checks actual file but cannot attest native provenance',async()=>{
 const r=await inspectOwnedMvpReexport(fileURLToPath(path),template);assert.equal(r.file.stableByteReadVerified,true);assert.equal(r.nativeReexportOriginVerified,false);
});
test('reader rejects outside owned output directory before touching the path',async()=>{
 await assert.rejects(inspectOwnedMvpReexport('C:/NOT_OWNED/personal.mid',template),/PATH_OUTSIDE_OWN_DIRECTORY/);
});
