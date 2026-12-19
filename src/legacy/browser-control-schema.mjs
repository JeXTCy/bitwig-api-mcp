import {z} from 'zod';
const column=z.enum(['category','creator','tag','deviceType','fileType','location','device','smartCollection']);
const index=z.number().int().min(0).max(2147483647);
const write={context:z.string().min(1).max(32768),confirm:z.literal(true),dryRun:z.boolean().default(false)};
export const browserControlSchema={request:z.discriminatedUnion('action',[
 z.object({action:z.literal('state')}).strict(),
 z.object({action:z.literal('filterWindow'),column,includeWildcard:z.literal(true).optional()}).strict(),
 z.object({action:z.literal('contentType'),index,expectedName:z.string(),expectedCurrent:index,allowAudition:z.boolean().default(false),...write}).strict(),
 z.object({action:z.literal('filter'),column,index,expectedName:z.string(),selected:z.boolean(),expectedCurrent:z.boolean(),allowAudition:z.boolean().default(false),...write}).strict(),
 z.object({action:z.literal('audition'),value:z.boolean(),expectedCurrent:z.boolean(),...write}).strict()
])};
export const browserExamples=[
 {request:{action:'state'}},
 {request:{action:'filterWindow',column:'category'}},
 {request:{action:'contentType',index:1,expectedName:'CURRENT_CONTENT_TYPE_NAME',expectedCurrent:0,context:'CURRENT_BROWSER_CONTEXT',confirm:true,dryRun:true}},
 {request:{action:'filter',column:'category',index:0,expectedName:'CURRENT_FILTER_ITEM_NAME',selected:true,expectedCurrent:false,context:'CURRENT_WINDOW_CONTEXT',confirm:true,dryRun:true}},
 {request:{action:'audition',value:false,expectedCurrent:false,context:'CURRENT_BROWSER_CONTEXT',confirm:true,dryRun:true}}
];
