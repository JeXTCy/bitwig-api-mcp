import {z} from 'zod';
export const launcherActivitySchema={valueFreshness:z.enum(['callbacks','stableGetters']).optional()};
export const launcherActivityExamples=[['bitwig_get_launcher_activity',{}],['bitwig_get_launcher_activity',{valueFreshness:'stableGetters'}]];
