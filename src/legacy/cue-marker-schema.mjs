import {z} from 'zod';
const index=z.number().int().min(0).max(2147483647);
const write={index,context:z.string().min(1).max(131072),confirm:z.literal(true),dryRun:z.boolean().default(false)};
export const cueMarkerSchema={request:z.discriminatedUnion('action',[
 z.object({action:z.literal('window')}).strict(),
 z.object({action:z.literal('scroll'),...write}).strict(),
 z.object({action:z.literal('rename'),expectedName:z.string(),expectedCurrent:z.string(),value:z.string(),...write}).strict(),
 z.object({action:z.literal('position'),expectedName:z.string(),expectedCurrent:z.number().finite(),value:z.number().finite(),...write}).strict()
])};
export const cueMarkerExamples=[
 {request:{action:'window'}},
 {request:{action:'scroll',index:32,context:'CURRENT_MARKER_WINDOW_CONTEXT',confirm:true,dryRun:true}},
 {request:{action:'rename',index:0,expectedName:'Intro',expectedCurrent:'Intro',value:'Verse',context:'CURRENT_MARKER_WINDOW_CONTEXT',confirm:true,dryRun:true}},
 {request:{action:'position',index:0,expectedName:'Intro',expectedCurrent:0,value:128,context:'CURRENT_MARKER_WINDOW_CONTEXT',confirm:true,dryRun:true}}
];
