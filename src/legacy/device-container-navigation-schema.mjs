import {z} from 'zod';
const fields={index:z.number().int().min(0).max(2147483647).optional(),slotName:z.string().min(1).max(1024).optional(),boundary:z.enum(['first','last']).default('first')};
const mutation={context:z.string().min(1).max(1024),expectedName:z.string().min(1).max(1024),expectedPosition:z.number().int().min(0).max(2147483647),confirm:z.literal(true),dryRun:z.boolean().default(false),acknowledgeCursorRetarget:z.literal(true)};
export const deviceContainerStateSchema={kind:z.enum(['features','parent','layer','pad','slot']),...fields,targetPath:z.string().min(1).max(1024).optional()};
export const deviceChainEnterSchema={...mutation,kind:z.enum(['layer','pad','slot']),...fields};
export const deviceParentNavigateSchema={...mutation,targetPath:z.string().min(1).max(1024)};
const example={context:'FROM_FRESH_DEVICE_CONTAINER_STATE',expectedName:'FROM_OBSERVED_DESTINATION',expectedPosition:0,confirm:true,dryRun:true,acknowledgeCursorRetarget:true};
export const deviceContainerNavigationExamples=[['bitwig_get_device_container_state',{kind:'features'}],['bitwig_get_device_container_state',{kind:'parent',targetPath:'devices.0'}],['bitwig_get_device_container_state',{kind:'layer',index:1,boundary:'first'}],['bitwig_enter_device_chain',{...example,kind:'layer',index:1,boundary:'first'}],['bitwig_navigate_parent_device',{...example,targetPath:'devices.0'}]];
