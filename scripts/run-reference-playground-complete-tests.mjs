import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve, join} from 'node:path';
import {pathToFileURL} from 'node:url';

const root = resolve(import.meta.dirname, '..');
const ref = join(root, 'research/beat-twin');
const setupPath = 'docs/REFERENCE_PLAYGROUND_VALIDATION_SETUP_20261014.json';
const setup = JSON.parse(await readFile(join(root, setupPath), 'utf8'));
assert.equal(setup.status, 'REFERENCE_PLAYGROUND_FROZEN_DEPENDENCIES_INSTALLED_SOURCE_READBACK_PASS');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const cwd = join(setup.workspace, 'apps/playground');
const tests = ["apps/playground/src/AgentModePanel.connection.test.tsx","apps/playground/src/AgentModePanel.test.tsx","apps/playground/src/App.test.tsx","apps/playground/src/BitwigRemote.test.tsx","apps/playground/src/LiveComparisonLab.test.tsx","apps/playground/src/LiveLauncher.test.tsx","apps/playground/src/MidiImportPanel.test.tsx","apps/playground/src/MidiRecorder.test.tsx","apps/playground/src/StepEditor.test.tsx","apps/playground/src/agentGateway.test.ts","apps/playground/src/browserAudioRuntime.test.ts","apps/playground/src/liveAudioController.test.ts","apps/playground/src/liveSession.test.ts","apps/playground/src/mcpAudioPort.test.ts","apps/playground/src/midiExport.test.ts","apps/playground/src/midiImport.test.ts","apps/playground/src/midiImportStore.test.ts","apps/playground/src/midiRecording.test.ts","apps/playground/src/performanceRuntime.test.ts","apps/playground/src/previewAudio.test.ts","apps/playground/src/stepEditorModel.test.ts","apps/playground/src/store.performance.test.ts","apps/playground/src/webMidiInput.test.ts"];
const sources = [];
for (const path of tests) {
  const bytes = await readFile(join(ref, path));
  assert.equal(sha(await readFile(join(setup.workspace, path))), sha(bytes));
  sources.push({path, sha256: sha(bytes), bytes: bytes.length});
}
const stem = 'BEAT_TWIN_PLAYGROUND_COMPLETE_REFERENCE_TESTS_20261014';
const log = join(root, 'docs', stem + '.log');
const resultPath = join(root, 'docs', stem + '-vitest.json');
const imports = join(root, 'docs', stem + '-network-guard.jsonl');
await writeFile(log, '', {flag: 'wx'});
await writeFile(imports, '', {flag: 'wx'});
const env = Object.fromEntries(['Path', 'PATH', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'ComSpec', 'PATHEXT']
  .filter(key => process.env[key]).map(key => [key, process.env[key]]));
Object.assign(env, {CI: '1', BT_REFERENCE_NETWORK_EVIDENCE: imports,
  NODE_OPTIONS: '--import=' + pathToFileURL(join(root, 'scripts/reference-playground-network-guard.mjs')).href});
const cli = join(cwd, 'node_modules/vitest/vitest.mjs');
const args = [cli, 'run', ...tests.map(path => path.replace('apps/playground/', '')),
  '--pool=threads', '--maxWorkers=1', '--no-file-parallelism', '--reporter=json', '--outputFile=' + resultPath];
let output = '';
const child = spawn(process.execPath, args, {cwd, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe']});
for (const stream of [child.stdout, child.stderr]) stream.on('data', bytes => {output += bytes.toString();});
const exitCode = await new Promise((done, reject) => {child.once('error', reject); child.once('close', done);});
let result = null;
try {result = JSON.parse(await readFile(resultPath, 'utf8'));} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
const passed = result?.numPassedTests ?? 0, failed = result?.numFailedTests ?? 0;
const skipped = (result?.numPendingTests ?? 0) + (result?.numTodoTests ?? 0);
await writeFile(log, output + '\n# pass ' + passed + '\n# fail ' + failed + '\n# skipped ' + skipped + '\n');
const report = {status: exitCode === 0 && result?.success ? 'REFERENCE_PLAYGROUND_COMPLETE_VITEST_PASS'
  : 'REFERENCE_PLAYGROUND_COMPLETE_VITEST_FAILED', timestamp: new Date().toISOString(), exitCode,
  sourceTests: tests, sources, passed, failed, skipped,
  topLevelPassedNames: (result?.testResults ?? []).flatMap(suite => suite.assertionResults
    .filter(test => test.status === 'passed').map(test => test.fullName)),
  log, sourceImportsEvidence: imports, vitestReport: resultPath,
  setupEvidence: setupPath, setupEvidenceSha256: sha(await readFile(join(root, setupPath))),
  copiedWorkspace: setup.workspace, sourceLoader: false,
  standardPackageBuildPerformed: false, originalVitestConfigurationUsed: true,
  originalVitestAssertionsUnchanged: true, testEnvironment: 'jsdom', pool: 'threads', maxWorkers: 1,
  referenceCheckoutModified: false, environmentSecretsInherited: false,
  nativeBitwigContactAllowed: false, paidProviderContactAllowed: false,
  hardwareAudioCaptured: false, networkScope: 'all_real_connections_and_listeners_forbidden',
  subprocessScope: 'owned_Node_Vitest_workers_and_esbuild_compiler', historicalCumulativeTestTotalIncremented: false};
await writeFile(join(root, 'docs', stem + '.json'), JSON.stringify(report, null, 2) + '\n', {flag: 'wx'});
console.log(JSON.stringify({...report, sources: undefined, topLevelPassedNames: undefined}));
if (exitCode !== 0 || !result?.success) process.exitCode = 1;
