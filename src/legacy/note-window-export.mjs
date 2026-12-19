import {z} from 'zod';
import {mkdir,lstat,realpath,open} from 'node:fs/promises';
import {resolve,dirname,join,parse} from 'node:path';
import {randomUUID,createHash} from 'node:crypto';
import {batchScope} from './batch.mjs';
import {noteCellsSchema} from './note-grid-schema.mjs';
import {DomainError} from './core.mjs';
import {inventoryScope} from './inventory-scope.mjs';
import {navigationEvidence,navigationUnknown} from './navigation-evidence.mjs';
import {readMidiFile} from './midi-file-notes.mjs';
import {validateNoteExportSample,verifyExportGetter} from './note-export-evidence.mjs';
export const noteWindowExportSchema={expectedScope:batchScope,cursor:z.enum(['track','selection']).default('track'),context:z.string().min(1),channel:z.number().int().min(0).max(15).default(0),cells:noteCellsSchema.optional(),stepSizeBeats:z.number().finite().min(1/960).max(32),acknowledgeRelativeGrid:z.literal(true),render:z.literal('basic_notes_without_expressions_or_playback_conditions'),filename:z.string().regex(/^[A-Za-z0-9][A-Za-z0-9 _-]{0,100}\.mid$/).refine(n=>!/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9]) *\.mid$/i.test(n),'Windows-Gerätenamen sind keine Exportdateinamen.').optional(),confirm:z.literal(true),dryRun:z.boolean().default(false)};
const fail=(code,message)=>{throw new DomainError(code,message);},sha=b=>createHash('sha256').update(b).digest('hex'),ppq=960;
const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const ticks=beats=>{const t=beats*ppq;if(!Number.isFinite(t)||Math.abs(t-Math.round(t))>1e-6||!integer(Math.round(t),0,0x0fffffff))fail('MIDI_TIME_NOT_REPRESENTABLE','Notenzeit passt nicht exakt zum begrenzten960PPQ-Raster.');return Math.round(t);};
function variable(n){const bytes=[n&127];while((n>>>=7)>0)bytes.unshift((n&127)|128);return Buffer.from(bytes);}
// Render only explicit current-window coordinates. API25 exposes no absolute
// step/key offsets or observed step-size getter, so those are never inferred.
export function encodeNoteWindow(notes,stepSizeBeats,channel){
 if(!Array.isArray(notes)||notes.length<1||notes.length>4096||!Number.isFinite(stepSizeBeats)||stepSizeBeats<=0||!integer(channel,0,15))fail('INVALID_NOTE_EXPORT','Export benötigt1..4096 gültige NoteOn-Zellen.');
 const events=[],seen=new Set(),ranges=new Map();let velocityQuantized=0;
 for(const n of notes){
  if(n.state!=='NoteOn'||n.channel!==channel||!integer(n.step,0,127)||!integer(n.pitch,0,127)||!Number.isFinite(n.velocity)||n.velocity<=0||n.velocity>1||!Number.isFinite(n.duration)||n.duration<=0)fail('INVALID_NOTE_EXPORT','Ungültige Basisnote im öffentlichen Raster-Sample.');
  const key=n.step+':'+n.pitch;if(seen.has(key))fail('INVALID_NOTE_EXPORT','Doppelte NoteOn-Koordinate.');seen.add(key);
  const start=ticks(n.step*stepSizeBeats),duration=ticks(n.duration),end=start+duration;if(duration<1||!integer(end,1,0x0fffffff))fail('MIDI_TIME_NOT_REPRESENTABLE','Notendauer oder Endzeit außerhalb des MIDI-Rasters.');
  const velocity=Math.round(n.velocity*127);if(velocity<1)fail('MIDI_VELOCITY_NOT_REPRESENTABLE','NoteOn-Velocity würde als NoteOff interpretiert.');if(Math.abs(velocity/127-n.velocity)>1e-9)velocityQuantized++;
  const release=Number.isFinite(n.releaseVelocity)&&n.releaseVelocity>=0&&n.releaseVelocity<=1?Math.round(n.releaseVelocity*127):0;
  const pitchRanges=ranges.get(n.pitch)??[];pitchRanges.push({start,end});ranges.set(n.pitch,pitchRanges);
  events.push({tick:start,order:1,pitch:n.pitch,bytes:Buffer.from([0x90|channel,n.pitch,velocity])},{tick:end,order:0,pitch:n.pitch,bytes:Buffer.from([0x80|channel,n.pitch,release])});
 }
 for(const windows of ranges.values()){windows.sort((a,b)=>a.start-b.start);for(let i=1;i<windows.length;i++)if(windows[i].start<windows[i-1].end)fail('MIDI_OVERLAPPING_SAME_PITCH','Überlappende gleich hohe Noten desselben Kanals haben keine eindeutigeNoteOff-Zuordnung.');}
 events.sort((a,b)=>a.tick-b.tick||a.order-b.order||a.pitch-b.pitch);let previous=0;const chunks=[];for(const e of events){chunks.push(variable(e.tick-previous),e.bytes);previous=e.tick;}chunks.push(Buffer.from([0,0xff,0x2f,0]));
 const data=Buffer.concat(chunks),header=Buffer.alloc(22);header.write('MThd');header.writeUInt32BE(6,4);header.writeUInt16BE(0,8);header.writeUInt16BE(1,10);header.writeUInt16BE(ppq,12);header.write('MTrk',14);header.writeUInt32BE(data.length,18);
 return {bytes:Buffer.concat([header,data]),noteCount:notes.length,ppq,format:0,velocityQuantized,eventCount:events.length,endTick:previous};
}
async function canonicalParents(path){for(let p=resolve(path);;p=dirname(p)){try{const st=await lstat(p);if(st.isSymbolicLink()||!st.isDirectory()||await realpath(p)!==p)fail('INVALID_EXPORT_DIRECTORY','Exportverzeichnis enthält eine Umleitung oder ist nicht kanonisch.');}catch(e){if(e.code!=='ENOENT')throw e;}if(p===parse(p).root)break;}}
export async function exportNoteWindow(service,input,{directory=resolve(import.meta.dirname,'../logs/note-exports'),signal}={}){
 const s=navigationEvidence(service);let filePath,created=false,written=false,nativeSample,sampleValidated=false;
 const base=()=>({dawMutationsSubmitted:0,fileCreated:created,fileWritten:written,...(created?{filePath}:{}),fullClipExportVerified:false,absoluteCoordinatesVerified:false,stepSizeObserved:false,bitwigPlaybackConditionsExported:false,noteExpressionsExported:false,bitwigReimportVerified:false,atomic:false,noAutomaticRetry:true});
 try{
  const a=z.object(noteWindowExportSchema).strict().parse(input),check=()=>{if(signal?.aborted)fail('REQUEST_CANCELLED','MIDI-Export abgebrochen.');const b=s.bridge;if(!b.connected||b.compatible!==true)fail('EXTENSION_NOT_CONNECTED','Export benötigt verbundene passende Extension.');if(b.state?.buildId!==a.expectedScope.buildId||b.state?.extensionInstanceId!==a.expectedScope.extensionInstanceId)fail('STALE_TARGET','Export-Build oder Instanz geändert.');};
  check();const read=async p=>{check();const r=verifyExportGetter(await s.read(p));check();return r;},scope=await inventoryScope({read},s.bridge);if(scope.anchor.project!==a.expectedScope.project||scope.anchor.projectRootId!==a.expectedScope.projectRootId)fail('STALE_TARGET','Export-Projekt stimmt nicht.');
  check();nativeSample=await s.call({op:'notes',cursor:a.cursor,channel:a.channel,context:a.context,...(a.cells?{cells:a.cells}:{})});check();const d=validateNoteExportSample(nativeSample,a);sampleValidated=true;
  await scope.check();check();const midi=encodeNoteWindow(d.notes,a.stepSizeBeats,a.channel),metadata={sourceContext:a.context,sourceReadAt:d.readAt,sourceReadScope:d.readScope,sourceCompleteCursorWindow:d.completeCursorWindow,scope:scope.anchor,cursor:a.cursor,channel:a.channel,noteCount:midi.noteCount,format:0,ppq:midi.ppq,stepSizeBeatsRequested:a.stepSizeBeats,coordinateConvention:'window_steps_from_zero_and_window_pitch_used_as_MIDI_note_number',velocityQuantizedNotes:midi.velocityQuantized,sha256:sha(midi.bytes),bytes:midi.bytes.length};
  if(a.dryRun)return {...base(),...metadata,success:true,verified:false,executed:false,executionUnknown:false,state:'NOTE_WINDOW_EXPORT_PLAN_VALIDATED',nativeNoteSampleVerified:true};
  await canonicalParents(directory);await mkdir(directory,{recursive:true});await canonicalParents(directory);filePath=join(directory,a.filename??('note-window-'+randomUUID()+'.mid'));await scope.check();check();
  // Exclusive creation keeps prior exports intact. A partial output after an
  // I/O failure is preserved and reported; no automatic unlink or retry.
  const handle=await open(filePath,'wx');created=true;try{await handle.writeFile(midi.bytes);written=true;await handle.sync();}finally{await handle.close();}
  const readback=await readMidiFile(filePath,{expectedSha256:metadata.sha256,signal}),decoded=readback.decoded;
  const expected=d.notes.map(n=>({channel:a.channel,pitch:n.pitch,startTick:ticks(n.step*a.stepSizeBeats),endTick:ticks(n.step*a.stepSizeBeats)+ticks(n.duration),durationTicks:ticks(n.duration),velocity:Math.round(n.velocity*127),releaseVelocity:Number.isFinite(n.releaseVelocity)&&n.releaseVelocity>=0&&n.releaseVelocity<=1?Math.round(n.releaseVelocity*127):0})).sort((x,y)=>x.startTick-y.startTick||x.channel-y.channel||x.pitch-y.pitch);
  if(decoded.header.format!==0||decoded.header.ticksPerBeat!==ppq||decoded.tracks.length!==1||decoded.tracks[0].anomalies.length||JSON.stringify(decoded.tracks[0].notes.map(n=>Object.fromEntries(Object.keys(expected[0]).map(k=>[k,n[k]]))))!==JSON.stringify(expected))fail('EXPORT_FILE_CHANGED','Unabhängiger SMF-Parser bestätigt Basisnotenplan nicht.');await canonicalParents(directory);
  return {...base(),...metadata,success:true,verified:true,executed:true,executionUnknown:false,state:'LOCAL_MIDI_FILE_BYTES_VERIFIED',nativeNoteSampleVerified:true,fileBytesVerified:true,fileReadback:readback.file,decodedBasicNotesVerified:true,sourceStillCurrentVerified:false};
 }catch(e){const unknown=navigationUnknown(s);return {...base(),success:false,verified:false,executed:created?true:unknown?null:false,executionUnknown:unknown,state:unknown?'EXECUTION_UNKNOWN':'NOTE_WINDOW_EXPORT_STOPPED',nativeNoteSampleVerified:sampleValidated,error:{code:unknown?'EXECUTION_UNKNOWN':e instanceof z.ZodError?'INVALID_ARGUMENTS':e.code||'NOTE_EXPORT_FAILED',message:e instanceof DomainError?e.message:'MIDI-Fensterexport konnte nicht sicher abgeschlossen werden.'}};}
}
