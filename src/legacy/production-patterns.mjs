import {z} from 'zod';
import {DomainError} from './core.mjs';

const channel=z.number().int().min(0).max(15).default(0),step=z.number().int().min(0).max(127),pitch=z.number().int().min(0).max(127);
const velocity=z.number().int().min(1).max(127),duration=z.number().finite().positive();
export const productionNote=z.object({channel,step,pitch,velocity,duration}).strict();
export const productionPattern=z.discriminatedUnion('kind',[
 z.object({kind:z.literal('repeat'),notes:z.array(productionNote).min(1).max(1024),repetitions:z.number().int().min(1).max(128),intervalSteps:z.number().int().min(1).max(128),startStep:step.default(0)}).strict(),
 z.object({kind:z.literal('rhythm'),periodSteps:z.number().int().min(1).max(128),repetitions:z.number().int().min(1).max(128),lanes:z.array(z.object({channel,pitch,velocity:velocity.default(100),duration:duration.default(0.25),steps:z.array(step).min(1).max(128)}).strict()).min(1).max(128)}).strict(),
 z.object({kind:z.literal('chords'),chords:z.array(z.object({channel,step,pitches:z.array(pitch).min(1).max(128),velocity,duration}).strict()).min(1).max(128)}).strict()
]);
export const productionClip=z.union([
 z.object({section:z.string().min(1).max(32),notes:z.array(productionNote).min(1).max(1024)}).strict(),
 z.object({section:z.string().min(1).max(32),pattern:productionPattern}).strict()
]);
const invalid=message=>{throw new DomainError('INVALID_ARGUMENTS',message);};

// Shared policy for complete, schema-validated production input. This is a
// declared-layout check, not a prediction of Bitwig's collision behavior or
// of exact/subgrid onsets in an existing native clip. Preserve caller order.
export function validateProductionNoteLayout(notes){
 const ordered=[...notes].sort((a,b)=>a.step-b.step||a.channel-b.channel||a.pitch-b.pitch),last=new Map();
 for(const n of ordered){const key=n.channel+':'+n.pitch,previous=last.get(key);if(previous&&(previous.step===n.step||previous.step*0.25+previous.duration>n.step*0.25+1e-9))invalid('Pattern enthält doppelte oder überlappende Noten derselben Tonhöhe und desselben Kanals.');last.set(key,n);}
}

// Pure, bounded expansion. Coordinates refer to the existing cursor window;
// neither an absolute MIDI origin nor a native grid observation is implied.
export function expandProductionPattern(input){
 const parsed=productionPattern.safeParse(input);if(!parsed.success)invalid('Pattern entspricht nicht dem veröffentlichten Schema.');
 const p=parsed.data;
 const count=p.kind==='repeat'?p.notes.length*p.repetitions:p.kind==='rhythm'?p.lanes.reduce((n,l)=>n+l.steps.length,0)*p.repetitions:p.chords.reduce((n,c)=>n+c.pitches.length,0);
 if(count>1024)throw new DomainError('BATCH_TOO_COMPLEX','Expandiertes Clip-Pattern ist auf1024 Noten begrenzt.');
 const notes=[];
 if(p.kind==='repeat')for(let r=0;r<p.repetitions;r++)for(const n of p.notes)notes.push({...n,step:p.startStep+r*p.intervalSteps+n.step});
 if(p.kind==='rhythm'){
  if(p.lanes.some(l=>l.steps.some(s=>s>=p.periodSteps)))invalid('Rhythmusschritt liegt außerhalb seiner Periode.');
  for(let r=0;r<p.repetitions;r++)for(const l of p.lanes)for(const s of l.steps)notes.push({channel:l.channel,step:r*p.periodSteps+s,pitch:l.pitch,velocity:l.velocity,duration:l.duration});
 }
 if(p.kind==='chords')for(const c of p.chords)for(const pitch of c.pitches)notes.push({channel:c.channel,step:c.step,pitch,velocity:c.velocity,duration:c.duration});
 if(notes.some(n=>n.step>127))invalid('Expandiertes Pattern überschreitet das128er-Schrittfenster.');
 notes.sort((a,b)=>a.step-b.step||a.channel-b.channel||a.pitch-b.pitch);
 validateProductionNoteLayout(notes);
 return notes;
}
