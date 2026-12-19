// Installed OpenCode + local Ollama only. This agent cannot edit code or call writes.
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readNativeReceiptLog } from './native-receipt-sink.mjs';
import { projectReadToolProof, nativeProjectReadProof } from './opencode-event-proof.mjs';
const root = resolve(import.meta.dirname, '..'), hash = value => createHash('sha256').update(value).digest('hex');
const model = 'qwen3:4b', provider = 'ollama-local', toolName = 'bitwig-mcp_bitwig_api_read';
const json = async path => JSON.parse(await readFile(path, 'utf8'));
async function main() {
  const attempt = process.argv.includes('--attempt3') ? 3 : process.argv.includes('--attempt2') ? 2 : 1;
  assert.deepEqual(process.argv.slice(2), attempt === 1 ? ['--run'] : ['--run',`--attempt${attempt}`]);
  if (attempt >= 2) {
    const previous = await json(resolve(root, 'docs/OPENCODE_LOCAL_READ_RESULT_20261020.json'));
    const diagnosis = await json(resolve(root, 'docs/OPENCODE_LOCAL_READ_DIAGNOSIS_20261020.json'));
    assert.equal(previous.status, 'OPENCODE_LOCAL_MODEL_READ_NOT_VERIFIED'); assert.equal(previous.exitCode, 0);
    assert.equal(previous.nativeRequestsDuringRun, 0); assert.equal(diagnosis.finish, 'length');
  }
  if (attempt === 3) {
    const previous = await json(resolve(root, 'docs/OPENCODE_LOCAL_READ_ATTEMPT2_RESULT_20261020.json'));
    assert.equal(previous.status, 'OPENCODE_LOCAL_MODEL_READ_NOT_VERIFIED');
    assert.equal(previous.nativeRequestsDuringRun, 0); assert.equal(previous.exitCode, 0);
    const audit = await json(resolve(root, 'docs/OPENCODE_MODEL_REQUEST_NONE_METADATA_20261020.json'));
    assert.equal(audit.inferenceForwarded, false);
    assert.ok(audit.requests.some(r => r.reasoning_effort === 'none' && r.tools.some(t => t.name === toolName)));
  }
  const g0 = await json(resolve(root, 'docs/OPENCODE_NATIVE_G0_ACCEPTANCE_20261020.json'));
  const foundation = await json(resolve(root, 'docs/OPENCODE_NATIVE_FOUNDATION_VERIFIED_20261020.json'));
  assert.equal(g0.nativeG0Passed, true); assert.equal(foundation.status, 'NATIVE_FOUNDATION_DOUBLE_READBACK_VERIFIED');
  assert.deepEqual(foundation.scope, g0.expectedScope);
  const tags = await (await fetch('http://127.0.0.1:11434/api/tags', { signal: AbortSignal.timeout(5000) })).json();
  const local = tags.models.find(m => m.name === model); assert.ok(local && !local.remote_host && !local.remote_model && local.size > 1000000000, 'LOCAL_MODEL_NOT_CONFIRMED');
  const info = await (await fetch('http://127.0.0.1:11434/api/show', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ model }), signal: AbortSignal.timeout(10000) })).json();
  assert.ok(info.capabilities.includes('tools')); assert.ok(!info.remote_host);
  for (const file of ['opencode.json','opencode.jsonc']) await access(resolve(process.env.ProgramData || 'C:/ProgramData', 'opencode', file)).then(() => { throw Error('MANAGED_CONFIG_PRESENT'); }, e => { if (e.code !== 'ENOENT') throw e; });
  const scratch = resolve(root, 'logs/opencode-local-read-20261020');
  if (attempt === 1) { await mkdir(scratch); await mkdir(resolve(scratch, '.git')); await mkdir(resolve(scratch, 'config/opencode'), { recursive: true }); }
  else await access(resolve(scratch, 'config/opencode/opencode.json'));
  const old = await json('C:/Users/JeXTCy-Razer/.config/opencode/opencode.json');
  const mcp = Object.fromEntries(Object.keys(old.mcp || {}).map(key => [key, { enabled: false }]));
  mcp['bitwig-mcp'] = { type: 'remote', url: 'http://127.0.0.1:8875/mcp', enabled: true, oauth: false, timeout: 10000 };
  const tools = { '*': false, [toolName]: true }, permission = { '*': 'deny', [toolName]: 'allow' };
  const config = { autoupdate: false, snapshot: false, share: 'disabled', enabled_providers: [provider],
    model: provider + '/' + model, small_model: provider + '/' + model,
    provider: { [provider]: { npm: '@ai-sdk/openai-compatible', name: 'Ollama local TEST', options: { baseURL: 'http://127.0.0.1:11434/v1' },
      models: { [model]: { name: 'Local Qwen3 4B', limit: { context: 16384, output: attempt === 1 ? 1024 : 2048 } } } } },
    mcp, tools, permission, agent: { 'bitwig-read-test': { description: 'Read-only Bitwig MCP acceptance; no coding', mode: 'primary', steps: 3,
      prompt: 'Du prüfst ausschließlich Bitwig-MCP. Benutze den freigegebenen echten MCP-Leser. Keine Dateien bearbeiten, keine anderen Agenten, keine Schreibaktionen. Eine Textbehauptung ersetzt keinen Toolaufruf.' + (attempt === 2 ? ' /no_think' : ''), tools, permission } } };
  if (attempt === 3) {
    config.agent['bitwig-read-test'].reasoningEffort = 'none';
    config.provider[provider].models[model].options = { reasoningEffort:'none' };
  }
  const configPath = resolve(scratch, 'config/opencode/opencode.json');
  if (attempt >= 2) await writeFile(resolve(scratch, `config/opencode/opencode.before-attempt${attempt}.json`), await readFile(configPath), { flag: 'wx' });
  await writeFile(configPath, JSON.stringify(config, null, 2) + '\n', { flag: attempt === 1 ? 'wx' : 'w' });
  const environment = { ...process.env };
  for (const key of Object.keys(environment)) if (/OPENCODE_CONFIG|TOKEN|API.?KEY|SECRET|PASSWORD|CREDENTIAL/i.test(key)) delete environment[key];
  for (const [key, sub] of Object.entries({ XDG_CONFIG_HOME: 'config', XDG_DATA_HOME: 'data', XDG_CACHE_HOME: 'cache', XDG_STATE_HOME: 'state' })) environment[key] = resolve(scratch, sub);
  environment.OPENCODE_CONFIG_CONTENT = JSON.stringify(config);
  const executable = 'C:/Users/JeXTCy-Razer/AppData/Roaming/npm/node_modules/opencode-ai/bin/opencode.exe';
  await access(executable);
  const bridgePath = resolve(root, 'docs/OPENCODE_NATIVE_BRIDGE_20261020.ndjson');
  const before = await readNativeReceiptLog(bridgePath);
  const report = { timestamp: new Date().toISOString(), status: 'RUNNING', attempt, provider, model, localModelConfirmed: true, remoteProviderEnabled: false,
    scratchDirectory: scratch, onlyEnabledTool: toolName, agentCanEditFiles: false, events: [], openCodeReadE2EVerified: false, openCodeMusicE2EVerified: false };
  const reportPath = resolve(root, attempt === 1 ? 'docs/OPENCODE_LOCAL_READ_RESULT_20261020.json' : `docs/OPENCODE_LOCAL_READ_ATTEMPT${attempt}_RESULT_20261020.json`);
  await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
  const instruction = 'Rufe genau einmal bitwig-mcp_bitwig_api_read mit path application.projectName und mode normalized auf. Berichte anschließend ausschließlich den tatsächlich gelesenen Projektnamen. Keine Schreibaktion und keine Simulation.' + (attempt === 2 ? ' /no_think' : '');
  const child = spawn(executable, ['run','--pure','--format','json','--agent','bitwig-read-test','--model',provider + '/' + model,'--title','Bitwig MCP local read acceptance',instruction],
    { cwd: scratch, env: environment, windowsHide: true, stdio: ['ignore','pipe','pipe'] });
  report.childPid = child.pid; report.startedAt = new Date().toISOString();
  await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ status: 'INSTALLED_OPENCODE_LOCAL_READ_STARTED', pid: child.pid, provider, model, onlyEnabledTool: toolName }));
  let pending = '', stderr = '', lines = 0, invalidLines = 0, timedOut = false;
  const consume = line => {
    if (!line.trim()) return; lines++;
    try {
      const event = JSON.parse(line), proof = projectReadToolProof(event, g0.expectedScope.project);
      if (event.type === 'tool_use') { report.events.push(proof); console.log(JSON.stringify({ status: 'OPENCODE_TOOL_EVENT', ...proof })); }
      if (event.type === 'error') report.events.push({ eventType: 'error', errorKind: event.error?.name || null, statusCode: event.error?.data?.statusCode || null });
    } catch { invalidLines++; }
  };
  child.stdout.on('data', chunk => { pending += chunk.toString('utf8'); const split = pending.split('\n'); pending = split.pop(); for (const line of split) consume(line); });
  child.stderr.on('data', chunk => { if (stderr.length < 65536) stderr += chunk.toString('utf8'); });
  const timer = setTimeout(() => { timedOut = true; child.kill(); }, 300000);
  const exitCode = await new Promise((done, reject) => { child.once('error', reject); child.once('close', done); });
  clearTimeout(timer); consume(pending);
  report.finishedAt = new Date().toISOString(); report.exitCode = exitCode; report.timedOut = timedOut;
  report.jsonEventLines = lines; report.nonJsonLines = invalidLines; report.stderrBytes = Buffer.byteLength(stderr); report.stderrSha256 = hash(stderr);
  const after = await readNativeReceiptLog(bridgePath);
  const delta = after.receipts.slice(before.receipts.length).filter(r => r.request);
  report.nativeRequestsDuringRun = delta.length;
  report.nativeProjectReadsVerified = nativeProjectReadProof(delta, g0.expectedScope.project);
  report.completedVerifiedToolEvents = report.events.filter(e => e.projectReadVerified).length;
  report.openCodeReadE2EVerified = exitCode === 0 && !timedOut && report.completedVerifiedToolEvents > 0 &&
    report.completedVerifiedToolEvents === delta.length && report.nativeProjectReadsVerified;
  report.status = report.openCodeReadE2EVerified ? 'OPENCODE_LOCAL_MODEL_NATIVE_READ_E2E_VERIFIED' : 'OPENCODE_LOCAL_MODEL_READ_NOT_VERIFIED';
  await writeFile(reportPath, JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify(report));
  process.exitCode = report.openCodeReadE2EVerified ? 0 : 1;
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) await main();
