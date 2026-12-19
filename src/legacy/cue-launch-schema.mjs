import {z} from 'zod';
import {batchScope} from './batch.mjs';
export const cueLaunchSchema={request:z.discriminatedUnion('action',[
 z.object({action:z.literal('state')}).strict(),
 z.object({action:z.literal('launch'),expectedScope:batchScope,context:z.string().min(1).max(131072),index:z.number().int().min(0).max(2147483647),expectedName:z.string().max(4096),expectedMarkerPositionBeats:z.number().finite().min(0).max(Number.MAX_SAFE_INTEGER),expectedPlaying:z.boolean(),quantized:z.boolean(),targetWindowBeats:z.number().finite().min(.125).max(4).default(1),confirm:z.literal(true),acknowledgePlaybackStartOrJump:z.literal(true),acknowledgeUnverifiedMarkerIdentity:z.literal(true),acknowledgeNoAutomaticRollback:z.literal(true),dryRun:z.boolean().default(false)}).strict()
])};
export const cueLaunchExamples=[['bitwig_launch_cue_marker',{request:{action:'state'}}],['bitwig_launch_cue_marker',{request:{action:'launch',expectedScope:{project:'PROJECT_FROM_DISCOVERY',projectRootId:'ROOT_FROM_DISCOVERY',buildId:'a'.repeat(64),extensionInstanceId:'00000000-0000-4000-8000-000000000001'},context:'CONTEXT_FROM_FRESH_CUE_LAUNCH_STATE',index:0,expectedName:'Intro',expectedMarkerPositionBeats:0,expectedPlaying:false,quantized:false,targetWindowBeats:1,confirm:true,acknowledgePlaybackStartOrJump:true,acknowledgeUnverifiedMarkerIdentity:true,acknowledgeNoAutomaticRollback:true,dryRun:true}}]];
