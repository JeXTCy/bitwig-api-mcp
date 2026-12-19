// Prepare a new, explicitly separated group after verified completion and Save.
// Frozen first-group sources/journals remain byte-identical. No provider starts.
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const root=resolve(import.meta.dirname,'..'),hash=b=>createHash('sha256').update(b).digest('hex');
const read=p=>readFile(resolve(root,p),'utf8');
const put=(p,s)=>writeFile(resolve(root,p),s,{flag:'wx'});
assert.deepEqual(process.argv.slice(2),['--prepare']);
const oldPlan=JSON.parse(await read('docs/OPENCODE_NATIVE_E2E_PLAN_20261020.json'));
for(const f of oldPlan.sources)assert.equal(hash(await readFile(resolve(root,f.path))),f.sha256);
const saved=JSON.parse(await read('docs/OPENCODE_FOUNDATION_SAVED_20261020.json'));
assert.equal(saved.status,'OWN_FOUNDATION_UI_SAVE_NATIVE_MODIFIED_FALSE_AND_FILE_VERIFIED');
assert.equal(saved.nativeModifiedFalseReads,2);assert.equal(saved.tracksUnchanged,true);assert.equal(saved.notesUnchanged,true);
assert.equal(hash(await readFile(saved.file)),saved.sha256);
const local=JSON.parse(await read('docs/OPENCODE_LOCAL_READ_ATTEMPT3_RESULT_20261020.json'));
assert.equal(local.openCodeReadE2EVerified,true);
const change=(s,from,to)=>{assert.ok(s.includes(from),from);return s.replaceAll(from,to);};
let b=await read('scripts/opencode-native-boundary.mjs');
b=change(b,'export function validateNewOpenCodeEntry','export function validateProductionGroupEntry');
b=change(b,'export function createOpenCodeNativeBoundary','export function createProductionGroupBoundary');
b=change(b,'logs/opencode-transition-20261020/native','logs/opencode-transition-20261020/production');
b=change(b,'OPENCODE_NATIVE_BRIDGE_20261020','OPENCODE_PRODUCTION_BRIDGE_20261020');
b=change(b,"  const age = now - Date.parse(preflight?.observedAt);",`  assert.equal(plan.previousCompletedGroup?.status, 'SAVED_KNOWN_COMPLETE_NO_UNKNOWN');
  assert.equal(plan.previousCompletedGroup.hostPid, 22572);
  assert.equal(plan.previousCompletedGroup.savedSha256, plan.controlledHostStartTarget.sha256);
  assert.equal(preflight.previousCompletedHostPresent, false);
  const age = now - Date.parse(preflight?.observedAt);`);
b=change(b,"c.op === 'set' && /^tracks",`c.op === 'set' && ['transport.tempo','transport.playStartPosition','transport.position'].includes(c.path) ||
        c.op === 'cueStructure' && c.action === 'create' ||
        c.op === 'cueMarkers' && c.action === 'rename' ||
        c.op === 'set' && /^tracks`);
b=change(b,'++mutationRequests > 48','++mutationRequests > 256');
await put('scripts/opencode-production-boundary.mjs',b);
let h=await read('scripts/run-opencode-native-host.mjs');
for(const [a,z] of [['validateNewOpenCodeEntry','validateProductionGroupEntry'],['createOpenCodeNativeBoundary','createProductionGroupBoundary'],['opencode-native-boundary.mjs','opencode-production-boundary.mjs'],['OPENCODE_NATIVE_','OPENCODE_PRODUCTION_']])h=change(h,a,z);
await put('scripts/run-opencode-production-host.mjs',h);
let g=await read('scripts/collect-opencode-native-g0.mjs');g=change(g,'OPENCODE_NATIVE_','OPENCODE_PRODUCTION_');
await put('scripts/collect-opencode-production-g0.mjs',g);
let t=await read('checks/opencode-native-boundary.test.mjs');
for(const [a,z] of [['opencode-native-boundary.mjs','opencode-production-boundary.mjs'],['validateNewOpenCodeEntry','validateProductionGroupEntry'],['createOpenCodeNativeBoundary','createProductionGroupBoundary'],['logs/opencode-transition-20261020/native','logs/opencode-transition-20261020/production'],['OPENCODE_NATIVE_BRIDGE_','OPENCODE_PRODUCTION_BRIDGE_']])t=change(t,a,z);
t=change(t,"    extensionReplacementAllowed: false, globalSettingsAllowed: false,", "    previousCompletedGroup: {status:'SAVED_KNOWN_COMPLETE_NO_UNKNOWN',hostPid:22572,savedSha256:'b'.repeat(64)},\n    extensionReplacementAllowed: false, globalSettingsAllowed: false,");
t=change(t,"bitwigProcessCount: 0, oldHostPresent: false,", "bitwigProcessCount: 0, oldHostPresent: false, previousCompletedHostPresent:false,");
t=change(t,"['old scope cleared',", "['previous completed host still present', x => { x.preflight.previousCompletedHostPresent = true; }],\n  ['previous state not confirmed', x => { x.plan.previousCompletedGroup.status = 'UNKNOWN'; }],\n  ['saved file differs', x => { x.plan.previousCompletedGroup.savedSha256 = 'e'.repeat(64); }],\n  ['old scope cleared',");
t=change(t,"{ op: 'set', path: 'transport.tempo', value: 150 }", "{ op: 'set', path: 'transport.isArrangerRecordEnabled', value: true }");
await put('checks/opencode-production-boundary.test.mjs',t);
const plan=structuredClone(oldPlan);plan.timestamp=new Date().toISOString();plan.status='SEPARATE_OPENCODE_PRODUCTION_GROUP_PREPARED_G0_REQUIRED';
plan.controlledHostStartTarget.sha256=saved.sha256;plan.run={directory:'logs/opencode-transition-20261020/production',bridgeJournal:'docs/OPENCODE_PRODUCTION_BRIDGE_20261020.ndjson'};
plan.previousCompletedGroup={status:'SAVED_KNOWN_COMPLETE_NO_UNKNOWN',hostPid:22572,savedFile:saved.file,savedSha256:saved.sha256,
  savedProof:'docs/OPENCODE_FOUNDATION_SAVED_20261020.json',savedProofSha256:hash(await readFile(resolve(root,'docs/OPENCODE_FOUNDATION_SAVED_20261020.json'))),oldPlanSha256:hash(await readFile(resolve(root,'docs/OPENCODE_NATIVE_E2E_PLAN_20261020.json')))};
plan.groupPurpose='Independent saved-content Reopen, actual OpenCode four-note production, then bounded marker/tempo checks. No playback/record/delete/settings/extension switch.';
plan.maximumNonReadBridgeRequests=256;
plan.sources=[];
for(const path of ['scripts/opencode-production-boundary.mjs','scripts/run-opencode-production-host.mjs','scripts/collect-opencode-production-g0.mjs',
  'scripts/cc53b7-reopen-readonly-policy-20261019.mjs','scripts/native-receipt-sink.mjs','scripts/controlled-g0-session-runner-20261019.mjs','scripts/controlled-g0-journal-readback-20261019.mjs'])
 plan.sources.push({path,sha256:hash(await readFile(resolve(root,path)))});
const bytes=JSON.stringify(plan,null,2)+'\n';await put('docs/OPENCODE_PRODUCTION_E2E_PLAN_20261020.json',bytes);
console.log(JSON.stringify({status:plan.status,planSha256:hash(bytes),nativeCalls:0,oldSourcesUnchanged:true}));
