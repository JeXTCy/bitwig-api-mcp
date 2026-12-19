import {z} from 'zod';
const track=z.object({id:z.string().min(1).max(256)}).strict();
export const sendBankSchema={request:z.union([
 z.object({path:z.string().min(1).max(1024),expectedChannelId:z.string().min(1).max(256)}).strict(),
 z.object({track}).strict()
])};
export const sendBankExamples=[['bitwig_get_send_bank',{request:{path:'tracks.0',expectedChannelId:'CURRENT_CHANNEL_ID'}}],['bitwig_get_send_bank',{request:{path:'cursorTrack',expectedChannelId:'CURRENT_CHANNEL_ID'}}],['bitwig_get_send_bank',{request:{track:{id:'CURRENT_CHANNEL_ID'}}}]];
