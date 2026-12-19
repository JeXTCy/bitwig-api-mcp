import {z} from 'zod';
import {batchScope} from './batch.mjs';
export const transportContinueSchema={request:z.discriminatedUnion('action',[
 z.object({action:z.literal('state')}).strict(),
 z.object({action:z.literal('continue'),expectedScope:batchScope,context:z.string().min(1).max(131072),expectedPausedBeats:z.number().finite().min(0).max(Number.MAX_SAFE_INTEGER),targetWindowBeats:z.number().finite().min(.125).max(4).default(1),confirm:z.literal(true),acknowledgePlaybackStart:z.literal(true),acknowledgeObservedTargetOnly:z.literal(true),acknowledgeNoAutomaticRollback:z.literal(true),dryRun:z.boolean().default(false)}).strict()
])};
export const transportContinueExamples=[['bitwig_continue_transport',{request:{action:'state'}}],['bitwig_continue_transport',{request:{action:'continue',expectedScope:{project:'PROJECT_FROM_DISCOVERY',projectRootId:'ROOT_FROM_DISCOVERY',buildId:'a'.repeat(64),extensionInstanceId:'00000000-0000-4000-8000-000000000001'},context:'CONTEXT_FROM_FRESH_CONTINUE_STATE',expectedPausedBeats:4,targetWindowBeats:1,confirm:true,acknowledgePlaybackStart:true,acknowledgeObservedTargetOnly:true,acknowledgeNoAutomaticRollback:true,dryRun:true}}]];
