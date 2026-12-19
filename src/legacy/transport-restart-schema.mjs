import {z} from 'zod';
import {batchScope} from './batch.mjs';
export const transportRestartSchema={request:z.discriminatedUnion('action',[
 z.object({action:z.literal('state')}).strict(),
 z.object({action:z.literal('restart'),expectedScope:batchScope,context:z.string().min(1).max(131072),expectedPlaying:z.boolean(),expectedPlayStartBeats:z.number().finite().min(0).max(Number.MAX_SAFE_INTEGER),targetWindowBeats:z.number().finite().min(.125).max(4).default(1),confirm:z.literal(true),acknowledgePlaybackStartOrInterruption:z.literal(true),acknowledgeObservedTargetOnly:z.literal(true),acknowledgeNoAutomaticRollback:z.literal(true),dryRun:z.boolean().default(false)}).strict()
])};
export const transportRestartExamples=[['bitwig_restart_transport',{request:{action:'state'}}],['bitwig_restart_transport',{request:{action:'restart',expectedScope:{project:'PROJECT_FROM_DISCOVERY',projectRootId:'ROOT_FROM_DISCOVERY',buildId:'a'.repeat(64),extensionInstanceId:'00000000-0000-4000-8000-000000000001'},context:'CONTEXT_FROM_FRESH_RESTART_STATE',expectedPlaying:true,expectedPlayStartBeats:8,targetWindowBeats:1,confirm:true,acknowledgePlaybackStartOrInterruption:true,acknowledgeObservedTargetOnly:true,acknowledgeNoAutomaticRollback:true,dryRun:true}}]];
