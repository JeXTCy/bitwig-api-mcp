import {z} from 'zod';
import {DomainError} from './core.mjs';
import {batchScope} from './batch.mjs';
import {executeNoteGenerationPlan} from './note-generation.mjs';
const integer=(min,max)=>z.number().int().min(min).max(max),duration=z.number().finite().positive().max(4096);
const common={expectedScope:batchScope,cursor:z.enum(['track','selection']).default('track'),context:z.string().min(1).max(32768),channel:integer(0,15).default(0),acknowledgeRelativeGrid:z.literal(true),confirm:z.literal(true),dryRun:z.boolean().default(false)};
export const chordProgressionSchema={...common,chords:z.array(z.object({step:integer(0,127),root:integer(0,127),intervals:z.array(integer(0,127)).min(1).max(128),inversion:integer(0,127).default(0),velocity:integer(1,127).default(100),durationBeats:duration}).strict()).min(1).max(128)};
export const arpeggioSchema={...common,pitches:z.array(integer(0,127)).min(1).max(128),order:z.enum(['up','down','upDown','downUp','given']).default('up'),octaves:integer(1,11).default(1),rotation:integer(0,255).default(0),onsets:integer(1,128),startStep:integer(0,127).default(0),strideSteps:integer(1,128).default(1),velocity:integer(1,127).default(100),durationBeats:duration};
const fail=(code,message)=>{throw new DomainError(code,message);};
function finish(a,notes,metadata){
 if(notes.length<1||notes.length>1024)fail('PATTERN_TOO_COMPLEX','Vollständiger Plan muss innerhalb der nativen Grenze von1..1024 Zielnoten liegen.');
 const keys=new Set();for(const n of notes){if(n.pitch<0||n.pitch>127||n.step<0||n.step>127)fail('PATTERN_OUTSIDE_GRID','Expandierte Tonhöhe oder Schritt liegt außerhalb des aktuellen Rasters.');const key=n.step+':'+n.pitch;if(keys.has(key))fail('DUPLICATE_NOTE_TARGET','Expandierter Plan enthält doppelte Zielzellen.');keys.add(key);}
 notes.sort((x,y)=>x.step-y.step||x.pitch-y.pitch);const pitches=[...new Set(notes.map(n=>n.pitch))].sort((x,y)=>x-y),minStep=notes[0].step,maxStep=notes.at(-1).step,cells=[];
 for(let step=minStep;step<=maxStep;step++)for(const pitch of pitches)cells.push({step,pitch});
 return {arguments:a,notes,cells,metadata:{...metadata,pitchPalette:pitches,protectedStepSpan:{minStep,maxStep},protectedCellsPolicy:'all_used_pitches_at_every_integer_step_in_pattern_span'}};
}
export function planChordProgression(input){
 const a=z.object(chordProgressionSchema).strict().parse(input),notes=[],voicings=[];
 for(const chord of a.chords){
  if(new Set(chord.intervals).size!==chord.intervals.length||chord.inversion>=chord.intervals.length)fail('INVALID_PATTERN','Intervalle müssen eindeutig und inversion kleiner als die Stimmenzahl sein.');
  const sorted=[...chord.intervals].sort((x,y)=>x-y),pitches=sorted.map((interval,i)=>chord.root+interval+(i<chord.inversion?12:0)).sort((x,y)=>x-y);
  if(new Set(pitches).size!==pitches.length)fail('DUPLICATE_NOTE_TARGET','Inversion erzeugt dieselbe Tonhöhe mehrfach.');
  voicings.push({step:chord.step,root:chord.root,intervals:sorted,inversion:chord.inversion,pitches});for(const pitch of pitches)notes.push({channel:a.channel,step:chord.step,pitch,velocity:chord.velocity,duration:chord.durationBeats});
 }
 return finish(a,notes,{algorithm:'explicit_intervals_raise_inverted_voices_one_octave_v1',voicings});
}
export function planArpeggio(input){
 const a=z.object(arpeggioSchema).strict().parse(input);if(new Set(a.pitches).size!==a.pitches.length)fail('INVALID_PATTERN','Pitchpalette muss eindeutig sein.');
 const expanded=[];for(let octave=0;octave<a.octaves;octave++)for(const pitch of a.pitches)expanded.push(pitch+octave*12);
 if(expanded.some(p=>p>127))fail('PATTERN_OUTSIDE_GRID','Oktaverweiterung überschreitet MIDItonhöhe127.');if(new Set(expanded).size!==expanded.length)fail('DUPLICATE_NOTE_TARGET','Oktaverweiterung enthält doppelte Tonhöhen.');
 let sequence=a.order==='given'?[...expanded]:[...expanded].sort((x,y)=>a.order==='down'||a.order==='downUp'?y-x:x-y);
 if(['upDown','downUp'].includes(a.order)&&sequence.length>1)sequence=[...sequence,...sequence.slice(1,-1).reverse()];
 if(a.rotation>=sequence.length)fail('INVALID_PATTERN','Rotation muss innerhalb der vollständigen Arpeggioperiode liegen.');sequence=sequence.slice(a.rotation).concat(sequence.slice(0,a.rotation));
 const notes=Array.from({length:a.onsets},(_,i)=>({channel:a.channel,step:a.startStep+i*a.strideSteps,pitch:sequence[i%sequence.length],velocity:a.velocity,duration:a.durationBeats}));
 return finish(a,notes,{algorithm:'explicit_pitch_order_no_repeated_turning_endpoints_v1',order:a.order,octaves:a.octaves,rotation:a.rotation,sequence});
}
export const generateChordProgression=(service,input,options={})=>executeNoteGenerationPlan(service,planChordProgression(input),{...options,operation:'generateChordProgression',pagedCoverage:true});
export const generateArpeggio=(service,input,options={})=>executeNoteGenerationPlan(service,planArpeggio(input),{...options,operation:'generateArpeggio',pagedCoverage:true});
const base={expectedScope:{project:'DISPOSABLE_TEST_PROJECT',projectRootId:'ROOT_FROM_READBACK',extensionInstanceId:'00000000-0000-4000-8000-000000000000',buildId:'0'.repeat(64)},cursor:'track',context:'CONTEXT_FROM_FRESH_GET_NOTES',acknowledgeRelativeGrid:true,confirm:true,dryRun:true};
export const harmonyExamples=[['bitwig_generate_chord_progression',{...base,chords:[{step:0,root:60,intervals:[0,4,7],durationBeats:0.5},{step:8,root:57,intervals:[0,3,7],inversion:1,durationBeats:0.5}]}],['bitwig_generate_arpeggio',{...base,pitches:[60,64,67],order:'upDown',onsets:16,durationBeats:0.125}]];
