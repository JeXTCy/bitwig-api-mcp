import {DomainError} from './core.mjs';

// Structural deletion can invalidate the saved viewport. Read the new bound;
// this navigation never repeats the structural command.
export async function restorePage(read,page,bank,previous){
 const count=(await read(`${bank}.itemCount`)).value;
 if(!Number.isInteger(count)||count<0||!Number.isInteger(previous)||previous<0)throw new DomainError('SNAPSHOT_INCOMPLETE','Bank-Grenze für Fenster-Rückstellung nicht bestätigt.');
 const actual=Math.min(previous,Math.max(0,count-1));
 await page(`${bank}.scrollPosition`,actual);
 return {requested:previous,actual,clamped:actual!==previous};
}

// A timed-out navigation setter is never dispatched a second time. Only fresh
// native reads can finish the page change, in the original observed context.
export async function observedPage(read,call,path,index,{timeoutMs=4000,now=Date.now,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))}={}){
 const before=await read(path);
 if(before.value===index)return;
 const result=await call({op:'set',path,value:index,context:before.context,expectedCurrent:before.value});
 if(result.success===true&&result.verified===true)return;
 const fail=()=>{throw new DomainError(result.error?.code||'READBACK_FAILED',result.error?.message||'Paging nicht bestätigt.',{result});};
 if(result.executed!==true||result.error?.code!=='READBACK_MISMATCH'||result.target!==path||result.requested!==index||result.context!==before.context)fail();
 const deadline=now()+timeoutMs;
 do{
  const actual=await read(path);
  if(actual.context!==before.context)throw new DomainError('STALE_TARGET','Paging-Kontext während späterem Readback geändert.');
  if(actual.verified===true&&actual.value===index&&Number.isFinite(actual.observedRevision)&&actual.observedRevision>before.observedRevision)return;
  if(now()>=deadline)break;
  await wait(Math.min(80,Math.max(0,deadline-now())));
 }while(now()<=deadline);
 fail();
}
