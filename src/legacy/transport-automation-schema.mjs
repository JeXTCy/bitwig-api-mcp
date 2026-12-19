import {z} from 'zod';
const write={context:z.string().min(1).max(32768),confirm:z.literal(true),allowWhilePlaying:z.boolean().default(false),dryRun:z.boolean().default(false)};
const mode=z.enum(['latch','touch','write']);
export const transportAutomationSchema={request:z.discriminatedUnion('action',[
 z.object({action:z.literal('state')}).strict(),
 z.object({action:z.enum(['arrangerWrite','launcherWrite']),value:z.boolean(),expectedCurrent:z.boolean(),...write}).strict(),
 z.object({action:z.literal('writeMode'),value:mode,expectedCurrent:mode,...write}).strict(),
 z.object({action:z.literal('resetOverrides'),expectedCurrent:z.boolean(),...write}).strict()
])};
