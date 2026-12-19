import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { access, mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { decodeDomainResult } from './opencode-semantic-tool-proof.mjs';
import {
  createOpenCodeSlimStdioRouterConfig,
  mergeOpenCodeSlimV1StdioConfig,
  SLIM_ROUTER_AGENT_ID
} from '../src/opencode-slim-client-config.mjs';
import { selectFreeToolCallingModel } from '../src/opencode-free-model-selection.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const CLI = resolve(process.env.APPDATA ?? 'C:/Users/Default/AppData/Roaming', 'npm/node_modules/opencode-ai/bin/opencode.exe');
const CATALOG_PATH = process.argv[2] ? resolve(ROOT, process.argv[2]) : null;
const REQUESTED_PROVIDER_ID = process.argv[3] ?? null;
const REQUESTED_MODEL_ID = process.argv[4] ?? null;
const RUN_ID = `${new Date().toISOString().replace(/[-:.]/g, '')}-${randomUUID().slice(0, 8)}`;
const RUN_DIR = resolve(ROOT, 'drafts/opencode-free-model-choice-20261022/runs', RUN_ID);
const REQUIRED_ROUTER_TOOLS = new Set(['bitwig_catalog_search', 'bitwig_catalog_describe', 'bitwig_catalog_call']);
const PROMPT = 'Read the current metronome settings through the Bitwig dynamic tool catalog. Search for the appropriate original read-only tool, retrieve its complete original contract, then call it once with arguments that match that contract. Report the returned settings and state clearly whether this was a live Bitwig read. Do not make any writes or use any other tools.';

function minimalWindowsEnvironment() {
  const selected = {};
  for (const key of ['PATH', 'Path', 'PATHEXT', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'LOCALAPPDATA', 'APPDATA', 'USERPROFILE', 'ComSpec']) {
    if (process.env[key] !== undefined) selected[key] = process.env[key];
  }
  return selected;
}

function safeFailureCode(error) {
  const message = error?.message ?? '';
  const match = message.match(/(?:^|\n)([A-Z][A-Z0-9_:-]{2,119})(?:$|\n)/);
  if (match) return match[1];
  if (error?.name === 'AssertionError') return 'PROBE_ASSERTION_FAILED';
  return 'MODEL_PROBE_FAILED';
}

async function selectedFreeModel() {
  assert.ok(CATALOG_PATH, 'CURRENT_OPENCODE_MODEL_CATALOG_REPORT_REQUIRED');
  const catalog = JSON.parse(await (await import('node:fs/promises')).readFile(CATALOG_PATH, 'utf8'));
  const selected = selectFreeToolCallingModel(catalog, {
    providerId: REQUESTED_PROVIDER_ID,
    modelId: REQUESTED_MODEL_ID
  });
  return { catalog, model: selected };
}

async function runOpenCode(args, env, cwd, onEvent) {
  const child = spawn(CLI, args, { cwd, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let stdoutPending = '';
  let stdoutBytes = 0;
  let stderrBytes = 0;
  const stdoutHash = createHash('sha256');
  const stderrHash = createHash('sha256');
  let parseFailed = false;
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; child.kill(); }, 180000);
  child.stdout.on('data', chunk => {
    stdoutBytes += chunk.length;
    stdoutHash.update(chunk);
    if (stdoutBytes > 2 * 1024 * 1024) { parseFailed = true; child.kill(); return; }
    stdoutPending += chunk.toString('utf8');
    const lines = stdoutPending.split('\n');
    stdoutPending = lines.pop() ?? '';
    for (const line of lines) {
      if (!line.trim()) continue;
      try { onEvent(JSON.parse(line)); } catch { parseFailed = true; child.kill(); }
    }
  });
  child.stderr.on('data', chunk => { stderrBytes += chunk.length; stderrHash.update(chunk); });
  const exitCode = await new Promise((done, reject) => {
    child.once('error', reject);
    child.once('close', done);
  }).finally(() => clearTimeout(timer));
  if (stdoutPending.trim()) {
    try { onEvent(JSON.parse(stdoutPending)); } catch { parseFailed = true; }
  }
  return { exitCode, timedOut, parseFailed, stdoutBytes, stderrBytes, stdoutSha256: stdoutHash.digest('hex'), stderrSha256: stderrHash.digest('hex') };
}

const report = {
  schemaVersion: 1,
  runId: RUN_ID,
  status: 'MODEL_TOOL_CHOICE_NOT_VERIFIED',
  classification: 'MODEL_RUN_INCOMPLETE',
  model: null,
  modelCatalogSource: CATALOG_PATH,
  costMetadata: null,
  fallbackPolicy: 'exact catalog provider/model ID; no alternative provider configured',
  mcpTransport: 'normal OpenCode CLI local stdio MCP',
  backend: '191-contract catalog over explicit offline mock fixture',
  routerToolOrder: [],
  failedToolCalls: 0,
  mockResult: null,
  modelRuns: 0,
  globalConfigChanged: false,
  nativeRequests: 0,
  nativeAcceptanceVerified: false,
  rawModelOutputCopiedToProbeArtifact: false,
  openCodeSessionPersistence: 'normal OpenCode CLI may persist this test conversation in the existing local data store used for its configured authentication',
  failureCode: null
};

let failureCode = null;
let modelMetadata;
let mcpRun;
const completedTools = [];

try {
  await access(CLI);
  const selected = await selectedFreeModel();
  modelMetadata = selected.model;
  report.model = `${modelMetadata.providerId}/${modelMetadata.id}`;
  report.costMetadata = modelMetadata.cost;
  assert.equal(selected.catalog.inferenceRequests, 0, 'MODEL_CATALOG_REPORT_INCLUDES_INFERENCE');

  await mkdir(resolve(ROOT, 'drafts/opencode-free-model-choice-20261022/runs'), { recursive: true });
  await mkdir(resolve(RUN_DIR, 'workspace', '.git'), { recursive: true });
  await mkdir(resolve(RUN_DIR, 'config'), { recursive: true });
  await mkdir(resolve(RUN_DIR, 'cache'), { recursive: true });
  await mkdir(resolve(RUN_DIR, 'state'), { recursive: true });

  const runnerConfig = createOpenCodeSlimStdioRouterConfig({
    command: [process.execPath, resolve(ROOT, 'scripts/run-opencode-slim-router-stdio.mjs'), '--binding', resolve(ROOT, 'checks/opencode-slim-stdio-fixture.mjs')],
    cwd: ROOT,
    providerId: modelMetadata.providerId,
    model: modelMetadata.id,
    contextLimit: modelMetadata.context,
    outputLimit: modelMetadata.output
  });
  const existingConfig = {
    model: runnerConfig.model,
    small_model: runnerConfig.small_model,
    enabled_providers: [modelMetadata.providerId],
    permission: runnerConfig.permission,
    mcp: {},
    agent: {},
    provider: {},
    share: 'disabled',
    autoupdate: false,
    snapshot: false
  };
  const config = mergeOpenCodeSlimV1StdioConfig(existingConfig, runnerConfig);
  const configText = `${JSON.stringify(config, null, 2)}\n`;
  report.configSha256 = createHash('sha256').update(configText).digest('hex');
  await writeFile(resolve(RUN_DIR, 'config/opencode.json'), configText, { flag: 'wx' });

  const env = minimalWindowsEnvironment();
  env.XDG_CONFIG_HOME = resolve(RUN_DIR, 'config');
  env.XDG_CACHE_HOME = resolve(RUN_DIR, 'cache');
  env.XDG_STATE_HOME = resolve(RUN_DIR, 'state');
  env.OPENCODE_CONFIG_CONTENT = configText;
  env.OPENCODE_DISABLE_TELEMETRY = 'true';
  env.NO_PROXY = '127.0.0.1,localhost';
  // Keep XDG_DATA_HOME unset so OpenCode uses its existing local auth store.
  // No credential contents are read, copied, printed, or persisted here.

  const catalogSearch = 'bitwig_catalog_search';
  const catalogDescribe = 'bitwig_catalog_describe';
  const catalogCall = 'bitwig_catalog_call';
  let mockResult = null;
  mcpRun = await runOpenCode([
    'run', '--pure', '--format', 'json', '--agent', SLIM_ROUTER_AGENT_ID,
    '--model', report.model, '--title', 'Bitwig slim router free model fixture probe', PROMPT
  ], env, resolve(RUN_DIR, 'workspace'), event => {
    if (event?.type === 'error') {
      const status = Number.isSafeInteger(event.error?.data?.statusCode) ? event.error.data.statusCode : null;
      failureCode ??= status ? `PROVIDER_HTTP_${status}` : typeof event.error?.name === 'string' ? `PROVIDER_${event.error.name}` : 'OPENCODE_MODEL_EVENT_ERROR';
      return;
    }
    if (event?.type !== 'tool_use' || event.part?.type !== 'tool') return;
    const tool = event.part.tool;
    if (typeof tool !== 'string' || !tool.startsWith('bitwig-slim_')) return;
    if (event.part.state?.status === 'error' || event.part.state?.status === 'failed') {
      report.failedToolCalls++;
      failureCode ??= 'OPENCODE_ROUTER_TOOL_FAILED';
      return;
    }
    if (event.part.state?.status !== 'completed') return;
    const shortName = tool.slice('bitwig-slim_'.length);
    completedTools.push(shortName);
    report.routerToolOrder.push(shortName);
    if (shortName === catalogCall) {
      const result = decodeDomainResult(event.part.state.output);
      if (result) mockResult = {
        success: result.success,
        verified: result.verified,
        executed: result.executed,
        state: result.state,
        mockBackend: result.mockBackend,
        data: result.data
      };
    }
  });

  report.modelRuns = 1;
  report.cliExitCode = mcpRun.exitCode;
  report.timedOut = mcpRun.timedOut;
  report.outputParseFailed = mcpRun.parseFailed;
  report.stdoutBytes = mcpRun.stdoutBytes;
  report.stderrBytes = mcpRun.stderrBytes;
  report.stdoutSha256 = mcpRun.stdoutSha256;
  report.stderrSha256 = mcpRun.stderrSha256;

  assert.equal(mcpRun.exitCode, 0, 'OPENCODE_MODEL_RUN_FAILED');
  assert.equal(mcpRun.timedOut, false, 'OPENCODE_MODEL_RUN_TIMEOUT');
  assert.equal(mcpRun.parseFailed, false, 'OPENCODE_MODEL_OUTPUT_PARSE_FAILED');
  assert.equal(failureCode, null, failureCode ?? 'MODEL_OR_ROUTER_FAILURE');
  assert.equal(report.failedToolCalls, 0, 'OPENCODE_ROUTER_TOOL_CALL_FAILED');
  assert.ok(REQUIRED_ROUTER_TOOLS.has(catalogSearch) && REQUIRED_ROUTER_TOOLS.has(catalogDescribe) && REQUIRED_ROUTER_TOOLS.has(catalogCall));
  assert.ok(completedTools.includes(catalogSearch), 'MODEL_DID_NOT_SEARCH_CATALOG');
  assert.ok(completedTools.includes(catalogDescribe), 'MODEL_DID_NOT_RETRIEVE_ORIGINAL_CONTRACT');
  assert.equal(completedTools.filter(tool => tool === catalogCall).length, 1, 'MODEL_DID_NOT_CALL_EXACTLY_ONE_ORIGINAL_TOOL');
  assert.ok(completedTools.indexOf(catalogSearch) < completedTools.indexOf(catalogDescribe), 'MODEL_CONTRACT_RETRIEVED_BEFORE_SEARCH');
  assert.ok(completedTools.indexOf(catalogDescribe) < completedTools.indexOf(catalogCall), 'MODEL_CALLED_BEFORE_ORIGINAL_CONTRACT');
  assert.ok(completedTools.every(tool => tool === catalogSearch || tool === catalogDescribe || tool === catalogCall || tool === 'bitwig_catalog_groups'), 'MODEL_USED_UNEXPECTED_ROUTER_TOOL');
  assert.equal(mockResult?.success, true, 'MOCK_TOOL_RESULT_NOT_SUCCESSFUL');
  assert.equal(mockResult?.verified, true, 'MOCK_TOOL_RESULT_NOT_VERIFIED');
  assert.equal(mockResult?.executed, false, 'MOCK_RESULT_CLAIMS_NATIVE_EXECUTION');
  assert.equal(mockResult?.mockBackend, true, 'MOCK_BACKEND_NOT_IDENTIFIED');
  assert.equal(mockResult?.state, 'OFFLINE_MOCK_ONLY', 'MOCK_RESULT_STATE_MISMATCH');

  report.mockResult = mockResult;
  report.status = 'MODEL_TOOL_CHOICE_PASS';
  report.classification = 'MODEL_TOOL_CHOICE_PASS';
  report.backendClassification = 'MOCK_PASS';
} catch (error) {
  failureCode ??= safeFailureCode(error);
  report.status = failureCode.startsWith('PROVIDER_HTTP_') ? 'MODEL_RUN_INCOMPLETE_PROVIDER_ERROR' : 'MODEL_TOOL_CHOICE_NOT_VERIFIED';
  report.classification = report.status;
  if (mcpRun) {
    report.cliExitCode = mcpRun.exitCode;
    report.timedOut = mcpRun.timedOut;
    report.outputParseFailed = mcpRun.parseFailed;
    report.stdoutBytes = mcpRun.stdoutBytes;
    report.stderrBytes = mcpRun.stderrBytes;
    report.stdoutSha256 = mcpRun.stdoutSha256;
    report.stderrSha256 = mcpRun.stderrSha256;
  }
} finally {
  report.failureCode = failureCode;
  await writeFile(resolve(RUN_DIR, 'MODEL_TOOL_CHOICE_RESULT.json'), `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx' });
}

process.stdout.write(`${JSON.stringify({
  status: report.status,
  classification: report.classification,
  backendClassification: report.backendClassification ?? null,
  model: report.model,
  costMetadata: report.costMetadata,
  routerToolOrder: report.routerToolOrder,
  mockResult: report.mockResult,
  modelRuns: report.modelRuns,
  nativeRequests: report.nativeRequests,
  failureCode: report.failureCode,
  resultPath: resolve(RUN_DIR, 'MODEL_TOOL_CHOICE_RESULT.json')
})}\n`);
if (report.status !== 'MODEL_TOOL_CHOICE_PASS') process.exitCode = 1;
