import {z} from 'zod';
export const deviceContainerWindowSchema={
 action:z.enum(['state','scroll']),kind:z.enum(['layer','pad','slot']),scope:z.enum(['containers','devices']).default('devices'),
 index:z.number().int().min(0).max(2147483647).optional(),slotName:z.string().min(1).max(1024).optional(),includeItems:z.boolean().optional(),
 context:z.string().min(1).max(1024).optional(),offset:z.number().int().min(0).max(2147483647).optional(),expectedCurrent:z.number().int().min(0).max(2147483647).optional(),
 confirm:z.literal(true).optional(),dryRun:z.boolean().optional(),acknowledgeWindowRetarget:z.literal(true).optional()
};
export const deviceContainerWindowExamples=[
 ['bitwig_device_container_window',{action:'state',kind:'layer',scope:'containers'}],
 ['bitwig_device_container_window',{action:'state',kind:'pad',scope:'devices',index:1}],
 ['bitwig_device_container_window',{action:'state',kind:'slot',slotName:'FX',includeItems:false}],
 ['bitwig_device_container_window',{action:'scroll',kind:'layer',scope:'containers',context:'FROM_FRESH_SCROLL_CONTEXT',offset:8,expectedCurrent:0,confirm:true,dryRun:true,acknowledgeWindowRetarget:true}]
];
