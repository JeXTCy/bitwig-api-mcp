import {z} from 'zod';
const current=z.record(z.string(),z.union([z.number().finite(),z.string(),z.boolean(),z.array(z.number().finite())])).refine(v=>Object.keys(v).length>0,'Frische öffentliche Noten-Vorwerte erforderlich.');
const target={channel:z.number().int().min(0).max(15).default(0),step:z.number().int().min(0).max(127),pitch:z.number().int().min(0).max(127),expectedCurrent:current};
export const noteTransformSchema={cursor:z.enum(['track','selection']).default('track'),context:z.string().min(1),confirm:z.literal(true),dryRun:z.boolean().default(false),transform:z.discriminatedUnion('action',[
 z.object({action:z.literal('moveStep'),notes:z.array(z.object({...target,dx:z.number().int().min(-127).max(127),dy:z.number().int().min(-127).max(127)}).strict()).min(1).max(256)}).strict(),
 z.object({action:z.literal('velocityScale'),factor:z.number().finite().nonnegative(),notes:z.array(z.object(target).strict().refine(n=>typeof n.expectedCurrent.velocity==='number'&&n.expectedCurrent.velocity>=0&&n.expectedCurrent.velocity<=1,'Gelesene normalisierte Velocity erforderlich.')).min(1).max(256)}).strict(),
 z.object({action:z.literal('transposeClip'),wholeClip:z.literal(true),semitones:z.number().int().min(-2147483648).max(2147483647)}).strict(),
 z.object({action:z.literal('quantizeClip'),wholeClip:z.literal(true),amount:z.number().finite().min(0).max(1)}).strict()
])};
export function noteTransformCommand(a){const {transform,...base}=a;return {op:'transformNotes',...base,...transform};}
