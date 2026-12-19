import {z} from 'zod';
const seven=z.number().int().min(0).max(127),channel=z.number().int().min(0).max(15);
const message=z.discriminatedUnion('type',[
 z.object({type:z.literal('noteOn'),channel,note:seven,velocity:seven}).strict(),
 z.object({type:z.literal('noteOff'),channel,note:seven,velocity:seven}).strict(),
 z.object({type:z.literal('cc'),channel,controller:seven,value:seven}).strict(),
 z.object({type:z.literal('pitchBend'),channel,value:z.number().int().min(0).max(16383)}).strict(),
 z.object({type:z.literal('channelPressure'),channel,value:seven}).strict(),
 z.object({type:z.literal('polyPressure'),channel,note:seven,value:seven}).strict(),
 z.object({type:z.literal('programChange'),channel,program:seven}).strict(),
 z.object({type:z.literal('raw'),status:z.number().int().min(128).max(239),data1:seven,data2:seven}).strict(),
 z.object({type:z.literal('sysex'),hex:z.string().min(6).max(8192).regex(/^[0-9a-fA-F]+$/)}).strict()
]).superRefine((m,ctx)=>{
 if(m.type==='raw'&&[0xC0,0xD0].includes(m.status&0xF0)&&m.data2!==0)ctx.addIssue({code:'custom',message:'Program/Channel Pressure: data2 muss0 sein.'});
 if(m.type==='sysex'){
  const h=m.hex.toUpperCase();if(h.length%2||!h.startsWith('F0')||!h.endsWith('F7')||h.startsWith('F000')&&h.length<10||Array.from({length:Math.max(0,Math.floor(h.length/2)-2)},(_,i)=>parseInt(h.slice(i*2+2,i*2+4),16)).some(b=>b>127))
   ctx.addIssue({code:'custom',message:'SysEx verlangt F0/F7-Rahmen und vollständige7-Bit-Datenbytes.'});
 }
});
export const midiSchema={request:z.discriminatedUnion('action',[
 z.object({action:z.literal('state')}).strict(),
 z.object({action:z.literal('send'),destination:z.enum(['output','noteInput']),port:z.number().int().min(0).max(15),message,context:z.string().min(1).max(32768),confirm:z.literal(true),allowUnverifiedDestination:z.literal(true),dryRun:z.boolean().default(false)}).strict().superRefine((r,ctx)=>{if(r.destination==='noteInput'&&r.message.type==='sysex')ctx.addIssue({code:'custom',message:'SysEx benötigt einen MIDI-Ausgang; NoteInput hat keinen SysEx-Sendepfad.'});})
])};
export const midiExamples=[
 {request:{action:'state'}},
 {request:{action:'send',destination:'output',port:0,message:{type:'cc',channel:0,controller:74,value:64},context:'CURRENT_MIDI_PORT_CONTEXT',confirm:true,allowUnverifiedDestination:true,dryRun:true}},
 {request:{action:'send',destination:'output',port:0,message:{type:'pitchBend',channel:15,value:8192},context:'CURRENT_MIDI_PORT_CONTEXT',confirm:true,allowUnverifiedDestination:true,dryRun:true}},
 {request:{action:'send',destination:'noteInput',port:0,message:{type:'noteOn',channel:0,note:60,velocity:100},context:'CURRENT_NOTE_INPUT_CONTEXT',confirm:true,allowUnverifiedDestination:true,dryRun:true}},
 {request:{action:'send',destination:'output',port:0,message:{type:'sysex',hex:'F07D01F7'},context:'CURRENT_MIDI_PORT_CONTEXT',confirm:true,allowUnverifiedDestination:true,dryRun:true}}
];
