import {DomainError} from './core.mjs';
const marker=Symbol('navigationEvidence');
const unknown=r=>r&&typeof r==='object'&&(r.executionUnknown===true||r.guardExecutionUnknown===true||r.bindingContextReadEvidence?.executionUnknown===true||r.executionUncertain===true||r.executed===null||r.state==='EXECUTION_UNKNOWN'||r.success===false&&r.executed!==true&&r.executed!==false);
// One terminal latch across nested traversal helpers. Never restore after an
// uncertain cursor/page/getter dispatch; navigation itself has external effects.
export function navigationEvidence(service){
 if(service[marker])return service;
 const state={unknown:false,error:null},wrapped=Object.create(service);Object.defineProperty(wrapped,marker,{value:state});
 const stop=r=>{state.unknown=true;return state.error=new DomainError('EXECUTION_UNKNOWN','Ausführung einer Navigation oder Abfrage ist unbekannt. Keine weiteren Zugriffe oder automatische Cursor-/Fenster-Rückstellung.',{...(r?{result:r}:{}),executed:null,executionUnknown:true,noAutomaticRetry:true});};
 for(const name of ['read','set','call','invoke','page','focusTrack','listTracks','track','listDevices','device','parameters'])if(typeof service[name]==='function')wrapped[name]=async(...args)=>{
  if(state.error)throw state.error;
  try{const result=await service[name](...args);if(unknown(result))throw stop(result);return result;}
  catch(error){if(state.error)throw state.error;const receipt=error?.details?.result;if(unknown(receipt)||!(error instanceof DomainError)||['EXECUTION_UNKNOWN','TIMEOUT','BRIDGE_TIMEOUT','BRIDGE_OPERATION_FAILED','EXTENSION_DISCONNECTED'].includes(error.code))throw stop(receipt);if(error.details?.navigationUnconfirmed===true||receipt?.writesUncertainUntilReload===true){state.error=error;state.unconfirmed=true;}throw error;}
 };
 return wrapped;
}
export const navigationUnknown=service=>service[marker]?.unknown===true;
