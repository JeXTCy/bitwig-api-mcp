import {z} from 'zod';
const index=z.number().int().min(0).max(2147483647),write={context:z.string().min(1).max(32768),expectedCurrent:z.string().max(1024),expected:z.string().max(1024),confirm:z.literal(true),dryRun:z.boolean().default(false)};
export const presetSchema={request:z.discriminatedUnion('action',[
 z.object({action:z.literal('state')}).strict(),
 z.object({action:z.literal('catalog'),list:z.enum(['presets','categories','creators']),offset:index.default(0),limit:z.number().int().min(1).max(128).default(64)}).strict(),
 ...['loadIndex','categoryIndex','creatorIndex'].map(action=>z.object({action:z.literal(action),index,...write,...(action==='loadIndex'?{expected:z.string().min(1).max(1024).refine(value=>value.trim().length>0)}:{})}).strict()),
 ...['nextPreset','previousPreset','nextCategory','previousCategory','nextCreator','previousCreator'].map(action=>z.object({action:z.literal(action),...write,...(action.endsWith('Preset')?{expected:z.string().min(1).max(1024).refine(value=>value.trim().length>0)}:{})}).strict())
])};
export const presetExamples=[{request:{action:'state'}},{request:{action:'catalog',list:'presets',offset:0,limit:64}},...['loadIndex','categoryIndex','creatorIndex','nextPreset','previousPreset','nextCategory','previousCategory','nextCreator','previousCreator'].map(action=>({request:{action,...(action.endsWith('Index')?{index:0}:{}),expectedCurrent:'ACTUAL_PREVIOUS_FIELD',expected:'EXACT_EXPECTED_FIELD',context:'CURRENT_PRESET_CONTEXT',confirm:true,dryRun:true}}))];
