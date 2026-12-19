import {mkdir,readdir,readFile,writeFile,rename} from 'node:fs/promises';
import {join} from 'node:path';import {randomUUID} from 'node:crypto';import {DomainError} from './core.mjs';import {thrownResult} from './error-contract-errors.mjs';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const sameScope=(a,b)=>['project','projectRootId','buildId','extensionInstanceId'].every(k=>a?.[k]===b?.[k]);
export function createBatchJournalStore(directory,{capacity=128,maxBytes=33554432}={}){
 const path=id=>{if(!uuid.test(id))throw new DomainError('INVALID_ARGUMENTS','Gültige Ausführungs-UUID erforderlich.');return join(directory,id+'.json');};
 const bytes=value=>{const text=JSON.stringify(value,null,2)+'\n';if(Buffer.byteLength(text)>maxBytes)throw new DomainError('BATCH_JOURNAL_TOO_LARGE','Journalgrenze erreicht; keine weiteren Schritte.');return text;};
 return {
  async begin(id,scope){await mkdir(directory,{recursive:true});if((await readdir(directory)).filter(n=>uuid.test(n.slice(0,-5))&&n.endsWith('.json')).length>=capacity)throw new DomainError('BATCH_JOURNAL_CAPACITY','Journal voll; bestehende Belege ausdrücklich prüfen und archivieren.');const data={schemaVersion:1,executionId:id,expectedScope:scope,startedAt:new Date().toISOString(),updatedAt:new Date().toISOString(),status:'RUNNING',receipts:[],result:null};try{await writeFile(path(id),bytes(data),{flag:'wx'});}catch(e){if(e.code==='EEXIST')throw new DomainError('BATCH_EXECUTION_ID_ALREADY_USED','Ausführungs-ID existiert; Status lesen, Auftrag nicht erneut starten.');throw new DomainError('BATCH_JOURNAL_WRITE_FAILED','Journal konnte vor Dispatch nicht angelegt werden.');}return data;},
  async save(data){data.updatedAt=new Date().toISOString();const target=path(data.executionId),temp=target+'.'+randomUUID()+'.tmp';const body=bytes(data);try{await writeFile(temp,body,{flag:'wx'});await rename(temp,target);}catch(e){throw new DomainError('BATCH_JOURNAL_WRITE_FAILED','Teiljournal konnte nicht bestätigt werden; keine weiteren Schritte.',{filesystemCode:typeof e.code==='string'?e.code:'UNKNOWN'});}},
  async read(id,scope){let data;try{data=JSON.parse(await readFile(path(id),'utf8'));}catch(e){if(e instanceof DomainError)throw e;throw new DomainError('BATCH_JOURNAL_UNAVAILABLE','Journal fehlt oder ist nicht lesbar.');}if(!sameScope(data.expectedScope,scope))throw new DomainError('STALE_TARGET','Journal gehört zu anderem Projekt-/Build-/Instanz-Scope.');return structuredClone(data);}
 };
}
export async function runJournaledBatch(service,args,options,run){
 if(args.dryRun)return {...await run(options),executionId:args.executionId??null,journalAvailable:false};
 const store=service.batchJournalStore;
 if(!store){if(args.executionId)return thrownResult(new DomainError('BATCH_JOURNAL_UNAVAILABLE','Laufzeit bietet kein dauerhaftes Batchjournal.'),{beforeDispatch:true});return {...await run(options),journalAvailable:false};}
 const executionId=args.executionId??randomUUID();let journal;
 try{journal=await store.begin(executionId,args.expectedScope);}catch(e){return {...thrownResult(e,{beforeDispatch:true}),executionId,journalAvailable:false};}
 let result;
 try{result=await run({...options,onReceipt:async receipts=>{journal.receipts=receipts;await store.save(journal);}});}catch(e){result=thrownResult(e);}
 journal.status='TERMINAL';journal.result=result;journal.receipts=result.receipts??journal.receipts;
 try{await store.save(journal);}catch(e){return {...result,success:false,verified:false,executionId,journalAvailable:false,journalWriteError:{code:e.code,message:e.message},noAutomaticRetry:true};}
 return {...result,executionId,journalAvailable:true,journalStatus:'TERMINAL'};
}
export async function readBatchJournal(service,args){
 if(!service.batchJournalStore)return thrownResult(new DomainError('BATCH_JOURNAL_UNAVAILABLE','Laufzeit bietet kein Batchjournal.'),{beforeDispatch:true});
 try{return {success:true,verified:true,executed:false,executionUnknown:false,state:'BATCH_JOURNAL_READ',journal:await service.batchJournalStore.read(args.executionId,args.expectedScope),verificationScope:'stored_execution_journal_only',targetStateReverified:false,noAutomaticRetry:true};}catch(e){return thrownResult(e,{beforeDispatch:true});}
}
