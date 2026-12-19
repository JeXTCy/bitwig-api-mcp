import {z} from 'zod';
const normalized=z.number().finite().min(0).max(1);
export const grooveFields={enabled:z.union([z.literal(0),z.literal(1)]),shuffleAmount:normalized,shuffleRate:normalized,accentAmount:normalized,accentRate:normalized,accentPhase:normalized};
export const grooveStateSchema={};
export const grooveApplySchema={context:z.string().min(1).max(32768),expectedCurrent:z.object(grooveFields).strict(),changes:z.object(Object.fromEntries(Object.entries(grooveFields).map(([k,v])=>[k,v.optional()]))).strict().refine(v=>Object.keys(v).length>0,'Mindestens ein Groove-Wert erforderlich'),confirm:z.literal(true),acknowledgeProjectWideChange:z.literal(true),dryRun:z.boolean().default(false)};
export const grooveExamples=[['bitwig_get_groove_profile',{}],['bitwig_apply_groove_profile',{context:'FROM_FRESH_GROOVE_PROFILE_CONTEXT',expectedCurrent:{enabled:0,shuffleAmount:0,shuffleRate:0,accentAmount:0,accentRate:0,accentPhase:0},changes:{shuffleAmount:0.25,enabled:1},confirm:true,acknowledgeProjectWideChange:true,dryRun:true}]];
