import {z} from 'zod';
import {batchScope} from './batch.mjs';
import {bridgeGateRejection} from './bridge-dispatch-scope.mjs';

const scope=z.enum(['tracks','trackRoots','trackChildren']);
const offset=z.number().int().min(0).max(2147483647);
export const trackBankWindowReadSchema={scope,includeItems:z.boolean().default(true),profile:z.enum(['identity','track']).default('identity'),rowFreshness:z.enum(['callbacks','stableGetters']).default('stableGetters')};
export const trackBankWindowScrollSchema={scope,expectedScope:batchScope.extend({ownerTrackId:z.string().min(1).max(128).optional()}),context:z.string().regex(/^[a-f0-9]{64}$/),expectedCurrentOffset:offset,expectedCount:offset,targetOffset:offset,confirm:z.literal(true),acknowledgeBankRetarget:z.literal(true),dryRun:z.boolean().default(false)};
const reader=z.object(trackBankWindowReadSchema).strict();
const scroller=z.object(trackBankWindowScrollSchema).strict().superRefine((a,ctx)=>{
 if(a.scope==='trackChildren'?typeof a.expectedScope.ownerTrackId!=='string':Object.hasOwn(a.expectedScope,'ownerTrackId'))ctx.addIssue({code:'custom',path:['expectedScope','ownerTrackId'],message:'ownerTrackId ist ausschließlich für trackChildren erforderlich.'});
 if(a.expectedCount===0?a.targetOffset!==0:a.targetOffset>=a.expectedCount)ctx.addIssue({code:'custom',path:['targetOffset'],message:'Zieloffset liegt außerhalb der ausdrücklich erwarteten Bankanzahl.'});
});
function parse(parser,input){const result=parser.safeParse(input);if(!result.success){const error=bridgeGateRejection('INVALID_ARGUMENTS','Trackbankfenster-Argumente oder bankabhängige Vorbedingungen ungültig.');error.details={issues:result.error.issues.map(i=>({path:i.path,code:i.code}))};throw error;}return result.data;}
export function readTrackBankWindow(service,input){const a=parse(reader,input);return service.call({op:'trackBankWindow',action:'state',...a});}
export function scrollTrackBankWindow(service,input){const a=parse(scroller,input);return service.call({op:'trackBankWindow',action:'scroll',...a});}
export const trackBankWindowExamples=[
 ['bitwig_get_track_bank_window',{scope:'tracks',includeItems:true}],
 ['bitwig_scroll_track_bank_window',{scope:'trackChildren',expectedScope:{project:'DISPOSABLE_TEST_PROJECT',projectRootId:'ROOT_FROM_READBACK',extensionInstanceId:'00000000-0000-4000-8000-000000000000',buildId:'0'.repeat(64),ownerTrackId:'GROUP_ID_FROM_FRESH_CHILD_READBACK'},context:'0'.repeat(64),expectedCurrentOffset:0,expectedCount:32,targetOffset:16,confirm:true,acknowledgeBankRetarget:true,dryRun:true}],
 ['bitwig_get_track_bank_window',{scope:'tracks',includeItems:true,profile:'track'}]
];
