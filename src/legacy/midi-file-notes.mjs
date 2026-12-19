import {z} from 'zod';
import {parseMidi} from 'midi-file';
import {open,lstat,realpath} from 'node:fs/promises';
import {isAbsolute,resolve,parse,join,extname} from 'node:path';
import {createHash} from 'node:crypto';
import {DomainError} from './core.mjs';
import {batchScope} from './batch.mjs';
import {executeNoteGenerationPlan} from './note-generation.mjs';

export const MIDI_LIMITS=Object.freeze({bytes:1048576,tracks:64,events:16384,payloadBytes:16384,notes:4096});
const fail=(code,message)=>{throw new DomainError(code,message);};
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const integer=(min,max)=>z.number().int().min(min).max(max);
const filePath=z.string().min(1).max(4096);
export const inspectMidiFileSchema={filePath};
export const importMidiNotesSchema={filePath,expectedFileSha256:z.string().regex(/^[a-f0-9]{64}$/),sourceTrack:integer(0,63),sourceChannel:integer(0,15),sourceStartTick:integer(0,0x0fffffff).default(0),targetStartStep:integer(0,127).default(0),stepSizeBeats:z.number().finite().min(1/32767).max(32),expectedScope:batchScope,cursor:z.enum(['track','selection']).default('track'),context:z.string().min(1).max(32768),channel:integer(0,15).default(0),acknowledgeRelativeGrid:z.literal(true),acknowledgeBasicNotesOnly:z.literal(true),confirm:z.literal(true),dryRun:z.boolean().default(false)};

// The upstream parser deliberately tolerates short reads. Validate framing and
// resource bounds before invoking it; retain upstream event decoding semantics.
export function validateMidiFraming(bytes){
 if(!Buffer.isBuffer(bytes)||bytes.length<14||bytes.length>MIDI_LIMITS.bytes)fail('MIDI_FILE_LIMIT','SMF-Dateigröße außerhalb des begrenzten Lesefensters.');
 if(!bytes.subarray(0,4).equals(Buffer.from('MThd'))||bytes.readUInt32BE(4)!==6)fail('INVALID_MIDI_FILE','Exakter SMF-Header mit sechs Nutzbytes erforderlich.');
 const format=bytes.readUInt16BE(8),tracks=bytes.readUInt16BE(10),division=bytes.readUInt16BE(12);
 if(format>2||tracks<1||tracks>MIDI_LIMITS.tracks||format===0&&tracks!==1||division===0||division&0x8000&&(![24,25,29,30].includes(256-(division>>8))||!(division&255)))fail('INVALID_MIDI_FILE','Format, Trackanzahl oder Zeitteilung ist ungültig.');
 let offset=14,totalEvents=0;
 for(let t=0;t<tracks;t++){
  if(offset+8>bytes.length||!bytes.subarray(offset,offset+4).equals(Buffer.from('MTrk')))fail('INVALID_MIDI_FILE','Angekündigter SMF-Track fehlt.');
  const length=bytes.readUInt32BE(offset+4);offset+=8;const end=offset+length;
  if(end>bytes.length||!length)fail('INVALID_MIDI_FILE','Tracklänge überschreitet Dateigrenze oder Track ist leer.');
  let running=0,ended=false;
  const byte=()=>{if(offset>=end)fail('INVALID_MIDI_FILE','Abgeschnittenes MIDI-Ereignis.');return bytes[offset++];};
  const vlq=()=>{let n=0;for(let i=0;i<4;i++){const b=byte();n=n*128+(b&127);if(!(b&128))return n;}fail('INVALID_MIDI_FILE','Variable Länge überschreitet vier Bytes.');};
  while(offset<end){
   if(++totalEvents>MIDI_LIMITS.events)fail('MIDI_FILE_LIMIT','Zu viele MIDI-Ereignisse.');
   vlq();let status=byte(),first=null;
   if(status<128){if(!running)fail('INVALID_MIDI_FILE','Running Status ohne vorherigen Kanalstatus.');first=status;status=running;}
   if(status>=128&&status<=239){running=status;const count=[12,13].includes(status>>4)?1:2;for(let i=0;i<count;i++){const n=i===0&&first!==null?first:byte();if(n>127)fail('INVALID_MIDI_FILE','MIDI-Datenbyte besitzt gesetztes Statusbit.');}}
   else if(status===255||status===240||status===247){running=0;const meta=status===255?byte():null,len=vlq();if(len>MIDI_LIMITS.payloadBytes)fail('MIDI_FILE_LIMIT','Meta-/SysEx-Nutzdaten überschreiten Parsergrenze.');if(offset+len>end)fail('INVALID_MIDI_FILE','Meta-/SysEx-Länge überschreitet Track.');offset+=len;if(meta===47){if(len!==0||offset!==end)fail('INVALID_MIDI_FILE','EndOfTrack muss das letzte Ereignis mit Länge null sein.');ended=true;}}
   else fail('INVALID_MIDI_FILE','Nicht unterstützter SMF-Systemstatus.');
  }
  if(!ended)fail('INVALID_MIDI_FILE','Track ohne EndOfTrack.');
 }
 if(offset!==bytes.length)fail('INVALID_MIDI_FILE','Zusätzliche oder nicht angekündigte Dateichunks.');
 return{format,tracks,division,totalEvents};
}

export function decodeMidiNotes(bytes){
 const framing=validateMidiFraming(bytes);let midi;
 try{midi=parseMidi(bytes);}catch{fail('INVALID_MIDI_FILE','SMF-Ereignisse konnten nicht konsistent dekodiert werden.');}
 if(midi.tracks.length!==framing.tracks)fail('INVALID_MIDI_FILE','Parser-Trackanzahl stimmt nicht.');
 let totalNotes=0;
 const tracks=midi.tracks.map((events,index)=>{
  let tick=0;const counts={},active=new Map(),notes=[],anomalies=[],channels=new Set();
  for(const event of events){tick+=event.deltaTime;if(!Number.isSafeInteger(tick)||tick>0x0fffffff)fail('MIDI_FILE_LIMIT','Kumulierte Tickposition überschreitet den Importbereich.');counts[event.type]=(counts[event.type]??0)+1;
   if(Number.isInteger(event.channel))channels.add(event.channel);
   if(!['noteOn','noteOff'].includes(event.type))continue;
   const key=event.channel+':'+event.noteNumber;
   if(event.type==='noteOn'){
    if(++totalNotes>MIDI_LIMITS.notes)fail('MIDI_FILE_LIMIT','Zu viele Notenstarts.');
    if(active.has(key)){anomalies.push({channel:event.channel,pitch:event.noteNumber,kind:'overlapping_same_pitch',tick});continue;}
    active.set(key,{channel:event.channel,pitch:event.noteNumber,startTick:tick,velocity:event.velocity});
   }else{const start=active.get(key);if(!start){anomalies.push({channel:event.channel,pitch:event.noteNumber,kind:'unmatched_note_off',tick});continue;}active.delete(key);if(tick<=start.startTick){anomalies.push({channel:event.channel,pitch:event.noteNumber,kind:'nonpositive_duration',tick});continue;}notes.push({...start,endTick:tick,durationTicks:tick-start.startTick,releaseVelocity:event.velocity});}
  }
  for(const n of active.values())anomalies.push({channel:n.channel,pitch:n.pitch,kind:'dangling_note_on',tick:n.startTick});
  notes.sort((a,b)=>a.startTick-b.startTick||a.channel-b.channel||a.pitch-b.pitch);
  return{index,eventCount:events.length,eventTypes:counts,channels:[...channels].sort((a,b)=>a-b),lastTick:tick,notes,anomalies};
 });
 return{header:midi.header,tracks,eventCount:framing.totalEvents,noteStarts:totalNotes,limits:MIDI_LIMITS,rawMetadataExposed:false};
}

const identity=s=>[s.dev,s.ino,s.size,s.mtimeNs,s.ctimeNs].map(String).join(':');
async function checkedPath(input){
 if(!isAbsolute(input)||/^[/\\]{2}/.test(input)||!['.mid','.midi'].includes(extname(input).toLowerCase())||input.includes('\0'))fail('INVALID_MIDI_PATH','Expliziter absoluter lokaler .mid/.midi-Pfad erforderlich.');
 const path=resolve(input),root=parse(path).root;
 if(path.slice(root.length).includes(':'))fail('INVALID_MIDI_PATH','Alternative Datenströme sind nicht zulässig.');
 let current=root;for(const part of path.slice(root.length).split(/[/\\]/).filter(Boolean)){current=join(current,part);const stat=await lstat(current,{bigint:true});if(stat.isSymbolicLink()||current!==path&&!stat.isDirectory()||resolve(await realpath(current))!==resolve(current))fail('INVALID_MIDI_PATH','Symlinks, Junctions und nichtkanonische Pfadkomponenten sind nicht zulässig.');}
 return path;
}
export async function readMidiFile(input,{expectedSha256,signal}={}){
 let handle;
 try{
  if(signal?.aborted)fail('REQUEST_CANCELLED','MIDI-Dateiabfrage abgebrochen.');
  const path=await checkedPath(input),before=await lstat(path,{bigint:true});
  if(!before.isFile()||before.size<14n||before.size>BigInt(MIDI_LIMITS.bytes))fail('MIDI_FILE_LIMIT','Reguläre SMF-Datei innerhalb der Größenbegrenzung erforderlich.');
  handle=await open(path,'r');const opened=await handle.stat({bigint:true});if(identity(before)!==identity(opened))fail('MIDI_FILE_CHANGED','Datei während Öffnung geändert.');
  const size=Number(before.size),bytes=Buffer.alloc(size),again=Buffer.alloc(size);
  const first=await handle.read(bytes,0,size,0),second=await handle.read(again,0,size,0);
  const after=await handle.stat({bigint:true});await checkedPath(input);const named=await lstat(path,{bigint:true});
  if(first.bytesRead!==size||second.bytesRead!==size||!bytes.equals(again)||identity(opened)!==identity(after)||identity(after)!==identity(named))fail('MIDI_FILE_CHANGED','Dateiidentität oder wiederholtes Byte-Rücklesen änderte sich.');
  const file={path,bytes:size,sha256:sha(bytes),stableByteReadVerified:true,atomicFilesystemSnapshot:false};
  if(expectedSha256&&file.sha256!==expectedSha256)fail('MIDI_FILE_HASH_MISMATCH','Datei stimmt nicht mit dem ausdrücklich erwarteten SHA256 überein.');
  if(signal?.aborted)fail('REQUEST_CANCELLED','MIDI-Dateiabfrage abgebrochen.');
  return{file,decoded:decodeMidiNotes(bytes)};
 }catch(e){if(e instanceof DomainError)throw e;fail('MIDI_FILE_READ_FAILED','Explizite lokale MIDI-Datei konnte nicht sicher gelesen werden.');}finally{await handle?.close();}
}
const limits=()=>({nativeBitwigVerified:false,fullClipVerified:false,absoluteCoordinatesVerified:false,stepSizeObserved:false,audioVerified:false,persistenceVerified:false,undoVerified:false});
export async function inspectMidiFile(_service,input,options={}){
 try{const a=z.object(inspectMidiFileSchema).strict().parse(input),data=await readMidiFile(a.filePath,options);return{success:true,verified:true,executed:false,executionUnknown:false,state:'LOCAL_FILE_VERIFIED',verificationScope:'stable_local_file_bytes_and_bounded_smf_structure_and_basic_note_pairs',...data,...limits()};}
 catch(e){return{success:false,verified:false,executed:false,executionUnknown:false,state:'MIDI_FILE_INSPECTION_STOPPED',error:{code:e instanceof z.ZodError?'INVALID_ARGUMENTS':e.code??'MIDI_FILE_READ_FAILED',message:e instanceof DomainError?e.message:'MIDI-Dateiauftrag ungültig.'},...limits()};}
}
export function planMidiImport(decoded,input){
 const a=z.object(importMidiNotesSchema).strict().parse(input),track=decoded.tracks[a.sourceTrack];
 if(![0,1].includes(decoded.header.format)||!Number.isInteger(decoded.header.ticksPerBeat)||decoded.header.ticksPerBeat<=0)fail('MIDI_TIME_BASE_UNSUPPORTED','Import verlangt synchrones SMF-Format 0/1 mit PPQ; SMPTE/Format 2 bleiben Inspektion.');
 if(!track)fail('MIDI_SOURCE_NOT_FOUND','Ausgewählter Quelldateitrack fehlt.');
 if(track.anomalies.some(n=>n.channel===a.sourceChannel))fail('MIDI_NOTE_PAIRING_AMBIGUOUS','Quellkanal enthält überlappende, fehlende oder nichtpositive NoteOn/Off-Paare.');
 const source=track.notes.filter(n=>n.channel===a.sourceChannel);
 if(!source.length||source.length>128)fail('MIDI_NOTE_LIMIT','Ein bis 128 Basisnoten des expliziten Quellkanals erforderlich.');
 const notes=source.map(n=>{
  const position=a.targetStartStep+(n.startTick-a.sourceStartTick)/(decoded.header.ticksPerBeat*a.stepSizeBeats),step=Math.round(position),duration=n.durationTicks/decoded.header.ticksPerBeat;
  if(Math.abs(position-step)>1e-9)fail('MIDI_ONSET_NOT_REPRESENTABLE','Quellstart ist im ausdrücklich gewählten Raster nicht exakt darstellbar; keine Rundung.');
  if(step<0||step>127||duration>4096)fail('MIDI_IMPORT_OUTSIDE_GRID','Vollständiger Importplan verlässt das begrenzte Raster oder Dauerintervall.');
  return{channel:a.channel,step,pitch:n.pitch,velocity:n.velocity,duration};
 });
 if(new Set(notes.map(n=>n.step+':'+n.pitch)).size!==notes.length)fail('MIDI_IMPORT_COLLISION','Mehrere Quellnoten treffen dieselbe Zielzelle.');
 const pitches=[...new Set(notes.map(n=>n.pitch))],first=Math.min(...notes.map(n=>n.step)),last=Math.max(...notes.map(n=>n.step)),cells=[];
 for(let step=first;step<=last;step++)for(const pitch of pitches)cells.push({step,pitch});
 return{arguments:a,notes,cells,metadata:{sourceTrack:a.sourceTrack,sourceChannel:a.sourceChannel,sourceStartTick:a.sourceStartTick,targetStartStep:a.targetStartStep,callerStepSizeBeats:a.stepSizeBeats,sourceTicksPerBeat:decoded.header.ticksPerBeat,selectedSourceNotes:source,omittedEventTypes:decoded.tracks.map(t=>({track:t.index,types:Object.fromEntries(Object.entries(t.eventTypes).filter(([k])=>!['noteOn','noteOff','endOfTrack'].includes(k)))})),otherSourceNotesOmitted:decoded.tracks.reduce((n,t)=>n+t.notes.length,0)-source.length,releaseVelocityImported:false,tempoImported:false,timeSignatureImported:false,expressionsImported:false,fullMidiFileImported:false,playbackConditionsImported:false,absolutePitchVerified:false,pitchMapping:'source_midi_note_number_to_current_relative_grid_row',overlapOutsideProtectedOnsetSpanVerified:false}};
}
export async function importMidiNotes(service,input,options={}){
 let file;
 try{const a=z.object(importMidiNotesSchema).strict().parse(input),data=await readMidiFile(a.filePath,{...options,expectedSha256:a.expectedFileSha256});file=data.file;const plan=planMidiImport(data.decoded,a);const result=await executeNoteGenerationPlan(service,plan,{...options,operation:'importMidiNotes',pagedCoverage:true});return{...result,file,nativeBitwigVerified:false,fileContentSnapshotUsed:true,fileAfterImportUnchangedVerified:false,undoVerified:false};}
 catch(e){return{success:false,verified:false,executed:false,executionUnknown:false,state:'MIDI_IMPORT_STOPPED',...(file?{file}:{}),error:{code:e instanceof z.ZodError?'INVALID_ARGUMENTS':e.code??'MIDI_IMPORT_FAILED',message:e instanceof DomainError?e.message:'MIDI-Importauftrag ungültig.'},...limits()};}
}
export const midiFileExamples=[['bitwig_inspect_midi_file',{filePath:'C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/release-candidates/note-preflight-evidence-20261010/logs/note-exports/example.mid'}],['bitwig_import_midi_notes',{filePath:'C:/Users/JeXTCy-Razer/source/bitwig-api-mcp/release-candidates/note-preflight-evidence-20261010/logs/note-exports/example.mid',expectedFileSha256:'0'.repeat(64),sourceTrack:0,sourceChannel:0,stepSizeBeats:.25,expectedScope:{project:'DISPOSABLE_TEST_PROJECT',projectRootId:'ROOT_FROM_READBACK',extensionInstanceId:'00000000-0000-4000-8000-000000000000',buildId:'0'.repeat(64)},context:'CONTEXT_FROM_FRESH_GET_NOTES',acknowledgeRelativeGrid:true,acknowledgeBasicNotesOnly:true,confirm:true,dryRun:true}]];
