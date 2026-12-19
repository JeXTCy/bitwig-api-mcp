import {z} from 'zod';
export const clipPlayheadSchema={cursor:z.enum(['track','selection']).default('track'),context:z.string().min(1).optional()};
export const clipPlayheadExamples=[['bitwig_get_clip_playhead',{cursor:'track'}]];
