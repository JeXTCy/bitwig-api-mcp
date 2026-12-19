import {z} from 'zod';
import {batchScope} from './batch.mjs';
const track={expectedTrackId:z.string().min(1).max(512)};
const write={...track,expectedScope:batchScope,context:z.string().regex(/^[a-f0-9]{64}$/),confirm:z.literal(true),allowUnverifiedAudibleImpact:z.literal(true),acknowledgeNoAutomaticRollback:z.literal(true),dryRun:z.boolean().default(false)};
export const trackChainBrowserSchema={request:z.discriminatedUnion('action',[
 z.object({action:z.literal('state'),...track}).strict(),
 z.object({action:z.literal('open'),...write,placement:z.enum(['start','end']),acknowledgeBrowserTarget:z.literal(true)}).strict(),
 z.object({action:z.literal('openAt'),...write,position:z.number().int().min(0).max(127),acknowledgeBrowserTarget:z.literal(true)}).strict(),
 z.object({action:z.literal('commitState'),...track}).strict(),
 z.object({action:z.literal('commit'),...write,expectedSelectedResultName:z.string().min(1).max(1024),expectedDeviceName:z.string().min(1).max(1024)}).strict()
])};
const identity={project:'PROJECT_FROM_DISCOVERY',projectRootId:'ROOT_FROM_DISCOVERY',buildId:'a'.repeat(64),extensionInstanceId:'00000000-0000-4000-8000-000000000001'};
const common={expectedTrackId:'ALREADY_PINNED_TRACK_ID',expectedScope:identity,context:'b'.repeat(64),confirm:true,allowUnverifiedAudibleImpact:true,acknowledgeNoAutomaticRollback:true,dryRun:true};
export const trackChainBrowserExamples=[
 ['bitwig_track_device_browser',{request:{action:'state',expectedTrackId:'ALREADY_PINNED_TRACK_ID'}}],
 ['bitwig_track_device_browser',{request:{action:'open',...common,placement:'start',acknowledgeBrowserTarget:true}}],
 ['bitwig_track_device_browser',{request:{action:'open',...common,placement:'end',acknowledgeBrowserTarget:true}}],
 ['bitwig_track_device_browser',{request:{action:'openAt',...common,position:1,acknowledgeBrowserTarget:true}}],
 ['bitwig_track_device_browser',{request:{action:'commitState',expectedTrackId:'ALREADY_PINNED_TRACK_ID'}}],
 ['bitwig_track_device_browser',{request:{action:'commit',...common,expectedSelectedResultName:'FROM_OBSERVED_BROWSER_WINDOW',expectedDeviceName:'EXPECTED_DEVICE_NAME'}}]
];
