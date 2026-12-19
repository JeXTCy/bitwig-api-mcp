// OFFLINE PREPARED ONLY. No V2 execution plan exists; held V1 must not be cleared or replayed.
import assert from 'node:assert/strict';
import { readFile, lstat, realpath } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve, sep } from 'node:path';
import { auditBoundHostHarness } from './check-controlled-host-harness-20261019.mjs';
import { validateReopenV2Readiness } from './cc53b7-reopen-v2-readiness-20261019.mjs';
import { auditControlledG0EntrySources } from './check-controlled-g0-entry-sources-20261019.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
const hash = b => createHash('sha256').update(b).digest('hex');
assert.deepEqual(process.argv.slice(2,3), ['--start']); assert.equal(process.argv.length,4);
const bytes = await readFile(resolve(root,'docs/CC53B7_REOPEN_READONLY_HOST_V2_PLAN_20261019.json'));
assert.equal(hash(bytes), process.argv[3]); const plan = JSON.parse(bytes);
const checkpoint=JSON.parse(await readFile(resolve(root,'docs/STATUS_WIRE_CLUSTER_CURRENT_CHECKPOINT_20261016.json')));
const ready=validateReopenV2Readiness(plan,checkpoint);
for(const f of plan.sources) assert.equal(hash(await readFile(resolve(root,f.path))),f.sha256);
await auditControlledG0EntrySources(); // Existing5entry+97SDK/assessment source binding; no provider.
const original = JSON.parse(await readFile(resolve(root,'docs/CONTROLLED_NATIVE_CC53B7_EXECUTED_READINESS_PLAN_20261019.json')));
await auditBoundHostHarness(root,original);
const {assertControlledHostPlan,protectControlledHostBridge,controlledBuildId}=await import('./controlled-host-scope-20261019.mjs');
const target=ready.target;
const file=resolve(target.file); assert.ok(file.startsWith(resolve(root,'logs')+sep));
assert.equal((await lstat(file)).isFile(),true); assert.equal((await realpath(file)).toLowerCase(),file.toLowerCase());
assert.equal(hash(await readFile(file)),target.sha256);
const {checkControlledHostEntry}=await import('./check-controlled-host-entry-20261019.mjs'); await checkControlledHostEntry();
const {protectReopenReadOnlyBridge}=await import('./cc53b7-reopen-readonly-policy-v2-20261019.mjs');
const [{startServer},{Bridge},{DomainError},{createNativeReceiptSink},{bridgeGateRejection}]=await Promise.all([
 import('../release-candidates/note-preflight-evidence-20261010/src/server.mjs'),import('../release-candidates/note-preflight-evidence-20261010/src/bridge.mjs'),
 import('../release-candidates/note-preflight-evidence-20261010/src/core.mjs'),import('./native-receipt-sink.mjs'),import('../release-candidates/note-preflight-evidence-20261010/src/bridge-dispatch-scope.mjs')]);
const sink=await createNativeReceiptSink(resolve(root,'docs/CC53B7_REOPEN_READONLY_V2_BRIDGE_20261019.ndjson'),{buildId:controlledBuildId,expectedOwnProject:target.expectedProjectName,preparedFileSha256:target.sha256,mode:plan.mode,readOnly:true,nativeG0Passed:false});
const bridge=protectReopenReadOnlyBridge(new Bridge(),target,row=>sink.record(row),(code,message)=>new DomainError(code,message),bridgeGateRejection);
const runtime=await startServer({port:8875,bridge}); console.log('CC53B7_REOPEN_READONLY_HOST_LISTENING_G0_PENDING');
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{runtime.close().then(()=>sink.close()).then(()=>process.exit(0)).catch(()=>{process.exitCode=1;});});
