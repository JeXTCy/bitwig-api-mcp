import {z} from 'zod';
const path=z.string().min(1).max(1024),normalized=z.number().finite().min(0).max(1);
export const parameterResetSchema={request:z.discriminatedUnion('action',[
 z.object({action:z.literal('state'),path}).strict(),
 z.object({action:z.literal('reset'),path,expectedName:z.string(),expectedCurrent:normalized,expectedRevision:z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),context:z.string().min(1).max(131072),expectedAfter:normalized.optional(),expectedDisplay:z.string().optional(),confirm:z.literal(true),dryRun:z.boolean().default(false),allowWhileActive:z.boolean().default(false),tolerance:z.number().finite().min(0).max(0.01).default(1e-6)}).strict()
])};
export const parameterResetExamples=[
 {request:{action:'state',path:'tracks.0.volume'}},
 {request:{action:'state',path:'groove.getShuffleAmount'}},
 {request:{action:'state',path:'userControls.0'}},
 {request:{action:'reset',path:'devices.0.remote.0',expectedName:'PARAMETER_NAME_FROM_STATE',expectedCurrent:0.7,expectedRevision:1,context:'CURRENT_RESET_STATE_CONTEXT',expectedAfter:0.5,confirm:true,dryRun:true}},
 {request:{action:'reset',path:'tracks.0.volume',expectedName:'Volume',expectedCurrent:0.7,expectedRevision:1,context:'CURRENT_RESET_STATE_CONTEXT',confirm:true,dryRun:true}}
];
