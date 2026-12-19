// Exclusive new V2 producers; avoid shell quoting of source text.
import assert from 'node:assert/strict';import {readFile,writeFile} from 'node:fs/promises';import {resolve} from 'node:path';
const base=resolve(import.meta.dirname,'../drafts/launcher-four-note-session-runtime-20261021/execution');
let run=await readFile(resolve(base,'run-offline.mjs'),'utf8');const marker="'session-four-note-readiness.test.mjs'";assert.equal(run.split(marker).length,2);
run=run.replace(marker,"'session-four-note-readiness.test.mjs','session-four-note-transition-sequence.test.mjs'")
 .replaceAll('OFFLINE_TEST_OUTPUT.txt','OFFLINE_TEST_OUTPUT.v2.txt').replaceAll('OFFLINE_PROCESS_EXIT.json','OFFLINE_PROCESS_EXIT.v2.json');
await writeFile(resolve(base,'run-offline-v2.mjs'),run,{flag:'wx'});
let verify=await readFile(resolve(base,'verify-session-offline.mjs'),'utf8');verify=verify.replaceAll('155','166').replaceAll('EXECUTION_OFFLINE_VERIFIED.json','EXECUTION_OFFLINE_VERIFIED.v2.json').replaceAll('OFFLINE_TEST_OUTPUT.txt','OFFLINE_TEST_OUTPUT.v2.txt').replaceAll('OFFLINE_PROCESS_EXIT.json','OFFLINE_PROCESS_EXIT.v2.json');
await writeFile(resolve(base,'verify-session-offline-v2.mjs'),verify,{flag:'wx'});console.log('V2_OFFLINE_PRODUCERS_CREATED');
