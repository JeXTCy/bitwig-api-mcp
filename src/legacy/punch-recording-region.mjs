import {z} from 'zod';import {batchScope} from './batch.mjs';
const beats=z.number().finite().min(0).max(1_000_000);
export const punchRecordingRegionReadSchema={};
export const punchRecordingRegionSetSchema={expectedScope:batchScope,context:z.string().min(1),expectedCurrent:z.object({startBeats:beats,durationBeats:beats,loopEnabled:z.boolean(),inBeats:beats,outBeats:beats,punchIn:z.boolean(),punchOut:z.boolean()}).strict(),startBeats:beats,endBeats:beats,punchIn:z.boolean(),punchOut:z.boolean(),confirm:z.literal(true),acknowledgeSharedLoopSelectorChange:z.literal(true),dryRun:z.boolean().default(false)};
export const readPunchRecordingRegion=s=>s.call({op:'punchRecordingRegion',action:'state'});
export const configurePunchRecordingRegion=(s,a)=>s.call({op:'punchRecordingRegion',action:'set',...a});
export const punchRecordingRegionExamples=[['bitwig_get_punch_recording_region',{}],['bitwig_configure_punch_recording_region',{expectedScope:{project:'PROJECT_FROM_DISCOVERY',projectRootId:'ROOT_FROM_DISCOVERY',buildId:'a'.repeat(64),extensionInstanceId:'00000000-0000-4000-8000-000000000001'},context:'CONTEXT_FROM_PUNCH_REGION_READBACK',expectedCurrent:{startBeats:0,durationBeats:16,loopEnabled:false,inBeats:0,outBeats:16,punchIn:false,punchOut:false},startBeats:8,endBeats:40,punchIn:true,punchOut:true,confirm:true,acknowledgeSharedLoopSelectorChange:true,dryRun:true}]];
