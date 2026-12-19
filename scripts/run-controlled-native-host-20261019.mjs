import assert from 'node:assert/strict';
import { readFile, realpath, lstat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve, sep, extname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { auditBoundHostHarness } from './check-controlled-host-harness-20261019.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
const sha = b => createHash('sha256').update(b).digest('hex');

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  assert.equal(process.argv.length, 4);
  assert.equal(process.argv[2], '--start');
  const bytes = await readFile(resolve(root, 'docs/MUSIC_MVP_NATIVE_ACCEPTANCE_PLAN_20261018.json'));
  const plan = JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, ''));
  const harnessProof = await auditBoundHostHarness(root, plan);
  const { assertControlledHostPlan, protectControlledHostBridge, controlledBuildId } = await import('./controlled-host-scope-20261019.mjs');
  const target = assertControlledHostPlan(plan); // File binding does not grant readiness.
  assert.equal(sha(bytes), process.argv[3], 'Readiness plan changed between launcher and child.');
  const file = resolve(target.file), owned = resolve(root, 'logs');
  assert.ok(file.toLowerCase().startsWith(owned.toLowerCase() + sep));
  assert.equal(extname(file).toLowerCase(), '.bwproject');
  assert.ok((await lstat(file)).isFile());
  assert.equal((await realpath(file)).toLowerCase(), file.toLowerCase());
  assert.equal(sha(await readFile(file)), target.sha256);
  const { checkControlledHostEntry } = await import('./check-controlled-host-entry-20261019.mjs');
  await checkControlledHostEntry(); // Source/dependency import guards, no provider start.
  const [{ startServer }, { Bridge }, { DomainError }, { createNativeReceiptSink }, { bridgeGateRejection }] = await Promise.all([
    import('../release-candidates/note-preflight-evidence-20261010/src/server.mjs'),
    import('../release-candidates/note-preflight-evidence-20261010/src/bridge.mjs'),
    import('../release-candidates/note-preflight-evidence-20261010/src/core.mjs'),
    import('./native-receipt-sink.mjs'),
    import('../release-candidates/note-preflight-evidence-20261010/src/bridge-dispatch-scope.mjs')
  ]);
  const sink = await createNativeReceiptSink(resolve(root, 'docs/CONTROLLED_NATIVE_CC53B7_BRIDGE_20261019.ndjson'), {
    buildId: controlledBuildId, expectedOwnProject: target.expectedProjectName, preparedFileSha256: target.sha256,
    hostHarnessProofSha256: harnessProof.proofSha256,
    bootstrapSha256: sha(await readFile(fileURLToPath(import.meta.url))),
    guardSha256: sha(await readFile(resolve(root, 'scripts/controlled-host-scope-20261019.mjs'))),
    nativeG0Passed: false, activeProjectFileVerified: false
  });
  const bridge = protectControlledHostBridge(new Bridge(), target, row => sink.record(row), (code, message) => new DomainError(code, message), bridgeGateRejection);
  let runtime;
  try { runtime = await startServer({ port: 8875, bridge }); }
  catch (error) { await sink.close(); throw error; }
  console.log('CONTROLLED_CC53B7_HOST_LISTENING_NATIVE_G0_PENDING');
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => {
    runtime.close().then(() => sink.close()).then(() => process.exit(0)).catch(() => { process.exitCode = 1; });
  });
}
