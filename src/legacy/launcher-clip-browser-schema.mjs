import {z} from 'zod';
import {batchScope} from './batch.mjs';
const target={expectedScope:batchScope,trackPath:z.string().regex(/^(?:cursorTrack|tracks\.(?:[0-9]|1[0-5])|master)$/),expectedTrackId:z.string().min(1).max(512),sceneIndex:z.number().int().min(0).max(2147483647)};
export const launcherClipBrowserSchema={request:z.discriminatedUnion('action',[
 z.object({action:z.literal('state'),...target}).strict(),
 z.object({action:z.literal('open'),...target,context:z.string().regex(/^[a-f0-9]{64}$/),confirm:z.literal(true),allowUnverifiedAudibleImpact:z.literal(true),acknowledgeNoAutomaticRollback:z.literal(true),acknowledgeBrowserTarget:z.literal(true),dryRun:z.boolean().default(false)}).strict()
])};
const expectedScope={project:'PROJECT_FROM_DISCOVERY',projectRootId:'ROOT_FROM_DISCOVERY',buildId:'a'.repeat(64),extensionInstanceId:'00000000-0000-4000-8000-000000000001'};
const targetExample={expectedScope,trackPath:'tracks.0',expectedTrackId:'TRACK_FROM_DISCOVERY',sceneIndex:0};
export const launcherClipBrowserExamples=[
 ['bitwig_launcher_clip_browser',{request:{action:'state',...targetExample}}],
 ['bitwig_launcher_clip_browser',{request:{action:'open',...targetExample,context:'b'.repeat(64),confirm:true,allowUnverifiedAudibleImpact:true,acknowledgeNoAutomaticRollback:true,acknowledgeBrowserTarget:true,dryRun:true}}]
];
