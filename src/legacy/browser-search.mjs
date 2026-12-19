import {navigationEvidence} from './navigation-evidence.mjs';
import {performance} from 'node:perf_hooks';
import {DomainError} from './core.mjs';

// A soft budget stops starting more RPCs. An already dispatched RPC and the
// final scope checks may finish after it; this is not a hard HTTP deadline.
export async function searchBrowser(service,{query='',offset=0,limit=128},{now=()=>performance.now(),budgetMs=15000}={}){
 if(!Number.isSafeInteger(offset)||offset<0||!Number.isInteger(limit)||limit<1||limit>1024||typeof query!=='string'||!Number.isFinite(budgetMs)||budgetMs<=0)throw new DomainError('INVALID_ARGUMENT','Ungültiger Browser-Suchbereich.');
 service=navigationEvidence(service);
 const start=now(),elapsed=()=>Math.max(0,now()-start);
 const browser=await service.read('popupBrowser.exists');
 if(browser.value===false)throw new DomainError('BROWSER_NOT_OPEN','Browser zuerst öffnen.');
 if(browser.value!==true)throw new DomainError('OBSERVATION_NOT_READY','Browser-Öffnungszustand nicht bestätigt.');
 if(!Number.isSafeInteger(browser.observedRevision)||browser.observedRevision<0)throw new DomainError('OBSERVATION_NOT_READY','Browser-Sitzung nicht beobachtet.');
 const count=(await service.read('browserResults.itemCount')).value;
 if(!Number.isSafeInteger(count)||count<0)throw new DomainError('OBSERVATION_NOT_READY','Browser-Ergebniszahl nicht bestätigt.');
 if(offset>count)throw new DomainError('INVALID_ARGUMENT','Browser-Offset liegt hinter dem gelesenen Ergebnisende.');
 const end=offset+Math.min(limit,count-offset),results=[];
 let next=offset,namesRead=0,unavailableEntries=0,timeBudgetExhausted=false;
 const exhausted=()=>elapsed()>=budgetMs;
 while(next<end){
  if(exhausted()){timeBudgetExhausted=true;break;}
  await service.page('browserResults.scrollPosition',Math.floor(next/32)*32);
  const page=(await service.read('browserResults.scrollPosition')).value;
  if(!Number.isSafeInteger(page)||page<0||next<page||next>=page+32)throw new DomainError('STALE_TARGET','Browser-Bankposition enthält den angefragten Index nicht.');
  const pageEnd=Math.min(end,page+32);
  while(next<pageEnd){
   if(exhausted()){timeBudgetExhausted=true;break;}
   try{
    const name=(await service.read(`browserResults.${next-page}.name`)).value;
    if(typeof name!=='string')throw new DomainError('OBSERVATION_NOT_READY','Browser-Ergebnisname nicht bestätigt.');
    namesRead++;
    if(name.toLowerCase().includes(query.toLowerCase()))results.push({index:next,name});
   }catch(error){if(error.code!=='TARGET_NOT_FOUND')throw error;unavailableEntries++;}
   next++;
  }
  if((await service.read('browserResults.scrollPosition')).value!==page)throw new DomainError('STALE_TARGET','Browser-Bankposition während der Namensabfrage geändert.');
  if(timeBudgetExhausted)break;
 }
 const finalCount=(await service.read('browserResults.itemCount')).value,finalBrowser=await service.read('popupBrowser.exists');
 if(finalCount!==count||finalBrowser.value!==true||finalBrowser.observedRevision!==browser.observedRevision)throw new DomainError('STALE_TARGET','Browser-Sitzung oder Ergebniszahl während der Suche geändert.');
 const requestedRangeComplete=next===end,completeIndexCoverage=offset===0&&next===count;
 return {
  success:true,verified:true,state:requestedRangeComplete?'BROWSER_SEARCH_RANGE_VERIFIED':'BROWSER_SEARCH_PARTIAL',
  results,totalEntries:count,complete:completeIndexCoverage&&unavailableEntries===0,
  queryAppliedToReturnedNames:true,requestedRange:{offset,limit,endExclusive:end},
  inspectedRange:{offset,endExclusive:next},scannedEntries:next-offset,namesRead,unavailableEntries,
  requestedRangeComplete,completeIndexCoverage,nextOffset:next<count?next:null,
  timeBudgetExhausted,elapsedMs:elapsed(),budgetMs,budgetIsSoft:true,
  atomic:false,resultSetIdentityVerified:false,crossPageAtomic:false,
  verificationScope:'Beobachtete Namen und Indexpositionen in der geprüften Browser-Sitzung und Bank; Katalogidentität und atomarer Ergebnisstand sind nicht bestätigt.'
 };
}
