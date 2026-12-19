import {DomainError} from './core.mjs';

const pageLimit=256,maxPages=64;
const unavailable=new Set(['TARGET_NOT_PRESENT','CLIP_CONTENT_NOT_PRESENT']);
function scope(s){
 const b=s.bridge,v=b?.state;
 if(!b?.connected||b.compatible!==true||typeof v?.extensionInstanceId!=='string'||!v.extensionInstanceId||typeof v?.buildId!=='string'||!v.buildId)
  throw new DomainError('EXTENSION_SCOPE_UNKNOWN','Verbundenen Build und konkrete Extension-Instanz vor der Statusabfrage prüfen.');
 return {extensionInstanceId:v.extensionInstanceId,buildId:v.buildId};
}
function same(a,b){return a.extensionInstanceId===b.extensionInstanceId&&a.buildId===b.buildId;}
function identity(p){
 if(typeof p?.project!=='string'||!p.project.trim()||typeof p?.projectRootId!=='string'||!p.projectRootId.trim())throw new DomainError('PROJECT_NOT_READY','Statusseite enthält keine bestätigte Projektidentität.');
 return {project:p.project,projectRootId:p.projectRootId};
}
function sameProject(a,b){return a.project===b.project&&a.projectRootId===b.projectRootId;}
function requestedCellsMatch(requested,returned){
 if(!Array.isArray(requested)||!Array.isArray(returned)||requested.length!==returned.length)return false;
 const key=cell=>`${cell?.step}:${cell?.pitch}`;
 const expected=new Set(requested.map(key)),seen=new Set();
 for(const item of returned){
  const cell=item?.requestedCell,k=key(cell);
  if(!cell||!Number.isSafeInteger(cell.step)||!Number.isSafeInteger(cell.pitch)||typeof item.state!=='string'||!item.state||!expected.has(k)||seen.has(k))return false;
  seen.add(k);
 }
 return seen.size===expected.size;
}
function validatePage(r,prefix,offset,last,total){
 const c=r.coverage,e=r.entries,d=r.data;
 if(!c||!Array.isArray(e)||!d||typeof d!=='object'||Array.isArray(d)||c.prefix!==prefix||c.offset!==offset||c.limit!==pageLimit||
    !Number.isSafeInteger(c.totalRegisteredValues)||c.totalRegisteredValues<1||c.totalRegisteredValues<offset+e.length||
    c.returnedEntries!==e.length||e.length<1||e.length>pageLimit||e.length!==Math.min(pageLimit,c.totalRegisteredValues-offset)||
    (total!==undefined&&total!==c.totalRegisteredValues)||
    c.nextOffset!==(offset+e.length<c.totalRegisteredValues?offset+e.length:null))
  throw new DomainError('SNAPSHOT_INCOMPLETE','Statusseite oder Pagination ist unvollständig; keine weitere Abfrage.');
 let reads=0,absent=0,failed=0;
 for(const entry of e){
  const p=entry?.target;
  if(typeof p!=='string'||!p.startsWith(prefix)||p<=last)throw new DomainError('SNAPSHOT_INCOMPLETE','Statuspfade sind unsortiert, doppelt oder außerhalb des angeforderten Bereichs.');
  last=p;
  if(entry.verified===true){
   if(!entry.sample||entry.sample.target!==p||typeof entry.sample.context!=='string'||!Object.hasOwn(entry.sample,'value')||entry.sample.value===null||JSON.stringify(d[p])!==JSON.stringify(entry.sample))
    throw new DomainError('SNAPSHOT_INCOMPLETE','Bestätigter Statuswert fehlt oder stimmt nicht mit seinem Getter-Beleg überein.');
   reads++;
  }else if(unavailable.has(entry.state)&&entry.absenceEvidence){absent++;if(Object.hasOwn(d,p))throw new DomainError('SNAPSHOT_INCOMPLETE','Abwesender Statuswert wurde als Sample geliefert.');}
  else {failed++;if(Object.hasOwn(d,p)||!entry.error)throw new DomainError('SNAPSHOT_INCOMPLETE','Fehlerhafter Statuswert besitzt keinen eindeutigen Fehlerbeleg.');}
 }
 if(Object.keys(d).length!==reads||c.valuesRead!==reads||c.unavailableTargets!==absent||c.failedValues!==failed||r.success!==(failed===0)||r.verified!==(failed===0))
  throw new DomainError('SNAPSHOT_INCOMPLETE','Statuswerte, Coverage und Erfolgsstatus widersprechen einander.');
 return {last,total:c.totalRegisteredValues};
}

/** Strict native pages, temporally sampled. No silent legacy snapshot or retry. */
export async function registeredState(s,groups,{guard,expectedProject,expectedExtension}={}){
 let anchor,project,pagesRead=0,unknown=false,problem,dispatching=false;
 const sections={},pages=[];
 try{
  anchor=scope(s);
  if(expectedExtension&&!same(anchor,expectedExtension))throw new DomainError('STALE_TARGET','Extension während Zielauflösung gewechselt.');
  if(expectedProject)project=identity(expectedProject);
  for(const [name,prefix] of Object.entries(groups)){
   const section=sections[name]={data:{},entries:[],pages:[],complete:false};let offset=0,last='',total;
   do{
    if(pagesRead>=maxPages)throw new DomainError('SNAPSHOT_LIMIT_EXCEEDED','Statusabfrage hat ihr Seitenlimit erreicht; vorhandene Fenster separat prüfen.');
    if(!same(anchor,scope(s)))throw new DomainError('STALE_TARGET','Extension während Statusabfrage gewechselt; Teilwerte verworfen.');
    if(guard){dispatching=true;await guard();dispatching=false;}
    dispatching=true;const r=await s.call({op:'sessionSnapshot',path:prefix,offset,limit:pageLimit});dispatching=false;pagesRead++;
    // Unknown getter execution must stop even if an inconsistent receipt says success.
    if(r?.executionUnknown===true||r?.getterExecutionUnknown===true||r?.executed!==false||r?.executionUncertain===true){unknown=true;problem=r??{};pages.push({section:name,offset,result:r});break;}
    if(!same(anchor,scope(s)))throw new DomainError('STALE_TARGET','Extension während Statusabfrage gewechselt; Teilwerte verworfen.');
    if(r?.error?.code==='STALE_TARGET')throw new DomainError('STALE_TARGET','Native Statusbindung geändert; Teilwerte verworfen.');
    if(!r?.coverage){problem=r;pages.push({section:name,offset,result:r});break;}
    const p=identity(r.projectIdentity);if(project&&!sameProject(project,p))throw new DomainError('STALE_TARGET','Projekt während Statusabfrage gewechselt; Teilwerte verworfen.');project??=p;
    ({last,total}=validatePage(r,prefix,offset,last,total));
    const page={section:name,offset,result:r};pages.push(page);section.pages.push(page);
    Object.assign(section.data,r.data);section.entries.push(...r.entries);section.totalRegisteredValues=total;
    if(!r.success){problem=r;break;}
    if(r.coverage.nextOffset===null){section.complete=true;break;}offset=r.coverage.nextOffset;
   }while(true);
   if(problem)break;
  }
  if(!problem){
   if(!same(anchor,scope(s)))throw new DomainError('STALE_TARGET','Extension während Statusabfrage gewechselt; Teilwerte verworfen.');
   dispatching=true;const end=await s.call({op:'projectIdentity'});dispatching=false;
   if(end?.executionUnknown===true||end?.executed===null||end?.executionUncertain===true){unknown=true;problem=end;}
   else if(!end?.success){throw new DomainError('STALE_TARGET','Projektidentität nach Statusabfrage nicht bestätigt; Teilwerte verworfen.');}
   else if(!sameProject(project,identity(end.data))||!same(anchor,scope(s)))throw new DomainError('STALE_TARGET','Projekt oder Extension nach Statusabfrage gewechselt; Teilwerte verworfen.');
   if(!problem&&guard){dispatching=true;await guard();dispatching=false;}
  }
 }catch(error){
  const stale=error.code==='STALE_TARGET'||error.code==='EXTENSION_SCOPE_UNKNOWN';
  if(stale){for(const section of Object.values(sections)){section.data={};section.entries=[];section.complete=false;}pages.length=0;}
  problem={success:false,verified:false,error:{code:error.code||'READBACK_FAILED',message:error.code?error.message:'Statusabfrage fehlgeschlagen; keine automatische Wiederholung.'}};
  // A bridge throw after dispatch has no authoritative execution receipt.
  if(dispatching&&error.details?.knownScopeGuardFailure!==true||!error.code||['BRIDGE_OPERATION_FAILED','TIMEOUT','EXECUTION_UNKNOWN'].includes(error.code))unknown=true;
 }
 const complete=!problem&&Object.keys(groups).every(k=>sections[k]?.complete);
 return {success:complete,verified:complete,executed:false,executionScope:'project_mutation_only',state:complete?'REGISTERED_STATE_WINDOWS_READ':'SNAPSHOT_INCOMPLETE',
  sections,pages,projectIdentity:project,extensionScope:anchor,atomic:false,selectionChanged:false,bankPagingChanged:false,
  coverage:{requestedPrefixes:groups,pagesRead,maxPages,allRequestedPagesRead:complete,completeProjectState:false,completeArrangerTimeline:false,crossPageAtomic:false,crossPageRegistryIdentityVerified:false,
   verifiedScope:'individual_native_pages_with_matching_sampled_project_and_extension_identity'},
   executionUnknown:unknown,noAutomaticRetry:true,...(problem?{error:{code:problem.error?.code||'READBACK_FAILED',message:problem.error?.message||'Statusabfrage nicht vollständig bestätigt.'},cause:problem}:{})};
}

export async function arrangerState(s,a={}){
 const r=await registeredState(s,{arranger:'arranger.',transport:'transport.'});
 const requested=Array.isArray(a.cells),arranger=r.sections.arranger?.data??{},transport=r.sections.transport?.data??{};
 const base={...r,arranger,transport,arrangerClip:{},arrangerCursorSample:{requested,success:requested?false:null,verified:false,state:requested?'NOT_READ':'NOT_REQUESTED'},coverage:{...r.coverage,completeArrangerTimeline:false,arrangerCursorSampleRequested:requested,arrangerCursorSampleRead:false}};
 if(!requested)return base;
 if(!r.success||!r.verified||r.executionUnknown===true)return base;
 const anchor=r.extensionScope,project=r.projectIdentity;
 const cleared=(state,code,message,unknown=false,sample=null)=>{
  const sections=Object.fromEntries(Object.entries(r.sections??{}).map(([name,section])=>[name,{...section,data:{},entries:[],pages:[],complete:false}]));
  return {...base,success:false,verified:false,state,sections,pages:[],projectIdentity:null,extensionScope:null,arranger:{},transport:{},arrangerClip:{},arrangerCursorSample:{requested:true,success:false,verified:false,executed:unknown?null:sample?.executed??false,executionUnknown:unknown,state,error:{code,message}},coverage:{...base.coverage,allRequestedPagesRead:false,arrangerCursorSampleRead:false},executionUnknown:unknown,error:{code,message},noAutomaticRetry:true};
 };
 const stale=message=>cleared('STALE_TARGET','STALE_TARGET',message);
 const failed=(code,message,unknown=false,sample=null)=>unknown?cleared('EXECUTION_UNKNOWN',code,message,true,sample):({...base,success:false,verified:false,state:'ARRANGER_CURSOR_SAMPLE_INCOMPLETE',executionUnknown:false,noAutomaticRetry:true,arrangerCursorSample:{requested:true,success:false,verified:false,executed:sample?.executed??false,executionUnknown:false,state:sample?.state??'READBACK_FAILED',error:{code,message}},error:{code,message}});
 const confirmProject=async stage=>{
  let receipt;
  try{receipt=await s.call({op:'projectIdentity'});}
  catch{return failed('EXECUTION_UNKNOWN',`Projektidentitäts-Read ${stage} des Arranger-Cursor-Samples ist nach Dispatch unbekannt; keine Wiederholung.`,true);}
  if(receipt?.executionUnknown===true||receipt?.executed===null||receipt?.executionUncertain===true||(receipt?.executed!==undefined&&receipt.executed!==false))
   return failed('EXECUTION_UNKNOWN',`Projektidentitäts-Read ${stage} des Arranger-Cursor-Samples ist unbekannt; keine Folgeabfrage.`,true,receipt);
  try{
   if(receipt?.success!==true||receipt.verified!==true||!sameProject(project,identity(receipt.data))||!same(anchor,scope(s)))
    return stale(`Projekt oder Extension ${stage} des Arranger-Cursor-Samples geändert oder nicht bestätigt; Teilwerte verworfen.`);
  }catch{return stale(`Projekt- oder Extensionidentität ${stage} des Arranger-Cursor-Samples nicht bestätigt; Teilwerte verworfen.`);}
  return null;
 };
 try{if(!anchor||!same(anchor,scope(s)))return stale('Extension-Build oder Instanz hat sich vor dem Arranger-Cursor-Sample geändert.');}
 catch{return stale('Extension-Build oder Instanz ist vor dem Arranger-Cursor-Sample nicht mehr bestätigt.');}
 const beforeSample=await confirmProject('vor');if(beforeSample)return beforeSample;
 let sample;
 try{sample=await s.call({op:'notes',cursor:'arranger',channel:a.channel,cells:a.cells});}
 catch{return failed('EXECUTION_UNKNOWN','Arranger-Cursor-Getterantwort nach Dispatch unbekannt; kein Retry.',true);}
 if(sample?.executionUnknown===true||sample?.executionUncertain===true||sample?.executed!==false)
  return failed('EXECUTION_UNKNOWN','Arranger-Cursor-Getter liefert keinen eindeutigen Nicht-Mutations-/Ausführungsbeleg; keine Folgeabfrage.',true,sample);
 const d=sample?.data;
 if(sample?.success!==true||sample?.verified!==false||!d||d.cursor!=='arranger'||d.samplesConsistent!==true||d.clipIdentityVerified!==false||d.fullClipVerified!==false||d.cursorMayFollowUiSelection!==true||!requestedCellsMatch(a.cells,d.cells))
  return failed(sample?.error?.code??'SNAPSHOT_INCOMPLETE','Arranger-Cursor-Sample ist unvollständig oder beansprucht eine nicht belegte Clipidentität.',false,sample);
 try{if(!same(anchor,scope(s)))return stale('Extension-Build oder Instanz hat sich während des Arranger-Cursor-Samples geändert.');}
 catch{return stale('Extension-Build oder Instanz ist nach dem Arranger-Cursor-Sample nicht mehr bestätigt.');}
 const afterSample=await confirmProject('nach');if(afterSample)return afterSample;
 return {...base,success:true,verified:false,state:'SAMPLED_ARRANGER_CURSOR_STATE',arrangerClip:d,arrangerCursorSample:{requested:true,success:true,verified:false,executed:false,executionUnknown:false,state:sample.state,verificationScope:sample.verificationScope,samplesConsistent:true,clipIdentityVerified:false,fullClipVerified:false,cursorMayFollowUiSelection:true,requestedCells:a.cells.length},coverage:{...base.coverage,arrangerCursorSampleRead:true,arrangerCursorSampleCells:a.cells.length}};
}

export async function transportState(s){
 const r=await registeredState(s,{transport:'transport.'});return {...r,data:r.sections.transport?.data??{}};
}

function targetGuard(s,path,value,context){return async()=>{
 const r=await s.call({op:'read',path,mode:'normalized'});
 if(r?.executionUnknown===true||r?.executed===null||r?.executionUncertain===true)throw new DomainError('EXECUTION_UNKNOWN','Status-Zielgetter ohne eindeutigen Ausführungsnachweis; keine weiteren Zugriffe.');
 if(!r?.success||r.verified!==true||r.value!==value||typeof context!=='string'||r.context!==context)throw new DomainError('STALE_TARGET','Aufgelöstes Statusziel oder Kontext geändert; Teilwerte verworfen.',{knownScopeGuardFailure:true});
};}
async function initialScope(s){
 const extension=scope(s),r=await s.call({op:'projectIdentity'});
 if(r?.executionUnknown===true||r?.executed===null||r?.executionUncertain===true)throw new DomainError('EXECUTION_UNKNOWN','Projektgetter ohne eindeutigen Ausführungsnachweis; keine weiteren Zugriffe.');
 if(!r?.success||!same(extension,scope(s)))throw new DomainError('STALE_TARGET','Projektbindung vor Zielauflösung nicht bestätigt.');
 return {expectedProject:identity(r.data),expectedExtension:extension};
}
export async function trackState(s,a){
 const before=await initialScope(s),t=await s.track(a.track),r=await registeredState(s,{track:t.handle+'.'},{...before,guard:targetGuard(s,t.handle+'.channelId',t.id,t.context)});
 return {...r,track:t,state:r.sections.track?.data??{},snapshotState:r.state,selectionChanged:null,bankPagingChanged:true,navigationScope:'target_resolution_may_page_banks_snapshot_pages_do_not_navigate'};
}
export async function deviceState(s,a){
 const before=await initialScope(s),d=await s.device(a.track,a.device),r=await registeredState(s,{device:d.handle+'.'},{...before,guard:targetGuard(s,d.handle+'.name',d.name,d.context)});
 return {...r,device:d,state:r.sections.device?.data??{},snapshotState:r.state,selectionChanged:null,bankPagingChanged:true,navigationScope:'target_resolution_may_navigate_cursors_and_banks_snapshot_pages_do_not_navigate'};
}
export async function mixerState(s){
 const before=await initialScope(s),inventory=await s.listTracks(),r=await registeredState(s,{window:'tracks.',master:'master.'},before);
 return {...r,tracks:inventory.tracks,window:r.sections.window?.data??{},master:r.sections.master?.data??{},selectionChanged:null,bankPagingChanged:true,navigationScope:'track_inventory_pages_and_attempts_bank_restoration_snapshot_pages_do_not_navigate'};
}
