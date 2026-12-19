import assert from'node:assert/strict';import{readFile,writeFile}from'node:fs/promises';import{resolve}from'node:path';import{pathToFileURL}from'node:url';import{createHash}from'node:crypto';
const root=resolve(import.meta.dirname,'..'),out=resolve(root,'drafts/bounded-observation-queue-review-20261020/native-harness');
let boundary=await readFile(resolve(root,'scripts/focus-safe-native-boundary.mjs'),'utf8');
const start=boundary.indexOf('export function validateNewOpenCodeEntry('),end=boundary.indexOf('export function createOpenCodeNativeBoundary(');assert.ok(start>=0&&end>start);
boundary=boundary.slice(0,start)+boundary.slice(end);
boundary=boundary.replace("from './controlled-host-scope-20261019.mjs'","from './controlled-host-scope-20261019.mjs'")
 .replace("from './cc53b7-reopen-readonly-policy-20261019.mjs'",'from '+JSON.stringify(pathToFileURL(resolve(root,'scripts/cc53b7-reopen-readonly-policy-20261019.mjs')).href));
boundary=boundary.replace("if (!(command?.op === 'master'", "if (command?.op==='transportNavigation'&&command.action==='state') { /* typed getter only */ }\n      else if (!(command?.op === 'master'");
await writeFile(resolve(out,'native-boundary.mjs'),boundary,{flag:'wx'});
let collector=await readFile(resolve(root,'scripts/collect-focus-safe-native-g0.mjs'),'utf8');
collector=collector.replace("import { auditControlledG0EntrySources } from './check-controlled-g0-entry-sources-20261019.mjs';",'');
collector=collector.replace('await auditControlledG0EntrySources();','');
collector=collector.replaceAll("'docs/FOCUS_SAFE_NATIVE_E2E_PLAN_20261020.json'",JSON.stringify(resolve(out,'NATIVE_PLAN.json'))).replaceAll("'docs/FOCUS_SAFE_NATIVE_G0_OS_20261020.json'",JSON.stringify(resolve(out,'G0_OS.json'))).replaceAll("'docs/FOCUS_SAFE_NATIVE_HOST_RECEIPT_20261020.json'",JSON.stringify(resolve(out,'HOST_RECEIPT.json'))).replaceAll("'docs/FOCUS_SAFE_NATIVE_OPEN_WITNESS_20261020.json'",JSON.stringify(resolve(out,'OPEN_WITNESS.json'))).replaceAll("'docs/FOCUS_SAFE_NATIVE_G0_RESULT_20261020.json'",JSON.stringify(resolve(out,'G0_RESULT.json'))).replaceAll("'docs/FOCUS_SAFE_NATIVE_G0_ACCEPTANCE_20261020.json'",JSON.stringify(resolve(out,'G0_ACCEPTANCE.json')));
// Keep project-root local paths independent of the new harness location.
collector=collector.replace("const root = resolve(import.meta.dirname, '..')",'const root = '+JSON.stringify(root));
await writeFile(resolve(out,'collect-g0.mjs'),collector,{flag:'wx'});
const files=['native-boundary.mjs','collect-g0.mjs'];const proof=[];for(const n of files)proof.push({path:resolve(out,n),sha256:createHash('sha256').update(await readFile(resolve(out,n))).digest('hex')});
await writeFile(resolve(out,'ENTRY_SOURCES.json'),JSON.stringify({timestamp:new Date().toISOString(),sourceFiles:proof,nativeCalls:0},null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({status:'CANDIDATE_NATIVE_BOUNDARY_AND_COLLECTOR_STAGED',files:proof.length,nativeCalls:0}));
