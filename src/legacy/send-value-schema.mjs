import {z} from 'zod';
export const sendValueRequest=z.object({
 path:z.string().regex(/^(?:tracks\.\d+|cursorTrack)$/).max(1024),
 expectedChannelId:z.string().min(1).max(256),expectedProjectRootId:z.string().min(1).max(256),expectedExtensionInstanceId:z.string().min(1).max(256),
 sendIndex:z.number().int().min(0).max(2147483647),expectedSendName:z.string().min(1).max(1024),context:z.string().min(1).max(65536),
 expectedCurrent:z.number().min(0).max(1),value:z.number().min(0).max(1),tolerance:z.number().min(0).max(.01).default(1e-6),
 confirm:z.literal(true),dryRun:z.boolean().default(false),allowWhileActive:z.boolean().default(false)
}).strict();
export const sendValueExamples=[['bitwig_set_send_value',{request:{path:'tracks.0',expectedChannelId:'CURRENT_CHANNEL_ID',expectedProjectRootId:'CURRENT_PROJECT_ROOT_ID',expectedExtensionInstanceId:'CURRENT_EXTENSION_INSTANCE_ID',sendIndex:0,expectedSendName:'FX 1',context:'CURRENT_RANGED_GETTER_CONTEXT',expectedCurrent:0,value:.1,confirm:true,dryRun:true}}]];
