// A reservation-only failure created no attempt journal and dispatched nothing.
// Keep the failed result; create a separate driver/result, never overwrite it.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,access} from 'node:fs/promises';
import {resolve} from 'node:path';
import {readNativeReceiptLog} from './native-receipt-sink.mjs';
const root=resolve(import.meta.dirname,'..');
const prior=JSON.parse(await readFile(resolve(root,'docs/OPENCODE_PRODUCTION_G0_RESULT_20261020.json'),'utf8'));
assert.equal(prior.code,'G0_COLLECTOR_JOURNAL_FAILED');assert.equal(prior.submittedToolRequests,0);assert.equal(prior.acceptedSamples,0);
const receipts=await readNativeReceiptLog(resolve(root,'docs/OPENCODE_PRODUCTION_BRIDGE_20261020.ndjson'));
assert.equal(receipts.receipts.filter(r=>r.request).length,0);
const directory=resolve(root,'logs/opencode-transition-20261020/production');
await access(directory).then(()=>{throw Error('DIRECTORY_ALREADY_EXISTS_NO_REPAIR');},e=>{if(e.code!=='ENOENT')throw e;});
let text=await readFile(resolve(root,'scripts/collect-opencode-production-g0.mjs'),'utf8');
assert.ok(text.includes('docs/OPENCODE_PRODUCTION_G0_RESULT_20261020.json'));
text=text.replaceAll('docs/OPENCODE_PRODUCTION_G0_RESULT_20261020.json','docs/OPENCODE_PRODUCTION_G0_DIRECTORY_FIXED_RESULT_20261020.json');
await writeFile(resolve(root,'scripts/collect-opencode-production-g0-directory-fixed.mjs'),text,{flag:'wx'});
await mkdir(directory);
console.log(JSON.stringify({status:'G0_RESERVATION_DIRECTORY_PREPARED_NO_PRIOR_JOURNAL',nativeCalls:0,failedResultPreserved:true}));
