import {DomainError,failure} from './core.mjs';
import {locateDeviceChain,readDeviceBank,parkDeviceCursors} from './traversal.mjs';
import {navigationEvidence} from './navigation-evidence.mjs';
const ok=r=>{if(!r?.success)throw new DomainError(r.error?.code||'READBACK_FAILED',r.error?.message||'Geräteänderung nicht bestätigt.',{result:r});return r;};
const label=d=>[d.name,d.type,d.enabled,d.isPlugin];
const unknown=r=>!r||![true,false].includes(r.executed)||r.executionUnknown===true||r.executionUncertain===true||r.state==='EXECUTION_UNKNOWN';
export function verifyDeviceChainDelta(before,after,index,action){
 if(!Number.isInteger(index)||index<0||index>=before.length||[...before,...after].some(d=>!d.exists||d.kind!=='device'))return false;
 const expected=before.map(label);if(action==='delete')expected.splice(index,1);else if(action==='duplicate')expected.splice(index+1,0,label(before[index]));else return false;
 return JSON.stringify(expected)===JSON.stringify(after.map(label));
}
export async function mutateDevice(s,a){
 s=navigationEvidence(s);
 if(!['delete','duplicate'].includes(a.action))throw new DomainError('INVALID_VALUE','Geräteaktion ungültig.');
 const track=await s.focusTrack(a.track),project=(await s.read('application.projectName')).value,pins={};let executed=false,submitted=false,uncertain=false,prepared,result;
 try{
  for(const path of ['cursorDevice.isPinned','deviceProbe.isPinned']){pins[path]=(await s.read(path)).value;if(!pins[path]){
   submitted=true;const pin=await s.set(path,true);submitted=false;if(unknown(pin)){uncertain=true;throw new DomainError('EXECUTION_UNKNOWN','Cursor-Pinning ohne eindeutigen Ausführungsnachweis; keine weiteren Zugriffe.',{result:pin});}ok(pin);
  }}
  prepared=await locateDeviceChain(s,track,a.route,{captureTarget:a.action!=='delete'});
  if(a.action==='delete'&&!a.dryRun){await parkDeviceCursors(s,track,a.route,prepared);prepared=await locateDeviceChain(s,track,a.route,{captureTarget:false});}
  const {candidate,before,path,probeContext}=prepared;
  if(before.count!==before.items.length||before.items.some(d=>!d.exists||d.kind!=='device'))throw new DomainError('SNAPSHOT_INCOMPLETE','Chain-Inventur unvollständig.');
  const conditions=[{path:'application.projectName',value:project},{path:'cursorTrack.channelId',value:track.id},{path:path+'.itemCount',value:before.count},...['exists','name','deviceType','position'].map((property,i)=>({path:candidate.handle+'.'+property,value:[true,candidate.name,candidate.type,candidate.index][i]}))];
  if(a.action==='duplicate')conditions.push({path:'deviceProbe.isPinned',value:true},{path:'deviceProbe.exists',value:true},{path:'deviceProbe.equals.'+candidate.handle,value:true});
  const mutationContext=a.action==='delete'?candidate.context:ok(await s.call({op:'inspect',path:'deviceProbe.afterDeviceInsertionPoint'})).data.context;
  submitted=!a.dryRun;
  const command=await s.call({op:'invoke',path:a.action==='delete'?candidate.handle:'deviceProbe.afterDeviceInsertionPoint',method:a.action==='delete'?'deleteObject':'copyDevices',args:a.action==='delete'?[]:[[{handle:'deviceProbe'}]],context:mutationContext,preconditions:conditions,confirm:true,dryRun:a.dryRun});
  submitted=false;uncertain=unknown(command);if(a.dryRun||command.executed!==true||uncertain)return result={...command,...(uncertain?{success:false,verified:false,executionUnknown:true,noAutomaticRetry:true}:{})};executed=true;
  const deadline=Date.now()+4000;let after;
  do{
   if((await s.read('application.projectName')).value!==project||(await s.read('cursorTrack.channelId')).value!==track.id)throw new DomainError('STALE_TARGET','Projekt oder Track während Strukturänderung gewechselt.');
   try{after=await readDeviceBank(s,path,prepared.owner);if(verifyDeviceChainDelta(before.items,after.items,candidate.index,a.action))break;}
   catch(e){if(!['SNAPSHOT_INCOMPLETE','STALE_TARGET'].includes(e.code))throw e;}
   await new Promise(r=>setTimeout(r,80));
  }while(Date.now()<deadline);
  if(!after||!verifyDeviceChainDelta(before.items,after.items,candidate.index,a.action))throw new DomainError('READBACK_TIMEOUT','Chain-Differenz stimmt nicht. Ausgeführten Befehl nicht wiederholen.',{beforeCount:before.count,actualCount:after?.count});
  return result={success:true,verified:true,executed:true,state:'TARGET_STATE_VERIFIED',action:a.action,trackId:track.id,beforeCount:before.count,actualCount:after.count,sourceRoute:a.route,resultRoute:a.action==='duplicate'?[...a.route.slice(0,-1),{...a.route.at(-1),index:candidate.index+1}]:undefined,chain:after.items.map(({handle,context,...d})=>d),verification:'independent_exact_chain_order_count_and_properties',note:'Kontextadressen nach Strukturänderung neu inventarisieren. Kein globales Undo oder vollständiger Plugin-State-Vergleich.'};
 }catch(e){if(submitted&&e.details?.result?.executed===true)executed=true;uncertain=uncertain||submitted||e.code==='EXECUTION_UNKNOWN'||e.details?.executionUnknown===true;return result={...failure(e),executed:uncertain&&!executed?null:executed,mainCommandExecutionKnown:executed,executionUnknown:uncertain,noAutomaticRetry:uncertain,state:uncertain?'EXECUTION_UNKNOWN':'FAILED',action:a.action};}
 finally{
  if(uncertain){Object.assign(result,{cursorRestore:{state:'RESTORE_SKIPPED_UNKNOWN_EXECUTION',executed:false,verified:false,noAutomaticRetry:true},executionUnknown:true,noAutomaticRetry:true});}
  else{
  const errors=[],empty=[];let restoreUnknown=false;for(const [path,previous]of Object.entries(pins))try{
   if(previous&&a.action==='delete'&&executed&&!(await s.read(path.replace('.isPinned','.exists'))).value){empty.push(path);continue;}
   const current=await s.read(path);if(current.value!==previous){
    // A submitted restore may have changed the cursor even when its receipt is lost.
    restoreUnknown=true;const restored=await s.set(path,previous,{expectedCurrent:current.value});restoreUnknown=unknown(restored);
    if(restoreUnknown){errors.push({path,code:'EXECUTION_UNKNOWN',receipt:restored});break;}ok(restored);
   }
  }catch(e){errors.push({path,...failure(e).error});if(restoreUnknown)break;}
  if(empty.length)result.cursorPinsKeptUnpinnedBecauseChainEmpty=empty;
  if(errors.length)Object.assign(result,{success:false,verified:false,state:'CURSOR_RESTORE_FAILED',executionUnknown:restoreUnknown,noAutomaticRetry:restoreUnknown,cursorRestoreErrors:errors,error:result.error||{code:'CURSOR_RESTORE_FAILED',message:'Cursor-Restore nicht bestätigt.'}});
  }
 }
}
