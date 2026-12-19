import {z} from 'zod';
export const projectMixStateSchema={};
export const projectMixClearSchema={
 context:z.string().min(1).max(32768),expectedCurrent:z.boolean(),confirm:z.literal(true),
 acknowledgeProjectWideChange:z.literal(true),allowUnverifiedAudibleImpact:z.literal(true),
 dryRun:z.boolean().default(false)
};
const write={context:'FROM_FRESH_PROJECT_MIX_STATE_CONTEXT',expectedCurrent:true,confirm:true,acknowledgeProjectWideChange:true,allowUnverifiedAudibleImpact:true,dryRun:true};
export const projectMixExamples=[
 ['bitwig_get_project_mix_state',{}],
 ['bitwig_unsolo_project',{...write}],
 ['bitwig_unmute_project',{...write}],
 ['bitwig_unarm_project',{...write}]
];
