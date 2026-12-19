import {z} from 'zod';
const write={context:z.string().min(1).max(32768),confirm:z.literal(true),dryRun:z.boolean().default(false)};
export const transportNudgeSchema={request:z.discriminatedUnion('action',[
 z.object({action:z.literal('state')}).strict(),
 z.object({action:z.literal('nudge'),deltaBeats:z.number().finite().min(-1024).max(1024).refine(x=>x!==0),expectedCurrent:z.number().finite().min(0).max(Number.MAX_SAFE_INTEGER),...write}).strict()
])};
export const transportTapSchema={request:z.discriminatedUnion('action',[
 z.object({action:z.literal('state')}).strict(),
 z.object({action:z.literal('tap'),acknowledgeUnverifiedTempo:z.literal(true),...write}).strict()
])};
export const transportNavigationExamples=[
 ['bitwig_nudge_transport',{request:{action:'state'}}],
 ['bitwig_nudge_transport',{request:{action:'nudge',deltaBeats:1,expectedCurrent:0,context:'FROM_FRESH_NAVIGATION_STATE',confirm:true,dryRun:true}}],
 ['bitwig_tap_tempo',{request:{action:'state'}}],
 ['bitwig_tap_tempo',{request:{action:'tap',context:'FROM_FRESH_NAVIGATION_STATE',confirm:true,acknowledgeUnverifiedTempo:true,dryRun:true}}]
];
