import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, sep } from 'node:path';
import { spawn } from 'node:child_process';
import { decodeDomainResult } from './opencode-semantic-tool-proof.mjs';
import { createOpenCodeSlimStdioRouterConfig, SLIM_ROUTER_AGENT_ID } from '../src/opencode-slim-client-config.mjs';

const PROVIDER = 'opencode';
const MODEL = 'deepseek-v4.1-flash-free';
const MODEL_ID = PROVIDER + '/' + MODEL;
// This is a historical one-off probe. The repository already contains both
// a registry-only tool-choice pass and later provider errors for this model.
// A repeat requires an explicit OPENCODE_ALLOW_REPEAT_DEEPSEEK_FREE=1 override.
const OPENCODE_EXE = 'C:/Users/JeXTCy-Razer/AppData/Roaming/npm/node_modules/opencode-ai/bin/opencode.exe';
const ROOT = resolve(import.meta.dirname, '..');
const RUN_ROOT = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021/runs');
const RUN_ID = new Date().toISOString().replace(/[:.]/g, '-') + '-opencode-deepseek-flash-free-' + randomUUID().slice(0, 8);
const RUN_DIRECTORY = resolve(RUN_ROOT, RUN_ID);
const SCRATCH = resolve(tmpdir(), 'codex-opencode-own-free-' + randomUUID());
const TEMP_ROOT = resolve(tmpdir()) + sep;
assert.ok(SCRATCH.startsWith(TEMP_ROOT) && SCRATCH.slice(TEMP_ROOT.length).startsWith('codex-opencode-own-free-'));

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
  assert.notEqual(objectStart, -1, 'MODEL_METADATA_OBJECT_MISSING');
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
  throw new Error('MODEL_METADATA_JSON_INCOMPLETE');
}

function captureCommand(executable, args, env, cwd, maxBytes = 32 * 1024 * 1024) {
  return new Promise((resolveCapture, reject) => {
    const child = spawn(executable, args, { cwd, env, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
    let stdout = '';
    let bytes = 0;
    let bounded = true;
    child.stdout.on('data', chunk => {
      bytes += chunk.length;
      if (bytes > maxBytes) {
        bounded = false;
        child.kill();
        return;
      }
      stdout += chunk.toString('utf8');
    });
    child.once('error', reject);
    child.once('close', code => resolveCapture({ code, stdout, bytes, bounded }));
  });
}

async function readModelMetadata(env) {
  const captured = await captureCommand(OPENCODE_EXE, ['models', PROVIDER, '--verbose', '--pure'], env, ROOT);
  assert.equal(captured.code, 0, 'MODEL_METADATA_QUERY_FAILED');
  assert.equal(captured.bounded, true, 'MODEL_METADATA_OUTPUT_BOUND');
  const labelIndex = captured.stdout.indexOf(MODEL_ID);
  assert.notEqual(labelIndex, -1, 'MODEL_NOT_LISTED_BY_CURRENT_OPENCODE');
  const model = extractJsonObject(captured.stdout, labelIndex);
  assert.equal(model.id, MODEL, 'MODEL_ID_MISMATCH');
  assert.equal(model.providerID, PROVIDER, 'MODEL_PROVIDER_MISMATCH');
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
    active: model.status === 'active',
    toolCall: model.capabilities.toolcall,
    cost: { input: model.cost.input, output: model.cost.output },
    metadataSource: 'opencode models opencode --verbose --pure'
  };
}

async function processExit(child) {
  return new Promise((resolveExit, reject) => {
    child.once('error', reject);
    child.once('close', resolveExit);
  });
}

function normalizeToolInput(name, value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { available: false };
  if (name === 'bitwig_catalog_search') {
    return { available: typeof value.query === 'string', query: typeof value.query === 'string' ? value.query.slice(0, 120) : null };
  }
  if (name === 'bitwig_catalog_describe') {
    const names = Array.isArray(value.names) ? value.names.filter(item => typeof item === 'string').slice(0, 8) : [];
    return { available: Array.isArray(value.names), names };
  }
  if (name === 'bitwig_catalog_call') {
    const args = value.arguments;
    const argumentKeys = args && typeof args === 'object' && !Array.isArray(args) ? Object.keys(args).slice(0, 20) : null;
    return {
      available: typeof value.name === 'string' && argumentKeys !== null,
      originalName: typeof value.name === 'string' ? value.name.slice(0, 128) : null,
      argumentKeys
    };
  }
  return { available: Object.keys(value).length >= 0 };
}

const report = {
  timestamp: new Date().toISOString(),
  status: 'OPENCODE_OWN_FREE_MODEL_TOOL_CHOICE_NOT_VERIFIED',
  verified: false,
  classification: 'MODEL_RUN_INCOMPLETE',
  executionClass: null,
  opencodeVersion: null,
  model: MODEL_ID,
  modelMetadata: null,
  existingOpenCodeAuthListed: false,
  existingCredentialCopied: false,
  normalOpenCodeCLI: true,
  providerAllowlist: [PROVIDER],
  paidFallbackConfigured: false,
  mcpTransport: 'OpenCode local stdio MCP process',
  mcpDiscoveryVerified: false,
  routerToolNames: ['bitwig_catalog_groups', 'bitwig_catalog_search', 'bitwig_catalog_describe', 'bitwig_catalog_call'],
  modelToolOrder: [],
  modelToolInputs: [],
  mockBackendCalls: 0,
  processExitCode: null,
  mockResult: null,
  nativeRequests: 0,
  nativeAcceptanceVerified: false,
  globalConfigurationChanged: false,
  timedOut: false,
  stdoutBytes: 0,
  stdoutSha256: null,
  stderrBytes: 0,
  stderrSha256: null,
  transientScratchRemoved: false,
  failureCode: null
};

const startedAt = Date.now();
let failure = null;
let child;
let timer;
let stdoutPending = '';
let stdoutBytes = 0;
let stderrBytes = 0;
let parseFailed = false;
const stdoutHash = createHash('sha256');
const stderrHash = createHash('sha256');
const toolOrder = [];
const toolInputs = [];
const toolInputByCall = new Map();
const prompt = 'Use the Bitwig router. Search for "metronome settings" using bitwig-slim_bitwig_catalog_search. Then describe exactly ["bitwig_get_metronome_settings"] using bitwig-slim_bitwig_catalog_describe. Then call bitwig-slim_bitwig_catalog_call exactly once with name "bitwig_get_metronome_settings" and arguments {}. Do not call any other original tool. Report that the backend is offline mock only.';

function consumeLine(line) {
  if (!line.trim()) return;
  let event;
  try { event = JSON.parse(line); } catch { parseFailed = true; child?.kill(); return; }
  if (event?.type === 'error') { failure ??= 'OPENCODE_MODEL_EVENT_ERROR'; return; }
  if (event?.type !== 'tool_use' || event.part?.type !== 'tool') return;
  const tool = event.part.tool;
  if (typeof tool !== 'string' || !tool.startsWith('bitwig-slim_')) return;
  const name = tool.slice('bitwig-slim_'.length);
  const state = event.part.state;
  const callId = event.part.callID ?? event.part.id ?? name;
  const rawInput = state?.input ?? event.part.input;
  if (rawInput !== undefined) toolInputByCall.set(callId, { name, input: normalizeToolInput(name, rawInput) });
  const toolStatus = state?.status;
  if (toolStatus === 'error' || toolStatus === 'failed') { failure ??= 'OPENCODE_MCP_TOOL_FAILED'; return; }
  if (toolStatus !== 'completed') return;
  toolOrder.push(name);
  const observedInput = toolInputByCall.get(callId)?.input ?? { available: false };
  toolInputs.push({ name, ...observedInput });
  report.modelToolOrder = toolOrder.slice();
  report.modelToolInputs = toolInputs.slice();
  if (name !== 'bitwig_catalog_call') return;
  const result = decodeDomainResult(state?.output);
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
  await mkdir(RUN_DIRECTORY, { recursive: true });
  const compatibility = await readFile(resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021/OPENCODE_MODEL_COMPATIBILITY.md'), 'utf8');
  const modelEntry = compatibility.split(/\r?\n/).find(line => line.toLowerCase().includes(MODEL_ID));
  const existingAttempt = modelEntry && /MODEL_TOOL_CHOICE_PASS|MODEL_RUN_INCOMPLETE|BLOCKED_403|BLOCKED_404/.test(modelEntry);
  if (existingAttempt && process.env.OPENCODE_ALLOW_REPEAT_DEEPSEEK_FREE !== '1') {
    report.status = 'MODEL_RUN_SKIPPED_DUPLICATE_EVIDENCE';
    report.classification = 'MODEL_RUN_SKIPPED_DUPLICATE_EVIDENCE';
    throw new Error('MODEL_ALREADY_TESTED_NO_REPEAT');
  }
  for (const directory of ['project/.git', 'config/opencode', 'cache', 'state']) await mkdir(resolve(SCRATCH, directory), { recursive: true });

  const authList = await captureCommand(OPENCODE_EXE, ['auth', 'list', '--pure'], minimalWindowsEnvironment(), ROOT, 128 * 1024);
  report.existingOpenCodeAuthListed = authList.code === 0 && /\bopencode\b/i.test(authList.stdout);
  assert.equal(report.existingOpenCodeAuthListed, true, 'EXISTING_OPENCODE_PROVIDER_AUTH_MISSING');

  const modelEnv = minimalWindowsEnvironment();
  const modelMeta = await readModelMetadata(modelEnv);
  assert.ok(Number.isSafeInteger(modelMeta.context) && modelMeta.context >= 8192, 'MODEL_CONTEXT_METADATA_MISSING');
  report.modelMetadata = modelMeta;

  const contextLimit = Math.min(modelMeta.context, 16384);
  const routerCommand = [process.execPath, resolve(ROOT, 'scripts/run-opencode-slim-router-stdio.mjs'), '--binding', resolve(ROOT, 'checks/opencode-slim-stdio-fixture.mjs')];
  const config = createOpenCodeSlimStdioRouterConfig({
    command: routerCommand,
    cwd: ROOT,
    model: MODEL,
    contextLimit,
    outputLimit: 512,
    providerId: PROVIDER,
    providerBaseURL: undefined,
    modelOptions: {}
  });
  await writeFile(resolve(SCRATCH, 'config/opencode/opencode.json'), JSON.stringify(config, null, 2) + '\n', { flag: 'wx' });

  const env = minimalWindowsEnvironment();
  for (const key of Object.keys(env)) if (/OPENCODE_CONFIG|TOKEN|API.?KEY|SECRET|PASSWORD|CREDENTIAL|^(HTTP_PROXY|HTTPS_PROXY|ALL_PROXY|NODE_USE_ENV_PROXY)$/i.test(key)) delete env[key];
  env.NO_PROXY = '127.0.0.1,localhost';
  env.XDG_CONFIG_HOME = resolve(SCRATCH, 'config');
  env.XDG_CACHE_HOME = resolve(SCRATCH, 'cache');
  env.XDG_STATE_HOME = resolve(SCRATCH, 'state');
  env.OPENCODE_CONFIG_CONTENT = JSON.stringify(config);
  env.OPENCODE_DISABLE_TELEMETRY = 'true';

  const version = await captureCommand(OPENCODE_EXE, ['--version'], env, resolve(SCRATCH, 'project'), 1024);
  assert.equal(version.code, 0, 'OPENCODE_VERSION_QUERY_FAILED');
  report.opencodeVersion = version.stdout.trim().slice(0, 80);
  assert.match(report.opencodeVersion, /^1\.18\.32(?:\s|$)/, 'OPENCODE_VERSION_CHANGED');

  const discovery = await captureCommand(OPENCODE_EXE, ['--pure', 'mcp', 'list'], env, resolve(SCRATCH, 'project'), 256 * 1024);
  assert.equal(discovery.code, 0, 'OPENCODE_MCP_DISCOVERY_FAILED');
  report.mcpDiscoveryVerified = /bitwig-slim/i.test(discovery.stdout) && /connected/i.test(discovery.stdout);
  assert.equal(report.mcpDiscoveryVerified, true, 'OPENCODE_ROUTER_NOT_CONNECTED');

  child = spawn(OPENCODE_EXE, ['run', '--pure', '--format', 'json', '--agent', SLIM_ROUTER_AGENT_ID, '--model', MODEL_ID, '--title', 'Bitwig offline router DeepSeek Flash Free probe', prompt], {
    cwd: resolve(SCRATCH, 'project'), env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe']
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
  const exitCode = await processExit(child);
  report.processExitCode = exitCode;
  clearTimeout(timer);
  timer = null;
  if (stdoutPending) { try { consumeLine(stdoutPending); } catch { parseFailed = true; } }
  assert.equal(exitCode, 0, 'OPENCODE_MODEL_RUN_FAILED');
  assert.equal(report.timedOut, false, 'OPENCODE_MODEL_RUN_TIMED_OUT');
  assert.equal(parseFailed, false, 'OPENCODE_OUTPUT_PARSE_FAILED');
  assert.equal(failure, null, failure ?? 'OPENCODE_MODEL_OR_TOOL_FAILED');

  const expected = ['bitwig_catalog_search', 'bitwig_catalog_describe', 'bitwig_catalog_call'];
  assert.ok(toolOrder.every(name => name === 'bitwig_catalog_groups' || expected.includes(name)), 'MODEL_USED_UNEXPECTED_ROUTER_TOOL');
  const requiredOrder = toolOrder.filter(name => expected.includes(name));
  assert.deepEqual(requiredOrder, expected, 'MODEL_ROUTER_STAGE_ORDER_OR_COUNT_INVALID');
  assert.equal(toolInputs.length, expected.length, 'MODEL_TOOL_INPUTS_INCOMPLETE');
  const searchInput = toolInputs[0];
  const describeInput = toolInputs[1];
  const callInput = toolInputs[2];
  assert.equal(searchInput.name, expected[0]);
  assert.equal(searchInput.available, true, 'MODEL_SEARCH_INPUT_NOT_OBSERVED');
  assert.match(searchInput.query, /metronome/i, 'MODEL_SEARCH_QUERY_INVALID');
  assert.equal(describeInput.name, expected[1]);
  assert.deepEqual(describeInput.names, ['bitwig_get_metronome_settings'], 'MODEL_DESCRIBE_TARGET_INVALID');
  assert.equal(callInput.name, expected[2]);
  assert.equal(callInput.originalName, 'bitwig_get_metronome_settings', 'MODEL_ORIGINAL_TOOL_NAME_INVALID');
  assert.equal(callInput.available, true, 'MODEL_CALL_INPUT_NOT_OBSERVED');
  assert.deepEqual(callInput.argumentKeys, [], 'MODEL_ORIGINAL_ARGUMENTS_NOT_EMPTY');
  assert.equal(report.mockBackendCalls, 1, 'EXPECTED_ONE_MOCK_READ');
  assert.equal(report.mockResult?.state, 'OFFLINE_MOCK_ONLY');
  report.modelToolOrder = toolOrder;
  report.modelToolInputs = toolInputs;
  report.classification = 'MODEL_TOOL_CHOICE_PASS';
  report.executionClass = 'MODEL_TOOL_CHOICE_PASS_WITH_MOCK_BACKEND_ONLY';
  report.status = 'ACTUAL_OPENCODE_OWN_FREE_MODEL_USED_LOCAL_STDIO_ROUTER_AND_DISPATCHED_ONE_READ_TO_MOCK';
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
  if (existsSync(SCRATCH)) {
    try {
      const resolved = resolve(SCRATCH);
      assert.ok(resolved.startsWith(TEMP_ROOT) && resolved.slice(TEMP_ROOT.length).startsWith('codex-opencode-own-free-'));
      await rm(resolved, { recursive: true, force: false });
      report.transientScratchRemoved = !existsSync(resolved);
    } catch { failure ??= 'OWN_TEMP_SCRATCH_CLEANUP_UNCONFIRMED'; }
  } else report.transientScratchRemoved = true;
}

report.failureCode = failure;
report.verified = report.status === 'ACTUAL_OPENCODE_OWN_FREE_MODEL_USED_LOCAL_STDIO_ROUTER_AND_DISPATCHED_ONE_READ_TO_MOCK' && failure === null && report.transientScratchRemoved;
report.nativeRequests = 0;
report.nativeAcceptanceVerified = false;
await writeFile(resolve(RUN_DIRECTORY, 'OPENCODE_OWN_FREE_MODEL_TOOL_CHOICE.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
process.stdout.write(JSON.stringify({ status: report.status, verified: report.verified, opencodeVersion: report.opencodeVersion, model: report.model, modelMetadata: report.modelMetadata, existingOpenCodeAuthListed: report.existingOpenCodeAuthListed, mcpDiscoveryVerified: report.mcpDiscoveryVerified, modelToolOrder: report.modelToolOrder, modelToolInputs: report.modelToolInputs, mockBackendCalls: report.mockBackendCalls, mockResult: report.mockResult, nativeRequests: report.nativeRequests, transientScratchRemoved: report.transientScratchRemoved, failureCode: report.failureCode, runDirectory: RUN_DIRECTORY }) + '\n');
if (!report.verified) process.exitCode = 1;
