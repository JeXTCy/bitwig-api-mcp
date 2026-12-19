// Prepared host; no bridge or HTTP listener until new exact authorization is checked.
import {readFile,access} from 'node:fs/promises';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
import {validateDualAuthorization} from './bounded-dual-cursor-g2-g3-20261016.mjs';
import {requireDualCursorBudgetFits} from './dual-cursor-setter-budget-20261016.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex'),j=async p=>JSON.parse(await readFile(p,'utf8'));
if(process.argv.length!==3||process.argv[2]!=='--start-once-with-explicit-new-authorization'){console.error('NEW_HOST_AUTHORIZATION_FLAG_REQUIRED_NO_LISTENER_STARTED');process.exitCode=2;}
else{
 const bytes=await readFile('docs/ARM_PROBE_DUAL_CURSOR_G1_G2_G3_PLAN_20261016.json'),plan=JSON.parse(bytes),auth=await j('docs/ARM_PROBE_DUAL_CURSOR_GROUP_AUTHORIZATION_20261016.json');validateDualAuthorization(auth,plan,sha(bytes));assert.equal(auth.ownHostStartAuthorized,true);assert.equal(auth.maximumOwnHostStarts,1);
 // An unexecutable group must not consume a host start or create a new journal.
 const cost=requireDualCursorBudgetFits(plan);assert.equal(sha(await readFile(cost.copySource)),cost.copySourceSha256,'COPY_COST_SOURCE_CHANGED');
 const artifact=await j('docs/CONNECTION_STABILITY_ARTIFACTS_VERIFIED_FINAL_20261016.json');assert.equal(sha(await readFile('C:/Users/JeXTCy-Razer/Documents/Bitwig Studio/Extensions/Bitwig-API-MCP.bwextension')),artifact.archiveSha256);for(const f of [plan.file,plan.sourceBackup])assert.equal(sha(await readFile(f.path)),f.sha256);
 const path='docs/DUAL_CURSOR_NATIVE_BRIDGE_20261016.ndjson';await access(path).then(()=>{throw Error('EXISTING_HOST_JOURNAL_NO_RESTART');},e=>{if(e.code!=='ENOENT')throw e;});
 const [{startServer},{Bridge},{createNativeReceiptSink,wrapBridgeReceiptLogging}]=await Promise.all([import('../release-candidates/note-preflight-evidence-20261010/src/server.mjs'),import('../release-candidates/note-preflight-evidence-20261010/src/bridge.mjs'),import('./native-receipt-sink.mjs')]);
 const sink=await createNativeReceiptSink(path,{timestamp:new Date().toISOString(),expectedScope:plan.expectedScope,planSha256:sha(bytes),authorization:'docs/ARM_PROBE_DUAL_CURSOR_GROUP_AUTHORIZATION_20261016.json',maximumFunctionalWrites:4,maximumDisarmWrites:3,maximumExplicitClipBindings:2,automaticFeedDisabledByHarness:false});
 const bridge=wrapBridgeReceiptLogging(new Bridge(),sink,{project:plan.expectedScope.project,buildId:plan.expectedScope.buildId}),runtime=await startServer({bridge});console.log('AUTHORIZED_DUAL_CURSOR_HOST_READY_DEFAULT_SUBSCRIBER_GATE_ENABLED');
 // No automation to clear quarantine, restart Bitwig, replay calls or close projects.
}
