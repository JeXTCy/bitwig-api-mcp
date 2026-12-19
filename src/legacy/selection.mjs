import {bridgeKnownSequenceFailure} from './bridge-dispatch-scope.mjs';
import {DomainError,failure} from './core.mjs';
import {equivalentContent} from './tracks.mjs';
import {navigationEvidence,navigationUnknown} from './navigation-evidence.mjs';
import {confirmedTrackBankState} from './track-bank-paging.mjs';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
const ok=r=>{if(!r?.success)throw new DomainError(r?.error?.code||'READBACK_FAILED',r?.error?.message||'Track-Auswahl nicht bestätigt.',{result:r});return r;};
function selectionReader(receipt){
 if(receipt?.success===false&&receipt.executed===false&&receipt.executionUnknown===false&&receipt.guardExecutionUnknown===false){const native=receipt.nativeCallEvidence,guard=receipt.guardCallEvidence;if(native?.available===true&&native.entered===0&&native.returned===0&&native.untrackedMutationPossible===false&&guard?.available===true&&Number.isSafeInteger(guard.entered)&&guard.entered>=0&&guard.entered===guard.returned&&guard.untrackedMutationPossible===false)throw bridgeKnownSequenceFailure(receipt.error?.code??receipt.state,'Auswahlreader blieb ohne Auswahlmutation; vollständige eigene Bridge-Receipts müssen die bekannte Sequenz bestätigen.',{result:receipt,selectionMutationExecuted:false});}
 return ok(receipt);
}
const ids=list=>[...list.tracks,list.master].map(t=>t.id).sort();
const flags=t=>t&&typeof t.id==='string'&&t.id.length>0&&typeof t.editorSelected==='boolean'&&typeof t.mixerSelected==='boolean'&&Number.isSafeInteger(t.editorRevision)&&t.editorRevision>0&&Number.isSafeInteger(t.mixerRevision)&&t.mixerRevision>0;
const sameFlags=(a,b)=>a.id===b.id&&a.editorSelected===b.editorSelected&&a.mixerSelected===b.mixerSelected;
function inventory(list){
 const size=list.bankWindow?.size,rows=list.bankItems;
 if(list.success!==true||list.verified!==true||!list.projectScope||!Number.isSafeInteger(list.bankItemCount)||list.bankItemCount<0||!Number.isSafeInteger(size)||size<0||size===0&&list.bankItemCount>0||!Array.isArray(rows)||rows.length!==list.bankItemCount||rows.some((t,i)=>t.bankIndex!==i||typeof t.id!=='string'||!t.id)||new Set(rows.map(t=>t.id)).size!==rows.length||!flagsIdentity(list.master)||!Array.isArray(list.tracks)||list.count!==list.tracks.length||new Set(list.tracks.map(t=>t.id)).size!==list.tracks.length||list.tracks.some(t=>t.id===list.master.id||!rows.some(r=>r.id===t.id&&r.bankIndex===t.bankIndex))||rows.some(r=>r.id!==list.master.id&&!list.tracks.some(t=>t.id===r.id)))throw new DomainError('SNAPSHOT_INCOMPLETE','Bestätigte Trackbankgröße, Bankreihenfolge oder Masterbindung fehlt.');
 return {size,rows};
}
function validatePrimaryGetterProof(receipt,page){
 if(receipt.primaryFreshnessMode!=='stableGetters')return;
 const proof=page.primaryFreshnessEvidence;
 if(receipt.primaryGetterFreshnessVerified!==true||proof?.mode!=='stableGetters'||!proof.fields||Object.keys(proof.fields).sort().join(',')!=='selectedTrack.channelId,selectedTrack.exists')throw new DomainError('SNAPSHOT_INCOMPLETE','Expliziter Primärwert-Getterbeleg fehlt.');
 for(const field of ['exists','channelId']){const stamp=page.primaryObserved?.[field],p=proof.fields['selectedTrack.'+field];if(!stamp||!p||p.source!=='PUBLIC_GETTER_MATCHES_EXISTING_CALLBACK'||!Number.isSafeInteger(p.callbackEpoch)||p.callbackEpoch<=0||!Number.isSafeInteger(p.callbackRevision)||p.callbackRevision<=0||!Number.isSafeInteger(p.minimumCallbackEpoch)||p.minimumCallbackEpoch<0||p.callbackEpoch!==stamp.epoch||p.callbackRevision!==stamp.revision||p.callbackAfterFence!==(p.callbackEpoch>p.minimumCallbackEpoch))throw new DomainError('SNAPSHOT_INCOMPLETE','Primärwert-Getterbeleg stimmt nicht mit realen Beobachtungen überein.');}
}
const flagsIdentity=t=>t&&typeof t.id==='string'&&t.id.length>0;
function validateCallbackRefreshProof(receipt,page){
 if(receipt.callbackRefreshMode!=='ifMissing')return;
 const proof=page.callbackRefreshEvidence;
 if(!proof||typeof proof!=='object'||Array.isArray(proof)||!isDeepStrictEqual(proof,receipt.callbackRefreshEvidence)||receipt.callbackRefreshRegistrationLimit!==32||!Number.isSafeInteger(receipt.callbackRefreshRegistrationsPerInstance)||receipt.callbackRefreshRegistrationsPerInstance<0||receipt.callbackRefreshRegistrationsPerInstance>32)throw new DomainError('SNAPSHOT_INCOMPLETE','Gebundener Auswahlcallback-Refreshbeleg fehlt.');
 for(const[path,p]of Object.entries(proof)){const row=path==='master'?page.master:page.items?.find(t=>'tracks.'+(t.index-page.offset)===path);if(!row||!p||p.source!=='PUBLIC_SELECTION_CALLBACK_REBIND'||p.ownerId!==row.id||p.ready!==true||p.editorRegistrationReturned!==true||p.mixerRegistrationReturned!==true||!['generation','editorCallbacks','mixerCallbacks','editorRevision','mixerRevision'].every(k=>Number.isSafeInteger(p[k])&&p[k]>0)||p.generation>receipt.callbackRefreshRegistrationsPerInstance||!['invalidationRevision','scopeEpoch'].every(k=>Number.isSafeInteger(p[k])&&p[k]>=0)||p.editorRevision!==row.editorRevision||p.mixerRevision!==row.mixerRevision)throw new DomainError('SNAPSHOT_INCOMPLETE','Neue echte Auswahlcallbacks oder ihre Scopebindung fehlen.');}
}
function selectionPage(receipt,anchor){
 const actual=confirmedTrackBankState(receipt,'tracks',{items:true,profile:'identity',anchor}),page=receipt.data,samples=receipt.selectionSamples;
 if(receipt.selectionValuesVerified!==true||!page||!Array.isArray(samples)||samples.length!==2)throw new DomainError('SNAPSHOT_INCOMPLETE','Zwei spätere Auswahlframes fehlen.');
 const {readAt,...data}=page;validatePrimaryGetterProof(receipt,page);validateCallbackRefreshProof(receipt,page);
 for(let i=0;i<2;i++){
  const sample=samples[i];validatePrimaryGetterProof(receipt,sample.selection);validateCallbackRefreshProof(receipt,sample.selection);let frame;try{frame=JSON.parse(sample.frameContext);}catch{throw new DomainError('SNAPSHOT_INCOMPLETE','Auswahlframe ist ungültig.');}
  if(sample.sampleTick!==receipt.samples[i].sampleTick||sample.context!==createHash('sha256').update(sample.frameContext).digest('hex')||!Array.isArray(frame)||frame.length!==2||frame[0]!==receipt.samples[i].frameContext||!isDeepStrictEqual(frame[1],sample.selection)||!isDeepStrictEqual(sample.selection,data))throw new DomainError('SNAPSHOT_INCOMPLETE','Auswahlframes und Readerdaten stimmen nicht überein.');
 }
 if(page.count!==actual.count||page.offset!==actual.offset||!Array.isArray(page.items)||page.items.length!==actual.items.length||page.items.some((t,i)=>t.id!==actual.items[i].id||t.index!==actual.items[i].bankIndex)||!flags(page.master)||page.items.some(t=>!flags(t)))throw new DomainError('OBSERVATION_NOT_READY','Auswahlflags, Master oder Fensteridentitäten sind nicht vollständig bestätigt.');
 for(const [owner,stamps]of [[page.master.id,page.masterObserved],[page.primaryTrackId,page.primaryObserved]])if(!stamps?.channelId||!stamps?.exists||!Object.values(stamps).every(o=>Number.isSafeInteger(o.epoch)&&o.epoch>0&&Number.isSafeInteger(o.revision)&&o.revision>0)||stamps.channelId.value!==owner&&!(owner===null&&stamps.exists.value===false)||owner!==null&&stamps.exists.value!==true)throw new DomainError('OBSERVATION_NOT_READY','Eigene Master-/Primäridentitätsbeobachtung fehlt.');
 return {actual,page};
}
export async function getTrackSelection(s){
 s=navigationEvidence(s);
 const before=await s.listTracks(),{size,rows}=inventory(before),project=(await s.read('application.projectName')).value,primary=(await s.read('selectedTrack.exists')).value?(await s.read('selectedTrack.channelId')).value:null,previous=(await s.read('tracks.scrollPosition')).value,items=[];let master=null,scopeLost=false;
 if(project!==before.projectScope.project)throw new DomainError('STALE_TARGET','Projektname stimmt nicht mit der bestätigten Inventurbindung überein.');
 try{
  for(let offset=0;offset<Math.max(1,before.bankItemCount);offset+=Math.max(1,size)){
   await s.page('tracks.scrollPosition',offset,{anchor:before.projectScope});
   const expected=rows.slice(offset,offset+size),preconditions=[{path:'application.projectName',value:project},{path:'tracks.itemCount',value:before.bankItemCount},{path:'tracks.scrollPosition',value:offset},...expected.map(t=>({path:`tracks.${t.bankIndex-offset}.channelId`,value:t.id}))];
   const {actual,page}=selectionPage(selectionReader(await s.call({op:'trackSelectionWindow',primaryFreshness:'stableGetters',callbackRefresh:'ifMissing',expectedCount:before.bankItemCount,expectedOffset:offset,preconditions})),before.projectScope);
   if(actual.size!==size||actual.capacity!==before.bankWindow.capacity||page.master.id!==before.master.id||master&&!sameFlags(master,page.master))throw new DomainError('CONCURRENT_CHANGE','Trackbankgröße oder unabhängige Masterauswahl geändert.');
   master=page.master;
   if(page.count!==before.bankItemCount||page.offset!==offset||page.primaryTrackId!==primary||!equivalentContent(page.items.map(t=>t.id),expected.map(t=>t.id)))throw new DomainError('CONCURRENT_CHANGE','Auswahlfenster, IDs oder primärer Track wurden geändert.');
   items.push(...page.items);
  }
  const after=await s.listTracks(),selected=(await s.read('selectedTrack.exists')).value?(await s.read('selectedTrack.channelId')).value:null;
  inventory(after);if(!isDeepStrictEqual(before.projectScope,after.projectScope)){scopeLost=true;throw new DomainError('STALE_TARGET','Projektbindung während Auswahl-Inventur geändert.');}
  if((await s.read('application.projectName')).value!==project||selected!==primary||!equivalentContent(ids(before),ids(after))||!isDeepStrictEqual(rows,after.bankItems)||!isDeepStrictEqual(before.bankWindow,after.bankWindow)||items.length!==before.bankItemCount||new Set(items.map(t=>t.id)).size!==items.length)throw new DomainError('CONCURRENT_CHANGE','Projekt/Tracks oder primäre Auswahl während Inventur geändert.');
  const bankMaster=items.find(t=>t.id===master.id);if(bankMaster&&!sameFlags(bankMaster,master))throw new DomainError('CONCURRENT_CHANGE','Bank-Master und separate Masterauswahl widersprechen sich.');
  if(!bankMaster)items.push({...master,bankIndex:null});
 }catch(error){if(['STALE_TARGET','GUARD_READ_UNKNOWN'].includes(error.code))scopeLost=true;throw error;}finally{if(!navigationUnknown(s)&&!scopeLost)await s.page('tracks.scrollPosition',previous,{anchor:before.projectScope});}
 return {success:true,verified:true,complete:true,project,primaryTrackId:primary,editorTrackIds:items.filter(t=>t.editorSelected).map(t=>t.id),mixerTrackIds:items.filter(t=>t.mixerSelected).map(t=>t.id),tracks:items,source:'public_selection_observers_and_follow_selection_cursor',note:'Tatsächliche Editor-/Mixer-Observer getrennt vom internen Ziel-Cursor. Vollständige globale Track-ID-Abdeckung inklusive Master; kein atomarer UI-Snapshot und kein allein aus dem internen Cursor abgeleiteter Selektionsstatus.'};
}
export async function selectTrack(s,a){
 s=navigationEvidence(s);
 let submitted=false,executed=false;
 try{
  const target=await s.track(a.track),project=(await s.read('application.projectName')).value,count=(await s.read('tracks.itemCount')).value;
  if(a.expectedName!==target.name)throw new DomainError('STALE_TARGET','Track-Name stimmt nicht mit dem gelesenen Vorwert überein.');
  const conditions=[{path:'application.projectName',value:project},{path:'tracks.itemCount',value:count},{path:target.handle+'.channelId',value:target.id},{path:target.handle+'.name',value:target.name},{path:target.handle+'.exists',value:true}];
  submitted=!a.dryRun;const result=await s.call({op:'selectTrack',path:target.handle,trackId:target.id,selectionMode:a.mode,confirm:a.confirm,dryRun:a.dryRun,preconditions:conditions});submitted=false;executed=result.executed===true;
  if(a.dryRun||result.verified!==true)return result;
  const actual=ok(await getTrackSelection(s)),selected=a.mode==='editor'?actual.editorTrackIds:actual.mixerTrackIds;
  if(actual.project!==project||!selected.includes(target.id)||a.mode==='editor'&&actual.primaryTrackId!==target.id)throw new DomainError('READBACK_MISMATCH','Unabhängige Auswahl-Inventur bestätigt Zieltrack nicht.');
  return {...result,success:true,verified:true,state:'TARGET_STATE_VERIFIED',selection:actual,verification:'actual_mode_specific_callback_and_independent_selection_inventory',note:'Zielauswahl bestätigt. Andere selektierte IDs werden ausdrücklich zurückgegeben; keine unbeobachtete exklusive Mehrfachauswahl behauptet.'};
 }catch(error){if(submitted&&error.details?.result?.executed===true)executed=true;const uncertain=submitted||navigationUnknown(s);return {...failure(error),executed:uncertain&&!executed?null:executed,mainCommandExecutionKnown:executed,executionUnknown:uncertain,noAutomaticRetry:uncertain,state:uncertain?'EXECUTION_UNKNOWN':'FAILED'};}
}

