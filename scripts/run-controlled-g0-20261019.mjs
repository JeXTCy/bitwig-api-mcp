// Explicit one-shot live G0 entry; default is a files-only source audit.
import assert from 'node:assert/strict';
import { readFile, lstat, realpath } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { auditControlledG0EntrySources, readG0EntryFile } from './check-controlled-g0-entry-sources-20261019.mjs';
import { checkControlledG0OpenWitness, runControlledG0Session } from './controlled-g0-session-runner-20261019.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const json = bytes => JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, ''));
export async function loadControlledG0EntryContext() {
  const planBytes = await readG0EntryFile('docs/CONTROLLED_NATIVE_CC53B7_EXECUTED_READINESS_PLAN_20261019.json');
  const plan = json(planBytes), planSha = sha(planBytes);
  const journal = (await readG0EntryFile('docs/CONTROLLED_NATIVE_CC53B7_HOST_START_20261019.jsonl')).toString('utf8').trimEnd().split('\n').map(x => JSON.parse(x));
  assert.equal(journal.length, 3, 'G0_HOST_START_JOURNAL_INCOMPLETE');
  assert.equal(journal[0].readinessPlanSha256, planSha, 'G0_HOST_START_PLAN_CHANGED');
  let witness;
  try { witness = json(await readG0EntryFile('docs/CONTROLLED_NATIVE_CC53B7_TEST_OPEN_CONFIRMATION_20261019.json')); }
  catch { throw Error('G0_OWN_TEST_OPEN_WITNESS_REQUIRED_NO_NATIVE_ACTION'); }
  checkControlledG0OpenWitness(plan, witness, journal[2]);
  return { plan, planSha, host: journal[2], witness };
}
async function collect() {
  await auditControlledG0EntrySources();
  const context = await loadControlledG0EntryContext();
  const receipt = json(await readG0EntryFile('docs/CONTROLLED_NATIVE_CC53B7_G0_OS_PREFLIGHT_20261019.json'));
  const age = Date.now() - Date.parse(receipt.observedAt);
  assert.ok(Number.isFinite(age) && age >= 0 && age <= 20000 && receipt.identityAndListenerVerified === true &&
    receipt.hostPid === context.host.pid && receipt.planSha256 === context.planSha && receipt.noNativeRequestSent === true, 'G0_FRESH_OS_PREFLIGHT_REQUIRED');
  const target = context.plan.controlledHostStartTarget, file = resolve(target.file), own = resolve(root, 'logs');
  assert.ok(file.toLowerCase().startsWith(own.toLowerCase() + sep) && file.toLowerCase().endsWith('.bwproject'), 'G0_OWN_FILE_PATH_INVALID');
  async function ownFileMatches() {
    const s = await lstat(file);
    return s.isFile() && !s.isSymbolicLink() && s.size <= 67108864 && (await realpath(file)).toLowerCase() === file.toLowerCase() && sha(await readFile(file)) === target.sha256;
  }
  assert.equal(await ownFileMatches(), true, 'G0_OWN_FILE_CHANGED');
  const directory = resolve(root, 'logs/controlled-native-cc53b7-20261019');
  const [{ createControlledG0McpAdapter }, { createControlledG0Journal }, { verifyControlledG0Journal }] = await Promise.all([
    import('./controlled-g0-mcp-adapter-20261019.mjs'), import('./controlled-g0-attempt-journal-20261019.mjs'), import('./controlled-g0-journal-readback-20261019.mjs')]);
  // Reading the project-local token is allowed only after all gates above.
  const adapter = await createControlledG0McpAdapter({ plan: context.plan, fetchImpl: globalThis.fetch, token: process.env.BITWIG_MCP_TOKEN || undefined });
  const result = await runControlledG0Session({ ...context, adapters: adapter,
    reserveJournal: metadata => createControlledG0Journal(directory, metadata),
    verifyJournal: plan => verifyControlledG0Journal(directory, plan), verifyFilesAfter: ownFileMatches });
  console.log(JSON.stringify(result));
  // Held scope: no further HTTP, SDK cleanup, project action, retry or reset.
  if (result.held) { process.exitCode = 1; return; }
  await adapter.closeLocal(); // Local SDK stream only, no session DELETE.
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  try {
    if (process.argv.length === 2) console.log(JSON.stringify(await auditControlledG0EntrySources()));
    else if (process.argv.length === 3 && process.argv[2] === '--check-open') {
      await auditControlledG0EntrySources(); const context = await loadControlledG0EntryContext();
      console.log(JSON.stringify({ status: 'G0_OPEN_WITNESS_BOUND_NOT_NATIVE_VERIFIED', hostPid: context.host.pid,
        hostStartedAt: context.host.processStartedAt, planSha256: context.planSha, nativeCalls: 0 }));
    } else { assert.deepEqual(process.argv.slice(2), ['--collect']); await collect(); }
  } catch {
    console.error('CONTROLLED_G0_ENTRY_STOPPED_NO_RETRY_OR_CLEANUP'); process.exitCode = 1;
  }
}
