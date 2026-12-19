import {readFile,writeFile} from 'node:fs/promises';import {DatabaseSync} from 'node:sqlite';
import {readNativeReceiptLog} from './native-receipt-sink.mjs';
const d=new DatabaseSync('logs/opencode-explicit-object-production-20261020/data/opencode/opencode.db',{readOnly:true});
const parts=d.prepare('select data from part order by time_created').all().map(r=>JSON.parse(r.data)).filter(p=>p.type==='tool');d.close();
const old=JSON.parse(await readFile('docs/OPENCODE_EXPLICIT_OBJECT_PRODUCTION_RESULT_20261020.json','utf8'));
const log=await readNativeReceiptLog('docs/FOCUS_SAFE_NATIVE_BRIDGE_20261020.ndjson');
const receipts=log.receipts.filter(r=>r.at>=old.timestamp);
const slim=r=>({at:r.at,request:r.request,received:r.resultReceived,success:r.result?.success,verified:r.result?.verified,executed:r.result?.executed,state:r.result?.state,errorCode:r.result?.error?.code,executionUnknown:r.result?.executionUnknown,guardExecutionUnknown:r.result?.guardExecutionUnknown});
const report={timestamp:new Date().toISOString(),status:'OFFLINE_INSPECTION_ONLY_NATIVE_CALLS_STOPPED',
 toolParts:parts.map(p=>({tool:p.tool,status:p.state?.status,input:p.state?.input,error:p.state?.error,output:p.state?.output})),
 nativeRequestCount:receipts.length,nonReadReceipts:receipts.filter(r=>!['read','trackBankWindow'].includes(r.request?.op)).map(slim),
 failedReceipts:receipts.filter(r=>r.result?.success===false||r.result?.verified===false).map(slim),
 anyUncertain:receipts.some(r=>r.result?.executionUnknown===true||r.result?.guardExecutionUnknown===true||r.result?.executed===null),
 noAutomaticRetry:true,noNativeCleanup:true};
await writeFile('docs/OPENCODE_EXPLICIT_OBJECT_FAILURE_OFFLINE_AUDIT_20261020.json',JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({...report,toolParts:report.toolParts.map(p=>({...p,output:typeof p.output==='string'?p.output.slice(0,12000):p.output}))}));
