import {z} from 'zod';
import {batchScope} from './batch.mjs';
export const arrangerViewProperties=['areCueMarkersVisible','isClipLauncherVisible','isTimelineVisible','isIoSectionVisible','areEffectTracksVisible','hasDoubleRowTrackHeight','isPlaybackFollowEnabled'];
export const mixerViewProperties=['isMeterSectionVisible','isIoSectionVisible','isSendSectionVisible','isClipLauncherSectionVisible','isDeviceSectionVisible','isCrossFadeSectionVisible'];
export const workspaceStateSchema={};
const boolTarget=(area,properties)=>z.object({area:z.literal(area),property:z.enum(properties),value:z.boolean(),expectedCurrent:z.boolean()}).strict();
export const workspaceViewSchema={expectedScope:batchScope,context:z.string().min(1).max(131072),target:z.discriminatedUnion('area',[boolTarget('arranger',arrangerViewProperties),boolTarget('mixer',mixerViewProperties),z.object({area:z.literal('application'),property:z.literal('panelLayout'),value:z.string().min(1).max(4096).regex(/\S/),expectedCurrent:z.string().min(1).max(4096).regex(/\S/)}).strict()]),confirm:z.literal(true),dryRun:z.boolean().default(false)};
export const workspaceUiExamples=[['bitwig_get_workspace_state',{}],['bitwig_set_workspace_view',{expectedScope:{project:'DISPOSABLE_TEST_PROJECT',projectRootId:'ROOT_FROM_READBACK',extensionInstanceId:'00000000-0000-4000-8000-000000000000',buildId:'0'.repeat(64)},context:'CONTEXT_FROM_FRESH_WORKSPACE_STATE',target:{area:'arranger',property:'areCueMarkersVisible',value:true,expectedCurrent:false},confirm:true,dryRun:true}]];
