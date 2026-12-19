// Proves ordinary OpenCode local-MCP startup and model tool choice against a
// deliberately isolated mock binding. It never connects to Bitwig.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, sep } from 'node:path';
import { spawn } from 'node:child_process';
import { decodeDomainResult } from './opencode-semantic-tool-proof.mjs';
import { createOpenCodeSlimStdioRouterConfig, SLIM_ROUTER_AGENT_ID } from '../src/opencode-slim-client-config.mjs';

const MODEL_PROVIDER_ID = 'openrouter';
const MODEL = 'minimax/minimax-m3.1-flash:free';
const OPENCODE_EXE = 'C:/Users/JeXTCy-Razer/AppData/Roaming/npm/node_modules/opencode-ai/bin/opencode.exe';
const ROOT = resolve(import.meta.dirname, '..');
const DRAFT = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021');
const runId = `${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID().slice(0, 8)}`;
const runDirectory = resolve(DRAFT, 'runs', runId);
const scratch = resolve(tmpdir(), `codex-opencode-slim-stdio-${randomUUID()}`);
const tempRoot = resolve(tmpdir()) + sep;
assert.ok(scratch.startsWith(tempRoot) && scratch.slice(tempRoot.length).startsWith('codex-opencode-slim-stdio-'));

const sha256 = value => createHash('sha256').update(value).digest('hex');
function minimalWindowsEnvironment() {
  const selected = {};
  for (const key of ['PATH', 'Path', 'PATHEXT', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'LOCALAPPDATA', 'APPDATA', 'USERPROFILE', 'ComSpec']) {
    if (process.env[key] !== undefined) selected[key] = process.env[key];
  }
  return selected;
}

function extractJsonObject(text, start) {
  const objectStart = text.indexOf('{', start);
  assert.notEqual(objectStart, -1, 'OPENCODE_MODEL_METADATA_OBJECT_MISSING');
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = objectStart; index < text.length; index++) {
    const character = text[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (character === '\\') escaped = true;
      else if (character === '"') inString = false;
      continue;
    }
    if (character === '"') inString = true;
    else if (character === '{') depth++;
    else if (character === '}' && --depth === 0) return JSON.parse(text.slice(objectStart, index + 1));
  }
  throw new Error('OPENCODE_MODEL_METADATA_JSON_INCOMPLETE');
}

async function readModelMetadata() {
  const child = spawn(OPENCODE_EXE, ['models', MODEL_PROVIDER_ID, '--verbose', '--pure'], {
    cwd: ROOT, env: minimalWindowsEnvironment(), windowsHide: true, stdio: ['ignore', 'pipe', 'ignore']
  });
  let output = '';
  child.stdout.on('data', chunk => {
    if (output.length + chunk.length > 32 * 1024 * 1024) { child.kill(); return; }
    output += chunk.toString('utf8');
  });
  const exitCode = await new Promise((done, reject) => { child.once('error', reject); child.once('close', done); });
  assert.equal(exitCode, 0, 'OPENCODE_MODEL_METADATA_QUERY_FAILED');
  const label = `${MODEL_PROVIDER_ID}/${MODEL}`;
  const labelIndex = output.indexOf(label);
  assert.notEqual(labelIndex, -1, 'MODEL_NOT_LISTED_BY_CURRENT_OPENCODE');
  const model = extractJsonObject(output, labelIndex);
  assert.equal(model.id, MODEL, 'MODEL_ID_MISMATCH');
  assert.equal(model.providerID, MODEL_PROVIDER_ID, 'MODEL_PROVIDER_MISMATCH');
  assert.equal(model.status, 'active', 'MODEL_NOT_ACTIVE');
  assert.equal(model.capabilities?.toolcall, true, 'MODEL_TOOL_CALL_UNSUPPORTED');
  assert.equal(model.cost?.input, 0, 'MODEL_INPUT_COST_NONZERO');
  assert.equal(model.cost?.output, 0, 'MODEL_OUTPUT_COST_NONZERO');
  return {
    id: model.id,
    providerId: model.providerID,
    name: model.name,
    context: model.limit?.context ?? null,
    output: model.limit?.output ?? null,
    toolCall: model.capabilities.toolcall,
    cost: { input: model.cost.input, output: model.cost.output },
    metadataSource: `opencode models ${MODEL_PROVIDER_ID} --verbose`
  };
}

const report = {
  timestamp: new Date().toISOString(),
  status: 'OPENCODE_SLIM_STDIO_MODEL_CHOICE_NOT_VERIFIED',
  verified: false,
  executionClass: 'MODEL_TOOL_CHOICE_PASS_WITH_MOCK_BACKEND_ONLY',
  opencodeVersion: null,
  model: `${MODEL_PROVIDER_ID}/${MODEL}`,
  modelMetadata: null,
  providerFallbacksDisabled: true,
  existingProviderCredentialPassedToIsolatedClient: false,
  mcpTransport: 'OpenCode local stdio MCP process',
  routerToolNames: [],
  modelToolOrder: [],
  mockBackendCalls: 0,
  mockResult: null,
  nativeRequests: 0,
  nativeAcceptanceVerified: false,
  globalConfigurationChanged: false,
  timedOut: false,
  stdoutBytes: 0,
  stdoutSha256: null,
  stderrBytes: 0,
  stderrSha256: null,
  processExitCode: null,
  transientScratchRemoved: false,
  failureCode: null
};

let child;
let timer;
let status = report.status;
let failure = null;
let stdoutPending = '';
let stdoutBytes = 0;
let stderrBytes = 0;
let parseFailed = false;
let stdoutHash = createHash('sha256');
let stderrHash = createHash('sha256');
const events = [];
const toolOrder = [];
const startedAt = Date.now();
const prompt = 'Use the Bitwig router. Search for "metronome settings" with bitwig-slim_bitwig_catalog_search. Describe exactly ["bitwig_get_metronome_settings"] with bitwig-slim_bitwig_catalog_describe. Then call bitwig-slim_bitwig_catalog_call exactly once with name "bitwig_get_metronome_settings" and arguments {}. Do not call any other Bitwig tool. Report the result as offline mock only.';

function consumeLine(line) {
  if (!line.trim()) return;
  let event;
  try { event = JSON.parse(line); } catch { parseFailed = true; child?.kill(); return; }
  if (event?.type === 'error') { failure ??= 'OPENCODE_MODEL_EVENT_ERROR'; return; }
  if (event?.type !== 'tool_use' || event.part?.type !== 'tool') { events.push(event?.type ?? 'unknown'); return; }
  const tool = event.part.tool;
  const toolStatus = event.part.state?.status;
  if (toolStatus === 'error' || toolStatus === 'failed') { failure ??= 'OPENCODE_MCP_TOOL_FAILED'; return; }
  if (toolStatus !== 'completed' || typeof tool !== 'string' || !tool.startsWith('bitwig-slim_')) return;
  const name = tool.slice('bitwig-slim_'.length);
  toolOrder.push(name);
  if (name !== 'bitwig_catalog_call') return;
  const result = decodeDomainResult(event.part.state?.output);
  assert.equal(result?.success, true, 'ROUTER_RESULT_NOT_SUCCESSFUL');
  assert.equal(result?.verified, true, 'ROUTER_RESULT_NOT_VERIFIED');
  assert.equal(result?.executed, false, 'MOCK_RESULT_CLAIMS_NATIVE_EXECUTION');
  assert.equal(result?.executionUnknown, false, 'MOCK_RESULT_EXECUTION_UNKNOWN');
  assert.equal(result?.mockBackend, true, 'MOCK_BACKEND_IDENTITY_MISSING');
  assert.equal(result?.state, 'OFFLINE_MOCK_ONLY');
  report.mockResult = { requestId: result.requestId, state: result.state, executed: result.executed, verified: result.verified };
  report.mockBackendCalls++;
}

try {
  assert.ok(process.env.OPENROUTER_API_KEY?.trim(), 'OPENROUTER_KEY_NOT_CONFIGURED');
  report.modelMetadata = await readModelMetadata();
  assert.ok(Number.isSafeInteger(report.modelMetadata.context) && report.modelMetadata.context >= 8192, 'MODEL_CONTEXT_METADATA_MISSING');
  const contextLimit = Math.min(report.modelMetadata.context, 16384);
  await mkdir(runDirectory, { recursive: true });
  for (const directory of ['project/.git', 'config/opencode', 'data', 'cache', 'state']) await mkdir(resolve(scratch, directory), { recursive: true });

  const command = [process.execPath, resolve(ROOT, 'scripts/run-opencode-slim-router-stdio.mjs'), '--binding', resolve(ROOT, 'checks/opencode-slim-stdio-fixture.mjs')];
  const config = createOpenCodeSlimStdioRouterConfig({
    command,
    cwd: ROOT,
    model: MODEL,
    contextLimit,
    outputLimit: 512,
    providerId: MODEL_PROVIDER_ID,
    providerBaseURL: undefined,
    modelOptions: { provider: { allow_fallbacks: false } }
  });
  await writeFile(resolve(scratch, 'config/opencode/opencode.json'), `${JSON.stringify(config, null, 2)}\n`, { flag: 'wx' });

  const env = minimalWindowsEnvironment();
  for (const key of Object.keys(env)) if (/OPENCODE_CONFIG|TOKEN|API.?KEY|SECRET|PASSWORD|CREDENTIAL|^(HTTP_PROXY|HTTPS_PROXY|ALL_PROXY|NODE_USE_ENV_PROXY)$/i.test(key)) delete env[key];
  env.NO_PROXY = '127.0.0.1,localhost';
  env.OPENCODE_CONFIG_CONTENT = JSON.stringify(config);
  env.OPENCODE_DISABLE_TELEMETRY = 'true';
  env.XDG_CONFIG_HOME = resolve(scratch, 'config');
  env.XDG_DATA_HOME = resolve(scratch, 'data');
  env.XDG_CACHE_HOME = resolve(scratch, 'cache');
  env.XDG_STATE_HOME = resolve(scratch, 'state');
  env.OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
  report.existingProviderCredentialPassedToIsolatedClient = true;

  const versionChild = spawn(OPENCODE_EXE, ['--version'], { cwd: resolve(scratch, 'project'), env, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
  let versionOutput = '';
  versionChild.stdout.on('data', chunk => { if (versionOutput.length < 200) versionOutput += chunk.toString('utf8'); });
  const versionExit = await new Promise((done, reject) => { versionChild.once('error', reject); versionChild.once('close', done); });
  assert.equal(versionExit, 0, 'OPENCODE_VERSION_QUERY_FAILED');
  report.opencodeVersion = versionOutput.trim().slice(0, 80);
  assert.match(report.opencodeVersion, /^1\.18\.32(?:\s|$)/, 'OPENCODE_VERSION_CHANGED');

  child = spawn(OPENCODE_EXE, ['run', '--pure', '--format', 'json', '--agent', SLIM_ROUTER_AGENT_ID, '--model', `${MODEL_PROVIDER_ID}/${MODEL}`, '--title', 'Bitwig slim router stdio model probe', prompt], {
    cwd: resolve(scratch, 'project'), env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe']
  });
  child.stdout.on('data', chunk => {
    stdoutBytes += chunk.length;
    stdoutHash.update(chunk);
    if (stdoutBytes > 2 * 1024 * 1024) { failure ??= 'OPENCODE_OUTPUT_BOUND'; child?.kill(); return; }
    stdoutPending += chunk.toString('utf8');
    const lines = stdoutPending.split('\n');
    stdoutPending = lines.pop() ?? '';
    for (const line of lines) { try { consumeLine(line); } catch { parseFailed = true; child?.kill(); } }
  });
  child.stderr.on('data', chunk => { stderrBytes += chunk.length; stderrHash.update(chunk); });
  timer = setTimeout(() => { report.timedOut = true; child?.kill(); }, 180000);
  const exitCode = await new Promise((done, reject) => { child.once('error', reject); child.once('close', done); });
  report.processExitCode = exitCode;
  clearTimeout(timer);
  timer = null;
  if (stdoutPending) { try { consumeLine(stdoutPending); } catch { parseFailed = true; } }
  assert.equal(exitCode, 0, 'OPENCODE_MODEL_RUN_FAILED');
  assert.equal(report.timedOut, false, 'OPENCODE_MODEL_RUN_TIMED_OUT');
  assert.equal(parseFailed, false, 'OPENCODE_OUTPUT_PARSE_FAILED');
  assert.equal(failure, null, failure ?? 'OPENCODE_MODEL_OR_TOOL_FAILED');
  const expected = ['bitwig_catalog_search', 'bitwig_catalog_describe', 'bitwig_catalog_call'];
  assert.ok(expected.every(name => toolOrder.includes(name)), 'MODEL_DID_NOT_USE_ALL_ROUTER_STAGES');
  assert.ok(toolOrder.indexOf(expected[0]) < toolOrder.indexOf(expected[1]) && toolOrder.indexOf(expected[1]) < toolOrder.indexOf(expected[2]), 'MODEL_ROUTER_STAGE_ORDER_INVALID');
  assert.equal(report.mockBackendCalls, 1, 'EXPECTED_ONE_MOCK_READ');
  assert.equal(report.mockResult?.state, 'OFFLINE_MOCK_ONLY');
  report.routerToolNames = ['bitwig_catalog_groups', ...expected];
  report.modelToolOrder = toolOrder;
  status = 'ACTUAL_OPENCODE_FREE_CLOUD_MODEL_USED_LOCAL_STDIO_ROUTER_AND_DISPATCHED_ONE_READ_TO_MOCK';
} catch (error) {
  failure ??= error?.message && /^[A-Z0-9_:-]{1,120}$/.test(error.message) ? error.message : error?.name === 'AssertionError' ? 'PROBE_ASSERTION_FAILED' : 'OPENCODE_STDIO_MODEL_PROBE_FAILED';
} finally {
  if (timer) clearTimeout(timer);
  if (child && child.exitCode === null) child.kill();
  report.elapsedMs = Date.now() - startedAt;
  report.stdoutBytes = stdoutBytes;
  report.stdoutSha256 = stdoutHash.digest('hex');
  report.stderrBytes = stderrBytes;
  report.stderrSha256 = stderrHash.digest('hex');
  if (existsSync(scratch)) {
    try {
      const resolved = resolve(scratch);
      assert.ok(resolved.startsWith(tempRoot) && resolved.slice(tempRoot.length).startsWith('codex-opencode-slim-stdio-'));
      await rm(resolved, { recursive: true, force: false });
      report.transientScratchRemoved = !existsSync(resolved);
    } catch { failure ??= 'OWN_TEMP_SCRATCH_CLEANUP_UNCONFIRMED'; }
  } else report.transientScratchRemoved = true;
}

report.status = status;
report.failureCode = failure;
report.verified = status === 'ACTUAL_OPENCODE_FREE_CLOUD_MODEL_USED_LOCAL_STDIO_ROUTER_AND_DISPATCHED_ONE_READ_TO_MOCK' && failure === null && report.transientScratchRemoved;
report.nativeRequests = 0;
report.nativeAcceptanceVerified = false;
await mkdir(runDirectory, { recursive: true });
await writeFile(resolve(runDirectory, 'OPENCODE_STDIO_MODEL_CHOICE.json'), `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx' });
process.stdout.write(`${JSON.stringify({ status: report.status, verified: report.verified, opencodeVersion: report.opencodeVersion, model: report.model, modelMetadata: report.modelMetadata, mcpTransport: report.mcpTransport, modelToolOrder: report.modelToolOrder, mockBackendCalls: report.mockBackendCalls, mockResult: report.mockResult, nativeRequests: report.nativeRequests, nativeAcceptanceVerified: report.nativeAcceptanceVerified, transientScratchRemoved: report.transientScratchRemoved, failureCode: report.failureCode, runDirectory })}\n`);
if (!report.verified) process.exitCode = 1;
