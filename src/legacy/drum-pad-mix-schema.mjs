import {z} from 'zod';
export const drumPadMixStateSchema={};
export const drumPadMixClearSchema={context:z.string().min(1).max(32768),expectedCurrent:z.boolean(),confirm:z.literal(true),acknowledgeDeviceWideChange:z.literal(true),allowUnverifiedAudibleImpact:z.literal(true),dryRun:z.boolean().default(false)};
const write={context:'FROM_FRESH_DRUM_PAD_MIX_STATE_CONTEXT',expectedCurrent:true,confirm:true,acknowledgeDeviceWideChange:true,allowUnverifiedAudibleImpact:true,dryRun:true};
export const drumPadMixExamples=[['bitwig_get_drum_pad_mix_state',{}],['bitwig_unmute_all_drum_pads',{...write}],['bitwig_unsolo_all_drum_pads',{...write}]];
