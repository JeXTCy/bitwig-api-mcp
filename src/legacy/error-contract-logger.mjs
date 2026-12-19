import {mkdir,stat,rename,unlink,appendFile} from 'node:fs/promises';
import {join} from 'node:path';
import {bridgeAuditCountKeys,safeBridgeAuditFields} from './bridge-dispatch-scope.mjs';

const scalarKeys=['timestamp','requestId','tool','state','executed','verified','error','durationMs','targetHash','apiCallHash','previous','requested','actual','nativeReceiptState','nativeReceiptError','nativeReceiptCauseType','selectionFailureClass','preconditionReadUnknown','callbackRefreshMode','callbackRefreshRegistrations','callbackRefreshEvidencePresent','callbackRefreshLatchActive','callbackRefreshLatchStage',...bridgeAuditCountKeys,'bridgeTraceHash','bridgeTraceTruncated','apiTraceCoverage'];
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createAuditWriter(directory,{maxBytes=2*1024*1024,keep=4}={}){
 if(!Number.isInteger(maxBytes)||maxBytes<1||!Number.isInteger(keep)||keep<1||keep>16)throw Error('Ungültige Audit-Rotation.');
 const file=join(directory,'audit.jsonl');let tail=Promise.resolve();
 return entry=>{
  const row=Object.fromEntries(scalarKeys.filter(k=>Object.hasOwn(entry,k)&&entry[k]!==undefined).map(k=>[k,entry[k]]));
  // The input is a safeAuditEntry. Refuse structural payloads even if a future
  // caller accidentally passes a request instead of the preformatted entry.
  if(Object.values(row).some(v=>v!==null&&!['string','number','boolean'].includes(typeof v)))return Promise.reject(Error('Audit-Eintrag enthält unerlaubte Struktur.'));
  if(typeof row.requestId!=='string'||!uuid.test(row.requestId)||typeof row.tool!=='string'||!/^bitwig_[a-z0-9_]+$|^unknown_tool$|^mcp_protocol$/.test(row.tool))return Promise.reject(Error('Audit-Metadaten nicht bestätigt.'));
  if(![true,false,null].includes(row.executed))delete row.executed;
  if(typeof row.verified!=='boolean')delete row.verified;
  if(typeof row.durationMs!=='number'||!Number.isFinite(row.durationMs)||row.durationMs<0)delete row.durationMs;
  for(const key of ['previous','requested','actual'])if(typeof row[key]!=='boolean'&&!(typeof row[key]==='number'&&Number.isFinite(row[key])))delete row[key];
  for(const key of ['targetHash','apiCallHash'])if(typeof row[key]!=='string'||!/^[a-f0-9]{64}$/.test(row[key]))delete row[key];
  for(const key of ['state','error'])if(typeof row[key]!=='string'||!/^[A-Z][A-Z0-9_]{0,95}$/.test(row[key]))delete row[key];
  if(!['GUARD_READ_UNKNOWN','OTHER'].includes(row.nativeReceiptState))delete row.nativeReceiptState;
  if(!['CALLBACK_REFRESH_UNCERTAIN','PRECONDITION_READ_UNKNOWN','OTHER'].includes(row.nativeReceiptError))delete row.nativeReceiptError;
  if(!['IllegalArgumentException','IllegalStateException','NullPointerException','UnsupportedOperationException','SecurityException','PublicApiException'].includes(row.nativeReceiptCauseType))delete row.nativeReceiptCauseType;
  if(!['PRIMARY_FRESHNESS','MASTER_SELECTION_CALLBACKS','TRACK_SELECTION_CALLBACKS','OTHER','UNKNOWN'].includes(row.selectionFailureClass))delete row.selectionFailureClass;
  if(typeof row.preconditionReadUnknown!=='boolean')delete row.preconditionReadUnknown;
  if(!['none','ifMissing'].includes(row.callbackRefreshMode))delete row.callbackRefreshMode;
  if(!Number.isInteger(row.callbackRefreshRegistrations)||row.callbackRefreshRegistrations<0||row.callbackRefreshRegistrations>32)delete row.callbackRefreshRegistrations;
  if(typeof row.callbackRefreshEvidencePresent!=='boolean')delete row.callbackRefreshEvidencePresent;
  if(typeof row.callbackRefreshLatchActive!=='boolean')delete row.callbackRefreshLatchActive;
  if(!['NONE','EDITOR_OBSERVER_REGISTRATION','MIXER_OBSERVER_REGISTRATION'].includes(row.callbackRefreshLatchStage))delete row.callbackRefreshLatchStage;
  const dispatch=safeBridgeAuditFields(row);for(const key of [...bridgeAuditCountKeys,'bridgeTraceHash','bridgeTraceTruncated','apiTraceCoverage'])delete row[key];Object.assign(row,dispatch);
  row.timestamp=new Date().toISOString();
  const line=JSON.stringify(row)+'\n';
  const operation=tail.then(async()=>{
   await mkdir(directory,{recursive:true});
   const size=await stat(file).then(s=>s.size,e=>{if(e.code==='ENOENT')return 0;throw e;});
   if(size>0&&size+Buffer.byteLength(line)>maxBytes){
    await unlink(file+'.'+keep).catch(e=>{if(e.code!=='ENOENT')throw e;});
    for(let i=keep-1;i>=1;i--)await rename(file+'.'+i,file+'.'+(i+1)).catch(e=>{if(e.code!=='ENOENT')throw e;});
    await rename(file,file+'.1');
   }
   await appendFile(file,line);
  });
  tail=operation.catch(()=>{});return operation;
 };
}
