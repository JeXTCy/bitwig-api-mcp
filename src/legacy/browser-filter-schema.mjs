import {z} from 'zod';
const column=z.enum(['category','creator','tag','deviceType','fileType','location','device','smartCollection']);
const base={column,context:z.string().min(1).max(65536),confirm:z.literal(true),dryRun:z.boolean().default(false)};
export const browserWildcardSchema={...base,expectedName:z.string().min(1).max(1024),expectedCurrent:z.boolean(),allowUnverifiedAudition:z.literal(true)};
export const browserFilterScrollSchema={...base,expectedCurrent:z.number().int().min(-1).max(2147483647),offset:z.number().int().min(0).max(2147483647),acknowledgeWindowRetarget:z.literal(true)};
const sample={column:'category',context:'FROM_FILTER_WINDOW_WITH_INCLUDE_WILDCARD',confirm:true,dryRun:true};
export const browserFilterExamples=[['bitwig_browser_control',{request:{action:'filterWindow',column:'category',includeWildcard:true}}],['bitwig_select_browser_filter_wildcard',{...sample,expectedName:'OBSERVED_WILDCARD_NAME',expectedCurrent:false,allowUnverifiedAudition:true}],['bitwig_scroll_browser_filter_window',{...sample,expectedCurrent:0,offset:16,acknowledgeWindowRetarget:true}]];
