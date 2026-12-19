import {z} from 'zod';
import {batchScope} from './batch.mjs';
const beats=z.number().finite().min(0).max(Number.MAX_SAFE_INTEGER);
const common={expectedScope:batchScope,markerContext:z.string().min(1).max(131072),transportContext:z.string().min(1).max(32768),expectedPositionBeats:beats,confirm:z.literal(true),acknowledgeNoAutomaticRollback:z.literal(true),acknowledgeUnverifiedMarkerIdentity:z.literal(true),dryRun:z.boolean().default(false)};
export const cueCreateSchema={...common,name:z.string().min(1).max(256).optional()};
export const cueDeleteSchema={...common,index:z.number().int().min(0).max(255),expectedName:z.string().max(4096),expectedMarkerPositionBeats:beats};
const base={expectedScope:{project:'DISPOSABLE_TEST_PROJECT',projectRootId:'ROOT_FROM_READBACK',extensionInstanceId:'00000000-0000-4000-8000-000000000000',buildId:'0'.repeat(64)},markerContext:'CONTEXT_FROM_FRESH_CUE_MARKERS_WINDOW',transportContext:'CONTEXT_FROM_FRESH_NUDGE_TRANSPORT_STATE',expectedPositionBeats:16,confirm:true,acknowledgeNoAutomaticRollback:true,acknowledgeUnverifiedMarkerIdentity:true,dryRun:true};
export const cueStructureExamples=[['bitwig_create_cue_marker',base],['bitwig_delete_cue_marker',{...base,index:0,expectedName:'Intro',expectedMarkerPositionBeats:0}],['bitwig_create_cue_marker',{...base,name:'Verse'}]];
