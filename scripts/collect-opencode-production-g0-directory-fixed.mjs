// Actual public SDK G0, with a fresh OS receipt and exact own-file UI witness.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { runControlledG0Session } from './controlled-g0-session-runner-20261019.mjs';
import { createControlledG0McpAdapter } from './controlled-g0-mcp-adapter-20261019.mjs';
import { createControlledG0Journal, readControlledG0Journal } from './controlled-g0-attempt-journal-20261019.mjs';
import { verifyControlledG0Journal } from './controlled-g0-journal-readback-20261019.mjs';
import { auditControlledG0EntrySources } from './check-controlled-g0-entry-sources-20261019.mjs';
const root = resolve(import.meta.dirname, '..'), hash = b => createHash('sha256').update(b).digest('hex');
const json = async path => JSON.parse(await readFile(resolve(root, path), 'utf8'));
assert.equal(process.argv.length, 4); assert.equal(process.argv[2], '--collect');
const bytes = await readFile(resolve(root, 'docs/OPENCODE_PRODUCTION_E2E_PLAN_20261020.json'));
assert.equal(hash(bytes), process.argv[3]); const plan = JSON.parse(bytes);
for (const f of plan.sources) assert.equal(hash(await readFile(resolve(root, f.path))), f.sha256);
await auditControlledG0EntrySources();
const os = await json('docs/OPENCODE_PRODUCTION_G0_OS_20261020.json');
const age = Date.now() - Date.parse(os.observedAt);
assert.ok(age >= 0 && age <= 20000 && os.identityAndListenerVerified === true && os.planSha256 === hash(bytes));
const host = await json('docs/OPENCODE_PRODUCTION_HOST_RECEIPT_20261020.json');
assert.equal(os.hostPid, host.pid);
const witness = await json('docs/OPENCODE_PRODUCTION_OPEN_WITNESS_20261020.json');
const matches = async () => hash(await readFile(plan.controlledHostStartTarget.file)) === plan.controlledHostStartTarget.sha256;
assert.equal(await matches(), true);
const adapter = await createControlledG0McpAdapter({ plan, fetchImpl: globalThis.fetch });
const directory = resolve(root, plan.run.directory);
const result = await runControlledG0Session({ plan, witness, host, adapters: adapter,
  reserveJournal: meta => createControlledG0Journal(directory, meta), verifyJournal: p => verifyControlledG0Journal(directory, p), verifyFilesAfter: matches });
await writeFile(resolve(root, 'docs/OPENCODE_PRODUCTION_G0_DIRECTORY_FIXED_RESULT_20261020.json'), JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify(result));
if (result.held) { process.exitCode = 1; }
else {
  await adapter.closeLocal();
  const replay = await verifyControlledG0Journal(directory, plan), journal = await readControlledG0Journal(directory);
  const samples = journal.records.filter(r => r.type === 'sample_accepted');
  const first = samples[0].healthBefore;
  const roots = samples.filter(r => r.request.name === 'bitwig_api_read' && r.request.arguments.path === 'project.getRootTrackGroup.channelId');
  assert.equal(roots.length, 2); assert.equal(roots[0].response.structuredContent.value, roots[1].response.structuredContent.value);
  const acceptance = { timestamp: new Date().toISOString(), nativeG0Passed: true, hostPid: host.pid,
    planSha256: hash(bytes), g0LastRecordSha256: replay.lastRecordSha256, samples: 25,
    connectionGeneration: first.bridgeLifecycle.generation, scopeGeneration: first.bridgeLifecycle.scopeGeneration,
    expectedScope: { project: plan.controlledHostStartTarget.expectedProjectName, buildId: first.state.buildId,
      extensionInstanceId: first.state.extensionInstanceId, projectRootId: roots[0].response.structuredContent.value },
    priorHeldScopePreserved: true, completeProjectContentVerified: false, activeFileProof: 'EXACT_UI_OPEN_WITNESS_AND_STABLE_PREPARED_FILE_BYTES' };
  await writeFile(resolve(root, 'docs/OPENCODE_PRODUCTION_G0_ACCEPTANCE_20261020.json'), JSON.stringify(acceptance, null, 2) + '\n', { flag: 'wx' });
  console.log(JSON.stringify({ status: 'OPENCODE_FRESH_NATIVE_G0_ACCEPTED', acceptanceSha256: hash(Buffer.from(JSON.stringify(acceptance, null, 2) + '\n')), ...acceptance }));
}
