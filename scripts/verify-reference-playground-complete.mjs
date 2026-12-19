import assert from 'node:assert/strict';
import {spawnSync, execFileSync} from 'node:child_process';
import {readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const root = resolve(import.meta.dirname, '..');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const get = async path => JSON.parse(await readFile(join(root, path), 'utf8'));
const setupPath = 'docs/REFERENCE_PLAYGROUND_VALIDATION_SETUP_20261014.json';
const setup = await get(setupPath);
assert.equal(setup.status, 'REFERENCE_PLAYGROUND_FROZEN_DEPENDENCIES_INSTALLED_SOURCE_READBACK_PASS');
assert.equal(setup.packageManager.version, '11.10.0');
assert.equal(setup.files.length, 369);
assert.equal(setup.packageLifecycleScriptsAllowed, false);
assert.equal(setup.browserDownloadAllowed, false);
assert.equal(setup.systemWideInstallation, false);
assert.equal(setup.environmentSecretsInherited, false);
assert.equal(sha(await readFile(setup.script)), setup.scriptSha256);
assert.equal(sha(await readFile(join(root, setup.catalog))), setup.catalogSha256);
assert.equal(sha(await readFile(setup.packageManager.executable)), setup.packageManager.executableSha256);
for (const file of setup.files) {
  assert.equal(sha(await readFile(join(root, 'research/beat-twin', file.path))), file.sha256);
  assert.equal(sha(await readFile(join(setup.workspace, file.path))), file.sha256);
}
for (const step of setup.steps) {assert.equal(step.exitCode, 0);
  assert.equal(sha(await readFile(step.log)), step.logSha256);}
assert.equal(setup.steps.length, 3);
for (const dependency of setup.dependencies) {
  const bytes = await readFile(dependency.path);
  assert.equal(sha(bytes), dependency.sha256);
  assert.equal(JSON.parse(bytes).version, dependency.version);
}
const runPath = 'docs/BEAT_TWIN_PLAYGROUND_COMPLETE_REFERENCE_TESTS_20261014.json';
const run = await get(runPath);
assert.equal(run.status, 'REFERENCE_PLAYGROUND_COMPLETE_VITEST_PASS');
assert.equal(run.exitCode, 0);
assert.equal(run.sourceTests.length, 23);
assert.equal(run.passed, 203);
assert.equal(run.failed, 0);
assert.equal(run.skipped, 0);
assert.equal(sha(await readFile(join(root, setupPath))), run.setupEvidenceSha256);
const vitest = JSON.parse(await readFile(run.vitestReport, 'utf8'));
assert.equal(vitest.success, true);
assert.equal(vitest.numTotalTests, 203);
assert.equal(vitest.numPassedTests, 203);
assert.equal(vitest.numFailedTests, 0);
assert.equal(vitest.testResults.length, 23);
assert.deepEqual(vitest.testResults.map(suite => suite.name.slice(setup.workspace.length + 1).replaceAll('\\', '/')).sort(),
  [...run.sourceTests].sort());
const cases = vitest.testResults.flatMap(suite => suite.assertionResults);
assert.equal(cases.length, 203);
assert.ok(cases.every(test => test.status === 'passed'));
assert.deepEqual(cases.map(test => test.fullName).sort(), [...run.topLevelPassedNames].sort());
const guard = (await readFile(run.sourceImportsEvidence, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
assert.ok(guard.every(event => ['network-guard-loaded','connection-blocked'].includes(event.kind)));
assert.equal(guard.filter(event => event.kind === 'connection-blocked').length, 1);
assert.equal(new Set(guard.filter(event => event.threadId > 0).map(event => event.threadId)).size, 23);
const guardProbe = join(root, 'docs/REFERENCE_PLAYGROUND_COMPLETE_NETWORK_GUARD_PROBE_20261014.jsonl');
await writeFile(guardProbe, '', {flag: 'wx'});
const env = Object.fromEntries(['Path', 'PATH', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP']
  .filter(key => process.env[key]).map(key => [key, process.env[key]]));
env.BT_REFERENCE_NETWORK_EVIDENCE = guardProbe;
const code = "import assert from 'node:assert/strict';import net from 'node:net';assert.throws(()=>new net.Socket().connect({host:'127.0.0.1',port:8875}),/REAL_NETWORK_FORBIDDEN/);assert.throws(()=>net.createServer().listen(0,'127.0.0.1'),/REAL_LISTENER_FORBIDDEN/);console.log(JSON.stringify({blockedConnection:1,blockedListener:1,actualNetworkCalls:0}));";
const probe = spawnSync(process.execPath, ['--import', pathToFileURL(join(root,
  'scripts/reference-playground-network-guard.mjs')).href, '--input-type=module', '-e', code],
  {cwd: root, env, windowsHide: true, encoding: 'utf8'});
assert.equal(probe.status, 0, probe.stderr);
assert.deepEqual(JSON.parse(probe.stdout), {blockedConnection: 1, blockedListener: 1, actualNetworkCalls: 0});
const events = (await readFile(guardProbe, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
assert.deepEqual(events.map(event => event.kind), ['network-guard-loaded', 'connection-blocked', 'listener-blocked']);
const git = args => execFileSync('git', args, {cwd: join(root, 'research/beat-twin'), encoding: 'utf8', windowsHide: true}).trim();
assert.equal(git(['status', '--porcelain']), '');
assert.equal(git(['rev-parse', 'HEAD']), '360cca5eebd0d898b79e3bfc3a8ef0503b059f34');
const report = {status: 'REFERENCE_PLAYGROUND_VALIDATION_SETUP_VITEST_SOURCE_READBACK_PASS',
  timestamp: new Date().toISOString(), script: import.meta.filename, scriptSha256: sha(await readFile(import.meta.filename)),
  setupEvidence: setupPath, setupEvidenceSha256: sha(await readFile(join(root, setupPath))),
  runEvidence: runPath, runEvidenceSha256: sha(await readFile(join(root, runPath))),
  vitestReport: run.vitestReport, vitestReportSha256: sha(await readFile(run.vitestReport)),
  copiedSourceFilesUnchanged: 369, originalSourceFilesUnchanged: 369,
  packageManagerVersion: '11.10.0', installedDependencies: setup.dependencies,
  originalVitestFiles: 23, originalVitestTests: 203, failed: 0, skipped: 0,
  workerThreadsWithGuard: 23, actualVitestConnectionsAttempted: 1, actualNetworkConnectionsMade: 0,
  guardProbe, guardProbeSha256: sha(await readFile(guardProbe)), guardBoundaryChecks: 2,
  originalReferenceCheckoutModified: false, productChanged: false,
  nativeVerified: false, renderedBrowserTested: false, audioHardwareTested: false,
  lifecycleScriptsExecuted: false, browsersDownloaded: false, systemWideInstallation: false};
await writeFile(join(root, 'docs/REFERENCE_PLAYGROUND_COMPLETE_VALIDATION_READBACK_20261014.json'), JSON.stringify(report, null, 2) + '\n', {flag: 'wx'});
console.log(JSON.stringify({status: report.status, files: 369, originalTests: 203, guardWorkers: 23,
  guardBoundaryChecks: 2, nativeVerified: false}));
