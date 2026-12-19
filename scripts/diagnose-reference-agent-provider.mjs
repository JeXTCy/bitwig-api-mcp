import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const root = resolve(import.meta.dirname, '..');
const reference = join(root, 'research/beat-twin');
const stem = 'REFERENCE_AGENT_PROVIDER_DIAGNOSIS_20261014';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
if (!process.argv.includes('--isolated')) {
  const imports = join(root, 'docs', stem + '-source-imports.jsonl');
  await writeFile(imports, '', {flag: 'wx'});
  const env = Object.fromEntries(['Path', 'PATH', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP']
    .filter(key => process.env[key]).map(key => [key, process.env[key]]));
  env.BT_REFERENCE_SOURCE_EVIDENCE = imports;
  const child = spawn(process.execPath, ['--import', pathToFileURL(join(root,
    'scripts/reference-gateway-source-loader.mjs')).href, '--experimental-strip-types',
    import.meta.filename, '--isolated'], {cwd: root, env, windowsHide: true, stdio: 'inherit'});
  process.exitCode = await new Promise((done, reject) => {
    child.once('error', reject); child.once('close', done);
  });
} else {
  const {safeValidateSongPatchV1} = await import('../research/beat-twin/packages/agent-contract/src/index.ts');
  const {createLiteRtProvider} = await import('../research/beat-twin/packages/litert-provider/src/index.ts');
  const {getNanoDawMcpToolDefinitions} = await import('../research/beat-twin/packages/mcp/src/index.ts');
  const doc = await readFile(join(reference, 'docs/GEMMA-MOBILE-VERTICAL-SLICE.md'), 'utf8');
  const examples = [...doc.matchAll(/```json\s*([\s\S]*?)```/g)].map(match => JSON.parse(match[1]));
  const obsolete = examples.find(value => value.version === 1 && value.tempo !== undefined);
  assert.ok(obsolete);
  const rejectedExample = safeValidateSongPatchV1(obsolete);
  assert.equal(rejectedExample.ok, false);
  const patch = {schemaVersion: 1, tempoBpm: 120, track: {kind: 'instrument', name: 'Probe',
    clip: {name: 'Probe', lengthBeats: 4,
      notes: [{pitch: 60, velocity: 100, startBeat: 0, lengthBeats: 1}]}}};
  const call = (id, name, args) => ({id, type: 'function', function: {name, arguments: JSON.stringify(args)}});
  const completion = calls => ({id: 'probe-response', object: 'chat.completion', created: 1,
    model: 'probe-model', choices: [{index: 0, message: {role: 'assistant', content: null,
      ...(calls ? {tool_calls: calls} : {})}, finish_reason: calls ? 'tool_calls' : 'stop'}]});
  let fakeFetchCalls = 0;
  const provider = responses => createLiteRtProvider({baseUrl: 'http://offline.invalid/',
    fetch: async (_input, init) => {
      fakeFetchCalls++;
      if (init?.body) assert.equal(JSON.parse(init.body).parallel_tool_calls, false);
      assert.ok(responses.length);
      return new Response(JSON.stringify(responses.shift()), {status: 200,
        headers: {'content-type': 'application/json'}});
    }});
  const models = () => ({object: 'list', data: [{id: 'probe-model', object: 'model', created: 0}]});
  const order = [];
  let active = 0, maxActive = 0;
  const observe = async name => {active++; maxActive = Math.max(maxActive, active);
    await Promise.resolve(); order.push(name); active--; return [];};
  const multi = await provider([models(), completion([
    call('read-1', 'list_daw_targets', {}), call('read-2', 'inspect_session', {dawId: 'nanodaw'})]),
    completion([call('proposal', 'propose_song_patch', patch)])]).runAgent({request: 'Probe', handlers: {
      list_daw_targets: () => observe('list'), inspect_session: () => observe('inspect'),
      propose_song_patch: () => {order.push('propose'); return {previewOnly: true};}}});
  assert.equal(multi.steps, 2);
  assert.equal(multi.toolCalls.length, 3);
  assert.deepEqual(order, ['list', 'inspect', 'propose']);
  assert.equal(maxActive, 1);
  let mixedHandlers = 0;
  const forbid = () => {mixedHandlers++; throw Error('Unexpected handler');};
  await assert.rejects(provider([models(), completion([
    call('mixed-read', 'list_daw_targets', {}), call('mixed-proposal', 'propose_song_patch', patch)])])
    .runAgent({request: 'Probe', handlers: {list_daw_targets: forbid,
      inspect_session: forbid, propose_song_patch: forbid}}), error => error.code === 'invalid_response');
  assert.equal(mixedHandlers, 0);
  await assert.rejects(provider([models(), completion()]).runAgent({request: 'Probe', handlers: {
    list_daw_targets: forbid, inspect_session: forbid, propose_song_patch: forbid}}),
    error => error.code === 'missing_proposal');
  assert.equal(mixedHandlers, 0);
  const tools = getNanoDawMcpToolDefinitions();
  assert.equal(tools.length, 27);
  assert.equal(tools.some(tool => /(?:^|_)(confirm|execute|apply)(?:_|$)/.test(tool.name)), false);
  const require = createRequire(join(reference, 'apps/playground/package.json'));
  const packages = [];
  for (const name of ['vitest', 'vite', '@playwright/test', 'jsdom', '@testing-library/react']) {
    try {const path = require.resolve(name + '/package.json');
      const manifest = JSON.parse(await readFile(path, 'utf8'));
      packages.push({name, available: true, version: manifest.version, path});
    } catch (error) {assert.equal(error.code, 'MODULE_NOT_FOUND');
      packages.push({name, available: false, code: error.code});}
  }
  const files = [];
  for (const path of ['packages/agent-contract/src/index.ts', 'packages/litert-provider/src/index.ts',
    'packages/mcp/src/index.ts', 'docs/GEMMA-MOBILE-VERTICAL-SLICE.md',
    'docs/LOCAL-LLM-TOOL-ORCHESTRATION.md', 'apps/playground/package.json', 'pnpm-lock.yaml']) {
    files.push({path, sha256: sha(await readFile(join(reference, path)))});
  }
  const report = {status: 'REFERENCE_AGENT_PROVIDER_SOURCE_DIAGNOSIS_PASS', timestamp: new Date().toISOString(),
    script: import.meta.filename, scriptSha256: sha(await readFile(import.meta.filename)), files,
    probes: [
      {name: 'documented_valid_proposal_is_rejected', passed: true, source: 'docs/GEMMA-MOBILE-VERTICAL-SLICE.md',
        inputSha256: sha(JSON.stringify(obsolete)), issues: rejectedExample.issues.map(({path, code}) => ({path, code}))},
      {name: 'multiple_reads_in_one_model_step_are_accepted_sequentially', passed: true,
        modelSteps: multi.steps, toolCalls: multi.toolCalls.length, order, maximumConcurrentHandlers: maxActive,
        parallelToolCallsRequested: false, oneCallPerAssistantTurnEnforced: false},
      {name: 'proposal_mixed_with_read_is_rejected_before_handlers', passed: true, handlerCalls: mixedHandlers},
      {name: 'normal_model_finish_without_proposal_is_rejected', passed: true, error: 'missing_proposal'},
      {name: 'standalone_mcp_registry_has_27_preparation_or_read_tools', passed: true,
        toolCount: tools.length, confirmationOrExecutionTools: 0}
    ], dependencies: packages, runtime: process.version, fakeFetchCalls, liveNetworkCalls: 0,
    environmentSecretsInherited: false, nativeVerified: false, referenceCheckoutModified: false,
    productChanged: false, standardReferenceBuildPerformed: false, historicalTestCounterIncremented: false};
  await writeFile(join(root, 'docs', stem + '.json'), JSON.stringify(report, null, 2) + '\n', {flag: 'wx'});
  console.log(JSON.stringify({status: report.status, probes: report.probes.length,
    missingPlaygroundDependencies: packages.filter(value => !value.available).length,
    nativeVerified: false, liveNetworkCalls: 0}));
}
