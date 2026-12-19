import {z} from 'zod';
import {DomainError} from './core.mjs';
import {executeNoteGenerationPlan} from './note-generation.mjs';
import {batchScope} from './batch.mjs';

const integer=(min,max)=>z.number().int().min(min).max(max);
export const euclideanNotesSchema={expectedScope:batchScope,cursor:z.enum(['track','selection']).default('track'),context:z.string().min(1).max(32768),channel:integer(0,15).default(0),pitch:integer(0,127),steps:integer(1,128),pulses:integer(1,128),rotation:integer(0,127).default(0),repetitions:integer(1,128).default(1),startStep:integer(0,127).default(0),strideSteps:integer(1,128).default(1),velocity:integer(1,127).default(100),durationBeats:z.number().finite().positive().max(4096),acknowledgeRelativeGrid:z.literal(true),confirm:z.literal(true),dryRun:z.boolean().default(false)};
const fail=(code,message)=>{throw new DomainError(code,message);};
export function planEuclideanNotes(input){
 const a=z.object(euclideanNotesSchema).strict().parse(input);
 if(a.pulses>a.steps||a.rotation>=a.steps)fail('INVALID_PATTERN','Pulses darf steps nicht überschreiten; rotation muss innerhalb der Periode liegen.');
 if(a.startStep+(a.steps*a.repetitions-1)*a.strideSteps>127)fail('PATTERN_OUTSIDE_GRID','Das vollständige Pattern einschließlich Pausen muss in das aktuelle 128er-Raster passen.');
 const hits=new Set();for(let i=0;i<a.steps;i++)if(i*a.pulses%a.steps<a.pulses)hits.add((i+a.rotation)%a.steps);
 const cells=[],notes=[];
 for(let cycle=0;cycle<a.repetitions;cycle++)for(let i=0;i<a.steps;i++){
  const step=a.startStep+(cycle*a.steps+i)*a.strideSteps;cells.push({step,pitch:a.pitch});
  if(hits.has(i))notes.push({channel:a.channel,step,pitch:a.pitch,velocity:a.velocity,duration:a.durationBeats});
 }
 return {arguments:a,cells,notes,hitIndices:[...hits].sort((x,y)=>x-y),algorithm:'modular_bucket_v1',rotationDirection:'positive_toward_later_grid_cells'};
}

/** Existing Euclidean plan and receipt contract, shared guarded executor. */
export async function generateEuclideanNotes(service,input,options={}){
 const plan=planEuclideanNotes(input);plan.metadata={algorithm:plan.algorithm,hitIndices:plan.hitIndices,rotationDirection:plan.rotationDirection};return executeNoteGenerationPlan(service,plan,options);
}

export const euclideanNotesExamples=[['bitwig_generate_euclidean_notes',{expectedScope:{project:'DISPOSABLE_TEST_PROJECT',projectRootId:'ROOT_FROM_READBACK',extensionInstanceId:'00000000-0000-4000-8000-000000000000',buildId:'0'.repeat(64)},cursor:'track',context:'CONTEXT_FROM_FRESH_GET_NOTES',pitch:60,steps:8,pulses:3,durationBeats:0.125,acknowledgeRelativeGrid:true,confirm:true,dryRun:true}]];
