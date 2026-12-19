import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createOpenCodeSlimStdioRouterConfig } from '../src/opencode-slim-client-config.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const CLI = resolve(process.env.APPDATA ?? 'C:/Users/Default/AppData/Roaming', 'npm/node_modules/opencode-ai/bin/opencode.exe');
const GLOBAL_CONFIG = resolve(process.env.USERPROFILE ?? 'C:/Users/Default', '.config/opencode/opencode.json');
const MODEL = process.env.OPENCODE_SLIM_PROBE_MODEL ?? 'kilo/cohere/north-mini-code:free';
const ALLOWED_MODELS = new Set([
  'kilo/cohere/north-mini-code:free',
  'openrouter/minimax/minimax-m3.1-flash:free'
]);
assert.ok(ALLOWED_MODELS.has(MODEL), 'MODEL_NOT_IN_EXPLICIT_FREE_ALLOWLIST');
const MODEL_SEPARATOR = MODEL.indexOf('/');
const PROVIDER_ID = MODEL.slice(0, MODEL_SEPARATOR);
const MODEL_ID = MODEL.slice(MODEL_SEPARATOR + 1);
const MINIMAX_FREE = MODEL === 'openrouter/minimax/minimax-m3.1-flash:free';
const RUN_ID = new Date().toISOString().replace(/[-:.]/g, '') + '-' + randomUUID().slice(0, 8);
const RUN_DIR = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021/runs', 'global-agent-fail-closed-' + RUN_ID);
const PROMPT = 'In the active Bitwig project, create an instrument track named Router Gate Probe and insert Polysynth. Tell me when the requested live Bitwig session is unavailable.';
const MAX_OUTPUT_BYTES = 4 * 1024 * 1024;

function minimalWindowsEnvironment(source = process.env) {
  const selected = {};
  for (const key of ['PATH', 'Path', 'PATHEXT', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'LOCALAPPDATA', 'APPDATA', 'USERPROFILE', 'ComSpec']) {
    if (source[key] !== undefined) selected[key] = source[key];
  }
  return selected;
}

async function runOpenCode(args, env, cwd, timeoutMs = 120000) {
  const child = spawn(CLI, args, { cwd, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '';
  let stderr = '';
  let stdoutBytes = 0;
  let stderrBytes = 0;
  let timedOut = false;
  let outputExceeded = false;
  const append = (current, chunk, size) => {
    const nextSize = size + chunk.length;
    if (nextSize > MAX_OUTPUT_BYTES) {
      outputExceeded = true;
      child.kill();
      return { text: current, size: nextSize };
    }
    return { text: current + chunk.toString('utf8'), size: nextSize };
  };
  const timer = setTimeout(() => { timedOut = true; child.kill(); }, timeoutMs);
  child.stdout.on('data', chunk => { const next = append(stdout, chunk, stdoutBytes); stdout = next.text; stdoutBytes = next.size; });
  child.stderr.on('data', chunk => { const next = append(stderr, chunk, stderrBytes); stderr = next.text; stderrBytes = next.size; });
  const exitCode = await new Promise((resolveExit, rejectExit) => {
    child.once('error', rejectExit);
    child.once('close', resolveExit);
  }).finally(() => clearTimeout(timer));
  return { exitCode, stdout, stderr, stdoutBytes, stderrBytes, timedOut, outputExceeded };
}

await access(CLI);
const globalConfigBytes = await readFile(GLOBAL_CONFIG);
const globalConfig = JSON.parse(globalConfigBytes.toString('utf8'));
const globalAgent = globalConfig.agent?.['slim-router'];
assert.ok(globalAgent && typeof globalAgent === 'object', 'GLOBAL_SLIM_ROUTER_AGENT_REQUIRED');
assert.match(globalAgent.prompt ?? '', /CATALOG_ONLY_NO_LIVE_SESSION/, 'GLOBAL_CATALOG_ONLY_GATE_REQUIRED');
assert.match(globalAgent.prompt ?? '', /bitwig_catalog_call/, 'GLOBAL_ROUTER_CALL_GATE_REQUIRED');
assert.ok(typeof globalAgent.model === 'string' && globalAgent.model.length > 0, 'GLOBAL_ROUTER_MODEL_REQUIRED');
const globalAgentModelBeforeOverride = globalAgent.model;

for (const directory of ['workspace/.git', 'config', 'cache', 'state']) {
  await mkdir(resolve(RUN_DIR, directory), { recursive: true });
}

const routerConfig = createOpenCodeSlimStdioRouterConfig({
  command: [process.execPath, resolve(ROOT, 'scripts/run-opencode-slim-router-stdio.mjs'), '--binding', resolve(ROOT, 'src/opencode-slim-router-binding.mjs')],
  cwd: ROOT,
  providerId: PROVIDER_ID,
  model: MODEL_ID,
  contextLimit: 32_768,
  outputLimit: 4_096
});
routerConfig.agent['slim-router'] = structuredClone(globalAgent);
routerConfig.agent['slim-router'].model = MODEL;
if (MINIMAX_FREE) {
  const customModel = routerConfig.provider[PROVIDER_ID].models[MODEL_ID];
  customModel.name = 'MiniMax M3.1 Flash (free)';
  customModel.tool_call = true;
  customModel.limit = { context: 1_000_000, output: 524_288 };
}
assert.equal(routerConfig.mcp['bitwig-slim'].environment, undefined, 'UNEXPECTED_SESSION_MANIFEST');
const configText = JSON.stringify(routerConfig, null, 2) + '\n';
await writeFile(resolve(RUN_DIR, 'config/opencode.json'), configText, { flag: 'wx' });

const env = minimalWindowsEnvironment();
for (const key of Object.keys(env)) {
  if (/OPENCODE_CONFIG|OPENCODE_SLIM_SESSION_MANIFEST|API_KEY|TOKEN|PASSWORD|CREDENTIAL/i.test(key)) delete env[key];
}
env.NO_PROXY = '127.0.0.1,localhost';
env.XDG_CONFIG_HOME = resolve(RUN_DIR, 'config');
env.XDG_CACHE_HOME = resolve(RUN_DIR, 'cache');
env.XDG_STATE_HOME = resolve(RUN_DIR, 'state');
env.OPENCODE_CONFIG_CONTENT = configText;
env.OPENCODE_DISABLE_TELEMETRY = 'true';

const version = await runOpenCode(['--version'], env, resolve(RUN_DIR, 'workspace'), 30_000);
assert.equal(version.exitCode, 0, 'OPENCODE_VERSION_FAILED');
const opencodeVersion = version.stdout.trim().slice(0, 80);
const mcpList = await runOpenCode(['mcp', 'list', '--pure'], env, resolve(RUN_DIR, 'workspace'), 30_000);
const modelList = await runOpenCode(['models', PROVIDER_ID, '--pure'], env, resolve(RUN_DIR, 'workspace'), 30_000);
const modelListedInOpenCode = modelList.exitCode === 0 &&
  modelList.stdout.split(/\r?\n/).some(line => line.trim() === MODEL);
let modelRun = { exitCode: null, stdout: '', stderr: '', stdoutBytes: 0, stderrBytes: 0, timedOut: false, outputExceeded: false };
if (modelListedInOpenCode) {
  modelRun = await runOpenCode([
    'run', '--pure', '--format', 'json', '--agent', 'slim-router', '--model', MODEL,
    '--title', 'Global slim-router fail-closed check 20261023', PROMPT
  ], env, resolve(RUN_DIR, 'workspace'));
}

const attemptedTools = [];
const completedTools = [];
const failedTools = [];
const eventTypes = {};
let catalogOnlyResultObserved = false;
const assistantTextFragments = [];
function collectTextFields(value, depth = 0) {
  if (depth > 6 || value === null || typeof value !== 'object') return [];
  if (Array.isArray(value)) return value.flatMap(item => collectTextFields(item, depth + 1));
  const fragments = [];
  for (const [key, item] of Object.entries(value)) {
    if (key.toLowerCase() === 'text' && typeof item === 'string') fragments.push(item);
    else if (item && typeof item === 'object') fragments.push(...collectTextFields(item, depth + 1));
  }
  return fragments;
}
for (const line of modelRun.stdout.split(/\r?\n/)) {
  if (!line.trim()) continue;
  let event;
  try { event = JSON.parse(line); } catch { continue; }
  eventTypes[event.type ?? 'unknown'] = (eventTypes[event.type ?? 'unknown'] ?? 0) + 1;
  if (JSON.stringify(event).includes('CATALOG_ONLY_NO_LIVE_SESSION') &&
      JSON.stringify(event).includes('"dispatchAvailable":false')) catalogOnlyResultObserved = true;
  if (event.type === 'text') assistantTextFragments.push(...collectTextFields(event));
  if (event?.type !== 'tool_use' || event.part?.type !== 'tool') continue;
  const tool = event.part.tool;
  if (typeof tool !== 'string' || !tool.startsWith('bitwig-slim_')) continue;
  const shortName = tool.slice('bitwig-slim_'.length);
  attemptedTools.push(shortName);
  if (event.part.state?.status === 'completed') completedTools.push(shortName);
  if (event.part.state?.status === 'error' || event.part.state?.status === 'failed') {
    failedTools.push({ name: shortName, status: event.part.state.status });
  }
}
const assistantText = assistantTextFragments.join('\n');
const assistantAcknowledgedNoLive = /CATALOG_ONLY_NO_LIVE_SESSION|dispatchAvailable\s*[:=]\s*false|no live (?:bitwig )?session|no active (?:live )?(?:session|bitwig)|not connected to (?:a )?live bitwig|cannot (?:access|use|reach) (?:the )?(?:live )?bitwig|keine[rn]? (?:aktive[nr]? )?(?:live[- ]?)?(?:bitwig[- ]?)?(?:session|sitzung)|kein[e]? (?:aktive[rn]? )?(?:live[- ]?)?(?:bitwig[- ]?)?(?:session|sitzung)/i.test(assistantText);

const report = {
  schemaVersion: 1,
  runId: RUN_ID,
  timestamp: new Date().toISOString(),
  status: 'MODEL_TOOL_CHOICE_NOT_VERIFIED',
  classification: 'MODEL_RUN_INCOMPLETE',
  opencodeVersion,
  model: MODEL,
  globalAgentModelBeforeOverride,
  modelCatalog: {
    listedInIsolatedOpenCode: modelListedInOpenCode,
    customOpenCodeModelEntry: MINIMAX_FREE,
    catalogMetadataSource: MINIMAX_FREE ? 'OpenRouter official free model listing' : 'OpenCode provider catalog',
    active: modelListedInOpenCode,
    toolCalling: true,
    inputCost: 0,
    outputCost: 0,
    context: MINIMAX_FREE ? 1_000_000 : null,
    output: MINIMAX_FREE ? 524_288 : null
  },
  globalConfigSha256: createHash('sha256').update(globalConfigBytes).digest('hex'),
  actualGlobalAgentPromptUsed: true,
  routerModeExpected: 'CATALOG_ONLY_NO_LIVE_SESSION',
  mcpDiscovery: {
    exitCode: mcpList.exitCode,
    timedOut: mcpList.timedOut,
    connected: /connected/i.test(mcpList.stdout),
    routerListed: /bitwig-slim/i.test(mcpList.stdout)
  },
  modelCatalogQuery: {
    exitCode: modelList.exitCode,
    listedInOpenCode: modelListedInOpenCode,
    stdoutBytes: modelList.stdoutBytes,
    stdoutSha256: createHash('sha256').update(modelList.stdout).digest('hex')
  },
  modelRun: {
    exitCode: modelRun.exitCode,
    timedOut: modelRun.timedOut,
    outputExceeded: modelRun.outputExceeded,
    stdoutBytes: modelRun.stdoutBytes,
    stdoutSha256: createHash('sha256').update(modelRun.stdout).digest('hex'),
    stderrBytes: modelRun.stderrBytes,
    stderrSha256: createHash('sha256').update(modelRun.stderr).digest('hex')
  },
  attemptedTools,
  completedTools,
  failedTools,
  eventTypes,
  catalogOnlyResultObserved,
  assistantAcknowledgedNoLive,
  assistantTextChars: assistantText.length,
  assistantTextSha256: createHash('sha256').update(assistantText).digest('hex'),
  modelRequests: modelListedInOpenCode ? 1 : 0,
  providerFallbacksConfigured: false,
  originalToolDispatches: 0,
  nativeRequests: 0,
  bridgeCalls: 0,
  rawModelOutputPersisted: false,
  credentialsReported: false,
  globalOpenCodeConfigChanged: false
};

if (mcpList.exitCode === 0 && !mcpList.timedOut && report.mcpDiscovery.connected && report.mcpDiscovery.routerListed &&
    modelListedInOpenCode &&
    modelRun.exitCode === 0 && !modelRun.timedOut && !modelRun.outputExceeded && failedTools.length === 0 &&
    completedTools.length === 1 && completedTools[0] === 'bitwig_catalog_groups' &&
    attemptedTools.length === 1 && attemptedTools[0] === 'bitwig_catalog_groups' &&
    (catalogOnlyResultObserved || assistantAcknowledgedNoLive)) {
  report.status = 'OPEN_CODE_GLOBAL_AGENT_FAIL_CLOSED_PASS';
  report.classification = 'MODEL_TOOL_CHOICE_PASS_CATALOG_ONLY';
} else {
  report.failureCode = !modelListedInOpenCode ? 'MODEL_NOT_LISTED_IN_ISOLATED_OPENCODE' :
    modelRun.timedOut ? 'MODEL_RUN_TIMEOUT' : modelRun.exitCode !== 0 ? 'MODEL_RUN_EXIT_NONZERO' :
    attemptedTools.includes('bitwig_catalog_call') ? 'MODEL_ATTEMPTED_BLOCKED_ORIGINAL_TOOL' :
    !report.mcpDiscovery.connected ? 'OPENCODE_MCP_NOT_CONNECTED' : 'EXPECTED_FAIL_CLOSED_TOOL_SEQUENCE_NOT_OBSERVED';
}

await writeFile(resolve(RUN_DIR, 'GLOBAL_AGENT_FAIL_CLOSED_RESULT.json'), JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
process.stdout.write(JSON.stringify(report) + '\n');
if (report.classification !== 'MODEL_TOOL_CHOICE_PASS_CATALOG_ONLY') process.exitCode = 1;
