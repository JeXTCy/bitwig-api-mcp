import {z} from 'zod';
export const navigationSchema=z.object({
 method:z.enum(['scrollToStep','scrollStepsPageForward','scrollStepsPageBackwards','scrollStepsStepForward','scrollStepsStepBackwards','scrollToKey','scrollKeysPageUp','scrollKeysPageDown','scrollKeysStepUp','scrollKeysStepDown','setStepSize']),
 args:z.array(z.number().finite()).max(1).default([])
}).strict().superRefine((v,ctx)=>{
 const needs=['scrollToStep','scrollToKey','setStepSize'].includes(v.method);
 if(v.args.length!==(needs?1:0)){ctx.addIssue({code:'custom',path:['args'],message:'Falsche Anzahl von Raster-Argumenten.'});return;}
 if(needs){const n=v.args[0];if(v.method==='setStepSize'?n<=0:!Number.isInteger(n)||n<0||n>(v.method==='scrollToKey'?127:2147483647))ctx.addIssue({code:'custom',path:['args',0],message:'Raster-Argument außerhalb des öffentlichen Wertebereichs.'});}
});
export const noteCellsSchema=z.array(z.object({step:z.number().int().min(0).max(127),pitch:z.number().int().min(0).max(127)}).strict()).min(1).max(256).superRefine((cells,ctx)=>{
 const seen=new Set();for(const [index,cell] of cells.entries()){const key=cell.step+':'+cell.pitch;if(seen.has(key))ctx.addIssue({code:'custom',path:[index],message:'Rasterzelle doppelt angefordert.'});seen.add(key);}
});
export const gridReadFields={navigate:navigationSchema.optional(),context:z.string().min(1).optional(),cells:noteCellsSchema.optional()};
export function requireNavigationContext(a){if(a.cursor==='arranger'&&a.navigate)return {success:false,verified:false,executed:false,error:{code:'TARGET_IDENTITY_UNAVAILABLE',message:'Arranger-Noten sind ausschließlich lesende Raster-Samples ohne stabile Clip-ID; Navigation ist gesperrt.',solution:'Ohne navigate lesen. Für adressierbare Schreib-/Navigationsoperationen einen Launcher-Clip explizit binden.'}};if(a.navigate&&!a.context)return {success:false,verified:false,executed:false,error:{code:'NOTE_CONTEXT_REQUIRED',message:'Raster-Navigation benötigt den frischen Noten-Kontext.',solution:'Zuerst get_notes ohne Navigation lesen und dessen Kontext mitsenden.'}};}
