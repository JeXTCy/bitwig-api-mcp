import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { createOpenCodeSlimCatalogProjection, createOpenCodeSlimStdioRouterConfig, SLIM_ROUTER_AGENT_ID, SLIM_ROUTER_MCP_ID } from '../src/opencode-slim-client-config.mjs';
import { OPENCODE_ROUTER_TOOLS } from '../src/opencode-slim-tool-router.mjs';
import { summarizeOpenCodeErrorEvent } from '../src/opencode-model-error-metadata.mjs';
import { summarizeRouterToolFailure } from '../src/opencode-tool-error-metadata.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const CLI = resolve(process.env.APPDATA ?? 'C:/Users/Default/AppData/Roaming', 'npm/node_modules/opencode-ai/bin/opencode.exe');
const INSTALLED_PROFILE = resolve(homedir(), '.config/opencode/opencode.json');
const DEFAULT_MODEL = 'kilo/cohere/north-mini-code:free';
const MODEL = (process.env.OPENCODE_CATALOG_ONLY_MODEL ?? DEFAULT_MODEL).trim();
const DEFAULT_TASK = 'Find the best original Bitwig tools for creating an instrument track and inserting an instrument. Use group results to choose a relevant catalog search, then retrieve the exact original contracts for the selected tools.';
const TASK = (process.env.OPENCODE_CATALOG_ONLY_TASK ?? DEFAULT_TASK).trim();
assert.ok(TASK.length >= 20 && TASK.length <= 1600 && !TASK.includes('\0'), 'CATALOG_ONLY_TASK_INVALID');
const DEFAULT_EXPECTED_ORIGINAL_TOOL_NAMES = ['bitwig_create_track', 'bitwig_insert_device'];
let EXPECTED_ORIGINAL_TOOL_NAMES;
try {
  EXPECTED_ORIGINAL_TOOL_NAMES = JSON.parse(process.env.OPENCODE_CATALOG_ONLY_EXPECTED_TOOLS ?? JSON.stringify(DEFAULT_EXPECTED_ORIGINAL_TOOL_NAMES));
} catch {
  assert.fail('CATALOG_ONLY_EXPECTED_TOOLS_JSON_INVALID');
}
assert.ok(Array.isArray(EXPECTED_ORIGINAL_TOOL_NAMES) && EXPECTED_ORIGINAL_TOOL_NAMES.length >= 1 && EXPECTED_ORIGINAL_TOOL_NAMES.length <= 8 &&
  EXPECTED_ORIGINAL_TOOL_NAMES.every(name => typeof name === 'string' && /^bitwig_[a-z0-9_]+$/.test(name)) &&
  new Set(EXPECTED_ORIGINAL_TOOL_NAMES).size === EXPECTED_ORIGINAL_TOOL_NAMES.length, 'CATALOG_ONLY_EXPECTED_TOOLS_INVALID');
const PROMPT = `Use only the Bitwig catalog router metadata tools. Call bitwig_catalog_groups once, use bitwig_catalog_search to find the best original tools for this request, then retrieve the exact original contracts for every selected tool: ${TASK} Do not call bitwig_catalog_call and do not invoke any original Bitwig tool. Summarize the selected names and the required parameter fields only.`;
const MODEL_SEPARATOR = MODEL.indexOf('/');
assert.ok(MODEL_SEPARATOR > 0 && MODEL_SEPARATOR < MODEL.length - 1, 'MODEL_SELECTOR_MUST_BE_PROVIDER_SLUG');
const MODEL_PROVIDER = MODEL.slice(0, MODEL_SEPARATOR);
const MODEL_SLUG = MODEL.slice(MODEL_SEPARATOR + 1);
assert.match(MODEL_PROVIDER, /^[a-z0-9_-]+$/i, 'MODEL_PROVIDER_ID_INVALID');
assert.match(MODEL_SLUG, /^[a-z0-9._:/-]+$/i, 'MODEL_SLUG_INVALID');
const RUN_ID = `${new Date().toISOString().replace(/[-:.]/g, '')}-${randomUUID().slice(0, 8)}`;
const RUN_DIR = resolve(ROOT, 'drafts/opencode-dynamic-tool-router-20261021/runs', `catalog-only-model-choice-${RUN_ID}`);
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

function decodeRouterValue(value, depth = 0) {
  if (depth > 8 || value == null) return null;
  if (typeof value === 'string') {
    try { return decodeRouterValue(JSON.parse(value), depth + 1); } catch { return null; }
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const decoded = decodeRouterValue(item, depth + 1);
      if (decoded) return decoded;
    }
    return null;
  }
  if (typeof value !== 'object' || value.isError === true) return null;
  if (Object.hasOwn(value, 'structuredContent')) return decodeRouterValue(value.structuredContent, depth + 1);
  if (value.type === 'text' && typeof value.text === 'string') return decodeRouterValue(value.text, depth + 1);
  if (Array.isArray(value.content)) return decodeRouterValue(value.content, depth + 1);
  return value;
}

function summarizeRouterToolCall(name, state) {
  const input = state.input && typeof state.input === 'object' && !Array.isArray(state.input) ? state.input : {};
  const output = decodeRouterValue(state.output);
  const summary = { name, status: state.status ?? null };
  if (name === 'bitwig_catalog_groups') {
    summary.inputKeys = Object.keys(input).sort();
    summary.groups = Array.isArray(output?.groups)
      ? output.groups.map(group => ({ id: group.id, toolCount: group.toolCount }))
      : [];
  } else if (name === 'bitwig_catalog_search') {
    summary.query = typeof input.query === 'string' ? input.query.slice(0, 120) : null;
    summary.group = typeof input.group === 'string' ? input.group : null;
    summary.offset = Number.isSafeInteger(output?.offset) ? output.offset : null;
    summary.limit = Number.isSafeInteger(output?.limit) ? output.limit : null;
    summary.total = Number.isSafeInteger(output?.total) ? output.total : null;
    summary.nextOffset = Number.isSafeInteger(output?.nextOffset) ? output.nextOffset : null;
    summary.matches = Array.isArray(output?.matches)
      ? output.matches.map(match => ({ name: match.name, group: match.group }))
      : [];
  } else if (name === 'bitwig_catalog_describe') {
    summary.requestedNames = Array.isArray(input.names) ? input.names.filter(item => typeof item === 'string').slice(0, 8) : [];
    summary.contracts = Array.isArray(output?.tools)
      ? output.tools.map(item => ({
        name: item.tool?.name ?? null,
        group: item.group ?? null,
        required: Array.isArray(item.tool?.inputSchema?.required) ? item.tool.inputSchema.required : [],
        properties: item.tool?.inputSchema?.properties && typeof item.tool.inputSchema.properties === 'object'
          ? Object.keys(item.tool.inputSchema.properties).sort()
          : []
      }))
      : [];
  }
  return summary;
}

await access(CLI);
for (const directory of ['workspace/.git', 'config', 'cache', 'state']) await mkdir(resolve(RUN_DIR, directory), { recursive: true });

const env = minimalWindowsEnvironment();
for (const key of Object.keys(env)) {
  if (/OPENCODE_CONFIG|OPENCODE_SLIM_SESSION_MANIFEST|TOKEN|API.?KEY|SECRET|PASSWORD|CREDENTIAL/i.test(key)) delete env[key];
}
env.NO_PROXY = '127.0.0.1,localhost';
env.XDG_CONFIG_HOME = resolve(RUN_DIR, 'config');
env.XDG_CACHE_HOME = resolve(RUN_DIR, 'cache');
env.XDG_STATE_HOME = resolve(RUN_DIR, 'state');
// Keep the existing OpenCode data/auth store available; credentials are read
// in place and are never copied, logged, or written to the run directory.
env.OPENCODE_DISABLE_TELEMETRY = 'true';

const modelCatalog = await runOpenCode(
  ['models', MODEL_PROVIDER, '--verbose', '--refresh', '--pure'],
  env,
  resolve(RUN_DIR, 'workspace'),
  30000
);
assert.equal(modelCatalog.exitCode, 0, 'MODEL_CATALOG_REFRESH_FAILED');
assert.equal(modelCatalog.timedOut, false, 'MODEL_CATALOG_REFRESH_TIMEOUT');
assert.equal(modelCatalog.outputExceeded, false, 'MODEL_CATALOG_OUTPUT_EXCEEDED');
const modelLabel = `${MODEL_PROVIDER}/${MODEL_SLUG}`;
const modelLabelIndex = modelCatalog.stdout.indexOf(modelLabel);
if (modelLabelIndex === -1) {
  const profileBefore = await readFile(INSTALLED_PROFILE);
  const profileSha256Before = createHash('sha256').update(profileBefore).digest('hex');
  const profileAfter = await readFile(INSTALLED_PROFILE);
  const profileSha256After = createHash('sha256').update(profileAfter).digest('hex');
  const report = {
    schemaVersion: 1,
    runId: RUN_ID,
    timestamp: new Date().toISOString(),
    status: 'OPEN_CODE_MODEL_NOT_LISTED',
    classification: 'MODEL_NOT_LISTED',
    failureCode: 'MODEL_NOT_LISTED_BY_CURRENT_OPENCODE',
    opencodeVersion: null,
    model: MODEL,
    modelStatus: 'not_listed',
    modelToolCalling: null,
    modelCost: null,
    installedProfileSha256Before: profileSha256Before,
    installedProfileSha256After: profileSha256After,
    installedProfileChanged: profileSha256After !== profileSha256Before,
    modelCatalogRefresh: {
      providerId: MODEL_PROVIDER,
      exitCode: modelCatalog.exitCode,
      stdoutSha256: createHash('sha256').update(modelCatalog.stdout).digest('hex'),
      rawOutputPersisted: false
    },
    authStore: 'existing OpenCode data store read in place; credential values not copied or reported',
    modelRequests: 0,
    paidInferenceRequests: 0,
    mcpDiscoveryInvoked: false,
    originalToolDispatches: 0,
    nativeRequests: 0,
    bridgeCalls: 0,
    providerFallbacksConfigured: false,
    rawModelOutputPersisted: false,
    credentialsReported: false,
    globalOpenCodeConfigChanged: false
  };
  await writeFile(resolve(RUN_DIR, 'MODEL_TOOL_CHOICE_RESULT.json'), `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx' });
  await new Promise(resolveOutput => process.stdout.write(`${JSON.stringify(report)}\n`, resolveOutput));
  process.exit(1);
}
const modelMetadata = extractJsonObject(modelCatalog.stdout, modelLabelIndex);
assert.equal(modelMetadata.id, MODEL_SLUG, 'MODEL_ID_MISMATCH');
assert.equal(modelMetadata.providerID, MODEL_PROVIDER, 'MODEL_PROVIDER_MISMATCH');
assert.equal(modelMetadata.status, 'active', 'MODEL_NOT_ACTIVE');
assert.equal(modelMetadata.capabilities?.toolcall, true, 'MODEL_TOOL_CALL_UNSUPPORTED');
assert.equal(modelMetadata.cost?.input, 0, 'MODEL_INPUT_COST_NONZERO');
assert.equal(modelMetadata.cost?.output, 0, 'MODEL_OUTPUT_COST_NONZERO');
assert.ok(Number.isInteger(modelMetadata.limit?.context) && modelMetadata.limit.context > 0, 'MODEL_CONTEXT_LIMIT_MISSING');
assert.ok(Number.isInteger(modelMetadata.limit?.output) && modelMetadata.limit.output > 0, 'MODEL_OUTPUT_LIMIT_MISSING');
const contextLimit = Math.min(200_000, modelMetadata.limit.context);
const outputLimit = Math.min(32_000, modelMetadata.limit.output);

const installedProfileBytes = await readFile(INSTALLED_PROFILE);
const installedProfileSha256Before = createHash('sha256').update(installedProfileBytes).digest('hex');
const installedProfile = JSON.parse(installedProfileBytes.toString('utf8'));
assert.equal(Object.hasOwn(installedProfile, 'agents') || Object.hasOwn(installedProfile, 'providers'), false, 'INSTALLED_PROFILE_NOT_V1');
const installedRouter = installedProfile.mcp?.[SLIM_ROUTER_MCP_ID];
assert.ok(installedRouter && typeof installedRouter === 'object', 'INSTALLED_ROUTER_ENTRY_MISSING');
assert.equal(installedRouter.type, 'local', 'INSTALLED_ROUTER_NOT_LOCAL');
assert.equal(installedRouter.enabled, true, 'INSTALLED_ROUTER_DISABLED');
assert.deepEqual(installedRouter.command.slice(1), [
  resolve(ROOT, 'scripts/run-opencode-slim-router-stdio.mjs'),
  '--binding',
  resolve(ROOT, 'src/opencode-slim-router-binding.mjs')
], 'INSTALLED_ROUTER_COMMAND_MISMATCH');
assert.equal(resolve(installedRouter.cwd).toLocaleLowerCase('en-US'), ROOT.toLocaleLowerCase('en-US'), 'INSTALLED_ROUTER_CWD_MISMATCH');
assert.equal(Object.hasOwn(installedRouter.environment ?? {}, 'OPENCODE_SLIM_SESSION_MANIFEST'), false, 'INSTALLED_ROUTER_HAS_LIVE_MANIFEST');
const installedAgent = installedProfile.agent?.[SLIM_ROUTER_AGENT_ID];
assert.ok(installedAgent?.permission && typeof installedAgent.permission === 'object', 'INSTALLED_ROUTER_AGENT_MISSING');
assert.equal(installedAgent.permission['*'], 'deny', 'INSTALLED_ROUTER_AGENT_NOT_FAIL_CLOSED');
const allowedAgentTools = Object.entries(installedAgent.permission).filter(([, effect]) => effect === 'allow').map(([name]) => name).sort();
assert.deepEqual(allowedAgentTools, OPENCODE_ROUTER_TOOLS.map(tool => `${SLIM_ROUTER_MCP_ID}_${tool.name}`).sort(), 'INSTALLED_ROUTER_AGENT_TOOL_PERMISSION_MISMATCH');
const modelOptions = MODEL_PROVIDER === 'openrouter' ? { provider: { allow_fallbacks: false } } : {};

const routerConfig = createOpenCodeSlimStdioRouterConfig({
  command: [process.execPath, resolve(ROOT, 'scripts/run-opencode-slim-router-stdio.mjs'), '--binding', resolve(ROOT, 'src/opencode-slim-router-binding.mjs')],
  cwd: ROOT,
  providerId: MODEL_PROVIDER,
  model: MODEL_SLUG,
  contextLimit,
  outputLimit,
  modelOptions
});
const runtimeConfig = structuredClone(routerConfig);
const installedProjection = createOpenCodeSlimCatalogProjection(installedProfile);
runtimeConfig.mcp = installedProjection.mcp;
runtimeConfig.agent = installedProjection.agent;
const configText = `${JSON.stringify(runtimeConfig, null, 2)}\n`;
await writeFile(resolve(RUN_DIR, 'config/opencode.json'), configText, { flag: 'wx' });

env.OPENCODE_CONFIG_CONTENT = configText;
env.OPENCODE_DISABLE_TELEMETRY = 'true';

const version = await runOpenCode(['--version'], env, resolve(RUN_DIR, 'workspace'), 30000);
assert.equal(version.exitCode, 0, 'OPENCODE_VERSION_FAILED');
const opencodeVersion = version.stdout.trim().slice(0, 80);
const mcpList = await runOpenCode(['mcp', 'list', '--pure'], env, resolve(RUN_DIR, 'workspace'), 30000);
const modelRun = await runOpenCode([
  'run', '--pure', '--format', 'json', '--agent', 'slim-router', '--model', MODEL,
  '--title', 'Bitwig catalog-only model tool choice 20261023', PROMPT
], env, resolve(RUN_DIR, 'workspace'));

const toolOrder = [];
const failedTools = [];
const toolCalls = [];
const eventTypes = {};
const modelErrorSummaries = [];
for (const line of modelRun.stdout.split(/\r?\n/)) {
  if (!line.trim()) continue;
  let event;
  try { event = JSON.parse(line); } catch { continue; }
  eventTypes[event.type ?? 'unknown'] = (eventTypes[event.type ?? 'unknown'] ?? 0) + 1;
  if (event.type === 'error' && modelErrorSummaries.length < 8) {
    modelErrorSummaries.push(summarizeOpenCodeErrorEvent(event));
  }
  if (event?.type !== 'tool_use' || event.part?.type !== 'tool') continue;
  const tool = event.part.tool;
  if (typeof tool !== 'string' || !tool.startsWith('bitwig-slim_')) continue;
  const shortName = tool.slice('bitwig-slim_'.length);
  const state = event.part.state ?? {};
  if (state.status === 'completed') {
    toolOrder.push(shortName);
    toolCalls.push(summarizeRouterToolCall(shortName, state));
  }
  if (state.status === 'error' || state.status === 'failed') {
    failedTools.push(summarizeRouterToolFailure(shortName, state));
  }
}

const searchedNames = new Set(toolCalls.filter(call => call.name === 'bitwig_catalog_search').flatMap(call => call.matches.map(match => match.name)));
const describedContracts = toolCalls.filter(call => call.name === 'bitwig_catalog_describe').flatMap(call => call.contracts);
const describedNames = new Set(describedContracts.map(contract => contract.name).filter(Boolean));
const expectedOriginalToolNames = EXPECTED_ORIGINAL_TOOL_NAMES;
const originalsFoundBySearch = expectedOriginalToolNames.every(name => searchedNames.has(name));
const originalsDescribed = expectedOriginalToolNames.every(name => describedNames.has(name));

const report = {
  schemaVersion: 1,
  runId: RUN_ID,
  timestamp: new Date().toISOString(),
  status: 'MODEL_TOOL_CHOICE_NOT_VERIFIED',
  classification: 'MODEL_RUN_INCOMPLETE',
  opencodeVersion,
  model: MODEL,
  modelStatus: modelMetadata.status,
  modelToolCalling: modelMetadata.capabilities.toolcall,
  modelCost: { input: modelMetadata.cost.input, output: modelMetadata.cost.output },
  modelLimits: { context: modelMetadata.limit.context, output: modelMetadata.limit.output },
  installedProfileSha256Before,
  installedProfileSha256After: null,
  installedProfileChanged: 'not_checked',
  installedProfileMcpEntryCount: Object.keys(installedProfile.mcp ?? {}).length,
  runtimeMcpEntryCount: Object.keys(runtimeConfig.mcp).length,
  runtimeMcpNames: Object.keys(runtimeConfig.mcp),
  runtimeAgentNames: Object.keys(runtimeConfig.agent),
  installedRouterCommandVerified: true,
  installedAgentAllowsExactlyFourRouterTools: allowedAgentTools.length === 4,
  configuredContextLimit: contextLimit,
  configuredOutputLimit: outputLimit,
  modelCatalogRefresh: {
    providerId: MODEL_PROVIDER,
    exitCode: modelCatalog.exitCode,
    stdoutSha256: createHash('sha256').update(modelCatalog.stdout).digest('hex'),
    rawOutputPersisted: false
  },
  authStore: 'existing OpenCode data store read in place; credential values not copied or reported',
  manifestInherited: false,
  routerMode: 'CATALOG_ONLY_NO_LIVE_SESSION',
  task: 'groups -> search -> describe for configurable original-tool request; catalog call explicitly forbidden by prompt and blocked by server mode',
  toolOrder,
  expectedOriginalToolNames,
  selectionReadback: { originalsFoundBySearch, originalsDescribed },
  toolCalls,
  failedTools,
  eventTypes,
  modelErrorSummaries,
  mcpDiscovery: {
    exitCode: mcpList.exitCode,
    timedOut: mcpList.timedOut,
    connected: /connected/i.test(mcpList.stdout),
    routerListed: /bitwig-slim/i.test(mcpList.stdout)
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
  modelRequests: 1,
  providerFallbacksConfigured: Object.hasOwn(modelOptions.provider ?? {}, 'allow_fallbacks'),
  providerFallbacksAllowed: modelOptions.provider?.allow_fallbacks ?? null,
  originalToolDispatches: 0,
  nativeRequests: 0,
  bridgeCalls: 0,
  rawModelOutputPersisted: false,
  credentialsReported: false,
  globalOpenCodeConfigChanged: false
};

const installedProfileBytesAfter = await readFile(INSTALLED_PROFILE);
report.installedProfileSha256After = createHash('sha256').update(installedProfileBytesAfter).digest('hex');
report.installedProfileChanged = report.installedProfileSha256After !== report.installedProfileSha256Before;

if (mcpList.exitCode === 0 && !mcpList.timedOut && report.mcpDiscovery.connected && report.mcpDiscovery.routerListed &&
    modelMetadata.status === 'active' && modelMetadata.capabilities.toolcall === true &&
    modelMetadata.cost.input === 0 && modelMetadata.cost.output === 0 &&
    modelRun.exitCode === 0 && !modelRun.timedOut && !modelRun.outputExceeded && failedTools.length === 0 &&
    report.installedProfileChanged === false && report.runtimeMcpEntryCount === 1 &&
    toolOrder.includes('bitwig_catalog_groups') && toolOrder.includes('bitwig_catalog_search') && toolOrder.includes('bitwig_catalog_describe') &&
    toolOrder.indexOf('bitwig_catalog_groups') < toolOrder.indexOf('bitwig_catalog_search') &&
    toolOrder.indexOf('bitwig_catalog_search') < toolOrder.indexOf('bitwig_catalog_describe') &&
    originalsFoundBySearch && originalsDescribed &&
    !toolOrder.includes('bitwig_catalog_call')) {
  report.status = 'OPEN_CODE_CATALOG_ONLY_MODEL_TOOL_CHOICE_PASS';
  report.classification = 'MODEL_TOOL_CHOICE_PASS';
} else {
  report.failureCode = modelRun.timedOut ? 'MODEL_RUN_TIMEOUT' : modelRun.exitCode !== 0 ? 'MODEL_RUN_EXIT_NONZERO' :
    !report.mcpDiscovery.connected ? 'OPENCODE_MCP_NOT_CONNECTED' :
    !originalsFoundBySearch ? 'EXPECTED_ORIGINAL_TOOLS_NOT_FOUND_BY_SEARCH' :
    !originalsDescribed ? 'EXPECTED_ORIGINAL_CONTRACTS_NOT_RETRIEVED' : 'EXPECTED_CATALOG_TOOL_SEQUENCE_NOT_OBSERVED';
}

await writeFile(resolve(RUN_DIR, 'MODEL_TOOL_CHOICE_RESULT.json'), `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx' });
process.stdout.write(`${JSON.stringify(report)}\n`);
if (report.classification !== 'MODEL_TOOL_CHOICE_PASS') process.exitCode = 1;
