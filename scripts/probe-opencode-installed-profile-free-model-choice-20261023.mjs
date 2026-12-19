import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { decodeDomainResult } from './opencode-semantic-tool-proof.mjs';
import {
  createOpenCodeSlimStdioRouterConfig,
  mergeOpenCodeSlimV1StdioConfig,
  SLIM_ROUTER_AGENT_ID,
  SLIM_ROUTER_MCP_ID
} from '../src/opencode-slim-client-config.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const CLI = resolve(process.env.APPDATA ?? 'C:/Users/Default/AppData/Roaming', 'npm/node_modules/opencode-ai/bin/opencode.exe');
const INSTALLED_PROFILE = resolve(homedir(), '.config/opencode/opencode.json');
const RUN_ID = `${new Date().toISOString().replace(/[-:.]/g, '')}-${randomUUID().slice(0, 8)}`;
const RUN_DIR = resolve(ROOT, 'drafts/opencode-installed-profile-free-model-choice-20261023/runs', RUN_ID);
const REQUIRED_ROUTER_TOOLS = ['bitwig_catalog_search', 'bitwig_catalog_describe', 'bitwig_catalog_call'];
const PROMPT = 'Read the current metronome settings through the Bitwig dynamic tool catalog. Search for the appropriate original read-only tool, retrieve its complete original contract, then call it once with arguments that match that contract. Report the returned settings and state clearly whether this was a live Bitwig read. Do not make any writes or use any other tools.';
const MAX_OUTPUT_BYTES = 8 * 1024 * 1024;

function minimalWindowsEnvironment(source = process.env) {
  const selected = {};
  for (const key of ['PATH', 'Path', 'PATHEXT', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'LOCALAPPDATA', 'APPDATA', 'USERPROFILE', 'ComSpec']) {
    if (source[key] !== undefined) selected[key] = source[key];
  }
  return selected;
}

function extractBalancedObject(text, start) {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = start; index < text.length; index++) {
    const char = text[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === '\\') escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === '{') depth++;
    else if (char === '}' && --depth === 0) return text.slice(start, index + 1);
  }
  return null;
}

function parseVerboseOpenCodeModels(stdout) {
  const clean = stdout.replace(/\u001b\[[0-9;]*m/g, '');
  const lines = clean.split(/\r?\n/);
  const headings = [];
  for (let index = 0; index < lines.length; index++) {
    if (/^opencode\/[a-zA-Z0-9_.:-]+$/.test(lines[index].trim()) && lines[index] === lines[index].trim()) headings.push(index);
  }
  const models = [];
  for (let item = 0; item < headings.length; item++) {
    const headingIndex = headings[item];
    const nextHeading = headings[item + 1] ?? lines.length;
    const block = lines.slice(headingIndex + 1, nextHeading).join('\n');
    const objectStart = block.indexOf('{');
    if (objectStart < 0) continue;
    const jsonText = extractBalancedObject(block, objectStart);
    if (!jsonText) throw new Error('OPENCODE_VERBOSE_MODEL_JSON_UNCLOSED');
    const model = JSON.parse(jsonText);
    assert.equal(model.providerID, 'opencode', 'OPENCODE_CATALOG_PROVIDER_MISMATCH');
    assert.equal(`${model.providerID}/${model.id}`, lines[headingIndex], 'OPENCODE_CATALOG_MODEL_ID_MISMATCH');
    models.push(model);
  }
  if (models.length === 0) throw new Error('OPENCODE_VERBOSE_MODEL_CATALOG_EMPTY');
  return models;
}

function selectFreeFlash(models) {
  const candidates = models.filter(model =>
    model.status === 'active' &&
    model.cost?.input === 0 &&
    model.cost?.output === 0 &&
    model.capabilities?.toolcall === true &&
    /flash/i.test(`${model.id ?? ''} ${model.name ?? ''}`) &&
    /free/i.test(`${model.id ?? ''} ${model.name ?? ''}`)
  );
  const preferred = candidates.find(model => /minimax/i.test(model.id) && /flash/i.test(model.id))
    ?? candidates.find(model => model.providerID === 'opencode' && model.id === 'deepseek-v4.1-flash-free')
    ?? candidates.find(model => model.providerID === 'opencode' && /flash/i.test(model.id));
  if (!preferred) throw new Error('NO_CURRENT_FREE_OPENCODE_FLASH_WITH_TOOLCALL');
  assert.ok(Number.isSafeInteger(preferred.limit?.context) && preferred.limit.context >= 8192, 'MODEL_CONTEXT_LIMIT_INVALID');
  assert.ok(Number.isSafeInteger(preferred.limit?.output) && preferred.limit.output >= 128, 'MODEL_OUTPUT_LIMIT_INVALID');
  return preferred;
}

async function runCommand(args, { cwd = ROOT, env = minimalWindowsEnvironment(), timeoutMs = 30000 } = {}) {
  const child = spawn(CLI, args, { cwd, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '';
  let stderr = '';
  let stdoutBytes = 0;
  let stderrBytes = 0;
  let timedOut = false;
  let outputExceeded = false;
  const append = (current, chunk, currentBytes) => {
    const nextBytes = currentBytes + chunk.length;
    if (nextBytes > MAX_OUTPUT_BYTES) {
      outputExceeded = true;
      child.kill();
      return { value: current, bytes: nextBytes };
    }
    return { value: current + chunk.toString('utf8'), bytes: nextBytes };
  };
  child.stdout.on('data', chunk => { const next = append(stdout, chunk, stdoutBytes); stdout = next.value; stdoutBytes = next.bytes; });
  child.stderr.on('data', chunk => { const next = append(stderr, chunk, stderrBytes); stderr = next.value; stderrBytes = next.bytes; });
  const timer = setTimeout(() => { timedOut = true; child.kill(); }, timeoutMs);
  let exitCode;
  try {
    exitCode = await new Promise((resolveExit, rejectExit) => {
      child.once('error', rejectExit);
      child.once('close', resolveExit);
    });
  } finally {
    clearTimeout(timer);
  }
  return { exitCode, stdout, stderr, stdoutBytes, stderrBytes, timedOut, outputExceeded };
}

function makeRuntimeConfig(mergedConfig, routerConfig, selectedModel) {
  const runtime = structuredClone(mergedConfig);
  // Keep all installed-profile settings in the merge audit above, but remove every
  // unrelated MCP endpoint from the isolated child process to prevent any contact.
  runtime.mcp = { [SLIM_ROUTER_MCP_ID]: structuredClone(routerConfig.mcp[SLIM_ROUTER_MCP_ID]) };
  // Force both primary and compact model paths onto the catalogued 0/0 candidate.
  runtime.model = `${selectedModel.providerID}/${selectedModel.id}`;
  runtime.small_model = runtime.model;
  runtime.enabled_providers = [selectedModel.providerID];
  return runtime;
}

const report = {
  schemaVersion: 1,
  runId: RUN_ID,
  status: 'MODEL_TOOL_CHOICE_NOT_VERIFIED',
  classification: 'MODEL_RUN_INCOMPLETE',
  modelCatalogCommand: 'opencode models opencode --verbose --refresh',
  modelCatalogInferenceRequests: 0,
  selectedModel: null,
  selectedModelCost: null,
  selectedModelToolCalling: null,
  selectedModelContext: null,
  selectedModelOutput: null,
  installedProfileVersion: null,
  installedProfileSha256Before: null,
  installedProfileSha256After: null,
  installedProfileChanged: 'not_checked',
  installedProfileMcpEntryCount: null,
  fullMergePreservedInstalledDefaults: false,
  fullMergePreservedInstalledMcpEntries: false,
  runtimeMcpEntryCount: 0,
  unrelatedMcpEndpointsIncludedInRuntime: false,
  globalConfigWritten: false,
  runtimeConfigWrittenToDisk: false,
  runtimeConfigSha256: null,
  runtimeBinding: 'isolated 191-contract offline fixture',
  modelRuns: 0,
  routerToolOrder: [],
  failedToolCalls: 0,
  fixtureResult: null,
  nativeRequests: 0,
  nativeAcceptanceVerified: false,
  rawModelOutputPersistedByProbe: false,
  credentialsCopiedOrReported: false,
  failureCode: null
};

let failureCode = null;
let modelRun = null;
let installedProfileBytes = null;

try {
  await access(CLI);
  const catalogRun = await runCommand(['models', 'opencode', '--verbose', '--refresh']);
  report.modelCatalogExitCode = catalogRun.exitCode;
  report.modelCatalogTimedOut = catalogRun.timedOut;
  report.modelCatalogOutputBytes = catalogRun.stdoutBytes;
  report.modelCatalogStdoutSha256 = createHash('sha256').update(catalogRun.stdout).digest('hex');
  report.modelCatalogStderrSha256 = createHash('sha256').update(catalogRun.stderr).digest('hex');
  assert.equal(catalogRun.exitCode, 0, 'OPENCODE_MODEL_CATALOG_REFRESH_FAILED');
  assert.equal(catalogRun.timedOut, false, 'OPENCODE_MODEL_CATALOG_REFRESH_TIMEOUT');
  assert.equal(catalogRun.outputExceeded, false, 'OPENCODE_MODEL_CATALOG_OUTPUT_TOO_LARGE');
  const selectedModel = selectFreeFlash(parseVerboseOpenCodeModels(catalogRun.stdout));
  report.selectedModel = `${selectedModel.providerID}/${selectedModel.id}`;
  report.selectedModelName = selectedModel.name;
  report.selectedModelStatus = selectedModel.status;
  report.selectedModelCost = { input: selectedModel.cost.input, output: selectedModel.cost.output };
  report.selectedModelToolCalling = selectedModel.capabilities.toolcall;
  report.selectedModelContext = selectedModel.limit.context;
  report.selectedModelOutput = selectedModel.limit.output;
  assert.equal(report.selectedModelCost.input, 0, 'MODEL_INPUT_COST_NOT_ZERO');
  assert.equal(report.selectedModelCost.output, 0, 'MODEL_OUTPUT_COST_NOT_ZERO');

  installedProfileBytes = await readFile(INSTALLED_PROFILE);
  report.installedProfileSha256Before = createHash('sha256').update(installedProfileBytes).digest('hex');
  const existingConfig = JSON.parse(installedProfileBytes.toString('utf8'));
  assert.ok(existingConfig && typeof existingConfig === 'object' && !Array.isArray(existingConfig), 'INSTALLED_PROFILE_INVALID');
  assert.equal(Object.hasOwn(existingConfig, 'agents') || Object.hasOwn(existingConfig, 'providers'), false, 'INSTALLED_PROFILE_NOT_V1');
  assert.equal(typeof existingConfig.model, 'string', 'INSTALLED_PROFILE_DEFAULT_MODEL_MISSING');
  const original = structuredClone(existingConfig);
  report.installedProfileVersion = 'V1';
  report.installedProfileMcpEntryCount = Object.keys(existingConfig.mcp ?? {}).length;

  const routerConfig = createOpenCodeSlimStdioRouterConfig({
    command: [process.execPath, resolve(ROOT, 'scripts/run-opencode-slim-router-stdio.mjs'), '--binding', resolve(ROOT, 'checks/opencode-slim-stdio-fixture.mjs')],
    cwd: ROOT,
    providerId: selectedModel.providerID,
    model: selectedModel.id,
    contextLimit: selectedModel.limit.context,
    outputLimit: Math.min(selectedModel.limit.output, 8192)
  });
  const mergedConfig = mergeOpenCodeSlimV1StdioConfig(existingConfig, routerConfig);
  assert.deepEqual(existingConfig, original, 'INSTALLED_PROFILE_MERGE_MUTATED_INPUT');
  assert.equal(mergedConfig.model, original.model, 'INSTALLED_DEFAULT_MODEL_CHANGED_IN_MERGE');
  assert.deepEqual(mergedConfig.permission, original.permission, 'INSTALLED_GLOBAL_PERMISSION_CHANGED_IN_MERGE');
  for (const [name, entry] of Object.entries(original.mcp ?? {})) {
    assert.deepEqual(mergedConfig.mcp[name], entry, `INSTALLED_MCP_ENTRY_CHANGED_IN_MERGE:${name}`);
  }
  report.fullMergePreservedInstalledDefaults = true;
  report.fullMergePreservedInstalledMcpEntries = true;

  const runtimeConfig = makeRuntimeConfig(mergedConfig, routerConfig, selectedModel);
  report.runtimeMcpEntryCount = Object.keys(runtimeConfig.mcp).length;
  assert.deepEqual(Object.keys(runtimeConfig.mcp), [SLIM_ROUTER_MCP_ID], 'RUNTIME_MCP_IS_NOT_ISOLATED');
  assert.deepEqual(runtimeConfig.mcp[SLIM_ROUTER_MCP_ID], routerConfig.mcp[SLIM_ROUTER_MCP_ID], 'RUNTIME_FIXTURE_BINDING_MISMATCH');
  report.runtimeConfigSha256 = createHash('sha256').update(JSON.stringify(runtimeConfig)).digest('hex');
  const configText = `${JSON.stringify(runtimeConfig)}\n`;

  await mkdir(resolve(RUN_DIR, 'workspace', '.git'), { recursive: true });
  await mkdir(resolve(RUN_DIR, 'config'), { recursive: true });
  await mkdir(resolve(RUN_DIR, 'cache'), { recursive: true });
  await mkdir(resolve(RUN_DIR, 'state'), { recursive: true });
  const env = minimalWindowsEnvironment();
  env.XDG_CONFIG_HOME = resolve(RUN_DIR, 'config');
  env.XDG_CACHE_HOME = resolve(RUN_DIR, 'cache');
  env.XDG_STATE_HOME = resolve(RUN_DIR, 'state');
  // XDG_DATA_HOME is deliberately omitted so OpenCode uses its existing local auth store.
  env.OPENCODE_CONFIG_CONTENT = configText;
  env.OPENCODE_DISABLE_TELEMETRY = 'true';
  env.NO_PROXY = '127.0.0.1,localhost';

  const completedTools = [];
  let fixtureResult = null;
  modelRun = await runCommand([
    'run', '--pure', '--format', 'json', '--agent', SLIM_ROUTER_AGENT_ID,
    '--model', report.selectedModel,
    '--title', 'Installed OpenCode profile slim router free model probe',
    PROMPT
  ], { cwd: resolve(RUN_DIR, 'workspace'), env, timeoutMs: 180000 });
  report.modelRuns = 1;
  report.cliExitCode = modelRun.exitCode;
  report.timedOut = modelRun.timedOut;
  report.outputExceeded = modelRun.outputExceeded;
  report.stdoutBytes = modelRun.stdoutBytes;
  report.stderrBytes = modelRun.stderrBytes;
  report.stdoutSha256 = createHash('sha256').update(modelRun.stdout).digest('hex');
  report.stderrSha256 = createHash('sha256').update(modelRun.stderr).digest('hex');

  let parseFailed = false;
  for (const line of modelRun.stdout.split(/\r?\n/)) {
    if (!line.trim()) continue;
    let event;
    try { event = JSON.parse(line); } catch { parseFailed = true; break; }
    if (event?.type === 'error') {
      const status = Number.isSafeInteger(event.error?.data?.statusCode) ? event.error.data.statusCode : null;
      failureCode ??= status ? `PROVIDER_HTTP_${status}` : typeof event.error?.name === 'string' ? `PROVIDER_${event.error.name}` : 'OPENCODE_MODEL_EVENT_ERROR';
      continue;
    }
    if (event?.type !== 'tool_use' || event.part?.type !== 'tool') continue;
    const tool = event.part.tool;
    if (typeof tool !== 'string' || !tool.startsWith(`${SLIM_ROUTER_MCP_ID}_`)) continue;
    if (event.part.state?.status === 'error' || event.part.state?.status === 'failed') {
      report.failedToolCalls++;
      failureCode ??= 'OPENCODE_ROUTER_TOOL_FAILED';
      continue;
    }
    if (event.part.state?.status !== 'completed') continue;
    const shortName = tool.slice(`${SLIM_ROUTER_MCP_ID}_`.length);
    completedTools.push(shortName);
    report.routerToolOrder.push(shortName);
    if (shortName === 'bitwig_catalog_call') {
      const result = decodeDomainResult(event.part.state.output);
      if (result) fixtureResult = {
        success: result.success,
        verified: result.verified,
        executed: result.executed,
        state: result.state,
        mockBackend: result.mockBackend,
        data: result.data
      };
    }
  }
  report.outputParseFailed = parseFailed;

  assert.equal(modelRun.exitCode, 0, 'OPENCODE_MODEL_RUN_FAILED');
  assert.equal(modelRun.timedOut, false, 'OPENCODE_MODEL_RUN_TIMEOUT');
  assert.equal(modelRun.outputExceeded, false, 'OPENCODE_MODEL_OUTPUT_TOO_LARGE');
  assert.equal(parseFailed, false, 'OPENCODE_MODEL_OUTPUT_PARSE_FAILED');
  assert.equal(failureCode, null, failureCode ?? 'MODEL_OR_ROUTER_FAILURE');
  assert.equal(report.failedToolCalls, 0, 'OPENCODE_ROUTER_TOOL_CALL_FAILED');
  for (const required of REQUIRED_ROUTER_TOOLS) assert.ok(completedTools.includes(required), `MODEL_DID_NOT_USE_${required.toUpperCase()}`);
  assert.equal(completedTools.filter(tool => tool === 'bitwig_catalog_call').length, 1, 'MODEL_DID_NOT_CALL_EXACTLY_ONE_ORIGINAL_TOOL');
  assert.ok(completedTools.indexOf('bitwig_catalog_search') < completedTools.indexOf('bitwig_catalog_describe'), 'MODEL_CONTRACT_RETRIEVED_BEFORE_SEARCH');
  assert.ok(completedTools.indexOf('bitwig_catalog_describe') < completedTools.indexOf('bitwig_catalog_call'), 'MODEL_CALLED_BEFORE_ORIGINAL_CONTRACT');
  assert.ok(completedTools.every(tool => ['bitwig_catalog_search', 'bitwig_catalog_describe', 'bitwig_catalog_call', 'bitwig_catalog_groups'].includes(tool)), 'MODEL_USED_UNEXPECTED_ROUTER_TOOL');
  assert.equal(fixtureResult?.success, true, 'FIXTURE_RESULT_NOT_SUCCESSFUL');
  assert.equal(fixtureResult?.verified, true, 'FIXTURE_RESULT_NOT_VERIFIED');
  assert.equal(fixtureResult?.executed, false, 'FIXTURE_RESULT_CLAIMS_NATIVE_EXECUTION');
  assert.equal(fixtureResult?.mockBackend, true, 'FIXTURE_RESULT_NOT_IDENTIFIED_AS_MOCK');
  assert.equal(fixtureResult?.state, 'OFFLINE_MOCK_ONLY', 'FIXTURE_RESULT_STATE_MISMATCH');
  report.fixtureResult = fixtureResult;
  report.status = 'MODEL_TOOL_CHOICE_PASS';
  report.classification = 'MODEL_TOOL_CHOICE_PASS';
  report.backendClassification = 'MOCK_PASS';
} catch (error) {
  failureCode ??= /^[A-Z][A-Z0-9_:-]{2,119}$/.test(error?.message ?? '') ? error.message : 'PROBE_FAILED';
  report.status = failureCode.startsWith('PROVIDER_HTTP_') ? 'MODEL_RUN_INCOMPLETE_PROVIDER_ERROR' : 'MODEL_TOOL_CHOICE_NOT_VERIFIED';
  report.classification = report.status;
  report.failureCode = failureCode;
} finally {
  if (installedProfileBytes) {
    try {
      const after = await readFile(INSTALLED_PROFILE);
      report.installedProfileSha256After = createHash('sha256').update(after).digest('hex');
      report.installedProfileChanged = report.installedProfileSha256After !== report.installedProfileSha256Before;
    } catch {
      report.installedProfileChanged = 'readback_failed';
    }
  }
  report.failureCode = failureCode;
  await mkdir(RUN_DIR, { recursive: true });
  await writeFile(resolve(RUN_DIR, 'MODEL_TOOL_CHOICE_RESULT.json'), `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx' });
}

process.stdout.write(`${JSON.stringify({
  status: report.status,
  classification: report.classification,
  backendClassification: report.backendClassification ?? null,
  selectedModel: report.selectedModel,
  selectedModelCost: report.selectedModelCost,
  selectedModelToolCalling: report.selectedModelToolCalling,
  routerToolOrder: report.routerToolOrder,
  fixtureResult: report.fixtureResult,
  installedProfileChanged: report.installedProfileChanged,
  modelRuns: report.modelRuns,
  nativeRequests: report.nativeRequests,
  failureCode: report.failureCode,
  resultPath: resolve(RUN_DIR, 'MODEL_TOOL_CHOICE_RESULT.json')
})}\n`);
if (report.status !== 'MODEL_TOOL_CHOICE_PASS') process.exitCode = 1;
