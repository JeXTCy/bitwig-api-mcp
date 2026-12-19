import {createHash,randomUUID} from 'node:crypto';
import {safeBridgeAuditFields} from './bridge-dispatch-scope.mjs';
const own=(value,key)=>value!=null&&Object.hasOwn(value,key)&&value[key]!==undefined;
const forbidden=/^(?:authorization|cookie|cookies|headers|password|passwd|secret|secrets|token|tokens|access[_-]?token|refresh[_-]?token|api[_-]?key|private[_-]?key|oauth[_-]?token|credentials|prompt|prompts|payload|body|args|arguments|stack)$/i;
const redact=s=>s.replace(/Bearer\s+\S+|sk-[A-Za-z0-9_-]+|(?:api[_-]?key|access[_-]?token|password)\s*[:=]\s*\S+/gi,'[ENTFERNT]');
export function sanitized(value,depth=0,seen=new WeakSet()){
 if(value==null||typeof value==='boolean')return value;
 if(typeof value==='number')return Number.isFinite(value)?value:null;
 if(typeof value==='string')return redact(value);
 if(typeof value!=='object'||depth>32||seen.has(value))return null;
 seen.add(value);
 const result=Array.isArray(value)?value.map(v=>sanitized(v,depth+1,seen)):Object.fromEntries(Object.entries(value).filter(([k])=>!forbidden.test(k)&&!['__proto__','constructor','prototype'].includes(k)).map(([k,v])=>[k,sanitized(v,depth+1,seen)]));
 seen.delete(value);return result;
}
const selectorKeys=['id','index','name','nameMatch','type','kind','channelId','parameterId','sceneIndex'];
const selectionObserverCauseTypes=new Set(['IllegalArgumentException','IllegalStateException','NullPointerException','UnsupportedOperationException','SecurityException','PublicApiException']);
function selector(value){if(!value||typeof value!=='object'||Array.isArray(value))return undefined;const result=Object.fromEntries(selectorKeys.filter(k=>own(value,k)&&['string','number','boolean'].includes(typeof value[k])).map(k=>[k,sanitized(value[k])]));return Object.keys(result).length?result:undefined;}
export function requestedTarget(args={},depth=0){
 if(!args||typeof args!=='object'||Array.isArray(args)||depth>4)return null;
 const result={};
 for(const key of ['path','method','id','name','action','property','trackId','deviceId','parameterId','sceneIndex','expectedName','expectedCount','cursor','index'])if(own(args,key)&&['string','number','boolean'].includes(typeof args[key]))result[key]=sanitized(args[key]);
 for(const key of ['track','device','parameter','target']){const value=selector(args[key]);if(value)result[key]=value;}
 for(const key of ['route','parentRoute'])if(Array.isArray(args[key])){result[key]=args[key].slice(0,33).map(step=>({ ...selector(step),...(step?.container?{container:selector(step.container)}:{}) }));if(args[key].length>33)result[key+'Truncated']=true;}
 if(args.container){const value=selector(args.container);if(value)result.container=value;}
 if(args.destination){const value=requestedTarget(args.destination,depth+1);if(value)result.destination=value;}
 return Object.keys(result).length?result:null;
}
const solutions={
 TRACK_NOT_FOUND:'Tracks erneut vollständig auflisten und eine aktuelle Channel-ID verwenden.',
 AMBIGUOUS_TRACK:'Gefundene Tracks vergleichen und das Ziel mit einer konkreten Channel-ID wählen.',
 DEVICE_NOT_FOUND:'Devices des Zieltracks erneut auflisten und eine aktuelle Route verwenden.',
 AMBIGUOUS_DEVICE:'Gefundene Devices vergleichen und eine eindeutige aktuelle Route wählen.',
 PARAMETER_NOT_FOUND:'Direkte Parameter des gebundenen Devices neu lesen und eine aktuelle Parameter-ID verwenden.',
 AMBIGUOUS_PARAMETER:'Parameterkandidaten vergleichen und eine konkrete Parameter-ID verwenden.',
 READBACK_FAILED:'Ziel und Ausführungsnachweis unabhängig neu lesen; eine mögliche Mutation nicht automatisch wiederholen.',
 READBACK_MISMATCH:'Istwert, Vorwert und Zielkontext unabhängig prüfen; eine ausgeführte Mutation nicht erneut senden.',
 BITWIG_API_UNSUPPORTED:'Öffentliche Methoden und tatsächliche Bindung über inspect/capabilities prüfen.',
 BROWSER_NOT_OPEN:'Browserzustand lesen und den Browser am eindeutig gewählten Ziel öffnen.',
 INVALID_VALUE:'Tool-Schema und Einheit prüfen und einen gültigen Wert verwenden.',
 VALUE_OUT_OF_RANGE:'Belegten Wertebereich prüfen; für normalisierte Values gilt 0 bis 1.',
 PROJECT_NOT_READY:'Aktives Projekt und Root-ID prüfen; nur nach bestätigter Projektbereitschaft fortfahren.',
 TIMEOUT:'Tatsächlichen Zielzustand und Receipts unabhängig lesen; unbekannte Ausführung nicht wiederholen.',
 EXTENSION_NOT_CONNECTED:'Verbindung und geladenen Controller prüfen; tatsächliche Zielwerte nach Wiederverbindung neu lesen.',
 EXTENSION_BUILD_MISMATCH:'Installierten Archiv-Hash und geladenen Build unabhängig mit dem vorgesehenen Build abgleichen.',
 INVALID_ARGUMENTS:'Tool-Schema und gemeldete Feldpfade prüfen; diese Anfrage wurde vor dem Handler abgewiesen.',
 INVALID_TOOL_RESULT:'Das Handler-Ergebnis ist unvollständig. Tatsächlichen Zielzustand unabhängig lesen; ohne Receipt bleibt die Ausführung unbekannt und darf nicht wiederholt werden.',
 TOOL_NOT_FOUND:'Aktuelle Tool-Liste über tools/list lesen und einen vorhandenen Tool-Namen verwenden.',
 TASK_AUGMENTATION_UNSUPPORTED:'Dieses Tool ohne task-Augmentierung aufrufen; Tasks sind nicht als Fähigkeit angeboten.',
 BACKPRESSURE:'Wartende Operationen abarbeiten lassen und den Zustand neu lesen.',
 REQUEST_CANCELLED:'Diese Anfrage wurde vor dem Handler-Eintritt beendet; kein Bitwig-Befehl aus diesem Handler wurde gesendet. Für einen neuen Auftrag den aktuellen Zielzustand neu lesen.',
 VERIFICATION_UNAVAILABLE:'Die ausgeführte Methode hat noch keine geprüfte Zuordnung zum Zielzustand. Den tatsächlichen Zielwert unabhängig beobachten; den Befehl nicht erneut senden.',
 INTERNAL_ERROR:'Lokale Diagnose und tatsächlichen Zielzustand prüfen; Ausführung bleibt ohne Receipt unbekannt.'
};
const messages={READBACK_MISMATCH:'Readback bestätigt den angeforderten Zielwert nicht.',READBACK_FAILED:'Der tatsächliche Zielzustand konnte nicht unabhängig bestätigt werden.',EXECUTION_UNKNOWN:'Für die angeforderte Operation fehlt ein eindeutiger Ausführungsnachweis.',PARTIAL_EXECUTION:'Mindestens eine Teiloperation wurde ausgeführt; der vollständige Zielzustand ist nicht bestätigt.',VIEWPORT_RESTORE_FAILED:'Das interne Bankfenster konnte nach der Operation nicht bestätigt zurückgestellt werden.',TIMEOUT:'Die Antwortfrist ist abgelaufen; der tatsächliche Zielzustand bleibt ungeklärt.'};
function findValue(result,key){
 const candidates=[result,result?.error,result?.error?.result,result?.dispatchReceipt,result?.error?.dispatchReceipt];
 for(const candidate of candidates)if(own(candidate,key))return candidate.known?.[key]===false?{known:false,value:null}:{known:true,value:sanitized(candidate[key])};
 return {known:false,value:null};
}
export function errorResult(input,context={}){
 // Successful results and their verification scope are not reinterpreted.
 if(input?.success===true)return input;
 const result=sanitized(input&&typeof input==='object'?input:{}),originalError={...(result.error||{})};
 for(const key of ['success','verified','executed','executionUnknown'])delete originalError[key];
 const code=typeof originalError.code==='string'&&/^[A-Z][A-Z0-9_]{0,95}$/.test(originalError.code)?originalError.code:['READBACK_MISMATCH','READBACK_FAILED','EXECUTION_UNKNOWN','PARTIAL_EXECUTION','VIEWPORT_RESTORE_FAILED','TIMEOUT'].includes(result.state)?result.state:result.state==='COMMAND_EXECUTED'&&result.executed===true?'VERIFICATION_UNAVAILABLE':'INTERNAL_ERROR';
 const target=own(originalError,'target')&&originalError.known?.target!==false?originalError.target:context.target??requestedTarget(context.args)??(own(result,'target')?result.target:null);
 const candidates=own(originalError,'candidates')?originalError.candidates:own(result,'candidates')?result.candidates:null;
 const previous=findValue(result,'previous'),actual=findValue(result,'actual');let requested=findValue(result,'requested');
 if(!requested.known&&own(context.args,'value'))requested={known:true,value:sanitized(context.args.value)};
 const executed=context.beforeDispatch===true?false:own(result,'executed')&&[true,false,null].includes(result.executed)?result.executed:null;
 const solution=originalError.solution||solutions[code]||'Ziel, öffentliche Fähigkeit und aktuellen Zustand neu prüfen; konkrete Ursache anhand des Fehlercodes eingrenzen.';
 const noRetry=executed!==false||result.noAutomaticRetry===true||result.executionUnknown===true||result.executionUncertain===true;
 const fields={code,message:typeof originalError.message==='string'?originalError.message:code==='VERIFICATION_UNAVAILABLE'?'Der API-Aufruf wurde ausgeführt; der angeforderte Zielzustand ist noch nicht unabhängig bestätigt.':messages[code]||'Interner Fehler; lokale Diagnose erforderlich.',target,candidates,solution:solution+(noRetry&&!/nicht.*(?:wiederholen|erneut)|nicht erneut|nicht automatisch/i.test(solution)?' Ohne geklärten Ausführungsnachweis nicht automatisch wiederholen.':''),previous:previous.value,actual:actual.value,requested:requested.value,known:{target:target!==null,candidates:candidates!==null,previous:previous.known,actual:actual.known,requested:requested.known}};
 return {...result,success:false,verified:false,state:typeof result.state==='string'?result.state:'FAILED',executed,executionUnknown:executed===null||result.executionUnknown===true,noAutomaticRetry:noRetry,requestId:context.requestId||result.requestId||randomUUID(),error:{...originalError,...fields}};
}
export function thrownResult(error,context={}){
 const details=error?.details&&typeof error.details==='object'?sanitized(error.details):{};
 const coded=typeof error?.code==='string'&&/^[A-Z][A-Z0-9_]{0,95}$/.test(error.code);
 return errorResult({success:false,verified:false,state:'FAILED',error:{...details,code:coded?error.code:'INTERNAL_ERROR',message:coded?redact(error.message||'Fehler ohne Nachricht.'):'Interner Fehler; lokale Diagnose erforderlich.'}},context);
}
function selectionFailureAuditFields(tool,result){
 if(tool!=='bitwig_get_track_selection')return {};
 const receiptCandidates=[result?.error?.result,result?.error?.result?.error?.result,result?.followingReadback];
 const receipt=receiptCandidates.find(value=>value&&typeof value==='object'&&!Array.isArray(value));
 if(!receipt)return {};
 const path=receipt.selectionFailurePath;
 const failureClass=path==='primaryFreshness'?'PRIMARY_FRESHNESS':path==='master.selectionCallbacks'?'MASTER_SELECTION_CALLBACKS':typeof path==='string'&&/^tracks\.\d+\.selectionCallbacks$/.test(path)?'TRACK_SELECTION_CALLBACKS':typeof path==='string'?'OTHER':'UNKNOWN';
 const nativeError=receipt.error?.code;
 const failureKind=nativeError==='SELECTION_CALLBACK_REFRESH_UNCERTAIN'?'CALLBACK_REFRESH_UNCERTAIN':nativeError==='SELECTION_PRECONDITION_READ_UNKNOWN'?'PRECONDITION_READ_UNKNOWN':'OTHER';
 const causeType=receipt.error?.causeType;
 const refreshCount=receipt.callbackRefreshRegistrationsPerInstance;
 const uncertainty=receipt.callbackRefreshUncertainty;
 const uncertaintyStages=['NONE','EDITOR_OBSERVER_REGISTRATION','MIXER_OBSERVER_REGISTRATION'];
 return {
  nativeReceiptState:receipt.guardExecutionUnknown===true||receipt.state==='GUARD_READ_UNKNOWN'?'GUARD_READ_UNKNOWN':'OTHER',
  nativeReceiptError:failureKind,
  nativeReceiptCauseType:selectionObserverCauseTypes.has(causeType)?causeType:undefined,
  selectionFailureClass:failureClass,
  preconditionReadUnknown:typeof receipt.preconditionHelperReadUnknown==='boolean'?receipt.preconditionHelperReadUnknown:undefined,
  callbackRefreshMode:['none','ifMissing'].includes(receipt.callbackRefreshMode)?receipt.callbackRefreshMode:undefined,
  callbackRefreshRegistrations:Number.isSafeInteger(refreshCount)&&refreshCount>=0&&refreshCount<=32?refreshCount:undefined,
  callbackRefreshEvidencePresent:receipt.callbackRefreshEvidence!=null&&typeof receipt.callbackRefreshEvidence==='object'&&!Array.isArray(receipt.callbackRefreshEvidence),
  callbackRefreshLatchActive:typeof uncertainty?.active==='boolean'?uncertainty.active:undefined,
  callbackRefreshLatchStage:uncertaintyStages.includes(uncertainty?.stage)?uncertainty.stage:undefined
 };
}
export function safeAuditEntry(tool,result,durationMs,context={}){
 const numeric=value=>typeof value==='boolean'||typeof value==='number'&&Number.isFinite(value)?value:undefined;
 const target=result.error?.target??context.target??result.target;
 return {timestamp:new Date().toISOString(),requestId:result.requestId,tool,state:result.state,executed:result.executed,verified:result.verified,error:result.error?.code,durationMs,targetHash:target==null?undefined:createHash('sha256').update(JSON.stringify(target)).digest('hex'),apiCallHash:typeof result.apiCall==='string'?createHash('sha256').update(result.apiCall).digest('hex'):undefined,previous:numeric(result.error?.previous??result.previous),requested:numeric(result.error?.requested??result.requested),actual:numeric(result.error?.actual??result.actual),...selectionFailureAuditFields(tool,result),...safeBridgeAuditFields(context.dispatchEvidence)};
}
