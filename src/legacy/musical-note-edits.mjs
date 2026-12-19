import {z} from 'zod';
import {createHash} from 'node:crypto';
import {batchScope} from './batch.mjs';
import {DomainError,matches} from './core.mjs';
import {inventoryScope} from './inventory-scope.mjs';
import {navigationEvidence,navigationUnknown} from './navigation-evidence.mjs';
import {durationNeighborReadback} from './duration-neighbor-readback.mjs';
const expected=z.record(z.string(),z.union([z.number().finite(),z.string(),z.boolean(),z.array(z.number().finite()),z.object({step:z.number().int(),pitch:z.number().int()}).strict()])).refine(v=>v.state==='NoteOn'&&typeof v.velocity==='number'&&v.velocity>=0&&v.velocity<=1&&typeof v.duration==='number'&&v.duration>0&&v.pressure===0,'NoteOn, duration, velocity und pressure=0 aus frischer Inventur erforderlich.');
// Cell selection metadata is not a NoteStep property and is never sent to CAS.
const properties=({selected,requestedCell,...note})=>note;
const notes=z.array(z.object({step:z.number().int().min(0).max(127),pitch:z.number().int().min(0).max(127),expectedCurrent:expected}).strict()).min(1).max(256).refine(v=>new Set(v.map(n=>n.step+':'+n.pitch)).size===v.length,'Notenzellen müssen eindeutig sein.');
const base={expectedScope:batchScope,cursor:z.enum(['track','selection']).default('track'),context:z.string().min(1),channel:z.number().int().min(0).max(15).default(0),notes,confirm:z.literal(true),dryRun:z.boolean().default(false)};
export const humanizeSchema={...base,seed:z.number().int().min(0).max(0xffffffff),velocitySpread:z.number().min(0).max(1).default(0.05),durationSpreadBeats:z.number().min(0).max(32).default(0)};
export const legatoSchema={...base,stepSizeBeats:z.number().min(1/960).max(32),acknowledgeRelativeGrid:z.literal(true),voice:z.enum(['channel','pitch']).default('channel'),gapBeats:z.number().min(0).max(32).default(0),lastNoteLengthBeats:z.number().positive().max(4096)};
export const accentSchema={...base,pattern:z.array(z.number().min(0).max(1)).min(1).max(128),phaseSteps:z.number().int().min(0).max(127).default(0),mode:z.enum(['replace','multiply']).default('replace')};
const schemas={humanize:humanizeSchema,legato:legatoSchema,accent:accentSchema};
const fail=(code,message)=>{throw new DomainError(code,message);};
function random(seed,n,field){return createHash('sha256').update(`${seed}:${n.channel}:${n.step}:${n.pitch}:${field}`).digest().readUInt32BE()/0x100000000*2-1;}
export function planNoteEdits(kind,input,source){
 const a=z.object(schemas[kind]).strict().parse(input);
 const order=[...source].sort((x,y)=>x.step-y.step||x.pitch-y.pitch);
 return order.map(n=>{
  let changes;
  if(kind==='humanize')changes={velocity:Math.max(1/127,Math.min(1,n.velocity+random(a.seed,n,'velocity')*a.velocitySpread)),duration:n.duration+random(a.seed,n,'duration')*a.durationSpreadBeats};
  if(kind==='legato'){
   const next=order.find(x=>x.step>n.step&&(a.voice==='channel'||x.pitch===n.pitch));
   changes={duration:next?(next.step-n.step)*a.stepSizeBeats-a.gapBeats:a.lastNoteLengthBeats};
  }
  if(kind==='accent'){
   const v=a.pattern[((n.step-a.phaseSteps)%a.pattern.length+a.pattern.length)%a.pattern.length];
   changes={velocity:a.mode==='replace'?v:n.velocity*v};
  }
  if(Object.values(changes).some(v=>!Number.isFinite(v))||changes.duration!==undefined&&changes.duration<=0)fail('INVALID_NOTE_DURATION','Plan erzeugt keine positive endliche Notendauer; keine Mutation ausgeführt.');
  // A zero configured spread must preserve zero velocity as well.
  if(kind==='humanize'&&a.velocitySpread===0)changes.velocity=n.velocity;
  changes=Object.fromEntries(Object.entries(changes).filter(([key,value])=>value!==n[key]));
  return {channel:a.channel,step:n.step,pitch:n.pitch,expectedCurrent:properties(n),changes};
 }).filter(n=>Object.keys(n.changes).length);
}
export async function editMusicalNotes(service,kind,input,{signal}={}){
 const a=z.object(schemas[kind]).strict().parse(input),s=navigationEvidence(service);let receipt=null,attempted=false,plan,neighbors;
 const flags=['transport.isPlaying','transport.isArrangerRecordEnabled','transport.isArrangerAutomationWriteEnabled','transport.isClipLauncherAutomationWriteEnabled'];
 const meta=()=>({operation:kind,receipts:receipt?[receipt]:[],noAutomaticRetry:true,atomic:false,persistenceVerified:false,independentCursorVerified:false,fullClipVerified:false,absoluteCoordinatesVerified:false,stepSizeObserved:false,selectionScope:'explicit_current_grid_cells',...(plan?{plan}:{}),...(kind==='legato'?{stepSizeBeatsRequested:a.stepSizeBeats}:{}),...(kind==='humanize'?{algorithm:'sha256_coordinate_seed_v1',seed:a.seed,timingHumanized:false}:{})});
 try{
  const check=()=>{if(signal?.aborted)fail('REQUEST_CANCELLED','Notenbearbeitung abgebrochen.');if(!s.bridge.connected||s.bridge.compatible!==true)fail('EXTENSION_NOT_CONNECTED','Passende Extension fehlt.');if(s.bridge.state?.buildId!==a.expectedScope.buildId||s.bridge.state?.extensionInstanceId!==a.expectedScope.extensionInstanceId)fail('STALE_TARGET','Extension-Build oder Instanz geändert.');};
  const checked=r=>{if(!r||r.success!==true||r.verified!==true)throw new DomainError(r?.error?.code??'READBACK_FAILED','Native Noten-/Scope-Abfrage nicht bestätigt.',{result:r});return r;};
  const read=async p=>{check();return checked(await s.read(p));};
  check();const scope=await inventoryScope({read},s.bridge);if(scope.anchor.project!==a.expectedScope.project||scope.anchor.projectRootId!==a.expectedScope.projectRootId)fail('STALE_TARGET','Anderes Projekt als im Auftrag.');
  const preconditions=[];for(const path of ['project.getRootTrackGroup.channelId','application.projectName',...flags]){const r=await read(path);if(flags.includes(path)&&r.value!==false)fail('TRANSPORT_WRITE_ACTIVE','Notenbearbeitung nur gestoppt ohne Aufnahme/Automationsschreiben.');preconditions.push({path,value:r.value,context:r.context,observedRevision:r.observedRevision});}
  const sample=async()=>{check();const r=checked(await s.call({op:'notes',cursor:a.cursor,context:a.context,channel:a.channel,cells:a.notes.map(({step,pitch})=>({step,pitch}))}));check();const d=r.data;if(d?.context!==a.context||d.cursor!==a.cursor||d.notesReadbackVerified!==true||d.contextUnchanged!==true||d.matchingReadPasses<2||d.grid?.scopeVerified!==true||d.grid.navigationExecutionUnknown!==false||!Array.isArray(d.notes)||d.notes.length!==a.notes.length)fail('NOTE_SAMPLE_INCOMPLETE','Zwei passende Getterpässe für alle Zielnoten fehlen.');return d.notes;};
  const before=(await sample()).map(properties);for(const n of a.notes){const found=before.filter(x=>x.channel===a.channel&&x.step===n.step&&x.pitch===n.pitch);if(found.length!==1||!Object.entries(properties(n.expectedCurrent)).every(([k,v])=>matches(found[0][k],v,1e-5)))fail('CONCURRENT_CHANGE','Gelesene Zielnote stimmt nicht mit expectedCurrent überein.');if(found[0].pressure!==0)fail('NOTE_PRESSURE_READBACK_UNRELIABLE','Nichtnull-Pressure ist für diese zusammengesetzte Bearbeitung gesperrt.');}
  plan=planNoteEdits(kind,a,before);await scope.check();check();
  if(!plan.length)return {...meta(),success:true,verified:!a.dryRun,executed:false,executionUnknown:false,state:a.dryRun?'DRY_RUN':'TARGET_STATE_VERIFIED',unchanged:true};
  if(!a.dryRun&&plan.some(n=>Object.hasOwn(n.changes,'duration'))){neighbors=durationNeighborReadback({service:s,cursor:a.cursor,channel:a.channel,targets:plan,check});await neighbors.before(a.context);await scope.check();check();}
  attempted=true;receipt=await s.call({op:'editNotes',cursor:a.cursor,context:a.context,confirm:true,dryRun:a.dryRun,notes:plan,expectedExtensionInstanceId:a.expectedScope.extensionInstanceId,preconditions});attempted=false;
  if(a.dryRun){if(receipt.executed!==false)fail('DRY_RUN_EXECUTION_EVIDENCE_INVALID','DryRun liefert keinen eindeutigen Nichtausführungsnachweis.');return {...meta(),success:receipt.success===true,verified:false,executed:false,executionUnknown:false,state:receipt.success?'DRY_RUN':receipt.state};}
  checked(receipt);await scope.check();const after=(await sample()).map(properties);
  for(const prior of before){const actual=after.find(x=>x.channel===prior.channel&&x.step===prior.step&&x.pitch===prior.pitch),p=plan.find(x=>x.step===prior.step&&x.pitch===prior.pitch),wanted={...prior,...p?.changes};if(!actual||!Object.entries(wanted).every(([k,v])=>matches(actual[k],v,1e-5)))fail('READBACK_MISMATCH','Unabhängiges Noten-Sample bestätigt Änderung oder erhaltene Nachbarfelder nicht.');}
  if(neighbors)await neighbors.after(a.context);
  await scope.check();check();return {...meta(),...neighbors?.evidence(),success:true,verified:true,executed:receipt.executed,executionUnknown:false,state:'TARGET_STATE_VERIFIED',previous:before,actual:after,verificationScope:neighbors?'later_native_setter_and_separate_target_and_visible_same_pitch_neighbor_readbacks':'later_native_setter_readbacks_and_separate_current_cursor_note_samples'};
 }catch(e){
  const unknown=attempted||navigationUnknown(s)||receipt?.executionUnknown===true||receipt?.executed===null,knownMutation=receipt?.executed===true&&receipt?.executionUnknown!==true;
  return {...meta(),...neighbors?.evidence(),success:false,verified:false,executed:knownMutation?true:unknown?null:receipt?.executed??false,executionUnknown:unknown&&!knownMutation,...(unknown&&knownMutation?{guardExecutionUnknown:true}:{}),partialChangesPossible:knownMutation||unknown,state:unknown?(knownMutation?'GUARD_READ_UNKNOWN':'EXECUTION_UNKNOWN'):'MUSICAL_NOTE_EDIT_STOPPED',error:{code:unknown?(knownMutation?'GUARD_READ_UNKNOWN':'EXECUTION_UNKNOWN'):e.code??'NOTE_EDIT_FAILED',message:e instanceof DomainError?e.message:'Notenauftrag konnte nicht sicher abgeschlossen werden.'}};
 }
}
