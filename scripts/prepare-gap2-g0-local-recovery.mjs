// Explicit local preparation repair after zero dispatch; no native retry or journal reset.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir,lstat} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const root=resolve(import.meta.dirname,'..'),dir=resolve(root,'drafts/opencode-gap-dispatch-20261020/native-harness');
const hash=b=>createHash('sha256').update(b).digest('hex');
const resultBytes=await readFile(resolve(dir,'G02_RESULT.json')),result=JSON.parse(resultBytes);
assert.equal(result.code,'G0_COLLECTOR_JOURNAL_FAILED');assert.equal(result.submittedToolRequests,0);
const journal=await readFile(resolve(root,'docs/GAP_CANDIDATE_NATIVE2_BRIDGE_20261020.ndjson'),'utf8');
assert.equal(journal.trim().split('\n').length,1);assert.equal(JSON.parse(journal).recordType,'native_receipt_header');
const plan=JSON.parse(await readFile(resolve(dir,'NATIVE2_PLAN.json'),'utf8'));
await lstat(resolve(root,plan.run.directory)).then(()=>{throw Error('DIRECTORY_ALREADY_EXISTS');},e=>assert.equal(e.code,'ENOENT'));
await mkdir(resolve(root,plan.run.directory));
const collector=(await readFile(resolve(dir,'collect-g02.mjs'),'utf8')).replaceAll('G02_OS.json','G03_OS.json').replaceAll('G02_RESULT.json','G03_RESULT.json');
await writeFile(resolve(dir,'collect-g03.mjs'),collector,{flag:'wx'});
await writeFile(resolve(dir,'G02_LOCAL_PREPARATION_FAILURE.json'),JSON.stringify({timestamp:new Date().toISOString(),cause:'MISSING_LOCAL_JOURNAL_DIRECTORY_BEFORE_RESERVATION',nativeRequests:0,journalReserved:false,priorResultSha256:hash(resultBytes),bridgeHeaderSha256:hash(journal),recovery:'Create missing reviewed directory; new collector and result; plan, scope, bound sources and all held evidence unchanged',collectorSha256:hash(collector),oldResultPreserved:true},null,2)+'\n',{flag:'wx'});
console.log('ZERO_DISPATCH_LOCAL_DIRECTORY_PREPARATION_VERIFIED');
