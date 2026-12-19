import {z} from 'zod';
const common={port:z.number().int().min(0).max(15),context:z.string().min(1).max(32768),confirm:z.literal(true),allowUnverifiedDestination:z.literal(true),dryRun:z.boolean().default(false)};
export const timedNoteSchema={...common,pitch:z.number().int().min(0).max(127),velocity:z.number().int().min(1).max(127),durationMs:z.number().int().min(1).max(10000),acknowledgeDeferredRelease:z.literal(true)};
export const midiPanicSchema={...common,acknowledgeAllSoundOff:z.literal(true)};
const base={port:0,context:'FROM_FRESH_MIDI_STATE_INPUT_LIFECYCLE_CONTEXT',confirm:true,allowUnverifiedDestination:true,dryRun:true};
export const midiLifecycleExamples=[['bitwig_play_timed_note',{...base,pitch:60,velocity:100,durationMs:500,acknowledgeDeferredRelease:true}],['bitwig_note_input_panic',{...base,acknowledgeAllSoundOff:true}]];
