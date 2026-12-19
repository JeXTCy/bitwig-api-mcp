import {readFile} from 'node:fs/promises';
import {resolve,relative,isAbsolute,sep} from 'node:path';
import {createHash} from 'node:crypto';
import {parseMidi} from '../release-candidates/note-preflight-evidence-20261010/node_modules/midi-file/index.js';
import {readMidiFile,decodeMidiNotes} from '../release-candidates/note-preflight-evidence-20261010/src/midi-file-notes.mjs';

const sections=[['intro',0,16],['build',16,16],['break',32,16],['drop',48,64],['outro',112,16]];
const sha=b=>createHash('sha256').update(b).digest('hex');
const requireFact=(v,code)=>{if(!v){const error=new Error(code);error.code=code;throw error;}};
const byNote=(a,b)=>a.startTick-b.startTick||a.channel-b.channel||a.pitch-b.pitch||a.durationTicks-b.durationTicks||a.velocity-b.velocity;

/** Compare ALL file notes, not just the 128-step controller window.
 * Never infer native export provenance, clip boundaries or persistence from it.
 */
export function compareMvpArrangerMidi(bytes,template){
 const decoded=decodeMidiNotes(bytes),raw=parseMidi(bytes),ppq=decoded.header.ticksPerBeat;
 requireFact(decoded.header.format===1&&Number.isSafeInteger(ppq)&&ppq>0,'MVP_REEXPORT_PPQ_MULTITRACK_REQUIRED');
 requireFact(template.tracks.length===4&&new Set(template.tracks.map(t=>t.name)).size===4,'MVP_EXPECTED_TRACKS_INVALID');
 const expectedNames=new Set(template.tracks.map(t=>t.name)),byName=new Map(),omittedEventTypes=[];
 for(const track of decoded.tracks){
  requireFact(track.anomalies.length===0,'MVP_REEXPORT_NOTE_PAIRING_AMBIGUOUS');
  const names=raw.tracks[track.index].filter(e=>e.type==='trackName').map(e=>e.text);
  const name=names[0];
  if(track.notes.length){requireFact(names.length===1&&expectedNames.has(name),'MVP_REEXPORT_UNKNOWN_NOTE_TRACK');requireFact(!byName.has(name),'MVP_REEXPORT_DUPLICATE_NOTE_TRACK');byName.set(name,track);}
  const omitted=Object.fromEntries(Object.entries(track.eventTypes).filter(([kind])=>!['noteOn','noteOff','endOfTrack','trackName'].includes(kind)));
  if(Object.keys(omitted).length)omittedEventTypes.push({track:track.index,eventTypes:omitted});
 }
 requireFact(byName.size===4,'MVP_REEXPORT_MISSING_NOTE_TRACK');
 const tracks=[];
 for(const source of template.tracks){
  const expected=[];
  for(const[key,start,length]of sections){const matches=source.clips.filter(c=>c.section===key);requireFact(matches.length===1&&Array.isArray(matches[0].notes),'MVP_EXPECTED_SECTION_INVALID');for(let offset=0;offset<length;offset+=8)for(const n of matches[0].notes){
   const startTick=(start+offset+n.step/4)*480,durationTicks=n.duration*480;
   requireFact(Number.isSafeInteger(startTick)&&Number.isSafeInteger(durationTicks)&&durationTicks>0&&Number.isInteger(n.channel)&&n.channel>=0&&n.channel<=15&&Number.isInteger(n.pitch)&&n.pitch>=0&&n.pitch<=127&&Number.isInteger(n.velocity)&&n.velocity>=1&&n.velocity<=127,'MVP_EXPECTED_NOTE_INVALID');
   expected.push({startTick,durationTicks,channel:n.channel,pitch:n.pitch,velocity:n.velocity});
  }}
  expected.sort(byNote);const track=byName.get(source.name),actual=[...track.notes].sort(byNote);requireFact(actual.length===expected.length,'MVP_REEXPORT_NOTE_COUNT');
  for(let i=0;i<expected.length;i++){const a=actual[i],e=expected[i];requireFact(a.channel===e.channel&&a.pitch===e.pitch&&a.velocity===e.velocity&&a.startTick*480===e.startTick*ppq&&a.durationTicks*480===e.durationTicks*ppq,'MVP_REEXPORT_NOTE_CONTENT');}
  tracks.push({name:source.name,noteCount:actual.length});
 }
 return{success:true,verified:true,verificationScope:'all_local_file_basic_notes_by_exact_track_name_and_absolute_beat_position',format:1,ppq,tracks,noteCount:decoded.noteStarts,allFileBasicNotesMatched:true,omittedEventTypes,clipBoundariesVerified:false,markersVerified:false,tempoVerified:false,noteExpressionsVerified:false,audioVerified:false,nativeReexportOriginVerified:false,bitwigImportVerified:false,bitwigSaveReopenVerified:false,persistenceVerified:false,nativeCalls:0};
}

/** Restrict the eventual file reader to this project's owned music directory. */
export async function inspectOwnedMvpReexport(filePath,template){
 const directory=resolve(import.meta.dirname,'../logs/music-mvp-20261025'),path=resolve(filePath),part=relative(directory,path);
 requireFact(part!==''&&!isAbsolute(part)&&part!=='..'&&!part.startsWith('..'+sep),'MVP_REEXPORT_PATH_OUTSIDE_OWN_DIRECTORY');
 const read=await readMidiFile(path),bytes=await readFile(path);
 requireFact(sha(bytes)===read.file.sha256,'MVP_REEXPORT_FILE_CHANGED');
 return{...compareMvpArrangerMidi(bytes,template),file:read.file,provenance:'local_file_only_separate_native_export_journal_required'};
}
