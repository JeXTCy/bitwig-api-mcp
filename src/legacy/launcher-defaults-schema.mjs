import {z} from 'zod';
import {batchScope} from './batch.mjs';
export const launchQuantizations=['none','8','4','2','1','1/2','1/4','1/8','1/16'];
export const postRecordingActions=['off','play_recorded','record_next_free_slot','stop','return_to_arrangement','return_to_previous_clip','play_random'];
export const launcherDefaultsStateSchema={valueFreshness:z.enum(['callbacks','stableGetters']).optional()};
export const launcherDefaultSchema={expectedScope:batchScope,context:z.string().min(1).max(131072),target:z.discriminatedUnion('property',[
 z.object({property:z.literal('defaultLaunchQuantization'),value:z.enum(launchQuantizations),expectedCurrent:z.enum(launchQuantizations)}).strict(),
 z.object({property:z.literal('clipLauncherPostRecordingAction'),value:z.enum(postRecordingActions),expectedCurrent:z.enum(postRecordingActions)}).strict(),
 z.object({property:z.literal('getClipLauncherPostRecordingTimeOffset'),value:z.number().finite().min(-1048576).max(1048576),expectedCurrent:z.number().finite().min(-Number.MAX_SAFE_INTEGER).max(Number.MAX_SAFE_INTEGER)}).strict()
]),confirm:z.literal(true),acknowledgeAffectsFutureLauncherOperations:z.literal(true),acknowledgeUnverifiedProjectLauncherQueues:z.literal(true),dryRun:z.boolean().default(false)};
export const launcherDefaultsExamples=[['bitwig_get_launcher_defaults',{}],['bitwig_set_launcher_default',{expectedScope:{project:'DISPOSABLE_TEST_PROJECT',projectRootId:'ROOT_FROM_READBACK',extensionInstanceId:'00000000-0000-4000-8000-000000000000',buildId:'0'.repeat(64)},context:'CONTEXT_FROM_FRESH_LAUNCHER_DEFAULTS',target:{property:'defaultLaunchQuantization',value:'1/4',expectedCurrent:'none'},confirm:true,acknowledgeAffectsFutureLauncherOperations:true,acknowledgeUnverifiedProjectLauncherQueues:true,dryRun:true}]];
