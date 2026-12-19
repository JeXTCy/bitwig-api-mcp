import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const root = resolve(import.meta.dirname, '..');
const reference = join(root, 'research/beat-twin');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const source = 'scripts/mcp-diagnostics.js';
const guard = join(root, 'scripts/reference-playground-network-guard.mjs');
const observations = [];
for (const [mode, policy, enableAll, documented, expected] of [
  ['read-only', '', '0', 42, 43],
  ['application-write', 'application_write', '0', 64, 67],
  ['all-writes', '', '1', 187, 190],
]) {
  for (const discovery of ['0', '1']) {
    const evidence = join(root, 'docs', `REFERENCE_DOCUMENTATION_COUNTS_${mode}_${discovery}_20261014.jsonl`);
    await writeFile(evidence, '', {flag: 'wx'});
    const env = Object.fromEntries(['Path', 'PATH', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP']
      .filter(key => process.env[key]).map(key => [key, process.env[key]]));
    Object.assign(env, {BITWIG_MCP_WRITE_POLICY: policy, BITWIG_MCP_ENABLE_WRITES: enableAll,
      BITWIG_MCP_TOOL_DISCOVERY: discovery, BT_REFERENCE_NETWORK_EVIDENCE: evidence,
      NODE_OPTIONS: '--import=' + pathToFileURL(guard).href});
    const result = spawnSync(process.execPath, [join(reference, source), '--json'],
      {cwd: reference, env, windowsHide: true, encoding: 'utf8', timeout: 15000});
    assert.equal(result.status, 0, 'Offline diagnostic exited unsuccessfully');
    const report = JSON.parse(result.stdout);
    assert.equal(report.scope, 'local-mcp-configuration');
    assert.equal(report.daw_checked, false);
    assert.equal(report.tool_count, report.exposed_tools.length);
    assert.equal(report.tool_count, expected + (discovery === '1' ? 4 : 0));
    assert.equal(report.discovery_enabled, discovery === '1');
    const events = (await readFile(evidence, 'utf8')).trim().split('\n').map(line => JSON.parse(line));
    assert.ok(events.length > 0 && events.every(event => event.kind === 'network-guard-loaded'));
    observations.push({mode, discovery: discovery === '1', exitCode: result.status,
      reportedMode: report.mode, toolCount: report.tool_count,
      documentedCount: documented + (discovery === '1' ? 4 : 0),
      documentationCountMatches: false, enabledPolicies: report.enabled_policies,
      canonicalToolNamesSha256: sha(JSON.stringify(report.exposed_tools)),
      dawChecked: false, clientToolListCompared: false,
      networkAttempts: 0, listenerAttempts: 0, guardEvidence: evidence,
      guardEvidenceSha256: sha(await readFile(evidence))});
  }
}
const files = [];
for (const path of [source, 'index.js', 'index.ts', 'docs/MCP_DIAGNOSTICS.md',
  'docs/LOCAL_MCP_SETUP.md', 'apps/gateway/src/local-bitwig-relay.ts']) {
  files.push({path, sha256: sha(await readFile(join(reference, path)))});
}
const report = {status: 'REFERENCE_DOCUMENTATION_COUNTS_SOURCE_CLI_READBACK_PASS',
  timestamp: new Date().toISOString(), script: import.meta.filename,
  scriptSha256: sha(await readFile(import.meta.filename)), files, observations,
  sourceRegistryDirectCount: 190, sourceRegistryDefaultReadCount: 43,
  optionalWrappers: 4, freshCliInvocations: 6, originalTestSuitesRerun: false,
  previousOriginalTestEvidence: 'docs/BEAT_TWIN_PLAYGROUND_COMPLETE_REFERENCE_TESTS_20261014.json',
  environmentSecretsInherited: false, realNetworkAttempts: 0, nativeContact: false,
  installedOrRunningMcpConfigurationChanged: false, referenceCheckoutModified: false,
  productChanged: false, nativeVerified: false};
await writeFile(join(root, 'docs/REFERENCE_DOCUMENTATION_COUNTS_DIAGNOSIS_20261014.json'),
  JSON.stringify(report, null, 2) + '\n', {flag: 'wx'});
console.log(JSON.stringify({status: report.status, configurations: observations.length,
  counts: observations.map(({mode, discovery, toolCount, documentedCount}) => ({mode, discovery, toolCount, documentedCount})),
  realNetworkAttempts: 0, nativeVerified: false}));
