import {z} from 'zod';
const normalized=z.number().finite().min(0).max(1),integer=z.number().int().min(0).max(2147483647);
const common={context:z.string().min(1).max(65536),index:z.number().int().min(0).max(15),expectedPadId:z.string().min(1).max(1024),confirm:z.literal(true),dryRun:z.boolean().default(false)};
export const drumPadBankSchema={};
export const drumPadValueSchema={request:z.discriminatedUnion('property',['mute','solo','volume','pan'].map(property=>z.object({...common,property:z.literal(property),value:['mute','solo'].includes(property)?z.boolean():normalized,expectedCurrent:['mute','solo'].includes(property)?z.boolean():normalized,allowUnverifiedAudibleImpact:z.literal(true)}).strict()))};
export const drumPadSelectSchema={...common,expectedCurrent:z.boolean(),acknowledgeSelectionChange:z.literal(true)};
export const drumPadScrollSchema={context:common.context,targetOffset:integer,expectedCurrentOffset:integer,expectedCount:integer,confirm:z.literal(true),acknowledgeBankRetarget:z.literal(true),dryRun:z.boolean().default(false)};
const base={context:'FROM_FRESH_DRUM_PAD_BANK_CONTEXT',index:0,expectedPadId:'FROM_OBSERVED_PAD_CHANNEL_ID',confirm:true,dryRun:true};
export const drumPadControlExamples=[['bitwig_get_drum_pad_bank',{}],['bitwig_set_drum_pad_value',{request:{...base,property:'volume',value:0.5,expectedCurrent:0.75,allowUnverifiedAudibleImpact:true}}],['bitwig_select_drum_pad',{...base,expectedCurrent:false,acknowledgeSelectionChange:true}],['bitwig_scroll_drum_pad_bank',{context:base.context,targetOffset:16,expectedCurrentOffset:0,expectedCount:128,confirm:true,acknowledgeBankRetarget:true,dryRun:true}]];
