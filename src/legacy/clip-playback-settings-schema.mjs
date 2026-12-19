import {z} from 'zod';
const cursor=z.enum(['track','selection']).default('track'),quantization=z.enum(['default','none','8','4','2','1','1/2','1/4','1/8','1/16']),mode=z.enum(['default','from_start','continue_or_from_start','continue_or_synced','synced']);
export const clipPlaybackSettingsReadSchema={cursor};
export const clipPlaybackSettingsSetSchema={cursor,context:z.string().regex(/^[a-f0-9]{64}$/),setting:z.discriminatedUnion('property',[
 z.object({property:z.literal('launchQuantization'),value:quantization,expectedCurrent:quantization}).strict(),
 z.object({property:z.literal('launchMode'),value:mode,expectedCurrent:mode}).strict(),
 z.object({property:z.literal('quantizeToLoopStart'),value:z.boolean(),expectedCurrent:z.boolean()}).strict(),
 z.object({property:z.literal('shuffle'),value:z.boolean(),expectedCurrent:z.boolean()}).strict(),
 z.object({property:z.literal('accentNormalized'),value:z.number().finite().min(0).max(1),expectedCurrent:z.number().finite().min(0).max(1)}).strict()
]),confirm:z.literal(true),allowUnverifiedAudibleImpact:z.literal(true),dryRun:z.boolean().default(false)};
export const clipPlaybackSettingsExamples=[['bitwig_get_clip_playback_settings',{cursor:'track'}],['bitwig_set_clip_playback_setting',{cursor:'track',context:'0'.repeat(64),setting:{property:'launchQuantization',value:'1/4',expectedCurrent:'default'},confirm:true,allowUnverifiedAudibleImpact:true,dryRun:true}]];
