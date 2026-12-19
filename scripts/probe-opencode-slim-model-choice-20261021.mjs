// Run one ordinary OpenCode model turn against an isolated four-tool router.
// The upstream is a deliberately narrow mock: one read-only catalog tool only.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, open, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, sep } from 'node:path';
import { spawn } from 'node:child_process';
import { Readable, Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { StringDecoder } from 'node:string_decoder';
import express from 'express';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { decodeDomainResult } from './opencode-semantic-tool-proof.mjs';
import { createOpenCodeSlimRouterConfig, SLIM_ROUTER_AGENT_ID, SLIM_ROUTER_PROVIDER_ID } from '../src/opencode-slim-client-config.mjs';
import { createOpenCodeSlimToolRouter, OPENCODE_ROUTER_TOOLS } from '../src/opencode-slim-tool-router.mjs';
import { mountMcpSessions } from '../release-candidates/note-preflight-evidence-20261010/src/error-contract-sessions.mjs';
import { fixtureScope, readCandidateCatalog } from '../checks/opencode-slim-router-fixture.mjs';

const OPENROUTER_FREE_TEST = process.argv.includes('--openrouter-minimax-free');
const OPENCODE_FREE_TEST = process.argv.includes('--opencode-minimax-free');
assert.ok(!(OPENROUTER_FREE_TEST && OPENCODE_FREE_TEST), 'SELECT_ONLY_ONE_CLOUD_PROVIDER');
const BUILTIN_FREE_TEST = OPENROUTER_FREE_TEST || OPENCODE_FREE_TEST;
const MODEL_PROVIDER_ID = OPENROUTER_FREE_TEST ? 'openrouter' : OPENCODE_FREE_TEST ? 'opencode' : SLIM_ROUTER_PROVIDER_ID;
const MODEL = OPENROUTER_FREE_TEST ? 'minimax/minimax-m3.1-flash:free' : OPENCODE_FREE_TEST ? 'minimax-m3.1-flash-free' : 'qwen3-bitwig-test-16k:20261020';
const MAX_OPENCODE_CONTEXT_BUDGET = 16384;
const TARGET_READ = 'bitwig_get_metronome_settings';
const OPENCODE_EXE = 'C:/Users/JeXTCy-Razer/AppData/Roaming/npm/node_modules/opencode-ai/bin/opencode.exe';
const base = resolve(import.meta.dirname, '../drafts/opencode-dynamic-tool-router-20261021');
const runId = `${new Date().toISOString().replace(/[:.]/g, '-')}-${randomUUID().slice(0, 8)}`;
const runDirectory = resolve(base, 'runs', runId);
const scratch = resolve(tmpdir(), `codex-opencode-slim-model-choice-${randomUUID()}`);
const tempRoot = resolve(tmpdir()) + sep;
assert.ok(scratch.startsWith(tempRoot) && scratch.slice(tempRoot.length).startsWith('codex-opencode-slim-model-choice-'));

const sha256 = value => createHash('sha256').update(value).digest('hex');
const minimalWindowsEnvironment = () => {
  const selected = {};
  for (const key of ['PATH', 'Path', 'PATHEXT', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'LOCALAPPDATA', 'APPDATA', 'USERPROFILE', 'ComSpec']) {
    if (process.env[key] !== undefined) selected[key] = process.env[key];
  }
  return selected;
};

function createMockBackend(catalog, backendCalls) {
  const backend = new Server({ name: 'bitwig-slim-read-only-offline-mock', version: '1' }, { capabilities: { tools: {} } });
  backend.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: structuredClone(catalog) }));
  backend.setRequestHandler(CallToolRequestSchema, async request => {
    const { name, arguments: args } = structuredClone(request.params);
    backendCalls.push({ name });
    assert.equal(name, TARGET_READ, 'OFFLINE_MOCK_READ_ALLOWLIST_VIOLATION');
    assert.deepEqual(args, {}, 'OFFLINE_MOCK_ARGUMENTS_CHANGED');
    const value = {
      success: true,
      verified: true,
      executed: false,
      executionUnknown: false,
      requestId: `offline-mock-${backendCalls.length}`,
      mockBackend: true,
      state: 'OFFLINE_MOCK_ONLY',
      data: { metronomeEnabled: false, tickPlayback: false, audibleDuringPreRoll: false, volumeNormalized: 0.5 }
    };
    return { content: [{ type: 'text', text: JSON.stringify(value) }], structuredContent: value, isError: false };
  });
  return backend;
}

function createToolEventProof() {
  const expected = ['bitwig_catalog_search', 'bitwig_catalog_describe', 'bitwig_catalog_call'];
  const events = [];
  let failed = false;
  let mockResult = null;
  return Object.freeze({
    consume(event) {
      if (failed) throw new Error('MODEL_TOOL_PROOF_HELD');
      if (event?.type === 'error') {
        failed = true;
        throw new Error('OPENCODE_REPORTED_ERROR');
      }
      const part = event?.part;
      if (event?.type !== 'tool_use' || part?.type !== 'tool') return;
      const status = part.state?.status;
      if (['error', 'failed'].includes(status)) {
        failed = true;
        throw new Error('OPENCODE_TOOL_FAILED');
      }
      if (status !== 'completed') return;
      const prefix = 'bitwig-slim_';
      if (typeof part.tool !== 'string' || !part.tool.startsWith(prefix)) return;
      const name = part.tool.slice(prefix.length);
      events.push({ name, status });
      if (name === 'bitwig_catalog_call') {
        const result = decodeDomainResult(part.state?.output);
        assert.equal(result?.success, true, 'MOCK_ROUTER_RESULT_NOT_SUCCESSFUL');
        assert.equal(result?.verified, true, 'MOCK_ROUTER_RESULT_NOT_VERIFIED');
        assert.equal(result?.executed, false, 'MOCK_RESULT_MUST_NOT_CLAIM_NATIVE_EXECUTION');
        assert.equal(result?.executionUnknown, false, 'MOCK_RESULT_EXECUTION_STATE_UNKNOWN');
        assert.equal(result?.mockBackend, true, 'MOCK_RESULT_IDENTITY_MISSING');
        assert.equal(result?.state, 'OFFLINE_MOCK_ONLY');
        assert.match(result?.requestId ?? '', /^offline-mock-[1-9][0-9]*$/);
        assert.deepEqual(result?.data, { metronomeEnabled: false, tickPlayback: false, audibleDuringPreRoll: false, volumeNormalized: 0.5 });
        mockResult = { requestId: result.requestId, state: result.state, executed: result.executed, verified: result.verified };
      }
    },
    finish() {
      assert.equal(failed, false);
      const positions = expected.map(name => events.findIndex(event => event.name === name));
      assert.ok(positions.every(index => index >= 0), 'MODEL_DID_NOT_SEARCH_DESCRIBE_AND_CALL');
      assert.ok(positions[0] < positions[1] && positions[1] < positions[2], 'MODEL_ROUTER_WORKFLOW_ORDER_CHANGED');
      assert.ok(mockResult, 'MODEL_MOCK_RESULT_NOT_OBSERVED');
      return { events: structuredClone(events), mockResult };
    }
  });
}

async function readModelContext(fetchImpl = globalThis.fetch) {
  const tagsResponse = await fetchImpl('http://127.0.0.1:11434/api/tags', { redirect: 'error', signal: AbortSignal.timeout(5000) });
  assert.equal(tagsResponse.ok, true, 'LOCAL_OLLAMA_TAGS_UNAVAILABLE');
  const tags = await tagsResponse.json();
  assert.ok(tags.models?.some(model => model.name === MODEL), 'EXISTING_LOCAL_MODEL_REQUIRED_NO_DOWNLOAD');
  const showResponse = await fetchImpl('http://127.0.0.1:11434/api/show', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ model: MODEL }),
    redirect: 'error',
    signal: AbortSignal.timeout(10000)
  });
  assert.equal(showResponse.ok, true, 'LOCAL_OLLAMA_MODEL_METADATA_UNAVAILABLE');
  const metadata = await showResponse.json();
  const match = String(metadata.parameters ?? '').match(/^\s*num_ctx\s+(\d+)\s*$/m);
  assert.ok(match, 'LOCAL_MODEL_NUM_CTX_NOT_EXPLICIT');
  const context = Number(match[1]);
  assert.ok(Number.isSafeInteger(context) && context >= 8192 && context <= 262144, 'LOCAL_MODEL_CONTEXT_OUT_OF_RANGE');
  assert.equal(context, 16384, 'EXPECTED_EXISTING_16K_MODEL_ALIAS');
  return { context, family: metadata.details?.family ?? null, parameterSize: metadata.details?.parameter_size ?? null, quantization: metadata.details?.quantization_level ?? null };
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

async function readOpenCodeModelMetadata() {
  const metadataChild = spawn(OPENCODE_EXE, ['models', MODEL_PROVIDER_ID, '--verbose', '--pure'], {
    cwd: process.cwd(), env: minimalWindowsEnvironment(), windowsHide: true, stdio: ['ignore', 'pipe', 'ignore']
  });
  let output = '';
  let outputBound = false;
  metadataChild.stdout.on('data', chunk => {
    if (output.length + chunk.length > 32 * 1024 * 1024) { outputBound = true; metadataChild.kill(); return; }
    output += chunk.toString('utf8');
  });
  const exitCode = await new Promise((resolveExit, reject) => { metadataChild.once('error', reject); metadataChild.once('close', resolveExit); });
  assert.equal(outputBound, false, 'OPENCODE_MODEL_METADATA_OUTPUT_BOUND');
  assert.equal(exitCode, 0, 'OPENCODE_MODEL_METADATA_QUERY_FAILED');
  const label = `${MODEL_PROVIDER_ID}/${MODEL}`;
  const labelIndex = output.indexOf(label);
  assert.notEqual(labelIndex, -1, 'MODEL_NOT_LISTED_BY_CURRENT_OPENCODE');
  const model = extractJsonObject(output, labelIndex);
  assert.equal(model.id, MODEL, 'OPENCODE_MODEL_ID_MISMATCH');
  assert.equal(model.providerID, MODEL_PROVIDER_ID, 'OPENCODE_MODEL_PROVIDER_MISMATCH');
  assert.equal(model.status, 'active', 'OPENCODE_MODEL_NOT_ACTIVE');
  assert.equal(model.capabilities?.toolcall, true, 'OPENCODE_MODEL_TOOL_CALL_UNSUPPORTED');
  assert.equal(model.cost?.input, 0, 'FREE_MODEL_INPUT_COST_NONZERO');
  assert.equal(model.cost?.output, 0, 'FREE_MODEL_OUTPUT_COST_NONZERO');
  return {
    id: model.id,
    providerId: model.providerID,
    name: model.name,
    context: model.limit?.context,
    output: model.limit?.output,
    toolCall: model.capabilities?.toolcall,
    cost: { input: model.cost?.input, output: model.cost?.output },
    metadataSource: `opencode models ${MODEL_PROVIDER_ID} --verbose`
  };
}

async function readExistingOpenCodeAuthContent() {
  assert.ok(process.env.USERPROFILE, 'WINDOWS_USERPROFILE_UNAVAILABLE');
  const authPath = resolve(process.env.USERPROFILE, '.local', 'share', 'opencode', 'auth.json');
  const source = JSON.parse(await readFile(authPath, 'utf8'));
  const entry = source?.opencode;
  assert.equal(entry?.type, 'api', 'EXISTING_OPENCODE_API_CREDENTIAL_REQUIRED');
  assert.equal(typeof entry?.key, 'string', 'EXISTING_OPENCODE_API_KEY_REQUIRED');
  assert.ok(entry.key.trim().length > 0, 'EXISTING_OPENCODE_API_KEY_EMPTY');
  // Pass only the one existing OpenCode credential to the isolated child.
  // Never emit the key, its length, or the filtered auth JSON into a report.
  return JSON.stringify({ opencode: { type: 'api', key: entry.key } });
}

const prompt = 'You must complete the tool workflow. Call bitwig-slim_bitwig_catalog_search with query "metronome settings". Then call bitwig-slim_bitwig_catalog_describe with exactly ["bitwig_get_metronome_settings"]. Finally call bitwig-slim_bitwig_catalog_call with name "bitwig_get_metronome_settings" and arguments {} exactly once. Do not answer with prose before the calls. Do not call any other original tool. Report the returned data as OFFLINE MOCK only.';
const report = {
  timestamp: new Date().toISOString(),
  status: 'OPENCODE_SLIM_MODEL_CHOICE_NOT_VERIFIED',
  verified: false,
  failureCode: null,
  executionClass: 'MODEL_TOOL_CHOICE_PASS_WITH_MOCK_BACKEND_ONLY',
  opencodeVersion: null,
  modelProviderId: MODEL_PROVIDER_ID,
  model: MODEL,
  modelMetadata: null,
  openCodeContextBudget: null,
  loadedModelContextAfterRun: null,
  loadedModelSizeBytesAfterRun: null,
  modelContextVerifiedFrom: null,
  providerRequests: null,
  providerProxyStatus: null,
  freeRouteFallbacksDisabled: OPENROUTER_FREE_TEST,
  existingOpenRouterKeyPassedToIsolatedClient: false,
  existingOpenCodeAuthPassedToIsolatedClient: false,
  nativeRequests: 0,
  nativeAcceptanceVerified: false,
  globalConfigurationChanged: false,
  toolEvents: [],
  eventCounts: {},
  toolStateCounts: {},
  elapsedMs: null,
  timedOut: false,
  outputBound: false,
  processExitCode: null,
  stdoutBytes: 0,
  stdoutSha256: null,
  stderrBytes: 0,
  stderrSha256: null,
  safeOpenCodeError: null,
  routerStatus: null,
  mockBackendCalls: [],
  journalRecords: 0,
  transientScratchRemoved: false,
  loopbackOnly: true
};

const backendCalls = [];
const routers = [];
const catalog = await readCandidateCatalog();
assert.equal(catalog.length, 191);
const readTool = catalog.find(tool => tool.name === TARGET_READ);
assert.equal(readTool?.annotations?.readOnlyHint, true, 'TARGET_ORIGINAL_TOOL_NOT_READ_ONLY');
assert.equal(readTool?.annotations?.destructiveHint, false, 'TARGET_ORIGINAL_TOOL_MARKED_DESTRUCTIVE');
const app = express();
app.use(express.json({ limit: '1mb', strict: false }));
let journalHandle;
const sessions = mountMcpSessions(app, () => {
  const journalPath = resolve(runDirectory, 'OFFLINE_ROUTER_JOURNAL.ndjson');
  const callbacks = {
    catalog,
    scope: fixtureScope,
    now: Date.now,
    observeScope: async () => ({ scopeVerified: true, executionUnknown: false, observedAt: Date.now(), scope: structuredClone(fixtureScope) }),
    admit: async request => request.name === TARGET_READ && Object.keys(request.arguments ?? {}).length === 0,
    verifyResult: async (request, response, scope) => request.name === TARGET_READ && scope.project === fixtureScope.project &&
      response.structuredContent?.mockBackend === true && response.structuredContent?.executed === false && response.structuredContent?.verified === true,
    record: async event => {
      if (!journalHandle) journalHandle = await open(journalPath, 'wx');
      await journalHandle.writeFile(`${JSON.stringify(event)}\n`, 'utf8');
      await journalHandle.sync();
      report.journalRecords++;
      return true;
    },
    backendFactory: () => createMockBackend(catalog, backendCalls),
    maxCalls: 1,
    timeoutMs: 15000,
    scopeFreshnessMs: 5000
  };
  const router = createOpenCodeSlimToolRouter(callbacks);
  routers.push(router);
  return router.createMcp();
}, { maxSessions: 1, idleMs: 300000 });
const http = await new Promise((resolveServer, reject) => {
  const server = app.listen(0, '127.0.0.1', () => resolveServer(server));
  server.once('error', reject);
});
const providerRequests = [];
const providerApp = express();
providerApp.use(express.json({ limit: '16mb', strict: false }));
providerApp.use(async (request, response) => {
  const requestSummary = {
    method: request.method,
    path: request.path,
    model: typeof request.body?.model === 'string' ? request.body.model.slice(0, 128) : null,
    stream: request.body?.stream === true,
    toolNames: Array.isArray(request.body?.tools) ? request.body.tools.slice(0, 16).map(tool => String(tool?.function?.name ?? '').slice(0, 128)) : [],
    toolCount: Array.isArray(request.body?.tools) ? request.body.tools.length : 0,
    toolChoice: typeof request.body?.tool_choice === 'string' ? request.body.tool_choice.slice(0, 32) : request.body?.tool_choice?.function?.name ? String(request.body.tool_choice.function.name).slice(0, 128) : request.body?.tool_choice?.type ?? null,
    messageCount: Array.isArray(request.body?.messages) ? request.body.messages.length : 0,
    upstreamStatus: null,
    responseFinishReasons: [],
    responseToolCalls: []
  };
  providerRequests.push(requestSummary);
  const controller = new AbortController();
  response.on('close', () => { if (!response.writableEnded) controller.abort(); });
  try {
    const upstream = await fetch(`http://127.0.0.1:11434${request.originalUrl}`, {
      method: request.method,
      headers: request.method === 'GET' || request.method === 'HEAD' ? undefined : { 'content-type': 'application/json' },
      body: request.method === 'GET' || request.method === 'HEAD' ? undefined : JSON.stringify(request.body ?? {}),
      redirect: 'error',
      signal: controller.signal
    });
    requestSummary.upstreamStatus = upstream.status;
    response.status(upstream.status);
    const contentType = upstream.headers.get('content-type');
    if (contentType) response.setHeader('content-type', contentType);
    const cacheControl = upstream.headers.get('cache-control');
    if (cacheControl) response.setHeader('cache-control', cacheControl);
    if (!upstream.body) { response.end(); return; }
    const responseDecoder = new StringDecoder('utf8');
    let responsePending = '';
    const responseCalls = new Map();
    const inspectLine = line => {
      if (!line.startsWith('data:')) return;
      const data = line.slice(5).trim();
      if (!data || data === '[DONE]') return;
      let event;
      try { event = JSON.parse(data); } catch { return; }
      const reason = event?.choices?.[0]?.finish_reason;
      if (typeof reason === 'string' && !requestSummary.responseFinishReasons.includes(reason)) requestSummary.responseFinishReasons.push(reason);
      for (const call of event?.choices?.[0]?.delta?.tool_calls ?? []) {
        const index = Number.isSafeInteger(call?.index) ? call.index : 0;
        const entry = responseCalls.get(index) ?? { name: '' };
        if (typeof call?.function?.name === 'string') entry.name += call.function.name;
        responseCalls.set(index, entry);
      }
    };
    const observer = new Transform({
      transform(chunk, encoding, callback) {
        responsePending += responseDecoder.write(chunk);
        const lines = responsePending.split('\n');
        responsePending = lines.pop() ?? '';
        for (const line of lines) inspectLine(line.trimEnd());
        callback(null, chunk);
      },
      flush(callback) {
        responsePending += responseDecoder.end();
        if (responsePending) inspectLine(responsePending.trimEnd());
        requestSummary.responseToolCalls = [...responseCalls.values()].map(call => call.name).filter(Boolean).slice(0, 8);
        callback();
      }
    });
    await pipeline(Readable.fromWeb(upstream.body), observer, response);
  } catch {
    if (!response.headersSent) response.status(502).end();
    else response.destroy();
  }
});
const providerHttp = await new Promise((resolveServer, reject) => {
  const server = providerApp.listen(0, '127.0.0.1', () => resolveServer(server));
  server.once('error', reject);
});
let child;
let timer;
let status = 'OPENCODE_SLIM_MODEL_CHOICE_NOT_VERIFIED';
let runFailure = null;
let stdoutBytes = 0;
let stderrBytes = 0;
let stdoutHash = createHash('sha256');
let stderrHash = createHash('sha256');
let startedAt = Date.now();
let stage = 'preflight';
const eventCounts = {};
const toolStateCounts = {};
let pending = '';
let parseFailed = false;
let timedOut = false;
let outputBound = false;
let proof = createToolEventProof();
const decoder = new StringDecoder('utf8');

function consumeLine(rawLine) {
  if (!rawLine.trim()) return;
  let event;
  try { event = JSON.parse(rawLine); } catch { parseFailed = true; child?.kill(); return; }
  eventCounts[event?.type ?? 'unknown'] = (eventCounts[event?.type ?? 'unknown'] ?? 0) + 1;
  if (event?.part?.type === 'tool') {
    const key = `${event.part.tool ?? 'unknown'}:${event.part.state?.status ?? 'unknown'}`;
    toolStateCounts[key] = (toolStateCounts[key] ?? 0) + 1;
  }
  if (event?.type === 'error') {
    const error = event.error;
    const encoded = JSON.stringify(error ?? {}).toLowerCase();
    const candidateStatus = error?.statusCode ?? error?.status ?? error?.data?.statusCode ?? error?.data?.status ?? error?.data?.response?.status;
    const statusCode = Number.isSafeInteger(Number(candidateStatus)) ? Number(candidateStatus) : null;
    const category = /401|unauthor|api.?key|credential|authentication/.test(encoded) ? 'PROVIDER_AUTH_REJECTED'
      : /429|rate.?limit/.test(encoded) ? 'PROVIDER_RATE_LIMITED'
        : /403|forbidden/.test(encoded) ? 'PROVIDER_FORBIDDEN'
          : /404|not.?found|unknown.?model/.test(encoded) ? 'MODEL_OR_ENDPOINT_UNAVAILABLE'
            : /no provider|provider.*not configured|missing.*credential/.test(encoded) ? 'PROVIDER_CREDENTIAL_NOT_CONFIGURED'
              : /400|bad request|invalid request|invalid body/.test(encoded) ? 'PROVIDER_REQUEST_REJECTED'
            : /tool.?choice|tool.?call/.test(encoded) ? 'TOOL_CALL_CONFIG_REJECTED'
              : /fetch failed|econn|enotfound|timed.?out|timeout/.test(encoded) ? 'NETWORK_OR_TIMEOUT'
                : 'PROVIDER_ERROR';
    const errorName = typeof error?.name === 'string' && /^[A-Za-z0-9_.-]{1,64}$/.test(error.name) ? error.name : null;
    const data = error?.data;
    const errorCode = typeof data?.code === 'string' && /^[A-Za-z0-9_.-]{1,64}$/.test(data.code) ? data.code : null;
    const rawMessage = typeof data?.message === 'string' ? data.message : '';
    const message = rawMessage.toLowerCase();
    const safeMessagePreview = rawMessage
      .replace(/bearer\s+\S+/gi, 'Bearer [REDACTED]')
      .replace(/sk-or-v1-[A-Za-z0-9._-]+/gi, '[REDACTED]')
      .replace(/\bsk-[A-Za-z0-9_-]{8,}\b/gi, '[REDACTED]')
      .replace(/https?:\/\/\S+/gi, '[URL]')
      .replace(/\b[A-Za-z0-9_-]{32,}\b/g, '[LONG_VALUE]')
      .replace(/[\r\n\t]/g, ' ')
      .replace(/\s+/g, ' ')
      .slice(0, 180);
    const messageClass = /no endpoints?|endpoint.*not found/.test(message) ? 'NO_PROVIDER_ENDPOINTS'
      : /model.*not found|unknown model/.test(message) ? 'MODEL_NOT_FOUND'
        : /invalid.*api.?key|unauthor|authentication|credential/.test(message) ? 'AUTHENTICATION_REJECTED'
          : /rate.?limit|too many requests/.test(message) ? 'RATE_LIMITED'
            : /tool.?choice|tool.?call/.test(message) ? 'TOOL_CALL_PARAMETER_REJECTED'
              : /bad request|invalid request/.test(message) ? 'INVALID_REQUEST'
                : message ? 'OTHER_PROVIDER_MESSAGE' : 'NO_SAFE_MESSAGE';
    report.safeOpenCodeError = {
      category,
      messageClass,
      safeMessagePreview,
      errorName,
      statusCode,
      errorCode,
      errorKeys: Object.keys(error ?? {}).filter(key => /^[A-Za-z0-9_.-]{1,64}$/.test(key)).slice(0, 12),
      dataKeys: Object.keys(data && typeof data === 'object' ? data : {}).filter(key => /^[A-Za-z0-9_.-]{1,64}$/.test(key)).slice(0, 12)
    };
  }
  try { proof.consume(event); } catch { parseFailed = true; child?.kill(); }
}

try {
  await mkdir(runDirectory, { recursive: true });
  if (OPENROUTER_FREE_TEST) assert.ok(process.env.OPENROUTER_API_KEY?.trim(), 'OPENROUTER_KEY_NOT_CONFIGURED');
  const context = BUILTIN_FREE_TEST ? await readOpenCodeModelMetadata() : await readModelContext();
  report.modelMetadata = context;
  const contextLimit = Math.min(context.context, MAX_OPENCODE_CONTEXT_BUDGET);
  report.openCodeContextBudget = contextLimit;
  report.modelContextVerifiedFrom = BUILTIN_FREE_TEST ? 'current OpenCode CLI model catalog, including zero cost and tool-call capability' : 'local Ollama /api/show parameters.num_ctx';
  report.providerRequests = BUILTIN_FREE_TEST ? 'not intercepted; preserve provider credential confidentiality' : providerRequests;
  const port = http.address().port;
  const providerPort = providerHttp.address().port;
  assert.ok(Number.isInteger(port) && port > 0 && ![8875, 8876, 11434, 50056].includes(port));
  assert.ok(Number.isInteger(providerPort) && providerPort > 0 && ![port, 8875, 8876, 11434, 50056].includes(providerPort));
  const endpoint = `http://127.0.0.1:${port}/mcp`;
  const providerBaseURL = `http://127.0.0.1:${providerPort}/v1`;
  const config = createOpenCodeSlimRouterConfig({
    endpoint,
    model: MODEL,
    contextLimit,
    outputLimit: 512,
    providerId: MODEL_PROVIDER_ID,
    providerBaseURL: BUILTIN_FREE_TEST ? undefined : providerBaseURL,
    modelOptions: OPENROUTER_FREE_TEST ? { provider: { allow_fallbacks: false } } : {}
  });
  report.providerProxyStatus = OPENROUTER_FREE_TEST
    ? 'unused; OpenCode built-in OpenRouter provider receives only the :free model with provider fallbacks disabled'
    : OPENCODE_FREE_TEST
      ? 'unused; OpenCode built-in free provider uses only the isolated existing OpenCode credential'
      : 'loopback proxy forwards only to existing Ollama 127.0.0.1:11434; summaries retain tool names and counts, never prompts or schemas';
  await mkdir(resolve(scratch, 'project/.git'), { recursive: true });
  for (const directory of ['config/opencode', 'data', 'cache', 'state']) await mkdir(resolve(scratch, directory), { recursive: true });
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
  if (OPENROUTER_FREE_TEST) {
    env.OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
    report.existingOpenRouterKeyPassedToIsolatedClient = true;
  }
  if (OPENCODE_FREE_TEST) {
    env.OPENCODE_AUTH_CONTENT = await readExistingOpenCodeAuthContent();
    report.existingOpenCodeAuthPassedToIsolatedClient = true;
  }

  const versionChild = spawn(OPENCODE_EXE, ['--version'], { cwd: resolve(scratch, 'project'), env, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
  let versionOutput = '';
  versionChild.stdout.on('data', chunk => { if (versionOutput.length < 200) versionOutput += chunk.toString('utf8'); });
  const versionExit = await new Promise((done, reject) => { versionChild.once('error', reject); versionChild.once('close', done); });
  assert.equal(versionExit, 0, 'OPENCODE_VERSION_QUERY_FAILED');
  report.opencodeVersion = versionOutput.trim().slice(0, 80);
  assert.match(report.opencodeVersion, /^1\.18\.32(?:\s|$)/, 'OPENCODE_VERSION_CHANGED');

  stage = 'opencode-model-run';
  startedAt = Date.now();
  child = spawn(OPENCODE_EXE, ['run', '--pure', '--format', 'json', '--agent', SLIM_ROUTER_AGENT_ID, '--model', `${MODEL_PROVIDER_ID}/${MODEL}`, '--title', 'Bitwig slim router offline model probe', prompt], {
    cwd: resolve(scratch, 'project'), env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe']
  });
  child.stdout.on('data', bytes => {
    stdoutBytes += bytes.length;
    stdoutHash.update(bytes);
    if (stdoutBytes > 2 * 1024 * 1024) { outputBound = true; child.kill(); return; }
    pending += decoder.write(bytes);
    const lines = pending.split('\n');
    pending = lines.pop();
    for (const line of lines) consumeLine(line);
  });
  child.stderr.on('data', bytes => { stderrBytes += bytes.length; stderrHash.update(bytes); });
  timer = setTimeout(() => { timedOut = true; child.kill(); }, 180000);
  const exitCode = await new Promise((done, reject) => { child.once('error', reject); child.once('close', done); });
  report.processExitCode = exitCode;
  report.elapsedMs = Date.now() - startedAt;
  clearTimeout(timer);
  timer = null;
  const finalLine = pending + decoder.end();
  pending = '';
  consumeLine(finalLine);
  assert.equal(exitCode, 0, 'OPENCODE_MODEL_RUN_FAILED');
  assert.equal(timedOut, false, 'OPENCODE_MODEL_RUN_TIMED_OUT');
  assert.equal(outputBound, false, 'OPENCODE_MODEL_OUTPUT_BOUND');
  assert.equal(parseFailed, false, 'OPENCODE_MODEL_EVENT_OR_TOOL_PROOF_FAILED');
  stage = 'tool-choice-proof';
  const modelProof = proof.finish();
  assert.equal(backendCalls.length, 1, 'EXPECTED_ONE_MOCK_READ_FORWARD');
  assert.equal(backendCalls[0].name, TARGET_READ);
  const routerStatus = routers[0].status();
  assert.equal(routerStatus.forwarded, 1);
  assert.equal(routerStatus.verified, 1);
  assert.equal(routerStatus.held, false);
  assert.equal(routerStatus.failure, null);
  assert.equal(report.journalRecords, 2);
  report.toolEvents = modelProof.events;
  report.routerStatus = routerStatus;
  report.mockBackendCalls = backendCalls.map(call => ({ name: call.name }));
  report.mockResult = modelProof.mockResult;
  status = BUILTIN_FREE_TEST
    ? 'ACTUAL_OPENCODE_FREE_CLOUD_MODEL_SELECTED_AND_DISPATCHED_ONE_READ_TO_MOCK'
    : 'ACTUAL_OPENCODE_LOCAL_MODEL_SELECTED_AND_DISPATCHED_ONE_READ_TO_MOCK';
} catch (error) {
  runFailure = error?.message && /^[A-Z0-9_:-]{1,100}$/.test(error.message) ? error.message : error?.name === 'AssertionError' ? 'PROBE_ASSERTION_FAILED' : 'OPENCODE_SLIM_MODEL_PROBE_FAILED';
  if (report.safeOpenCodeError) runFailure = report.safeOpenCodeError.category;
  report.failureStage = stage;
} finally {
  if (timer) clearTimeout(timer);
  if (child && child.exitCode === null) child.kill();
  try { await sessions.close(); } catch { runFailure ??= 'MCP_SESSION_CLOSE_UNCONFIRMED'; }
  for (const router of routers) report.routerStatus ??= router.status();
  http.closeAllConnections();
  await new Promise(resolveClose => http.close(resolveClose));
  providerHttp.closeAllConnections();
  await new Promise(resolveClose => providerHttp.close(resolveClose));
  try { await journalHandle?.close(); } catch { runFailure ??= 'OFFLINE_JOURNAL_CLOSE_UNCONFIRMED'; }
  report.eventCounts = eventCounts;
  report.toolStateCounts = toolStateCounts;
  report.timedOut = timedOut;
  report.outputBound = outputBound;
  report.parseFailed = parseFailed;
  report.elapsedMs ??= Date.now() - startedAt;
  report.stdoutBytes = stdoutBytes;
  report.providerRequests = BUILTIN_FREE_TEST ? 'not intercepted; preserve provider credential confidentiality' : providerRequests;
  report.stdoutSha256 = stdoutHash.digest('hex');
  report.stderrBytes = stderrBytes;
  report.stderrSha256 = stderrHash.digest('hex');
  if (!BUILTIN_FREE_TEST) {
    try {
      const psResponse = await fetch('http://127.0.0.1:11434/api/ps', { redirect: 'error', signal: AbortSignal.timeout(5000) });
      if (psResponse.ok) {
        const ps = await psResponse.json();
        const active = ps.models?.find(model => model.name === MODEL);
        report.loadedModelContextAfterRun = active?.context_length ?? null;
        report.loadedModelSizeBytesAfterRun = active?.size ?? null;
      }
    } catch { /* Optional read-only after-state; leave unknown. */ }
  }
  if (existsSync(scratch)) {
    try {
      const resolved = resolve(scratch);
      assert.ok(resolved.startsWith(tempRoot) && resolved.slice(tempRoot.length).startsWith('codex-opencode-slim-model-choice-'));
      await rm(resolved, { recursive: true, force: false });
      report.transientScratchRemoved = !existsSync(resolved);
    } catch { runFailure ??= 'OWN_TEMP_SCRATCH_CLEANUP_UNCONFIRMED'; }
  } else report.transientScratchRemoved = true;
}

report.status = status;
report.failureCode = runFailure;
report.verified = status === (BUILTIN_FREE_TEST ? 'ACTUAL_OPENCODE_FREE_CLOUD_MODEL_SELECTED_AND_DISPATCHED_ONE_READ_TO_MOCK' : 'ACTUAL_OPENCODE_LOCAL_MODEL_SELECTED_AND_DISPATCHED_ONE_READ_TO_MOCK') && runFailure === null && report.transientScratchRemoved;
report.nativeRequests = 0;
report.nativeAcceptanceVerified = false;
await writeFile(resolve(runDirectory, 'OPENCODE_MODEL_TOOL_CHOICE.json'), `${JSON.stringify(report, null, 2)}\n`, { flag: 'wx' });
process.stdout.write(`${JSON.stringify({ status: report.status, verified: report.verified, opencodeVersion: report.opencodeVersion, modelProviderId: report.modelProviderId, model: report.model, modelMetadata: report.modelMetadata, openCodeContextBudget: report.openCodeContextBudget, providerRequestSummaries: BUILTIN_FREE_TEST ? 'not intercepted; preserve provider credential confidentiality' : providerRequests, loadedModelContextAfterRun: report.loadedModelContextAfterRun, loadedModelSizeBytesAfterRun: report.loadedModelSizeBytesAfterRun, elapsedMs: report.elapsedMs, eventCounts: report.eventCounts, toolStateCounts: report.toolStateCounts, modelToolOrder: report.toolEvents.map(event => event.name), mockBackendCalls: report.mockBackendCalls, journalRecords: report.journalRecords, nativeRequests: report.nativeRequests, nativeAcceptanceVerified: report.nativeAcceptanceVerified, scratchRemoved: report.transientScratchRemoved, safeOpenCodeError: report.safeOpenCodeError, failureStage: report.failureStage ?? null, failureCode: report.failureCode, runDirectory })}\n`);
if (!report.verified) process.exitCode = 1;
