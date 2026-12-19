import {z} from 'zod';
const common={port:z.number().int().min(0).max(15),configurationContext:z.string().min(1).max(32768),confirm:z.literal(true),allowUnverifiedProcessing:z.literal(true),dryRun:z.boolean().default(false)};
const table=z.array(z.number().int().min(-1).max(127)).length(128);
export const noteInputKeySchema={...common,table};
export const noteInputVelocitySchema={...common,table};
export const noteInputMpeSchema={...common,enabled:z.boolean(),baseChannel:z.union([z.literal(0),z.literal(15)]),pitchBendRange:z.number().int().min(1).max(96)};
export const noteInputAftertouchSchema={...common,channel:z.number().int().min(0).max(15),expression:z.enum(['NONE','PITCH_DOWN','PITCH_UP','GAIN_DOWN','GAIN_UP','PAN_LEFT','PAN_RIGHT','TIMBRE_DOWN','TIMBRE_UP']),pitchRange:z.number().int().min(1).max(24)};
const base={port:0,configurationContext:'FROM_FRESH_MIDI_STATE_INPUT_PROCESSING_CONFIGURATION_CONTEXT',confirm:true,allowUnverifiedProcessing:true,dryRun:true};
export const noteInputConfigurationExamples=[
 ['bitwig_set_note_input_key_translation',{...base,table:Array.from({length:128},(_,i)=>i)}],
 ['bitwig_set_note_input_velocity_translation',{...base,table:Array.from({length:128},(_,i)=>i)}],
 ['bitwig_configure_note_input_mpe',{...base,enabled:true,baseChannel:15,pitchBendRange:48}],
 ['bitwig_map_note_input_aftertouch',{...base,channel:15,expression:'TIMBRE_UP',pitchRange:12}]
];
