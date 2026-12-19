// Separate new project/lifecycle, no recovery or retry in the held scope.
import assert from 'node:assert/strict';import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {constants} from 'node:fs';import {resolve} from 'node:path';import {createHash} from 'node:crypto';
const root=resolve(import.meta.dirname,'..'),sha=b=>createHash('sha256').update(b).digest('hex');
const get=p=>readFile(resolve(root,p),'utf8'),put=(p,s)=>writeFile(resolve(root,p),s,{flag:'wx'});
assert.deepEqual(process.argv.slice(2),['--prepare']);
const original=JSON.parse(await get('docs/OPENCODE_NATIVE_E2E_PLAN_20261020.json'));
for(const f of original.sources)assert.equal(sha(await readFile(resolve(root,f.path))),f.sha256);
const saved=JSON.parse(await get('docs/OPENCODE_FOUNDATION_SAVED_20261020.json'));
assert.equal(sha(await readFile(saved.file)),saved.sha256);
const holdBytes=await readFile(resolve(root,'docs/OPENCODE_PRODUCTION2_SAFETY_HOLD_20261020.json'));
const hold=JSON.parse(holdBytes);assert.equal(hold.nativeRequestsAllowed,false);assert.equal(hold.noCleanup,true);
const overlay=JSON.parse(await get('docs/FOCUS_SAFE_NODE_OVERLAY_20261020.json'));
assert.equal(overlay.offlineRegressionCasesPass,11);assert.equal(sha(await readFile(resolve(root,overlay.helper))),overlay.helperSha256);
assert.equal(sha(await readFile(resolve(root,overlay.overlay))),overlay.overlaySha256);
const name='MCP TEST OpenCode Focus Safe 20261020',directory='logs/opencode-focus-safe-20261020';
await mkdir(resolve(root,directory));await mkdir(resolve(root,directory,'native'));
const targetFile=resolve(root,directory,name+'.bwproject');await copyFile(saved.file,targetFile,constants.COPYFILE_EXCL);
const swap=s=>s.replaceAll('OPENCODE_NATIVE_','FOCUS_SAFE_NATIVE_').replaceAll('MCP TEST OpenCode E2E 20261020',name)
 .replaceAll('logs/opencode-transition-20261020/native',directory+'/native');
let b=swap(await get('scripts/opencode-native-boundary.mjs'));
b=b.replace("  const age = now - Date.parse(preflight?.observedAt);",`  assert.equal(plan.priorProductionHold?.held,true);
  assert.equal(plan.priorProductionHold?.nativeRequestsAllowed,false);
  assert.equal(preflight.priorProductionHostPresent,false);
  const age = now - Date.parse(preflight?.observedAt);`);
b=b.replace('++mutationRequests > 48','++mutationRequests > 256');
b=b.replace("c.op === 'set' && /^tracks",`c.op === 'set' && ['transport.tempo','transport.playStartPosition'].includes(c.path) ||
        c.op === 'cueStructure' && c.action === 'create' || c.op === 'cueMarkers' && c.action === 'rename' ||
        c.op === 'set' && /^tracks`);
b=b.replace("c.path === 'application' && c.method === 'createInstrumentTrack' ||", "c.path === 'application' && c.method === 'createInstrumentTrack' ||\n          c.path === 'transport' && c.method === 'setPosition' ||");
await put('scripts/focus-safe-native-boundary.mjs',b);
let h=swap(await get('scripts/run-opencode-native-host.mjs')).replaceAll('opencode-native-boundary.mjs','focus-safe-native-boundary.mjs')
 .replace("import('../release-candidates/note-preflight-evidence-20261010/src/server.mjs')","import('./staged-cc53b7-focus-safe-server.mjs')");
h=h.replace("await regular(target.file, target.sha256);", "await regular('docs/OPENCODE_PRODUCTION2_SAFETY_HOLD_20261020.json',plan.priorProductionHold.proofSha256);\nawait regular('docs/OPENCODE_PRODUCTION2_BRIDGE_20261020.ndjson',plan.priorProductionHold.journalSha256);\nawait regular(target.file, target.sha256);");
h+=`\nlet fileControlConsumed=false;setInterval(async()=>{if(fileControlConsumed)return;try{const data=await readFile(resolve(root,'docs/FOCUS_SAFE_NATIVE_ADMIT_20261020.json'),'utf8');fileControlConsumed=true;if(Buffer.byteLength(data)>1024){boundary.hold();return;}lines.emit('line',data);}catch(e){if(e.code!=='ENOENT'){fileControlConsumed=true;boundary.hold();}}},500).unref();\n`;
await put('scripts/run-focus-safe-native-host.mjs',h);
await put('scripts/collect-focus-safe-native-g0.mjs',swap(await get('scripts/collect-opencode-native-g0.mjs')));
let t=swap(await get('checks/opencode-native-boundary.test.mjs')).replaceAll('opencode-native-boundary.mjs','focus-safe-native-boundary.mjs');
t=t.replace("    extensionReplacementAllowed: false, globalSettingsAllowed: false,","    priorProductionHold:{held:true,nativeRequestsAllowed:false},\n    extensionReplacementAllowed: false, globalSettingsAllowed: false,");
t=t.replace('bitwigProcessCount: 0, oldHostPresent: false,','bitwigProcessCount: 0, oldHostPresent: false,priorProductionHostPresent:false,');
t=t.replace("{ op: 'set', path: 'transport.tempo', value: 150 }","{ op: 'set', path: 'transport.isArrangerRecordEnabled', value: true }");
t=t.replace("['old scope cleared',","['held production host still present',x=>{x.preflight.priorProductionHostPresent=true;}],\n  ['held production scope reopened',x=>{x.plan.priorProductionHold.nativeRequestsAllowed=true;}],\n  ['old scope cleared',");
await put('checks/focus-safe-native-boundary.test.mjs',t);
const plan=structuredClone(original);plan.timestamp=new Date().toISOString();plan.status='NEW_OWN_FILE_FOCUS_SAFE_NODE_G0_PENDING';
plan.controlledHostStartTarget={expectedProjectName:name,file:targetFile,sha256:saved.sha256};
plan.run={directory:directory+'/native',bridgeJournal:'docs/FOCUS_SAFE_NATIVE_BRIDGE_20261020.ndjson'};
plan.nodeOverlay=overlay;
plan.priorProductionHold={held:true,nativeRequestsAllowed:false,hostPid:56604,proofSha256:sha(holdBytes),journalSha256:sha(await readFile(resolve(root,'docs/OPENCODE_PRODUCTION2_BRIDGE_20261020.ndjson')))};
plan.maximumNonReadBridgeRequests=256;plan.sources=[];
for(const path of ['scripts/focus-safe-native-boundary.mjs','scripts/run-focus-safe-native-host.mjs','scripts/collect-focus-safe-native-g0.mjs',
 'scripts/staged-cc53b7-focus-safe-server.mjs','src/track-focus.mjs','scripts/cc53b7-reopen-readonly-policy-20261019.mjs',
 'scripts/native-receipt-sink.mjs','scripts/controlled-g0-session-runner-20261019.mjs','scripts/controlled-g0-journal-readback-20261019.mjs'])
 plan.sources.push({path,sha256:sha(await readFile(resolve(root,path)))});
const bytes=JSON.stringify(plan,null,2)+'\n';await put('docs/FOCUS_SAFE_NATIVE_E2E_PLAN_20261020.json',bytes);
console.log(JSON.stringify({status:plan.status,targetFile,planSha256:sha(bytes),nativeCalls:0}));
