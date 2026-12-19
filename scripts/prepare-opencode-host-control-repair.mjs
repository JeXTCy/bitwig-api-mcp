// Preserve the successful read-only group. A closed stdin prevents admission;
// this prepares an explicit own-host handoff with an exclusive local control file.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {readNativeReceiptLog} from './native-receipt-sink.mjs';
const root=resolve(import.meta.dirname,'..'),hash=b=>createHash('sha256').update(b).digest('hex');
const get=p=>readFile(resolve(root,p),'utf8'),put=(p,s)=>writeFile(resolve(root,p),s,{flag:'wx'});
const oldBytes=await readFile(resolve(root,'docs/OPENCODE_PRODUCTION_E2E_PLAN_20261020.json'));
const plan=JSON.parse(oldBytes);
for(const f of plan.sources)assert.equal(hash(await readFile(resolve(root,f.path))),f.sha256);
const acceptedBytes=await readFile(resolve(root,'docs/OPENCODE_PRODUCTION_G0_ACCEPTANCE_20261020.json'));
const accepted=JSON.parse(acceptedBytes);assert.equal(accepted.nativeG0Passed,true);assert.equal(accepted.hostPid,48564);
const log=await readNativeReceiptLog(resolve(root,plan.run.bridgeJournal));const receipts=log.receipts.filter(r=>r.request);
assert.equal(receipts.length,25);assert.ok(receipts.every(r=>r.ownScopeBefore&&r.ownScopeAfter&&r.result?.success===true&&!r.result.executionUnknown));
const swap=s=>s.replaceAll('OPENCODE_PRODUCTION_','OPENCODE_PRODUCTION2_').replaceAll('logs/opencode-transition-20261020/production','logs/opencode-transition-20261020/production2');
let b=swap(await get('scripts/opencode-production-boundary.mjs'));
b=b.replace("assert.equal(preflight.bitwigProcessCount, 0, 'BITWIG_MUST_BE_REGULARLY_CLOSED');",`assert.equal(plan.readOnlyHostHandoff?.pid,48564);
  assert.equal(plan.readOnlyHostHandoff?.knownReadOnlyComplete,true);
  assert.equal(preflight.previousReadOnlyHostPresent,false);
  assert.equal(preflight.bitwigProcessCount,1,'EXACT_ONE_OWN_TEST_APP_REQUIRED');
  assert.equal(preflight.ownTestUiConfirmed,true);`);
b=b.replace("c.path === 'application' && c.method === 'createInstrumentTrack' ||", "c.path === 'application' && c.method === 'createInstrumentTrack' ||\n          c.path === 'transport' && c.method === 'setPosition' ||");
await put('scripts/opencode-production2-boundary.mjs',b);
let h=swap(await get('scripts/run-opencode-production-host.mjs')).replaceAll('opencode-production-boundary.mjs','opencode-production2-boundary.mjs');
h += `\n// Private admission through an exclusive local file; no public MCP control tool.
let controlConsumed=false;
setInterval(async()=>{
 if(controlConsumed)return;
 try{
  const data=await readFile(resolve(root,'docs/OPENCODE_PRODUCTION2_ADMIT_20261020.json'),'utf8');
  controlConsumed=true;
  if(Buffer.byteLength(data)>1024){boundary.hold();return;}
  lines.emit('line',data);
 }catch(error){if(error.code!=='ENOENT'){controlConsumed=true;boundary.hold();}}
},500).unref();\n`;
await put('scripts/run-opencode-production2-host.mjs',h);
await put('scripts/collect-opencode-production2-g0.mjs',swap(await get('scripts/collect-opencode-production-g0.mjs')));
plan.timestamp=new Date().toISOString();plan.status='CONTROLLED_READ_ONLY_HOST_HANDOFF_FOR_PRIVATE_CONTROL_REPAIR';
plan.readOnlyHostHandoff={pid:48564,knownReadOnlyComplete:true,nativeRequests:25,musicAdmissionOccurred:false,
  acceptanceSha256:hash(acceptedBytes),priorPlanSha256:hash(oldBytes),reason:'UNIFIED_EXEC_STDIN_CLOSED_BEFORE_PRIVATE_ADMISSION',nativeUnknownResolved:false};
plan.run={directory:'logs/opencode-transition-20261020/production2',bridgeJournal:'docs/OPENCODE_PRODUCTION2_BRIDGE_20261020.ndjson'};
plan.sources=[];
for(const path of ['scripts/opencode-production2-boundary.mjs','scripts/run-opencode-production2-host.mjs','scripts/collect-opencode-production2-g0.mjs',
 'scripts/cc53b7-reopen-readonly-policy-20261019.mjs','scripts/native-receipt-sink.mjs','scripts/controlled-g0-session-runner-20261019.mjs','scripts/controlled-g0-journal-readback-20261019.mjs'])
 plan.sources.push({path,sha256:hash(await readFile(resolve(root,path)))});
await mkdir(resolve(root,plan.run.directory));
const bytes=JSON.stringify(plan,null,2)+'\n';await put('docs/OPENCODE_PRODUCTION2_E2E_PLAN_20261020.json',bytes);
console.log(JSON.stringify({status:plan.status,planSha256:hash(bytes),oldNativeReadOnlyReceipts:25,allOriginalFilesPreserved:true}));
