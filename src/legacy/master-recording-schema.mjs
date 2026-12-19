import {z} from 'zod';
import {batchScope} from './batch.mjs';
export const masterRecordingStateSchema={};
export const masterRecordingSetSchema={expectedScope:batchScope,context:z.string().min(1).max(131072),value:z.boolean(),expectedCurrent:z.boolean(),confirm:z.literal(true),acknowledgeProjectMasterRecordingAndUnverifiedFile:z.literal(true),dryRun:z.boolean().default(false)};
export const masterRecordingExamples=[['bitwig_get_master_recording_state',{}],['bitwig_set_master_recording_active',{expectedScope:{project:'DISPOSABLE_TEST_PROJECT',projectRootId:'ROOT_FROM_READBACK',extensionInstanceId:'00000000-0000-4000-8000-000000000000',buildId:'0'.repeat(64)},context:'CONTEXT_FROM_FRESH_MASTER_RECORDING_STATE',value:true,expectedCurrent:false,confirm:true,acknowledgeProjectMasterRecordingAndUnverifiedFile:true,dryRun:true}]];
