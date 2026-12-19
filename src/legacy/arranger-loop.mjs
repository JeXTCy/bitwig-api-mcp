import {z} from 'zod';import {batchScope} from './batch.mjs';
const beats=z.number().finite().min(0).max(1_000_000);
export const arrangerLoopReadSchema={};
export const arrangerLoopSetSchema={expectedScope:batchScope,context:z.string().min(1),expectedCurrent:z.object({startBeats:beats,durationBeats:beats,enabled:z.boolean()}).strict(),startBeats:beats,endBeats:beats,enabled:z.boolean(),confirm:z.literal(true),acknowledgeArrangerLoopChange:z.literal(true),dryRun:z.boolean().default(false)};
export const readArrangerLoop=s=>s.call({op:'arrangerLoopState',action:'state'});
export const setArrangerLoop=(s,a)=>s.call({op:'arrangerLoopState',action:'set',...a});
export const arrangerLoopExamples=[['bitwig_get_arranger_loop',{}],['bitwig_set_arranger_loop',{expectedScope:{project:'PROJECT_FROM_DISCOVERY',projectRootId:'ROOT_FROM_DISCOVERY',buildId:'a'.repeat(64),extensionInstanceId:'00000000-0000-4000-8000-000000000001'},context:'CONTEXT_FROM_ARRANGER_LOOP_STATE',expectedCurrent:{startBeats:0,durationBeats:16,enabled:false},startBeats:8,endBeats:40,enabled:true,confirm:true,acknowledgeArrangerLoopChange:true,dryRun:true}]];
