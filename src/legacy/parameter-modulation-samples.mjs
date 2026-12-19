import {z} from 'zod';
export const parameterModulationSampleSchema={path:z.string().min(1).max(1009).refine(s=>s.trim().length>0,'Parameterpfad erforderlich.'),sampleCount:z.number().int().min(2).max(32).default(4)};
export const sampleParameterModulation=(s,a)=>s.call({op:'parameterModulationSamples',...a});
export const parameterModulationSampleExamples=[['bitwig_sample_parameter_modulation',{path:'cursorDevice.parameters.0',sampleCount:4}]];
